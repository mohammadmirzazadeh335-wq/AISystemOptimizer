"""Plants, animated textures, items, entities, armour layers."""
import json, math
import numpy as np
from PIL import Image, ImageDraw
import blockgen as B
import drawgen as D
from build_core import (ORIG, OUT, TEX, save_tex, save_at, load_orig, orig_resolve, check_dims,
                        plant_recolor, STATS)
from mmglib import *

def build_plants_and_animated():
    def B16(old, modern, img, kind='recolored'):
        if img is None: STATS['obsolete'] += 1; return None
        check_dims(img, old, modern)
        save_tex(img, f'block/{modern}', kind)
        return img
    # crops / flowers / plants from originals (silhouette-preserving cosmic recolor)
    plant_map = {
        'carrots_stage0.png':'carrots_stage0.png','carrots_stage1.png':'carrots_stage1.png',
        'carrots_stage2.png':'carrots_stage2.png','carrots_stage3.png':'carrots_stage3.png',
        'potatoes_stage0.png':'potatoes_stage0.png','potatoes_stage1.png':'potatoes_stage1.png',
        'potatoes_stage2.png':'potatoes_stage2.png','potatoes_stage3.png':'potatoes_stage3.png',
        'wheat_stage0.png':'wheat_stage0.png','wheat_stage1.png':'wheat_stage1.png',
        'wheat_stage2.png':'wheat_stage2.png','wheat_stage3.png':'wheat_stage3.png',
        'wheat_stage4.png':'wheat_stage4.png','wheat_stage5.png':'wheat_stage5.png',
        'wheat_stage6.png':'wheat_stage6.png','wheat_stage7.png':'wheat_stage7.png',
        'cocoa_stage0.png':'cocoa_stage0.png','cocoa_stage1.png':'cocoa_stage1.png','cocoa_stage2.png':'cocoa_stage2.png',
        'nether_wart_stage0.png':'nether_wart_stage0.png','nether_wart_stage1.png':'nether_wart_stage1.png',
        'nether_wart_stage2.png':'nether_wart_stage2.png',
        'flower_allium.png':'allium.png','flower_blue_orchid.png':'blue_orchid.png',
        'flower_dandelion.png':'dandelion.png','flower_houstonia.png':'azure_bluet.png',
        'flower_oxeye_daisy.png':'oxeye_daisy.png','flower_rose.png':'poppy.png',
        'flower_tulip_orange.png':'tulip_orange.png','flower_tulip_pink.png':'tulip_pink.png',
        'flower_tulip_red.png':'tulip_red.png','flower_tulip_white.png':'tulip_white.png',
        'cornflower.png':'cornflower.png',
        'fern.png':'fern.png','tallgrass.png':'tall_grass.png','deadbush.png':'dead_bush.png',
        'mushroom_brown.png':'brown_mushroom.png','mushroom_red.png':'red_mushroom.png',
        'web.png':'cobweb.png','vine.png':'vine.png','waterlily.png':'lily_pad.png','reeds.png':'sugar_cane.png',
        'double_plant_grass_bottom.png':'tall_grass_bottom.png','double_plant_grass_top.png':'tall_grass_top.png',
        'double_plant_fern_bottom.png':'large_fern_bottom.png','double_plant_fern_top.png':'large_fern_top.png',
        'double_plant_sunflower_bottom.png':'sunflower_bottom.png','double_plant_sunflower_front.png':'sunflower_front.png',
        'double_plant_sunflower_back.png':'sunflower_back.png','double_plant_sunflower_top.png':'sunflower_top.png',
        'double_plant_rose_bottom.png':'rose_bush_bottom.png','double_plant_rose_top.png':'rose_bush_top.png',
        'double_plant_paeonia_bottom.png':'peony_bottom.png','double_plant_paeonia_top.png':'peony_top.png',
        'double_plant_syringa_bottom.png':'lilac_bottom.png','double_plant_syringa_top.png':'lilac_top.png',
        'flower_paeonia.png':'peony_bottom.png',
    }
    for old, modern in plant_map.items():
        img = load_orig(f'blocks/{old}')
        if img is None: continue
        hue = 14 if 'flower' in old or 'plant' in old else 8
        B16(f'blocks/{old}', modern, recolor_cosmic(img, old, hue_deg=hue, sat_mult=1.22, shadow_amt=0.22, sparkle=0.004))
    STATS['obsolete'] += 12  # underscore-duplicate stage files (carrots_stage_0 etc.)
    # flower pot (block) - terracotta pot shape recolored
    fp = load_orig('blocks/flower_pot.png')
    if fp: B16('blocks/flower_pot.png', 'flower_pot.png', recolor_cosmic(fp, 'flowerpot', hue_deg=-10, sat_mult=1.1, sparkle=0.003))
    # brewing stand block silhouette
    bs = load_orig('blocks/brewing_stand.png')
    if bs: B16('blocks/brewing_stand.png', 'brewing_stand.png', recolor_cosmic(bs, 'brewstand', hue_deg=16, sparkle=0.004))
    bsb = load_orig('blocks/brewing_stand_base.png')
    if bsb: B16('blocks/brewing_stand_base.png', 'brewing_stand_base.png', recolor_cosmic(bsb, 'brewbase', hue_deg=16, sparkle=0.004))
    # rails/dust/torch/repeater/comparator/ladder/bars/wire (silhouette textures)
    sil_map = {
        'ladder.png':'ladder.png','iron_bars.png':'iron_bars.png','trip_wire.png':'tripwire.png',
        'trip_wire_source.png':'tripwire.png','redstone_dust_cross.png':'redstone_dust_cross.png',
        'redstone_dust_line.png':'redstone_dust_line.png',
        'redstone_dust_cross_overlay.png':'redstone_dust_cross_overlay.png',
        'redstone_dust_line_overlay.png':'redstone_dust_line_overlay.png',
        'torch_on.png':'torch.png','redstone_torch_on.png':'redstone_torch_on.png',
        'redstone_torch_off.png':'redstone_torch_off.png',
        'repeater_off.png':'repeater_off.png','repeater_on.png':'repeater_on.png',
        'comparator_off.png':'comparator_off.png','comparator_on.png':'comparator_on.png',
        'lever.png':'lever.png',
    }
    for old, modern in sil_map.items():
        img = load_orig(f'blocks/{old}')
        if img is None: continue
        B16(f'blocks/{old}', modern, recolor_cosmic(img, old, hue_deg=18, sat_mult=1.18, sparkle=0.003))
    save_tex(recolor_cosmic(load_orig('blocks/trip_wire_source.png'), 'wirehook', sparkle=0.002), 'block/tripwire_hook.png', 'recolored')
    # rails
    rail_map = {'rail_normal.png':['rail.png','rail_normal.png'], 'rail_normal_turned.png':['rail_corner.png','rail_normal_turned.png'],
                'rail_golden.png':['powered_rail.png','rail_golden.png'], 'rail_activator.png':['activator_rail.png','rail_activator.png'],
                'rail_activator_powered.png':['activator_rail_on.png','rail_activator_powered.png'],
                'rail_detector.png':['detector_rail.png','rail_detector.png'],
                'rail_detector_powered.png':['detector_rail_on.png','rail_detector_powered.png']}
    for old, moderns in rail_map.items():
        img = load_orig(f'blocks/{old}')
        if img is None: continue
        rc = recolor_cosmic(img, old, hue_deg=10, sat_mult=1.1, sparkle=0.002)
        for m in moderns: save_tex(rc, f'block/{m}', 'recolored')
    # ---- animated textures (preserve original strip dimensions + mcmeta) ----
    def mcmeta_from(old_rel, modern_rel):
        p = orig_resolve(old_rel)
        if p.exists():
            data = json.loads(p.read_text())
            save_at_text(data, TEX / 'block' / modern_rel)
    def save_at_text(data, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))
        STATS['kept'] = STATS.get('kept', 0) + 1
    # fire (16 frames, 16x256)
    for layer, old in ((0,'fire_layer_0.png'), (1,'fire_layer_1.png')):
        img = B.animated_frames(16, 16, 16, lambda i, l=layer: B._flame_frame('fire', i, l), 'fire')
        save_tex(img, f'block/fire_{layer}.png', 'rebuilt')
        mcmeta_from(f'blocks/{old}.mcmeta', f'fire_{layer}.png.mcmeta')
    # soul fire (new, blue) - hue-shifted fire strips, vanilla 2-frame size kept simple: reuse 16x256? use 16x32 2 frames standard
    for layer in (0, 1):
        img = B.animated_frames(16, 16, 2, lambda i, l=layer: B._flame_frame('soulfire', i, l), 'soulfire')
        img = recolor_cosmic(img, f'soulfire{layer}', hue_deg=-165, sat_mult=1.15, sparkle=0.004)
        save_tex(img, f'block/soul_fire_{layer}.png', 'new')
        save_at_text({"animation": {"frametime": 2}}, TEX / 'block' / f'soul_fire_{layer}.png.mcmeta')
    # lava still (64 frames 16x1024) + flow (64 frames 32x2048)
    save_tex(B.animated_frames(16,16,64, lambda i: B.lava_frame('lavastill', i, False), 'lavastill'), 'block/lava_still.png', 'rebuilt')
    mcmeta_from('blocks/lava_still.png.mcmeta', 'lava_still.png.mcmeta')
    save_tex(B.animated_frames(32,32,64, lambda i: B.lava_frame('lavaflow', i, True), 'lavaflow'), 'block/lava_flow.png', 'rebuilt')
    mcmeta_from('blocks/lava_flow.png.mcmeta', 'lava_flow.png.mcmeta')
    # water still (32 frames) + flow (32 frames of 32)
    save_tex(B.animated_frames(16,16,32, lambda i: B.flow_frame('waterstill', i, False, hx('#2a5fd8')), 'waterstill'), 'block/water_still.png', 'rebuilt')
    mcmeta_from('blocks/water_still.png.mcmeta', 'water_still.png.mcmeta')
    save_tex(B.animated_frames(32,32,32, lambda i: B.flow_frame('waterflow', i, True, hx('#2a5fd8')), 'waterflow'), 'block/water_flow.png', 'rebuilt')
    mcmeta_from('blocks/water_flow.png.mcmeta', 'water_flow.png.mcmeta')
    # nether portal (32 frames of 16)
    save_tex(B.animated_frames(16,16,32, lambda i: B.portal_frame('portal', i), 'portal'), 'block/nether_portal.png', 'rebuilt')
    mcmeta_from('blocks/nether_portal.png.mcmeta', 'nether_portal.png.mcmeta')
    # end portal: original portal.png strip -> end_portal with portal frames (nebula scroll)
    save_tex(B.animated_frames(16,16,32, lambda i: B.portal_frame('endportal', i), 'endportal'), 'block/end_portal.png', 'rebuilt')
    save_at_text({"animation": {}}, TEX / 'block' / 'end_portal.png.mcmeta')
    # sea lantern (5 frames, 16x80, frametime 5)
    save_tex(B.animated_frames(16,16,5, lambda i: arr_of(B.lantern_frame('sealant2', hx('#7ad8e8'), hx('#4a6a7a'), pulse=i)), 'sealant'), 'block/sea_lantern.png', 'rebuilt')
    mcmeta_from('blocks/sea_lantern.png.mcmeta', 'sea_lantern.png.mcmeta')
    # furnace front on animation mcmeta
    mcmeta_from('blocks/furnace_front_on.png.mcmeta', 'furnace_front_on.png.mcmeta')
    # campfire flames (new)
    cf = B._flame_frame('campfire', 0, 0)
    save_tex(B.F(cf), 'block/campfire_fire.png', 'new')
    scf = recolor_cosmic(B.F(cf), 'soulcamp', hue_deg=-165, sparkle=0.003)
    save_tex(scf, 'block/soul_campfire_fire.png', 'new')
    # campfire log top: crossed logs
    lg = B.noise('campfirelog', pal=(hx('#4a3524'), hx('#3a2a1c'), hx('#5c4530')), jit=8)
    lg[4:12, 4:12, :3] = hx('#2c1e12'); lg[7:9, 7:9, :3] = hx('#ff8a2a'); lg[7:9, 7:9, 3] = 255
    save_tex(B.F(lg), 'block/campfire_log.png', 'new')
    save_tex(B.F(lg), 'block/campfire_side.png', 'new')
    # ---- new aquatic / cave plants ----
    def plant_strokes(seed, colors, n=7, vertical=True):
        a = np.zeros((16,16,4), np.float32); r = rng(seed)
        for _ in range(n):
            x = r.randrange(2, 14)
            for y in range(15, -1, -1):
                if r.random() < 0.82:
                    a[y, x, :3] = r.choice(colors); a[y, x, 3] = 255
                if r.random() < 0.25: x = max(0, min(15, x + r.choice([-1,1])))
        return to_img(a)
    save_tex(plant_strokes('kelp', [hx('#2a7a3a'), hx('#3f9a4e'), hx('#2e8a6a')]), 'block/kelp.png', 'new')
    save_tex(plant_strokes('kelpplant', [hx('#2a7a3a'), hx('#3f9a4e')]), 'block/kelp_plant.png', 'new')
    save_tex(plant_strokes('seagrass', [hx('#3fae5e'), hx('#2e8a6a')]), 'block/seagrass.png', 'new')
    save_tex(plant_strokes('tallseagrass', [hx('#3fae5e'), hx('#357a52')]), 'block/tall_seagrass_bottom.png', 'new')
    save_tex(plant_strokes('tallseagrasst', [hx('#3fae5e'), hx('#357a52')]), 'block/tall_seagrass_top.png', 'new')
    # sea pickle: glowing dots on transparent
    sp = np.zeros((16,16,4), np.float32); r = rng('seapickle')
    for (x,y) in [(4,5),(10,8),(6,11),(11,12)]:
        sp[y, x:x+3, :3] = hx('#7ad84f'); sp[y:y+2, x:x+3, :3] = hx('#a8e86a'); sp[y:y+2, x:x+3, 3] = 255
    save_tex(to_img(sp), 'block/sea_pickle.png', 'new')
    # corals: solid blocks + plant corals per type
    coral_cols = {'tube': hx('#3c6ee8'), 'brain': hx('#c47a8a'), 'bubble': hx('#8a5fc0'), 'fire': hx('#c46a3c'), 'horn': hx('#4a9a8a')}
    for cname, col in coral_cols.items():
        a = B.noise(cname+'coral', pal=(col, shade(col,0.82), shade(col,1.18)), jit=8); r = rng(cname+'coral')
        B.add_specks(a, r, [shade(col,1.3)], 16)
        save_tex(B.F(a), f'block/{cname}_coral_block.png', 'new')
        da = B.noise('dead'+cname, pal=(hx('#b8b0a4'), hx('#9a9284'), hx('#c9c2b2')), jit=8)
        save_tex(B.F(da), f'block/dead_{cname}_coral_block.png', 'new')
        save_tex(plant_strokes(cname+'coralplant', [col, shade(col,1.25)]), f'block/{cname}_coral.png', 'new')
        # fan: flat branching fan
        fan = np.zeros((16,16,4), np.float32)
        for y in range(16):
            ww = 1 + y//3
            for x in range(8-ww, 8+ww):
                fan[y, x, :3] = col; fan[y, x, 3] = 255 if (x+y) % 2 == 0 else 180
        save_tex(to_img(fan), f'block/{cname}_coral_fan.png', 'new')
        save_tex(to_img(fan), f'block/dead_{cname}_coral_fan.png', 'new')
    # vines variants
    save_tex(plant_strokes('weeping', [hx('#5a8a3a'), hx('#4a7a32')]), 'block/weeping_vines.png', 'new')
    save_tex(plant_strokes('weepingp', [hx('#5a8a3a'), hx('#4a7a32')]), 'block/weeping_vines_plant.png', 'new')
    save_tex(plant_strokes('twisting', [hx('#3fae8a'), hx('#2e8a72')]), 'block/twisting_vines.png', 'new')
    save_tex(plant_strokes('twistingp', [hx('#3fae8a'), hx('#2e8a72')]), 'block/twisting_vines_plant.png', 'new')
    save_tex(plant_strokes('cavevines', [hx('#6e9a4a'), hx('#5a8a72')]), 'block/cave_vines.png', 'new')
    save_tex(plant_strokes('cavevinesp', [hx('#6e9a4a'), hx('#5a8a72')]), 'block/cave_vines_plant.png', 'new')
    # cave vines head with berries: strands + orange dots
    cv = arr_of(plant_strokes('caveberry', [hx('#6e9a4a')])); r = rng('caveberry')
    for _ in range(8):
        x, y = r.randrange(15), r.randrange(15); cv[y, x, :3] = hx('#e87c2a'); cv[y, x, 3] = 255
    save_tex(to_img(cv), 'block/cave_vines_head_with_berries.png', 'new')
    save_tex(to_img(cv), 'block/cave_vines_body_with_berries.png', 'new')
    np_ = plant_strokes('nethersprouts', [hx('#c43c5e'), hx('#e85c7a')])
    save_tex(np_, 'block/nether_sprouts.png', 'new')
    save_tex(plant_strokes('crimroots', [hx('#a83a4a'), hx('#8a2a3e')]), 'block/crimson_roots.png', 'new')
    save_tex(plant_strokes('warproots', [hx('#3fae9a'), hx('#2e8a72')]), 'block/warped_roots.png', 'new')
    save_tex(plant_strokes('crimfungus', [hx('#c43c34'), hx('#e85c4a')]), 'block/crimson_fungus.png', 'new')
    save_tex(plant_strokes('warpfungus', [hx('#3c8ac4'), hx('#5caee8')]), 'block/warped_fungus.png', 'new')
    save_tex(plant_strokes('hangroots', [hx('#5c4a3a'), hx('#4a3a2c')]), 'block/hanging_roots.png', 'new')
    # spore blossom: pink hanging flower
    sbimg = np.zeros((16,16,4), np.float32); r = rng('spore')
    for x in range(3, 13): sbimg[2, x, :3] = hx('#c47a9a'); sbimg[2, x, 3] = 255
    for y in range(3, 8):
        for x in range(5, 11): sbimg[y, x, :3] = hx('#e8a8c8') if (x+y) % 2 else hx('#d88ab4'); sbimg[y, x, 3] = 255
    save_tex(to_img(sbimg), 'block/spore_blossom.png', 'new')
    # glow lichen: glowing patches transparent
    gl = np.zeros((16,16,4), np.float32); r = rng('glowlichen')
    for _ in range(10):
        x, y = r.randrange(14), r.randrange(14)
        gl[y:y+2, x:x+2, :3] = hx('#7ae8c8'); gl[y:y+2, x:x+2, 3] = 255
    save_tex(to_img(gl), 'block/glow_lichen.png', 'new')
    # dripleaf
    dl = plant_strokes('dripleafstem', [hx('#4a7a5e')])
    save_tex(dl, 'block/big_dripleaf_stem.png', 'new')
    leaf = np.zeros((16,16,4), np.float32)
    for y in range(16):
        for x in range(16):
            d = math.hypot(x-8, (y-6)*1.4)
            if d < 6.5: leaf[y, x, :3] = hx('#3f9a6a') if (x+y) % 3 else hx('#357a52'); leaf[y, x, 3] = 255
    save_tex(to_img(leaf), 'block/big_dripleaf_top.png', 'new')
    save_tex(to_img(leaf), 'block/big_dripleaf_bottom.png', 'new')
    save_tex(plant_strokes('smalldripleaf', [hx('#4a9a6a')]), 'block/small_dripleaf.png', 'new')
    # azalea leaves
    save_tex(B.leaves('azalealeaves', hx('#4a8a52'), hx('#36663e')), 'block/azalea_leaves.png', 'new')
    azf = arr_of(B.leaves('azaleafl', hx('#4a8a52'), hx('#36663e'))); r = rng('azaleafl')
    B.add_specks(azf, r, [hx('#e88ac0')], 14)
    save_tex(to_img(azf), 'block/flowering_azalea_leaves.png', 'new')
    # pitcher plant + crop stages, torchflower + crop, pink petals, wildflowers, leaf litter, bush, dry grass, sweet berry bush, cactus flower, firefly bush
    for nm, col in [('pitcher_plant', hx('#8a6adf')), ('torchflower', hx('#e87c2a'))]:
        save_tex(plant_strokes(nm, [col, shade(col,1.25), hx('#4e8a3a')]), f'block/{nm}.png', 'new')
    for st in range(5):
        a = np.zeros((16,16,4), np.float32)
        hgt = 3 + st*3
        for y in range(16-hgt, 16):
            a[y, 7:9, :3] = hx('#4e8a3a'); a[y, 7:9, 3] = 255
            if y < 16-hgt+3: a[y, 5:11, :3] = hx('#8a6adf'); a[y, 5:11, 3] = 255
        save_tex(to_img(a), f'block/pitcher_crop_stage{st}.png', 'new')
    for st in range(4):
        a = np.zeros((16,16,4), np.float32)
        hgt = 4 + st*3
        for y in range(16-hgt, 16):
            a[y, 7:9, :3] = hx('#4e8a3a'); a[y, 7:9, 3] = 255
        if st == 3:
            a[2:6, 5:11, :3] = hx('#e87c2a'); a[2:6, 5:11, 3] = 255; a[3:5, 7:9, :3] = hx('#ffd76a')
        save_tex(to_img(a), f'block/torchflower_crop_stage{st}.png', 'new')
    def scatter(seed, cols, n=26, on_transparent=True):
        a = np.zeros((16,16,4), np.float32); r = rng(seed)
        if not on_transparent: a[..., 3] = 255; a[..., :3] = hx('#5a8a4a')
        for _ in range(n):
            x, y = r.randrange(15), r.randrange(15)
            a[y, x:x+2, :3] = r.choice(cols); a[y:y+2, x:x+2, 3] = 255
        return to_img(a)
    save_tex(scatter('pinkpetals', [hx('#f2a8c8'), hx('#e88ac0'), hx('#f8c8dc')]), 'block/pink_petals.png', 'new')
    save_tex(scatter('wildflowers', [hx('#ffffff'), hx('#e8c832'), hx('#8ab8f0'), hx('#f0a8d8')]), 'block/wildflowers.png', 'new')
    save_tex(scatter('leaflitter', [hx('#9a7a4a'), hx('#8a6a3c'), hx('#a8885a')]), 'block/leaf_litter.png', 'new')
    bush = plant_strokes('bush', [hx('#3f7a3a'), hx('#35662e'), hx('#4e8a44')], n=12)
    save_tex(bush, 'block/bush.png', 'new')
    fb = arr_of(bush); r = rng('fireflybush'); B.add_specks(fb, r, [hx('#ffe89a')], 10)
    save_tex(to_img(fb), 'block/firefly_bush.png', 'new')
    save_tex(plant_strokes('drygrass', [hx('#c2b26a'), hx('#a8944e')]), 'block/short_dry_grass.png', 'new')
    save_tex(plant_strokes('drygrass2', [hx('#c2b26a'), hx('#a8944e')]), 'block/tall_dry_grass_bottom.png', 'new')
    save_tex(plant_strokes('drygrass3', [hx('#c2b26a'), hx('#a8944e')]), 'block/tall_dry_grass_top.png', 'new')
    for st in range(4):
        sb = arr_of(plant_strokes(f'sweetberry{st}', [hx('#3f7a3a'), hx('#e83a4f')]))
        save_tex(to_img(sb), f'block/sweet_berry_bush_stage{st}.png', 'new')
    cf2 = arr_of(B.cactus_tex('cactusflower'))
    cf2[1:5, 5:11, :3] = hx('#e8a83c'); cf2[2:4, 7:9, :3] = hx('#ffd76a')
    save_tex(to_img(cf2), 'block/cactus_flower.png', 'new')
    # eyeblossoms (pale garden)
    for nm, col in [('closed_eyeblossom', hx('#e8e4f0')), ('open_eyeblossom', hx('#9a6aff'))]:
        a = np.zeros((16,16,4), np.float32)
        a[8:16, 7:9, :3] = hx('#8a94a4'); a[8:16, 7:9, 3] = 255
        a[2:8, 4:12, :3] = col; a[2:8, 4:12, 3] = 255
        a[4:6, 6:10, :3] = hx('#14101f') if nm.startswith('closed') else hx('#2c1e5e')
        save_tex(to_img(a), f'block/{nm}.png', 'new')
    # pale hanging moss: pale strands
    save_tex(plant_strokes('palehang', [hx('#b8bcc4'), hx('#9aa0ac')]), 'block/pale_hanging_moss.png', 'new')

