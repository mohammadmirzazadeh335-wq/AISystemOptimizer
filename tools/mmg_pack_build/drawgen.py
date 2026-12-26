"""Drawn assets: new-modern items, HUD sprites, skies, panorama."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from mmglib import *

def pxmap(rows, palette):
    h = len(rows); w = len(rows[0])
    img = Image.new('RGBA', (w, h), (0,0,0,0))
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == '.': continue
            c = palette[ch]
            px[x, y] = (c[0], c[1], c[2], 255)
    return img

C = {'k': hx('#14101f'), 'K': hx('#241b36'), 'w': hx('#e8f4ff'), 'W': hx('#ffffff'),
     'c': hx('#38e1ff'), 'C': hx('#7ae8ff'), 'v': hx('#7b3fd4'), 'V': hx('#9a6aff'),
     'p': hx('#ff4fd8'), 'P': hx('#ffa8ec'), 'g': hx('#ffc84f'), 'G': hx('#ffe89a'),
     'b': hx('#3c6ee8'), 'B': hx('#5c8aff'), 'r': hx('#e83a4f'), 'R': hx('#ff7a8a'),
     'o': hx('#e87c2a'), 'y': hx('#e8c832'), 'Y': hx('#fff3a0'), 'n': hx('#7a4a2b'), 'N': hx('#4a2f18'),
     's': hx('#8d94c0'), 'S': hx('#c3c9e8'), 't': hx('#2a9a8a'), 'T': hx('#3fc4ae'),
     'h': hx('#ffb84f'), 'H': hx('#ffd76a')}

ICONS = {}
ICONS['totem_of_undying'] = pxmap([
"......kkkk......",
".....kggggkg....",
"....kggggggGk...",
"....kgkrkrgGk...",
"....kggggggGk...",
".....kgggGgk....",
"...kkkkkkkkkk...",
"..kGGGGGGGGGGk..",
"..kGkBBBBBBkGk..",
".kGGkBBBBBBkGGk.",
".kGkBBBBBBBBkGk.",
"..kkkBBBBBBkkk..",
"....kBBBBBBk....",
"....kBkBBBBk....",
"....kkkkkkkk....",
"................"], C)
ICONS['wind_charge'] = pxmap([
"................",
".....ccccc......",
"...ccwwwwwcc....",
"..cwWvvvwwWwc...",
".cvvVVVVvvvvc...",
".cvvVcPPvccc....",
"..ccvPPPc.......",
"...ccccc........",
"......c.........",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['breeze_rod'] = pxmap([
".............yy.",
"............yYYy",
"...........oy...",
"..........oy....",
".........oy.....",
"........oy......",
".......oy.......",
"......oy........",
".....oy.........",
"....oy..........",
"...oy...........",
"..oy............",
".oy.............",
"oy..............",
"................",
"................"], C)
ICONS['echo_shard'] = pxmap([
"................",
"......kk........",
".....kvvk.......",
"....kvVVvk......",
"...kvVccVvk.....",
"...kVcCcWvk.....",
"....kvVVvk......",
".....kvvk.......",
"......kk........",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['heart_of_the_sea'] = pxmap([
"................",
"..kkk....kkk....",
".kcccK..Kccck...",
".kcCcCkKcCcCk...",
"..kccCCCccck....",
"...kccccc....",
"....kcccCk......",
".....kccc.......",
"......kc........",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['nautilus_shell'] = pxmap([
"................",
".....kkkk.......",
"...kksssskk.....",
"..kssSSSSsssk...",
".ksSSkWWkSSSk...",
".ksSkWkkWkSSk...",
"..kkSkWWkSkk....",
".....kSSSkk.....",
"....kSSSk.......",
"....kSSk........",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['phantom_membrane'] = pxmap([
"................",
"..kkkkkkkk......",
".kvvvvvvvvkk....",
".kvVVVVVVVVk....",
"kvvVkkVVVkvvk...",
"kvVk..kVVk..vk..",
"kkk....kkk......",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['turtle_scute'] = pxmap([
"................",
"................",
"....kkkkkkkk....",
"..kkSSSSSSSSkk..",
".kSSsSSSsSSSSSk.",
".kSSsSSSSsSSSk..",
"..kkSSSSSSSSkk..",
"....kkkkkkkk....",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['armadillo_scute'] = pxmap([
"................",
"................",
"....kkkkkkkk....",
"..kkvvvvvvvvkk..",
".kvVVvvVVvvVk...",
".kvVvVVVVvVvk...",
"..kkvvvvvvvvkk..",
"....kkkkkkkk....",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['goat_horn'] = pxmap([
"......kkkk......",
"....kksssskk....",
"...kssSSSSssk...",
"..kssSSkSSSSk...",
"..kSsSkkSSSSk...",
".ksssskkSSSSk...",
".ksssSSSSSSk....",
"..kkSSSSSSk.....",
"....kkkkkk......",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['spyglass'] = pxmap([
".............kk.",
"....kkkkk...kcck",
"...kcccccK..kcck",
"..kcccKKKKK..kk.",
".kcccKNNNNk.....",
".kccKNNNNNNk....",
"..kkNNNNNNk.....",
".....kNNNNk.....",
"......kkkk......",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['bundle'] = pxmap([
"................",
"......kkkk......",
".....kNNNNk.....",
"....kNnnnnNk....",
"...kNnnnRRnNk...",
"...knnnnnnnk....",
"...knnRRRnnk....",
"...knnRRRnnk....",
"...knnnnnnnk....",
"....kkkkkkkk....",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['honey_bottle'] = pxmap([
"................",
"......kkkk......",
".....kSSSSk.....",
"....kSSssSSk....",
"....kSShhhhk....",
"....kShHHHhk....",
"....kSHHHHhk....",
"....kShHHHhk....",
"....kShhhhhk....",
".....kssssk.....",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['honeycomb'] = pxmap([
"................",
"..kkk...kkk.....",
".kHHHk.kHHHk....",
".kHhhHkHhhHk....",
"..kkkHHHkkk.....",
"..kHHHhhHk......",
".kHhhHkHHk......",
".kHHHkkkk.......",
"..kkk...........",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['chorus_fruit'] = pxmap([
"................",
".....kkkk.......",
"....kvvvvk......",
"...kvvVVvvk.....",
"...kvVVVVvk.....",
"....kvvvvk..k...",
".....kkkk..kvk..",
"...........kk...",
"....kkkkkk......",
"...kvvvvvvk.....",
"...kvVVVVvk.....",
"....kvvvvk......",
".....kkkk.......",
"................",
"................",
"................",
"................"], C)
ICONS['popped_chorus_fruit'] = pxmap([
"................",
"................",
".....kkkkk......",
"...kkvvvvvkk....",
"..kvvVVVVVvvk...",
"..kvVVVVVVVvk...",
"...kkvvvvvkk....",
".....kkkkk......",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['ominous_bottle'] = pxmap([
"................",
"......kkkk......",
".....kvvvvk.....",
"....kvvvvvvk....",
"....kvVVVVvk....",
"....kvVkkVvk....",
"....kvvvvvvk....",
"....kvVVVVvk....",
".....kkkkkk.....",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['debug_stick'] = pxmap([
"............kkk.",
"...........kRrk.",
"..........kRrk..",
".........kRrk...",
"........kRrk....",
".......kRrk.....",
"......kRrk......",
".....kRrk.......",
"....kRrk........",
"...kRrk.........",
"..kRrk..........",
".kRrk...........",
"krrk............",
"................",
"................",
"................",
"................"], C)
ICONS['trial_key'] = pxmap([
"................",
".....kkkkkk.....",
"...kkhhhhhhkk...",
"..khhkkkkkkhhk..",
"..khk......khk..",
"..khk......khk..",
"..khhk....khhk..",
"...khhhhhhhkh...",
".....khhhhk.....",
"......khhk......",
".......khk......",
"......khhk......",
"......khhk......",
".......kk.......",
"................",
"................"], C)
ICONS['ominous_trial_key'] = pxmap([
"................",
".....kkkkkk.....",
"...kkppppppkk...",
"..kppkkkkkkppk..",
"..kpk......kpk..",
"..kpk......kpk..",
"..kpkk....kkpk..",
"...kpppppppkk...",
".....kppppk.....",
"......kppk......",
".......kpk......",
"......kppk......",
"......kppk......",
".......kk.......",
"................",
"................"], C)
ICONS['sweet_berries'] = pxmap([
"................",
"....k..k........",
"...krk..krk.....",
"....kkkkkk......",
"...kRRkRRk......",
"..kRRkkRRk......",
"..kRkRRkRk......",
"...kkkkkk.......",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['glow_berries'] = pxmap([
"................",
"....k..k........",
"...khk..khk.....",
"....kkkkkk......",
"...kookook......",
"..koHHkoHHk.....",
"..koHHkoHok.....",
"...kkkkkk.......",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['beetroot'] = pxmap([
"....t.t.........",
"...tTtTt........",
"....kttk........",
"...krrrRk.......",
"..krrRRRrk......",
"..krRRRRrk......",
"...kRRRRk.......",
"....krrrk.......",
".....krk........",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['cocoa_beans'] = pxmap([
"................",
"................",
"...kkk..kkk.....",
"..knnnkknnnk....",
"..knNnkknNnk....",
"...kkk..kkk.....",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['dried_kelp'] = pxmap([
"................",
".....kkkk.......",
"....kttttk......",
"....ktTTttk.....",
"....kttttk......",
"....ktKKttk.....",
"....kttttk......",
"....ktTTttk.....",
"....kttttk......",
".....kkkk.......",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)
ICONS['turtle_shell'] = pxmap([
"................",
"....kkkkkkkk....",
"..kkSSSSSSSSkk..",
".kSSsSSssSSSk...",
".kSsSSSSSSSSk...",
"..kkssSSSSkk....",
"....kkkkkkkk....",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................",
"................"], C)

def crossbow_icon(stage=0, with_arrow=False):
    # 16x16 pixel crossbow: diagonal stock, horizontal limbs, string by stage
    rows = [list(r) for r in [
"................",
"................",
".kkkkkkkkkkkkkk.",
"knnnnnnnnnnnnnnk",
".kkkkkkkkkkkkkk.",
".......kk.......",
"......knnk......",
".....knnnnk.....",
"....knnnnnk.....",
"...knnnnk.......",
"..knnnk.........",
".knnk...........",
"knnk............",
"kk...............",
"................",
"................"]]
    # string: stage0 straight across top (drawn pulled), stages pull back at centre
    if stage == 0:
        for x in range(1, 15): rows[0][x] = 'w'
        rows[0][7] = 'w'
    elif stage == 1:
        for x in range(1, 15):
            y = 0 if abs(x-7) > 3 else 2
            if 0 <= y < 16: rows[y][x] = 'w'
    elif stage == 2:
        for x in range(1, 15):
            y = max(0, 4 - abs(x-7)//1) if abs(x-7) <= 4 else 0
            rows[min(y,4)][x] = 'w'
    if with_arrow:
        for x in range(4, 15): rows[1][x] = 'S'
        rows[1][15] = 'c'; rows[0][14] = 'S'; rows[2][14] = 'S'
        for x in range(1,4): rows[1][x] = 'n'
    pal = dict(C); pal['w'] = hx('#f0f0f0')
    return pxmap([''.join(r) for r in rows], pal)

def _grad_mask(size, mask_img, top, bottom):
    w, h = size
    grad = Image.new('RGB', (w, h))
    gp = grad.load()
    for y in range(h):
        c = mix(bottom, top, y / max(h-1,1))
        for x in range(w): gp[x, y] = c
    out = Image.new('RGBA', (w, h), (0,0,0,0))
    out.paste(grad, (0,0), mask_img)
    return out

def draw_mace(size=256):
    """Smooth HD mace icon matching the pack's 256px item art style."""
    s = size
    img = Image.new('RGBA', (s, s), (0,0,0,0))
    d = ImageDraw.Draw(img)
    # handle from bottom-left to head centre
    hx_, hy_ = s*0.16, s*0.86
    cx_, cy_ = s*0.62, s*0.38
    d.line([(hx_,hy_),(cx_,cy_)], fill=(58,38,80,255), width=max(4,int(s*0.055)))
    d.line([(hx_+s*0.012,hy_-s*0.012),(cx_-s*0.02,cy_+s*0.02)], fill=(122,84,160,255), width=max(2,int(s*0.02)))
    # grip wraps
    for t in (0.12, 0.3, 0.48):
        x = hx_ + (cx_-hx_)*t; y = hy_ + (cy_-hy_)*t
        d.ellipse([x-s*0.03, y-s*0.03, x+s*0.03, y+s*0.03], fill=(38,224,255,255))
    # spiked head: star polygon
    pts = []
    spikes = 8
    for i in range(spikes*2):
        ang = 2*math.pi*i/(spikes*2) - math.pi/2
        rad = s*0.24 if i % 2 == 0 else s*0.145
        pts.append((cx_+rad*math.cos(ang), cy_+rad*math.sin(ang)))
    mask = Image.new('L', (s,s), 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    head = _grad_mask((s,s), mask, hx('#c3c9e8'), hx('#4a4468'))
    img.paste(head, (0,0), head)
    d = ImageDraw.Draw(img)
    d.line(pts+[pts[0]], fill=(16,12,28,255), width=max(3,int(s*0.016)))
    # glowing core
    d.ellipse([cx_-s*0.07, cy_-s*0.07, cx_+s*0.07, cy_+s*0.07], fill=(56,225,255,255), outline=(16,12,28,255), width=max(2,int(s*0.012)))
    d.ellipse([cx_-s*0.03, cy_-s*0.05, cx_+s*0.01, cy_+s*0.01], fill=(200,251,255,255))
    # pommel
    d.ellipse([hx_-s*0.045, hy_-s*0.045, hx_+s*0.045, hy_+s*0.045], fill=(255,200,79,255), outline=(16,12,28,255), width=max(2,int(s*0.012)))
    return img

def draw_trident_entity(size=64):
    s = size
    img = Image.new('RGBA', (s, s), (0,0,0,0))
    d = ImageDraw.Draw(img)
    steel = (141,148,192,255); dark = (30,26,48,255); glow = (56,225,255,255)
    # shaft diagonal bottom-left -> top-right
    d.line([(s*0.16,s*0.86),(s*0.66,s*0.28)], fill=dark, width=max(3,int(s*0.11)))
    d.line([(s*0.18,s*0.84),(s*0.64,s*0.30)], fill=steel, width=max(2,int(s*0.065)))
    # wrap bands
    for t in (0.25, 0.45, 0.62):
        x = s*0.16 + (s*0.66-s*0.16)*t; y = s*0.86 - (s*0.86-s*0.28)*t
        d.ellipse([x-s*0.045, y-s*0.045, x+s*0.045, y+s*0.045], fill=glow)
    # three prongs
    tip = (s*0.66, s*0.28)
    for (ex, ey) in [(s*0.88, s*0.08), (s*0.72, s*0.06), (s*0.94, s*0.30)]:
        d.line([tip, (ex, ey)], fill=dark, width=max(3,int(s*0.09)))
        d.line([tip, (ex, ey)], fill=steel, width=max(2,int(s*0.05)))
        d.ellipse([ex-s*0.03, ey-s*0.03, ex+s*0.03, ey+s*0.03], fill=glow)
    return img

def draw_shield_entity(size=64):
    s = size
    img = Image.new('RGBA', (s, s), (0,0,0,0))
    mask = Image.new('L', (s, s), 0)
    d = ImageDraw.Draw(mask)
    d.polygon([(s*0.14,s*0.10),(s*0.86,s*0.10),(s*0.86,s*0.52),(s*0.50,s*0.92),(s*0.14,s*0.52)], fill=255)
    body = _grad_mask((s,s), mask, hx('#8d94c0'), hx('#3a3358'))
    img.paste(body, (0,0), body)
    d = ImageDraw.Draw(img)
    outline = [(s*0.14,s*0.10),(s*0.86,s*0.10),(s*0.86,s*0.52),(s*0.50,s*0.92),(s*0.14,s*0.52),(s*0.14,s*0.10)]
    d.line(outline, fill=(14,10,24,255), width=max(2,int(s*0.045)))
    d.line([(s*0.22,s*0.17),(s*0.78,s*0.17),(s*0.78,s*0.50),(s*0.50,s*0.80),(s*0.22,s*0.50),(s*0.22,s*0.17)], fill=(255,200,79,255), width=max(2,int(s*0.03)))
    # centre emblem diamond (light area lets banner patterns read through)
    d.polygon([(s*0.50,s*0.26),(s*0.66,s*0.44),(s*0.50,s*0.66),(s*0.34,s*0.44)], fill=(232,238,255,255), outline=(14,10,24,255))
    d.polygon([(s*0.50,s*0.36),(s*0.58,s*0.44),(s*0.50,s*0.54),(s*0.42,s*0.44)], fill=(56,225,255,255))
    return img

def draw_elytra_entity(size=64):
    w, h = size, size//2
    img = Image.new('RGBA', (w, h), (0,0,0,0))
    d = ImageDraw.Draw(img)
    mem = (74,44,128,255); mem2 = (100,62,166,255); edge = (56,225,255,255)
    for sgn in (-1, 1):
        cx = w//2 + sgn*w*0.06
        tip = (cx + sgn*w*0.42, h*0.16)
        bot = (cx + sgn*w*0.36, h*0.92)
        mid = (cx + sgn*w*0.30, h*0.38)
        d.polygon([(cx, h*0.10), tip, bot, (cx, h*0.62)], fill=mem)
        d.polygon([(cx, h*0.14), mid, (cx+sgn*w*0.18, h*0.66), (cx, h*0.58)], fill=mem2)
        d.line([(cx, h*0.14), tip], fill=edge, width=2)
        for t in (0.3, 0.55, 0.8):
            x = cx + (tip[0]-cx)*t; y = h*0.14 + (tip[1]-h*0.14)*t
            d.line([(x,y),(cx+sgn*w*0.10, h*0.62)], fill=edge, width=1)
    d.rectangle([w*0.46, h*0.08, w*0.54, h*0.62], fill=(40,30,64,255))
    return img

# ---------- HUD sprites ----------
HEART_MAP = [
".XX..XX.",
"XXXXXXwX".replace('w','X'),
"XXXXXXXX",
"XXXXXXXX",
".XXXXXX.",
"..XXXX..",
"...XX...",
"........",
]
def _heart_pxmap(fill, hi, outline=hx('#14060c')):
    pal = {'X': fill, 'w': hi, 'k': outline}
    rows = [
        ".kk..kk.",
        "kXXkkXXk",
        "kXwXXXXk",
        "kXXXXXXk",
        "kXXXXXXk",
        ".kXXXXk.",
        "..kXXk..",
        "...kk...",
    ]
    return pxmap(rows, pal).resize((18,18), Image.NEAREST)

def heart_sprite(kind='full'):
    if kind == 'full':
        return _heart_pxmap(hx('#e8314f'), hx('#ffb0be'))
    if kind == 'half':
        img = _heart_pxmap(hx('#e8314f'), hx('#ffb0be'))
        a = arr_of(img)
        a[:, 9:, :3] = hx('#3a2430'); a[:, 9:, 3] = np.where(a[:, 9:, 3] > 0, 255, a[:, 9:, 3])
        # right half becomes empty container look
        empty = _heart_pxmap(hx('#241a2e'), hx('#4a3a5c'))
        ea = arr_of(empty)
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    if kind == 'container':
        return _heart_pxmap(hx('#241a2e'), hx('#4a3a5c'))
    if kind == 'hardcore_full':
        return _heart_pxmap(hx('#8a1a2e'), hx('#e8b0c0'))
    if kind == 'hardcore_half':
        img = _heart_pxmap(hx('#8a1a2e'), hx('#e8b0c0'))
        a = arr_of(img); ea = arr_of(_heart_pxmap(hx('#1c1216'), hx('#3c2a30')))
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    if kind == 'hardcore_container':
        return _heart_pxmap(hx('#1c1216'), hx('#3c2a30'))
    if kind in ('absorbing_full',):
        return _heart_pxmap(hx('#e8c832'), hx('#fff3c0'))
    if kind in ('absorbing_half',):
        img = _heart_pxmap(hx('#e8c832'), hx('#fff3c0'))
        a = arr_of(img); ea = arr_of(_heart_pxmap(hx('#2e2a1a'), hx('#5c543a')))
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    if kind == 'absorbing_container':
        return _heart_pxmap(hx('#2e2a1a'), hx('#5c543a'))
    if kind in ('poisoned_full', 'poison_full'):
        return _heart_pxmap(hx('#8a4fd8'), hx('#d5b8ff'))
    if kind in ('poisoned_half', 'poison_half'):
        img = _heart_pxmap(hx('#8a4fd8'), hx('#d5b8ff'))
        a = arr_of(img); ea = arr_of(_heart_pxmap(hx('#221a33'), hx('#4a3a6e')))
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    if kind in ('poisoned_container', 'poison_container'):
        return _heart_pxmap(hx('#221a33'), hx('#4a3a6e'))
    if kind in ('withered_full', 'wither_full'):
        return _heart_pxmap(hx('#4a4458'), hx('#8d94c0'))
    if kind in ('withered_half', 'wither_half'):
        img = _heart_pxmap(hx('#4a4458'), hx('#8d94c0'))
        a = arr_of(img); ea = arr_of(_heart_pxmap(hx('#1c1a24'), hx('#3a3650')))
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    if kind in ('withered_container', 'wither_container'):
        return _heart_pxmap(hx('#1c1a24'), hx('#3a3650'))
    if kind in ('frozen_full',):
        return _heart_pxmap(hx('#a8dff8'), hx('#ffffff'))
    if kind in ('frozen_half',):
        img = _heart_pxmap(hx('#a8dff8'), hx('#ffffff'))
        a = arr_of(img); ea = arr_of(_heart_pxmap(hx('#24303e'), hx('#4a627a')))
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    if kind == 'frozen_container':
        return _heart_pxmap(hx('#24303e'), hx('#4a627a'))
    if kind == 'full_blinking':
        return _heart_pxmap(hx('#ffffff'), hx('#ffffff'))
    return _heart_pxmap(hx('#e8314f'), hx('#ffb0be'))

FOOD_MAP = [
"....kkkkk.",
"..kSSSSSk.",
".kSSwSSSk.",
".kSSSSSSkk",
"kSSSSSSkww",
"kSSSSSSkww",
".kSSSSSk..",
"..kkkkk...",
]
def food_sprite(kind='full'):
    pal = {'k': hx('#14060c'), 'S': hx('#d88a4a'), 'w': hx('#f0e8dc')}
    if kind == 'container':
        pal = {'k': hx('#14060c'), 'S': hx('#33241e'), 'w': hx('#5c5348')}
    img = pxmap(FOOD_MAP, pal).resize((18,16), Image.NEAREST)
    if kind == 'half':
        a = arr_of(img); ea = arr_of(food_sprite('container'))
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    return img

ARMOR_MAP = [
".kk....kk.",
"kSSkkkkSSk".replace(' ', '.'),
"kSSSSSSSSk",
"kSkSSSSkSk",
".kSSSSSSk.",
"..kSSSSk..",
"...kSSk...",
"...kkkk...",
]
def armor_sprite(kind='full'):
    pal = {'k': hx('#0c0a14'), 'S': hx('#b8c0e0')}
    if kind == 'container':
        pal = {'k': hx('#0c0a14'), 'S': hx('#2e2c44')}
    img = pxmap(ARMOR_MAP, pal).resize((18,16), Image.NEAREST)
    if kind == 'half':
        a = arr_of(img); ea = arr_of(armor_sprite('container'))
        a[:, 9:, :] = ea[:, 9:, :]
        return to_img(a)
    return img

def air_sprite(kind='full'):
    img = Image.new('RGBA', (18, 18), (0,0,0,0))
    d = ImageDraw.Draw(img)
    if kind == 'container':
        d.ellipse([3,3,15,15], outline=(90,80,120,255), width=2)
    else:
        d.ellipse([3,3,15,15], fill=(168,216,248,255), outline=(40,36,60,255), width=2)
        d.ellipse([6,5,9,8], fill=(255,255,255,255))
        if kind == 'half':
            a = arr_of(img); a[:, 9:, 3] = 0
            return to_img(a)
    return img

def crosshair_sprite():
    img = Image.new('RGBA', (16,16), (0,0,0,0))
    d = ImageDraw.Draw(img)
    c = (255,255,255,255); o = (20,16,36,255)
    for (x0,y0,x1,y1) in [(0,7,5,8),(10,7,15,8),(7,0,8,5),(7,10,8,15)]:
        d.rectangle([x0-1,y0-1,x1+1,y1+1], fill=o)
        d.rectangle([x0,y0,x1,y1], fill=c)
    d.rectangle([7,7,8,8], fill=(56,225,255,255))
    return img

def hotbar_sprite():
    w, h = 182, 22
    a = np.zeros((h, w, 4), np.float32)
    frame = hx('#1c1830'); inner = hx('#0e0c1c'); trim = hx('#7b3fd4'); slot_edge = hx('#55497a'); slot_in = hx('#161226')
    a[..., :3] = frame; a[..., 3] = 255
    a[1:-1, 1:-1, :3] = inner
    for i in range(9):
        x0 = 1 + i*20 + (1 if i else 0)
        # slots: each 20 wide starting at 1,3,23,... approximate vanilla 20px pitch with 2px gaps from edges
        x0 = 2 + i*19
        a[3:19, x0:x0+16, :3] = slot_in
        a[3, x0:x0+16, :3] = slot_edge; a[18, x0:x0+16, :3] = slot_edge
        a[3:19, x0, :3] = slot_edge; a[3:19, x0+15, :3] = slot_edge
        a[4, x0+1:x0+15, :3] = trim if i == 0 else slot_edge
    a[0, :, :3] = trim; a[-1, :, :3] = shade(trim, 0.6)
    a[:, 0, :3] = trim; a[:, -1, :3] = trim
    return to_img(a)

def hotbar_selection_sprite():
    s = 24
    a = np.zeros((s, s, 4), np.float32)
    a[..., 3] = 0
    c = hx('#ffffff'); glow = hx('#38e1ff')
    a[0:2, :, :3] = glow; a[0:2, :, 3] = 255
    a[-2:, :, :3] = glow; a[-2:, :, 3] = 255
    a[:, 0:2, :3] = glow; a[:, 0:2, 3] = 255
    a[:, -2:, :3] = glow; a[:, -2:, 3] = 255
    a[2:4, 2:-2, :3] = c; a[2:4, 2:-2, 3] = 255
    return to_img(a)

def bar_sprite(kind='experience', front=False):
    w, h = 182, 5
    a = np.zeros((h, w, 4), np.float32)
    if front:
        if kind == 'experience':
            for x in range(w): a[:, x, :3] = mix(hx('#38e1ff'), hx('#7bffce'), x/w)
        elif kind == 'jump':
            for x in range(w): a[:, x, :3] = mix(hx('#ffe89a'), hx('#ffb84f'), x/w)
        else:
            for x in range(w): a[:, x, :3] = mix(hx('#ff4fd8'), hx('#9a6aff'), x/w)
    else:
        a[..., :3] = hx('#1c1830')
        a[0, :, :3] = hx('#55497a'); a[-1, :, :3] = hx('#0e0c1c')
    a[..., 3] = 255
    return to_img(a)

def button_sprite(state='normal'):
    w, h = 200, 20
    a = np.zeros((h, w, 4), np.float32)
    if state == 'disabled':
        top, mid, bot, edge = hx('#2c2838'), hx('#3a3650'), hx('#241f30'), hx('#55497a')
    elif state == 'highlighted':
        top, mid, bot, edge = hx('#6e4fd0'), hx('#4a3496'), hx('#2c1e5e'), hx('#38e1ff')
    else:
        top, mid, bot, edge = hx('#4a3f6e'), hx('#38305a'), hx('#241d42'), hx('#8d7fb8')
    a[..., 3] = 255
    a[:, :, :3] = mid
    a[0:2, :, :3] = top; a[-2:, :, :3] = bot
    a[:, 0:2, :3] = edge; a[:, -2:, :3] = edge
    a[1, 2:-2, :3] = shade(top, 1.25)
    r = rng('button'+state)
    for _ in range(14):
        x, y = r.randrange(2, w-2), r.randrange(2, h-2)
        a[y, x, :3] = hx('#9a6aff') if state == 'highlighted' else shade(mid, 1.2)
    return to_img(a)

def slider_sprite(highlighted=False):
    img = button_sprite('highlighted' if highlighted else 'normal')
    a = arr_of(img)
    # darker centre track
    a[9:11, 4:-4, :3] = hx('#14101f')
    return to_img(a)

# ---------- skies ----------
def nebula_overlay(w, h, seed, strength=1.0):
    r = rng(seed)
    small = Image.new('RGB', (48, 27), (0,0,0))
    px = small.load()
    cols = [hx('#3b0f63'), hx('#5a1a8a'), hx('#7a2f9e'), hx('#1a3a8a'), hx('#8a2f6e'), hx('#123a6e')]
    for _ in range(60):
        cx, cy = r.randrange(48), r.randrange(27); rad = r.choice([2,3,4,5])
        c = r.choice(cols)
        for y in range(max(0,cy-rad), min(27,cy+rad+1)):
            for x in range(max(0,cx-rad), min(48,cx+rad+1)):
                if (x-cx)**2 + (y-cy)**2 <= rad*rad:
                    px[x, y] = mix(px[x, y], c, r.uniform(0.25, 0.8))
    big = small.resize((w, h), Image.BILINEAR).filter(ImageFilter.GaussianBlur(8))
    return big

def cosmic_sky_transform(img, mode='skybox', seed='sky'):
    rgba = img.convert('RGBA')
    w, h = rgba.size
    rgb = rgba.convert('RGB')
    # hue-grade via HSV: rotate blues toward violet, boost saturation
    hsv = rgb.convert('HSV')
    hh, ss, vv = [np.asarray(c).astype(np.float32) for c in hsv.split()]
    hh = (hh + 28) % 256
    ss = np.clip(ss * (1.12 if mode in ('skybox','starfield','starfield01','starfield03') else 1.3), 0, 255)
    if mode == 'night': vv = vv * 0.55
    elif mode == 'noon': vv = np.clip(vv * 1.12, 0, 255)
    elif mode in ('sunrise', 'sunset'): vv = np.clip(vv * 0.95, 0, 255); ss = np.clip(ss*1.2, 0, 255)
    elif mode == 'storm': vv = vv * 0.6
    elif mode in ('cloud1', 'cloud2'): vv = np.clip(vv * 0.9, 0, 255)
    rgb2 = Image.merge('HSV', [Image.fromarray(hh.astype(np.uint8)), Image.fromarray(ss.astype(np.uint8)), Image.fromarray(vv.astype(np.uint8))]).convert('RGB')
    # screen-blend nebula
    neb = nebula_overlay(w, h, seed+'neb', 1.0)
    arr = np.asarray(rgb2).astype(np.float32); narr = np.asarray(neb).astype(np.float32)
    strength = 0.3 if mode in ('skybox','starfield','starfield01','starfield03') else (0.42 if mode not in ('cloud1','cloud2') else 0.3)
    if mode == 'night': strength = 0.3
    arr = arr + narr * strength * (1 - arr/255.0) * 0.9
    out = Image.fromarray(np.clip(arr,0,255).astype(np.uint8), 'RGB').convert('RGBA')
    if rgba.mode == 'RGBA':
        out.putalpha(rgba.split()[3])
    # stars
    r = rng(seed+'stars')
    d = ImageDraw.Draw(out)
    nstars = int(w*h/9000) if mode != 'cloud1' and mode != 'cloud2' else int(w*h/30000)
    if mode == 'night': nstars *= 2
    for _ in range(max(30, nstars)):
        x, y = r.randrange(w), r.randrange(h)
        c = r.choice([(255,255,255,255),(170,240,255,255),(255,180,240,255),(200,180,255,255)])
        s = r.choice([1,1,1,2])
        d.rectangle([x,y,x+s-1,y+s-1], fill=c)
        if s == 2 and r.random() < 0.3:
            d.line([x-2,y,x+3,y], fill=c); d.line([x,y-2,x,y+3], fill=c)
    # planets for skybox-like modes
    if mode in ('skybox', 'starfield', 'starfield01', 'starfield03'):
        for i in range(3):
            cx, cy = r.randrange(w//6, w-w//6), r.randrange(h//5, 4*h//5)
            rad = r.choice([18, 26, 36])
            base = r.choice([hx('#7a4fd8'), hx('#2a8ab8'), hx('#c84f8a')])
            for yy in range(cy-rad, cy+rad):
                for xx in range(cx-rad, cx+rad):
                    if 0 <= xx < w and 0 <= yy < h and (xx-cx)**2+(yy-cy)**2 <= rad*rad:
                        t = ((xx-cx)/rad*0.5+0.5)
                        out.putpixel((xx,yy), (*mix(shade(base,0.55), shade(base,1.35), t), 255))
            d = ImageDraw.Draw(out)
            d.ellipse([cx-rad*2, cy-rad//2, cx+rad*2, cy+rad//2], outline=(200,180,255,180), width=3)
    return out

def nebula_sky(w, h, seed='endsky', planets=True):
    base = Image.new('RGB', (w, h))
    top, bot = hx('#0a0620'), hx('#1e0f42')
    a = np.asarray(base).astype(np.float32)
    for y in range(h):
        a[y, :, :] = mix(top, bot, y/max(h-1,1))
    img = Image.fromarray(a.astype(np.uint8), 'RGB')
    neb = nebula_overlay(w, h, seed)
    arr = np.asarray(img).astype(np.float32) + np.asarray(neb).astype(np.float32)*0.85*(1-np.asarray(img).astype(np.float32)/255.0)
    out = Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).convert('RGBA')
    r = rng(seed+'s'); d = ImageDraw.Draw(out)
    for _ in range(int(w*h/1200)):
        x, y = r.randrange(w), r.randrange(h)
        c = r.choice([(255,255,255,255),(170,240,255,255),(255,180,240,255)])
        d.rectangle([x,y,x,y], fill=c)
        if r.random() < 0.02: d.line([x-3,y,x+3,y], fill=c)
    if planets:
        cx, cy, rad = w*3//4, h//3, max(8, w//28)
        for yy in range(cy-rad, cy+rad):
            for xx in range(cx-rad, cx+rad):
                if 0 <= xx < w and 0 <= yy < h and (xx-cx)**2+(yy-cy)**2 <= rad*rad:
                    t = (xx-cx)/rad*0.5+0.5
                    out.putpixel((xx,yy), (*mix(hx('#4a2fa0'), hx('#b89aff'), t), 255))
    return out

def sun_cosmic(size=128):
    img = Image.new('RGBA', (size, size), (0,0,0,0))
    r = rng('sun'); cx = cy = size/2
    for y in range(size):
        for x in range(size):
            d = math.hypot(x-cx, y-cy) / (size/2)
            if d < 0.42:
                c = mix(hx('#fff3c0'), hx('#ffb84f'), d/0.42)
                img.putpixel((x,y), (*c, 255))
            elif d < 0.62:
                c = mix(hx('#ffb84f'), hx('#ff4fd8'), (d-0.42)/0.2)
                alpha = int(200*(1-(d-0.42)/0.2)+40)
                img.putpixel((x,y), (*c, alpha))
            elif d < 0.85:
                a2 = int(90*(1-(d-0.62)/0.23))
                if a2 > 0: img.putpixel((x,y), (200,120,255,a2))
    # corona spikes
    d2 = ImageDraw.Draw(img)
    for i in range(8):
        ang = i*math.pi/4 + 0.3
        x1, y1 = cx+size*0.40*math.cos(ang), cy+size*0.40*math.sin(ang)
        x2, y2 = cx+size*0.50*math.cos(ang), cy+size*0.50*math.sin(ang)
        d2.line([x1,y1,x2,y2], fill=(255,180,240,200), width=max(1,size//64))
    return img

def moon_phases_cosmic(w=1024, h=512):
    img = Image.new('RGBA', (w, h), (0,0,0,0))
    cw, ch = w//8, h
    # vanilla strip is 8 phases in a row; original pack dims 1024x512 -> cells 128x512 tall? use disc centred
    for i in range(8):
        cell = Image.new('RGBA', (cw, ch), (0,0,0,0))
        d = ImageDraw.Draw(cell)
        rad = min(cw, ch)//2 - 4
        cx, cy = cw//2, ch//2
        # phase: fraction lit cycles
        lit = i/7.0
        d.ellipse([cx-rad, cy-rad, cx+rad, cy+rad], fill=(216,208,240,255))
        # crater specks
        r = rng(f'moon{i}')
        for _ in range(26):
            ang, rr = r.uniform(0,6.28), r.uniform(0, rad*0.8)
            x, y = int(cx+rr*math.cos(ang)), int(cy+rr*math.sin(ang))
            d.ellipse([x-2,y-2,x+2,y+2], fill=(176,168,214,255))
        # shadow overlay: offset dark circle covering unlit part
        off = (1-lit*2) * rad  # +rad = new moon (fully shadowed), -rad = full
        if i > 0:
            sh = Image.new('RGBA', (cw, ch), (0,0,0,0))
            sd = ImageDraw.Draw(sh)
            sd.ellipse([cx-rad+off, cy-rad, cx+rad+off, cy+rad], fill=(10,8,24,255))
            # keep only inside moon disc
            mask = Image.new('L', (cw, ch), 0)
            ImageDraw.Draw(mask).ellipse([cx-rad, cy-rad, cx+rad, cy+rad], fill=255)
            sh.putalpha(Image.composite(sh.split()[3], Image.new('L',(cw,ch),0), mask))
            cell = Image.alpha_composite(cell, sh)
        img.paste(cell, (i*cw, 0), cell)
    return img

def clouds_cosmic(size=256):
    r = rng('clouds')
    img = Image.new('RGBA', (size, size), (0,0,0,0))
    d = ImageDraw.Draw(img)
    for _ in range(26):
        cx, cy = r.randrange(size), r.randrange(size)
        for _ in range(7):
            x, y = cx + r.randrange(-40, 41), cy + r.randrange(-10, 11)
            w1, h1 = r.randrange(18, 60), r.randrange(8, 20)
            c = r.choice([(190,170,235,150),(160,150,225,140),(220,200,250,170)])
            d.rectangle([x, y, x+w1, y+h1], fill=c)
            if x+w1 >= size: d.rectangle([x-size, y, x+w1-size, y+h1], fill=c)
    return img

def weather_cosmic(kind='rain', w=64, h=256):
    r = rng('weather'+kind)
    img = Image.new('RGBA', (w, h), (0,0,0,0))
    d = ImageDraw.Draw(img)
    if kind == 'rain':
        for _ in range(90):
            x, y = r.randrange(w), r.randrange(h)
            c = r.choice([(140,200,255,170),(180,160,255,150),(255,170,240,120)])
            d.line([x, y, x-3, y+9], fill=c, width=1)
    else:
        for _ in range(160):
            x, y = r.randrange(w), r.randrange(h)
            c = r.choice([(255,255,255,220),(220,230,255,200),(255,210,245,180)])
            s = r.choice([1,2])
            d.rectangle([x,y,x+s-1,y+s-1], fill=c)
    return img

def end_flash_cosmic(size=256):
    img = Image.new('RGBA', (size, size), (0,0,0,0))
    cx = cy = size//2
    for y in range(size):
        for x in range(size):
            dist = math.hypot(x-cx, y-cy)/(size/2)
            if dist < 1:
                a = int(255*(1-dist)**1.5)
                c = mix(hx('#ffffff'), hx('#b89aff'), dist)
                img.putpixel((x,y), (*c, a))
    return img

def panorama_faces(supplied_path, face_size=256):
    """Build 6 panorama faces from the supplied MMG logo image (content unchanged,
    only scaled to the pack's original 256x256 face size). Opposite faces are
    pre-flipped horizontally so the logo reads correctly from inside the cube.
    Top/bottom faces get the logo too (dark background blends seamlessly)."""
    src = Image.open(supplied_path).convert('RGBA')
    faces = []
    for i in range(6):
        f = src.resize((face_size, face_size), Image.LANCZOS)
        if i in (1, 3):
            f = f.transpose(Image.FLIP_LEFT_RIGHT)
        faces.append(f)
    return faces
