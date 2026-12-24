#!/usr/bin/env python3
"""Generate bedroom wall art textures via local Stable Diffusion WebUI (isolated lab config).

Strict zero-pollution rules:
- Never writes inside D:/SD/sd-webui-aki-v4.10 (all config/cache/temp/out paths redirected).
- Only kills the WebUI process tree it started itself.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(r"d:\Codebuddy作品\作品集")
SD_DIR = Path(r"D:\SD\sd-webui-aki-v4.10")
SD_PYTHON = SD_DIR / "python" / "python.exe"
LAB = Path(r"D:\PRISM-World-Lab")
LAB_CFG = LAB / "runtime" / "sd-config"
LAB_OUT = LAB / "runtime" / "sd-out"
LAB_TEMP = LAB / "runtime" / "sd-temp"
LAB_LOG = LAB / "runtime" / "sd-gen"
PNG_DIR = LAB / "library" / "concept" / "sd-art"
JPG_DIR = ROOT / "public" / "world" / "textures" / "art"
LEDGER_PATH = ROOT / "docs" / "world-lab" / "sd-art-ledger.json"
REPORT_PATH = ROOT / "docs" / "world-lab" / "reviews" / "sd-art-report.md"
BASELINE_PATH = LAB / ".cache" / "baseline-snapshot.json"
PID_FILE = LAB_LOG / "webui.pid"
SD_META = "D:/SD/sd-webui-aki-v4.10"

PORT = 7865
BASE_URL = f"http://127.0.0.1:{PORT}"
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

NEG_COMMON = (
    "text, letters, words, typography, alphabet, numbers, digits, labels, captions, "
    "calligraphy, inscription, signature, watermark, logo, stamp, frame, picture frame, "
    "border, decorative border, margin, mockup, wall hanging, easel, lowres, low quality, "
    "blurry, out of focus, jpeg artifacts, compression artifacts, ugly, deformed, messy, cluttered"
)

MODEL_LEOSAM = "LEOSAM_HelloWorld_新世界___SDXL大模型_v7.0.safetensors"
MODEL_JUGGERNAUT = "juggernautXL_ragnarokBy.safetensors"
MODEL_GHOSTMIX = "GhostMix鬼混_V2.0.safetensors"
MODEL_DREAMSHAPER = "dreamshaper_8.safetensors"  # SD1.5 architecture despite SDXL folder

ART_SPECS = [
    {
        "id": "art-aurora-watercolor",
        "file": "art-aurora-watercolor.jpg",
        "titleZh": "极光与雪山湖泊水彩厚涂插画",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 768, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "masterpiece fine art watercolor and gouache painting of vivid aurora borealis curtains "
            "in luminous teal, emerald and violet over majestic snow-capped mountains and a mirror-like "
            "alpine lake, starry deep night sky, delicate cold-press watercolor paper texture, refined "
            "expressive brushstrokes, rich luminous color gradients, dreamy Nordic landscape illustration, "
            "full bleed pure artwork, no frame, high detail"
        ),
        "promptZh": "极光与雪山湖泊水彩厚涂插画，青绿与紫罗兰星空，笔触精致，纯正画幅不带外框。",
        "negative": NEG_COMMON,
    },
    {
        "id": "art-cloud-dream",
        "file": "art-cloud-dream.jpg",
        "titleZh": "粉蓝奶油色云海日落印象派油画",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 768, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "masterpiece impressionist oil painting of a dreamy soft sea of clouds at sunset, pastel pink, "
            "baby blue, lavender and warm cream peach hues, fluffy cumulus clouds catching gentle golden "
            "evening light, visible soft painterly brushstrokes and subtle impasto, Monet inspired ethereal "
            "atmosphere, serene poetic fine art canvas, full bleed painting, no frame"
        ),
        "promptZh": "粉蓝与奶油色柔软云海日落印象派油画，梦幻笔触，纯正油画布画幅。",
        "negative": NEG_COMMON + ", artist signature, signed by artist, monogram, painter signature",
    },
    {
        "id": "art-prism-abstract",
        "file": "art-prism-abstract.jpg",
        "titleZh": "玻璃棱镜折射彩虹光线抽象构成画",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 1024, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "refined minimalist abstract fine art print of transparent crystal glass prisms refracting soft "
            "rainbow light beams, delicate geometric triangles, facets and gentle light caustics, generous "
            "negative space on a warm ivory cream paper background, subtle pastel spectrum refractions, "
            "clean contemporary gallery composition, museum quality minimalist art poster, no frame"
        ),
        "promptZh": "抽象玻璃棱镜折射彩虹光线几何构成艺术画，留白克制高级，浅色奶油底。",
        "negative": NEG_COMMON,
    },
    {
        "id": "art-botanical-herbarium",
        "file": "art-botanical-herbarium.jpg",
        "titleZh": "植物标本复古水彩科学插画",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 1024, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "exquisite vintage botanical scientific illustration, translucent watercolor leaves, delicate "
            "fern fronds and tiny silver-white wildflowers arranged as elegant herbarium specimens on warm "
            "beige cotton paper, soft pigment washes, fine detailed leaf veins and petals, gentle natural "
            "shading, antique natural history museum botanical plate artwork without labels, no frame"
        ),
        "promptZh": "植物标本复古科学插画，透明水彩叶片与银色小花，米色纸底。",
        "negative": NEG_COMMON,
    },
    {
        "id": "art-moon-sea",
        "file": "art-moon-sea.jpg",
        "titleZh": "深蓝夜海与巨大月亮写实油画",
        "model": MODEL_JUGGERNAUT,
        "arch": "SDXL",
        "width": 1024, "height": 768, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "breathtaking romantic oil painting of a deep sapphire midnight ocean beneath a gigantic "
            "luminous full moon, shimmering silver-blue moonlight reflections dancing on gentle rolling "
            "waves, starry night sky with delicate sea mist on the horizon, classical marine nocturne fine "
            "art, rich painterly impasto highlights, poetic serene atmosphere, full canvas artwork, no frame"
        ),
        "promptZh": "深蓝夜海与巨大月亮，波光粼粼，星空与薄雾，唯美写实油画。",
        "negative": NEG_COMMON + ", artist signature, signed by artist, monogram, painter signature",
    },
    {
        "id": "art-girl-silhouette",
        "file": "art-girl-silhouette.jpg",
        "titleZh": "星光长发少女窗边仰望星空剪影插画",
        "model": MODEL_GHOSTMIX,
        "arch": "SD1.5",
        "width": 768, "height": 768, "steps": 28, "cfg_scale": 7.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "masterpiece ethereal anime thick-paint illustration, back view silhouette of a girl with long "
            "flowing starlight hair standing beside a tall arched window gazing up at a vast deep starry "
            "cosmos, glowing stardust and tiny constellations woven into her hair, soft indigo, violet and "
            "silver palette, dreamy painterly light, poetic mysterious and tender mood, full composition, "
            "seen from behind, no facial closeup"
        ),
        "promptZh": "星光长发少女站在窗边仰望星空的唯美剪影插画（背影无面部特写），神秘温柔。",
        "negative": NEG_COMMON + ", face closeup, looking at viewer, bad anatomy, extra limbs, extra fingers, missing fingers",
    },
    {
        "id": "art-star-map",
        "file": "art-star-map.jpg",
        "titleZh": "复古金色十二星座黄道星图铜版画",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 1024, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "antique celestial star chart copperplate engraving printed in fine metallic gold ink lines on a "
            "deep indigo midnight blue background, concentric ecliptic rings and astronomical coordinate "
            "circles, delicate star constellations formed purely by connected bright star dots and fine "
            "golden geometric lines, ornamental compass rose geometry, classical astronomical fine line art, "
            "smooth clean plain outer bands with no inscriptions, balanced symmetrical composition, "
            "purely visual geometric star diagram with absolutely no letters or text"
        ),
        "promptZh": "复古金色细线十二星座星图与黄道环图，深蓝靛青底金线，古典天文铜版画风格，纯几何星点连线无外圈铭文。",
        "negative": NEG_COMMON + ", runes, hieroglyphs, zodiac text names, pseudo text, scribbles, zodiac glyphs, astrological symbols, circular script band, border inscriptions",
    },
    {
        "id": "art-constellation-map-2",
        "file": "art-constellation-map-2.jpg",
        "titleZh": "幻想星座银线水彩夜空星图",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 1024, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "dreamy fantasy constellation map illustration, thin luminous silver lines connecting bright "
            "glowing star points to form elegant mythical celestial bird, deer and geometric star patterns, "
            "delicate watercolor night sky wash in pale periwinkle blue, lavender and soft violet, subtle "
            "paper grain, scattered stardust, poetic celestial atlas fine art, abstract star lines only, "
            "no writing, no alphabet characters, no frame"
        ),
        "promptZh": "幻想星座连线星图，银色细线与星点，淡蓝紫水彩夜空底。",
        "negative": NEG_COMMON + ", runes, glyphs, pseudo text, scribbles",
    },
    {
        "id": "art-coral-reef",
        "file": "art-coral-reef.jpg",
        "titleZh": "梦幻发光珊瑚与海星水彩插画",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 1024, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "enchanting glowing coral reef and starfish watercolor illustration, luminous translucent "
            "branching corals, sea stars and delicate sea anemones in crystal clear turquoise, aquamarine, "
            "warm coral orange and soft pink palette, fine white ink highlights and glowing bioluminescent "
            "dots, airy watercolor washes on clean textured paper, magical underwater microcosm fine art, "
            "full bleed artwork, no frame"
        ),
        "promptZh": "梦幻发光珊瑚与海星微观水彩插画，清透蓝绿橙粉配色。",
        "negative": NEG_COMMON + ", artist signature, signed by artist, monogram, painter signature",
    },
    {
        "id": "art-forest-mist",
        "file": "art-forest-mist.jpg",
        "titleZh": "晨雾松林丁达尔光束北欧油画",
        "model": MODEL_JUGGERNAUT,
        "arch": "SDXL",
        "width": 1024, "height": 768, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "serene Nordic pine forest oil painting in early morning mist, soft volumetric god rays of warm "
            "morning sunlight filtering through tall spruce tree silhouettes, layered atmospheric fog "
            "receding into cool sage green and misty blue distance, mossy forest floor, quiet Scandinavian "
            "landscape fine art oil painting, delicate soft brushwork, peaceful contemplative mood, no frame"
        ),
        "promptZh": "晨雾中的松林与光束丁达尔效应，安静北欧森林油画。",
        "negative": NEG_COMMON + ", artist signature, signed by artist, monogram, painter signature",
    },
    {
        "id": "art-gold-geometry",
        "file": "art-gold-geometry.jpg",
        "titleZh": "极简金色细线天体轨道几何装置画",
        "model": MODEL_LEOSAM,
        "arch": "SDXL",
        "width": 1024, "height": 1024, "steps": 26, "cfg_scale": 6.0,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "minimalist contemporary fine art print of ultra fine metallic gold line circles, intersecting "
            "celestial orbits, delicate geometric spheres and subtle orbital arcs on a warm ivory white "
            "handmade paper background, sacred geometry inspired planetary trajectories, gentle gold foil "
            "sheen and very soft embossed paper shadow, generous negative space, elegant gallery wall art, "
            "pure geometric line composition without any letters, numbers or text, no frame"
        ),
        "promptZh": "极简金色细线圆环与几何天体轨道图，象牙白底，艺术装置画。",
        "negative": NEG_COMMON + ", pseudo text, scribbles, formulas",
    },
    {
        "id": "art-paper-texture-base",
        "file": "art-paper-texture-base.jpg",
        "titleZh": "细腻亚麻布纹与米白手工纸肌理材质",
        "model": MODEL_DREAMSHAPER,
        "arch": "SD1.5",
        "width": 768, "height": 768, "steps": 24, "cfg_scale": 6.5,
        "sampler": "DPM++ 2M Karras",
        "prompt": (
            "flat top-down orthographic macro texture scan of a perfectly flat pressed sheet of warm ivory "
            "handmade cotton paper with fine natural linen fiber grain, crisp uniform microscopic paper tooth "
            "and tiny flax fibers, completely planar smooth surface, evenly lit shadowless studio scan, "
            "seamless tileable material texture map, uniform subtle cream and beige micro grain, no objects"
        ),
        "promptZh": "细腻亚麻布纹与米白手工纸肌理平铺材质，无褶皱完全平整扫描质感，无图案主体，平铺纹理用。",
        "negative": NEG_COMMON + ", folds, cloth folds, creases, wrinkles, waves, drapery, soft folds, shadows, heavy shadows, vignetting, perspective, objects, patterns",
    },
]


def api(method: str, path: str, payload: dict | None = None, timeout: int = 600) -> dict | list:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(BASE_URL + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    with OPENER.open(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def is_up() -> bool:
    try:
        api("GET", "/sdapi/v1/options", timeout=3)
        return True
    except Exception:
        return False


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def snapshot_tree(root: Path) -> dict[str, list]:
    out: dict[str, list] = {}
    for dp, _dn, fn in os.walk(root):
        for f in fn:
            p = os.path.join(dp, f)
            try:
                st = os.stat(p)
                out[p] = [st.st_size, st.st_mtime_ns]
            except OSError:
                pass
    return out


def compare_trees(before: dict[str, list], after: dict[str, list]) -> dict:
    added = sorted(set(after) - set(before))
    removed = sorted(set(before) - set(after))
    changed = sorted(
        p for p in (set(before) & set(after))
        if before[p][0] != after[p][0] or before[p][1] != after[p][1]
    )
    return {
        "beforeCount": len(before),
        "afterCount": len(after),
        "addedCount": len(added),
        "removedCount": len(removed),
        "changedCount": len(changed),
        "added": added[:50],
        "removed": removed[:50],
        "changed": changed[:50],
        "zeroChange": not (added or removed or changed),
    }


def compare_official_baseline() -> dict:
    if not BASELINE_PATH.exists():
        return {"available": False}
    base = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))["dirs"][SD_META]
    missing, size_or_mtime_changed = [], []
    for p, size, mtime_ms in base["files"]:
        try:
            st = os.stat(p)
        except OSError:
            missing.append(p)
            continue
        cur_ms = int(st.st_mtime * 1000)
        cur_ms_round = round(st.st_mtime * 1000)
        if st.st_size != size or (abs(cur_ms - mtime_ms) > 2 and abs(cur_ms_round - mtime_ms) > 2):
            size_or_mtime_changed.append(p)
    return {
        "available": True,
        "baselineCount": base["count"],
        "checkedFiles": len(base["files"]),
        "missingCount": len(missing),
        "changedCount": len(size_or_mtime_changed),
        "missingSample": missing[:20],
        "changedSample": size_or_mtime_changed[:20],
        "zeroChange": not missing and not size_or_mtime_changed,
    }


def prepare_config() -> None:
    LAB_CFG.mkdir(parents=True, exist_ok=True)
    for d in (LAB_OUT, LAB_TEMP, LAB_LOG, PNG_DIR, JPG_DIR,
              LAB / ".cache" / "pycache", LAB / ".cache" / "tmp",
              LAB / ".cache" / "hf", LAB / ".cache" / "torch",
              LAB / ".cache" / "sd-webui-cache"):
        d.mkdir(parents=True, exist_ok=True)
    cfg = json.loads((SD_DIR / "config.json").read_text(encoding="utf-8"))
    cfg["temp_dir"] = str(LAB_TEMP).replace("\\", "/")
    cfg["outdir_samples"] = str(LAB_OUT).replace("\\", "/")
    cfg["outdir_txt2img_samples"] = str(LAB_OUT / "txt2img-images").replace("\\", "/")
    cfg["outdir_grids"] = str(LAB_OUT / "grids").replace("\\", "/")
    cfg["save_txt"] = False
    cfg["samples_save"] = True
    (LAB_CFG / "config.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    shutil.copyfile(SD_DIR / "ui-config.json", LAB_CFG / "ui-config.json")
    (LAB_CFG / "styles.csv").write_text("", encoding="utf-8")


def start_webui() -> tuple[subprocess.Popen, object]:
    prepare_config()
    env = os.environ.copy()
    env.pop("HTTP_PROXY", None)
    env.pop("HTTPS_PROXY", None)
    env.pop("http_proxy", None)
    env.pop("https_proxy", None)
    env["NO_PROXY"] = "127.0.0.1,localhost"
    env["no_proxy"] = "127.0.0.1,localhost"
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    env["PYTHONPYCACHEPREFIX"] = str(LAB / ".cache" / "pycache")
    env["HF_HOME"] = str(LAB / ".cache" / "hf")
    env["HUGGINGFACE_HUB_CACHE"] = str(LAB / ".cache" / "hf" / "hub")
    env["TORCH_HOME"] = str(LAB / ".cache" / "torch")
    env["XDG_CACHE_HOME"] = str(LAB / ".cache" / "xdg")
    env["TEMP"] = str(LAB / ".cache" / "tmp")
    env["TMP"] = str(LAB / ".cache" / "tmp")
    env["TMPDIR"] = str(LAB / ".cache" / "tmp")
    env["SD_WEBUI_CACHE_DIR"] = str(LAB / ".cache" / "sd-webui-cache")
    env["SD_WEBUI_CACHE_FILE"] = str(LAB / ".cache" / "sd-webui-cache" / "cache.json")

    # Populate isolated HF hub cache with local CLIP tokenizer files (read-only source copy)
    # and force offline mode so model loads never hit huggingface.co timeouts.
    mirror_main = SD_DIR / ".cache" / "sdwebuilauncher" / "hfmirror" / "refs" / "openai" / "clip-vit-large-patch14" / "main"
    commit = "8ac38d21e1c1a2f2b5f0b2e1f1a2b3c4d5e6f708"
    snap_dir = LAB / ".cache" / "hf" / "hub" / "models--openai--clip-vit-large-patch14" / "snapshots" / commit
    refs_dir = snap_dir.parent.parent / "refs"
    snap_dir.mkdir(parents=True, exist_ok=True)
    refs_dir.mkdir(parents=True, exist_ok=True)
    (refs_dir / "main").write_text(commit, encoding="utf-8")
    for fname in ("config.json", "merges.txt", "special_tokens_map.json", "tokenizer_config.json", "vocab.json"):
        dst = snap_dir / fname
        if not dst.exists() and (mirror_main / fname).exists():
            shutil.copyfile(mirror_main / fname, dst)
    env["HF_HUB_OFFLINE"] = "1"
    env["TRANSFORMERS_OFFLINE"] = "1"
    # Also mirror legacy TRANSFORMERS_CACHE layout via HF_HOME
    env["TRANSFORMERS_CACHE"] = str(LAB / ".cache" / "hf" / "hub")
    env["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"

    args = [
        str(SD_PYTHON), "-u", "launch.py",
        "--api",
        "--server-name", "127.0.0.1",
        "--port", str(PORT),
        "--skip-version-check",
        "--skip-prepare-environment",
        "--no-download-sd-model",
        "--disable-safe-unpickle",
        "--no-prompt-history",
        "--disable-extra-extensions",
        "--ui-config-file", str(LAB_CFG / "ui-config.json"),
        "--ui-settings-file", str(LAB_CFG / "config.json"),
        "--styles-file", str(LAB_CFG / "styles.csv"),
        "--no-gradio-queue",
        "--nowebui",
        "--skip-load-model-at-start",
        "--medvram-sdxl",
        "--xformers",
    ]
    log_path = LAB_LOG / f"webui-{dt.datetime.now():%Y%m%d-%H%M%S}.log"
    log_f = open(log_path, "w", encoding="utf-8", errors="replace")
    print(f"[launch] Starting SD WebUI pid log -> {log_path}", flush=True)
    proc = subprocess.Popen(
        args,
        cwd=str(SD_DIR),
        env=env,
        stdout=log_f,
        stderr=subprocess.STDOUT,
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP,
    )
    PID_FILE.write_text(str(proc.pid), encoding="utf-8")
    deadline = time.time() + 180
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"SD WebUI exited early with code {proc.returncode}; see {log_path}")
        if is_up():
            print(f"[launch] SD WebUI ready on {BASE_URL} (pid={proc.pid})", flush=True)
            return proc, log_f
        time.sleep(3)
    kill_tree(proc.pid)
    raise TimeoutError(f"SD WebUI not ready within 180s; see {log_path}")


def kill_tree(pid: int) -> None:
    subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, timeout=60)


def find_model_title(models: list, filename: str) -> str:
    matches = [m for m in models if m.get("filename", "").endswith(filename) or m.get("model_name", "") == Path(filename).stem]
    if not matches:
        raise RuntimeError(f"Model not found via API: {filename}; available={[m.get('filename') for m in models]}")
    return matches[0]["title"]


def switch_model(models: list, model_filename: str) -> str:
    target = [m for m in models if m.get("filename", "").replace("/", "\\").endswith(model_filename)]
    if not target:
        raise RuntimeError(f"Model not found in /sd-models: {model_filename}")
    m = target[0]
    title = m["title"]
    cur = api("GET", "/sdapi/v1/options", timeout=30).get("sd_model_checkpoint", "")
    if not cur or not cur.replace("/", "\\").split(" [")[0].endswith(model_filename):
        print(f"[model] switching: {cur} -> {title} ({m.get('filename')})", flush=True)
        api("POST", "/sdapi/v1/options", {"sd_model_checkpoint": title}, timeout=600)
    after = api("GET", "/sdapi/v1/options", timeout=30).get("sd_model_checkpoint", "")
    norm = after.replace("/", "\\").split(" [")[0]
    if not norm.endswith(model_filename):
        raise RuntimeError(f"Model switch did not stick: wanted {model_filename}, active is {after}")
    # Warmup probe to catch partial model-load failures early
    api("POST", "/sdapi/v1/txt2img", {
        "prompt": "a blue circle on white background", "negative_prompt": "text",
        "width": 256, "height": 256, "steps": 2, "cfg_scale": 5.0,
        "sampler_name": "Euler a", "batch_size": 1, "save_images": False, "send_images": False,
    }, timeout=300)
    return after


def save_compressed(png_bytes: bytes, out_jpg: Path) -> tuple[int, int, int]:
    im = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    limit = 120 * 1000  # strict <=120 KB decimal
    best = None
    for scale in (1.0, 0.92, 0.85, 0.78, 0.72):
        if scale == 1.0:
            cur = im
        else:
            cur = im.resize((max(64, round(im.width * scale)), max(64, round(im.height * scale))), Image.LANCZOS)
        for q in (82, 80, 78, 75, 72, 68, 64):
            buf = io.BytesIO()
            cur.save(buf, format="JPEG", quality=q, optimize=True, progressive=True)
            data = buf.getvalue()
            best = (cur.width, cur.height, len(data), data)
            if len(data) <= limit:
                out_jpg.write_bytes(data)
                return best[:3]
    out_jpg.write_bytes(best[3])
    return best[:3]


def update_ledger(entry: dict) -> None:
    LEDGER_PATH.parent.mkdir(parents=True, exist_ok=True)
    if LEDGER_PATH.exists():
        doc = json.loads(LEDGER_PATH.read_text(encoding="utf-8"))
    else:
        doc = {
            "channel": "本机 SD WebUI（本地 GPU）",
            "source": "本机 Stable Diffusion WebUI API（隔离配置副本，GPU 本地推理）",
            "generatedAt": dt.datetime.now().isoformat(timespec="seconds"),
            "items": [],
        }
    items = [i for i in doc.get("items", []) if i.get("file") != entry["file"]]
    items.append(entry)
    order = {s["file"]: idx for idx, s in enumerate(ART_SPECS)}
    items.sort(key=lambda i: order.get(i.get("file", ""), 999))
    doc["count"] = len(items)
    doc["updatedAt"] = dt.datetime.now().isoformat(timespec="seconds")
    LEDGER_PATH.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")


def generate_items(only: set[str] | None, seed_offset: int = 0) -> list[dict]:
    models = api("GET", "/sdapi/v1/sd-models", timeout=60)
    results = []
    # Group by model to minimize reloads
    selected = [s for s in ART_SPECS if only is None or s["file"] in only or s["id"] in only]
    selected.sort(key=lambda s: s["model"])
    cur_model = None
    errors = []
    for spec in selected:
        try:
            if spec["model"] != cur_model:
                cur_model = switch_model(models, spec["model"])
        except Exception as exc:
            print(f"[error] model switch failed for {spec['file']}: {exc}", flush=True)
            errors.append((spec["file"], str(exc)))
            continue
        seed = int(time.time() * 1000) % 4294967295 if spec.get("seed") is None else spec["seed"]
        # Use deterministic pleasant seeds unless overridden
        seed = spec.get("fixed_seed", 20261200 + int(hashlib.md5(spec["file"].encode()).hexdigest()[:6], 16) % 800000) + seed_offset
        payload = {
            "prompt": spec["prompt"],
            "negative_prompt": spec["negative"],
            "width": spec["width"],
            "height": spec["height"],
            "steps": spec["steps"],
            "cfg_scale": spec["cfg_scale"],
            "sampler_name": spec["sampler"],
            "seed": seed,
            "batch_size": 1,
            "n_iter": 1,
            "save_images": False,
            "send_images": True,
        }
        t0 = time.time()
        print(f"[gen] {spec['file']} ({spec['width']}x{spec['height']}, {spec['model']}, seed={seed})", flush=True)
        try:
            resp = api("POST", "/sdapi/v1/txt2img", payload, timeout=600)
        except Exception as exc:
            print(f"[error] txt2img failed for {spec['file']}: {exc}", flush=True)
            errors.append((spec["file"], str(exc)))
            continue
        dt_s = round(time.time() - t0, 2)
        img_b64 = resp["images"][0]
        if "," in img_b64[:64] and img_b64.startswith("data:"):
            img_b64 = img_b64.split(",", 1)[1]
        png_bytes = base64.b64decode(img_b64)
        png_path = PNG_DIR / (spec["id"] + ".png")
        png_path.write_bytes(png_bytes)
        jpg_path = JPG_DIR / spec["file"]
        w, h, jpg_size = save_compressed(png_bytes, jpg_path)
        info = json.loads(resp.get("info", "{}"))
        used_seed = info.get("seed", seed)
        entry = {
            "file": spec["file"],
            "id": spec["id"],
            "titleZh": spec["titleZh"],
            "model": spec["model"],
            "modelTitle": cur_model,
            "architecture": spec["arch"],
            "width": w,
            "height": h,
            "size": f"{w}x{h}",
            "steps": spec["steps"],
            "cfg_scale": spec["cfg_scale"],
            "cfgScale": spec["cfg_scale"],
            "seed": used_seed,
            "sampler": spec["sampler"],
            "prompt": spec["prompt"],
            "promptZh": spec["promptZh"],
            "promptZhAnnotated": f"中文原意说明：{spec['promptZh']}（英文原 prompt 见 prompt 字段，未删减）",
            "negativePrompt": spec["negative"],
            "sizeBytes": jpg_size,
            "jpgSizeKB": round(jpg_size / 1024, 1),
            "pngSizeBytes": len(png_bytes),
            "sha256": sha256_bytes(jpg_path.read_bytes()),
            "pngSha256": sha256_bytes(png_bytes),
            "originalPngPath": str(png_path).replace("\\", "/"),
            "texturePath": str(jpg_path).replace("\\", "/").replace("d:/Codebuddy作品/作品集", "public").replace(str(ROOT).replace("\\", "/"), ""),
            "relativeTexturePath": f"/world/textures/art/{spec['file']}",
            "channel": "本机 SD WebUI（本地 GPU）",
            "generationSeconds": dt_s,
        }
        # Normalize texturePath to repo-relative forward slashes
        entry["texturePath"] = "public/world/textures/art/" + spec["file"]
        update_ledger(entry)
        results.append(entry)
        print(f"[done] {spec['file']} -> {jpg_size/1024:.1f} KB in {dt_s}s", flush=True)
    if errors:
        print(f"[batch-errors] {len(errors)} item(s) failed: {errors}", flush=True)
    return results


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", type=str, default="", help="comma separated file names or ids")
    ap.add_argument("--connect-existing", action="store_true", help="use existing server on 7865 instead of starting new")
    ap.add_argument("--keep-alive", action="store_true", help="leave started server running after generation")
    ap.add_argument("--seed-offset", type=int, default=0, help="offset added to deterministic seed")
    ap.add_argument("--stop-only", action="store_true", help="kill pid from PID file and exit")
    ap.add_argument("--snapshot-before", action="store_true")
    ap.add_argument("--verify-after", action="store_true")
    args = ap.parse_args()

    if args.stop_only:
        if PID_FILE.exists():
            pid = int(PID_FILE.read_text().strip())
            kill_tree(pid)
            PID_FILE.unlink(missing_ok=True)
            print(f"[stop] killed process tree pid={pid}")
        return
    if args.snapshot_before:
        LAB_LOG.mkdir(parents=True, exist_ok=True)
        snap = snapshot_tree(SD_DIR)
        (LAB_LOG / "sd-tree-before.json").write_text(json.dumps(snap), encoding="utf-8")
        print(f"[snapshot-before] recorded {len(snap)} files in {SD_DIR}")
        return
    if args.verify_after:
        after = snapshot_tree(SD_DIR)
        before_path = LAB_LOG / "sd-tree-before.json"
        full_diff = None
        if before_path.exists():
            before = json.loads(before_path.read_text(encoding="utf-8"))
            full_diff = compare_trees(before, after)
        official = compare_official_baseline()
        res = {"fullTreeDiff": full_diff, "officialBaseline": official, "checkedAt": dt.datetime.now().isoformat(timespec="seconds")}
        (LAB_LOG / "baseline-verify.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return

    started_here = False
    proc = None
    log_f = None
    if args.connect_existing and is_up():
        print(f"[server] using existing server at {BASE_URL}", flush=True)
    else:
        if is_up():
            raise RuntimeError(f"Port {PORT} already serves a WebUI; use --connect-existing to reuse it")
        before_launch = snapshot_tree(SD_DIR)
        (LAB_LOG / "sd-tree-before.json").write_text(json.dumps(before_launch), encoding="utf-8")
        proc, log_f = start_webui()
        started_here = True
        print(f"[snapshot-before] recorded {len(before_launch)} files before launch", flush=True)

    ok = False
    try:
        only = {x.strip() for x in args.only.split(",") if x.strip()} if args.only else None
        generate_items(only, args.seed_offset)
        ok = True
    finally:
        if started_here and (not args.keep_alive or not ok) and proc is not None:
            kill_tree(proc.pid)
            if log_f is not None:
                log_f.close()
            PID_FILE.unlink(missing_ok=True)
            print(f"[stop] shut down own WebUI process tree pid={proc.pid}", flush=True)
            time.sleep(3)
            after = snapshot_tree(SD_DIR)
            before = json.loads((LAB_LOG / "sd-tree-before.json").read_text(encoding="utf-8"))
            full_diff = compare_trees(before, after)
            official = compare_official_baseline()
            res = {"fullTreeDiff": full_diff, "officialBaseline": official, "checkedAt": dt.datetime.now().isoformat(timespec="seconds")}
            (LAB_LOG / "baseline-verify.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"[baseline] fullTree zeroChange={full_diff['zeroChange']} (added={full_diff['addedCount']}, removed={full_diff['removedCount']}, changed={full_diff['changedCount']}), officialBaseline zeroChange={official['zeroChange']}", flush=True)


if __name__ == "__main__":
    main()