def _food_recolor(img, seed):
    return recolor_cosmic(img, seed, hue_deg=10, sat_mult=1.18, shadow_amt=0.28, sparkle=0.006)

def build_items():
    def I(old, modern, img, kind='recolored'):
        if img is None: STATS['obsolete'] += 1; return
        check_dims(img, f'items/{old}', modern)
        save_tex(img, f'item/{modern}', kind)
    def load(name): return load_orig(f'items/{name}')
    # --- HD 256 / 128 material gear (preserve original dimensions exactly) ---
    mat_old = {'diamond':'diamond', 'iron':'iron', 'gold':'gold', 'stone':'stone', 'wood':'wood'}
    mat_new = {'diamond':'diamond', 'iron':'iron', 'gold':'golden', 'stone':'stone', 'wood':'wooden'}
    tools = ['sword','axe','pickaxe','shovel','hoe']
    for om, nm in mat_old.items():
        for tool in tools:
            im = load(f'{om}_{tool}.png')
            if im: I(f'{om}_{tool}.png', f'{nm}_{tool}.png', recolor_material(im, om if om != 'wood' else 'wood', seed=f'{om}{tool}'))
    for om, nm in mat_old.items():
        if om in ('wood','stone'): continue
        for piece in ('helmet','chestplate','leggings','boots'):
            im = load(f'{om}_{piece}.png')
            if im: I(f'{om}_{piece}.png', f'{nm}_{piece}.png', recolor_material(im, om, seed=f'{om}{piece}'))
    # leather set + overlays (overlay kept dyeable: pale lavender)
    for piece in ('helmet','chestplate','leggings','boots'):
        im = load(f'leather_{piece}.png')
        if im: I(f'leather_{piece}.png', f'leather_{piece}.png', recolor_material(im, 'leather', seed=f'leather{piece}'), 'recolored')
        ov = load(f'leather_{piece}_overlay.png')
        if ov: I(f'leather_{piece}_overlay.png', f'leather_{piece}_overlay.png', tint_white_gradient(ov, hx('#e8dcff'), hx('#ffc8ec'), 0.55), 'recolored')
    for piece in ('helmet','chestplate','leggings','boots'):
        im = load(f'chainmail_{piece}.png')
        if im: I(f'chainmail_{piece}.png', f'chainmail_{piece}.png', recolor_material(im, 'chainmail', seed=f'chain{piece}'))
    # netherite + copper gear (new files at the pack's 256px gear density, from iron art)
    for tool in tools:
        im = load(f'iron_{tool}.png')
        if im:
            save_tex(recolor_material(im, 'netherite', seed='neth'+tool), f'item/netherite_{tool}.png', 'new')
            save_tex(recolor_material(im, 'copper', seed='copper'+tool), f'item/copper_{tool}.png', 'new')
    for piece in ('helmet','chestplate','leggings','boots'):
        im = load(f'iron_{piece}.png')
        if im:
            save_tex(recolor_material(im, 'netherite', seed='neth'+piece), f'item/netherite_{piece}.png', 'new')
            save_tex(recolor_material(im, 'copper', seed='copper'+piece), f'item/copper_{piece}.png', 'new')
    ing = load('iron_ingot.png')
    if ing:
        save_tex(recolor_material(ing, 'netherite', seed='nethingot'), 'item/netherite_ingot.png', 'new')
        save_tex(recolor_material(ing, 'copper', seed='copperingot'), 'item/copper_ingot.png', 'new')
    # bows / rods / shears / flint&steel
    for old, modern in [('bow_standby.png','bow.png'),('bow_pulling_0.png','bow_pulling_0.png'),
                        ('bow_pulling_1.png','bow_pulling_1.png'),('bow_pulling_2.png','bow_pulling_2.png')]:
        im = load(old)
        if im: I(old, modern, _food_recolor(recolor_cosmic(im, old, hue_deg=14, sparkle=0.004), old))
    for old, modern in [('fishing_rod_uncast.png','fishing_rod.png'),('fishing_rod_cast.png','fishing_rod_cast.png')]:
        im = load(old)
        if im: I(old, modern, recolor_cosmic(im, old, hue_deg=14, sparkle=0.004))
    im = load('shears.png')
    if im: I('shears.png', 'shears.png', recolor_material(im, 'iron', seed='shears'))
    im = load('flint_and_steel.png')
    if im:
        I('flint_and_steel.png', 'flint_and_steel.png', recolor_cosmic(im, 'flintsteel', hue_deg=12, sparkle=0.004))
        mc = orig_resolve('items/flint_and_steel.png.mcmeta')
        if mc.exists():
            p = TEX / 'item/flint_and_steel.png.mcmeta'; p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(mc.read_text()); STATS['kept'] += 1
    # buckets (512px)
    for old, modern in [('bucket_empty.png','bucket.png'),('bucket_water.png','water_bucket.png'),
                        ('bucket_lava.png','lava_bucket.png'),('bucket_milk.png','milk_bucket.png')]:
        im = load(old)
        if im: I(old, modern, recolor_cosmic(im, old, hue_deg=-12, sat_mult=1.22, sparkle=0.004))
    wb = load('bucket_water.png')
    if wb:
        save_tex(recolor_cosmic(wb, 'powdersnow', hue_deg=0, sat_mult=0.25, val_mult=1.15, sparkle=0.002), 'item/powder_snow_bucket.png', 'new')
    # foods (HD files preferred where both exist)
    food_map = [
        ('apple.png','apple.png'), ('apple_golden.png','golden_apple.png'),
        ('beef_cooked.png','cooked_beef.png'), ('beef_raw.png','beef.png'),
        ('porkchop_cooked.png','cooked_porkchop.png'), ('porkchop_raw.png','porkchop.png'),
        ('bread.png','bread.png'), ('melon.png','melon_slice.png'),
        ('diamond.png','diamond.png'), ('emerald.png','emerald.png'),
        ('ender_pearl.png','ender_pearl.png'),
        ('chicken_cooked.png','cooked_chicken.png'), ('chicken_raw.png','chicken.png'),
        ('mutton_cooked.png','cooked_muton.png'), ('mutton_raw.png','mutton.png'),
        ('rabbit_cooked.png','cooked_rabbit.png'), ('rabbit_raw.png','rabbit.png'),
        ('carrot.png','carrot.png'), ('carrot_golden.png','golden_carrot.png'),
        ('potato.png','potato.png'), ('potato_baked.png','baked_potato.png'),
        ('potato_poisonous.png','poisonous_potato.png'),
        ('cookie.png','cookie.png'), ('pumpkin_pie.png','pumpkin_pie.png'),
        ('mushroom_stew.png','mushroom_stew.png'), ('rabbit_stew.png','rabbit_stew.png'),
        ('rotten_flesh.png','rotten_flesh.png'),
        ('fish_cod_raw.png','cod.png'), ('fish_cod_cooked.png','cooked_cod.png'),
        ('fish_salmon_raw.png','salmon.png'), ('fish_salmon_cooked.png','cooked_salmon.png'),
        ('fish_clownfish.png','tropical_fish.png'), ('fish_pufferfish_raw.png','pufferfish.png'),
        ('egg.png','egg.png'), ('sugar.png','sugar.png'), ('wheat.png','wheat.png'),
        ('seeds_wheat.png','wheat_seeds.png'), ('seeds_melon.png','melon_seeds.png'),
        ('seeds_pumpkin.png','pumpkin_seeds.png'), ('beef.png','beef.png'),
        ('cooked_beef.png','cooked_beef.png'),
    ]
    seen = set()
    for old, modern in food_map:
        if modern in seen: continue
        im = load(old)
        if im:
            seen.add(modern)
            if modern in ('diamond.png',):
                I(old, modern, recolor_cosmic(im, old, hue_deg=6, sat_mult=1.15, sparkle=0.012))
            elif modern in ('emerald.png',):
                I(old, modern, recolor_cosmic(im, old, hue_deg=0, sat_mult=1.18, sparkle=0.012))
            elif modern == 'golden_apple.png':
                I(old, modern, recolor_cosmic(im, old, hue_deg=8, sat_mult=1.15, sparkle=0.014))
            elif modern == 'melon_slice.png':
                I(old, modern, _food_recolor(im, old))
            else:
                I(old, modern, _food_recolor(im, old))
    # glistering melon + enchanted apple (new variants from HD art)
    gm = load('melon_speckled.png')
    if gm:
        I('melon_speckled.png', 'glistering_melon_slice.png', recolor_cosmic(gm, 'glister', hue_deg=10, sat_mult=1.2, sparkle=0.02))
    ga = load('apple_golden.png')
    if ga:
        save_tex(recolor_cosmic(ga, 'enchantedapple', hue_deg=14, sat_mult=1.25, sparkle=0.03), 'item/enchanted_golden_apple.png', 'new')
    # ingots/nuggets/gems/materials (16px)
    mat16 = [
        ('gold_ingot.png','gold_ingot.png','gold'), ('iron_ingot.png','iron_ingot.png','iron'),
        ('gold_nugget.png','gold_nugget.png','gold'), ('iron_nugget.png','iron_nugget.png','iron'),
        ('coal.png','coal.png',None), ('charcoal.png','charcoal.png',None),
    ]
    for old, modern, mat in mat16:
        im = load(old)
        if not im: continue
        if mat: I(old, modern, recolor_material(im, mat, seed=old))
        else: I(old, modern, recolor_cosmic(im, old, hue_deg=16, sparkle=0.006))
    # raw ores (new) from nuggets
    for old, modern, mat in [('iron_nugget.png','raw_iron.png','iron'), ('gold_nugget.png','raw_gold.png','gold')]:
        im = load(old)
        if im: save_tex(recolor_material(im, mat, seed='raw'+modern), f'item/{modern}', 'new')
    ing2 = load('iron_ingot.png')
    if ing2:
        save_tex(recolor_material(ing2.resize((16,16), Image.NEAREST), 'copper', seed='rawcopper'), 'item/raw_copper.png', 'new')
    simple_items = [
        ('blaze_powder.png','blaze_powder.png'), ('blaze_rod.png','blaze_rod.png'),
        ('bone.png','bone.png'), ('bone_meal.png','bone_meal.png'),
        ('bowl.png','bowl.png'), ('brick.png','brick.png'), ('clay_ball.png','clay_ball.png'),
        ('feather.png','feather.png'), ('flint.png','flint.png'), ('ghast_tear.png','ghast_tear.png'),
        ('glowstone_dust.png','glowstone_dust.png'), ('gunpowder.png','gunpowder.png'),
        ('lapis_lazuli.png','lapis_lazuli.png'), ('lead.png','lead.png'), ('leather.png','leather.png'),
        ('magma_cream.png','magma_cream.png'), ('nether_brick.png','nether_brick.png'),
        ('netherbrick.png','nether_brick.png'), ('nether_star.png','nether_star.png'),
        ('nether_wart.png','nether_wart.png'), ('prismarine_crystals.png','prismarine_crystals.png'),
        ('prismarine_shard.png','prismarine_shard.png'), ('quartz.png','quartz.png'),
        ('rabbit_foot.png','rabbit_foot.png'), ('rabbit_hide.png','rabbit_hide.png'),
        ('redstone_dust.png','redstone.png'), ('reeds.png','sugar_cane.png'),
        ('saddle.png','saddle.png'), ('slimeball.png','slime_ball.png'), ('snowball.png','snowball.png'),
        ('spider_eye.png','spider_eye.png'), ('spider_eye_fermented.png','fermented_spider_eye.png'),
        ('stick.png','stick.png'), ('string.png','string.png'), ('name_tag.png','name_tag.png'),
        ('ender_eye.png','ender_eye.png'), ('arrow.png','arrow.png'),
        ('fireworks.png','firework_rocket.png'), ('fireworks_charge.png','firework_star.png'),
        ('fireworks_charge_overlay.png','firework_star_overlay.png'),
        ('experience_bottle.png','experience_bottle.png'),
        ('dye_powder_white.png','white_dye.png'), ('dye_powder_black.png','black_dye.png'),
        ('dye_powder_red.png','red_dye.png'), ('dye_powder_green.png','green_dye.png'),
        ('dye_powder_brown.png','brown_dye.png'), ('dye_powder_blue.png','blue_dye.png'),
        ('dye_powder_purple.png','purple_dye.png'), ('dye_powder_cyan.png','cyan_dye.png'),
        ('dye_powder_light_blue.png','light_blue_dye.png'), ('dye_powder_gray.png','gray_dye.png'),
        ('dye_powder_silver.png','light_gray_dye.png'), ('dye_powder_pink.png','pink_dye.png'),
        ('dye_powder_lime.png','lime_dye.png'), ('dye_powder_yellow.png','yellow_dye.png'),
        ('dye_powder_orange.png','orange_dye.png'), ('dye_powder_magenta.png','magenta_dye.png'),
    ]
    for old, modern in simple_items:
        im = load(old)
        if im: I(old, modern, recolor_cosmic(im, old, hue_deg=12, sat_mult=1.15, sparkle=0.006))
    # ink sacs from black dye
    ink = load('dye_powder_black.png')
    if ink:
        save_tex(recolor_cosmic(ink, 'inksac', sparkle=0.006), 'item/ink_sac.png', 'new')
        save_tex(recolor_cosmic(ink, 'glowink', hue_deg=120, sat_mult=1.3, sparkle=0.012), 'item/glow_ink_sac.png', 'new')
    # horse armours
    for mat in ('iron','gold','diamond','leather'):
        im = load(f'{mat}_horse_armor.png')
        if im: I(f'{mat}_horse_armor.png', f'{mat}_horse_armor.png', recolor_material(im, mat, seed=f'horse{mat}', sparkle=0.008) if mat != 'leather' else recolor_cosmic(im, 'horseleather', hue_deg=18, sparkle=0.006))
    # wolf armour from leather horse armour art
    lha = load('leather_horse_armor.png')
    if lha: save_tex(recolor_cosmic(lha, 'wolfarmor', hue_deg=150, sat_mult=0.7, sparkle=0.008), 'item/wolf_armor.png', 'new')
    # books
    for old, modern in [('book_normal.png','book.png'), ('book_writable.png','writable_book.png'),
                        ('book_written.png','written_book.png'), ('book_enchanted.png','enchanted_book.png')]:
        im = load(old)
        if im: I(old, modern, recolor_cosmic(im, old, hue_deg=16, sat_mult=1.12, sparkle=0.012 if 'enchanted' in old else 0.005))
    bn = load('book_normal.png')
    if bn: save_tex(recolor_cosmic(bn, 'knowledgebook', hue_deg=20, sparkle=0.01), 'item/knowledge_book.png', 'new')
    # paper / map
    pp = load('paper.png')
    if pp: I('paper.png', 'paper.png', tint_white_gradient(pp, hx('#f0e8ff'), hx('#c8f2ff'), 0.4))
    mf = load('map_filled.png')
    if mf: I('map_filled.png', 'filled_map.png', recolor_cosmic(mf, 'filledmap', hue_deg=8, sat_mult=1.1, sparkle=0.003))
    STATS['obsolete'] += 1  # map_empty (no modern counterpart file)
    # compass / clock animated strips (whole-strip recolor preserves frames)
    for old, modern in [('compass.png','compass.png'), ('clock.png','clock.png')]:
        im = load(old)
        if im:
            I(old, modern, recolor_cosmic(im, old, hue_deg=10, sat_mult=1.12, sparkle=0.004))
            mc = orig_resolve(f'items/{old}.mcmeta')
            if mc.exists():
                p = TEX / f'item/{modern}.mcmeta'; p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(mc.read_text()); STATS['kept'] += 1
    comp = load('compass.png')
    if comp:
        frame0 = comp.crop((0, 0, 16, 16))
        save_tex(recolor_cosmic(frame0, 'recoverycompass', hue_deg=130, sat_mult=1.3, sparkle=0.008), 'item/recovery_compass.png', 'new')
    # potions (256px bottles)
    for old, modern in [('potion_bottle_drinkable.png','potion_bottle_drinkable.png'),
                        ('potion_bottle_splash.png','potion_bottle_splash.png'),
                        ('potion_bottle_empty.png','glass_bottle.png')]:
        im = load(old)
        if im:
            rc = recolor_cosmic(im, old, hue_deg=18, sat_mult=1.25, sparkle=0.006)
            ra = arr_of(rc)
            lum = (0.299*ra[...,0] + 0.587*ra[...,1] + 0.114*ra[...,2]) / 255.0
            pale = np.array(hx('#dfe9ff'), np.float32)
            m = ((ra[..., 3] > 10) & (lum > 0.16))[..., None]
            ra[..., :3] = np.where(m, ra[..., :3]*0.45 + pale*0.55, ra[..., :3])
            I(old, modern, to_img(ra))
    po = load('potion_overlay.png')
    if po: I('potion_overlay.png', 'potion_overlay.png', tint_white_gradient(po, hx('#ffffff'), hx('#b8f2ff'), 0.35))
    # fire charge animated strip
    fc = load('fireball.png')
    if fc:
        I('fireball.png', 'fire_charge.png', recolor_cosmic(fc, 'firecharge', hue_deg=18, sat_mult=1.15, sparkle=0.006))
        mc = orig_resolve('items/fireball.png.mcmeta')
        if mc.exists():
            p = TEX / 'item/fire_charge.png.mcmeta'; p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(mc.read_text()); STATS['kept'] += 1
    # spectral arrow from arrow
    ar = load('arrow.png')
    if ar: save_tex(recolor_cosmic(ar, 'spectralarrow', hue_deg=95, sat_mult=1.3, sparkle=0.01), 'item/spectral_arrow.png', 'new')
    # doors as items
    door_items = [('door_wood.png','oak_door.png'),('door_spruce.png','spruce_door.png'),('door_birch.png','birch_door.png'),
                  ('door_jungle.png','jungle_door.png'),('door_acacia.png','acacia_door.png'),('door_dark_oak.png','dark_oak_door.png'),
                  ('iron_door.png','iron_door.png')]
    for old, modern in door_items:
        im = load(old)
        if im: I(old, modern, recolor_cosmic(im, old, hue_deg=10, sat_mult=1.1, sparkle=0.003))
    # misc flat items / legacy bonus files
    for old, modern in [('armor_stand.png','armor_stand.png'),('wooden_armorstand.png','armor_stand.png'),
                        ('item_frame.png','item_frame.png'),('barrier.png','barrier.png'),
                        ('brewing_stand.png','brewing_stand.png'),('cauldron.png','cauldron.png'),
                        ('comparator.png','comparator.png'),('repeater.png','repeater.png'),
                        ('hopper.png','hopper.png'),('spawn_egg_overlay.png','spawn_egg_overlay.png'),
                        ('ruby.png','ruby.png'),('quiver.png','quiver.png'),
                        ('carrot_on_a_stick.png','carrot_on_a_stick.png')]:
        im = load(old)
        if im: I(old, modern, recolor_cosmic(im, old, hue_deg=12, sat_mult=1.12, sparkle=0.004))
    se = load('spawn_egg.png')
    if se: I('spawn_egg.png', 'spawn_egg.png', tint_white_gradient(se, hx('#e8e0ff'), hx('#ffc8ec'), 0.5))
    # empty armour slot icons -> modern container sprite slots + legacy item copies
    for part in ('helmet','chestplate','leggings','boots'):
        im = load(f'empty_armor_slot_{part}.png')
        if im:
            rc = tint_white_gradient(im, hx('#e0dcf5'), hx('#b8c8f0'), 0.5)
            save_tex(rc, f'gui/sprites/container/slot/empty_armor_slot_{part}.png', 'recolored')
            save_tex(rc, f'item/empty_armor_slot_{part}.png', 'recolored')
    # music discs
    disc_map = {'record_13.png':'music_disc_13.png','record_cat.png':'music_disc_cat.png','record_blocks.png':'music_disc_blocks.png',
                'record_chirp.png':'music_disc_chirp.png','record_far.png':'music_disc_far.png','record_mall.png':'music_disc_mall.png',
                'record_mellohi.png':'music_disc_mellohi.png','record_stal.png':'music_disc_stal.png','record_strad.png':'music_disc_strad.png',
                'record_ward.png':'music_disc_ward.png','record_wait.png':'music_disc_wait.png'}
    for old, modern in disc_map.items():
        im = load(old)
        if im: I(old, modern, recolor_cosmic(im, old, hue_deg=14, sat_mult=1.2, sparkle=0.01))
    cat = load('record_cat.png')
    if cat:
        for modern, hue in [('music_disc_5.png',-30),('music_disc_otherside.png',40),('music_disc_pigstep.png',80),
                            ('music_disc_creator.png',150),('music_disc_creator_music_box.png',190),('music_disc_precipice.png',230),
                            ('music_disc_lava_chicken.png',300),('music_disc_tears.png',120)]:
            save_tex(recolor_cosmic(cat, 'disc'+modern, hue_deg=hue, sat_mult=1.25, sparkle=0.012), f'item/{modern}', 'new')
        frag = arr_of(recolor_cosmic(cat, 'frag', hue_deg=-30, sparkle=0.008))
        for y in range(16):
            for x in range(16):
                if x > y+4: frag[y, x, 3] = 0
        save_tex(to_img(frag), 'item/music_disc_fragment_5.png', 'new')
    # ---- drawn modern items ----
    for name, img in D.ICONS.items():
        save_tex(img, f'item/{name}.png', 'new')
    save_tex(D.draw_mace(256), 'item/mace.png', 'new')
    save_tex(D.crossbow_icon(0), 'item/crossbow.png', 'new')
    for st in (0,1,2):
        save_tex(D.crossbow_icon(st), f'item/crossbow_pulling_{st}.png', 'new')
    save_tex(D.crossbow_icon(0, with_arrow=True), 'item/crossbow_arrow.png', 'new')
    save_tex(D.crossbow_icon(2, with_arrow=True), 'item/crossbow_firework.png', 'new')
    # dragon breath from empty bottle art
    eb = load('potion_bottle_empty.png')
    if eb:
        db = arr_of(recolor_cosmic(eb, 'dragonbreath', hue_deg=60, sat_mult=1.3, sparkle=0.02))
        save_tex(to_img(db), 'item/dragon_breath.png', 'new')
    # suspicious stew / beetroot soup from mushroom stew
    ms = load('mushroom_stew.png')
    if ms:
        save_tex(recolor_cosmic(ms, 'suspiciousstew', hue_deg=30, sparkle=0.008), 'item/suspicious_stew.png', 'new')
        save_tex(recolor_cosmic(ms, 'beetrootsoup', hue_deg=-40, sat_mult=1.3, sparkle=0.006), 'item/beetroot_soup.png', 'new')
    # shulker shell from nautilus icon
    save_tex(recolor_cosmic(D.ICONS['nautilus_shell'], 'shulkershell', hue_deg=60, sat_mult=1.2, sparkle=0.008), 'item/shulker_shell.png', 'new')
    # warped fungus on a stick from carrot-on-a-stick art
    cos2 = load('carrot_on_a_stick.png')
    if cos2: save_tex(recolor_cosmic(cos2, 'warpedstick', hue_deg=120, sat_mult=1.2, sparkle=0.005), 'item/warped_fungus_on_a_stick.png', 'new')
    bs2 = plant_recolor('items/seeds_pumpkin.png', seed='beetseeds', hue=-50)
    if bs2: save_tex(bs2, 'item/beetroot_seeds.png', 'new')
    ts2 = plant_recolor('items/seeds_pumpkin.png', seed='torchseeds', hue=-70)
    if ts2: save_tex(ts2, 'item/torchflower_seeds.png', 'new')
    # smithing templates (paper + seeded rune glyph)
    tmpl_names = ['bolt','coast','dune','eye','flow','host','raiser','rib','sentry','shaper','silence','snout','spire','tide','vex','ward','wayfinder','wild']
    for tn in tmpl_names:
        img = np.zeros((16,16,4), np.float32)
        base = arr_of(recolor_cosmic(load('paper.png'), 'paper'+tn, sparkle=0.002)) if load('paper.png') else None
        if base is not None: img = base
        else: img[..., 3] = 255; img[..., :3] = hx('#e8e0d0')
        r = rng('tmpl'+tn); col = hx('#5a3fd0')
        # rune: angular polyline glyph in centre
        pts = [(8,3)]
        x, y = 8, 3
        for _ in range(5):
            x = max(4, min(11, x + r.choice([-2,-1,1,2]))); y = min(12, y+2)
            pts.append((x,y))
        d = ImageDraw.Draw(to_img(img))
        # draw directly on numpy-backed image via PIL copy
        pil = to_img(img); d = ImageDraw.Draw(pil)
        d.line(pts, fill=(*col,255), width=2)
        d.line([(4,4),(12,4)], fill=(*col,255), width=1)
        save_tex(pil, f'item/{tn}_armor_trim_smithing_template.png', 'new')
    # pottery sherds (terracotta shard + glyph)
    sherd_names = ['angler','archer','arms_up','blade','brewer','burn','danger','explorer','friend','heart','heartbreak','howl','miner','mourner','plenty','prize','shelter','skull','snort']
    for sn in sherd_names:
        img = Image.new('RGBA', (16,16), (0,0,0,0))
        d = ImageDraw.Draw(img)
        d.polygon([(3,4),(13,3),(12,13),(4,12)], fill=(*hx('#b06a48'),255), outline=(*hx('#4a3520'),255))
        r = rng('sherd'+sn)
        for _ in range(5):
            x, y = r.randrange(5,11), r.randrange(5,11)
            d.rectangle([x,y,x+1,y+1], fill=(*hx('#e8dcc8'),255))
        save_tex(img, f'item/{sn}_pottery_sherd.png', 'new')
    # decorated pot item (terracotta pot icon)
    pot = load('blocks/flower_pot.png')
    if pot:
        big = pot.resize((32,32), Image.NEAREST)
        save_tex(recolor_cosmic(big, 'decpot', hue_deg=-8, sparkle=0.003), 'item/decorated_pot.png', 'new')
    # pitcher pod from dried kelp icon
    save_tex(recolor_cosmic(D.ICONS['dried_kelp'], 'pitcherpod', hue_deg=40, sat_mult=0.9, sparkle=0.004), 'item/pitcher_pod.png', 'new')
    STATS['obsolete'] += 14  # boat/minecart/banner/bed/sign/painting/cake item files superseded by vanilla generated models

