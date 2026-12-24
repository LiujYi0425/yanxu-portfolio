# 场景声与交互声合成审查报告（audio-designer）

- 角色：`audio-designer`（场景声与交互声合成师）
- 任务板编号：#32（音频信号合成与压缩产物部分）
- 完成日期：2026-12-24
- 合成脚本：`scripts/world-lab/generate-audio.py`（纯 Python + numpy/scipy 信号合成，固定随机种子可复现）
- 验证脚本：`scripts/world-lab/verify-audio.mjs`（Node `child_process.execFileSync` 调用 ffprobe/ffmpeg，退出码 0）
- 成品目录：`public/world/audio/`（仅包含 34 个 `.ogg` 与 1 个 `audio-manifest.json`，共 35 个文件）
- 中间产物目录：`D:/PRISM-World-Lab/runtime/audio-work/`（中间 WAV、`generate.log`、`verify.log`、`build-stats.json`）

## 1. 边界与内容红线自查

- **G0 边界闸**：未修改、移动或删除仓库任何既有文件（`src/`、`package.json`、`package-lock.json`、`tests/` 均未触碰；`package*.json` 在开工前已存在的他人工作区改动保持原样）；未触碰 `D:/SD`、`D:/sculta`、`D:/Blender`、`D:/ComfyUI` 等目录；未执行 `pip install`（实测环境自带 numpy 2.4.6、scipy 1.18.0、ffmpeg/ffprobe 8.1）。所有写入仅限任务卡授权的 4 类路径。
- **内容与版权闸**：34 个音频 100% 由代码从零合成，未读取、采样或混用任何外部录音/音乐/音效素材，版权来源干净。无背景音乐旋律（极夜仅含任务卡明确指定的 55–110 Hz 极低音量失谐低频环境氛围共振叠层；风铃/水晶铃均为单次模态敲击而非旋律序列）；无人声、说话声、唱歌声；`sfx-yawn-stretch` 严格使用纯织物摩擦噪声（不含人声基频与共振峰轨迹）；`sfx-eat` 采用 700–6200 Hz 干酥脆裂颗粒而非湿腻口内音。
- **G4 中文闸**：`audio-manifest.json` 中全部 34 个 `zhLabel` 均为纯中文字符（正则 `^[\u4e00-\u9fff]+$`，零拉丁字母、零数字与标点），由验证脚本逐项断言通过。

## 2. 信号合成方法（自然感与抗刺耳设计）

