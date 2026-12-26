"""MMG Cosmic Legendary builder - core IO + block families (1.21.10/1.11)."""
import json, math, os, shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

import blockgen as B
import drawgen as D
from mmglib import *

ROOT = Path(__file__).resolve().parents[2]
ORIG = ROOT / 'mmg_original' / 'assets' / 'minecraft'
OUT = ROOT / 'MMG_Cosmic_Legendary'
TEX = OUT / 'assets' / 'minecraft' / 'textures'
SUPPLIED = ROOT / 'work_supplied_pack.png'

STATS = {'rebuilt': 0, 'recolored': 0, 'new': 0, 'kept': 0, 'obsolete': 0}
DIM_MISMATCH = []

def orig_path(rel):
    return ORIG / rel

def orig_resolve(rel):
    p = orig_path(rel)
    if p.exists(): return p
    p2 = ORIG / 'textures' / rel
    return p2 if p2.exists() else p

def load_orig(rel):
    p = orig_resolve(rel)
    return Image.open(p).convert('RGBA') if p.exists() else None

def save_tex(img, rel, kind='rebuilt'):
    """rel like 'block/stone.png'"""
    path = TEX / rel
    save(img, path)
    STATS[kind] = STATS.get(kind, 0) + 1
    return path

def save_at(img, path, kind='rebuilt'):
    save(img, path)
    STATS[kind] = STATS.get(kind, 0) + 1
    return path

def check_dims(img, orig_rel, modern_rel):
    o = load_orig(orig_rel)
    if o is not None and o.size != img.size:
        DIM_MISMATCH.append((orig_rel, o.size, modern_rel, img.size))

def gen_scaled(gen_img, orig_rel):
    """Scale a 16x16 generated texture to the original file's size if original exists."""
    o = load_orig(orig_rel)
    if o is not None and o.size != gen_img.size and o.size[0] in (16, 32, 64) and o.size[0] == o.size[1]:
        return gen_img.resize(o.size, Image.NEAREST), o.size
    return gen_img, (o.size if o else gen_img.size)

def plant_recolor(orig_rel, seed=None, hue=0.0, sat=1.15):
    img = load_orig(orig_rel)
    if img is None: return None
    return recolor_cosmic(img, seed or orig_rel, hue_deg=hue, sat_mult=sat, shadow_amt=0.25, sparkle=0.004)

def door_gen(wood_key, top=True, iron=False, seed='door'):
    c1, c2, ring, leaf, leafd = WOODS.get(wood_key, WOODS['oak'])
    if iron:
        c1, c2 = hx('#8d94c0'), hx('#5a6080')
    a = arr_of(B.planks(seed+wood_key+str(top), c1, c2))
    # vertical stiles + inset panels
    a[:, 1, :3] = shade(c2, 0.7); a[:, 14, :3] = shade(c2, 0.7)
    a[:, 7, :3] = shade(c2, 0.85)
    if top:
        a[2:8, 3:13, :3] = hx('#14101f')  # window
        a[3:7, 4:12, :3] = hx('#2a3a6e') if not iron else hx('#1c1e26')
        a[4, 5:11, :3] = VEIN_C
    else:
        a[9:14, 3:13, :3] = shade(c1, 0.78)
        a[10:13, 4:12, :3] = shade(c1, 0.9)
        a[7, 12, :3] = hx('#2c2438')  # handle
    return to_img(a)

def trapdoor_gen(wood_key, seed='trap', iron=False):
    c1 = hx('#8d94c0') if iron else WOODS[wood_key][0]
    a = arr_of(B.planks(seed+wood_key, c1))
    border(a, shade(c1, 0.6))
    a[3:5, 3:13, :3] = shade(c1, 0.8); a[11:13, 3:13, :3] = shade(c1, 0.8)
    a[7, 13, :3] = hx('#14101f')
    return to_img(a)

def sign_recolor(img, wood_key):
    # tint sign by wood plank luminance ratio (approx)
    lum_ratio = {'oak':1.0,'spruce':0.62,'birch':1.35,'jungle':0.9,'acacia':0.95,'dark_oak':0.7,
                 'mangrove':0.8,'cherry':1.15,'pale_oak':1.25,'crimson':0.75,'warped':0.7,'bamboo':1.2}
    hue = {'crimson':-18,'warped':38,'cherry':-8,'mangrove':12,'pale_oak':0}.get(wood_key, 6)
    return recolor_cosmic(img, 'sign_'+wood_key, hue_deg=hue, sat_mult=1.1, val_mult=lum_ratio.get(wood_key,1.0), sparkle=0.002)

