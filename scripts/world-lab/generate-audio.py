#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PRISM 3D 世界：纯代码场景环境声与交互音效合成器（audio-designer）。
- 仅用 numpy / scipy 信号合成，不依赖任何外部采样音频素材。
- 无背景音乐旋律、无人声、无说话/唱歌/打哈欠人声。
- 环境声：立体声 8.0s，等功率循环交叉淡化 + 周期化事件包裹，首尾采样连续。
- 交互声：单声道 0.16–2.5s，按任务卡精确时长合成。
输出目录 public/world/audio/ 仅写入最终 .ogg 与 audio-manifest.json；
中间 WAV 与统计日志写入 D:/PRISM-World-Lab/runtime/audio-work/。
"""
import json
import math
import os
import subprocess
import wave
from pathlib import Path

import numpy as np
from scipy import signal

SR = 44100
AMBIENT_SEC = 8.0
N_AMB = int(SR * AMBIENT_SEC)
XFADE_SEC = 1.0
N_XF = int(SR * XFADE_SEC)

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "public" / "world" / "audio"
WORK_DIR = Path("D:/PRISM-World-Lab/runtime/audio-work")
WAV_DIR = WORK_DIR / "wav"

FFMPEG = r"D:\ffmpeg-8.1-essentials_build\ffmpeg-8.1-essentials_build\bin\ffmpeg.exe"
FFPROBE = r"D:\ffmpeg-8.1-essentials_build\ffmpeg-8.1-essentials_build\bin\ffprobe.exe"

AMB_Q_CANDIDATES = ["3", "2.5", "2", "1.5", "1"]
SFX_Q_CANDIDATES = ["4", "3", "2"]
AMB_SIZE_LIMIT = 118000       # < 120 KB 双口径安全线
SFX_SIZE_LIMIT = 38000        # < 40 KB 安全线
PEAK_CEIL = 0.68              # < -3.35 dBFS，留足余量（要求 ≤0.95 且 ≤ -3dBFS）


# ---------------------------------------------------------------------------
# 基础信号工具
# ---------------------------------------------------------------------------
def db_to_lin(db):
    return 10.0 ** (db / 20.0)


def sos_filter(x, kind, freqs, order=3):
    sos = signal.butter(order, freqs, btype=kind, fs=SR, output="sos")
    return signal.sosfilt(sos, x, axis=0)


def lowpass(x, fc, order=3):
    return sos_filter(x, "lowpass", min(fc, SR * 0.47), order=order)


def highpass(x, fc, order=3):
    return sos_filter(x, "highpass", max(fc, 12.0), order=order)


def bandpass(x, lo, hi, order=3):
    lo = max(10.0, lo)
    hi = min(SR * 0.47, hi)
    if hi <= lo * 1.05:
        hi = lo * 1.5
    return sos_filter(x, "bandpass", [lo, hi], order=order)


def bandpass_circular(x, lo, hi):
    """FFT 圆环带通（平滑余弦过渡带），输出严格以 len(x) 为周期，可用于无缝循环层。"""
    n = x.shape[0]
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    mask = np.ones_like(f)
    mask[f < lo * 0.7] = 0.0
    m1 = (f >= lo * 0.7) & (f < lo)
    mask[m1] = 0.5 - 0.5 * np.cos(np.pi * (f[m1] - lo * 0.7) / (lo * 0.3))
    m2 = (f > hi) & (f <= hi * 1.25)
    mask[m2] = 0.5 + 0.5 * np.cos(np.pi * (f[m2] - hi) / (hi * 0.25))
    mask[f > hi * 1.25] = 0.0
    y = np.fft.irfft(spec * mask, n=n)
    s = np.std(y)
    return y / s if s > 1e-12 else y


def colored_noise(n, rng, alpha=0.5):
    """频谱整形噪声：alpha=0 白噪，0.5 粉红振幅(1/sqrt(f))，1.0 布朗(1/f)。"""
    w = rng.normal(0.0, 1.0, n)
    spec = np.fft.rfft(w)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    f[0] = 20.0
    spec = spec / (f ** alpha)
    spec[0] = 0.0
    y = np.fft.irfft(spec, n=n)
    s = np.std(y)
    return y / s if s > 1e-12 else y


def smooth_rand(n, rng, fc):
    """低通随机平滑控制信号（均值 0、标准差 1）。"""
    w = lowpass(rng.normal(0.0, 1.0, n), fc, order=2)
    s = np.std(w)
    return w / s if s > 1e-12 else w


def norm_rms(x, target_rms):
    r = np.sqrt(np.mean(x * x))
    return x * (target_rms / r) if r > 1e-12 else x


def soft_limit(x, ceiling=0.56):
    """温和峰值限制，保证最大绝对值不超过 ceiling。"""
    peak = np.max(np.abs(x))
    if peak <= ceiling:
        return x
    # 先按比例压到 ceiling 附近，避免硬削波；再统一缩放到 ceiling 以内
    return x * (ceiling / peak)


def normalize_sfx(x, peak_target=0.54):
    """交互声响度与峰值归一：先温和压缩动态，再定标峰值。"""
    x = np.asarray(x, dtype=np.float64)
    # 轻度动态压缩（软拐点）
    thr = 0.18
    mag = np.abs(x)
    over = np.maximum(mag - thr, 0.0)
    x = np.sign(x) * (np.minimum(mag, thr) + 0.55 * over)
    m = np.max(np.abs(x))
    if m > 1e-9:
        x = x * (peak_target / m)
    # 末端短淡化确保无尾端咔哒
    fade = min(int(0.02 * SR), len(x) // 4)
    x[-fade:] *= 0.5 * (1.0 + np.cos(np.linspace(0, np.pi, fade)))
    return x


def pan_gains(pan):
    """等功率声像，pan in [-1, 1]。"""
    ang = (np.clip(pan, -1.0, 1.0) + 1.0) * (np.pi / 4.0)
    return math.cos(ang), math.sin(ang)


def add_at(buf, sig, start_idx, pan=0.0, gain=1.0, circular=False):
    """把单声道信号放入缓冲（支持单声道或立体声 buf，可选圆环包裹）。"""
    n = buf.shape[0]
    L = len(sig)
    if L == 0:
        return
    s = sig * gain
    if buf.ndim == 1:
        idx = np.arange(start_idx, start_idx + L)
        if circular:
            idx %= n
            np.add.at(buf, idx, s)
        else:
            m = (idx >= 0) & (idx < n)
            buf[idx[m]] += s[m]
    else:
        gl, gr = pan_gains(pan)
        idx = np.arange(start_idx, start_idx + L)
        if circular:
            idx %= n
            np.add.at(buf[:, 0], idx, s * gl)
            np.add.at(buf[:, 1], idx, s * gr)
        else:
            m = (idx >= 0) & (idx < n)
            ii = idx[m]
            np.add.at(buf[:, 0], ii, s[m] * gl)
            np.add.at(buf[:, 1], ii, s[m] * gr)


def crossfade_loop(ext, n_loop, n_xf):
    """
    等功率首尾循环交叉淡化：
    out[:n_xf] = ext[n_loop:n_loop+n_xf]*cos(theta) + ext[:n_xf]*sin(theta)
    out[n_xf:] = ext[n_xf:n_loop]
    首样本等于 ext[n_loop]（紧接 out[-1]=ext[n_loop-1]），严格连续。
    """
    out = ext[:n_loop].copy()
    theta = (np.pi / 2.0) * (np.arange(n_xf) / float(n_xf))
    c = np.cos(theta)[:, None] if ext.ndim == 2 else np.cos(theta)
    s = np.sin(theta)[:, None] if ext.ndim == 2 else np.sin(theta)
    out[:n_xf] = ext[n_loop:n_loop + n_xf] * c + ext[:n_xf] * s
    return out


def make_room_ir(rng, rt60=0.32, length=0.5, wet_scale=1.0):
    n = int(length * SR)
    t = np.arange(n) / SR
    decay = np.exp(-6.9078 * t / rt60)
    # 扩散噪声混响尾（前 12ms 留出早期反射空间）
    pre = int(0.012 * SR)
    ir = rng.normal(0.0, 1.0, n) * decay
    ir[:pre] = 0.0
    ir = bandpass(ir, 180, 7500)
    # 少量早期反射
    for d_ms, g in [(11, 0.35), (19, 0.26), (31, 0.2), (47, 0.14)]:
        idx = int(d_ms * 0.001 * SR)
        if idx < n:
            ir[idx] += g * 0.5
    ir = norm_rms(ir, 1.0) * (np.sqrt(rt60) * 0.35) * wet_scale
    # 确保尾部归零
    ir *= np.minimum(1.0, (n - np.arange(n)) / (0.04 * SR))
    return ir


def apply_reverb_mono(x, ir, wet=0.15):
    wet_sig = signal.fftconvolve(x, ir)[:len(x)]
    return x + wet_sig * wet


def env_adsr_like(length_sec, attack, decay_power=1.0, hold_frac=0.0):
    n = int(length_sec * SR)
    t = np.linspace(0.0, 1.0, n, endpoint=False)
    e = np.ones(n)
    a = max(1e-4, attack / length_sec)
    e = np.minimum(1.0, (t / a))
    # 平滑起音
    e = np.where(t < a, 0.5 - 0.5 * np.cos(np.pi * np.minimum(1.0, t / a)), 1.0)
    if hold_frac > 0:
        tail_start = hold_frac
        m = t > tail_start
        e[m] *= np.maximum(0.0, 1.0 - (t[m] - tail_start) / max(1e-5, 1.0 - tail_start)) ** decay_power
    else:
        e *= np.maximum(0.0, 1.0 - t) ** decay_power
    return e


# ---------------------------------------------------------------------------
# 自然声基元
# ---------------------------------------------------------------------------
def bird_phrase(rng, base_freq=None, n_notes=None, distant=0.5):
    """真实感鸟鸣短句：正弦/轻 FM 频率滑移 + 少量二次谐波 + 气息噪声 + 圆润包络。"""
    if base_freq is None:
        base_freq = float(rng.uniform(2500, 4100))
    if n_notes is None:
        n_notes = int(rng.integers(2, 6))
    out_len = int((n_notes * 0.24 + 0.45) * SR)
    out = np.zeros(out_len)
    pos_sec = 0.02
    f_base = base_freq
    for i in range(n_notes):
        dur = float(rng.uniform(0.055, 0.125))
        n = int(dur * SR)
        tt = np.arange(n) / SR
        u = tt / dur
        kind = int(rng.integers(0, 4))
        f_start = f_base * float(rng.uniform(0.93, 1.08))
        if kind == 0:  # 上滑
            f_inst = f_start * (1.0 + 0.28 * u ** 0.8)
        elif kind == 1:  # 下滑
            f_inst = f_start * (1.0 - 0.24 * u)
        elif kind == 2:  # 拱形啁啾
            f_inst = f_start * (1.0 + 0.24 * np.sin(np.pi * u))
        else:  # 先升后降再翘
            f_inst = f_start * (1.0 + 0.18 * np.sin(2 * np.pi * u) + 0.1 * u)
        # 轻微自然颤音与 FM 纹理，避免电子哔声
        vibrato = 1.0 + 0.012 * np.sin(2 * np.pi * float(rng.uniform(32, 52)) * tt)
        f_inst = f_inst * vibrato
        phase = 2 * np.pi * np.cumsum(f_inst) / SR
        sig = np.sin(phase) + 0.16 * np.sin(2 * phase + 0.3) + 0.05 * np.sin(3 * phase)
        # 少量气息噪声
        breath = bandpass(rng.normal(0, 1, n), 1800, 7500) * 0.06
        atk = min(0.012, dur * 0.25)
        rel = dur * 0.35
        env = np.ones(n)
        na = max(1, int(atk * SR))
        nr = max(1, int(rel * SR))
        env[:na] = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, na))
        env[-nr:] *= 0.5 * (1 + np.cos(np.linspace(0, np.pi, nr)))
        env *= np.sin(np.pi * np.minimum(1.0, u * 1.15)) ** 0.35
        note = (sig + breath) * env
        start = int(pos_sec * SR)
        if start + n <= out_len:
            out[start:start + n] += note * float(rng.uniform(0.7, 1.0))
        pos_sec += dur + float(rng.uniform(0.035, 0.11))
        f_base *= float(rng.uniform(0.92, 1.09))
    out = lowpass(out, 7800 if distant < 0.5 else 5600)
    # 户外空间回声（远近感）
    echo1 = np.zeros_like(out)
    d1 = int(0.095 * SR)
    echo1[d1:] = out[:-d1] * 0.28
    out = out + echo1
    out *= np.minimum(1.0, np.arange(len(out))[::-1] / (0.03 * SR))
    return out / (np.max(np.abs(out)) + 1e-9)


def cricket_chirp(rng, freq=None):
    """蟋蟀/夜虫鸣：4.2–4.8kHz 窄带载波脉冲串（每串 3–5 脉冲）。"""
    if freq is None:
        freq = float(rng.uniform(4250, 4800))
    n_pulses = int(rng.integers(3, 6))
    total_sec = n_pulses * 0.042 + 0.04
    n = int(total_sec * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for p in range(n_pulses):
        st = int((0.008 + p * 0.042) * SR)
        ln = int(0.024 * SR)
        if st + ln > n:
            break
        tp = np.arange(ln) / SR
        env = np.sin(np.pi * tp / 0.024) ** 2
        # 柔和窄带音色（基波+少量二次）+ 轻微频率漂移
        f0 = freq * (1.0 + 0.006 * np.sin(2 * np.pi * 90 * tp))
        ph = 2 * np.pi * np.cumsum(f0) / SR
        tone = np.sin(ph) + 0.18 * np.sin(2 * ph)
        y[st:st + ln] += tone * env
    # 窄带谐振润色，去除纯电子感
    y = bandpass(y, freq - 450, freq + 450, order=2) + 0.35 * y
    return y


def water_drop_grain(rng, f0=None, dur=None):
    """水滴/气泡共振 Minnaert 模型：指数上扫正弦 + 起始微水花。"""
    if f0 is None:
        f0 = float(rng.uniform(700, 2100))
    if dur is None:
        dur = float(rng.uniform(0.025, 0.065))
    n = int(dur * SR)
    t = np.arange(n) / SR
    ratio = float(rng.uniform(1.25, 1.55))
    # 频率快速上升趋稳（气泡振荡特征）
    f_inst = f0 * (1.0 + (ratio - 1.0) * (1.0 - np.exp(-t / (dur * 0.28))))
    ph = 2 * np.pi * np.cumsum(f_inst) / SR
    tau = dur * float(rng.uniform(0.22, 0.36))
    env = np.exp(-t / tau) * np.minimum(1.0, t / 0.0012)
    sig = np.sin(ph) * env
    click = bandpass(rng.normal(0, 1, n), 1500, 6500) * np.exp(-t / 0.0018) * 0.12
    out = sig + click
    return out / (np.max(np.abs(out)) + 1e-9)


def bubble_bloop(rng, f0=500, dur=0.03):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f_inst = f0 * (0.85 + 0.45 * (t / dur) ** 0.7)
    ph = 2 * np.pi * np.cumsum(f_inst) / SR
    env = np.sin(np.pi * np.minimum(1.0, t / dur)) ** 1.5 * np.exp(-t / (dur * 0.7))
    return np.sin(ph) * env


def raindrop_grains(rng, count=64):
    """预生成多枚雨滴冲击音色（带通噪声团 + 微小气泡共鸣）。"""
    grains = []
    for _ in range(count):
        dur = float(rng.uniform(0.006, 0.024))
        n = int(dur * SR)
        t = np.arange(n) / SR
        f_c = float(rng.uniform(900, 4800))
        body = bandpass(rng.normal(0, 1, n), f_c * 0.6, min(12000, f_c * 1.7), order=2)
        env = np.exp(-t / (dur * 0.24)) * np.minimum(1.0, t / 0.0008)
        droplet = water_drop_grain(rng, f0=f_c * 0.55, dur=dur * 1.8)[:n]
        if len(droplet) < n:
            droplet = np.pad(droplet, (0, n - len(droplet)))
        g = body * env * 0.7 + droplet * 0.45
        grains.append(g / (np.max(np.abs(g)) + 1e-9))
    return grains


def wood_knock(rng, f_mul=1.0, decay_scale=1.0, gain=1.0):
    """木质模态敲击（多模态正弦 + 短木纤维噪声，非金属感）。"""
    dur = 0.28 * decay_scale
    n = int(dur * SR)
    t = np.arange(n) / SR
    modes = [(98, 0.045, 0.8), (172, 0.032, 0.55), (265, 0.022, 0.35), (430, 0.014, 0.2), (690, 0.009, 0.12)]
    y = np.zeros(n)
    for f, tau, a in modes:
        y += a * np.sin(2 * np.pi * f * f_mul * t + rng.uniform(0, 0.4)) * np.exp(-t / (tau * decay_scale))
    noise = bandpass(rng.normal(0, 1, n), 350, 1600) * np.exp(-t / (0.008 * decay_scale)) * 0.5
    atk = np.minimum(1.0, t / 0.0035)
    out = (y + noise) * atk
    return out / (np.max(np.abs(out)) + 1e-9) * gain


def cloth_rustle(rng, dur, intensity=1.0, fc_lo=650, fc_hi=4200):
    n = int(dur * SR)
    t = np.arange(n) / SR
    w = rng.normal(0, 1, n)
    tex = bandpass(w, fc_lo, fc_hi, order=3)
    # 织物纤维颗粒调制（随机颗粒包络）
    grain_env = np.abs(smooth_rand(n, rng, 38.0))
    grain_env = 0.45 + 0.75 * grain_env / (np.max(grain_env) + 1e-9)
    body = lowpass(w, 750, order=2) * 0.25
    y = tex * grain_env + body
    return y * intensity / (np.max(np.abs(y)) + 1e-9)


def fire_crackles(rng, dur, n_pops, level=1.0, t_start=0.0, t_end=None):
    if t_end is None:
        t_end = dur
    n = int(dur * SR)
    out = np.zeros(n)
    grains = []
    for _ in range(24):
        gd = float(rng.uniform(0.004, 0.028))
        gn = int(gd * SR)
        gt = np.arange(gn) / SR
        fc = float(rng.uniform(850, 4800))
        pop = bandpass(rng.normal(0, 1, gn), fc * 0.55, min(11000, fc * 1.8), order=2)
        env = np.exp(-gt / (gd * float(rng.uniform(0.12, 0.3)))) * np.minimum(1.0, gt / 0.0006)
        pop = pop * env
        pop /= (np.max(np.abs(pop)) + 1e-9)
        # 木质低频爆裂共鸣
        low_thump = np.sin(2 * np.pi * float(rng.uniform(110, 240)) * gt) * np.exp(-gt / 0.008) * 0.35
        grains.append(pop + low_thump)
    for _ in range(n_pops):
        pos = int(float(rng.uniform(t_start, max(t_start + 1e-3, t_end - 0.03))) * SR)
        g = grains[int(rng.integers(0, len(grains)))]
        add_at(out, g, pos, gain=float(rng.uniform(0.12, 1.0) ** 1.6) * level, circular=True)
    return out


def thunder_roll(rng, dur=6.5):
    """低沉远雷隆隆：长包络多峰滚动 + 低通布朗噪声 + 极低频震感。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    brown = colored_noise(n, rng, alpha=0.95)
    rumb = lowpass(brown, 135, order=4)
    mid = bandpass(brown, 45, 290, order=3)
    # 多峰滚动包络：柔和初起，几次起伏后长尾衰减
    peaks = np.zeros(n)
    for center, width, amp in [(0.28, 0.22, 0.65), (1.15, 0.45, 1.0), (2.6, 0.7, 0.72), (4.1, 0.9, 0.38)]:
        peaks += amp * np.exp(-0.5 * ((t - center) / width) ** 2)
    peaks *= np.minimum(1.0, t / 0.18)
    tail = np.exp(-np.maximum(0, t - 0.6) / 2.4)
    env = peaks * (0.4 + 0.6 * tail)
    y = rumb * env * 1.4 + mid * env * 0.28
    y *= np.minimum(1.0, np.arange(n)[::-1] / (0.4 * SR))
    return y / (np.max(np.abs(y)) + 1e-9)


