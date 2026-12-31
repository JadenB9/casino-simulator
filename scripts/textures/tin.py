"""The Tin Yard's sheeting (tin.webp): galvanised corrugated iron, going to rust where the wet has got
at it, from the rusty sheet the yard's scrap wears (rust.webp, same corrugations, same normal map).

    python -I scripts/textures/tin.py client/public/assets/textures
"""

import sys
import numpy as np
from PIL import Image, ImageFilter

OUT = sys.argv[1]
src = np.asarray(Image.open(f'{OUT}/rust.webp').convert('RGB'), np.float32) / 255
H, W, _ = src.shape
rng = np.random.default_rng(21)


def noise(gx, gy):
    """Smooth noise that repeats at the sheet's edges, 0 to 1."""
    n = rng.random((gy, gx)).astype(np.float32)
    n = np.pad(n, 2, mode='wrap')
    im = Image.fromarray(n).resize((round(W * (gx + 4) / gx), round(H * (gy + 4) / gy)), Image.BICUBIC)
    a = np.asarray(im, np.float32)
    x, y = round(W * 2 / gx), round(H * 2 / gy)
    a = a[y:y + H, x:x + W]
    return (a - a.min()) / (a.max() - a.min())


# the ridges and troughs, from the photograph's own light and shade
lum = src @ np.array([0.3, 0.59, 0.11], np.float32)
grey = Image.fromarray((np.pad(lum, 40, mode='wrap') * 255).astype(np.uint8))
blur = np.asarray(grey.filter(ImageFilter.GaussianBlur(9)), np.float32)[40:-40, 40:-40] / 255
ridge = np.clip((lum - blur) * 2.2, -0.16, 0.2)
# zinc: pale, a little blue, with its spangle and long stains run down it
spangle = noise(48, 60) * 0.5 + noise(110, 130) * 0.5
stain = noise(46, 3) * 0.6 + noise(90, 5) * 0.4
v = 0.47 + ridge + (spangle - 0.5) * 0.07 - np.clip(stain - 0.52, 0, 1) * 0.42
zinc = np.dstack([v * 0.97, v * 1.0, v * 1.0])
# rust: fine runs of it, and more of it running down from the sheets' laps
runs = noise(70, 4) * 0.6 + noise(24, 3) * 0.4
k = np.clip((runs - 0.55) / 0.3, 0, 1) * 0.75
down = np.arange(H, dtype=np.float32)[:, None] / H
drip = np.clip(noise(90, 2) * 1.5 - 0.35, 0, 1)
k = np.clip(k + np.exp(-down / (0.03 + 0.16 * drip)) * drip * 0.85, 0, 0.82)
k = (k * (0.75 + 0.5 * spangle))[:, :, None]
grey = lum[:, :, None]
iron = np.clip((src * 0.55 + grey * np.array([0.75, 0.6, 0.48], np.float32)) * 1.15 + np.array([0.07, 0.05, 0.035], np.float32), 0, 1)
out = zinc * (1 - k) + iron * k
Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{OUT}/tin.webp', quality=80, method=6)