1. **基础噪声与风床**：FFT 频谱整形生成粉红/布朗噪声（避免白噪直出的刺耳高频），Butterworth SOS 零状态分段带通/低通塑形；阵风包络以 8 秒周期整数倍正弦 LFO 与随机平滑慢包络驱动，叶响层叠加 2.6 Hz 簇级与 22 Hz 细碎摩擦双重包络调制，形成“风一阵阵吹过树叶”的自然起伏而非静态嘶声。
2. **鸟鸣（dawn / spring / polar-day）**：正弦相位累积的频率连续滑移（上滑、下滑、拱形、复合四类轮廓）+ 32–52 Hz 微颤音 + 二三次低比例谐波 + 6% 带通气息噪声 + 平滑非线性起音/释音包络，配合 95 ms 户外早期反射与声像散布，避免“电子哔哔声”。
3. **虫鸣与蝉鸣（night / summer / meteor）**：夜间蟋蟀为 4.15–4.68 kHz 窄带载波、每串 3–5 个 24 ms 脉冲、串间隔随机 0.75–1.95 s，左右虫群分簇；夏季蝉鸣为 4 个 3.4–6.8 kHz 窄带噪声群，AM 频率 60/72/84/96 Hz（8 秒整周期整数周期数），快慢包络严格周期化，叠加低频热风底。
4. **雨、雷、炉火（rain / winter / snow / fire）**：雨滴用 80 种预合成冲击颗粒（带通噪声短衰减 + 小气泡上扫频）共约 9,100 次圆环散射，分近景与远景两层；远雷以 12–20 s 随机间隔在连续虚拟时间轴生成（6.8 s 多峰低频隆隆包络，135 Hz 低通布朗噪声），再按 8 s 周期圆环取模折叠并包裹跨接缝尾音；冬日壁炉为低频炉火呼吸底 + 55 粒微爆裂噼啪，置于呼啸寒风（6 频段窄带共振权重交叠实现中心频率缓慢起伏）之内。
5. **交互声物理建模**：
   - 木质（脚步、放书、抽屉停位）：多模态阻尼正弦（98/172/265/430/690 Hz 附近缩放）+ 短木纤维噪声 + 软起音（3.5 ms），低通 3.8–4.5 kHz 保证脚步连播不刺耳。
   - 水声（水滴、涟漪、倒水、魔法液态）：水滴采用 Minnaert 气泡振荡特征的正弦指数上扫频（频率约 1.25–1.55 倍上扫）加微水花起音；倒水与液态流光的 `bubble_bloop` 上扫气泡群频率随时间上升模拟容器液位上升，叠加湍流共振带与气压嘶声。
   - 玻璃风铃与水晶星核：非谐和玻璃管模态比 `[1, 2.756, 5.404, 8.933]`（基频从非谐和音列 `[1174.66 … 2349.32]` Hz 固定种子选取）与水晶模态比 `[1, 2, 2.405, 3.16, 4.07, 5.43, 6.79]` 加微失谐双分音拍频，单次敲击单音符，FFT 卷积混响尾平滑收束。
   - 纸页、抽屉滑轨、合页、窗帘、衣物、咀嚼：滤波噪声受速度/摩擦颗粒包络调制；合页用粘滑脉冲串激励带通共振；衣物与咀嚼纯冲击/摩擦纹理合成。
   - 物理室内声统一施加 FFT 卷积房间脉冲响应混响（RT60 0.28–0.36 s，湿声比例 0.07–0.22）保持卧室声学一致性；魔法/光尘类使用更长混响尾。
6. **无缝循环交叉淡化（环境声）**：
   - 长度 `N + F`（8 s + 1 s 交叉淡化段）的非周期连续底床通过等功率交叉淡化 `crossfade_loop`（`out[:F] = ext[N:N+F]·cos θ + ext[:F]·sin θ`，首样本精确等于 `ext[N]`，紧接末样本 `out[N-1]=ext[N-1]`）转为严格 N 周期信号。
   - 离散事件（鸟鸣、虫鸣、雨滴、远雷、壁炉噼啪等）直接以圆环索引取模加入长度为 N 的事件层（事件尾音跨接缝回卷，本身严格 N 周期），与交叉淡化后的底床相加，因此交叉淡化区**不产生能量凹陷**，事件起点**不被淡入削弱**。
   - 交叉淡化后的最终低通柔化在 `[mix, mix]` 双周期拼接序列上执行因果滤波并截取后半段，消除滤波器零初始状态在第 0 号样本造成的冷启动暂态跳变（开发中发现并修复的真实缺陷）。
   - 环境声 L/R 声道相关系数介于 -0.21 至 0.54，立体声宽度真实且单声道折叠安全。

## 3. 编码、电平与体积实测

- 编码：Ogg Vorbis（`libvorbis`），全部 44100 Hz；环境声立体声 2 声道，交互声单声道 1 声道。
- 编码质量：环境声 12 个**全部以首选 `-q:a 3` 一次达标**；交互声 22 个**全部以首选 `-q:a 4` 一次达标**（无需降级 q 或采样率）。
- 峰值归一：脚本在编码后立即用 ffmpeg 解码为 `f32le` 检测真实有损编码后峰值，保证 ≤ -3 dBFS 且无削波。实测 34 个文件解码后峰值全部位于 **-15.30 至 -4.66 dBFS**（|sample|max ≤ 0.587，远小于 0.95）。

### 3.1 环境声清单（12 个，均 8.00 s、2 声道、44100 Hz、q=3）