def wind_howl_bank(n, rng, centers, q_bands=90.0, lfo_rates=(0.18, 0.27, 0.11)):
    """风啸共振组：多个固定窄带滤波器按缓慢包络交叠增益，形成稳定又起伏的呼啸。"""
    t = np.arange(n) / SR
    y = np.zeros(n)
    src = colored_noise(n, rng, alpha=0.45)
    lfo1 = 0.5 + 0.5 * np.sin(2 * np.pi * lfo_rates[0] * t + rng.uniform(0, 6))
    lfo2 = 0.5 + 0.5 * np.sin(2 * np.pi * lfo_rates[1] * t + rng.uniform(0, 6))
    lfo3 = 0.5 + 0.5 * np.sin(2 * np.pi * lfo_rates[2] * t + rng.uniform(0, 6))
    k = len(centers)
    for i, fc in enumerate(centers):
        # 相邻正弦 bumps 平滑插值给各频带分配权重
        pos = (lfo1 * 0.5 + lfo2 * 0.3 + lfo3 * 0.2) * (k - 1)
        bump = np.exp(-0.5 * ((np.arange(k)[:, None] - pos[None, :]) / 1.25) ** 2)
        gain_curve = bump[i]
        band = bandpass(src, fc / (q_bands ** 0.25), fc * (q_bands ** 0.25), order=2)
        narrow = bandpass(band, fc * 0.92, fc * 1.08, order=2)
        y += (0.6 * narrow + 0.4 * band) * gain_curve
    return y / (np.max(np.abs(y)) + 1e-9)


