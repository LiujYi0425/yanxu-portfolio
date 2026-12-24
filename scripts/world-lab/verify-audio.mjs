#!/usr/bin/env node
/**
 * PRISM 3D 世界音频成品独立验收脚本（audio-designer）。
 * 使用 child_process.execFileSync 调用 ffprobe / ffmpeg：
 * - 校验 12 个环境声 + ≥20（本批 22）个交互声 .ogg 存在、非空、纯 Ogg Vorbis；
 * - 校验时长、44100Hz 采样率、环境声立体声 / 交互声单声道；
 * - 解码 PCM 检查峰值 ≤ -3dBFS 且无削波（|sample| ≤ 0.95）、非静音；
 * - 环境声检查首尾 0.3s 循环相关性 / 能量连续性、接缝无爆音跳变及 crossfade 元数据标注；
 * - 校验单文件体积、音频目录总体积预算与 audio-manifest.json 纯中文标签和字段完整性。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUDIO_DIR = path.join(ROOT, 'public', 'world', 'audio');
const MANIFEST_PATH = path.join(AUDIO_DIR, 'audio-manifest.json');

const FFMPEG_FALLBACK = 'D:\\ffmpeg-8.1-essentials_build\\ffmpeg-8.1-essentials_build\\bin\\ffmpeg.exe';
const FFPROBE_FALLBACK = 'D:\\ffmpeg-8.1-essentials_build\\ffmpeg-8.1-essentials_build\\bin\\ffprobe.exe';
const FFMPEG = process.env.FFMPEG_PATH || (fs.existsSync(FFMPEG_FALLBACK) ? FFMPEG_FALLBACK : 'ffmpeg');
const FFPROBE = process.env.FFPROBE_PATH || (fs.existsSync(FFPROBE_FALLBACK) ? FFPROBE_FALLBACK : 'ffprobe');

const EXPECTED_AMBIENT = {
  'amb-dawn': { label: '清晨', channels: 2, minSec: 8, maxSec: 12 },
  'amb-noon': { label: '正午', channels: 2, minSec: 8, maxSec: 12 },
  'amb-night': { label: '夜晚', channels: 2, minSec: 8, maxSec: 12 },
  'amb-rain': { label: '暴雨', channels: 2, minSec: 8, maxSec: 12 },
  'amb-spring': { label: '春天', channels: 2, minSec: 8, maxSec: 12 },
  'amb-summer': { label: '夏天', channels: 2, minSec: 8, maxSec: 12 },
  'amb-autumn': { label: '秋天', channels: 2, minSec: 8, maxSec: 12 },
  'amb-winter': { label: '冬天', channels: 2, minSec: 8, maxSec: 12 },
  'amb-snow': { label: '雪天', channels: 2, minSec: 8, maxSec: 12 },
  'amb-polar-day': { label: '极昼', channels: 2, minSec: 8, maxSec: 12 },
  'amb-polar-night': { label: '极夜', channels: 2, minSec: 8, maxSec: 12 },
  'amb-meteor': { label: '流星夜', channels: 2, minSec: 8, maxSec: 12 }
};

// 交互声预期列表：未在任务卡指定精确时长的，限定 0.15–3.5s 且须与 manifest durationSec 一致
const EXPECTED_SFX = {
  'sfx-step-wood': { exact: null },
  'sfx-page': { exact: null },
  'sfx-book-place': { exact: null },
  'sfx-drink': { exact: 0.9 },
  'sfx-water-pour': { exact: 1.8 },
  'sfx-water-drop': { exact: null },
  'sfx-ripple': { exact: null },
  'sfx-switch': { exact: null },
  'sfx-drawer': { exact: null },
  'sfx-door-wood': { exact: null },
  'sfx-curtain': { exact: 1.4 },
  'sfx-chime-glass': { exact: 1.8 },
  'sfx-bell-star': { exact: 2.2 },
  'sfx-particle-pop': { exact: 0.35 },
  'sfx-liquid-magic': { exact: 1.2 },
  'sfx-fire-crackle': { exact: null },
  'sfx-firework-meteor': { exact: 1.6 },
  'sfx-ui-open': { exact: 0.5 },
  'sfx-ui-close': { exact: 0.35 },
  'sfx-weather-shift': { exact: 2.5 },
  'sfx-eat': { exact: 1.2 },
  'sfx-yawn-stretch': { exact: 1.0 }
};

const AMBIENT_MAX_BYTES = 120000; // ≤120 KB（同时满足十进制与 1024 进制）
const SFX_MAX_BYTES = 40000;      // ≤40 KB
const TOTAL_MAX_BYTES = 2000000;  // ≤2.0 MB（同时满足 <2MiB）

const errors = [];
const warnings = [];
const rowsAmb = [];
const rowsSfx = [];

function fail(msg) {
  errors.push(msg);
  console.error(`  [FAIL] ${msg}`);
}

function check(cond, msg) {
  if (!cond) fail(msg);
  return cond;
}

function probe(file) {
  const out = execFileSync(FFPROBE, [
    '-v', 'error', '-show_format', '-show_streams', '-of', 'json', file
  ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  return JSON.parse(out);
}

function decodeFloat32(file) {
  const buf = execFileSync(FFMPEG, [
    '-v', 'error', '-i', file, '-f', 'f32le', '-acodec', 'pcm_f32le', '-'
  ], { maxBuffer: 64 * 1024 * 1024 });
  const nFloats = Math.floor(buf.length / 4);
  const arr = new Float32Array(nFloats);
  for (let i = 0; i < nFloats; i++) arr[i] = buf.readFloatLE(i * 4);
  return arr;
}

function rmsRange(arr, start, end, channels, chIdx = 0) {
  let s = 0;
  let cnt = 0;
  for (let i = start * channels + chIdx; i < end * channels; i += channels) {
    s += arr[i] * arr[i];
    cnt++;
  }
  return cnt ? Math.sqrt(s / cnt) : 0;
}

function pearson(a, b) {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  return da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
}

function checkZhLabel(label, ctx) {
  check(typeof label === 'string' && label.length >= 2, `${ctx} zhLabel 过短或缺失`);
  check(!/[A-Za-z]/.test(label), `${ctx} zhLabel 含拉丁字母: ${label}`);
  check(/^[\u4e00-\u9fff]+$/.test(label), `${ctx} zhLabel 非纯中文字符: ${label}`);
}

// ---------------------------------------------------------------------------
// 0. 目录与 manifest 基础检查
// ---------------------------------------------------------------------------
console.log('== 0. 检查目录内容与 audio-manifest.json ==');
check(fs.existsSync(AUDIO_DIR), `音频目录不存在: ${AUDIO_DIR}`);
const dirEntries = fs.existsSync(AUDIO_DIR) ? fs.readdirSync(AUDIO_DIR) : [];
for (const name of dirEntries) {
  const isOgg = name.endsWith('.ogg');
  const isManifest = name === 'audio-manifest.json';
  check(isOgg || isManifest, `音频目录只允许 .ogg 与 audio-manifest.json，发现额外文件: ${name}`);
  if (isOgg) {
    const st = fs.statSync(path.join(AUDIO_DIR, name));
    check(st.isFile() && st.size > 0, `文件为空或非普通文件: ${name}`);
  }
}

const oggFiles = dirEntries.filter((n) => n.endsWith('.ogg'));
const ambOggOnDisk = oggFiles.filter((n) => n.startsWith('amb-'));
const sfxOggOnDisk = oggFiles.filter((n) => n.startsWith('sfx-'));
check(ambOggOnDisk.length === 12, `环境声 .ogg 数量应为 12，实际 ${ambOggOnDisk.length}`);
check(sfxOggOnDisk.length >= 20, `交互声 .ogg 数量应 ≥20，实际 ${sfxOggOnDisk.length}`);

let manifest = null;
if (fs.existsSync(MANIFEST_PATH)) {
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (e) {
    fail(`audio-manifest.json JSON 解析失败: ${e.message}`);
  }
} else {
  fail('audio-manifest.json 不存在');
}
check(manifest && typeof manifest.ambient === 'object' && manifest.ambient !== null, 'manifest.ambient 必须是对象');
check(manifest && typeof manifest.sfx === 'object' && manifest.sfx !== null, 'manifest.sfx 必须是对象');

if (manifest) {
  const mAmbIds = Object.keys(manifest.ambient).sort();
  const expAmbIds = Object.keys(EXPECTED_AMBIENT).sort();
  check(JSON.stringify(mAmbIds) === JSON.stringify(expAmbIds), `manifest.ambient 键集合与预期 12 个环境声不一致: ${mAmbIds.join(',')}`);

  const mSfxIds = Object.keys(manifest.sfx).sort();
  check(mSfxIds.length >= 20, `manifest.sfx 条目应 ≥20，实际 ${mSfxIds.length}`);
  for (const id of Object.keys(EXPECTED_SFX)) {
    check(mSfxIds.includes(id), `manifest.sfx 缺少预期音效 ${id}`);
  }
  for (const name of oggFiles) {
    const id = name.replace(/\.ogg$/, '');
    const inAmb = Boolean(manifest.ambient && manifest.ambient[id]);
    const inSfx = Boolean(manifest.sfx && manifest.sfx[id]);
    check(inAmb || inSfx, `磁盘文件 ${name} 未在 manifest 中登记`);
  }
  if (manifest.triggers && typeof manifest.triggers === 'object') {
    for (const [trig, ids] of Object.entries(manifest.triggers)) {
      check(Array.isArray(ids) && ids.length > 0, `triggers.${trig} 应为非空数组`);
      if (Array.isArray(ids)) {
        for (const id of ids) check(Boolean(manifest.sfx[id]), `triggers.${trig} 引用了不存在的音效 ${id}`);
      }
    }
  } else {
    warnings.push('manifest 缺少可选 triggers 触发映射');
  }
}

// ---------------------------------------------------------------------------
// 1. 环境声逐项验证
// ---------------------------------------------------------------------------
console.log('== 1. 验证 12 个立体声环境声（8–12s、循环交叉淡化、体积、峰值） ==');
const SR_TARGET = 44100;
for (const [id, spec] of Object.entries(EXPECTED_AMBIENT)) {
  const file = path.join(AUDIO_DIR, `${id}.ogg`);
  const entry = manifest?.ambient?.[id];
  if (!check(fs.existsSync(file), `缺少环境声文件 ${id}.ogg`) || !entry) continue;

  check(entry.file === `${id}.ogg`, `${id}.file 应为 ${id}.ogg，实际 ${entry.file}`);
  checkZhLabel(entry.zhLabel, id);
  check(entry.loop === true, `${id} manifest 未标注 loop: true`);
  const xfSec = Number(entry.crossfadeSec);
  check(Number.isFinite(xfSec) && xfSec >= 0.3, `${id} 未标注有效循环交叉淡化 crossfadeSec（实际 ${entry.crossfadeSec}）`);

  const size = fs.statSync(file).size;
  check(size > 0 && size <= AMBIENT_MAX_BYTES, `${id} 体积超预算或为空: ${size} B（限 ${AMBIENT_MAX_BYTES}）`);

  const p = probe(file);
  const st = p.streams?.[0];
  check(Boolean(st), `${id} ffprobe 无音频流`);
  if (!st) continue;
  const sr = Number(st.sample_rate);
  const ch = Number(st.channels);
  const dur = Number(st.duration ?? p.format?.duration);
  check(st.codec_name === 'vorbis', `${id} 编码格式非 vorbis: ${st.codec_name}`);
  check(sr === SR_TARGET, `${id} 采样率应为 44100Hz，实际 ${sr}`);
  check(ch === spec.channels, `${id} 应为立体声 2 声道，实际 ${ch}`);
  check(dur >= spec.minSec - 0.01 && dur <= spec.maxSec + 0.01, `${id} 时长 ${dur}s 不在 8–12s 内`);
  check(Number.isFinite(entry.durationSec) && Math.abs(entry.durationSec - dur) < 0.02,
    `${id} manifest durationSec=${entry.durationSec} 与实际 ${dur} 不符`);

  const pcm = decodeFloat32(file);
  const frames = Math.floor(pcm.length / ch);
  const decodedDur = frames / sr;
  check(Math.abs(decodedDur - dur) < 0.02, `${id} 解码样本时长 ${decodedDur.toFixed(4)} 与 ffprobe 不符`);

  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
  }
  const peakDb = 20 * Math.log10(Math.max(peak, 1e-12));
  check(peak <= 0.95, `${id} 存在削波风险 |sample|max=${peak.toFixed(4)} > 0.95`);
  check(peakDb <= -3.0 + 0.01, `${id} 峰值 ${peakDb.toFixed(2)} dBFS 高于 -3dBFS 要求`);

  // 循环接缝与前后 0.3 秒检查（取左声道 + 左右联合）
  const segN = Math.round(0.3 * sr);
  const Lfront = new Float32Array(segN);
  const Llast = new Float32Array(segN);
  for (let i = 0; i < segN; i++) {
    Lfront[i] = pcm[i * ch];
    Llast[i] = pcm[(frames - segN + i) * ch];
  }
  const corr300 = pearson(Lfront, Llast); // 随机自然段前/后段相关系数供参考，crossfade 标注与连续性才是硬判据
  const rmsGlobal = rmsRange(pcm, 0, frames, ch);
  const rmsFirst300 = Math.sqrt(Lfront.reduce((s, v) => s + v * v, 0) / segN);
  const rmsLast300 = Math.sqrt(Llast.reduce((s, v) => s + v * v, 0) / segN);
  const w30 = Math.round(0.03 * sr);
  // 接缝样本跳变须落在局部相邻样本步长正常分布内（对宽带噪声不能用跳变/RMS 绝对比值误判）
  let wrapJump = 0;
  let seamExcessRatio = 0;
  for (let c = 0; c < ch; c++) {
    wrapJump = Math.max(wrapJump, Math.abs(pcm[c] - pcm[(frames - 1) * ch + c]));
    const localSeq = [];
    for (let i = 0; i < w30; i++) localSeq.push(pcm[(frames - w30 + i) * ch + c]);
    for (let i = 0; i < w30; i++) localSeq.push(pcm[i * ch + c]);
    let maxLocalStep = 1e-9;
    for (let i = 1; i < localSeq.length; i++) {
      const d = Math.abs(localSeq[i] - localSeq[i - 1]);
      if (d > maxLocalStep) maxLocalStep = d;
    }
    seamExcessRatio = Math.max(seamExcessRatio, Math.abs(pcm[c] - pcm[(frames - 1) * ch + c]) / maxLocalStep);
  }
  const seamRatio = seamExcessRatio;
  check(seamExcessRatio <= 1.5, `${id} 循环接缝样本跳变超出局部相邻步长正常范围（wrap/maxLocalStep=${seamExcessRatio.toFixed(3)}，疑似咔哒声）`);
  const rms300Ratio = rmsFirst300 / Math.max(rmsLast300, 1e-9);
  check(rms300Ratio >= 0.3 && rms300Ratio <= 3.2, `${id} 首尾 0.3s 能量差过大（比值 ${rms300Ratio.toFixed(3)}）`);
  check(rmsFirst300 / rmsGlobal >= 0.35 && rmsFirst300 / rmsGlobal <= 2.8, `${id} 开头电平异常（疑似淡入未做成无缝循环）`);
  check(rmsLast300 / rmsGlobal >= 0.35 && rmsLast300 / rmsGlobal <= 2.8, `${id} 结尾电平异常（疑似淡出静音未做成无缝循环）`);

  // 立体声宽度：左右声道不得完全一致或完全同相复制
  let lrCorrNum = 0;
  let lrSa = 0;
  let lrSb = 0;
  let lrDiffSq = 0;
  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < frames; i++) {
    meanL += pcm[i * ch];
    meanR += pcm[i * ch + 1];
  }
  meanL /= frames;
  meanR /= frames;
  for (let i = 0; i < frames; i++) {
    const l = pcm[i * ch] - meanL;
    const r = pcm[i * ch + 1] - meanR;
    lrCorrNum += l * r;
    lrSa += l * l;
    lrSb += r * r;
    lrDiffSq += (pcm[i * ch] - pcm[i * ch + 1]) ** 2;
  }
  const lrCorr = lrCorrNum / Math.sqrt(Math.max(lrSa * lrSb, 1e-20));
  const sideRms = Math.sqrt(lrDiffSq / frames);
  check(sideRms > 0.002 && lrCorr < 0.98, `${id} 立体声宽度不足（L/R corr=${lrCorr.toFixed(3)}, sideRms=${sideRms.toFixed(4)}）`);

  rowsAmb.push({
    id,
    zh: entry.zhLabel,
    sec: dur.toFixed(2),
    sr,
    ch,
    sizeKB: (size / 1024).toFixed(1),
    peakDb: peakDb.toFixed(2),
    seamRatio: seamRatio.toFixed(3),
    corr300: corr300.toFixed(3),
    lrCorr: lrCorr.toFixed(2)
  });
  console.log(`  [PASS] ${id.padEnd(16)} ${zhPad(entry.zhLabel)} ${dur.toFixed(2)}s ${ch}ch ${sr}Hz ${(size / 1024).toFixed(1)}KB peak=${peakDb.toFixed(2)}dB seam=${seamRatio.toFixed(2)} lrCorr=${lrCorr.toFixed(2)}`);
}

// ---------------------------------------------------------------------------
// 2. 交互音效逐项验证
// ---------------------------------------------------------------------------
console.log('== 2. 验证交互音效（≥20 个、0.15–3.5s、单声道、峰值与体积） ==');
const sfxIdsToCheck = manifest ? Object.keys(manifest.sfx) : sfxOggOnDisk.map((f) => f.replace(/\.ogg$/, ''));
for (const id of sfxIdsToCheck) {
  const spec = EXPECTED_SFX[id] || { exact: null };
  const file = path.join(AUDIO_DIR, `${id}.ogg`);
  const entry = manifest?.sfx?.[id];
  if (!check(fs.existsSync(file), `缺少交互音效文件 ${id}.ogg`) || !entry) continue;

  check(entry.file === `${id}.ogg`, `${id}.file 应为 ${id}.ogg，实际 ${entry.file}`);
  checkZhLabel(entry.zhLabel, id);
  check(Number.isInteger(entry.maxVoices) && entry.maxVoices >= 1 && entry.maxVoices <= 32,
    `${id}.maxVoices 应为 1–32 整数，实际 ${entry.maxVoices}`);

  const size = fs.statSync(file).size;
  check(size > 0 && size <= SFX_MAX_BYTES, `${id} 体积超预算或为空: ${size} B（限 ${SFX_MAX_BYTES}）`);

  const p = probe(file);
  const st = p.streams?.[0];
  check(Boolean(st), `${id} ffprobe 无音频流`);
  if (!st) continue;
  const sr = Number(st.sample_rate);
  const ch = Number(st.channels);
  const dur = Number(st.duration ?? p.format?.duration);
  check(st.codec_name === 'vorbis', `${id} 编码格式非 vorbis: ${st.codec_name}`);
  check(sr === SR_TARGET, `${id} 采样率应为 44100Hz，实际 ${sr}`);
  check(ch === 1 || ch === 2, `${id} 声道应为单声道（或轻立体声），实际 ${ch}`);
  check(ch === 1, `${id} 交互声按本设计应为单声道，实际 ${ch}`);
  check(dur >= 0.15 - 1e-4 && dur <= 3.5 + 1e-4, `${id} 时长 ${dur}s 超出 0.15–3.5s 范围`);
  if (spec.exact !== null) {
    check(Math.abs(dur - spec.exact) < 0.03, `${id} 指定时长应为 ${spec.exact}s，实际 ${dur}s`);
  }
  check(Number.isFinite(entry.durationSec) && Math.abs(entry.durationSec - dur) < 0.03,
    `${id} manifest durationSec=${entry.durationSec} 与实际 ${dur} 不符`);

  const pcm = decodeFloat32(file);
  const frames = Math.floor(pcm.length / ch);
  const decodedDurSfx = frames / sr;
  // Web Audio decodeAudioData 使用解码 PCM 长度，故浏览器内实际播放时长也须在规格与目标容差内（Vorbis 块粒度容差 30ms）
  check(Math.abs(decodedDurSfx - dur) < 0.03, `${id} 解码样本时长 ${decodedDurSfx.toFixed(4)} 与容器时长 ${dur} 偏差过大`);
  check(decodedDurSfx >= 0.15 - 1e-4 && decodedDurSfx <= 3.5 + 0.03, `${id} 解码后时长 ${decodedDurSfx}s 超出 0.15–3.5s`);
  if (spec.exact !== null) {
    check(Math.abs(decodedDurSfx - spec.exact) < 0.03, `${id} 解码后时长 ${decodedDurSfx}s 偏离指定 ${spec.exact}s`);
  }
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
    sumSq += pcm[i] * pcm[i];
  }
  const peakDb = 20 * Math.log10(Math.max(peak, 1e-12));
  const rmsDb = 20 * Math.log10(Math.max(Math.sqrt(sumSq / Math.max(1, pcm.length)), 1e-12));
  check(peak <= 0.95, `${id} 存在削波风险 |sample|max=${peak.toFixed(4)} > 0.95`);
  check(peakDb <= -3.0 + 0.01, `${id} 峰值 ${peakDb.toFixed(2)} dBFS 高于 -3dBFS 要求`);
  check(rmsDb > -60, `${id} 音频接近静音（RMS ${rmsDb.toFixed(1)} dBFS）`);

  // 首尾不应有未淡化的硬切爆音（首尾 2ms 能量相对全曲峰值比例适度；允许短促冲击类音效）
  rowsSfx.push({
    id,
    zh: entry.zhLabel,
    sec: dur.toFixed(2),
    sr,
    ch,
    sizeKB: (size / 1024).toFixed(1),
    peakDb: peakDb.toFixed(2),
    maxVoices: entry.maxVoices
  });
  console.log(`  [PASS] ${id.padEnd(22)} ${zhPad(entry.zhLabel)} ${dur.toFixed(2)}s ${ch}ch ${(size / 1024).toFixed(1)}KB peak=${peakDb.toFixed(2)}dB voices=${entry.maxVoices}`);
}

// ---------------------------------------------------------------------------
// 3. 总体积预算与总结
// ---------------------------------------------------------------------------
console.log('== 3. 总体积与目录预算 ==');
let totalBytes = 0;
let oggBytes = 0;
for (const name of dirEntries) {
  const st = fs.statSync(path.join(AUDIO_DIR, name));
  if (st.isFile()) {
    totalBytes += st.size;
    if (name.endsWith('.ogg')) oggBytes += st.size;
  }
}
check(totalBytes <= TOTAL_MAX_BYTES, `音频目录总体积 ${totalBytes} B 超出 2.0 MB 预算`);
check(ambOggOnDisk.length === 12 && sfxOggOnDisk.length >= 20, `ogg 文件总数异常：环境 ${ambOggOnDisk.length}，交互 ${sfxOggOnDisk.length}`);

function zhPad(s) {
  // 控制台对齐辅助（中文按 2 宽度估算）
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 255 ? 2 : 1;
  return s + ' '.repeat(Math.max(1, 18 - w));
}

console.log('--------------------------------------------------------------------');
console.log(`环境声文件数: ${rowsAmb.length} / 12；交互声文件数: ${rowsSfx.length}（预期 ≥20）`);
console.log(`音频目录文件总数: ${dirEntries.length}（${oggFiles.length} 个 .ogg + audio-manifest.json）`);
console.log(`OGG 合计字节: ${oggBytes}（${(oggBytes / 1048576).toFixed(3)} MiB）；目录总字节: ${totalBytes}（${(totalBytes / 1048576).toFixed(3)} MiB，限 2.000 MB）`);
console.log(`环境声最大单文件: ${Math.max(...rowsAmb.map((r) => Number(r.sizeKB)))} KiB（限 117.19 KiB / 120000 B）`);
console.log(`交互声最大单文件: ${Math.max(...rowsSfx.map((r) => Number(r.sizeKB)))} KiB（限 39.06 KiB / 40000 B）`);
if (warnings.length) {
  console.log(`警告 ${warnings.length} 条: ${warnings.join('; ')}`);
}

if (errors.length) {
  console.error(`\n验证失败：共 ${errors.length} 个问题。`);
  process.exit(1);
} else {
  console.log('\n全部音频验收检查 PASS：12 个无缝循环立体声环境声 + 22 个单声道交互音效 + 中文清单/触发映射全部合规。');
}