| 文件 | 中文标签 | 字节数 | KiB | 编码后峰值 dBFS |
| --- | --- | --- | --- | --- |
| `amb-dawn.ogg` | 清晨微风鸟鸣 | 111,001 | 108.4 | -6.75 |
| `amb-noon.ogg` | 正午暖阳微风 | 109,935 | 107.4 | -10.02 |
| `amb-night.ogg` | 静谧夜晚虫鸣 | 92,013 | 89.9 | -11.95 |
| `amb-rain.ogg` | 暴雨雨幕远雷 | 112,332 | 109.7 | -5.61 |
| `amb-spring.ogg` | 春日轻风鸟鸣 | 113,500 | 110.8 | -6.26 |
| `amb-summer.ogg` | 夏日蝉鸣热风 | 97,814 | 95.5 | -11.00 |
| `amb-autumn.ogg` | 秋日落叶沙沙 | 113,107 | 110.5 | -6.27 |
| `amb-winter.ogg` | 冬日寒风壁炉 | 103,489 | 101.1 | -10.53 |
| `amb-snow.ogg` | 雪天柔风落雪 | 82,817 | 80.9 | -15.30 |
| `amb-polar-day.ogg` | 极昼高原清风 | 111,023 | 108.4 | -7.68 |
| `amb-polar-night.ogg` | 极夜极地低鸣 | 74,554 | 72.8 | -14.19 |
| `amb-meteor.ogg` | 流星静谧夜空 | 76,327 | 74.5 | -12.76 |

单文件最大 113,500 B（110.8 KiB），同时低于 120,000 B 与 120 KiB 两种口径。

### 3.2 交互音效清单（22 个，均 1 声道、44100 Hz、q=4）

| 文件 | 中文标签 | 时长（s） | 字节数 | KiB | 编码后峰值 dBFS |
| --- | --- | --- | --- | --- | --- |
| `sfx-step-wood.ogg` | 木地板轻脚步 | 0.32 | 6,110 | 6.0 | -6.26 |
| `sfx-page.ogg` | 翻书纸页摩擦 | 0.62 | 9,420 | 9.2 | -6.54 |
| `sfx-book-place.ogg` | 书本轻放木桌 | 0.42 | 7,180 | 7.0 | -5.55 |
| `sfx-drink.ogg` | 喝水吞咽杯碰 | 0.90 | 11,190 | 10.9 | -5.73 |
| `sfx-water-pour.ogg` | 倒水流动声 | 1.80 | 20,061 | 19.6 | -6.22 |
| `sfx-water-drop.ogg` | 水滴清脆叮咚 | 0.45 | 7,521 | 7.3 | -6.01 |
| `sfx-ripple.ogg` | 水面涟漪轻拍 | 0.85 | 10,982 | 10.7 | -6.24 |
| `sfx-switch.ogg` | 电灯开关咔哒 | 0.20 | 5,579 | 5.4 | -5.10 |
| `sfx-drawer.ogg` | 木抽屉滑轨推拉 | 1.10 | 13,115 | 12.8 | -4.66 |
| `sfx-door-wood.ogg` | 木门合页轻响 | 1.50 | 15,116 | 14.8 | -5.98 |
| `sfx-curtain.ogg` | 窗帘滑环布料 | 1.40 | 16,413 | 16.0 | -6.18 |
| `sfx-chime-glass.ogg` | 玻璃风铃轻敲 | 1.80 | 17,696 | 17.3 | -5.37 |
| `sfx-bell-star.ogg` | 水晶星核铃音 | 2.20 | 21,504 | 21.0 | -5.31 |
| `sfx-particle-pop.ogg` | 光尘气泡绽放 | 0.35 | 6,919 | 6.8 | -6.09 |
| `sfx-liquid-magic.ogg` | 魔法液态流光 | 1.20 | 14,438 | 14.1 | -6.34 |
| `sfx-fire-crackle.ogg` | 壁炉点燃噼啪 | 0.85 | 11,338 | 11.1 | -5.17 |
| `sfx-firework-meteor.ogg` | 流星许愿光效 | 1.60 | 18,355 | 17.9 | -5.75 |
| `sfx-ui-open.ogg` | 面板展开轻音 | 0.50 | 8,042 | 7.9 | -5.82 |
| `sfx-ui-close.ogg` | 面板收缩轻音 | 0.35 | 6,815 | 6.7 | -6.24 |
| `sfx-weather-shift.ogg` | 天气时空转换 | 2.50 | 23,765 | 23.2 | -5.54 |
| `sfx-eat.ogg` | 清脆咀嚼轻响 | 1.20 | 13,469 | 13.2 | -6.60 |
| `sfx-yawn-stretch.ogg` | 衣料舒展窸窣 | 1.00 | 13,102 | 12.8 | -6.51 |