# ---------------------------------------------------------------------------
# 12 个环境声
# ---------------------------------------------------------------------------
def amb_beds(n_ext, rng):
    """返回基础风声立体声对（粉红/布朗低频体 + 叶层中频）。"""
    l_low = lowpass(colored_noise(n_ext, rng, 0.65), 520)
    r_low = lowpass(colored_noise(n_ext, rng, 0.65), 520)
    l_mid = bandpass(rng.normal(0, 1, n_ext), 500, 3200, order=2)
    r_mid = bandpass(rng.normal(0, 1, n_ext), 500, 3200, order=2)
    return (l_low, r_low), (l_mid, r_mid)


def leaf_rustle(n, rng, amount=0.3, base_fc=(1100, 5200)):
    """叶层窸窣：中高频带通噪声受叶簇级随机包络调制。"""
    l_src = bandpass(rng.normal(0, 1, n), base_fc[0], base_fc[1], order=2)
    r_src = bandpass(rng.normal(0, 1, n), base_fc[0], base_fc[1], order=2)
    l_env = np.maximum(0.0, 0.55 + 0.65 * smooth_rand(n, rng, 2.6))
    r_env = np.maximum(0.0, 0.55 + 0.65 * smooth_rand(n, rng, 2.6))
    # 更细碎叶摩擦调制
    l_detail = 0.7 + 0.3 * np.abs(smooth_rand(n, rng, 22.0))
    r_detail = 0.7 + 0.3 * np.abs(smooth_rand(n, rng, 22.0))
    l = l_src * l_env * l_detail
    r = r_src * r_env * r_detail
    out = np.stack([l, r], axis=1)
    out = norm_rms(out, amount)
    return out


def wind_bed(n_ext, rng, low_rms=0.09, rustle_rms=0.03, gust_fc=0.35, gust_depth=0.4):
    (ll, rl), (lm, rm) = amb_beds(n_ext, rng)
    t = np.arange(n_ext) / SR
    # 周期性阵风 LFO（整数周期保证交叉淡化前后能量一致）
    gust_l = 1.0 - gust_depth + gust_depth * (0.5 + 0.5 * np.sin(2 * np.pi * t / AMBIENT_SEC * 2 + rng.uniform(0, 6)))
    gust_l2 = 1.0 - gust_depth * 0.6 + gust_depth * 0.6 * (0.5 + 0.5 * np.sin(2 * np.pi * t / AMBIENT_SEC * 5 + rng.uniform(0, 6)))
    gl = gust_l * gust_l2
    gr = np.roll(gl, int(0.9 * SR))
    L = ll * gl * (low_rms / np.std(ll)) + lm * gr * (rustle_rms / np.std(lm)) * 0.7
    R = rl * gr * (low_rms / np.std(rl)) + rm * gl * (rustle_rms / np.std(rm)) * 0.7
    # 自然立体声去相关，同时保留 30% 共模保证单声道兼容
    rust_l = leaf_rustle(n_ext, rng, rustle_rms)
    out = np.stack([L, R], axis=1) + rust_l
    return out


def place_ambient_birds(loop_stereo, rng, count, gain=0.12, base_range=(2500, 4000), distant=0.5):
    n = loop_stereo.shape[0]
    for _ in range(count):
        f0 = float(rng.uniform(*base_range))
        sig = bird_phrase(rng, base_freq=f0, n_notes=int(rng.integers(2, 5)), distant=distant)
        # 圆环周期放置：直接写入长度为 n 的循环缓冲（事件内部包络已归零，首尾无缝）
        t_sec = float(rng.uniform(0.0, AMBIENT_SEC))
        pos = int(t_sec * SR) % n
        add_at(loop_stereo, sig, pos, pan=float(rng.uniform(-0.75, 0.75)), gain=gain * float(rng.uniform(0.7, 1.2)), circular=True)


def finish_ambient(ext_bed, event_loop, rng, target_rms=0.1, peak_cap=0.54):
    """
    ext_bed 是长度 N+N_XF 的非周期连续底床（先交叉淡化成严格 N 周期）；
    event_loop 是长度 N 的圆环离散事件层（本身严格 N 周期，直接相加）。
    """
    bed_loop = crossfade_loop(ext_bed, N_AMB, N_XF)
    mix = bed_loop + event_loop
    # 户外高频柔化（在双周期拼接序列上因果滤波后取后半段，避免滤波器零状态冷启动破坏第 0 样本连续性）
    tiled = np.concatenate([mix, mix], axis=0)
    tiled_f = lowpass(tiled, 14500, order=2)
    mix = tiled_f[N_AMB:2 * N_AMB].copy()
    mix = norm_rms(mix, target_rms)
    # 峰值柔性控制：超限按比例缩放，绝不削波
    peak = np.max(np.abs(mix))
    if peak > peak_cap:
        mix *= peak_cap / peak
    return mix


