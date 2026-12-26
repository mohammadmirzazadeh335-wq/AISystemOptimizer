"""Core helpers for MMG Cosmic Legendary pack builder.
Deterministic seeded pixel-art generation + numpy recoloring that preserves
alpha silhouettes and exact image dimensions."""
import hashlib, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

def seed_of(name):
    return int(hashlib.md5(str(name).encode()).hexdigest()[:8], 16)

def rng(name):
    return random.Random(seed_of(name))

def hx(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i+2], 16) for i in (0, 2, 4))

def shade(c, f):
    if isinstance(c, np.ndarray):
        return np.clip(c.astype(np.float32) * f, 0, 255)
    return tuple(max(0, min(255, int(round(v * f)))) for v in c)

def mix(c1, c2, t):
    return tuple(int(round(a + (b - a) * t)) for a, b in zip(c1, c2))

def jitter(c, amt, r):
    return tuple(max(0, min(255, v + r.randint(-amt, amt))) for v in c)

# ---- palette ----
VOID = hx('#0d0819'); DEEP = hx('#1b0f36'); SLATE_D = hx('#332a4d'); SLATE_M = hx('#55497a'); SLATE_L = hx('#8d7fb8')
VEIN_V = hx('#8b5cf6'); VEIN_C = hx('#38e1ff'); VEIN_P = hx('#ff4fd8'); GOLD_A = hx('#ffc84f')
STONE_D, STONE_M, STONE_L = hx('#3a3350'), hx('#575073'), hx('#7d719e')
WOOL = {
 'white': hx('#f2eef8'), 'light_gray': hx('#a9a3b8'), 'gray': hx('#5d5a6b'), 'black': hx('#23232e'),
 'brown': hx('#7b4a2b'), 'red': hx('#c62b3a'), 'orange': hx('#e07b26'), 'yellow': hx('#e8c832'),
 'lime': hx('#7ac74f'), 'green': hx('#4a9a3b'), 'cyan': hx('#2ea6b8'), 'light_blue': hx('#6fb7e8'),
 'blue': hx('#3b5bd6'), 'purple': hx('#7b3fd4'), 'magenta': hx('#c84fd0'), 'pink': hx('#e88bb0'),
}
TERRA = {
 'white': hx('#d8cfc4'), 'light_gray': hx('#9a9390'), 'gray': hx('#6b6560'), 'black': hx('#3a3230'),
 'brown': hx('#6e4630'), 'red': hx('#a34a38'), 'orange': hx('#c47a48'), 'yellow': hx('#c9a45c'),
 'lime': hx('#8a9a58'), 'green': hx('#5d7a52'), 'cyan': hx('#5d8a8a'), 'light_blue': hx('#7d9ab5'),
 'blue': hx('#546a9e'), 'purple': hx('#715aa0'), 'magenta': hx('#9e5f9e'), 'pink': hx('#c08a8a'),
}
WOODS = {  # name: (plank, log_side, log_top_ring, leaf, leaf_dark)
 'oak':       (hx('#a88454'), hx('#8a6a45'), hx('#c9ab76'), hx('#4f9a3d'), hx('#36702a')),
 'spruce':    (hx('#6b4f34'), hx('#4a3525'), hx('#54402c'), hx('#3d7a4a'), hx('#2b5a36')),
 'birch':     (hx('#cbb98a'), hx('#e8e2d4'), hx('#d8cbb0'), hx('#6fae4e'), hx('#4e8438')),
 'jungle':    (hx('#9a7248'), hx('#7a5a34'), hx('#6e5638'), hx('#4e8a3a'), hx('#36662a')),
 'acacia':    (hx('#9e6a4a'), hx('#7a563e'), hx('#a87a58'), hx('#7a9a3d'), hx('#5d7830')),
 'dark_oak':  (hx('#5f4630'), hx('#4f3a28'), hx('#6e563e'), hx('#3d7a34'), hx('#2b5a26')),
 'mangrove':  (hx('#8a6248'), hx('#5c4a3a'), hx('#7a5f4a'), hx('#4e8a72'), hx('#366652')),
 'cherry':    (hx('#d98a9a'), hx('#b5727e'), hx('#e0a0aa'), hx('#e8a0b8'), hx('#c47a96')),
 'pale_oak':  (hx('#b8b0a4'), hx('#9a9284'), hx('#c4bcb0'), hx('#b0b8c4'), hx('#8a94a4')),
 'crimson':   (hx('#7a2b3a'), hx('#6e2434'), hx('#8a3648'), hx('#a83a4a'), hx('#7a2838')),
 'warped':    (hx('#2e7a7a'), hx('#256363'), hx('#358585'), hx('#3d9a8a'), hx('#2b7368')),
 'bamboo':    (hx('#c2b26a'), hx('#b3a35e'), hx('#cfc084'), hx('#9ac25e'), hx('#7a9a46')),
}

def to_img(arr):
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')

def arr_of(img):
    return np.asarray(img.convert('RGBA')).astype(np.float32)