单文件最大 23,765 B（23.2 KiB），低于 40,000 B 与 40 KiB；所有指定精确时长的音效（0.9 / 1.8 / 1.4 / 1.8 / 2.2 / 0.35 / 1.2 / 1.6 / 0.5 / 0.35 / 2.5 / 1.2 / 1.0 s）容器时长精确匹配，且浏览器 `decodeAudioData` 解码后 PCM 时长偏差均在 Vorbis 块重叠容差 30 ms 内（如 `sfx-ripple` 解码样本对应 0.8722 s，尾端为极低电平重叠尾，远短于 3.5 s 上限）。

### 3.3 总体积

- `.ogg` 34 个合计：**1,476,042 B**（1.408 MiB）
- `audio-manifest.json`：8,964 B
- 音频目录 35 个文件总计：**1,485,006 B（1.416 MiB）**，低于 **2.0 MB（2,000,000 B 及 2 MiB 双口径）** 预算，为项目 `dist` 预算留有充足余量。

## 4. `verify-audio.mjs` 验证覆盖与运行结果

运行命令：
```bash
node scripts/world-lab/verify-audio.mjs
```
退出码：**0**（完整日志：`D:/PRISM-World-Lab/runtime/audio-work/verify.log`）。

验证项覆盖：
1. 目录纯净度：仅 `.ogg` 与 `audio-manifest.json`；12 个 `amb-*.ogg` + 22 个 `sfx-*.ogg` 全部存在且非 0 字节，无未登记孤儿文件。
2. `ffprobe` 元数据：`codec_name == "vorbis"`、采样率 44100、环境声 2 声道 / 交互声 1 声道、容器时长环境声 8.00 s（8–12 s 内）、交互声 0.15–3.5 s 且与指定精确时长和 `durationSec` 一致。
3. `ffmpeg` 解码 PCM 硬指标：最大绝对值 ≤ 0.95、峰值电平 ≤ -3.0 dBFS、非静音（RMS > -60 dBFS）、解码样本时长与容器时长一致（Vorbis 块容差 30 ms 内，兼顾浏览器 `AudioBuffer.duration`）。
4. 无缝循环验证（硬判据 + 相关性记录）：
   - 元数据断言 `loop === true` 且 `crossfadeSec` ≥ 0.3 s（本批为 0.9–1.3 s）；
   - 接缝样本跳变不超过接缝前后 ±30 ms 局部相邻样本步长最大值的 1.5 倍（实测比值 0.06–1.00，无咔哒尖峰）；
   - 前后 0.3 s 能量比在 [0.3, 3.2] 内，且首尾 0.3 s RMS 均在全曲 RMS 的 0.35–2.8 倍内（排除“首尾淡出静音伪装循环”）；
   - 同时输出前后 0.3 s Pearson 相关系数供审查参考（非周期随机自然段的前后段不必正相关，故不以相关系数正负做误判硬闸）；
   - 左右声道差信号 RMS > 0.002 且 L/R 相关系数 < 0.98（非伪立体声双单声道）。
5. `audio-manifest.json` 字段完整：`ambient` 恰为 12 个预期 id，`sfx` 为 22 个 id（≥20），`file`/`zhLabel`/`durationSec`/`maxVoices` 齐全合法，`zhLabel` 纯中文无拉丁字母，`triggers` 引用的音效 id 全部存在。
6. 体积闸：环境声 ≤ 120,000 B、交互声 ≤ 40,000 B、目录总计 ≤ 2,000,000 B 全部通过。