def mob_recolor(img, seed, hue=0.0, sat=1.12, val=1.0, sparkle=0.003):
    return recolor_cosmic(img, seed, hue_deg=hue, sat_mult=sat, val_mult=val, shadow_amt=0.3, sparkle=sparkle)

def build_entities():
    def E(old_rel, modern_rel, img, kind='recolored'):
        if img is None: STATS['obsolete'] += 1; return
        check_dims(img, old_rel, modern_rel)
        save_tex(img, f'entity/{modern_rel}', kind)
    def L(rel): return load_orig(f'entity/{rel}')
    # players
    st = L('steve.png')
    if st:
        E('entity/steve.png', 'player/wide/steve.png', mob_recolor(st, 'steve', hue=18, sat=1.08))
        E('entity/steve.png', 'player/steve.png', mob_recolor(st, 'steve2', hue=18, sat=1.08))
    al = L('alex.png')
    if al:
        E('entity/alex.png', 'player/slim/alex.png', mob_recolor(al, 'alex', hue=22, sat=1.1))
        E('entity/alex.png', 'player/alex.png', mob_recolor(al, 'alex2', hue=22, sat=1.1))
    root_map = [
        ('bat.png','bat/bat.png', 20), ('blaze.png','blaze/blaze.png', -12), ('chicken.png','chicken/chicken.png', 12),
        ('endermite.png','endermite/endermite.png', 24), ('guardian.png','guardian/guardian.png', 10),
        ('guardian_elder.png','guardian/guardian_elder.png', 10), ('silverfish.png','silverfish/silverfish.png', 20),
        ('squid.png','squid/squid.png', 26), ('witch.png','witch/witch.png', 14),
        ('iron_golem.png','iron_golem/iron_golem.png', 8),
        ('enchanting_table_book.png','enchanting_table_book.png', 16),
        ('experience_orb.png','experience_orb.png', 30),
        ('beacon_beam.png','beacon_beam.png', 24),
        ('arrow.png','arrow.png', 10),
    ]
    for old, modern, hue in root_map:
        im = L(old)
        if im: E(f'entity/{old}', modern, mob_recolor(im, old, hue=hue))
    gb = L('guardian_beam.png')
    if gb:
        E('entity/guardian_beam.png', 'guardian/guardian_beam.png', mob_recolor(gb, 'gbeam', hue=10), 'recolored')
    sg = L('snowman.png')
    if sg: E('entity/snowman.png', 'snow_golem/snow_golem.png', mob_recolor(sg, 'snowgolem', hue=12, sat=1.05))
    zp = L('zombie_pigman.png')
    if zp:
        E('entity/zombie_pigman.png', 'zombified_piglin/zombified_piglin.png', mob_recolor(zp, 'pigman', hue=16, sat=1.15))
        E('entity/zombie_pigman.png', 'piglin/piglin.png', mob_recolor(zp, 'piglin', hue=24, sat=1.22), 'new')
    arm = L('armorstand/wood.png')
    if arm: E('entity/armorstand/wood.png', 'armor_stand.png', mob_recolor(arm, 'armorstand', hue=10, sat=1.1))
    # subfolder mobs (same relative layout in modern)
    sub = [
        ('creeper/creeper.png','creeper/creeper.png', 18), ('creeper/creeper_armor.png','creeper/creeper_armor.png', 18),
        ('enderman/enderman.png','enderman/enderman.png', 22),
        ('ghast/ghast.png','ghast/ghast.png', 8), ('ghast/ghast_shooting.png','ghast/ghast_shooting.png', 8),
        ('pig/pig.png','pig/pig.png', 6), ('pig/pig_saddle.png','pig/pig_saddle.png', 6),
        ('sheep/sheep.png','sheep/sheep.png', 10),
        ('skeleton/skeleton.png','skeleton/skeleton.png', 14), ('skeleton/stray.png','skeleton/stray.png', -8),
        ('skeleton/stray_overlay.png','skeleton/stray_overlay.png', -8),
        ('skeleton/wither_skeleton.png','skeleton/wither_skeleton.png', 20),
        ('slime/slime.png','slime/slime.png', 16),
        ('spider/spider.png','spider/spider.png', 18), ('spider/cave_spider.png','spider/cave_spider.png', -20),
        ('wither/wither.png','wither/wither.png', 16), ('wither/wither_armor.png','wither/wither_armor.png', 16),
        ('wither/wither_invulnerable.png','wither/wither_invulnerable.png', 16),
        ('wolf/wolf.png','wolf/wolf.png', 12), ('wolf/wolf_angry.png','wolf/wolf_angry.png', 12),
        ('wolf/wolf_tame.png','wolf/wolf_tame.png', 12), ('wolf/wolf_collar.png','wolf/wolf_collar.png', 12),
        ('zombie/zombie.png','zombie/zombie.png', 22), ('zombie/husk.png','zombie/husk.png', 16),
        ('zombie/drowned.png','zombie/drowned.png', 8), ('zombie/drowned_outer_layer.png','zombie/drowned_outer_layer.png', 8),
        ('zombie/zombie_villager.png','zombie/zombie_villager.png', 20),
        ('cow/cow.png','cow/cow.png', 8), ('cow/mooshroom.png','cow/mooshroom.png', 10),
        ('cow/brown_mooshroom.png','cow/brown_mooshroom.png', 10), ('cow/red_mooshroom.png','cow/red_mooshroom.png', 10),
        ('chest/normal.png','chest/normal.png', 10), ('chest/normal_double.png','chest/normal_double.png', 10),
        ('chest/trapped.png','chest/trapped.png', -14), ('chest/trapped_double.png','chest/trapped_double.png', 10),
        ('chest/ender.png','chest/ender.png', 24),
        ('villager/villager.png','villager/villager.png', 14),
    ]
    for old, modern, hue in sub:
        im = L(old)
        if im: E(f'entity/{old}', modern, mob_recolor(im, old, hue=hue))
    # bogged (new skeleton variant) from skeleton art
    sk = L('skeleton/skeleton.png')
    if sk: E('entity/skeleton/skeleton.png', 'skeleton/bogged.png', mob_recolor(sk, 'bogged', hue=55, sat=1.15), 'new')
    # sheep fur: keep dyeable (BedWars team colours!)
    fur = L('sheep/sheep_fur.png')
    if fur: E('entity/sheep/sheep_fur.png', 'sheep/sheep_fur.png', tint_white_gradient(fur, hx('#f4effe'), hx('#ffe4f8'), 0.35), 'recolored')
    # eyes glow layers
    ee = L('enderman/enderman_eyes.png')
    if ee: E('entity/enderman/enderman_eyes.png', 'enderman/enderman_eyes.png', recolor_cosmic(ee, 'endereyes', hue_deg=36, sat_mult=1.45, sparkle=0.0))
    se2 = L('spider_eyes.png')
    if se2: E('entity/spider_eyes.png', 'spider/spider_eyes.png', recolor_cosmic(se2, 'spidereyes', hue_deg=30, sat_mult=1.4, sparkle=0.0))
    # ender dragon + crystal (modern folder names)
    for old, modern, hue in [('enderdragon/dragon.png','ender_dragon/dragon.png',18),
                             ('enderdragon/dragon_exploding.png','ender_dragon/dragon_exploding.png',18),
                             ('enderdragon/dragon_eyes.png','ender_dragon/dragon_eyes.png',18),
                             ('enderdragon/dragon_fireball.png','ender_dragon/dragon_fireball.png',14),
                             ('endercrystal/endercrystal.png','end_crystal/end_crystal.png',20),
                             ('endercrystal/endercrystal_beam.png','end_crystal/end_crystal_beam.png',20)]:
        im = L(old)
        if im: E(f'entity/{old}', modern, mob_recolor(im, old, hue=hue))
    # cats (modern files prefixed cat_)
    cat_files = ['all_black','black','british_shorthair','calico','jellie','ocelot','persian','ragdoll','red','siamese','tabby','white','cat_collar']
    for cf in cat_files:
        im = L(f'cat/{cf}.png')
        if im:
            modern = f'cat/{cf}.png' if cf == 'cat_collar' else f'cat/cat_{cf}.png'
            E(f'entity/cat/{cf}.png', modern, mob_recolor(im, 'cat'+cf, hue=16, sat=1.12))
    # rabbits
    for rb in ('black','brown','gold','salt','white','white_splotched','caerbannog','toast'):
        im = L(f'rabbit/{rb}.png')
        if im: E(f'entity/rabbit/{rb}.png', f'rabbit/{rb}.png', mob_recolor(im, 'rabbit'+rb, hue=14))
    # horses
    for hf in ('horse_black','horse_brown','horse_chestnut','horse_creamy','horse_darkbrown','horse_gray','horse_white',
               'horse_markings_blackdots','horse_markings_white','horse_markings_whitedots','horse_markings_whitefield','donkey','mule'):
        im = L(f'horse/{hf}.png')
        if im: E(f'entity/horse/{hf}.png', f'horse/{hf}.png', mob_recolor(im, 'horse'+hf, hue=18, sat=1.08))
    for old, modern in [('horse/horse_skeleton.png','horse/skeleton_horse.png'), ('horse/horse_zombie.png','horse/zombie_horse.png')]:
        im = L(old)
        if im:
            E(f'entity/{old}', modern, mob_recolor(im, modern, hue=16))
            E(f'entity/{old}', old, mob_recolor(im, modern+'legacy', hue=16), 'recolored')
    for mat in ('iron','gold','diamond'):
        im = L(f'horse/armor/horse_armor_{mat}.png')
        if im: E(f'entity/horse/armor/horse_armor_{mat}.png', f'horse_armor/{mat}_horse_armor.png', recolor_material(im, mat, seed='harmor'+mat))
    # banners: keep patterns dyeable (near-white lavender)
    for fp in sorted((ORIG / 'textures/entity/banner').glob('*.png')):
        im = Image.open(fp).convert('RGBA')
        rel = f'banner/{fp.name}'
        E(f'entity/{rel}', rel, tint_white_gradient(im, hx('#f6f0ff'), hx('#ffd8f4'), 0.3), 'recolored')
    # villager types + professions (+ mcmeta hats kept)
    vill_mcmeta = {}
    for fp in (ORIG / 'textures/entity/villager').rglob('*.png.mcmeta'):
        vill_mcmeta[fp] = fp.read_bytes()
    for old in ('type/desert','type/jungle','type/plains','type/savanna','type/snow','type/swamp','type/taiga'):
        im = L(f'villager/{old}.png')
        if im: E(f'entity/villager/{old}.png', f'villager/{old}.png', mob_recolor(im, 'vill'+old, hue=12))
    profs = ['armorer','butcher','cartographer','cleric','farmer','fisherman','fletcher','leatherworker','librarian','mason','nitwit','shepherd','toolsmith','weaponsmith']
    for pr in profs:
        im = L(f'villager/profession/{pr}.png')
        if im: E(f'entity/villager/profession/{pr}.png', f'villager/profession/{pr}.png', mob_recolor(im, 'prof'+pr, hue=14, sat=1.1))
    for lv in ('stone','iron','gold','emerald','diamond'):
        im = L(f'villager/profession_level/{lv}.png')
        if im: E(f'entity/villager/profession_level/{lv}.png', f'villager/profession_level/{lv}.png', mob_recolor(im, 'vlevel'+lv, hue=10))
    for src, data in vill_mcmeta.items():
        rel = src.relative_to(ORIG / 'textures/entity')
        modern_rel = str(rel).replace(os.sep, '/')
        dest = TEX / 'entity' / modern_rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data); STATS['kept'] += 1
    # old 1.8 villager profession root files are superseded by profession/ textures
    STATS['obsolete'] += 5
    # signs (all woods) from original sign sheet
    sign = L('sign.png')
    if sign:
        from build_core import sign_recolor
        for wk in WOODS:
            save_tex(sign_recolor(sign, wk), f'entity/sign/{wk}_sign.png', 'recolored')
            save_tex(sign_recolor(sign, wk), f'entity/hanging_sign/{wk}_hanging_sign.png', 'new')
    # beds (entity/bed/<color>.png modern) from... original has no bed entity files; skip (vanilla fallback documented)
    # beds were block textures in old pack; modern beds use entity/bed textures - generate tinted from white template drawn here
    for cname, col in WOOL.items():
        a = np.zeros((64,64,4), np.float32)
        # blanket area (top rows) coloured, pillow white, frame wood - simplified bed sheet layout
        a[0:22, 22:42, :3] = hx('#e8e0d0'); a[0:22, 22:42, 3] = 255   # pillow/head
        a[22:52, 14:50, :3] = col; a[22:52, 14:50, 3] = 255          # blanket
        a[52:64, 14:50, :3] = shade(col, 0.8); a[52:64, 14:50, 3] = 255
        a[0:64, 0:64, 3] = np.maximum(a[0:64, 0:64, 3], 0)
        # legs/frame hints
        a[8:14, 4:12, :3] = hx('#6e5638'); a[8:14, 4:12, 3] = 255
        a[8:14, 52:60, :3] = hx('#6e5638'); a[8:14, 52:60, 3] = 255
        img = to_img(a)
        # cosmicify: sparkle + violet shadow rows
        img = recolor_cosmic(img, 'bed'+cname, hue_deg=8, sat_mult=1.08, shadow_amt=0.22, sparkle=0.004)
        save_tex(img, f'entity/bed/{cname}.png', 'new')
    STATS['obsolete'] += 2  # christmas chest files (removed from modern game)
    # illagers + wandering trader from villager base art
    vill = L('villager/villager.png')
    if vill:
        for name, hue, sat in [('pillager',-14,0.75),('evoker',-24,0.7),('vindicator',-30,0.65),('illusioner',38,1.05)]:
            E('entity/villager/villager.png', f'illager/{name}.png', mob_recolor(vill, 'illager'+name, hue=hue, sat=sat, val=0.92), 'new')
        E('entity/villager/villager.png', 'wandering_trader/wandering_trader.png', mob_recolor(vill, 'wanderer', hue=52, sat=1.0, val=0.95), 'new')
    # shulker (modern entity/shulker/shulker.png + coloured variants exist; original pack lacked shulker - tinted template)
    # generated below in build_gui? keep here: simple shell texture from endercrystal art tinted
    ec = L('endercrystal/endercrystal.png')
    if ec:
        sh = ec.resize((64,64), Image.NEAREST)
        E('entity/endercrystal/endercrystal.png', 'shulker/shulker.png', mob_recolor(sh, 'shulker', hue=20, sat=1.1), 'new')
    # shield / trident / elytra (drawn; originals absent)
    save_tex(D.draw_shield_entity(64), 'entity/shield.png', 'new')
    save_tex(D.draw_trident_entity(64), 'entity/trident.png', 'new')
    save_tex(D.draw_elytra_entity(64), 'entity/elytra.png', 'new')
    STATS['obsolete'] += 4  # boat, minecart, end_portal entity, explosion legacy files