def save(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.convert('RGBA').save(path)

def base_noise(w, h, palette, weights, r, jitter_amt=10):
    """palette: list of rgb, weights normalised."""
    idx = r.choices(range(len(palette)), weights=weights, k=w*h)
    a = np.zeros((h, w, 4), np.float32)
    for i, c in enumerate(palette):
        m = (np.array(idx).reshape(h, w) == i)
        a[m, :3] = c
    if jitter_amt:
        n = np.array([[r.randint(-jitter_amt, jitter_amt) for _ in range(w)] for _ in range(h)], np.float32)
        a[..., :3] += n[..., None]
    a[..., 3] = 255
    return a

def add_cracks(a, r, color, n_walks=5, steps=14):
    h, w = a.shape[:2]
    for _ in range(n_walks):
        x, y = r.randrange(w), r.randrange(h)
        dx, dy = r.choice([(1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1)])
        for _ in range(steps):
            a[y % h, x % w, :3] = color
            if r.random() < 0.3: dx, dy = r.choice([(1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),( -dx, dy),(dx,-dy)])
            x += dx; y += dy
    return a

def add_specks(a, r, colors, count):
    h, w = a.shape[:2]
    for _ in range(count):
        x, y = r.randrange(w), r.randrange(h)
        a[y, x, :3] = r.choice(colors)
    return a

def add_stars(a, r, count, big=False):
    h, w = a.shape[:2]
    for _ in range(count):
        x, y = r.randrange(w), r.randrange(h)
        c = r.choice([(255,255,255), (170,240,255), (255,180,240), (200,180,255)])
        a[y, x, :3] = c
        if big and r.random() < 0.4 and x+1 < w: a[y, x+1, :3] = c
        if big and r.random() < 0.2 and y+1 < h: a[y+1, x, :3] = c
    return a

def border(a, color, alpha=255, inner=None):
    a[0, :, :3] = color; a[-1, :, :3] = color; a[:, 0, :3] = color; a[:, -1, :3] = color
    a[0, :, 3] = alpha; a[-1, :, 3] = alpha; a[:, 0, 3] = alpha; a[:, -1, 3] = alpha
    if inner:
        a[1, 1:-1, :3] = inner; a[-2, 1:-1, :3] = inner; a[1:-1, 1, :3] = inner; a[1:-1, -1, :3] = inner
    return a

def darken_rows(a, rows_colors):
    for y, c in rows_colors.items():
        if 0 <= y < a.shape[0]: a[y, :, :3] = c
    return a

# ---------- recolor machinery (numpy, dimension & alpha preserving) ----------
def _lum(rgb):
    return (0.299*rgb[...,0] + 0.587*rgb[...,1] + 0.114*rgb[...,2]) / 255.0

def _hsv_shift(rgb, hue_deg=0.0, sat_mult=1.0, val_mult=1.0):
    img = Image.fromarray(np.clip(rgb,0,255).astype(np.uint8), 'RGB').convert('HSV')
    h, s, v = [np.asarray(c).astype(np.float32) for c in img.split()]
    h = (h + hue_deg * 255.0/360.0) % 256
    s = np.clip(s * sat_mult, 0, 255); v = np.clip(v * val_mult, 0, 255)
    out = Image.merge('HSV', [Image.fromarray(h.astype(np.uint8)), Image.fromarray(s.astype(np.uint8)), Image.fromarray(v.astype(np.uint8))]).convert('RGB')
    return np.asarray(out).astype(np.float32)

def _sparkle(a, seed, frac=0.008, min_lum=0.35):
    r = rng(seed); h, w = a.shape[:2]
    lum = _lum(a[..., :3]); alpha = a[..., 3]
    n = int(h * w * frac)
    for _ in range(n):
        x, y = r.randrange(w), r.randrange(h)
        if alpha[y, x] > 10 and lum[y, x] > min_lum:
            a[y, x, :3] = r.choice([(140,240,255), (255,170,240), (255,230,160), (190,170,255)])
    return a

def recolor_cosmic(img, seed='x', hue_deg=0.0, sat_mult=1.15, val_mult=1.0,
                   shadow_tint=(42,24,69), shadow_amt=0.35, sparkle=0.008,
                   gray_gradient=None, keep_alpha=True):
    """Hue/sat shift + purple shadow tint + optional gray->gradient remap + sparkles.
    Alpha and dimensions untouched."""
    a = arr_of(img)
    rgb = a[..., :3].copy()
    if gray_gradient is not None:
        lum = _lum(rgb)
        sat = (rgb.max(-1) - rgb.min(-1)) / np.maximum(rgb.max(-1), 1)
        gray = sat < 0.14
        stops = gray_gradient  # list of (lum, rgb)
        grad = np.zeros_like(rgb)
        xs = np.array([s[0] for s in stops]); cols = np.array([s[1] for s in stops], np.float32)
        for ch in range(3):
            grad[..., ch] = np.interp(lum, xs, cols[:, ch])
        rgb[gray] = grad[gray]
    rgb = _hsv_shift(rgb, hue_deg, sat_mult, val_mult)
    lum = _lum(rgb)
    t = (np.clip(1 - lum*1.6, 0, 1) * shadow_amt)[..., None]
    rgb = rgb * (1 - t) + np.array(shadow_tint, np.float32) * t
    a[..., :3] = rgb
    a = _sparkle(a, seed, sparkle)
    if not keep_alpha: a[..., 3] = 255
    return to_img(a)

MAT_GRADIENTS = {
 'diamond': [(0.0, hx('#061826')), (0.25, hx('#0b4a8a')), (0.55, hx('#1288d8')), (0.8, hx('#2fd8f2')), (1.0, hx('#c8fbff'))],
 'iron':    [(0.0, hx('#12141f')), (0.25, hx('#454a6e')), (0.55, hx('#8d94c0')), (0.8, hx('#c3c9e8')), (1.0, hx('#f4f6ff'))],
 'gold':    [(0.0, hx('#241203')), (0.25, hx('#8a5a10')), (0.55, hx('#e8a81c')), (0.8, hx('#ffd76a')), (1.0, hx('#fff3c0'))],
 'leather': [(0.0, hx('#160a14')), (0.3, hx('#4a2b3c')), (0.6, hx('#7a4a63')), (0.85, hx('#a8768f')), (1.0, hx('#e8c4d4'))],
 'chainmail':[(0.0, hx('#10121c')), (0.3, hx('#3d4266')), (0.6, hx('#767cb0')), (0.85, hx('#aab2dd')), (1.0, hx('#eef0ff'))],
 'stone':   [(0.0, hx('#14121d')), (0.3, hx('#3d3a52')), (0.6, hx('#6e688c')), (0.85, hx('#a49cc0')), (1.0, hx('#e6e2f5'))],
 'wood':    [(0.0, hx('#170d06')), (0.3, hx('#4a2f18')), (0.6, hx('#7a5230')), (0.85, hx('#a87c4e')), (1.0, hx('#e0bc8c'))],
 'netherite':[(0.0, hx('#07050c')), (0.3, hx('#221a33')), (0.6, hx('#453659')), (0.85, hx('#6e538a')), (1.0, hx('#b49ad4'))],
 'copper':  [(0.0, hx('#1c0d04')), (0.3, hx('#7a4414')), (0.55, hx('#d8823c')), (0.8, hx('#39b8a4')), (1.0, hx('#b8f2e2'))],
}

def recolor_material(img, material, seed='x', sparkle=0.01):
    """Map luminance through a material gradient (gray pixels) and boost chromatic
    pixels toward the material hue family. Preserves dark outlines (<0.06 lum)."""
    grad = MAT_GRADIENTS[material]
    a = arr_of(img); rgb = a[..., :3].copy()
    lum = _lum(rgb)
    sat = (rgb.max(-1) - rgb.min(-1)) / np.maximum(rgb.max(-1), 1)
    xs = np.array([s[0] for s in grad]); cols = np.array([s[1] for s in grad], np.float32)
    mapped = np.zeros_like(rgb)
    for ch in range(3):
        mapped[..., ch] = np.interp(lum, xs, cols[:, ch])
    # chromatic pixels: original hue kept but re-lit by gradient luminance
    chroma = np.clip(sat * 1.4, 0, 1)[..., None]
    # material mid colour for hue blend
    mid = np.array(grad[2][1], np.float32)
    hue_blend = mapped * 0.35 + (rgb * (0.45 + lum[..., None]*0.9)) * 0.65
    # push hue_blend saturation up a bit via channel stretch around mapped
    rgb2 = hue_blend * 0.55 + mapped * 0.45
    out = np.where((sat < 0.16)[..., None], mapped, rgb2)
    # pure outline stays near-black violet
    outline = (lum < 0.07)[..., None]
    out = np.where(outline, np.array(hx('#0a0714'), np.float32), out)
    a[..., :3] = np.clip(out, 0, 255)
    a = _sparkle(a, seed, sparkle, 0.4)
    return to_img(a)

def tint_white_gradient(img, top, bottom, blend_white=0.45):
    """For glyphs/banner patterns: near-white pixels -> vertical gradient tinted white."""
    a = arr_of(img); rgb = a[..., :3].copy()
    h = a.shape[0]
    grad = np.zeros((h, 1, 3), np.float32)
    for y in range(h):
        grad[y, 0] = mix(top, bottom, y / max(h-1, 1))
    lum = _lum(rgb)
    m = (lum > 0.55)[..., None]
    tinted = grad * np.ones_like(rgb)
    rgb = np.where(m, rgb*(1-blend_white) + tinted*blend_white, rgb)
    a[..., :3] = rgb
    return to_img(a)

def scale_to(img, w, h):
    if img.size == (w, h): return img
    return img.resize((w, h), Image.NEAREST)
