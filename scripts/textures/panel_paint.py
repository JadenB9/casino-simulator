"""The wainscot's panels as painted joinery (panel-paint.webp): the shadow in their mouldings without
the wood's grain, near white, for the rooms whose panelling is painted (materials.ts tints it).

    python -I scripts/textures/panel_paint.py client/public/assets/textures
"""

import sys
import numpy as np
from PIL import Image, ImageFilter

OUT = sys.argv[1]
im = Image.open(f'{OUT}/wood-panel.webp').convert('L')
a = np.asarray(im, np.float32) / 255
H, W = a.shape
# the sheet is three panels by two, all alike but for their grain: their mean keeps only the joinery
w, h = W // 3, H // 2
tiles = np.stack([a[j * h:(j + 1) * h, i * w:(i + 1) * w] for i in range(3) for j in range(2)])
m = np.concatenate([tiles, tiles[:, :, ::-1]]).mean(0)
# along a moulding every place is alike too: smooth hard that way, hardly at all across it
soft = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
s = soft / np.percentile(soft, 70)
s = np.clip(1 - (1 - s) * 1.15, 0, 1.03)
sheet = np.tile(s, (2, 3))
full = np.ones((H, W), np.float32)
full[: sheet.shape[0], : sheet.shape[1]] = sheet
if sheet.shape[1] < W:
    full[:, sheet.shape[1]:] = full[:, sheet.shape[1] - 1:sheet.shape[1]]
rng = np.random.default_rng(3)
full = full * 0.93 + rng.normal(0, 0.006, full.shape)
g = np.clip(full * 255 + 0.5, 0, 255).astype(np.uint8)
Image.fromarray(np.dstack([g, g, g])).resize((512, 512), Image.LANCZOS).save(f'{OUT}/panel-paint.webp', quality=84, method=6)