def build_ambients():
    results = []

    # 1. amb-dawn 清晨
    rng = np.random.default_rng(101)
    ext = wind_bed(N_AMB + N_XF, rng, low_rms=0.085, rustle_rms=0.022, gust_depth=0.35)
    ev = np.zeros((N_AMB, 2))
    place_ambient_birds(ev, rng, count=7, gain=0.15, base_range=(2700, 3900), distant=0.55)
    # 远处极低存在感城市/空气暖意底
    out = finish_ambient(ext, ev, rng, target_rms=0.085)
    results.append(("amb-dawn", "清晨微风鸟鸣", out, 0.9))

    # 2. amb-noon 正午
    rng = np.random.default_rng(102)
    ext = wind_bed(N_AMB + N_XF, rng, low_rms=0.075, rustle_rms=0.018, gust_depth=0.25)
    # 明亮暖空气层：稍高的柔暖中频轻风
    warm = bandpass(rng.normal(0, 1, N_AMB + N_XF), 220, 1400, order=2)
    ext += np.stack([warm * 0.018, np.roll(warm, int(0.7 * SR)) * 0.018], axis=1)
    ev = np.zeros((N_AMB, 2))
    # 极轻远处叶响
    ev += leaf_rustle(N_AMB, rng, amount=0.012, base_fc=(900, 3800)) * 0.6
    place_ambient_birds(ev, rng, count=1, gain=0.045, base_range=(2900, 3600), distant=0.9)
    out = finish_ambient(ext, ev, rng, target_rms=0.075)
    results.append(("amb-noon", "正午暖阳微风", out, 0.9))

    # 3. amb-night 夜晚
    rng = np.random.default_rng(103)
    ext = wind_bed(N_AMB + N_XF, rng, low_rms=0.07, rustle_rms=0.008, gust_depth=0.3)
    ext = lowpass(ext, 900, order=2)  # 安静低频夜风为主
    ev = np.zeros((N_AMB, 2))
    # 左右两侧不同虫群，随机间隔
    for side_pan, freq in [(-0.62, 4420), (0.58, 4680), (0.15, 4150)]:
        t_sec = float(rng.uniform(0.0, 0.6))
        while t_sec < AMBIENT_SEC:
            c = cricket_chirp(rng, freq=freq * float(rng.uniform(0.985, 1.015)))
            add_at(ev, c, int(t_sec * SR) % N_AMB, pan=side_pan + float(rng.uniform(-0.08, 0.08)),
                   gain=float(rng.uniform(0.022, 0.04)), circular=True)
            t_sec += float(rng.uniform(0.75, 1.95))
    out = finish_ambient(ext, ev, rng, target_rms=0.062, peak_cap=0.48)
    results.append(("amb-night", "静谧夜晚虫鸣", out, 1.2))

    # 4. amb-rain 暴雨（雨幕 + 雨滴冲击 + 12–20s 间隔远雷折叠包裹）
    rng = np.random.default_rng(104)
    n_ext = N_AMB + N_XF
    r1 = bandpass(rng.normal(0, 1, n_ext), 350, 11000, order=2)
    r2 = bandpass(rng.normal(0, 1, n_ext), 350, 11000, order=2)
    pink_l = colored_noise(n_ext, rng, 0.5)
    pink_r = colored_noise(n_ext, rng, 0.5)
    mod_l = 0.85 + 0.25 * (0.5 + 0.5 * np.sin(2 * np.pi * np.arange(n_ext) / SR / 4.0))
    curtain = np.stack([
        (r1 * 0.022 + pink_l * 0.11) * mod_l,
        (r2 * 0.022 + pink_r * 0.11) * np.roll(mod_l, int(1.3 * SR))
    ], axis=1)
    # 雷声明暗轻微压低雨声注意力（雷电在下方加）
    ev = np.zeros((N_AMB, 2))
    grains = raindrop_grains(rng, count=80)
    # 分层雨滴：近处大滴（较少、较重）+ 中远景密集滴
    for n_drops, g_scale, pan_spread in [(2600, 0.055, 0.9), (6500, 0.022, 0.85)]:
        for _ in range(n_drops):
            g = grains[int(rng.integers(0, len(grains)))]
            pos = int(rng.integers(0, N_AMB))
            add_at(ev, g, pos, pan=float(rng.uniform(-pan_spread, pan_spread)),
                   gain=g_scale * float(rng.uniform(0.25, 1.35)), circular=True)
    # 远雷：在 36s 虚拟时间轴按 12–20s 间隔生成事件，再取模折叠到 8s 周期上（尾巴跨接缝自然延续）
    thunder_ev = np.zeros((N_AMB, 2))
    t_th = 1.1
    thunder_times = []
    while t_th < 36.0:
        thunder_times.append(t_th)
        t_th += float(rng.uniform(12.0, 20.0))
    # 若折叠后落在本周期的事件偏少，确保至少一次主远雷与一次微弱余雷
    folded = []
    for tt in thunder_times:
        pos_s = tt % AMBIENT_SEC
        tr = thunder_roll(rng, dur=6.8)
        add_at(thunder_ev, tr, int(pos_s * SR) % N_AMB, pan=float(rng.uniform(-0.4, 0.4)),
               gain=0.34 * (0.75 if len(folded) > 0 else 1.0), circular=True)
        folded.append(pos_s)
    if len(folded) == 0:
        add_at(thunder_ev, thunder_roll(rng, 6.8), int(1.3 * SR), pan=-0.2, gain=0.34, circular=True)
    # 雷声与雨滴同在严格 N_AMB 周期的圆环事件层中，跨接缝自然延续
    ev += thunder_ev * 0.65
    out = finish_ambient(curtain, ev, rng, target_rms=0.105, peak_cap=0.56)
    results.append(("amb-rain", "暴雨雨幕远雷", out, 1.0))

    # 5. amb-spring 春天
    rng = np.random.default_rng(105)
    ext = wind_bed(N_AMB + N_XF, rng, low_rms=0.075, rustle_rms=0.03, gust_depth=0.4)
    ev = leaf_rustle(N_AMB, rng, amount=0.028, base_fc=(1100, 6200)) * 0.8
    place_ambient_birds(ev, rng, count=11, gain=0.14, base_range=(2450, 4300), distant=0.35)
    out = finish_ambient(ext, ev, rng, target_rms=0.09)
    results.append(("amb-spring", "春日轻风鸟鸣", out, 1.0))

    # 6. amb-summer 夏天（蝉鸣窄带调制噪声群 + 热风低吟）
    rng = np.random.default_rng(106)
    n_ext = N_AMB + N_XF
    t = np.arange(n_ext) / SR
    hot_l = lowpass(colored_noise(n_ext, rng, 0.75), 360) * 0.16
    hot_r = lowpass(colored_noise(n_ext, rng, 0.75), 360) * 0.16
    ext = np.stack([hot_l, hot_r], axis=1)
    ext += leaf_rustle(n_ext, rng, amount=0.012, base_fc=(700, 2600)) * 0.6
    # 蝉鸣群：4 个窄带调制噪声层（整周期 AM 60–95Hz + 整周期慢起伏），严格 8s 周期无接缝
    cic_l = np.zeros(N_AMB)
    cic_r = np.zeros(N_AMB)
    t_cyc = np.arange(N_AMB) / SR
    for i, fc in enumerate([4150, 4720, 5380, 5950]):
        n_src = bandpass_circular(rng.normal(0, 1, N_AMB), fc - 420, fc + 420)
        am_cycles = 480 + i * 96  # 8s 内整数个 AM 周期 -> 60, 72, 84, 96 Hz
        am = 0.55 + 0.45 * np.sin(2 * np.pi * am_cycles * t_cyc / AMBIENT_SEC + i)
        swell_cycles = 1 + (i % 2)  # 8s 内 1 或 2 次慢涨落
        swell = 0.35 + 0.65 * (0.5 + 0.5 * np.sin(2 * np.pi * swell_cycles * t_cyc / AMBIENT_SEC + i * 1.7))
        layer_loop = n_src * am * swell
        pan = -0.7 + i * 0.46
        gl, gr = pan_gains(pan)
        cic_l += layer_loop * gl
        cic_r += layer_loop * gr
    cic_loop = np.stack([cic_l, cic_r], axis=1)
    cic_loop = norm_rms(cic_loop, 0.034)
    ev = cic_loop
    out = finish_ambient(ext, ev, rng, target_rms=0.082, peak_cap=0.48)
    results.append(("amb-summer", "夏日蝉鸣热风", out, 1.0))

    # 7. amb-autumn 秋天（干燥落叶沙沙阵风 + 凉风）
    rng = np.random.default_rng(107)
    ext = wind_bed(N_AMB + N_XF, rng, low_rms=0.095, rustle_rms=0.02, gust_depth=0.55)
    ev = leaf_rustle(N_AMB, rng, amount=0.075, base_fc=(1800, 7800))
    # 干脆枯叶碎裂颗粒
    dry = np.zeros((N_AMB, 2))
    for _ in range(90):
        gd = float(rng.uniform(0.018, 0.07))
        gn = int(gd * SR)
        gt = np.arange(gn) / SR
        cr = bandpass(rng.normal(0, 1, gn), 2000, 8500, order=2) * np.exp(-gt / (gd * 0.35)) * np.minimum(1, gt / 0.002)
        add_at(dry, cr, int(rng.integers(0, N_AMB)), pan=float(rng.uniform(-0.8, 0.8)),
               gain=float(rng.uniform(0.01, 0.035)), circular=True)
    ev += dry
    out = finish_ambient(ext, ev, rng, target_rms=0.092)
    results.append(("amb-autumn", "秋日落叶沙沙", out, 1.0))

    # 8. amb-winter 冬天（寒风呼啸共振起伏 + 室内壁炉微弱燃烧噼啪）
    rng = np.random.default_rng(108)
    n_ext = N_AMB + N_XF
    centers = [240, 310, 390, 490, 610, 760]
    howl_l = wind_howl_bank(n_ext, rng, centers)
    howl_r = wind_howl_bank(n_ext, rng, [c * 1.06 for c in centers])
    low_w = lowpass(colored_noise(n_ext, rng, 0.8), 220)
    ext = np.stack([howl_l * 0.16 + low_w * 0.12, howl_r * 0.16 + np.roll(low_w, int(1.1 * SR)) * 0.12], axis=1)
    ev = np.zeros((N_AMB, 2))
    # 壁炉暖底（低频炉火呼吸）
    fire_bed = lowpass(colored_noise(N_AMB, rng, 0.85), 420)
    ev[:, 0] += fire_bed * 0.022
    ev[:, 1] += np.roll(fire_bed, int(0.02 * SR)) * 0.022
    crack = fire_crackles(rng, AMBIENT_SEC, n_pops=55, level=0.042, t_start=0.05, t_end=AMBIENT_SEC - 0.05)
    add_at(ev, crack, 0, pan=0.12, gain=1.0, circular=True)
    # 壁炉偏右前方室内声像：加一点中心暖感
    out = finish_ambient(ext, ev, rng, target_rms=0.082, peak_cap=0.5)
    results.append(("amb-winter", "冬日寒风壁炉", out, 1.0))

    # 9. amb-snow 雪天
    rng = np.random.default_rng(109)
    ext = lowpass(wind_bed(N_AMB + N_XF, rng, low_rms=0.06, rustle_rms=0.002, gust_depth=0.3), 420, order=3)
    ev = np.zeros((N_AMB, 2))
    # 极轻雪粒落地细沙
    sand = np.zeros(N_AMB)
    for _ in range(700):
        gd = float(rng.uniform(0.012, 0.035))
        gn = int(gd * SR)
        gt = np.arange(gn) / SR
        sg = lowpass(bandpass(rng.normal(0, 1, gn), 1200, 4200), 3600) * np.exp(-gt / (gd * 0.4)) * np.minimum(1, gt / 0.003)
        add_at(sand, sg, int(rng.integers(0, N_AMB)), gain=float(rng.uniform(0.002, 0.007)), circular=True)
    ev[:, 0] += sand
    ev[:, 1] += np.roll(sand, int(0.013 * SR)) * 0.92
    out = finish_ambient(ext, ev, rng, target_rms=0.048, peak_cap=0.38)
    results.append(("amb-snow", "雪天柔风落雪", out, 1.2))

    # 10. amb-polar-day 极昼（高原清澈微风 + 稀疏鸟鸣）
    rng = np.random.default_rng(110)
    ext = wind_bed(N_AMB + N_XF, rng, low_rms=0.075, rustle_rms=0.022, gust_depth=0.38)
    # 高原空气清澈高频感（极轻）
    air = bandpass(rng.normal(0, 1, N_AMB + N_XF), 1200, 4500, order=2) * 0.012
    ext[:, 0] += air
    ext[:, 1] += np.roll(air, int(2.2 * SR))
    ev = np.zeros((N_AMB, 2))
    place_ambient_birds(ev, rng, count=4, gain=0.11, base_range=(2800, 4000), distant=0.45)
    out = finish_ambient(ext, ev, rng, target_rms=0.078)
    results.append(("amb-polar-day", "极昼高原清风", out, 1.1))

    # 11. amb-polar-night 极夜（极地低鸣风 + 极光低频共振垫音 55–110Hz）
    rng = np.random.default_rng(111)
    n_ext = N_AMB + N_XF
    pl = wind_howl_bank(n_ext, rng, [62, 82, 105, 138], lfo_rates=(0.11, 0.16, 0.07))
    pr = wind_howl_bank(n_ext, rng, [66, 86, 112, 145], lfo_rates=(0.12, 0.14, 0.08))
    sub = lowpass(colored_noise(n_ext, rng, 0.95), 95) * 0.15
    ext = np.stack([pl * 0.11 + sub, pr * 0.11 + np.roll(sub, int(0.8 * SR))], axis=1)
    # 极光般低频失谐共振叠层（严格周期频率 55, 82.5, 110Hz + 拍频微失谐在循环首尾交叉淡化平滑）
    t = np.arange(N_AMB) / SR
    aur = np.zeros((N_AMB, 2))
    freqs = [55.0, 55.375, 82.5, 82.625, 110.0, 110.75]
    for i, f in enumerate(freqs):
        slow_env = 0.5 + 0.5 * np.sin(2 * np.pi * t / AMBIENT_SEC * (i % 3 + 1) + i * 1.1)
        tone = np.sin(2 * np.pi * f * t + i * 0.7) * (0.4 + 0.6 * slow_env)
        gl, gr = pan_gains(-0.6 + 1.2 * (i / (len(freqs) - 1)))
        aur[:, 0] += tone * gl * 0.008
        aur[:, 1] += tone * gr * 0.008
    out = finish_ambient(ext, aur, rng, target_rms=0.068, peak_cap=0.45)
    results.append(("amb-polar-night", "极夜极地低鸣", out, 1.3))

    # 12. amb-meteor 流星雨夜
    rng = np.random.default_rng(112)
    ext = lowpass(wind_bed(N_AMB + N_XF, rng, low_rms=0.065, rustle_rms=0.004, gust_depth=0.25), 700, order=3)
    ev = np.zeros((N_AMB, 2))
    # 偶发微弱流星划过空气嘶鸣尾音（带通噪声中心频率下滑 + 声像扫掠）
    for t0, dur_m, pan_a, pan_b, gain_m in [(0.7, 1.25, -0.75, 0.35, 0.03), (4.6, 1.05, 0.65, -0.4, 0.024)]:
        n_m = int(dur_m * SR)
        tm = np.arange(n_m) / SR
        u = tm / dur_m
        fc_curve = 5200 * (1.0 - u) + 750 * u
        # 时变中心频率通过三段带通交叉淡化实现（稳定无爆音）
        b_hi = bandpass(rng.normal(0, 1, n_m), 2800, 6800, order=2)
        b_mid = bandpass(rng.normal(0, 1, n_m), 1200, 3200, order=2)
        b_lo = bandpass(rng.normal(0, 1, n_m), 380, 1300, order=2)
        sig = b_hi * np.clip(1 - u * 1.5, 0, 1) + b_mid * np.clip(1 - np.abs(u - 0.45) * 2.2, 0, 1) + b_lo * np.clip(u * 1.4 - 0.3, 0, 1)
        swell = np.sin(np.pi * np.minimum(1.0, u * 1.05)) ** 1.4 * np.exp(-u * 1.6)
        sig = sig * swell
        start = int(t0 * SR)
        for j in range(n_m):
            idx = (start + j) % N_AMB
            p = pan_a + (pan_b - pan_a) * u[j]
            gl, gr = pan_gains(p)
            ev[idx, 0] += sig[j] * gl * gain_m
            ev[idx, 1] += sig[j] * gr * gain_m
    # 极远微弱虫鸣点缀静谧
    for t_sec in [1.9, 3.4, 6.2]:
        add_at(ev, cricket_chirp(rng, 4600), int(t_sec * SR), pan=-0.5, gain=0.012, circular=True)
    out = finish_ambient(ext, ev, rng, target_rms=0.055, peak_cap=0.42)
    results.append(("amb-meteor", "流星静谧夜空", out, 1.3))

    return results


