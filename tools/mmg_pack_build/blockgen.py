"""Procedural cosmic block textures (pixel-art, mostly 16x16)."""
import numpy as np
from mmglib import *
from PIL import Image

def F(a): return to_img(a)

def noise(seed, w=16, h=16, pal=(STONE_D, STONE_M, STONE_L), weights=None, jit=9):
    r = rng(seed)
    if weights is None or len(weights) != len(pal):
        weights = tuple([1.0] * len(pal)) if len(weights or ()) != len(pal) else weights
    return base_noise(w, h, list(pal), list(weights), r, jit)

def stone(seed, w=16, h=16, vein=VEIN_V, cracks=3, stars=2, pal=(STONE_D, STONE_M, STONE_L)):
    r = rng(seed); a = noise(seed, w, h, pal)
    add_cracks(a, r, shade(vein, 0.55), cracks, 12)
    add_specks(a, r, [shade(pal[2],1.15), shade(pal[0],0.7)], 14)
    add_stars(a, r, stars)
    return F(a)

def cobble(seed, moss=False):
    r = rng(seed); a = noise(seed, pal=(SLATE_D, SLATE_M, STONE_M))
    cells = [(r.randrange(16), r.randrange(16)) for _ in range(9)]
    shades = [r.uniform(0.75, 1.25) for _ in cells]
    for y in range(16):
        for x in range(16):
            d, ci = 1e9, 0
            for i, (cx, cy) in enumerate(cells):
                dd = (x-cx)**2 + (y-cy)**2
                if dd < d: d, ci = dd, i
            if d > 10: a[y, x, :3] = shade(STONE_D, 0.55)
            else: a[y, x, :3] = shade(a[y, x, :3].astype(int), shades[ci])
            if moss and r.random() < 0.06: a[y, x, :3] = hx('#3f7a4a')
    add_specks(a, r, [shade(VEIN_C,0.8)], 5)
    return F(a)

