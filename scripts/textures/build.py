"""Builds the floor's surface maps from scanned CC0 materials (docs/CREDITS.md lists each source).

    python -I scripts/textures/build.py <scans> client/public/assets/textures

<scans> holds `phtex/<id>/{diff,nor,rough}.jpg` (Poly Haven, 1K JPG) and
`acg/<id>/{Color,NormalGL,Roughness}.jpg` (ambientCG, 1K JPG). Needs Pillow and numpy.
Colours are regraded to the casino's palette; slabs, panels and grout are laid out here, and the
panels' relief is computed from their height, so the wainscot catches the light like joinery.
"""

import sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]


def load(path, size=1024, mode='RGB'):
    return np.asarray(Image.open(f'{SRC}/{path}').convert(mode).resize((size, size), Image.LANCZOS), np.float32) / 255


def save(name, a, q=82):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a)
    im.save(f'{OUT}/{name}.webp', quality=q, method=6)


def grade(a, mean, contrast=1.0, keep=0.25):
    """Pull a scan to a target mean colour, keeping its grain (and `keep` of its own hue shifts)."""
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    m = lum.mean()
    g = 1 + (lum / m - 1) * contrast
    hue = (a / a.mean((0, 1))) / np.maximum(1e-3, (lum / m))[..., None]
    hue = 1 + (hue - 1) * keep
    return np.clip(np.array(mean, np.float32) * g[..., None] * hue, 0, 1)


def rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def normal(height, strength):
    """OpenGL normal map of a tiling height field (rows run down the image)."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def deepen(a, k):
    """A normal map with its slopes made k times steeper (the finest scans are lost to WebP otherwise)."""
    n = a * 2 - 1
    n = np.dstack([n[..., 0] * k, n[..., 1] * k, np.maximum(n[..., 2], 0.05)])
    n -= n.mean((0, 1)) * np.array([1, 1, 0], np.float32)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- the marble floor: cream slabs (2 x 2 to a repeat), black cabochons where their corners meet

def marble_tiles():
    S = 1024
    cream = grade(load('acg/Marble014/Color.jpg'), rgb('#d9cfbf'), 1.15, 0.9)
    black = grade(load('acg/Marble006/Color.jpg'), rgb('#2a2624'), 0.8, 0.6)
    rough = load('acg/Marble014/Roughness.jpg', mode='L')
    out = np.zeros((S, S, 3), np.float32)
    r = np.zeros((S, S), np.float32)
    h = S // 2
    # each slab its own cut of the block, turned so no vein runs on into the next
    for i, (ox, oy, k, tone) in enumerate([(0, 0, 0, 1.0), (380, 90, 1, 0.965), (120, 470, 3, 0.975), (500, 420, 2, 1.015)]):
        cut = np.rot90(np.roll(cream, (-oy, -ox), (0, 1)), k)[:h, :h] * tone
        rc = np.rot90(np.roll(rough, (-oy, -ox), (0, 1)), k)[:h, :h]
        y, x = (i // 2) * h, (i % 2) * h
        out[y:y + h, x:x + h] = cut
        r[y:y + h, x:x + h] = rc
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    # distance to the nearest joint, and to the nearest corner (in the diamond's metric)
    jx = np.minimum(xx % h, h - xx % h)
    jy = np.minimum(yy % h, h - yy % h)
    d = jx + jy
    cab = 1 - smooth(d, 64, 65.5)
    edge = np.minimum(np.where(d > 65, np.minimum(jx, jy), 99), np.abs(d - 65))
    out = out * (1 - cab[..., None]) + black * cab[..., None]
    grout = 1 - smooth(edge, 0.7, 2.0)
    out = out * (1 - grout[..., None]) + np.array(rgb('#857a6b')) * grout[..., None]
    save('marble-tiles', out, 84)
    r = 0.16 + (r - r.mean()) * 0.9 - cab * 0.04
    save('marble-tiles-rough', np.clip(r * (1 - grout) + 0.7 * grout, 0.06, 1), 70)


def woods():
    grain = load('phtex/black_walnut_veneer_02/diff.jpg')
    walnut = grade(grain, rgb('#6b442e'), 1.5, 0.6)
    save('wood-dark', walnut, 80)
    # the wainscot: raised and fielded panels, three to a repeat (2.2 m) and one high to each half
    S = 1024
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    px = xx * 2.2 / S
    py = (S - 1 - yy) * 2.2 / S % 1.1
    w = 2.2 / 3
    fx = px % w
    ex = np.minimum(fx, w - fx) - 0.075
    ey = np.minimum(py - 0.235, 1.03 - py)
    e = np.minimum(ex, ey)
    # frame, a quirk, an ogee down to the field, and the field raised again
    H = np.where(e < 0, 1.0, 0)
    ht = 1 - 0.75 * smooth(e, 0, 0.012) + 0.28 * smooth(e, 0.012, 0.022) - 0.28 * smooth(e, 0.022, 0.03) + 0.62 * smooth(e, 0.045, 0.1)
    ht = np.where(e < 0, 1, ht)
    turned = np.rot90(walnut)
    # stiles run up, rails across, each panel's veneer up with its own cut
    stile = np.roll(turned, 211, 1)
    rail = np.roll(walnut, 97, 0)
    idx = np.floor(px / w).astype(int)
    panel = np.zeros_like(walnut)
    for i in range(3):
        panel[idx == i] = np.roll(turned, 137 * i + 60, 1)[idx == i]
    out = np.where((e > 0)[..., None], panel, np.where((ex < 0)[..., None], stile, rail))
    # dust and shade settle in the moulding
    shade = 1 - 0.34 * (smooth(e, -0.002, 0.004) * (1 - smooth(e, 0.03, 0.05)))
    save('wood-panel', out * shade[..., None], 80)
    n = normal(ht, 5.5)
    save('wood-panel-normal', np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS), np.float32) / 255, 86)


def scans():
    save('marble-black', grade(load('acg/Marble006/Color.jpg'), rgb('#25211f'), 1.0, 0.8), 80)
    p = load('phtex/herringbone_parquet/diff.jpg')
    save('parquet', grade(p, rgb('#6a4d3a'), 1.05, 0.6), 80)
    save('parquet-normal', deepen(load('phtex/herringbone_parquet/nor.jpg', 512), 6), 80)
    save('parquet-rough', load('phtex/herringbone_parquet/rough.jpg', 512, 'L'), 66)
    save('concrete', grade(load('phtex/concrete_floor_worn_001/diff.jpg'), rgb('#6f6a64'), 1.25, 0.8), 78)
    save('concrete-normal', deepen(load('phtex/concrete_floor_worn_001/nor.jpg', 512), 4), 76)
    save('rust', load('phtex/rusty_corrugated_iron/diff.jpg'), 78)
    save('rust-normal', load('phtex/rusty_corrugated_iron/nor.jpg', 512), 80)
    save('planks', load('phtex/old_planks_02/diff.jpg'), 74)
    save('planks-normal', load('phtex/old_planks_02/nor.jpg', 512), 76)
    save('leather-normal', deepen(load('acg/Leather030/NormalGL.jpg', 512), 5), 78)
    save('plaster-normal', load('phtex/ceiling_interior/nor.jpg', 512), 74)
    save('ceiling-tile', load('acg/OfficeCeiling001/Color.jpg', 512), 78)
    save('ceiling-tile-normal', load('acg/OfficeCeiling001/NormalGL.jpg', 512), 76)


marble_tiles()
woods()
scans()