# ---------------------------------------------------------------------------
# 22 个交互音效
# ---------------------------------------------------------------------------
def build_sfx():
    items = []

    def reg(sid, zh, sig, dur_sec, max_voices, room_wet=0.10, peak=0.54):
        target_n = int(round(dur_sec * SR))
        sig = np.asarray(sig, dtype=np.float64).reshape(-1)
        if len(sig) < target_n:
            sig = np.pad(sig, (0, target_n - len(sig)))
        else:
            sig = sig[:target_n]
        if room_wet > 0:
            det_seed = (sum(ord(c) for c in sid) * 131) % 100000 + 7
            ir = make_room_ir(np.random.default_rng(det_seed), rt60=0.28 if dur_sec < 0.6 else 0.36, length=0.45)
            sig = apply_reverb_mono(sig, ir, wet=room_wet)
        sig = normalize_sfx(sig, peak_target=peak)
        # 重新硬截到目标长度并保证末端无爆点（normalize_sfx 已做末端淡化）
        items.append((sid, zh, sig, float(dur_sec), max_voices))

    # 1. 木地板轻柔脚步 0.32s（柔和低频木共鸣 + 轻地板摩擦，可连播不刺耳）
    rng = np.random.default_rng(201)
    dur = 0.32
    n = int(dur * SR)
    t = np.arange(n) / SR
    knock = np.zeros(n)
    k_raw = wood_knock(rng, f_mul=1.06, decay_scale=0.85)
    knock[:min(n, len(k_raw))] = k_raw[:min(n, len(k_raw))]
    rub = bandpass(rng.normal(0, 1, n), 400, 1900, order=2) * np.exp(-t / 0.025) * np.minimum(1, t / 0.006) * 0.35
    sig = knock * 0.85 + rub
    sig = lowpass(sig, 3800, order=3)
    reg("sfx-step-wood", "木地板轻脚步", sig, dur, 4, room_wet=0.08, peak=0.50)

    # 2. 翻书页纸摩擦 0.62s
    rng = np.random.default_rng(202)
    dur = 0.62
    n = int(dur * SR)
    t = np.arange(n) / SR
    w = rng.normal(0, 1, n)
    p1 = bandpass(w, 900, 3200, order=2)
    p2 = bandpass(w, 2600, 6800, order=2)
    u = t / dur
    # 掀页-翻掠-落定三段包络
    sweep_env = np.exp(-0.5 * ((u - 0.42) / 0.20) ** 2)
    lift_env = np.exp(-0.5 * ((u - 0.12) / 0.07) ** 2) * 0.5
    settle_env = np.exp(-0.5 * ((u - 0.78) / 0.09) ** 2) * 0.55
    # 纸纤维颗粒质感
    gran = 0.55 + 0.65 * np.abs(smooth_rand(n, rng, 75.0))
    sig = (p1 * (sweep_env + lift_env + settle_env) + p2 * sweep_env * 0.45) * gran
    sig *= np.minimum(1.0, t / 0.008)
    reg("sfx-page", "翻书纸页摩擦", sig, dur, 2, room_wet=0.08, peak=0.50)

    # 3. 书本放上木桌 0.42s
    rng = np.random.default_rng(203)
    dur = 0.42
    n = int(dur * SR)
    sig = wood_knock(rng, f_mul=0.86, decay_scale=1.25)
    # 书本纸页厚实闷响与封面接触
    tt = np.arange(n) / SR
    cover = lowpass(rng.normal(0, 1, n), 650) * np.exp(-tt / 0.028) * np.minimum(1, tt / 0.004) * 0.9
    pages_flutter = bandpass(rng.normal(0, 1, n), 1400, 4200) * np.exp(-0.5 * ((tt - 0.075) / 0.022) ** 2) * 0.22
    sig = np.pad(sig, (0, max(0, n - len(sig))))[:n] * 0.8 + cover + pages_flutter
    reg("sfx-book-place", "书本轻放木桌", sig, dur, 3, room_wet=0.11, peak=0.54)

    # 4. 喝水吞咽与杯沿轻碰 0.9s
    rng = np.random.default_rng(204)
    dur = 0.9
    n = int(dur * SR)
    sig = np.zeros(n)
    # 杯沿极轻陶瓷碰响（模态高泛音，音量轻）
    clink_t = np.arange(int(0.16 * SR)) / SR
    clink = (np.sin(2 * np.pi * 2180 * clink_t) * np.exp(-clink_t / 0.032)
             + 0.5 * np.sin(2 * np.pi * 3560 * clink_t) * np.exp(-clink_t / 0.02)
             + 0.3 * np.sin(2 * np.pi * 5120 * clink_t) * np.exp(-clink_t / 0.012)) * 0.22
    clink *= np.minimum(1.0, clink_t / 0.0015)
    add_at(sig, clink, int(0.03 * SR), gain=0.5)
    # 两次柔和吞咽水声（共振腔体液滴滑动，非湿恶心音）
    for st, f_b, g_s in [(0.2, 330, 1.0), (0.46, 295, 0.85)]:
        sd = 0.15
        nt = np.arange(int(sd * SR)) / SR
        u = nt / sd
        f_sw = f_b * (1.35 - 0.45 * u)
        ph = 2 * np.pi * np.cumsum(f_sw) / SR
        tone = np.sin(ph) * np.exp(-0.5 * ((u - 0.4) / 0.28) ** 2)
        slosh = bandpass(rng.normal(0, 1, len(nt)), 420, 1500, order=2) * np.exp(-0.5 * ((u - 0.5) / 0.25) ** 2) * 0.6
        glug = tone * 0.8 + slosh
        add_at(sig, glug, int(st * SR), gain=0.55 * g_s)
    add_at(sig, clink, int(0.77 * SR), gain=0.28)
    sig = lowpass(sig, 7500)
    reg("sfx-drink", "喝水吞咽杯碰", sig, dur, 1, room_wet=0.12, peak=0.52)

    # 5. 倒水/液态流动 1.8s
    rng = np.random.default_rng(205)
    dur = 1.8
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    # 湍流主声：随液面上升共振腔体频率上移
    stream_a = bandpass(rng.normal(0, 1, n), 280, 950, order=2)
    stream_b = bandpass(rng.normal(0, 1, n), 900, 2600, order=2)
    hiss = bandpass(rng.normal(0, 1, n), 1800, 5600, order=2)
    flutter = 0.7 + 0.3 * smooth_rand(n, rng, 14.0)
    pitch_shift_env = u  # 腔体上升由后层 bloops 和滤波权重表现
    body = stream_a * (1.1 - 0.45 * u) + stream_b * (0.45 + 0.55 * u)
    sig = (body * 0.9 + hiss * 0.32) * flutter
    # 倒水气泡 bloop 群：频率随液位上升（420Hz -> 1050Hz）
    for k in range(210):
        tk = float(rng.uniform(0.0, dur - 0.05))
        prog = tk / dur
        fb = (380 + 620 * prog) * float(rng.uniform(0.75, 1.3))
        bl = bubble_bloop(rng, f0=fb, dur=float(rng.uniform(0.018, 0.042)))
        add_at(sig, bl, int(tk * SR), gain=float(rng.uniform(0.08, 0.24)))
    # 起止包络
    sig *= np.minimum(1.0, t / 0.07) * np.minimum(1.0, (dur - t) / 0.22)
    sig = lowpass(sig, 8000)
    reg("sfx-water-pour", "倒水流动声", sig, dur, 2, room_wet=0.1, peak=0.52)

    # 6. 水滴清脆叮咚 0.45s
    rng = np.random.default_rng(206)
    dur = 0.45
    sig = np.zeros(int(dur * SR))
    drop = water_drop_grain(rng, f0=980, dur=0.11)
    # 强化纯澈共鸣尾
    add_at(sig, drop, int(0.02 * SR), gain=1.0)
    add_at(sig, water_drop_grain(rng, f0=1560, dur=0.055), int(0.105 * SR), gain=0.36)
    add_at(sig, water_drop_grain(rng, f0=2080, dur=0.04), int(0.168 * SR), gain=0.2)
    # 水面细微回响
    sig = apply_reverb_mono(sig, make_room_ir(rng, rt60=0.42, length=0.4), wet=0.2)
    reg("sfx-water-drop", "水滴清脆叮咚", sig, dur, 6, room_wet=0.0, peak=0.52)

    # 7. 水面涟漪拍击 0.85s
    rng = np.random.default_rng(207)
    dur = 0.85
    sig = np.zeros(int(dur * SR))
    for i, (st, g_s) in enumerate([(0.02, 1.0), (0.15, 0.78), (0.28, 0.62), (0.42, 0.46), (0.57, 0.32), (0.7, 0.2)]):
        wd = float(rng.uniform(0.12, 0.2))
        nw = int(wd * SR)
        tw = np.arange(nw) / SR
        wash = bandpass(rng.normal(0, 1, nw), 480, 2100, order=2) * (np.sin(np.pi * tw / wd) ** 1.6)
        # 细泡共鸣点缀
        add_at(sig, wash, int(st * SR), gain=0.38 * g_s)
        add_at(sig, bubble_bloop(rng, f0=520 + i * 75, dur=0.032), int((st + 0.03) * SR), gain=0.18 * g_s)
    sig = lowpass(sig, 5200)
    reg("sfx-ripple", "水面涟漪轻拍", sig, dur, 4, room_wet=0.12, peak=0.50)

    # 8. 电灯开关咔哒 0.2s
    rng = np.random.default_rng(208)
    dur = 0.2
    sig = np.zeros(int(dur * SR))
    for st, g_s in [(0.012, 1.0), (0.042, 0.62)]:
        nt = np.arange(int(0.06 * SR)) / SR
        click_n = bandpass(rng.normal(0, 1, len(nt)), 1200, 7800, order=2) * np.exp(-nt / 0.0028)
        body_m = (np.sin(2 * np.pi * 2650 * nt) * np.exp(-nt / 0.009)
                  + 0.6 * np.sin(2 * np.pi * 4100 * nt) * np.exp(-nt / 0.005)
                  + 0.4 * np.sin(2 * np.pi * 920 * nt) * np.exp(-nt / 0.012))
        click = (click_n * 1.3 + body_m * 0.45) * np.minimum(1.0, nt / 0.0006)
        add_at(sig, click, int(st * SR), gain=0.55 * g_s)
    sig = lowpass(sig, 10500)
    reg("sfx-switch", "电灯开关咔哒", sig, dur, 3, room_wet=0.1, peak=0.56)

    # 9. 木抽屉滑轨滑出与停住 1.1s
    rng = np.random.default_rng(209)
    dur = 1.1
    n = int(dur * SR)
    t = np.arange(n) / SR
    slide_dur = 0.78
    us = np.clip(t / slide_dur, 0, 1)
    # 滑轨速度包络：起-匀速-缓停
    speed_env = np.minimum(1.0, t / 0.09) * np.clip((slide_dur - t) / 0.12, 0, 1)
    friction = bandpass(rng.normal(0, 1, n), 380, 2300, order=2)
    # 木轨粘滑微振纹理
    stick_slip = 0.72 + 0.28 * np.sin(2 * np.pi * (11.0 + 3.0 * us) * t) * (0.5 + 0.5 * smooth_rand(n, rng, 18.0))
    rumble = lowpass(rng.normal(0, 1, n), 320) * 0.6
    slide_sig = (friction * 0.85 + rumble * 0.4) * speed_env * stick_slip
    stop = np.zeros(n)
    kn = wood_knock(rng, f_mul=0.9, decay_scale=1.05)
    add_at(stop, kn, int(0.78 * SR), gain=0.85)
    sig = slide_sig * 0.75 + stop
    sig = lowpass(sig, 4500)
    reg("sfx-drawer", "木抽屉滑轨推拉", sig, dur, 2, room_wet=0.12, peak=0.52)

    # 10. 木门开启合页轻响 1.5s
    rng = np.random.default_rng(210)
    dur = 1.5
    n = int(dur * SR)
    sig = np.zeros(n)
    # 把手轻咔（开头）
    add_at(sig, wood_knock(rng, f_mul=2.4, decay_scale=0.32), int(0.03 * SR), gain=0.38)
    # 两段自然合页吱呀：受控窄带摩擦脉冲串经木/金属共振，音量克制不刺耳
    for st, cdur, f_base, g_c in [(0.14, 0.46, 320, 0.32), (0.66, 0.36, 270, 0.24)]:
        nc = int(cdur * SR)
        tc = np.arange(nc) / SR
        uc = tc / cdur
        # 不规则粘滑基频 90–170Hz 激励共振
        f_rate = 115 + 45 * np.sin(np.pi * uc) + 18 * smooth_rand(nc, rng, 16.0)
        ph = 2 * np.pi * np.cumsum(f_rate) / SR
        exc = np.where(np.sin(ph) > 0.86, 1.0, 0.0) * rng.normal(0.4, 1.0, nc)
        creak = (bandpass(exc, 520, 1150, order=2) * 1.4
                 + bandpass(exc, 1150, 2300, order=2) * 0.8
                 + bandpass(rng.normal(0, 1, nc), 600, 1800, order=2) * 0.06)
        env = np.sin(np.pi * uc) ** 0.8
        creak = lowpass(creak, 4200) * env
        add_at(sig, creak, int(st * SR), gain=g_c)
    # 门扇空气位移轻响
    air_n = int(0.5 * SR)
    air = lowpass(bandpass(rng.normal(0, 1, air_n), 150, 700), 900) * np.sin(np.pi * np.arange(air_n) / air_n) ** 2
    add_at(sig, air, int(0.55 * SR), gain=0.18)
    sig = lowpass(sig, 5000)
    reg("sfx-door-wood", "木门合页轻响", sig, dur, 2, room_wet=0.13, peak=0.50)

    # 11. 窗帘布环滑轨与布料窸窣 1.4s
    rng = np.random.default_rng(211)
    dur = 1.4
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    # 三段推帘包络
    push_env = (np.exp(-0.5 * ((t - 0.26) / 0.13) ** 2)
                + 0.85 * np.exp(-0.5 * ((t - 0.66) / 0.14) ** 2)
                + 0.6 * np.exp(-0.5 * ((t - 1.02) / 0.12) ** 2))
    cloth = cloth_rustle(rng, dur, intensity=1.0, fc_lo=750, fc_hi=4600)
    sig += cloth * push_env * 0.75
    # 布环在滑杆上的细金属滑碰声
    for i, tr_pos in enumerate([0.16, 0.29, 0.41, 0.58, 0.71, 0.85, 0.97, 1.09]):
        nt = np.arange(int(0.07 * SR)) / SR
        ring = (np.sin(2 * np.pi * (3150 + i * 130) * nt) * np.exp(-nt / 0.014)
                + 0.5 * np.sin(2 * np.pi * 4720 * nt) * np.exp(-nt / 0.008)) * 0.16
        ring += bandpass(rng.normal(0, 1, len(nt)), 2000, 6000) * np.exp(-nt / 0.005) * 0.25
        add_at(sig, ring, int(tr_pos * SR), gain=0.38)
    sig = lowpass(sig, 7500)
    reg("sfx-curtain", "窗帘滑环布料", sig, dur, 2, room_wet=0.1, peak=0.50)

    # 12. 玻璃风铃清脆泛音敲击（非谐和音列单音 + 微伴敲）1.8s
    rng = np.random.default_rng(212)
    dur = 1.8
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    # 非谐和音列候选基频（Hz）
    scale_bases = [1174.66, 1318.51, 1479.98, 1661.22, 1864.66, 2093.0, 2349.32]
    f0 = float(scale_bases[int(rng.integers(0, len(scale_bases)))])
    # 自由棒/玻璃管非谐和模态比
    modes = [(1.0, 1.0, 0.85), (2.756, 0.36, 0.48), (5.404, 0.16, 0.26), (8.933, 0.06, 0.14)]
    for mult, amp, tau in modes:
        f_m = f0 * mult
        if f_m > 15000:
            continue
        # 微双拍频让玻璃音色晶莹
        tone = np.sin(2 * np.pi * f_m * t) + 0.35 * np.sin(2 * np.pi * (f_m * 1.0018) * t + 0.5)
        sig += amp * tone * np.exp(-t / tau)
    atk = np.minimum(1.0, t / 0.0025)
    strike = bandpass(rng.normal(0, 1, n), 2500, 9000) * np.exp(-t / 0.002) * 0.18
    sig = (sig * atk + strike) * 0.6
    # 单次敲击单音符：不叠其它基频音符，仅保留玻璃管自身非谐和模态泛音与空间混响
    sig *= np.minimum(1.0, (dur - t) / 0.25)
    sig = lowpass(sig, 14000)
    reg("sfx-chime-glass", "玻璃风铃轻敲", sig, dur, 5, room_wet=0.16, peak=0.54)

    # 13. 水晶星核魔法泛音铃音（钟体模态 + 缓慢失谐拍频闪耀）2.2s
    rng = np.random.default_rng(213)
    dur = 2.2
    n = int(dur * SR)
    t = np.arange(n) / SR
    f0 = 1046.5
    modes = [(1.0, 1.0, 1.05), (2.0, 0.32, 0.78), (2.405, 0.42, 0.7), (3.16, 0.22, 0.52),
             (4.07, 0.15, 0.38), (5.43, 0.09, 0.25), (6.79, 0.05, 0.18)]
    sig = np.zeros(n)
    for i, (mult, amp, tau) in enumerate(modes):
        fm = f0 * mult
        # 每模态带一对微失谐分音产生星光般慢拍
        for det, w_a in [(1.0, 0.65), (1.0012 + i * 0.0002, 0.35)]:
            sig += amp * w_a * np.sin(2 * np.pi * fm * det * t + rng.uniform(0, 0.3)) * np.exp(-t / tau)
    # 起音柔和光晕涌起
    atk = np.minimum(1.0, t / 0.006) * (1.0 - np.exp(-t / 0.03))
    sig *= atk
    # 水晶星核高频星尘微光（非旋律，随机闪烁单音）
    for st in [0.03, 0.11, 0.23, 0.37]:
        tt = np.arange(int(0.5 * SR)) / SR
        sp = np.sin(2 * np.pi * float(rng.choice([3136.0, 3520.0, 4186.0, 4698.6])) * tt) * np.exp(-tt / 0.14) * 0.04
        add_at(sig, sp * np.minimum(1, tt / 0.003), int(st * SR))
    # 长混响尾并平滑收束
    ir = make_room_ir(rng, rt60=1.1, length=1.2)
    sig = apply_reverb_mono(sig, ir, wet=0.35)
    sig *= np.minimum(1.0, (dur - t) / 0.4)
    sig = lowpass(sig, 15500)
    reg("sfx-bell-star", "水晶星核铃音", sig, dur, 4, room_wet=0.0, peak=0.54)

    # 14. 光尘绽放柔和气泡破裂音 0.35s
    rng = np.random.default_rng(214)
    dur = 0.35
    sig = np.zeros(int(dur * SR))
    for st, fb, gs in [(0.008, 720, 1.0), (0.034, 1050, 0.72), (0.062, 1380, 0.5), (0.092, 1820, 0.32)]:
        pop = water_drop_grain(rng, f0=fb, dur=0.036)
        add_at(sig, pop, int(st * SR), gain=0.62 * gs)
    # 柔和绽放气声与微光闪点
    n = int(dur * SR)
    t = np.arange(n) / SR
    bloom = bandpass(rng.normal(0, 1, n), 2200, 7500) * np.exp(-t / 0.06) * np.minimum(1, t / 0.004) * 0.25
    twk = np.sin(2 * np.pi * 3520 * t) * np.exp(-t / 0.09) * 0.06 * np.minimum(1, t / 0.003)
    sig += bloom + twk
    reg("sfx-particle-pop", "光尘气泡绽放", sig, dur, 6, room_wet=0.1, peak=0.52)

    # 15. 液态流光/魔法水波涌动 1.2s
    rng = np.random.default_rng(215)
    dur = 1.2
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    env = np.sin(np.pi * u) ** 1.2
    flow = bandpass(rng.normal(0, 1, n), 260, 1350, order=2) * (0.6 + 0.4 * smooth_rand(n, rng, 12.0))
    shimmer_noise = bandpass(rng.normal(0, 1, n), 2400, 6800, order=2) * 0.18
    sig = (flow + shimmer_noise) * env
    # 涌动气泡上滑串
    for k in range(34):
        tk = float(rng.uniform(0.02, 0.95))
        fb = float(rng.uniform(360, 1100)) * (1.0 + 0.3 * tk)
        add_at(sig, bubble_bloop(rng, f0=fb, dur=float(rng.uniform(0.025, 0.05))), int(tk * SR), gain=0.11)
    # 柔和流光泛音滑移（非旋律，单一连续谐波簇缓慢上扬）
    glide = 1.0 + 0.08 * np.sin(np.pi * u)
    ph1 = 2 * np.pi * np.cumsum(392.0 * glide) / SR
    ph2 = 2 * np.pi * np.cumsum(588.4 * glide) / SR
    ph3 = 2 * np.pi * np.cumsum(784.5 * glide) / SR
    pad = (np.sin(ph1) * 0.5 + np.sin(ph2) * 0.35 + np.sin(ph3) * 0.25) * env * 0.14
    sig += pad
    sig = lowpass(sig, 8500)
    reg("sfx-liquid-magic", "魔法液态流光", sig, dur, 3, room_wet=0.2, peak=0.52)

    # 16. 壁炉点燃爆燃轻响 0.85s
    rng = np.random.default_rng(216)
    dur = 0.85
    n = int(dur * SR)
    t = np.arange(n) / SR
    # 点燃呼燃低中频气流涌起后衰减
    whoosh = (lowpass(rng.normal(0, 1, n), 260) * 1.2 + bandpass(rng.normal(0, 1, n), 240, 1300, order=2) * 0.6)
    w_env = (1.0 - np.exp(-t / 0.045)) * np.exp(-t / 0.28)
    sig = whoosh * w_env
    # 点燃伴随密集火噼啪（前密后疏）
    pops = fire_crackles(rng, dur, n_pops=28, level=0.7, t_start=0.015, t_end=0.68)
    sig += pops
    sig = lowpass(sig, 7000)
    reg("sfx-fire-crackle", "壁炉点燃噼啪", sig, dur, 3, room_wet=0.14, peak=0.55)

    # 17. 流星划过许愿光效 1.6s
    rng = np.random.default_rng(217)
    dur = 1.6
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    # 空气划过嘶鸣：三段带通随轨迹重心转移（低起-中高掠空-柔尾）
    b1 = bandpass(rng.normal(0, 1, n), 450, 1400, order=2)
    b2 = bandpass(rng.normal(0, 1, n), 1600, 4800, order=2)
    b3 = bandpass(rng.normal(0, 1, n), 4500, 9500, order=2)
    whoosh = (b1 * (0.5 + 0.8 * u) + b2 * np.exp(-0.5 * ((u - 0.42) / 0.22) ** 2) * 1.2
              + b3 * np.exp(-0.5 * ((u - 0.3) / 0.18) ** 2) * 0.7)
    w_env = (1.0 - np.exp(-t / 0.08)) * np.exp(-np.maximum(0, t - 0.22) / 0.38)
    sig = whoosh * w_env * 0.65
    # 许愿星尘闪烁（少量高频清脆微音散布，非旋律琶音，音高随机非音阶排列）
    for _ in range(22):
        st = float(rng.uniform(0.1, 1.15))
        f_sp = float(rng.uniform(2300, 5600))
        ts = np.arange(int(0.18 * SR)) / SR
        sp = (np.sin(2 * np.pi * f_sp * ts) + 0.25 * np.sin(2 * np.pi * f_sp * 2.02 * ts)) * np.exp(-ts / float(rng.uniform(0.025, 0.06)))
        sp *= np.minimum(1.0, ts / 0.0015)
        add_at(sig, sp, int(st * SR), gain=float(rng.uniform(0.05, 0.14)))
    # 温暖低微光底托（55/110Hz 谐波轻铺，不构成旋律）
    sub = np.sin(2 * np.pi * 110 * t) * 0.12 * w_env
    sig += sub
    sig = lowpass(sig, 13000)
    reg("sfx-firework-meteor", "流星许愿光效", sig, dur, 3, room_wet=0.22, peak=0.53)

    # 18. 全息面板打开轻柔空气展开音 0.5s
    rng = np.random.default_rng(218)
    dur = 0.5
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    # 空气展开（带通重心上展）
    air_a = bandpass(rng.normal(0, 1, n), 300, 1200, order=2)
    air_b = bandpass(rng.normal(0, 1, n), 1400, 4200, order=2)
    env = np.sin(np.pi * np.minimum(1.0, u * 1.08)) ** 1.3 * np.exp(-u * 1.4)
    sig = (air_a * (1 - u) + air_b * u) * env * 0.85
    # 轻柔全息上扬纯音（单音连续滑移，非旋律）
    f_gl = 520 + 320 * np.sin(np.pi * np.minimum(1.0, u * 1.4)) * 0.5 + 120 * u
    ph = 2 * np.pi * np.cumsum(f_gl) / SR
    sig += np.sin(ph) * env * 0.2 + np.sin(2 * ph) * env * 0.05
    # 展开定位轻叮
    tp = np.arange(int(0.25 * SR)) / SR
    ping = np.sin(2 * np.pi * 1760 * tp) * np.exp(-tp / 0.08) * np.minimum(1, tp / 0.002) * 0.14
    add_at(sig, ping, int(0.1 * SR))
    sig = lowpass(sig, 9000)
    reg("sfx-ui-open", "面板展开轻音", sig, dur, 3, room_wet=0.1, peak=0.50)

    # 19. 全息面板关闭收缩音 0.35s
    rng = np.random.default_rng(219)
    dur = 0.35
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    env = np.exp(-u * 4.2) * np.minimum(1.0, t / 0.004)
    air = bandpass(rng.normal(0, 1, n), 500, 4200, order=2)
    # 收缩频移由高频带与低频带此消彼长
    hi = bandpass(rng.normal(0, 1, n), 2200, 6000, order=2)
    lo = bandpass(rng.normal(0, 1, n), 280, 1000, order=2)
    sig = (hi * (1 - u) ** 2 + lo * u) * env * 0.75
    f_gl = 680 - 330 * u
    ph = 2 * np.pi * np.cumsum(f_gl) / SR
    sig += np.sin(ph) * env * 0.18
    # 收束软触点
    ts = np.arange(int(0.08 * SR)) / SR
    tap = np.sin(2 * np.pi * 880 * ts) * np.exp(-ts / 0.018) * 0.2
    add_at(sig, tap, int(0.19 * SR))
    sig = lowpass(sig, 8500)
    reg("sfx-ui-close", "面板收缩轻音", sig, dur, 3, room_wet=0.08, peak=0.50)

    # 20. 天气时空转换低频吸气+空气展开声 2.5s
    rng = np.random.default_rng(220)
    dur = 2.5
    n = int(dur * SR)
    t = np.arange(n) / SR
    inhale_end = 0.92
    sig = np.zeros(n)
    # 阶段一：低频吸气（反向包络聚拢，共振频率由低向高吸入）
    n1 = int(inhale_end * SR)
    u1 = np.arange(n1) / n1
    inh_lo = lowpass(rng.normal(0, 1, n1), 240)
    inh_mid = bandpass(rng.normal(0, 1, n1), 220, 1200, order=2)
    inh_hi = bandpass(rng.normal(0, 1, n1), 900, 2800, order=2)
    rise = u1 ** 2.4
    inh = (inh_lo * (1 - 0.3 * u1) * 1.4 + inh_mid * rise + inh_hi * rise * 0.5) * rise
    inh *= np.minimum(1.0, (inhale_end - np.arange(n1) / SR) / 0.015)
    # 深沉次低频吸入涌浪 46->78Hz
    f_sub1 = 46 + 32 * u1
    sub1 = np.sin(2 * np.pi * np.cumsum(f_sub1) / SR) * rise * 0.55
    add_at(sig, inh + sub1, 0, gain=0.62)
    # 阶段二：时空空气展开（从吸气峰值向外释放，宽阔余韵缓衰）
    n2 = n - n1
    t2 = np.arange(n2) / SR
    u2 = t2 / (dur - inhale_end)
    bloom = (bandpass(rng.normal(0, 1, n2), 90, 520, order=2) * 1.2
             + bandpass(rng.normal(0, 1, n2), 480, 2200, order=2) * 0.8 * np.exp(-u2 * 1.8)
             + bandpass(rng.normal(0, 1, n2), 2000, 6800, order=2) * 0.25 * np.exp(-u2 * 3.0))
    bloom_env = (1.0 - np.exp(-t2 / 0.025)) * np.exp(-t2 / 0.52)
    f_sub2 = 78 - 26 * np.minimum(1.0, u2 * 1.4)
    sub2 = np.sin(2 * np.pi * np.cumsum(f_sub2) / SR) * np.exp(-t2 / 0.65) * 0.4
    # 极光般极轻高频时空空气泛音余晖（非旋律）
    halo = np.sin(2 * np.pi * (1760 + 18 * np.sin(2 * np.pi * 0.7 * t2)) * t2) * np.exp(-t2 / 0.55) * 0.03
    add_at(sig, (bloom * bloom_env + sub2 * bloom_env + halo) * 0.72, n1, gain=1.0)
    sig = lowpass(sig, 11000)
    reg("sfx-weather-shift", "天气时空转换", sig, dur, 1, room_wet=0.2, peak=0.56)

    # 21. 咀嚼轻响 1.2s（干酥脆咬碎颗粒，避免湿腻口内音）1.2s
    rng = np.random.default_rng(221)
    dur = 1.2
    sig = np.zeros(int(dur * SR))
    for bite_st, g_b in [(0.06, 1.0), (0.41, 0.9), (0.77, 0.75)]:
        cd = float(rng.uniform(0.11, 0.15))
        nc = int(cd * SR)
        tc = np.arange(nc) / SR
        uc = tc / cd
        # 脆裂微爆裂脉冲群 + 带通干声（高频酥脆、低中频柔和）
        imp = (rng.random(nc) < 0.085).astype(float) * rng.normal(0.8, 0.4, nc)
        crackle = signal.lfilter([1.0], [1.0, -0.6], imp) * 0.6
        body = bandpass(rng.normal(0, 1, nc), 1100, 4200, order=2) * 0.45
        crisp = bandpass(crackle, 900, 4800, order=2)
        env = np.sin(np.pi * uc) ** 0.7
        chew = (crisp + body) * env
        # 极轻的下颌软体支撑（低通，绝不湿闷）
        soft_body = lowpass(rng.normal(0, 1, nc), 480) * env * 0.18
        add_at(sig, chew + soft_body, int(bite_st * SR), gain=0.5 * g_b)
    sig = highpass(sig, 700, order=2)
    sig = lowpass(sig, 6200, order=2)
    reg("sfx-eat", "清脆咀嚼轻响", sig, dur, 2, room_wet=0.07, peak=0.48)

    # 22. 伸懒腰衣料摩擦窸窣 1.0s（纯织物噪声，无人声基频）1.0s
    rng = np.random.default_rng(222)
    dur = 1.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    r1 = cloth_rustle(rng, dur, intensity=1.0, fc_lo=520, fc_hi=3600)
    r2 = cloth_rustle(rng, dur, intensity=1.0, fc_lo=1100, fc_hi=5600)
    # 两段舒展推衣料包络
    wave1 = np.exp(-0.5 * ((t - 0.25) / 0.13) ** 2)
    wave2 = np.exp(-0.5 * ((t - 0.68) / 0.15) ** 2)
    sig = r1 * (wave1 + 0.8 * wave2) * 0.8 + r2 * (0.4 * wave1 + wave2) * 0.35
    # 衣扣/缝线轻擦微响两粒
    for st in [0.21, 0.63]:
        nt = np.arange(int(0.04 * SR)) / SR
        tick = bandpass(rng.normal(0, 1, len(nt)), 1600, 4200) * np.exp(-nt / 0.007) * 0.15
        add_at(sig, tick, int(st * SR), gain=0.4)
    sig = bandpass(sig, 260, 6500, order=2)
    reg("sfx-yawn-stretch", "衣料舒展窸窣", sig, dur, 2, room_wet=0.09, peak=0.50)

    return items