def deepslate(seed, bricks=False):
    r = rng(seed); a = noise(seed, pal=(hx('#2b2738'), hx('#3d3750'), hx('#554d6e')), jit=6)
    for y in range(16):
        band = (y // 4) % 2
        if y % 4 == 0: a[y, :, :3] = hx('#1c1828')
        elif band: a[y, :, :3] = shade(a[y, :, :3].astype(int), 0.92)
    if bricks:
        for x in range(0, 16, 8): a[:, x, :3] = hx('#241f33')
    add_cracks(a, r, shade(VEIN_V,0.6), 4, 14); add_stars(a, r, 3)
    return F(a)

def glow_veins(a, seed, color=VEIN_C, n=4):
    r = rng(seed); add_cracks(a, r, color, n, 13)
    add_specks(a, r, [color], 6)
    return a

def bricks(seed, base=hx('#5c4a63'), mortar=hx('#2c2438'), rows=4, vein=None):
    r = rng(seed); a = noise(seed, pal=(shade(base,0.9), base, shade(base,1.12)), jit=7)
    rh = 16 // rows
    for y in range(16):
        if y % rh == rh-1: a[y, :, :3] = mortar
    for row in range(rows):
        off = 4 if row % 2 else 0
        for x in range(16):
            if (x + off) % 8 == 7: a[row*rh:(row+1)*rh, x, :3] = mortar
    if vein: glow_veins(a, seed+'v', vein, 3)
    border(a, shade(mortar, 0.8))
    return F(a)

def planks(seed, c1, c2=None):
    c2 = c2 or shade(c1, 0.82); r = rng(seed)
    a = noise(seed, pal=(c1, c2, shade(c1, 1.1)), weights=(0.55,0.35,0.1), jit=6)
    for y in range(16):
        if y % 4 == 3: a[y, :, :3] = shade(c2, 0.55)
        # grain streaks
        for x in range(16):
            if r.random() < 0.05: a[y, x, :3] = shade(c2, 0.8)
    for row in range(4):
        jx = (row*5 + seed.__hash__() % 7) % 15
        a[row*4:row*4+4, jx, :3] = shade(c2, 0.6)
    add_specks(a, r, [shade(c1,1.25)], 5)
    return F(a)

def log_side(seed, c):
    r = rng(seed); a = noise(seed, pal=(c, shade(c,0.7), shade(c,1.15)), weights=(0.5,0.35,0.15), jit=8)
    for x in range(16):
        if x % 4 == 0: a[:, x, :3] = shade(c, 0.55)
        if r.random() < 0.4:
            y = r.randrange(16); a[y, x, :3] = shade(c, 0.65)
    add_specks(a, r, [VEIN_V], 3)
    return F(a)

def log_top(seed, ring, bark):
    r = rng(seed); a = noise(seed, pal=(mix(ring, bark, 0.25), ring), weights=(0.3,0.7), jit=5)
    for y in range(16):
        for x in range(16):
            d = max(abs(x-7.5), abs(y-7.5))
            if int(d) % 2 == 0 and d > 1: a[y, x, :3] = shade(ring, 0.82)
            if d > 6.5: a[y, x, :3] = bark
    add_stars(a, r, 2)
    return F(a)

def wool(seed, color):
    r = rng(seed); c = np.array(color, np.float32)
    a = np.zeros((16,16,4), np.float32)
    for y in range(16):
        for x in range(16):
            f = 0.86 + 0.14 * (((x + y*3) % 4) / 3) + r.uniform(-0.05, 0.05)
            if r.random() < 0.06: f *= 0.78
            a[y, x, :3] = c * f
    # clear horizontal strand shading -> readable pixel layers (BedWars!)
    for y in (3, 7, 11, 15):
        a[y, :, :3] *= 0.78
    for y in (0, 4, 8, 12):
        a[y, :, :3] *= 1.08
    # tiny cosmic sparkle, colour-faithful
    add_specks(a, r, [tuple(np.clip(c*1.35+30,0,255).astype(int))], 5)
    a[..., 3] = 255
    return F(a)

def smooth_tex(seed, color, sparkle_n=6, vein=None):
    r = rng(seed); a = noise(seed, pal=(shade(color,0.94), color, shade(color,1.06)), jit=5)
    add_specks(a, r, [shade(color,1.18), shade(color,0.8)], sparkle_n)
    if vein: glow_veins(a, seed+'v', vein, 2)
    return F(a)

def glazed(seed, color):
    r = rng(seed); a = noise(seed, pal=(shade(color,0.9), color, shade(color,1.12)), jit=5)
    c_dark, c_light = shade(color, 0.62), shade(color, 1.3)
    for y in range(16):
        for x in range(16):
            mx, my = min(x, 15-x), min(y, 15-y)
            if mx in (1, 6) or my in (1, 6): a[y, x, :3] = c_dark
            if abs(x-7.5) + abs(y-7.5) < 3.5: a[y, x, :3] = c_light
            if mx == 3 and my in (3, 12): a[y, x, :3] = c_light
    add_specks(a, r, [VEIN_C], 3)
    return F(a)

def glass(seed, tint=None, pane=False):
    r = rng(seed); a = np.zeros((16,16,4), np.float32)
    tc = tint or hx('#cfe8ff')
    if pane:
        # frame: left/right bars + top/bottom bars
        for y in range(16):
            for x in range(16):
                on_edge = (x in (0,1,14,15) or y in (0,1,14,15))
                if on_edge:
                    a[y, x] = (*shade(tc, 0.95), 255)
                elif (x==y) or (x==y-3):
                    a[y, x] = (*tc, 90)
        a[2, 2:14, :3] = shade(tc, 1.2); a[2, 2:14, 3] = 220
    else:
        for y in range(16):
            for x in range(16):
                if x in (0,15) or y in (0,15):
                    a[y, x] = (*shade(tc, 0.92), 255)
                elif (x - y) in (3, 4) and 2 <= x <= 11:
                    a[y, x] = (*shade(tc, 1.25), 120)
                else:
                    a[y, x, :3] = tc; a[y, x, 3] = 28
        a[1,1] = (*shade(tc,1.3), 255); a[1,2,3] = 160
    return F(a)

def ore(seed, base_fn, gems):
    a = arr_of(base_fn(seed)); r = rng(seed)
    spots = [(r.randrange(2,12), r.randrange(2,12)) for _ in range(5)]
    for (gx, gy) in spots:
        g = r.choice(gems)
        for dy in (0,1):
            for dx in (0,1):
                if (dx,dy) != (1,1) or r.random() < 0.8:
                    a[gy+dy, gx+dx, :3] = g
        a[gy, gx, :3] = shade(g, 1.45)
        a[gy+1, gx+1, :3] = shade(g, 0.75)
    return F(a)

def metal_block(seed, base, trim, deep=None):
    deep = deep or shade(base, 0.55); r = rng(seed)
    a = noise(seed, pal=(base, shade(base,1.12), shade(base,0.88)), jit=5)
    border(a, deep); border_inner = shade(base, 1.25)
    a[1, :, :3] = border_inner; a[-2, :, :3] = border_inner; a[:, 1, :3] = border_inner; a[:, -2, :3] = border_inner
    # centre emblem diamond
    for y in range(16):
        for x in range(16):
            if abs(x-7.5) + abs(y-7.5) < 3.2: a[y, x, :3] = trim
            if abs(x-7.5) + abs(y-7.5) < 1.6: a[y, x, :3] = shade(trim, 1.25)
    for (cx, cy) in [(2,2),(13,2),(2,13),(13,13)]: a[cy, cx, :3] = trim
    add_specks(a, r, [trim], 4)
    return F(a)

def crystal_block(seed, base, light, dark):
    r = rng(seed); a = noise(seed, pal=(base, shade(base,1.15), shade(base,0.85)), jit=6)
    # facet diagonals
    for i in range(16):
        if i < 16: a[i, :, :3] = np.where((np.arange(16) > i)[...,None], a[i,:, :3], dark) if False else a[i,:, :3]
    for y in range(16):
        for x in range(16):
            d = abs(x-y)
            if d in (0, 8): a[y, x, :3] = dark
            if (x+y) % 8 == 0: a[y, x, :3] = light
    border(a, dark, inner=light)
    add_stars(a, r, 5, True)
    return F(a)

def cracked(seed, base_fn, n=6):
    a = arr_of(base_fn(seed)); r = rng(seed)
    add_cracks(a, r, hx('#17121f'), n, 16)
    return F(a)

def mossy(seed, base_fn, frac=0.22):
    a = arr_of(base_fn(seed)); r = rng(seed)
    h, w = 16, 16
    for _ in range(int(256*frac)):
        x, y = r.randrange(w), r.randrange(h)
        a[y, x, :3] = r.choice([hx('#3f7a4a'), hx('#356842'), hx('#4e8a58')])
    return F(a)

def chiseled(seed, base_fn, motif='rune'):
    a = arr_of(base_fn(seed)); r = rng(seed)
    border(a, shade(STONE_D, 0.7))
    mid = shade(STONE_L, 1.1)
    if motif == 'circle':
        for y in range(16):
            for x in range(16):
                d = math.hypot(x-7.5, y-7.5)
                if 2.6 < d < 3.8: a[y, x, :3] = mid
                if d < 1.4: a[y, x, :3] = mid
    else:  # rune: angular star
        pts = [(7,3),(8,3),(8,6),(11,8),(8,9),(8,12),(7,12),(7,9),(4,8),(7,6)]
        for (x,y) in pts: a[y, x, :3] = mid
    return F(a)

def polished(seed, base):
    r = rng(seed); a = noise(seed, pal=(shade(base,0.95), base, shade(base,1.05)), jit=4)
    glow_veins(a, seed+'v', VEIN_V, 2)
    return F(a)

def dirt_tex(seed, c=hx('#6e5138'), dark=hx('#4a3524')):
    r = rng(seed); a = noise(seed, pal=(c, dark, shade(c,1.15)), weights=(0.45,0.35,0.2), jit=10)
    add_specks(a, r, [hx('#8a6f4a'), hx('#3a2a1c')], 22)
    return a

def grass_top(seed, c=hx('#4f9a4a')):
    r = rng(seed); a = noise(seed, pal=(c, shade(c,0.8), shade(c,1.2), hx('#3d8a9a')), weights=(0.5,0.25,0.15,0.1), jit=10)
    add_specks(a, r, [hx('#7ad84f'), hx('#2e7a5c')], 16)
    return F(a)

def grass_side(seed, c=hx('#4f9a4a')):
    a = dirt_tex(seed+'d')
    r = rng(seed)
    for y in range(16):
        for x in range(16):
            depth = 3 + (1 if (x*7+y*3) % 5 == 0 else 0) + (1 if (x+y) % 7 == 0 else 0)
            if y < depth: a[y, x, :3] = jitter(c, 12, r)
    add_cracks(a, r, shade(c,0.7), 2, 8)
    return F(a)

def sand_tex(seed, c=hx('#d8c9a0')):
    r = rng(seed); a = noise(seed, pal=(c, shade(c,0.88), shade(c,1.08)), jit=7)
    add_specks(a, r, [hx('#b8a67e'), hx('#efe0b8')], 18)
    return F(a)

def gravel_tex(seed):
    r = rng(seed); a = noise(seed, pal=(hx('#6e625e'), hx('#8a7f7a'), hx('#554c4c'), hx('#a89a94')), jit=8)
    for _ in range(26):
        x, y = r.randrange(15), r.randrange(15)
        for dy in (0,1):
            for dx in (0,1): a[y+dy, x+dx, :3] = shade(a[y+dy, x+dx,:3].astype(int), r.uniform(0.8,1.2))
    add_specks(a, r, [hx('#c9b8a0')], 8)
    return F(a)

def leaves(seed, c1, c2, opaque=False):
    r = rng(seed); a = noise(seed, pal=(c1, c2, shade(c1,1.2)), weights=(0.5,0.35,0.15), jit=12)
    for y in range(16):
        for x in range(16):
            if not opaque and r.random() < 0.14: a[y, x, 3] = 0
            elif r.random() < 0.05: a[y, x, :3] = shade(c2, 0.65)
    return F(a)

def bedrock_tex(seed):
    r = rng(seed); a = noise(seed, pal=(hx('#3a3a3a'), hx('#5c5c5c'), hx('#242424'), hx('#747474')), jit=14)
    for _ in range(7):
        x, y = r.randrange(14), r.randrange(14)
        c = r.choice([hx('#1a1a1a'), hx('#8a8a8a')])
        a[y:y+2, x:x+2, :3] = c
    return F(a)

def obsidian_tex(seed, tear=False):
    a = noise(seed, pal=(hx('#181024'), hx('#241636'), hx('#2e1c46')), jit=5)
    r = rng(seed)
    for _ in range(4):
        x, y = r.randrange(15), r.randrange(15)
        for dy in range(r.choice([2,3])):
            if y+dy < 16: a[y+dy, x, :3] = VEIN_V if not tear else VEIN_C
    add_specks(a, r, [VEIN_P], 4)
    add_stars(a, r, 3)
    return F(a)

def glowstone_tex(seed):
    r = rng(seed); a = noise(seed, pal=(hx('#8a5a24'), hx('#b87c2e'), hx('#6e451c')), jit=8)
    cells = [(r.randrange(16), r.randrange(16)) for _ in range(11)]
    for (cx, cy) in cells:
        for dy in (-1,0,1):
            for dx in (-1,0,1):
                if 0 <= cx+dx < 16 and 0 <= cy+dy < 16 and r.random() < 0.75:
                    a[cy+dy, cx+dx, :3] = r.choice([hx('#ffd76a'), hx('#ffb84f'), hx('#ffe89a')])
    return F(a)

def soul_sand_tex(seed):
    r = rng(seed); a = noise(seed, pal=(hx('#4a3628'), hx('#5d4634'), hx('#3a2a20')), jit=8)
    # spiral face suggestive swirls
    for (cx, cy) in [(4,5),(11,11)]:
        for y in range(16):
            for x in range(16):
                d = math.hypot(x-cx, y-cy)
                if 1.2 < d < 2.2 and (x+y) % 2 == 0: a[y, x, :3] = hx('#2e2018')
    add_specks(a, r, [hx('#7a5f48')], 10)
    return F(a)

def lantern_frame(seed, glow, frame=hx('#2c2438'), pulse=0):
    r = rng(seed)
    a = noise(seed, pal=(glow, shade(glow,0.85), shade(glow,1.15)), weights=(0.45,0.3,0.25), jit=6)
    f = 0.9 + 0.1*math.sin(pulse * 1.7)
    a[..., :3] *= f
    border(a, frame)
    for (x,y) in [(2,2),(13,2),(2,13),(13,13)]:
        for dy in (0,1):
            for dx in (0,1): a[y+dy, x+dx, :3] = frame
    add_cracks(a, r, shade(glow, 0.6), 3, 10)
    return F(a)

def amethyst_tex(seed, budding=False):
    r = rng(seed)
    base = hx('#5d4a7a') if budding else hx('#7a5fc0')
    a = noise(seed, pal=(base, shade(base,0.8), shade(base,1.2)), jit=7)
    for _ in range(9 if not budding else 5):
        x, y = r.randrange(1,14), r.randrange(1,14)
        c = r.choice([hx('#b89aff'), hx('#d5c2ff'), hx('#9a7fe0')])
        a[y, x, :3] = c; a[y, x, :3] = shade(c, 1.15); a[y+1, x, :3] = c
    add_stars(a, r, 4)
    return F(a)

def sculk_tex(seed):
    r = rng(seed); a = noise(seed, pal=(hx('#141a26'), hx('#1e2a3a'), hx('#0e1420')), jit=6)
    add_cracks(a, r, hx('#3fe0d0'), 7, 12)
    add_specks(a, r, [hx('#7af2e8')], 8)
    return F(a)

def ice_tex(seed, tint=hx('#a8d8f0'), packed=False, blue=False):
    r = rng(seed)
    if blue: tint = hx('#5a7ad8')
    a = noise(seed, pal=(tint, shade(tint,0.85), shade(tint,1.1)), jit=5)
    a[...,3] = 235 if not packed else 255
    add_cracks(a, r, hx('#ffffff'), 4, 12)
    add_specks(a, r, [hx('#e8f6ff')], 10)
    return F(a)

# ---- animated fluids / fire ----
def _flame_frame(seed, idx, layer, w=16, h=16):
    r = rng(f'{seed}-{idx}-{layer}')
    a = np.zeros((h, w, 4), np.float32)
    cols = w
    for x in range(cols):
        tongue = int(6 + 7*abs(math.sin(x*0.9 + idx*1.3 + layer*2.0)) + r.uniform(-2, 3))
        tongue = max(1, min(h, tongue))
        for j in range(tongue):
            y = h - 1 - j
            t = j / max(tongue, 1)
            if t < 0.3: c = hx('#ffe89a')
            elif t < 0.65: c = hx('#ffb84f')
            elif t < 0.88: c = hx('#ff7a3c')
            else: c = hx('#e83a7a')  # cosmic magenta tips
            a[y, x, :3] = jitter(c, 14, r); a[y, x, 3] = 255
    # ragged top
    for x in range(w):
        if r.random() < 0.35: a[0, x, 3] = 0
    return a

def animated_frames(w, h, frames, frame_fn, seed):
    strips = [frame_fn(i) for i in range(frames)]
    return F(np.concatenate(strips, axis=0))

def flow_frame(seed, idx, flow=False, color=None):
    r = rng(f'{seed}-{idx}')
    w = 32 if flow else 16; h = 32 if flow else 16
    base = color or hx('#3c6ee8')
    a = noise(f'{seed}-base', w, h, pal=(base, shade(base,0.82), shade(base,1.2)), jit=8)
    if flow:
        a = np.roll(a, -idx*3, axis=0)
        for x in range(w):
            if (x + idx) % 7 == 0: a[:, x, :3] = shade(base, 1.25)
    else:
        a = np.roll(a, -idx, axis=1)
    # bubbles / embers rising
    for _ in range(20):
        x, y = r.randrange(w), r.randrange(h)
        a[y, x, :3] = shade(base, 1.4)
    return a

def lava_frame(seed, idx, flow=False):
    r = rng(f'{seed}-{idx}')
    w = 32 if flow else 16; h = 32 if flow else 16
    a = noise(f'{seed}-base', w, h, pal=(hx('#e85c14'), hx('#c43c0a'), hx('#ff8a2a')), jit=10)
    if flow: a = np.roll(a, -idx*2, axis=0)
    else: a = np.roll(a, -idx, axis=1)
    for _ in range(16):
        x, y = r.randrange(w), r.randrange(h)
        a[y, x, :3] = r.choice([hx('#ffd76a'), hx('#ff9a3c'), hx('#ffb84f')])
    add_cracks(a, r, hx('#8a2a08'), 3, 10)
    return a

def portal_frame(seed, idx):
    r = rng(f'{seed}-{idx}')
    a = noise(f'{seed}-base', pal=(hx('#5a2fd7'), hx('#7a3ff0'), hx('#3c1a8a')), jit=8)
    a = np.roll(a, -idx*2, axis=0)
    for x in range(16):
        if (x + idx) % 5 == 0: a[:, x, :3] = shade(hx('#9a6aff'), 1.15)
    add_stars(a, r, 4)
    return a

def tnt_side(seed):
    r = rng(seed); a = noise(seed, pal=(hx('#c43c14'), hx('#a82e0e'), hx('#e85c1c')), jit=7)
    a[5:11, :, :3] = hx('#e8e0d0')
    a[4, :, :3] = hx('#2c1c14'); a[11, :, :3] = hx('#2c1c14')
    # tiny TNT lettering (3x5 glyphs) in dark red-brown
    glyphs = {'T': ['111','010','010','010','010'], 'N': ['1001','1101','1011','1001','1001']}
    x0 = 1
    strides = {'T':4, 'N':5}
    for ch in 'TNT':
        g = glyphs[ch]
        for dy, row in enumerate(g):
            for dx, v in enumerate(row):
                if v == '1': a[5+dy, x0+dx, :3] = hx('#7a1c08')
        x0 += strides[ch]
    return F(a)

def cake_tex(part):
    r = rng('cake'+part)
    if part == 'side':
        a = noise('cake', pal=(hx('#e8dcc0'), hx('#d8c8a8')), jit=6)
        a[0:5, :, :3] = hx('#d8dce8'); a[5:8, :, :3] = hx('#c83a5e')
        a[8:16, :, :3] = hx('#b8844a')
        for x in (3, 8, 13): a[3, x, :3] = hx('#e83a3c')
        return F(a)
    if part == 'top':
        a = noise('cake', pal=(hx('#f2e8d8'), hx('#e8dcc0')), jit=5)
        a[1:4, 1:15, :3] = hx('#d8dce8'); a[4:6, 1:15, :3] = hx('#c83a5e')
        for x in (3, 8, 13): a[2, x, :3] = hx('#e83a3c')
        return F(a)
    if part == 'bottom':
        return F(noise('cakeb', pal=(hx('#c9a86a'), hx('#a8844c')), jit=6))
    a = noise('cakei', pal=(hx('#e0b47a'), hx('#c99a58')), jit=6)
    a[6:10, :, :3] = hx('#7a4a26')
    return F(a)

def bookshelf_tex(seed):
    r = rng(seed); a = planks_arr = arr_of(planks(seed, hx('#7a5a3a')))
    shelf = hx('#8a6a45'); dark = hx('#2c1c10')
    a[0:2, :, :3] = shelf; a[7:9, :, :3] = shelf; a[14:16, :, :3] = shelf
    book_cols = [hx('#9a3450'), hx('#335f8a'), hx('#9a8434'), hx('#4a7a34'), hx('#6e348a'), hx('#cfc4ae'), hx('#2a7a74')]
    a[2:14, :, :3] = hx('#241610')
    for y0 in (2, 9):
        x = 1
        while x < 14:
            bw = r.choice([1,2,2,3]); c = r.choice(book_cols)
            a[y0:y0+5, x:x+bw, :3] = c
            a[y0, x:x+bw, :3] = shade(c, 1.3)
            a[y0+4, x:x+bw, :3] = shade(c, 0.6)
            x += bw + (1 if r.random() < 0.3 else 0)
    a[2:7, :, 3] = np.maximum(a[2:7, :, 3], 255)
    return F(a)

def crafting_front(seed):
    a = arr_of(planks(seed+'p', hx('#a88454')))
    # tool panel: darker inset + hammer/wrench hints
    a[5:13, 3:13, :3] = hx('#6e5638')
    a[6:7, 4:12, :3] = hx('#4a3520'); a[11:12, 4:12, :3] = hx('#4a3520')
    a[7:11, 5:7, :3] = hx('#8d94c0'); a[8:10, 9:11, :3] = hx('#ffd76a')
    return F(a)

def crafting_top(seed):
    a = arr_of(planks(seed+'p', hx('#b08c58')))
    for i in (5, 10):
        a[i, 1:15, :3] = hx('#6e5638'); a[1:15, i, :3] = hx('#6e5638')
    return F(a)

def furnace_front(seed, on=False, blast=False):
    base = hx('#4a4458') if not blast else hx('#3c3c48')
    a = arr_of(bricks(seed+'b', base, hx('#241f30')))
    fc = hx('#ffb84f') if on else hx('#14101c')
    a[6:11, 4:12, :3] = fc
    if on:
        a[7:10, 5:11, :3] = hx('#ffe89a'); a[8, 6:10, :3] = hx('#fff6d8')
    a[2:4, 5:11, :3] = hx('#2c2838')
    return F(a)

def enchanting_side(seed):
    a = arr_of(obsidian_tex(seed+'o'))
    a[5:12, 2:14, :3] = hx('#3a2a52')
    for x in range(3, 14, 3): a[6:11, x, :3] = hx('#c43c5e')
    return F(a)

def enchanting_top(seed):
    a = arr_of(obsidian_tex(seed+'o'))
    a[4:12, 4:12, :3] = hx('#2c1e44')
    a[6:10, 6:10, :3] = hx('#e8e0d0'); a[7:9, 7:9, :3] = VEIN_C
    return F(a)

def anvil_tex(seed, part='top', dmg=0):
    r = rng(seed+part+str(dmg))
    base = hx('#3a3f5c')
    a = noise(seed+part, pal=(base, shade(base,0.8), shade(base,1.18)), jit=6)
    if part == 'top':
        a[5:11, 1:15, :3] = shade(base, 1.2)
        a[6:10, 2:5, :3] = shade(base, 1.05)
    elif part == 'side':
        a[4:12, 3:13, :3] = shade(base, 0.9)
        a[7:9, 5:11, :3] = hx('#241a10')
    add_cracks(a, r, hx('#141824'), 2+dmg, 10)
    add_specks(a, r, [hx('#8d94c0')], 5)
    return F(a)

def cauldron_tex(seed, part='side'):
    a = noise(seed+part, pal=(hx('#3c3f4a'), hx('#2c2f38'), hx('#555a68')), jit=6)
    if part == 'side':
        a[3:5, :, :3] = hx('#555a68'); a[12:14, :, :3] = hx('#22242c')
    elif part == 'top':
        a[3:13, 3:13, :3] = hx('#1c2c52'); a[4:12, 4:12, :3] = hx('#2a4a8a')
        a[5:11, 5:11, :3] = hx('#3c6ee8')
    elif part == 'inner':
        a[2:14, 2:14, :3] = hx('#14161e')
    return F(a)

def hopper_tex(seed, part='top'):
    a = noise(seed+part, pal=(hx('#4a4e5c'), hx('#343842'), hx('#6a707f')), jit=6)
    if part == 'top':
        a[2:14, 2:14, :3] = hx('#14161e'); a[7:9, 7:9, :3] = hx('#3c3f4a')
        border(a, hx('#22242c'))
    elif part == 'side':
        a[:, 7:9, :3] = hx('#22242c'); a[13:16, 5:11, :3] = hx('#22242c')
    else:
        a[2:14, 2:14, :3] = hx('#1c1e26')
    return F(a)

def dispenser_front(seed, dropper=False):
    a = arr_of(bricks(seed+'b', hx('#5a5266'), hx('#2c2438')))
    a[5:11, 5:11, :3] = hx('#14101c')
    if not dropper:
        a[6:10, 6:10, :3] = hx('#3c3648'); a[7:9, 7:9, :3] = hx('#0a0812')
    return F(a)

def spawner_tex(seed):
    r = rng(seed); a = np.zeros((16,16,4), np.float32)
    # cage bars
    for x in (1, 5, 9, 13):
        a[:, x, :3] = hx('#6e688c'); a[:, x, 3] = 255
    for y in (1, 5, 9, 13):
        a[y, :, :3] = hx('#6e688c'); a[y, :, 3] = 255
    border(a, hx('#4a4460'))
    # spinning core glow
    a[6:10, 6:10, :3] = hx('#3c1a8a'); a[7:9, 7:9, :3] = VEIN_C
    add_specks(a, r, [hx('#b8b0d8')], 6)
    return F(a)

def beacon_tex(seed):
    a = noise(seed, pal=(hx('#b8e8f8'), hx('#8ad0e8'), hx('#d8f4ff')), jit=5)
    border(a, hx('#5a8aa8'))
    a[6:10, 6:10, :3] = hx('#3fe0d0'); a[7:9, 7:9, :3] = hx('#c8fbff')
    return F(a)

def endframe_tex(seed, part='side'):
    a = arr_of(bricks(seed+'b', hx('#3f5a52'), hx('#22332e')))
    if part == 'eye':
        a[4:12, 4:12, :3] = hx('#5a2fd7'); a[6:10, 6:10, :3] = hx('#9a6aff'); a[7:9, 7:9, :3] = hx('#e8dcff')
    elif part == 'top':
        a[3:13, 3:13, :3] = hx('#2c3f36'); a[6:10, 6:10, :3] = hx('#14101c')
    return F(a)

def command_block_tex(seed, part='side'):
    a = noise(seed+part, pal=(hx('#8a6a4a'), hx('#6e563c'), hx('#a8845c')), jit=7)
    border(a, hx('#4a3520'))
    if part == 'front':
        a[4:12, 4:12, :3] = hx('#3c2a18')
        for (x,y) in [(6,6),(9,6),(6,9),(9,9)]: a[y, x, :3] = hx('#ffd76a')
    return F(a)

def daylight_top(seed, inv=False):
    a = noise(seed, pal=(hx('#8a7a5a'), hx('#a8946e')), jit=6)
    a[3:13, 3:13, :3] = hx('#d8c8a0') if not inv else hx('#5a5f8a')
    a[6:10, 6:10, :3] = hx('#ffd76a') if not inv else VEIN_V
    return F(a)

def jukebox_tex(seed, part='side'):
    a = arr_of(planks(seed+'p', hx('#7a5a3a')))
    if part == 'side':
        a[6:10, 5:11, :3] = hx('#2c1c10'); a[7:9, 6:10, :3] = hx('#6e5638')
    else:
        a[5:11, 5:11, :3] = hx('#3a2a1a'); a[6:10, 6:10, :3] = hx('#5c4630')
    return F(a)

def observer_tex(seed, part='front'):
    a = noise(seed+part, pal=(hx('#6e6884'), hx('#8a84a4'), hx('#4a4458')), jit=6)
    if part == 'front':
        a[5:11, 5:11, :3] = hx('#14101c'); a[6:10, 6:10, :3] = hx('#c43c5e'); a[7:9, 7:9, :3] = hx('#e85c7a')
    elif part == 'back':
        a[6:10, 6:10, :3] = hx('#c43c14')
    else:
        a[7:9, :, :3] = hx('#2c2838')
    return F(a)

def pumpkin_tex(seed, part='side', face=None):
    r = rng(seed+part)
    a = noise(seed+part, pal=(hx('#c4761c'), hx('#a85f14'), hx('#e08c28')), jit=7)
    for x in (3, 8, 12): a[:, x, :3] = shade(hx('#a85f14'), 0.75)
    if part == 'top':
        a[7:9, 7:9, :3] = hx('#5c7028')
    if face:
        glow = hx('#ffb84f') if face == 'on' else hx('#2c1a08')
        a[5:7, 4:6, :3] = glow; a[5:7, 10:12, :3] = glow
        a[8:9, 7:9, :3] = glow
        a[11:13, 5:11, :3] = glow
        if face == 'on':
            a[5:7, 4:6, :3] = hx('#ffe89a'); a[11:12, 5:11, :3] = hx('#ffe89a')
    return F(a)

def melon_tex(seed, part='side'):
    r = rng(seed)
    a = noise(seed+part, pal=(hx('#8ab84c'), hx('#6e9a3a'), hx('#a8cc62')), jit=7)
    if part == 'side':
        for x in (2, 6, 10, 14): a[:, x, :3] = shade(hx('#6e9a3a'), 0.7)
    else:
        a[7:9, 7:9, :3] = hx('#5c7028')
    return F(a)

def cactus_tex(seed, part='side'):
    a = noise(seed+part, pal=(hx('#3f7a32'), hx('#35662a'), hx('#4e8a3e')), jit=7)
    if part == 'side':
        for x in (0, 5, 10, 15): a[:, x, :3] = shade(hx('#35662a'), 0.7)
        for y in range(16):
            for x in range(16):
                if (x*3+y*5) % 11 == 0: a[y, x, :3] = hx('#e8f0d8')
    elif part == 'top':
        a[3:13, 3:13, :3] = hx('#4e8a3e')
    return F(a)

def hay_tex(seed, part='side'):
    r = rng(seed)
    a = noise(seed+part, pal=(hx('#c9a83c'), hx('#a8842c'), hx('#e0bc54')), jit=8)
    if part == 'side':
        a[7:9, :, :3] = hx('#8a6a24')
    else:
        for y in range(16):
            for x in range(16):
                if (x+y) % 6 == 0: a[y, x, :3] = shade(hx('#a8842c'), 0.8)
    return F(a)

def snow_tex(seed, c=hx('#f4f8fc')):
    r = rng(seed); a = noise(seed, pal=(c, shade(c,0.94), shade(c,1.0)), jit=4)
    add_specks(a, r, [hx('#d8e4f4')], 8)
    return F(a)

def shelf_tex(seed, c1):
    a = arr_of(planks(seed+'p', c1))
    a[5:7, 2:14, :3] = shade(c1, 0.55); a[10:12, 2:14, :3] = shade(c1, 0.55)
    a[3:5, 3:13, :3] = shade(c1, 0.75); a[13:15, 3:13, :3] = shade(c1, 0.75)
    return F(a)

def barrel_tex(seed, part='side'):
    a = arr_of(planks(seed+'p', hx('#8a6a45')))
    if part == 'side':
        a[2:4, :, :3] = hx('#3a3f4a'); a[12:14, :, :3] = hx('#3a3f4a')
    elif part == 'top':
        a[4:12, 4:12, :3] = hx('#5c4630')
    return F(a)

def beehive_front(seed):
    a = arr_of(planks(seed+'p', hx('#c9a83c')))
    a[3:13, 3:13, :3] = hx('#8a6a24')
    for y in range(4, 13):
        for x in range(4, 13):
            if (x + y) % 3 == 0: a[y, x, :3] = hx('#e0bc54')
    a[7:10, 6:10, :3] = hx('#14101c')
    return F(a)

def target_tex(seed):
    a = noise(seed, pal=(hx('#c9b088'), hx('#b89a6a')), jit=5)
    for y in range(16):
        for x in range(16):
            d = math.hypot(x-7.5, y-7.5)
            if d < 2: a[y, x, :3] = hx('#c43c14')
            elif d < 4: a[y, x, :3] = hx('#e8dcc0')
            elif d < 6: a[y, x, :3] = hx('#c43c14')
    return F(a)

def grindstone_side(seed):
    a = arr_of(planks(seed+'p', hx('#6e5638')))
    a[6:10, 4:12, :3] = hx('#8a8a94'); a[7:9, 6:10, :3] = hx('#b8b8c0')
    return F(a)