def build_blocks():
    T = 'textures'
    def B16(rel_old, modern, img, kind='rebuilt'):
        check_dims(img, rel_old, modern)
        save_tex(img, f'block/{modern}', kind)
        return img

    # --- stone family ---
    B16('blocks/stone.png', 'stone.png', B.stone('stone'))
    B16('blocks/cobblestone.png', 'cobblestone.png', B.cobble('cobble'))
    B16('blocks/cobblestone_mossy.png', 'mossy_cobblestone.png', B.mossy('cobm', lambda s: B.cobble(s)))
    B16('blocks/stonebrick.png', 'stone_bricks.png', B.bricks('sb', hx('#5c5470'), hx('#2c2838'), vein=VEIN_V))
    B16('blocks/stonebrick_cracked.png', 'cracked_stone_bricks.png', B.cracked('sb', lambda s: B.bricks(s, hx('#5c5470'), hx('#2c2838'))))
    B16('blocks/stonebrick_mossy.png', 'mossy_stone_bricks.png', B.mossy('sbm', lambda s: B.bricks(s, hx('#5c5470'), hx('#2c2838'))))
    B16('blocks/stonebrick_carved.png', 'chiseled_stone_bricks.png', B.chiseled('sbc', lambda s: B.bricks(s, hx('#5c5470'), hx('#2c2838')), 'circle'))
    # granite / diorite / andesite (speckled stones)
    def speckled(seed, pals):
        r = rng(seed); a = B.noise(seed, pal=pals, jit=11); B.add_specks(a, r, [hx('#e8e2f4'), hx('#241f33')], 20); return B.F(a)
    B16('blocks/stone_granite.png', 'granite.png', speckled('granite', (hx('#9a7a72'), hx('#7d625c'), hx('#b08a80'))))
    B16('blocks/stone_granite_smooth.png', 'polished_granite.png', B.polished('pgr', hx('#9a7a72')))
    B16('blocks/stone_diorite.png', 'diorite.png', speckled('diorite', (hx('#c9c9c9'), hx('#a8a8b2'), hx('#e2e2e2'))))
    B16('blocks/stone_diorite_smooth.png', 'polished_diorite.png', B.polished('pdi', hx('#b8b8c2')))
    B16('blocks/stone_andesite.png', 'andesite.png', speckled('andesite', (hx('#8a8a94'), hx('#6e6e7a'), hx('#a3a3ad'))))
    B16('blocks/stone_andesite_smooth.png', 'polished_andesite.png', B.polished('pan', hx('#8a8a94')))
    STATS['obsolete'] += 2  # stone_slab_side/top legacy

    # --- ores ---
    gem_map = {
        'coal': [hx('#1c1c22')], 'iron': [hx('#d8a888')], 'gold': [hx('#ffd76a')],
        'redstone': [hx('#ff3c2a')], 'lapis': [hx('#2a4fd8')], 'diamond': [hx('#5fe8ff'), hx('#2aa8e8')],
        'emerald': [hx('#2fe87a')],
    }
    for ore_name, gems in gem_map.items():
        B16(f'blocks/{ore_name}_ore.png', f'{ore_name}_ore.png',
            B.ore(f'{ore_name}_ore', lambda s: B.stone(s), gems))
        save_tex(B.ore(f'd{ore_name}_ore', lambda s: B.deepslate(s), gems), f'block/deepslate_{ore_name}_ore.png', 'new')
    B16('blocks/quartz_ore.png', 'nether_quartz_ore.png',
        B.ore('qore', lambda s: B.F(B.noise(s, pal=(hx('#6e2430'), hx('#8a3040'), hx('#4a1822')), jit=9)), [hx('#f2ece2')]))
    save_tex(B.ore('copper_ore', lambda s: B.stone(s), [hx('#e08a4c'), hx('#7ad8c8')]), 'block/copper_ore.png', 'new')
    save_tex(B.ore('dcopper_ore', lambda s: B.deepslate(s), [hx('#e08a4c'), hx('#7ad8c8')]), 'block/deepslate_copper_ore.png', 'new')
    # ancient debris + gilded blackstone
    debris = B.noise('debris', pal=(hx('#6e3a2c'), hx('#8a4a34'), hx('#4a281e')), jit=8)
    r = rng('debris'); B.add_specks(debris, r, [hx('#2c1c14'), hx('#a86a48')], 18); add_cracks(debris, r, hx('#1c1008'), 3, 10)
    save_tex(B.F(debris), 'block/ancient_debris_side.png', 'new')
    save_tex(B.F(debris), 'block/ancient_debris_top.png', 'new')
    gild = arr_of(B.deepslate('gilded')); r = rng('gilded'); B.add_specks(gild, r, [hx('#ffd76a')], 22)
    save_tex(B.F(gild), 'block/gilded_blackstone.png', 'new')

    # --- wood families (incl. newer woods) ---
    wood_old = {'oak':'oak','spruce':'spruce','birch':'birch','jungle':'jungle','acacia':'acacia','dark_oak':'dark_oak','big_oak':'dark_oak'}
    for old, new in wood_old.items():
        pl, lg, tp, lf, lfd = WOODS[new]
        if old in ('big_oak',) and new == 'dark_oak':
            continue  # duplicate era file; dark_oak handled below once
        B16(f'blocks/planks_{old}.png', f'{new}_planks.png', B.planks(new, pl))
        B16(f'blocks/log_{old}.png', f'{new}_log.png', B.log_side(new+'log', lg))
        B16(f'blocks/log_{old}_top.png', f'{new}_log_top.png', B.log_top(new+'top', tp, lg))
        B16(f'blocks/leaves_{old}.png', f'{new}_leaves.png', B.leaves(new+'leaf', lf, lfd))
        STATS['obsolete'] += 1  # leaves_*_opaque
        sap = plant_recolor(f'blocks/sapling_{old}.png') or plant_recolor('blocks/sapling_oak.png')
        if sap: B16(f'blocks/sapling_{old}.png', f'{new}_sapling.png', sap, 'recolored')
        dn = new
        dtop = load_orig(f'blocks/door_{old}_upper.png'); dbot = load_orig(f'blocks/door_{old}_lower.png')
        if dtop: B16(f'blocks/door_{old}_upper.png', f'{dn}_door_top.png', door_gen(new, True, seed='door'), 'rebuilt')
        if dbot: B16(f'blocks/door_{old}_lower.png', f'{dn}_door_bottom.png', door_gen(new, False, seed='door'), 'rebuilt')
    # roofed oak sapling = dark oak sapling duplicate already covered; oak sapling from sapling_oak file done.
    # newer woods (no originals)
    for new in ('mangrove', 'cherry', 'pale_oak'):
        pl, lg, tp, lf, lfd = WOODS[new]
        save_tex(B.planks(new, pl), f'block/{new}_planks.png', 'new')
        save_tex(B.log_side(new+'log', lg), f'block/{new}_log.png', 'new')
        save_tex(B.log_top(new+'top', tp, lg), f'block/{new}_log_top.png', 'new')
        save_tex(B.leaves(new+'leaf', lf, lfd), f'block/{new}_leaves.png', 'new')
        sap = plant_recolor('blocks/sapling_oak.png', seed=new+'sap', hue=(-14 if new=='cherry' else 18 if new=='mangrove' else -6))
        if sap: save_tex(sap, f'block/{new}_sapling.png', 'new')
        save_tex(door_gen(new, True, seed='door'), f'block/{new}_door_top.png', 'new')
        save_tex(door_gen(new, False, seed='door'), f'block/{new}_door_bottom.png', 'new')
    osap = plant_recolor('blocks/sapling_oak.png')
    if osap: save_tex(osap, 'block/mangrove_propagule.png', 'new')
    # stripped logs/wood + bark-all-sides for every wood
    for new, (pl, lg, tp, lf, lfd) in WOODS.items():
        save_tex(B.log_side(new+'wood', shade(lg, 1.06)), f'block/{new}_wood.png', 'new')
        save_tex(B.log_side(new+'slog', shade(tp, 1.05)), f'block/stripped_{new}_log.png', 'new')
        save_tex(B.log_top(new+'slogtop', shade(tp,1.08), shade(tp,1.05)), f'block/stripped_{new}_log_top.png', 'new')
        save_tex(B.log_side(new+'swood', shade(tp, 1.08)), f'block/stripped_{new}_wood.png', 'new')
        save_tex(trapdoor_gen(new), f'block/{new}_trapdoor.png', 'new')
    # crimson / warped stems + hyphae naming
    for new in ('crimson', 'warped'):
        pl, lg, tp, lf, lfd = WOODS[new]
        save_tex(B.log_side(new+'stem', lg), f'block/{new}_stem.png', 'new')
        save_tex(B.log_top(new+'stemtop', tp, lg), f'block/{new}_stem_top.png', 'new')
        save_tex(B.log_side(new+'hyph', shade(lg,1.06)), f'block/{new}_hyphae.png', 'new')
        save_tex(B.log_side(new+'sstem', shade(tp,1.05)), f'block/stripped_{new}_stem.png', 'new')
        save_tex(B.log_top(new+'sstemtop', shade(tp,1.08), shade(tp,1.05)), f'block/stripped_{new}_stem_top.png', 'new')
        save_tex(B.log_side(new+'shyph', shade(tp,1.08)), f'block/stripped_{new}_hyphae.png', 'new')
        save_tex(door_gen(new, True, seed='door'), f'block/{new}_door_top.png', 'new')
        save_tex(door_gen(new, False, seed='door'), f'block/{new}_door_bottom.png', 'new')
        save_tex(B.planks(new+'pl', pl), f'block/{new}_planks.png', 'new')
        save_tex(trapdoor_gen(new), f'block/{new}_trapdoor.png', 'new')
        save_tex(B.shelf_tex(new+'shelf', pl), f'block/{new}_shelf.png', 'new')
    for new in ('oak','spruce','birch','jungle','acacia','dark_oak','mangrove','cherry','pale_oak'):
        save_tex(B.shelf_tex(new+'shelf', WOODS[new][0]), f'block/{new}_shelf.png', 'new')
    # bamboo family
    bpl, blg, btp, blf, blfd = WOODS['bamboo']
    save_tex(B.planks('bamboo', bpl), 'block/bamboo_planks.png', 'new')
    save_tex(B.shelf_tex('bambooshelf', bpl), 'block/bamboo_shelf.png', 'new')
    # bamboo block: side = vertical poles with node bands; top = ring pattern
    a = B.noise('bambooblock', pal=(bpl, shade(bpl,0.85), shade(bpl,1.1)), jit=6)
    for x in (3, 8, 13): a[:, x, :3] = shade(bpl, 0.55)
    a[7:9, :, :3] = shade(bpl, 0.7)
    save_tex(B.F(a), 'block/bamboo_block.png', 'new')
    top = B.log_top('bambootop', shade(bpl,1.05), shade(bpl,0.7))
    save_tex(top, 'block/bamboo_block_top.png', 'new')
    mos = B.noise('bamboomosaic', pal=(bpl, shade(bpl,0.8), shade(blf,0.9)), jit=7)
    for y in range(0, 16, 4):
        for x in range(0, 16, 4):
            if ((x//4)+(y//4)) % 2: mos[y:y+4, x:x+4, :3] = shade(mos[y:y+4, x:x+4, :3], 0.82)
    save_tex(B.F(mos), 'block/bamboo_mosaic.png', 'new')
    save_tex(door_gen('bamboo', True, seed='door'), 'block/bamboo_door_top.png', 'new')
    save_tex(door_gen('bamboo', False, seed='door'), 'block/bamboo_door_bottom.png', 'new')
    save_tex(trapdoor_gen('bamboo'), 'block/bamboo_trapdoor.png', 'new')
    reeds = plant_recolor('blocks/reeds.png', seed='bamboostalk', hue=18)
    if reeds: save_tex(reeds, 'block/bamboo_stalk.png', 'new')
    # iron door / trapdoor
    B16('blocks/door_iron_upper.png', 'iron_door_top.png', door_gen('oak', True, iron=True, seed='idoor'))
    B16('blocks/door_iron_lower.png', 'iron_door_bottom.png', door_gen('oak', False, iron=True, seed='idoor'))
    itd = plant_recolor('blocks/iron_trapdoor.png', seed='itrap')
    if itd: B16('blocks/iron_trapdoor.png', 'iron_trapdoor.png', itd, 'recolored')
    else: save_tex(trapdoor_gen('oak', iron=True), 'block/iron_trapdoor.png', 'new')
    otrap = load_orig('blocks/trapdoor.png')
    if otrap:
        save_tex(recolor_cosmic(otrap, 'trapdoor', sparkle=0.002), 'block/oak_trapdoor.png', 'recolored')
    # copper doors/trapdoors (1.21.9)
    for stage in ('copper', 'exposed_copper', 'weathered_copper', 'oxidized_copper'):
        save_tex(door_gen('oak', True, seed='cdoor'+stage), f'block/{stage}_door_top.png', 'new')
        save_tex(door_gen('oak', False, seed='cdoor'+stage), f'block/{stage}_door_bottom.png', 'new')
        save_tex(trapdoor_gen('oak', seed='ctrap'+stage), f'block/{stage}_trapdoor.png', 'new')

    # --- wool (BedWars-critical: clear layers, faithful team colours) ---
    color_name_map = {'silver': 'light_gray'}
    for cname, col in WOOL.items():
        old = 'white' if cname == 'white' else cname
        oldfile = f'blocks/wool_colored_{"silver" if cname=="light_gray" else cname}.png' if cname != 'white' else 'blocks/wool_colored_white.png'
        if cname == 'white': oldfile = 'blocks/wool_colored_white.png'
        B16(oldfile, f'{cname}_wool.png', B.wool(cname+'wool', col))

    # --- terracotta + concrete + glazed ---
    B16('blocks/clay.png', 'terracotta.png', B.smooth_tex('terracotta', hx('#9a6a58'), 5))
    for cname, col in TERRA.items():
        oldc = 'silver' if cname == 'light_gray' else cname
        p = f'blocks/hardened_clay_stained_{oldc}.png'
        if not (ORIG / p).exists(): p = f'blocks/clay_stained_{oldc}.png'
        B16(p, f'{cname}_terracotta.png', B.smooth_tex(cname+'terra', col, 5))
        save_tex(B.glazed(cname+'glazed', col), f'block/{cname}_glazed_terracotta.png', 'new')
        save_tex(B.smooth_tex(cname+'conc', shade(col, 1.15), 8), f'block/{cname}_concrete.png', 'new')
        powd = B.noise(cname+'powder', pal=(shade(col,1.12), col, shade(col,0.9)), jit=13)
        save_tex(B.F(powd), f'block/{cname}_concrete_powder.png', 'new')

    # --- glass ---
    B16('blocks/glass.png', 'glass.png', B.glass('glass'))
    for cname, col in WOOL.items():
        oldc = 'silver' if cname == 'light_gray' else cname
        tint = mix(col, hx('#ffffff'), 0.45)
        p = f'blocks/glass_{oldc}.png'
        if (ORIG / p).exists():
            B16(p, f'{cname}_stained_glass.png', B.glass('glass'+cname, tint=tint))
        pp = f'blocks/glass_pane_top_{oldc}.png'
        if (ORIG / pp).exists():
            B16(pp, f'{cname}_stained_glass_pane_top.png', B.glass('pane'+cname, tint=tint, pane=True))
            save_tex(B.glass('pane'+cname, tint=tint, pane=True), f'block/{cname}_stained_glass_pane.png', 'new')
    B16('blocks/glass_pane_top.png', 'glass_pane_top.png', B.glass('pane', pane=True))
    save_tex(B.glass('pane', pane=True), 'block/glass_pane.png', 'new')
    save_tex(B.glass('tinted', tint=hx('#3a2a5e')), 'block/tinted_glass.png', 'new')

    # --- sandstone family ---
    def sandstone(seed, col, carved=False, smooth=False):
        if smooth: return B.polished(seed, col)
        a = B.noise(seed, pal=(col, shade(col,0.88), shade(col,1.08)), jit=6)
        a[1, :, :3] = shade(col, 0.75); a[-2, :, :3] = shade(col, 0.75)
        if carved:
            border(a, shade(col, 0.7))
            for y in range(16):
                for x in range(16):
                    if abs(x-7.5)+abs(y-7.5) < 3: a[y, x, :3] = shade(col, 0.82)
        return B.F(a)
    B16('blocks/sandstone_normal.png', 'sandstone.png', sandstone('sandstone', hx('#d8c9a0')))
    B16('blocks/sandstone_top.png', 'sandstone_top.png', sandstone('sandtop', hx('#dbcdA4'.lower())))
    B16('blocks/sandstone_bottom.png', 'sandstone_bottom.png', sandstone('sandbot', hx('#c4b28a'), smooth=True))
    B16('blocks/sandstone_carved.png', 'chiseled_sandstone.png', sandstone('sandcarv', hx('#d8c9a0'), carved=True))
    B16('blocks/sandstone_smooth.png', 'smooth_sandstone.png', sandstone('sandsm', hx('#d8c9a0'), smooth=True))
    B16('blocks/red_sandstone_normal.png', 'red_sandstone.png', sandstone('rsand', hx('#b06a48')))
    B16('blocks/red_sandstone_top.png', 'red_sandstone_top.png', sandstone('rsandtop', hx('#b06a48')))
    B16('blocks/red_sandstone_bottom.png', 'red_sandstone_bottom.png', sandstone('rsandbot', hx('#9a5a3c'), smooth=True))
    B16('blocks/red_sandstone_carved.png', 'chiseled_red_sandstone.png', sandstone('rsandcarv', hx('#b06a48'), carved=True))
    B16('blocks/red_sandstone_smooth.png', 'smooth_red_sandstone.png', sandstone('rsandsm', hx('#b06a48'), smooth=True))
    B16('blocks/sand.png', 'sand.png', B.sand_tex('sand'))
    B16('blocks/red_sand.png', 'red_sand.png', B.sand_tex('rsand2', hx('#b06a48')))

    # --- dirt / grass / stone misc ---
    B16('blocks/dirt.png', 'dirt.png', B.F(B.dirt_tex('dirt')))
    B16('blocks/coarse_dirt.png', 'coarse_dirt.png', B.F(B.dirt_tex('coarse', hx('#7a5c3e'), hx('#54402c'))))
    add = B.dirt_tex('coarse2'); r = rng('coarse2'); B.add_specks(add, r, [hx('#9a7a58'), hx('#3a2c1e')], 30)
    save_tex(B.F(add), 'block/coarse_dirt.png', 'rebuilt')
    B16('blocks/grass_top.png', 'grass_block.png', B.grass_top('grasstop'))
    B16('blocks/grass_side.png', 'grass_block_side.png', B.grass_side('grassside'))
    B16('blocks/grass_side_snowed.png', 'grass_block_snow.png', B.grass_side('grasssnow', hx('#e8f0f8')))
    ov = plant_recolor('blocks/grass_side_overlay.png', seed='grassov', hue=-24, sat=1.25)
    if ov: B16('blocks/grass_side_overlay.png', 'grass_block_side_overlay.png', ov, 'recolored')
    B16('blocks/dirt_podzol_top.png', 'podzol_top.png', B.F(B.dirt_tex('podzolt', hx('#8a6a4a'), hx('#5c4530'))))
    B16('blocks/dirt_podzol_side.png', 'podzol_side.png', B.grass_side('podzols', hx('#6e5638')))
    B16('blocks/mycelium_top.png', 'mycelium_top.png', B.grass_top('mycet', hx('#7a6a9a')))
    B16('blocks/mycelium_side.png', 'mycelium_side.png', B.grass_side('myces', hx('#7a6a9a')))
    B16('blocks/gravel.png', 'gravel.png', B.gravel_tex('gravel'))
    B16('blocks/bedrock.png', 'bedrock.png', B.bedrock_tex('bedrock'))
    B16('blocks/obsidian.png', 'obsidian.png', B.obsidian_tex('obsidian'))
    save_tex(B.obsidian_tex('crying', tear=True), 'block/crying_obsidian.png', 'new')
    # farmland
    def farmland(seed, wet=False):
        a = B.dirt_tex(seed+'d', hx('#5c4530') if wet else hx('#6e5138'))
        for y in (3, 7, 11, 15): a[y, :, :3] = shade(hx('#4a3826'), 0.8)
        if wet: a[..., :3] = shade(a[..., :3], 0.8); a[..., :3] += np.array([0, 8, 22], np.float32)
        return B.F(a)
    B16('blocks/farmland_dry.png', 'farmland.png', farmland('farmdry'))
    B16('blocks/farmland_wet.png', 'farmland_moist.png', farmland('farmwet', wet=True))
    def path_tex(seed, top=False):
        if top: return B.sand_tex(seed, hx('#b8a67e'))
        a = arr_of(B.grass_side(seed))
        a[3:, :, :3] = hx('#a8946e'); a[3:, :, :3] = shade(a[3:, :, :3], 0.95)
        return B.F(a)
    B16('blocks/grass_path_top.png', 'dirt_path.png', path_tex('patht', True))
    B16('blocks/grass_path_side.png', 'dirt_path_side.png', path_tex('paths'))
    save_tex(path_tex('patht2', True), 'block/dirt_path_top.png', 'new')
    # rooted dirt / mud family / moss (new)
    rd = B.dirt_tex('rooted'); r = rng('rooted'); B.add_specks(rd, r, [hx('#8a6a45'), hx('#5c4630')], 26)
    save_tex(B.F(rd), 'block/rooted_dirt.png', 'new')
    save_tex(B.F(B.dirt_tex('mud', hx('#6a5a72'), hx('#4c4058'))), 'block/mud.png', 'new')
    save_tex(B.polished('packedmud', hx('#6a5a72')), 'block/packed_mud.png', 'new')
    save_tex(B.bricks('mudbricks', hx('#5a4e66'), hx('#332a42')), 'block/mud_bricks.png', 'new')
    mr = arr_of(B.grass_side('mudroots', hx('#4e6e5a')))
    save_tex(B.F(mr), 'block/muddy_mangrove_roots_side.png', 'new')
    save_tex(B.grass_top('mudrootstop', hx('#5c7a64')), 'block/muddy_mangrove_roots_top.png', 'new')
    save_tex(B.grass_top('mossblock', hx('#5a8a4a')), 'block/moss_block.png', 'new')
    save_tex(B.grass_top('mosscarpet', hx('#639a52')), 'block/moss_carpet.png', 'new')

    build_blocks_part2(B16)
    build_blocks_part3(B16)

def build_blocks_part2(B16):
    # deepslate / tuff / dripstone / calcite / basalt family (mostly new)
    B16('blocks/stone.png', 'deepslate.png', B.deepslate('deepslate'), 'new')
    save_tex(B.cobble('cdeepslate'), 'block/cobbled_deepslate.png', 'new')
    # cobble() uses slate palette - darken it
    a = arr_of(B.cobble('cdeepslate')); a[..., :3] = shade(a[..., :3], 0.62)
    save_tex(to_img(a), 'block/cobbled_deepslate.png', 'new')
    save_tex(B.deepslate('pdeepslate'), 'block/polished_deepslate.png', 'new')
    save_tex(B.bricks('deepslb', hx('#3d3750'), hx('#1c1828')), 'block/deepslate_bricks.png', 'new')
    save_tex(B.cracked('cdeepslb', lambda s: B.bricks(s, hx('#3d3750'), hx('#1c1828'))), 'block/cracked_deepslate_bricks.png', 'new')
    save_tex(B.bricks('deepslt', hx('#463f5e'), hx('#241f33')), 'block/deepslate_tiles.png', 'new')
    save_tex(B.cracked('cdeepslt', lambda s: B.bricks(s, hx('#463f5e'), hx('#241f33'))), 'block/cracked_deepslate_tiles.png', 'new')
    save_tex(B.chiseled('chdeepsl', lambda s: B.deepslate(s), 'rune'), 'block/chiseled_deepslate.png', 'new')
    save_tex(B.chiseled('chdeepsl2', lambda s: B.deepslate(s, bricks=True), 'circle'), 'block/chiseled_deepslate.png', 'new')
    # reinforced deepslate: plates + bolts
    a = arr_of(B.deepslate('reinf')); border(a, hx('#171426'))
    for (x,y) in [(3,3),(12,3),(3,12),(12,12)]: a[y,x,:3] = hx('#8d94c0')
    save_tex(to_img(a), 'block/reinforced_deepslate_side.png', 'new')
    save_tex(to_img(a), 'block/reinforced_deepslate_top.png', 'new')
    save_tex(to_img(a), 'block/reinforced_deepslate_bottom.png', 'new')
    # tuff family
    save_tex(B.F(B.noise('tuff', pal=(hx('#8a8474'), hx('#6e685c'), hx('#a39a88')), jit=9)), 'block/tuff.png', 'new')
    save_tex(B.polished('ptuff', hx('#8a8474')), 'block/polished_tuff.png', 'new')
    save_tex(B.bricks('tuffb', hx('#7d7769'), hx('#4c463c')), 'block/tuff_bricks.png', 'new')
    save_tex(B.chiseled('chtuff', lambda s: B.F(B.noise(s, pal=(hx('#8a8474'), hx('#6e685c')), jit=9)), 'rune'), 'block/chiseled_tuff.png', 'new')
    save_tex(B.chiseled('chtuffb', lambda s: B.bricks(s, hx('#7d7769'), hx('#4c463c')), 'circle'), 'block/chiseled_tuff_bricks.png', 'new')
    save_tex(B.polished('calcite', hx('#d8d4cc')), 'block/calcite.png', 'new')
    # basalt
    def basalt(seed, top=False):
        r = rng(seed)
        a = B.noise(seed, pal=(hx('#4a4453'), hx('#5c5468'), hx('#3a3644')), jit=6)
        if top:
            for x in range(16):
                if x % 4 == 0: a[:, x, :3] = hx('#2e2a38')
        else:
            for x in range(16):
                if x % 4 == 0: a[:, x, :3] = hx('#2e2a38')
                if r.random() < 0.3: a[r.randrange(16), x, :3] = hx('#6e6480')
        return B.F(a)
    save_tex(basalt('basalt'), 'block/basalt_side.png', 'new')
    save_tex(basalt('basaltt', True), 'block/basalt_top.png', 'new')
    save_tex(basalt('basaltb', True), 'block/basalt_bottom.png', 'new')
    save_tex(B.polished('smoothbasalt', hx('#4a4453')), 'block/smooth_basalt.png', 'new')
    # dripstone
    def drip(seed):
        r = rng(seed); a = B.noise(seed, pal=(hx('#8a7a66'), hx('#6e604e'), hx('#a39078')), jit=7)
        for x in (3, 8, 12): a[:, x, :3] = shade(hx('#6e604e'), 0.8)
        return B.F(a)
    save_tex(drip('dripstone'), 'block/dripstone_block.png', 'new')
    # pointed dripstone: cone on transparent
    a = np.zeros((16,16,4), np.float32)
    for y in range(16):
        wdt = max(0, 3 - y//5)
        for x in range(8-wdt, 8+wdt):
            if 0 <= x < 16: a[y, x, :3] = hx('#9a8870') if x != 8 else hx('#7a6a55'); a[y, x, 3] = 255
    save_tex(to_img(a), 'block/pointed_dripstone_up_base.png', 'new')
    save_tex(to_img(a), 'block/pointed_dripstone_side.png', 'new')
    save_tex(to_img(np.flip(a, axis=0).copy()), 'block/pointed_dripstone_down_base.png', 'new')
    save_tex(to_img(np.flip(a, axis=0).copy()), 'block/pointed_dripstone_tip.png', 'new')
    # sculk family
    save_tex(B.sculk_tex('sculk'), 'block/sculk.png', 'new')
    def sculk_sensor(seed, top=False):
        a = arr_of(B.sculk_tex(seed))
        if top:
            for y in range(16):
                for x in range(16):
                    if (x-8)**2+(y-8)**2 < 9: a[y, x, :3] = hx('#3fe0d0')
        else:
            border(a, hx('#0c1018')); a[7:9, :, :3] = hx('#3fe0d0')
        return to_img(a)
    save_tex(sculk_sensor('ssens'), 'block/sculk_sensor_side.png', 'new')
    save_tex(sculk_sensor('ssenst', True), 'block/sculk_sensor_top.png', 'new')
    def sculk_cat(seed, part):
        a = arr_of(B.sculk_tex(seed))
        if part == 'side': a[7:9, 6:10, :3] = hx('#3fe0d0')
        return to_img(a)
    for part in ('side','top','bottom'):
        save_tex(sculk_cat('scat', part), f'block/sculk_catalyst_{part}.png', 'new')
        save_tex(sculk_cat('sshriek', part), f'block/sculk_shrieker_{part}.png', 'new')
    # sculk vein tendrils (transparent)
    a = np.zeros((16,16,4), np.float32); r = rng('vein')
    for _ in range(7):
        x, y = r.randrange(16), r.randrange(16)
        for _ in range(9):
            a[y % 16, x % 16, :3] = hx('#3fe0d0'); a[y % 16, x % 16, 3] = 255
            x += r.choice([-1,0,1]); y += r.choice([-1,0,1])
    save_tex(to_img(a), 'block/sculk_vein.png', 'new')
    # amethyst family
    B16('blocks/stone.png', 'amethyst_block.png', B.amethyst_tex('amethyst'), 'new')
    save_tex(B.amethyst_tex('budding', budding=True), 'block/budding_amethyst.png', 'new')
    for sz, sc in (('large','L'), ('medium','M'), ('small','S')):
        a = np.zeros((16,16,4), np.float32); r = rng('bud'+sz)
        for (bx, by) in [(5,9),(10,7)]:
            hh = {'L':8,'M':5,'S':3}[sc]
            for yy in range(hh):
                ww = 2 if yy > hh//2 else 1
                for xx in range(-ww, ww+1):
                    if 0 <= bx+xx < 16 and 0 <= by-yy < 16:
                        a[by-yy, bx+xx, :3] = hx('#b89aff') if xx == 0 else hx('#8a6ad8'); a[by-yy, bx+xx, 3] = 255
            a[max(0,by-hh), bx, :3] = hx('#e8dcff')
        save_tex(to_img(a), f'block/{sz}_amethyst_bud.png', 'new')
    # copper family
    stages = [('copper', 0.0), ('exposed_copper', 0.3), ('weathered_copper', 0.6), ('oxidized_copper', 1.0)]
    def copper_tex(seed, ox=0.0, cut=False):
        r = rng(seed)
        a = B.noise(seed, pal=(hx('#cf7a44'), hx('#b85f2e'), hx('#e08a4c')), jit=6)
        if cut:
            a[7:9, :, :3] = shade(hx('#b85f2e'), 0.7); a[:, 7:9, :3] = shade(hx('#b85f2e'), 0.7)
            border(a, shade(hx('#b85f2e'), 0.8))
        n = int(90*ox)
        for _ in range(n):
            x, y = r.randrange(16), r.randrange(16)
            a[y, x, :3] = r.choice([hx('#3fae9c'), hx('#2e8a7a'), hx('#5cc4ae')])
        if ox > 0.5: add_stars(a, r, 2)
        return B.F(a)
    for name, ox in stages:
        _cimg = copper_tex(name, ox)
        save_tex(_cimg, f'block/{name}.png', 'new')
        _cwimg = copper_tex(name+'w', ox)
        save_tex(_cwimg, f'block/waxed_{name}.png', 'new')
        if name == 'copper':
            save_tex(_cimg, 'block/copper_block.png', 'new')
            save_tex(_cwimg, 'block/waxed_copper_block.png', 'new')
        save_tex(copper_tex(name+'cut', ox, cut=True), f'block/cut_{name}.png', 'new')
        save_tex(copper_tex(name+'wcut', ox, cut=True), f'block/waxed_cut_{name}.png', 'new')
        # grate: cut + holes
        g = arr_of(copper_tex(name+'grate', ox, cut=True))
        for y in (3, 11):
            for x in (3, 11): g[y:y+3, x:x+3, 3] = 0
        save_tex(to_img(g), f'block/copper_grate.png' if name == 'copper' else f'block/{name}_grate.png', 'new')
        if name != 'copper':
            save_tex(to_img(g), f'block/waxed_{name}_grate.png', 'new')
        # bulb
        bulb = arr_of(copper_tex(name+'bulb', ox, cut=True))
        bulb[4:12, 4:12, :3] = hx('#ffb84f'); bulb[6:10, 6:10, :3] = hx('#ffe89a')
        save_tex(to_img(bulb), f'block/copper_bulb.png' if name == 'copper' else f'block/{name}_bulb.png', 'new')
        lit = arr_of(copper_tex(name+'bulblit', ox, cut=True))
        lit[3:13, 3:13, :3] = hx('#ffd76a'); lit[5:11, 5:11, :3] = hx('#fff3c0')
        save_tex(to_img(lit), f'block/copper_bulb_lit.png' if name == 'copper' else f'block/{name}_bulb_lit.png', 'new')
        # lightning rod stages
        rod = np.zeros((16,16,4), np.float32)
        for y in range(2, 15): rod[y, 7:9, :3] = mix(hx('#d8823c'), hx('#3fae9c'), ox); rod[y, 7:9, 3] = 255
        rod[1, 6:10, :3] = hx('#ffe89a'); rod[1, 6:10, 3] = 255
        save_tex(to_img(rod), f'block/lightning_rod.png' if name == 'copper' else f'block/{name}_lightning_rod.png', 'new')
        # chiseled copper
        ch = arr_of(copper_tex(name+'ch', ox))
        border(ch, shade(hx('#b85f2e'), 0.7))
        for y in range(16):
            for x in range(16):
                if abs(x-7.5)+abs(y-7.5) < 3.4: ch[y, x, :3] = shade(hx('#b85f2e'), 0.75)
        save_tex(to_img(ch), f'block/chiseled_copper.png' if name == 'copper' else f'block/{name}_chiseled_copper.png', 'new')
    # copper chain from iron chain palette
    chimg = load_orig('textures/blocks/iron_chain.png') if False else None
    chain = np.zeros((16,16,4), np.float32)
    for y in range(16):
        x0 = 7 if (y//4) % 2 == 0 else 6
        chain[y, x0:x0+3, :3] = hx('#cf7a44'); chain[y, x0:x0+3, 3] = 255
        chain[y, x0+1, :3] = hx('#e8a468')
    save_tex(to_img(chain), 'block/iron_chain.png', 'new')  # base chain texture name in 1.21.9+

def build_blocks_part3(B16):
    # --- nether / end / misc mapped blocks ---
    B16('blocks/netherrack.png', 'netherrack.png', B.F(B.noise('netherrack', pal=(hx('#6e2430'), hx('#8a3040'), hx('#4a1822')), jit=10)))
    B16('blocks/soul_sand.png', 'soul_sand.png', B.soul_sand_tex('soulsand'))
    save_tex(B.F(B.noise('soulsoil', pal=(hx('#3a2c26'), hx('#4c3a30'), hx('#2c211c')), jit=9)), 'block/soul_soil.png', 'new')
    B16('blocks/glowstone.png', 'glowstone.png', B.glowstone_tex('glowstone'))
    B16('blocks/nether_brick.png', 'nether_bricks.png', B.bricks('netherbricks', hx('#6e3040'), hx('#33141e')))
    save_tex(B.bricks('rednether', hx('#9a3a34'), hx('#4a1814')), 'block/red_nether_bricks.png', 'new')
    save_tex(B.F(B.noise('blackstone', pal=(hx('#3a3340'), hx('#2c2834'), hx('#4c4456')), jit=8)), 'block/blackstone.png', 'new')
    save_tex(B.polished('pblackstone', hx('#3a3340')), 'block/polished_blackstone.png', 'new')
    save_tex(B.bricks('blackbricks', hx('#3f3848'), hx('#1e1a28')), 'block/polished_blackstone_bricks.png', 'new')
    save_tex(B.chiseled('blackchis', lambda s: B.polished(s, hx('#3a3340')), 'rune'), 'block/chiseled_polished_blackstone.png', 'new')
    save_tex(B.cracked('cblackb', lambda s: B.bricks(s, hx('#3f3848'), hx('#1e1a28'))), 'block/cracked_polished_blackstone_bricks.png', 'new')
    # magma block
    mag = B.noise('magma', pal=(hx('#5c2a1a'), hx('#7a3a20'), hx('#3a1c12')), jit=8); r = rng('magma')
    B.add_specks(mag, r, [hx('#ff8a2a'), hx('#ffb84f')], 20)
    save_tex(B.F(mag), 'block/magma_block.png', 'new')
    # quartz family
    B16('blocks/quartz_block_side.png', 'quartz_block_side.png', B.polished('quartzside', hx('#e8e0d0')))
    B16('blocks/quartz_block_top.png', 'quartz_block_top.png', B.polished('quartztop', hx('#ece4d4')))
    B16('blocks/quartz_block_bottom.png', 'quartz_block_bottom.png', B.polished('quartzbot', hx('#d8d0be')))
    B16('blocks/quartz_block_chiseled.png', 'quartz_block_chiseled.png', B.chiseled('quartzchis', lambda s: B.polished(s, hx('#e8e0d0')), 'circle'))
    B16('blocks/quartz_block_chiseled_top.png', 'quartz_block_chiseled_top.png', B.chiseled('quartzchist', lambda s: B.polished(s, hx('#ece4d4')), 'rune'))
    B16('blocks/quartz_block_lines.png', 'quartz_pillar.png', B.polished('quartzpillar', hx('#e8e0d0')))
    pl = arr_of(B.polished('quartzpillar', hx('#e8e0d0')))
    for x in (3, 8, 12): pl[:, x, :3] = shade(hx('#d8d0be'), 0.85)
    save_tex(to_img(pl), 'block/quartz_pillar.png', 'rebuilt')
    B16('blocks/quartz_block_lines_top.png', 'quartz_pillar_top.png', B.polished('quartztopp', hx('#ded6c4')))
    # end stone / bricks / purpur / chorus
    endstone = B.noise('endstone', pal=(hx('#d3d3a8'), hx('#bcbc90'), hx('#e6e6c2')), jit=8); r = rng('endstone')
    B.add_specks(endstone, r, [hx('#9a9a76'), hx('#f0f0d0')], 16)
    B16('blocks/end_stone.png', 'end_stone.png', B.F(endstone))
    save_tex(B.bricks('endbricks', hx('#b8bc98'), hx('#6e7058')), 'block/end_bricks.png', 'new')
    def purpur(seed, part='block'):
        a = B.noise(seed, pal=(hx('#a88ab8'), hx('#8a6ea6'), hx('#c0a4cc')), jit=7)
        rr = rng(seed)
        if part == 'pillar':
            for x in (3, 8, 12): a[:, x, :3] = shade(hx('#8a6ea6'), 0.75)
        B.add_specks(a, rr, [hx('#e0c8f0')], 8)
        return B.F(a)
    save_tex(purpur('purpur'), 'block/purpur_block.png', 'new')
    save_tex(purpur('purpurt', 'top'), 'block/purpur_pillar_top.png', 'new')
    save_tex(purpur('purpurp', 'pillar'), 'block/purpur_pillar.png', 'new')
    def chorus(seed, flower=False):
        a = np.zeros((16,16,4), np.float32); r = rng(seed)
        a[:, 7:9, :3] = hx('#a88a68'); a[:, 7:9, 3] = 255
        a[7:9, :, :3] = hx('#a88a68'); a[7:9, :, 3] = 255
        for (x,y) in [(3,4),(12,11)]:
            a[y, x:x+3, :3] = hx('#a88a68'); a[y:y+3, x+2, :3] = hx('#a88a68')
            a[y:y+3, x:x+3, 3] = 255
        if flower:
            a[0:4, 5:11, :3] = hx('#c8a4d8'); a[1:3, 6:10, :3] = hx('#e8d4f4'); a[0:4, 5:11, 3] = 255
        return to_img(a)
    save_tex(chorus('chorusplant'), 'block/chorus_plant.png', 'new')
    save_tex(chorus('chorusflower', True), 'block/chorus_flower.png', 'new')
    # crimson/warped nether vegetation blocks
    save_tex(B.grass_side('crimnyl', hx('#a83a4a')), 'block/crimson_nylium_side.png', 'new')
    save_tex(B.grass_top('crimnylt', hx('#a83a4a')), 'block/crimson_nylium.png', 'new')
    save_tex(B.grass_side('yarn', hx('#3d9a8a')), 'block/warped_nylium_side.png', 'new')
    save_tex(B.grass_top('warnt', hx('#3d9a8a')), 'block/warped_nylium.png', 'new')
    save_tex(B.F(B.noise('crimwart', pal=(hx('#8a2a3a'), hx('#a83a4a'), hx('#6e1e2e')), jit=10)), 'block/crimson_wart_block.png', 'new')
    save_tex(B.F(B.noise('warpwart', pal=(hx('#2a6e6e'), hx('#3d8a8a'), hx('#1e5454')), jit=10)), 'block/warped_wart_block.png', 'new')
    shroom = B.noise('shroomlight', pal=(hx('#c4762a'), hx('#e08c34'), hx('#9a5c20')), jit=8); r = rng('shroomlight')
    B.add_specks(shroom, r, [hx('#ffe89a'), hx('#c43c8a')], 14)
    save_tex(B.F(shroom), 'block/shroomlight.png', 'new')
    # prismarine
    def prism(seed, dark=False):
        base = hx('#5a7a8a') if not dark else hx('#3a5a72')
        a = B.noise(seed, pal=(base, shade(base,0.82), shade(base,1.18)), jit=7)
        for y in range(16):
            for x in range(16):
                if ((x//4)+(y//4)) % 2 and (x % 4 == 3 or y % 4 == 3): a[y, x, :3] = shade(base, 0.7)
        return B.F(a)
    save_tex(prism('prism'), 'block/prismarine.png', 'new')
    save_tex(prism('prismb'), 'block/prismarine_bricks.png', 'new')
    pb = arr_of(prism('prismb')); border(pb, hx('#2c4454'))
    save_tex(to_img(pb), 'block/prismarine_bricks.png', 'new')
    save_tex(prism('prismd', True), 'block/dark_prismarine.png', 'new')
    # sea lantern handled in animated section of build_rest (preserve mcmeta) - here static fallback replaced there
    # sponge family
    B16('blocks/sponge.png', 'sponge.png', _sponge('sponge', hx('#c9c25a')))
    B16('blocks/sponge_wet.png', 'wet_sponge.png', _sponge('wetsponge', hx('#9a9a48')))
    save_tex(_sponge('honeyblock', hx('#e8a83c'), honey=True), 'block/honey_block.png', 'new')
    save_tex(_honeycomb_block(), 'block/honeycomb_block.png', 'new')
    B16('blocks/slime.png', 'slime_block.png', B.F(_slime_block('slimeblock')))
    # snow / ice
    B16('blocks/snow.png', 'snow.png', B.snow_tex('snow'))
    save_tex(B.snow_tex('snowblock'), 'block/snow_block.png', 'new')
    save_tex(B.snow_tex('powdersnow', hx('#eef2f8')), 'block/powder_snow.png', 'new')
    B16('blocks/ice.png', 'ice.png', B.ice_tex('ice'))
    B16('blocks/ice_packed.png', 'packed_ice.png', B.ice_tex('packedice', packed=True))
    save_tex(B.ice_tex('blueice', blue=True), 'block/blue_ice.png', 'new')
    for i in range(4):
        save_tex(B.ice_tex(f'frost{i}'), f'block/frosted_ice_stage{i}.png', 'new')
    # metal blocks + redstone/coal/lapis blocks
    B16('blocks/diamond_block.png', 'diamond_block.png', B.crystal_block('diamondblock', hx('#2fd8f2'), hx('#c8fbff'), hx('#0b4a8a')))
    B16('blocks/emerald_block.png', 'emerald_block.png', B.crystal_block('emeraldblock', hx('#2fe87a'), hx('#b8ffd8'), hx('#0a6e34')))
    B16('blocks/gold_block.png', 'gold_block.png', B.metal_block('goldblock', hx('#e8a81c'), hx('#ffe89a')))
    B16('blocks/iron_block.png', 'iron_block.png', B.metal_block('ironblock', hx('#c3c9e8'), hx('#8d94c0')))
    B16('blocks/lapis_block.png', 'lapis_block.png', B.crystal_block('lapisblock', hx('#2a4fd8'), hx('#8aa8ff'), hx('#122a7a')))
    B16('blocks/coal_block.png', 'coal_block.png', B.crystal_block('coalblock', hx('#3a3a42'), hx('#7a7a88'), hx('#14141a')))
    save_tex(B.metal_block('netheriteblock', hx('#453659'), hx('#9a6aff')), 'block/netherite_block.png', 'new')
    rb = B.noise('redstoneblock', pal=(hx('#c43c14'), hx('#e85c1c'), hx('#8a2a08')), jit=7); r = rng('redstoneblock')
    B.add_cracks(rb, r, hx('#ff8a3c'), 5, 12)
    B16('blocks/redstone_block.png', 'redstone_block.png', B.F(rb))
    # lamp
    B16('blocks/redstone_lamp_off.png', 'redstone_lamp.png', B.lantern_frame('lampoff', hx('#8a6a44'), pulse=0))
    B16('blocks/redstone_lamp_on.png', 'redstone_lamp_on.png', B.lantern_frame('lampon', hx('#ffb84f'), pulse=2))
    # furniture-ish mapped blocks
    B16('blocks/bookshelf.png', 'bookshelf.png', B.bookshelf_tex('bookshelf'))
    B16('blocks/crafting_table_top.png', 'crafting_table_top.png', B.crafting_top('crafttop'))
    B16('blocks/crafting_table_front.png', 'crafting_table_front.png', B.crafting_front('craftfront'))
    B16('blocks/crafting_table_side.png', 'crafting_table_side.png', B.crafting_front('craftside'))
    B16('blocks/furnace_front_off.png', 'furnace_front.png', B.furnace_front('furnace'))
    B16('blocks/furnace_front_on.png', 'furnace_front_on.png', B.furnace_front('furnaceon', on=True))
    B16('blocks/furnace_side.png', 'furnace_side.png', B.bricks('furnside', hx('#4a4458'), hx('#2c2838')))
    B16('blocks/furnace_top.png', 'furnace_top.png', B.polished('furntop', hx('#4a4458')))
    B16('blocks/enchanting_table_top.png', 'enchanting_table_top.png', B.enchanting_top('enchtop'))
    B16('blocks/enchanting_table_side.png', 'enchanting_table_side.png', B.enchanting_side('enchside'))
    B16('blocks/enchanting_table_bottom.png', 'enchanting_table_bottom.png', B.planks('enchbot', hx('#6e5638')))
    B16('blocks/anvil_base.png', 'anvil.png', B.anvil_tex('anvilbase', 'side'))
    save_tex(B.anvil_tex('anvilbase2', 'side'), 'block/anvil_base.png', 'new')
    B16('blocks/anvil_top_damaged_0.png', 'anvil_top.png', B.anvil_tex('anviltop', 'top', 0))
    B16('blocks/anvil_top_damaged_1.png', 'chipped_anvil_top.png', B.anvil_tex('anviltop1', 'top', 1))
    B16('blocks/anvil_top_damaged_2.png', 'damaged_anvil_top.png', B.anvil_tex('anviltop2', 'top', 2))
    save_tex(B.anvil_tex('anviltop1', 'top', 1), 'block/chipped_anvil.png', 'new')
    save_tex(B.anvil_tex('anviltop2', 'top', 2), 'block/damaged_anvil.png', 'new')
    B16('blocks/cauldron_side.png', 'cauldron_side.png', B.cauldron_tex('cauldside', 'side'))
    B16('blocks/cauldron_top.png', 'cauldron_top.png', B.cauldron_tex('cauldtop', 'top'))
    B16('blocks/cauldron_bottom.png', 'cauldron_bottom.png', B.cauldron_tex('cauldbot', 'inner'))
    B16('blocks/cauldron_inner.png', 'cauldron_inner.png', B.cauldron_tex('cauldin', 'inner'))
    B16('blocks/hopper_top.png', 'hopper_top.png', B.hopper_tex('hoptop', 'top'))
    B16('blocks/hopper_outside.png', 'hopper_outside.png', B.hopper_tex('hopside', 'side'))
    B16('blocks/hopper_inside.png', 'hopper_inside.png', B.hopper_tex('hopin', 'inner'))
    B16('blocks/dispenser_front_horizontal.png', 'dispenser_front.png', B.dispenser_front('dispenser'))
    STATS['obsolete'] += 1
    B16('blocks/dropper_front_horizontal.png', 'dropper_front.png', B.dispenser_front('dropper', dropper=True))
    STATS['obsolete'] += 1
    B16('blocks/jukebox_side.png', 'jukebox_side.png', B.jukebox_tex('juke', 'side'))
    B16('blocks/jukebox_top.png', 'jukebox_top.png', B.jukebox_tex('juket', 'top'))
    nb = arr_of(B.planks('noteblock', hx('#8a6a45'))); nb[6:10, 6:10, :3] = hx('#4a3520'); nb[7:9, 7:9, :3] = hx('#2c1c10')
    B16('blocks/noteblock.png', 'note_block.png', to_img(nb))
    B16('blocks/beacon.png', 'beacon.png', B.beacon_tex('beacon'))
    B16('blocks/mob_spawner.png', 'spawner.png', B.spawner_tex('spawner'))
    B16('blocks/endframe_side.png', 'end_portal_frame_side.png', B.endframe_tex('endfr', 'side'))
    B16('blocks/endframe_top.png', 'end_portal_frame_top.png', B.endframe_tex('endfrt', 'top'))
    B16('blocks/endframe_eye.png', 'end_portal_frame_eye.png', B.endframe_tex('endfre', 'eye'))
    B16('blocks/command_block.png', 'command_block_side.png', B.command_block_tex('cmdside', 'side'))
    save_tex(B.command_block_tex('cmdfront', 'front'), 'block/command_block_front.png', 'new')
    save_tex(B.command_block_tex('cmdback', 'side'), 'block/command_block_back.png', 'new')
    save_tex(B.command_block_tex('cmdtop', 'front'), 'block/command_block_top.png', 'new')
    save_tex(B.command_block_tex('cmdbot', 'side'), 'block/command_block_bottom.png', 'new')
    B16('blocks/daylight_detector_top.png', 'daylight_detector_top.png', B.daylight_top('daytop'))
    B16('blocks/daylight_detector_inverted_top.png', 'daylight_detector_inverted_top.png', B.daylight_top('dayinv', inv=True))
    B16('blocks/daylight_detector_side.png', 'daylight_detector_side.png', B.planks('dayside', hx('#8a7a5a')))
    B16('blocks/dragon_egg.png', 'dragon_egg.png', B.crystal_block('dragonegg', hx('#2c1e44'), hx('#9a6aff'), hx('#0d0819')))
    # piston family
    pm = load_orig('blocks/piston_side.png')
    if pm:
        img = recolor_cosmic(pm, 'piston', hue_deg=8, sat_mult=1.1, sparkle=0.002)
        B16('blocks/piston_side.png', 'piston_side.png', img, 'recolored')
        B16('blocks/piston_bottom.png', 'piston_bottom.png', B.planks('pistbot', hx('#a88454')), 'rebuilt')
        B16('blocks/piston_top_normal.png', 'piston_top.png', B.planks('pisttop', hx('#b08c58')), 'rebuilt')
        B16('blocks/piston_top_sticky.png', 'sticky_piston_top.png', B.planks('stistop', hx('#b08c58')), 'rebuilt')
        B16('blocks/piston_inner.png', 'piston_head.png', B.planks('pisthead', hx('#9a7a4e')), 'rebuilt')
        save_tex(B.planks('movhead', hx('#9a7a4e')), 'block/moving_piston.png', 'new')
    # tnt / cake / pumpkin / melon / cactus / hay
    B16('blocks/tnt_side.png', 'tnt_side.png', B.tnt_side('tntside'))
    B16('blocks/tnt_top.png', 'tnt_top.png', B.F(B.noise('tnttop', pal=(hx('#c43c14'), hx('#a82e0e')), jit=7)))
    tt = arr_of(B.F(B.noise('tnttop2', pal=(hx('#c43c14'), hx('#a82e0e')), jit=7))); tt[7:9,7:9,:3] = hx('#2c1c14')
    save_tex(to_img(tt), 'block/tnt_top.png', 'rebuilt')
    B16('blocks/tnt_bottom.png', 'tnt_bottom.png', B.F(B.noise('tntbot', pal=(hx('#a82e0e'), hx('#8a2410')), jit=7)))
    B16('blocks/cake_side.png', 'cake_side.png', B.cake_tex('side'))
    B16('blocks/cake_top.png', 'cake_top.png', B.cake_tex('top'))
    B16('blocks/cake_bottom.png', 'cake_bottom.png', B.cake_tex('bottom'))
    B16('blocks/cake_inner.png', 'cake_inner.png', B.cake_tex('inner'))
    B16('blocks/pumpkin_side.png', 'pumpkin_side.png', B.pumpkin_tex('pump'))
    B16('blocks/pumpkin_top.png', 'pumpkin_top.png', B.pumpkin_tex('pumpt', 'top'))
    B16('blocks/pumpkin_face_off.png', 'pumpkin_face_off.png', B.pumpkin_tex('pumpf', face='off'))
    save_tex(B.pumpkin_tex('pumpf2', face='off'), 'block/carved_pumpkin.png', 'new')
    B16('blocks/pumpkin_face_on.png', 'pumpkin_face_on.png', B.pumpkin_tex('pumpfo', face='on'))
    save_tex(B.pumpkin_tex('pumpfo2', face='on'), 'block/jack_o_lantern.png', 'new')
    att = plant_recolor('blocks/pumpkin_stem_connected.png', seed='pumpstem')
    if att: B16('blocks/pumpkin_stem_connected.png', 'attached_pumpkin_stem.png', att, 'recolored')
    dis = plant_recolor('blocks/pumpkin_stem_disconnected.png', seed='pumpstem2')
    if dis: B16('blocks/pumpkin_stem_disconnected.png', 'pumpkin_stem.png', dis, 'recolored')
    B16('blocks/melon_side.png', 'melon_side.png', B.melon_tex('melon'))
    B16('blocks/melon_top.png', 'melon_top.png', B.melon_tex('melont', 'top'))
    matt = plant_recolor('blocks/melon_stem_connected.png', seed='melstem')
    if matt: B16('blocks/melon_stem_connected.png', 'attached_melon_stem.png', matt, 'recolored')
    mdis = plant_recolor('blocks/melon_stem_disconnected.png', seed='melstem2')
    if mdis: B16('blocks/melon_stem_disconnected.png', 'melon_stem.png', mdis, 'recolored')
    B16('blocks/cactus_side.png', 'cactus_side.png', B.cactus_tex('cactus'))
    B16('blocks/cactus_top.png', 'cactus_top.png', B.cactus_tex('cactust', 'top'))
    B16('blocks/cactus_bottom.png', 'cactus_bottom.png', B.cactus_tex('cactusbot', 'top'))
    B16('blocks/hay_block_side.png', 'hay_block_side.png', B.hay_tex('hay'))
    B16('blocks/hay_block_top.png', 'hay_block_top.png', B.hay_tex('hayt', 'top'))
    # mushroom stem/blocks
    B16('blocks/mushroom_block_skin_stem.png', 'mushroom_stem.png', B.smooth_tex('mushstem', hx('#d8cdb8'), 4))
    B16('blocks/mushroom_block_inside.png', 'mushroom_block_inside.png', B.smooth_tex('mushin', hx('#cbbfa4'), 4))
    B16('blocks/mushroom_block_skin_brown.png', 'brown_mushroom_block.png', B.smooth_tex('mushbrown', hx('#9a7a58'), 6))
    B16('blocks/mushroom_block_skin_red.png', 'red_mushroom_block.png', B.smooth_tex('mushred', hx('#c43c34'), 6))
    # observer / target / barrel / beehive / resin / shelves already; composter/lectern/loom etc (new)
    save_tex(B.observer_tex('obsfront', 'front'), 'block/observer_front.png', 'new')
    save_tex(B.observer_tex('obsside', 'side'), 'block/observer_side.png', 'new')
    save_tex(B.observer_tex('obsback', 'back'), 'block/observer_back.png', 'new')
    save_tex(B.target_tex('target'), 'block/target.png', 'new')
    save_tex(B.barrel_tex('barrel', 'side'), 'block/barrel_side.png', 'new')
    save_tex(B.barrel_tex('barrelt', 'top'), 'block/barrel_top.png', 'new')
    save_tex(B.barrel_tex('barrelb', 'top'), 'block/barrel_bottom.png', 'new')
    save_tex(B.beehive_front('beehive'), 'block/beehive_front.png', 'new')
    save_tex(B.barrel_tex('beehiveside', 'side'), 'block/beehive_side.png', 'new')
    save_tex(B.barrel_tex('beehivetop', 'top'), 'block/beehive_top.png', 'new')
    save_tex(B.beehive_front('beenest'), 'block/bee_nest_front.png', 'new')
    save_tex(B.F(B.dirt_tex('beenestside', hx('#8a6a45'))), 'block/bee_nest_side.png', 'new')
    save_tex(B.F(B.dirt_tex('beenesttop', hx('#9a7a52'))), 'block/bee_nest_top.png', 'new')
    # composter
    comp = arr_of(B.planks('composter', hx('#8a6a45')))
    comp[4:12, 3:13, :3] = hx('#4a3520')
    save_tex(to_img(comp), 'block/composter_side.png', 'new')
    save_tex(to_img(comp), 'block/composter_bottom.png', 'new')
    ctop = arr_of(B.planks('comptop', hx('#9a7a52'))); ctop[5:11,5:11,:3] = hx('#6e5638')
    save_tex(to_img(ctop), 'block/composter_top.png', 'new')
    cready = ctop.copy(); cready[4:12,4:12,:3] = hx('#8a6a3c')
    save_tex(to_img(cready), 'block/composter_ready.png', 'new')
    # lectern
    save_tex(B.planks('lecttop', hx('#a88454')), 'block/lectern_top.png', 'new')
    lf = arr_of(B.planks('lectfront', hx('#8a6a45'))); lf[4:11,4:12,:3] = hx('#e8e0d0'); lf[6:9,6:10,:3] = hx('#c8b898')
    save_tex(to_img(lf), 'block/lectern_front.png', 'new')
    save_tex(B.planks('lectside', hx('#7a5c3a')), 'block/lectern_side.png', 'new')
    # blast furnace / smoker (furnace layout)
    save_tex(B.furnace_front('blast', blast=True), 'block/blast_furnace_front.png', 'new')
    save_tex(B.furnace_front('blaston', on=True, blast=True), 'block/blast_furnace_front_on.png', 'new')
    save_tex(B.bricks('blastside', hx('#3c3c48'), hx('#1e1e26')), 'block/blast_furnace_side.png', 'new')
    save_tex(B.polished('blasttop', hx('#3c3c48')), 'block/blast_furnace_top.png', 'new')
    save_tex(B.furnace_front('smoker'), 'block/smoker_front.png', 'new')
    save_tex(B.furnace_front('smokeron', on=True), 'block/smoker_front_on.png', 'new')
    save_tex(B.bricks('smokerside', hx('#443c38'), hx('#241e1e')), 'block/smoker_side.png', 'new')
    save_tex(B.polished('smokertop', hx('#443c38')), 'block/smoker_top.png', 'new')
    # smithing / loom / stonecutter / cartography / fletching (simple themed tables)
    def table_tex(seed, base, front_art):
        a = arr_of(B.bricks(seed+'b', base, shade(base, 0.6)))
        if front_art == 'armor':
            a[5:11, 6:10, :3] = hx('#c3c9e8'); a[6:10, 7:9, :3] = hx('#8d94c0')
        elif front_art == 'weave':
            for x in range(4, 12, 2): a[4:12, x, :3] = hx('#c43c5e')
            a[7:9, 4:12, :3] = hx('#e8c832')
        elif front_art == 'map':
            a[4:12, 4:12, :3] = hx('#e8dcc0'); a[6:10, 6:10, :3] = hx('#7ac74f')
        elif front_art == 'saw':
            a[6:10, 3:13, :3] = hx('#8d94c0')
        return to_img(a)
    save_tex(table_tex('smithfront', hx('#4a4458'), 'armor'), 'block/smithing_table_front.png', 'new')
    save_tex(B.polished('smithtop', hx('#4a4458')), 'block/smithing_table_top.png', 'new')
    save_tex(table_tex('smithside', hx('#443f52'), ''), 'block/smithing_table_side.png', 'new')
    save_tex(table_tex('loomfront', hx('#8a6a45'), 'weave'), 'block/loom_front.png', 'new')
    save_tex(B.polished('loomtop', hx('#8a6a45')), 'block/loom_top.png', 'new')
    save_tex(table_tex('loomcje', hx('#7a5c3e'), ''), 'block/loom_side.png', 'new')
    save_tex(B.polished('stonecuttop', hx('#8a8a94')), 'block/stonecutter_top.png', 'new')
    save_tex(table_tex('stonecutsie', hx('#8a8a94'), 'saw'), 'block/stonecutter_side.png', 'new')
    save_tex(B.polished('stonecutsaw', hx('#a8a8b2')), 'block/stonecutter_saw.png', 'new')
    save_tex(table_tex('cartofront', hx('#7a5c3e'), 'map'), 'block/cartography_table_front.png', 'new')
    save_tex(B.planks('cartotop', hx('#9a7a52')), 'block/cartography_table_top.png', 'new')
    save_tex(table_tex('cartoside', hx('#7a5c3e'), ''), 'block/cartography_table_side.png', 'new')
    save_tex(B.target_tex('fletch'), 'block/fletching_table_top.png', 'new')
    save_tex(table_tex('fletchside', hx('#8a6a45'), ''), 'block/fletching_table_side.png', 'new')
    save_tex(B.grindstone_side('grind'), 'block/grindstone_side.png', 'new')
    save_tex(B.polished('grindtop', hx('#8a8a94')), 'block/grindstone_top.png', 'new')
    save_tex(B.planks('grindleg', hx('#6e5638')), 'block/grindstone_leg.png', 'new')
    save_tex(B.planks('grindpivot', hx('#5c4a68')), 'block/grindstone_pivot.png', 'new')
    # trial spawner + vault
    def trial_tex(seed, ominous=False, part='front'):
        base = hx('#5c5468') if not ominous else hx('#4a2a3a')
        a = arr_of(B.bricks(seed+'b', base, shade(base, 0.55)))
        glow = hx('#38e1ff') if not om else hx('#ff4f6e')
        if part == 'front':
            a[4:12, 4:12, :3] = hx('#14101f'); a[6:10, 6:10, :3] = glow
            a[7:9, 7:9, :3] = hx('#ffffff')
        elif part == 'top':
            a[5:11, 5:11, :3] = hx('#14101f'); a[7:9, 7:9, :3] = glow
        return to_img(a)
    for om in (False, True):
        suf = '_ominous' if om else ''
        save_tex(trial_tex('trial', om, 'front'), f'block/trial_spawner_front{suf}.png', 'new')
        save_tex(trial_tex('trial', om, 'top'), f'block/trial_spawner_top{suf}.png', 'new')
        save_tex(trial_tex('trial', om, 'side'), f'block/trial_spawner_side{suf}.png', 'new')
        save_tex(trial_tex('trial', om, 'side'), f'block/trial_spawner_bottom{suf}.png', 'new')
        # vault
        v = arr_of(trial_tex('vault', om, 'side'))
        border(v, shade(hx('#5c5468'), 0.6))
        glow = hx('#38e1ff') if not om else hx('#ff4f6e')
        v[5:11, 6:10, :3] = glow; v[7:9, 7:9, :3] = hx('#ffffff')
        save_tex(to_img(v), f'block/vault_front{suf}.png', 'new')
        save_tex(to_img(v), f'block/vault_side{suf}.png', 'new')
        save_tex(to_img(v), f'block/vault_top{suf}.png', 'new')
        save_tex(to_img(v), f'block/vault_bottom{suf}.png', 'new')
    # resin family (pale garden)
    save_tex(B.smooth_tex('resinblock', hx('#e8a83c'), 10), 'block/resin_block.png', 'new')
    save_tex(B.bricks('resinbricks', hx('#d8942e'), hx('#8a5c1a')), 'block/resin_bricks.png', 'new')
    save_tex(B.chiseled('resinchis', lambda s: B.bricks(s, hx('#d8942e'), hx('#8a5c1a')), 'circle'), 'block/chiseled_resin_bricks.png', 'new')
    save_tex(B.grass_top('palemoss', hx('#b8bcc4')), 'block/pale_moss_block.png', 'new')
    save_tex(B.grass_top('palecarpet', hx('#c2c6cc')), 'block/pale_moss_carpet.png', 'new')
    # lanterns / candles / end rod
    save_tex(B.lantern_frame('lantern', hx('#ffb84f'), hx('#2c2438')), 'block/lantern.png', 'new')
    save_tex(B.lantern_frame('soullantern', hx('#5cc8ff'), hx('#24303c')), 'block/soul_lantern.png', 'new')
    save_tex(B.lantern_frame('copperlantern', hx('#ffb84f'), hx('#7a4414')), 'block/copper_lantern.png', 'new')
    save_tex(B.lantern_frame('exposedlantern', hx('#ffb84f'), hx('#4a7a6e')), 'block/exposed_copper_lantern.png', 'new')
    save_tex(B.lantern_frame('weatheredlantern', hx('#ffb84f'), hx('#3f8a7a')), 'block/weathered_copper_lantern.png', 'new')
    save_tex(B.lantern_frame('oxidizedlantern', hx('#ffb84f'), hx('#2e8a7a')), 'block/oxidized_copper_lantern.png', 'new')
    # candle: wax pillar transparent bg
    ca = np.zeros((16,16,4), np.float32)
    for y in range(6, 15):
        for x in range(6, 10):
            ca[y, x, :3] = hx('#f2ead8') if x < 8 else hx('#d8cdb2'); ca[y, x, 3] = 255
    ca[5, 7:9, :3] = hx('#ffb84f'); ca[5, 7:9, 3] = 255
    save_tex(to_img(ca), 'block/candle.png', 'new')
    for cname in WOOL:
        cc = arr_of(to_img(ca)); cc[..., :3] = np.where(cc[..., 3:4] > 0, mix(WOOL[cname], hx('#f2ead8'), 0.35), cc[..., :3])
        save_tex(to_img(cc), f'block/candle_{cname}.png', 'new')
    er = np.zeros((16,16,4), np.float32)
    for y in range(3, 14): er[y, 7:9, :3] = hx('#e8dcff'); er[y, 7:9, 3] = 255
    er[1:4, 6:10, :3] = hx('#d5b8ff'); er[1:4, 6:10, 3] = 255
    save_tex(to_img(er), 'block/end_rod.png', 'new')

def _sponge(seed, col, honey=False):
    r = rng(seed); a = B.noise(seed, pal=(col, shade(col,0.85), shade(col,1.12)), jit=8)
    B.add_specks(a, r, [shade(col,0.65)], 30)
    if honey: B.add_specks(a, r, [hx('#ffd76a')], 10)
    return B.F(a)

def _honeycomb_block():
    a = B.noise('honeycombblock', pal=(hx('#e8a83c'), hx('#d8942e')), jit=6); r = rng('honeycombblock')
    for y in range(16):
        for x in range(16):
            if (x+y) % 4 == 0: a[y, x, :3] = hx('#b87c1e')
    B.add_specks(a, r, [hx('#ffd76a')], 12)
    return B.F(a)

def _slime_block(seed):
    a = B.noise(seed, pal=(hx('#7ac74f'), hx('#5cae3a'), hx('#9ade6a')), jit=7)
    a[..., 3] = 210
    r = rng(seed)
    for _ in range(10):
        x, y = r.randrange(14), r.randrange(14)
        a[y:y+2, x:x+2, :3] = hx('#b8f28a')
    return a