# ---------------------------------------------------------------------------
# WAV 写出、Vorbis 编码与尺寸/峰值自适配
# ---------------------------------------------------------------------------
def write_wav_pcm16(path, audio):
    audio = np.asarray(audio, dtype=np.float64)
    audio = np.clip(audio, -0.999, 0.999)
    pcm = (audio * 32767.0).round().astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1 if audio.ndim == 1 else audio.shape[1])
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def decode_peak_and_sr(ogg_path):
    cmd = [FFMPEG, "-v", "error", "-i", str(ogg_path), "-f", "f32le", "-acodec", "pcm_f32le", "-"]
    raw = subprocess.check_output(cmd)
    arr = np.frombuffer(raw, dtype=np.float32)
    if len(arr) == 0:
        return 0.0, 0.0
    return float(np.max(np.abs(arr))), float(np.sqrt(np.mean(arr.astype(np.float64) ** 2)))


def encode_vorbis(wav_path, out_path, channels, is_ambient):
    q_list = AMB_Q_CANDIDATES if is_ambient else SFX_Q_CANDIDATES
    size_limit = AMB_SIZE_LIMIT if is_ambient else SFX_SIZE_LIMIT
    chosen_q = None
    chosen_size = None
    peak_after = 0.0
    for idx, q in enumerate(q_list):
        cmd = [
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
            "-i", str(wav_path),
            "-c:a", "libvorbis", "-q:a", str(q),
            "-ar", str(SR), "-ac", str(channels),
            "-map_metadata", "-1", str(out_path)
        ]
        subprocess.run(cmd, check=True)
        size = out_path.stat().st_size
        peak_after, _ = decode_peak_and_sr(out_path)
        chosen_q, chosen_size = q, size
        if size <= size_limit and peak_after <= PEAK_CEIL:
            break
    # 若编码后峰值超过安全线，回压 WAV 重编码最高可用 q
    if peak_after > PEAK_CEIL:
        with wave.open(str(wav_path), "rb") as wf:
            raw = wf.readframes(wf.getnframes())
            ch = wf.getnchannels()
        arr = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
        if ch == 2:
            arr = arr.reshape(-1, 2)
        arr = arr * (0.62 / max(peak_after, 1e-6))
        write_wav_pcm16(wav_path, arr)
        subprocess.run([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
            "-i", str(wav_path), "-c:a", "libvorbis", "-q:a", str(chosen_q),
            "-ar", str(SR), "-ac", str(channels), "-map_metadata", "-1", str(out_path)
        ], check=True)
        chosen_size = out_path.stat().st_size
        peak_after, _ = decode_peak_and_sr(out_path)
    return chosen_q, chosen_size, peak_after