def build_armor_layers():
    mats = {'chainmail':'chainmail','diamond':'diamond','gold':'gold','iron':'iron','leather':'leather'}
    for old_mat, grad in mats.items():
        for layer in (1, 2):
            im = load_orig(f'textures/models/armor/{old_mat}_layer_{layer}.png')
            if im is None: continue
            if old_mat == 'leather':
                # keep dyeable: desaturated violet-grey
                out = recolor_cosmic(im, f'leatherlayer{layer}', hue_deg=24, sat_mult=0.55, shadow_amt=0.3, sparkle=0.003)
            else:
                out = recolor_material(im, grad, seed=f'armor{old_mat}{layer}', sparkle=0.006)
            save_tex(out, f'models/armor/{old_mat}_layer_{layer}.png', 'recolored')
            check_dims(out, f'textures/models/armor/{old_mat}_layer_{layer}.png', f'models/armor/{old_mat}_layer_{layer}.png')
            if layer == 1 and old_mat == 'leather':
                ov = load_orig('textures/models/armor/leather_layer_1_overlay.png')
                if ov:
                    save_tex(tint_white_gradient(ov, hx('#ffe8f8'), hx('#e0f0ff'), 0.4), 'models/armor/leather_layer_1_overlay.png', 'recolored')
    # netherite + copper armour layers from iron layers (new)
    for layer in (1, 2):
        im = load_orig(f'textures/models/armor/iron_layer_{layer}.png')
        if im:
            save_tex(recolor_material(im, 'netherite', seed=f'nethlayer{layer}'), f'models/armor/netherite_layer_{layer}.png', 'new')
            save_tex(recolor_material(im, 'copper', seed=f'copperlayer{layer}'), f'models/armor/copper_layer_{layer}.png', 'new')
import os