## 5. 下游引擎集成契约（供 3D 世界 Web Audio 模块使用）

`public/world/audio/audio-manifest.json` 结构：

```json
{
  "version": 1,
  "basePath": "/world/audio/",
  "sampleRate": 44100,
  "format": "ogg-vorbis",
  "ambient": {
    "amb-dawn": {
      "file": "amb-dawn.ogg",
      "path": "/world/audio/amb-dawn.ogg",
      "zhLabel": "清晨微风鸟鸣",
      "durationSec": 8.0,
      "loop": true,
      "crossfadeSec": 0.9
    }
  },
  "sfx": {
    "sfx-step-wood": {
      "file": "sfx-step-wood.ogg",
      "path": "/world/audio/sfx-step-wood.ogg",
      "zhLabel": "木地板轻脚步",
      "durationSec": 0.32,
      "maxVoices": 4
    }
  },
  "triggers": { "footstep": ["sfx-step-wood"], "page-turn": ["sfx-page"], "...": ["..."] },
  "sceneAmbient": { "dawn": "amb-dawn", "noon": "amb-noon", "meteor": "amb-meteor", "...": "..." }
}
```

- 播放地址：使用 `path`（完整 `/world/audio/<file>`）或 `basePath + file` 均可。
- 环境声循环：文件本身已做首尾无缝交叉淡化与圆环包裹，Web Audio 中直接设置 `AudioBufferSourceNode.loop = true` 即可无缝循环，无需额外循环区间偏移；场景切换建议引擎侧用 GainNode 做 0.6–1.5 s 交叉淡化。
- 交互声并发：`maxVoices` 给出建议最大同时发声数（如脚步 4、水滴 6、开关 3、喝水 1、天气转换 1），供引擎做声音池限流与偷声（voice stealing）。
- 运行时音频职责分界：本角色授权路径不含 `src/`，静音开关、主音量淡入淡出、浏览器首次用户手势 `AudioContext.resume()` 解锁属于前端 Web Audio 运行时（任务 #28/#32 集成侧）在 `src/` 内实现的职责；本批交付提供全部音频成品、循环元数据、并发声数与触发映射以支撑该运行时直接接入。

## 6. 角色通用阀门说明（`roles.json`）

- G0 边界、G2 版权（纯代码原创合成）、G4 中文标签：已由本角色实跑脚本核验通过。
- G1 来源：不涉及外部抓取素材或参考音频 URL（零外部素材）。
- G5 独立检查员 + 评分员审查（≥8.5/10）：按治理规则须由独立检查员与评分员角色执行，本角色不自行盖章打分；以上验证脚本输出与客观指标供其复核。

## 7. 结构化自检清单 JSON

```json
{
  "role": "audio-designer",
  "status": "passed-local-automated-verification",
  "boundaryViolations": 0,
  "existingFilesModifiedByThisRole": 0,
  "externalSampledAudioUsed": 0,
  "containsMusicMelody": false,
  "containsHumanVoice": false,
  "ambientCount": 12,
  "sfxCount": 22,
  "oggTotalCount": 34,
  "ambientFormat": { "codec": "vorbis", "sampleRate": 44100, "channels": 2, "durationSec": 8.0, "vorbisQ": "3", "seamlessLoopCrossfade": true },
  "sfxFormat": { "codec": "vorbis", "sampleRate": 44100, "channels": 1, "vorbisQ": "4" },
  "maxAmbientBytes": 113500,
  "maxSfxBytes": 23765,
  "audioDirFileCount": 35,
  "audioDirTotalBytes": 1485006,
  "audioDirBudgetBytes": 2000000,
  "peakRangeDbfs": [-15.3, -4.66],
  "peakCeilingSpecDbfs": -3.0,
  "noClippingMaxSampleAbs": 0.95,
  "zhLabelPureChinese": true,
  "verifyCommand": "node scripts/world-lab/verify-audio.mjs",
  "verifyExitCode": 0,
  "independentInspectorReviewRequired": true
}
```
