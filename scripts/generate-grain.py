"""Generate the subtle matte paper grain tile used as a tiled CSS background."""
from pathlib import Path
import random
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "textures" / "grain-160.png"
OUT.parent.mkdir(parents=True, exist_ok=True)
SIZE = 160
rng = random.Random(20261222)
img = Image.new("RGB", (SIZE, SIZE), (247, 242, 232))
pixels = img.load()
for y in range(SIZE):
    for x in range(SIZE):
        n = int((rng.random() - 0.5) * 18)
        base = 246 + n
        pixels[x, y] = (min(255, max(0, base + 2)), min(255, max(0, base - 2)), min(255, max(0, base - 10)))
img.save(OUT, optimize=True)
print(f"grain tile: {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")