def verify_manifest_labels(d):
    for k, v in list(d.get("ambient", {}).items()) + list(d.get("sfx", {}).items()):
        lbl = v["zhLabel"]
        assert all("\u4e00" <= ch <= "\u9fff" for ch in lbl), f"zhLabel 非纯中文: {k} {lbl}"


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    WAV_DIR.mkdir(parents=True, exist_ok=True)

    manifest = {
        "version": 1,
        "basePath": "/world/audio/",
        "sampleRate": SR,
        "format": "ogg-vorbis",
        "ambient": {},
        "sfx": {},
        "triggers": {
            "footstep": ["sfx-step-wood"],
            "book-open": ["sfx-page"],
            "page-turn": ["sfx-page"],
            "book-place": ["sfx-book-place"],
            "drink-water": ["sfx-drink"],
            "water-pour": ["sfx-water-pour"],
            "water-drop": ["sfx-water-drop"],
            "water-ripple": ["sfx-ripple"],
            "light-switch": ["sfx-switch"],
            "drawer-open": ["sfx-drawer"],
            "door-open": ["sfx-door-wood"],
            "curtain-slide": ["sfx-curtain"],
            "wind-chime": ["sfx-chime-glass"],
            "star-core": ["sfx-bell-star"],
            "particle-bloom": ["sfx-particle-pop"],
            "liquid-magic": ["sfx-liquid-magic"],
            "fireplace-ignite": ["sfx-fire-crackle"],
            "meteor-wish": ["sfx-firework-meteor"],
            "panel-open": ["sfx-ui-open"],
            "panel-close": ["sfx-ui-close"],
            "weather-change": ["sfx-weather-shift"],
            "character-eat": ["sfx-eat"],
            "character-stretch": ["sfx-yawn-stretch"]
        },
        "sceneAmbient": {
            "dawn": "amb-dawn",
            "noon": "amb-noon",
            "night": "amb-night",
            "rain": "amb-rain",
            "spring": "amb-spring",
            "summer": "amb-summer",
            "autumn": "amb-autumn",
            "winter": "amb-winter",
            "snow": "amb-snow",
            "polar-day": "amb-polar-day",
            "polar-night": "amb-polar-night",
            "meteor": "amb-meteor"
        }
    }

    stats = {"ambient": [], "sfx": []}

    print("== 合成 12 个立体声环境声 ==")
    for aid, zh, sig, xf_sec in build_ambients():
        wav_path = WAV_DIR / f"{aid}.wav"
        ogg_path = OUT_DIR / f"{aid}.ogg"
        write_wav_pcm16(wav_path, sig)
        q, size, pk = encode_vorbis(wav_path, ogg_path, 2, True)
        pk_db = 20 * math.log10(max(pk, 1e-9))
        manifest["ambient"][aid] = {
            "file": f"{aid}.ogg",
            "path": f"/world/audio/{aid}.ogg",
            "zhLabel": zh,
            "durationSec": AMBIENT_SEC,
            "loop": True,
            "crossfadeSec": xf_sec
        }
        stats["ambient"].append({"id": aid, "bytes": size, "q": q, "peakDbfs": round(pk_db, 2)})
        print(f"  {aid}: {size} B ({size/1024:.1f} KiB), q={q}, 编码后峰值 {pk_db:.2f} dBFS")

    print("== 合成 22 个单声道交互音效 ==")
    for sid, zh, sig, dur_sec, max_voices in build_sfx():
        wav_path = WAV_DIR / f"{sid}.wav"
        ogg_path = OUT_DIR / f"{sid}.ogg"
        write_wav_pcm16(wav_path, sig)
        q, size, pk = encode_vorbis(wav_path, ogg_path, 1, False)
        pk_db = 20 * math.log10(max(pk, 1e-9))
        manifest["sfx"][sid] = {
            "file": f"{sid}.ogg",
            "path": f"/world/audio/{sid}.ogg",
            "zhLabel": zh,
            "durationSec": dur_sec,
            "maxVoices": max_voices
        }
        stats["sfx"].append({"id": sid, "bytes": size, "q": q, "peakDbfs": round(pk_db, 2), "durationSec": dur_sec})
        print(f"  {sid}: {size} B ({size/1024:.1f} KiB), q={q}, dur={dur_sec}s, 编码后峰值 {pk_db:.2f} dBFS")

    verify_manifest_labels(manifest)
    manifest_path = OUT_DIR / "audio-manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    all_files = [p for p in OUT_DIR.iterdir() if p.is_file()]
    total_bytes = sum(p.stat().st_size for p in all_files)
    ogg_bytes = sum(p.stat().st_size for p in all_files if p.suffix == ".ogg")
    stats["totalFilesInAudioDir"] = len(all_files)
    stats["totalBytesInAudioDir"] = total_bytes
    stats["oggBytes"] = ogg_bytes
    (WORK_DIR / "build-stats.json").write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"完成：音频目录文件 {len(all_files)} 个（ogg 34 + manifest 1），总字节 {total_bytes}（{total_bytes/1024/1024:.3f} MiB）")


if __name__ == "__main__":
    main()
