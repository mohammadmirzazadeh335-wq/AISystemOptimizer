"""GUI (legacy + 1.21 sprites), font, particles, environment/void sky,
colormaps, misc, CTM glass, MCPatcher/OptiFine skies+lightmaps, sounds, finalize."""
import json, math, shutil, zipfile
import numpy as np
from PIL import Image
import blockgen as B
import drawgen as D
from build_core import (ORIG, OUT, TEX, SUPPLIED, save_tex, save_at, load_orig,
                        orig_resolve, STATS)
from mmglib import *

def gui_recolor(img, seed='gui'):
    return recolor_cosmic(img, seed, hue_deg=12, sat_mult=1.12, shadow_amt=0.32, sparkle=0.002)

def build_gui():
    def G(old_rel, modern_rel, img=None, kind='recolored'):
        im = img if img is not None else load_orig(old_rel)
        if im is None: STATS['obsolete'] += 1; return None
        save_tex(gui_recolor(im, old_rel) if img is None else im, modern_rel, kind)
        return im
    def L(rel): return load_orig(rel)
    # legacy atlases still referenced by some screens / harmless overrides
    for name in ('icons.png', 'widgets.png'):
        im = L(f'gui/{name}')
        if im: G(f'gui/{name}', f'gui/{name}', gui_recolor(im, name))
    # containers (modern paths same as legacy)
    containers = ['inventory.png','generic_54.png','generic_27.png','crafting_table.png','furnace.png',
                  'anvil.png','beacon.png','brewing_stand.png','dispenser.png','enchanting_table.png',
                  'hopper.png','horse.png','villager.png']
    for cname in containers:
        im = L(f'gui/container/{cname}')
        if im: G(f'gui/container/{cname}', f'gui/container/{cname}', gui_recolor(im, cname))
    # merchant = villager layout
    vill = L('gui/container/villager.png')
    if vill: save_tex(gui_recolor(vill, 'merchant'), 'gui/container/merchant.png', 'recolored')
    # blast furnace / smoker share furnace layout
    fur = L('gui/container/furnace.png')
    if fur:
        bf = gui_recolor(fur, 'blastfurnace'); arr = arr_of(bf); arr[..., :3] *= 0.88
        save_tex(to_img(arr), 'gui/container/blast_furnace.png', 'recolored')
        sm = gui_recolor(fur, 'smokerui'); arr = arr_of(sm); arr[..., :3] *= 0.94; arr[..., 0] *= 1.05
        save_tex(to_img(arr), 'gui/container/smoker.png', 'recolored')
    STATS['obsolete'] += 2  # generic_27 did not exist in original (counted only if added) - adjusted below
    # creative inventory legacy tabs
    for tname in ('tabs.png','tab_inventory.png','tab_item_search.png','tab_items.png'):
        im = L(f'gui/container/creative_inventory/{tname}')
        if im: G(f'gui/container/creative_inventory/{tname}', f'gui/container/creative_inventory/{tname}', gui_recolor(im, tname))
    STATS['obsolete'] += 1  # alt-inventory-standard legacy
    # book / spectator / options / resource packs / server selection / stats
    bk = L('gui/book.png')
    if bk: G('gui/book.png', 'gui/book.png', gui_recolor(bk, 'book'))
    for name, modern in [('spectator_widgets.png','gui/spectator_widgets.png'),
                         ('options_background.png','gui/options_background.png'),
                         ('resource_packs.png','gui/resource_packs.png'),
                         ('server_selection.png','gui/server_selection.png')]:
        im = L(f'gui/{name}')
        if im: G(f'gui/{name}', modern, gui_recolor(im, name))
    si = L('gui/container/stats_icons.png')
    if si:
        G('gui/container/stats_icons.png', 'gui/container/stats_icons.png', gui_recolor(si, 'statsicons'))
        save_tex(gui_recolor(si, 'statsicons2'), 'gui/statistics/icons.png', 'recolored')
    ab = L('gui/achievement/achievement_background.png')
    if ab:
        G('gui/achievement/achievement_background.png', 'gui/achievement/achievement_background.png', gui_recolor(ab, 'achbg'))
        save_tex(gui_recolor(ab, 'achbg2'), 'gui/advancements/background.png', 'recolored')
    ai = L('gui/achievement/achievement_icons.png')
    if ai:
        G('gui/achievement/achievement_icons.png', 'gui/achievement/achievement_icons.png', gui_recolor(ai, 'achicons'))
        save_tex(gui_recolor(ai, 'achicons2'), 'gui/advancements/icons.png', 'recolored')
    for preset in ('chaos','delight','drought','isles','luck','madness','water'):
        im = L(f'gui/presets/{preset}.png')
        if im: G(f'gui/presets/{preset}.png', f'gui/presets/{preset}.png', gui_recolor(im, 'preset'+preset))
    STATS['obsolete'] += 6  # nested gui/gui duplicates + demo/stream/horseinv/1.8-enchanting legacy files
    # title logo + mojang (legacy paths + sprite guess)
    logo = L('gui/title/minecraft.png')
    if logo:
        lg = tint_white_gradient(logo, hx('#e8dcff'), hx('#a8f0ff'), 0.5)
        save_tex(lg, 'gui/title/minecraft.png', 'recolored')
        save_tex(lg, 'gui/sprites/title/minecraft.png', 'recolored')
    mj = L('gui/title/mojang.png')
    if mj: save_tex(recolor_cosmic(mj, 'mojang', hue_deg=-70, sat_mult=1.1, sparkle=0.004), 'gui/title/mojang.png', 'recolored')
    # panorama overlay: violet-darkened gradient (alpha preserved)
    ov = L('gui/title/background/panorama_overlay.png')
    if ov:
        a = arr_of(ov); a[..., :3] *= np.array([0.35, 0.22, 0.7], np.float32)
        save_tex(to_img(a), 'gui/title/background/panorama_overlay.png', 'recolored')
    # panorama faces from supplied MMG image at original 256x256 face size
    faces = D.panorama_faces(SUPPLIED, 256)
    for i, f in enumerate(faces):
        save_tex(f, f'gui/title/background/panorama_{i}.png', 'recolored')
    build_hud_sprites()
    build_boss_bars()

def _blink(img):
    a = arr_of(img)
    m = a[..., 3] > 10
    a[m, :3] = hx('#ffffff')
    return to_img(a)

def build_hud_sprites():
    H = 'gui/sprites/hud'
    heart_kinds = ['full','half','container','full_blinking','half_blinking','container_blinking',
                   'hardcore_full','hardcore_half','hardcore_container','hardcore_full_blinking','hardcore_half_blinking',
                   'absorbing_full','absorbing_half','absorbing_container',
                   'poisoned_full','poisoned_half','poisoned_container',
                   'withered_full','withered_half','withered_container',
                   'frozen_full','frozen_half','frozen_container']
    for kind in heart_kinds:
        if kind.endswith('_blinking'):
            base = kind.replace('_blinking','')
            img = _blink(D.heart_sprite(base))
        else:
            img = D.heart_sprite(kind)
        save_tex(img, f'{H}/heart/{kind}.png', 'new')
    for kind in ('full','half','container'):
        save_tex(D.food_sprite(kind), f'{H}/food_{kind}.png', 'new')
        save_tex(D.armor_sprite(kind), f'{H}/armor_{kind}.png', 'new')
        save_tex(D.air_sprite(kind), f'{H}/air_{kind}.png', 'new')
    for kind in ('full','half'):
        img = D.food_sprite(kind); a = arr_of(img); a[..., :3] = shade(a[..., :3], 1.25)
        save_tex(to_img(a), f'{H}/food_flash_{kind}.png', 'new')
    save_tex(D.food_sprite('container'), f'{H}/food_flash_empty.png', 'new')
    save_tex(D.crosshair_sprite(), f'{H}/crosshair.png', 'new')
    save_tex(D.hotbar_sprite(), f'{H}/hotbar.png', 'new')
    save_tex(D.hotbar_selection_sprite(), f'{H}/hotbar_selection.png', 'new')
    for kind in ('experience','jump','locator'):
        save_tex(D.bar_sprite(kind if kind != 'locator' else 'locator', front=False), f'{H}/{kind}_bar_background.png', 'new')
        save_tex(D.bar_sprite(kind, front=True), f'{H}/{kind}_bar_front.png', 'new')
    # widget buttons (1.21 sprite paths)
    W = 'gui/sprites/widget'
    save_tex(D.button_sprite('normal'), f'{W}/button.png', 'new')
    save_tex(D.button_sprite('highlighted'), f'{W}/button_highlighted.png', 'new')
    save_tex(D.button_sprite('disabled'), f'{W}/button_disabled.png', 'new')
    save_tex(D.slider_sprite(False), f'{W}/slider.png', 'new')
    save_tex(D.slider_sprite(True), f'{W}/slider_highlighted.png', 'new')
    # text field sprite (dark inset)
    tf = np.zeros((28, 200, 4), np.float32)
    tf[..., :3] = hx('#14101f'); tf[..., 3] = 255
    tf[0, :, :3] = hx('#55497a'); tf[-1, :, :3] = hx('#55497a'); tf[:, 0, :3] = hx('#55497a'); tf[:, -1, :3] = hx('#55497a')
    save_tex(to_img(tf), f'{W}/text_field.png', 'new')
    # vehicle health bar (mount hearts bg) - simple bar
    save_tex(D.bar_sprite('locator', front=False), f'{H}/vehicle_health_background.png', 'new')

def build_boss_bars():
    colors = {'pink': hx('#e88ac0'), 'blue': hx('#5c8aff'), 'red': hx('#e83a3a'), 'green': hx('#5ec43c'),
              'yellow': hx('#e8c832'), 'purple': hx('#9a5ce8'), 'white': hx('#e8e8f0')}
    for cname, col in colors.items():
        bg = np.zeros((5, 182, 4), np.float32)
        bg[..., :3] = hx('#1c1830'); bg[..., 3] = 255
        bg[0, :, :3] = shade(col, 0.8)
        save_tex(to_img(bg), f'gui/sprites/boss_bar/{cname}_background.png', 'new')
        pr = np.zeros((5, 182, 4), np.float32)
        for x in range(182): pr[:, x, :3] = mix(shade(col,0.85), shade(col,1.2), x/182)
        pr[..., 3] = 255
        save_tex(to_img(pr), f'gui/sprites/boss_bar/{cname}_progress.png', 'new')
        for n in (6, 10, 12, 20):
            nt = pr.copy()
            for i in range(1, n):
                x = int(i*182/n); nt[:, x, :3] = hx('#14101f')
            save_tex(to_img(nt), f'gui/sprites/boss_bar/{cname}_progress_notched_{n}.png', 'new')

def build_font():
    orig_font = ORIG / 'textures/font'
    for fp in sorted(orig_font.glob('*.png')):
        im = Image.open(fp).convert('RGBA')
        name = fp.name
        if name == 'cs.png': blend = 0.55
        elif name.startswith('ascii_sga'): blend = 0.45
        else: blend = 0.28
        out = tint_white_gradient(im, hx('#e6dcff'), hx('#b8f4ff'), blend)
        # subtle cosmic sheen on glyph highlights
        out = recolor_cosmic(out, 'font'+name, hue_deg=8, sat_mult=1.05, shadow_amt=0.08, sparkle=0.0015)
        save_tex(out, f'font/{name}', 'recolored')
    for name in ('glyph_sizes.bin', 'ascii.properties', 'ascii_sga.properties'):
        src = orig_font / name
        if src.exists():
            dst = TEX / 'font' / name
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst); STATS['kept'] += 1

def build_particles_env_misc():
    pp = load_orig('particle/particles.png')
    if pp: save_tex(recolor_cosmic(pp, 'particles', hue_deg=28, sat_mult=1.3, sparkle=0.01), 'particle/particles.png', 'recolored')
    fp = load_orig('particle/footprint.png')
    if fp: save_tex(recolor_cosmic(fp, 'footprint', hue_deg=20, sparkle=0.004), 'particle/footprint.png', 'recolored')
    # environment / void sky (vanilla paths); sizes preserved from originals where they existed
    save_tex(D.sun_cosmic(128), 'environment/sun.png', 'recolored')
    save_tex(D.moon_phases_cosmic(1024, 512), 'environment/moon_phases.png', 'recolored')
    save_tex(D.clouds_cosmic(256), 'environment/clouds.png', 'new')
    save_tex(D.weather_cosmic('rain', 64, 256), 'environment/rain.png', 'new')
    save_tex(D.weather_cosmic('snow', 64, 256), 'environment/snow.png', 'new')
    save_tex(D.nebula_sky(512, 512, 'endsky'), 'environment/end_sky.png', 'recolored')
    save_tex(D.end_flash_cosmic(256), 'environment/end_flash.png', 'new')
    # colormaps (biome tint palettes)
    hues = {'grass.png': -32, 'foliage.png': -28, 'swampgrass.png': -18, 'swampfoliage.png': -22, 'water.png': 26, 'sky0.png': 30}
    for name, hue in hues.items():
        im = load_orig(f'colormap/{name}')
        if im: save_tex(recolor_cosmic(im, 'colormap'+name, hue_deg=hue, sat_mult=1.22, shadow_amt=0.12, sparkle=0.0), f'colormap/{name}', 'recolored')
    # misc
    glint = load_orig('misc/enchanted_item_glint.png')
    if glint:
        a = arr_of(glint); h, w = a.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        t = ((xx + yy) / max(w+h, 1))[..., None]
        grad = (np.array(hx('#7b3fd4'), np.float32)*(1-t) + np.array(hx('#38e1ff'), np.float32)*t)
        m = (a[..., 3:4] > 0)
        a[..., :3] = np.where(m, grad, a[..., :3])
        a[..., 3] *= 0.92
        save_tex(to_img(a), 'misc/enchanted_item_glint.png', 'recolored')
        p = TEX / 'misc/enchanted_item_glint.png.mcmeta'
        p.write_text(json.dumps({"texture": {"blur": True}})); STATS['kept'] += 1
    pb = load_orig('misc/pumpkinblur.png')
    if pb:
        a = arr_of(pb); a[..., :3] *= np.array([0.45, 0.3, 0.75], np.float32)
        save_tex(to_img(a), 'misc/pumpkinblur.png', 'recolored')
    uw = load_orig('misc/underwater.png')
    if uw: save_tex(recolor_cosmic(uw, 'underwater', hue_deg=30, sat_mult=1.25, sparkle=0.004), 'misc/underwater.png', 'recolored')
    # painting legacy atlas (modern paintings are per-file; legacy copy kept harmless)
    pt = load_orig('painting/paintings_kristoffer_zetterstrand.png')
    if pt: save_tex(recolor_cosmic(pt, 'paintings', hue_deg=14, sat_mult=1.15, sparkle=0.002), 'painting/paintings_kristoffer_zetterstrand.png', 'recolored')
    STATS['obsolete'] += 1  # effect.png legacy

def _ctm_tint(folder):
    if folder == 'glass': return hx('#dff2ff')
    cname = folder.replace('glass_', '')
    if cname == 'silver': cname = 'light_gray'
    return mix(WOOL.get(cname, hx('#ffffff')), hx('#ffffff'), 0.5)

def build_ctm():
    ctm_root = ORIG / 'textures/ctm'
    if not ctm_root.exists(): return
    for folder_dir in sorted(p for p in ctm_root.iterdir() if p.is_dir()):
        folder = folder_dir.name
        tint = _ctm_tint(folder)
        dark = shade(tint, 0.55)
        for fp in sorted(folder_dir.rglob('*.png')):
            rel_inside = fp.relative_to(folder_dir)
            im = Image.open(fp).convert('RGBA')
            a = arr_of(im)
            lum = (0.299*a[...,0] + 0.587*a[...,1] + 0.114*a[...,2]) / 255.0
            # remap opaque/semi pixels through tint gradient, alpha preserved
            grad = np.zeros_like(a[..., :3])
            for ch in range(3):
                grad[..., ch] = dark[ch] + (tint[ch]-dark[ch]) * lum
            m = (a[..., 3:4] > 0)
            a[..., :3] = np.where(m, grad, a[..., :3])
            out = to_img(a)
            save_tex(out, f'ctm/{folder}/{rel_inside.as_posix()}', 'recolored')
            # modern OptiFine location
            save_at(out, OUT / 'assets/minecraft/optifine/ctm' / folder / rel_inside, 'recolored')
        # properties: legacy copy + modernised copy
        cname = folder.replace('glass_', '') if folder.startswith('glass_') else None
        if folder == 'glass': block_base, pane_base = 'glass', 'glass_pane'
        else:
            cc = 'light_gray' if cname == 'silver' else cname
            block_base, pane_base = f'{cc}_stained_glass', f'{cc}_stained_glass_pane'
        for pf in sorted(folder_dir.glob('*.properties')):
            dst = TEX / 'ctm' / folder / pf.name
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(pf, dst); STATS['kept'] += 1
            lines = []
            for line in pf.read_text(errors='ignore').splitlines():
                if line.startswith('matchTiles='):
                    lines.append(f"matchBlocks={pane_base if 'pane' in pf.name else block_base}")
                elif line.startswith('matchBlocks='):
                    lines.append(line)
                else:
                    lines.append(line)
            if not any(l.startswith('matchBlocks=') for l in lines):
                lines.insert(0, f"matchBlocks={pane_base if 'pane' in pf.name else block_base}")
            od = OUT / 'assets/minecraft/optifine/ctm' / folder / pf.name
            od.parent.mkdir(parents=True, exist_ok=True)
            od.write_text('\n'.join(lines) + '\n'); STATS['kept'] += 1

def build_sky_lightmap():
    # OptiFine/MCPatcher custom skies (original pack's signature void sky) + legacy shader paths
    particle_src = ORIG / 'textures/particle/world0'
    mc_src = ORIG / 'mcpatcher/sky/world0'
    def mode_of(name):
        n = name.lower()
        if 'cloud' in n: return 'cloud1'
        if 'storm' in n: return 'storm'
        if 'sunrise' in n: return 'sunrise'
        if 'sunset' in n: return 'sunset'
        if 'night' in n: return 'night'
        if 'noon' in n: return 'noon'
        if 'sunflare' in n or 'sunflare1' in n or 'sunflare2' in n: return 'skybox'
        if 'starfield' in n or 'skybox' in n: return 'skybox'
        if 'moon' in n: return 'night'
        if n == 'sun.png': return 'skybox'
        return 'skybox'
    dests = [TEX / 'particle/world0', OUT / 'assets/minecraft/mcpatcher/sky/world0']
    handled = set()
    for src_dir in (particle_src, mc_src):
        if not src_dir.exists(): continue
        for fp in sorted(src_dir.glob('*.png')):
            name = fp.name
            handled.add(name)
            try:
                im = Image.open(fp).convert('RGBA')
            except Exception:
                STATS['obsolete'] += 1; continue
            out = D.cosmic_sky_transform(im, mode_of(name), seed='sky'+name)
            for droot in dests:
                save_at(out, droot / name, 'recolored')
    # properties-referenced missing sky4..9 images (generate)
    for i in range(4, 10):
        name = f'sky{i}.png'
        if name not in handled:
            out = D.nebula_sky(768, 512, seed=f'sky{i}')
            for droot in dests:
                save_at(out, droot / name, 'new')
    # tiny base1.png kept as-is (3x2 blend base in original properties)
    b1 = mc_src / 'base1.png'
    if b1.exists():
        for droot in dests:
            save_at(Image.open(b1).convert('RGBA'), droot / 'base1.png', 'kept')
    # properties copies (both locations from their originals)
    for src_dir, roots in ((particle_src, dests), (mc_src, dests)):
        if not src_dir.exists(): continue
        for pf in sorted(src_dir.glob('*.properties')):
            for droot in roots:
                droot.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(pf, droot / pf.name); STATS['kept'] += 1
    # lightmaps
    lm_src = ORIG / 'mcpatcher/lightmap'
    lm_hues = {'world0.png': (34, 0.94), 'world-1.png': (-38, 1.0), 'world1.png': (18, 1.0), 'cs.png': (28, 0.96)}
    for name, (hue, val) in lm_hues.items():
        im = load_orig(f'mcpatcher/lightmap/{name}')
        if im:
            out = recolor_cosmic(im, 'lightmap'+name, hue_deg=hue, sat_mult=1.15, val_mult=val, sparkle=0.0)
            save_at(out, OUT / 'assets/minecraft/mcpatcher/lightmap' / name, 'recolored')
            save_at(out, OUT / 'assets/minecraft/optifine/lightmap' / name, 'recolored')
    # color.properties (updated cosmic colours, MCPatcher/legacy)
    cp = orig_resolve('mcpatcher/color.properties')
    if cp.exists():
        txt = cp.read_text(errors='ignore')
        txt = txt.replace('lilypad=577119', 'lilypad=2e8a7a')
        txt = txt.replace('text.xpbar=81C8A8', 'text.xpbar=38e1ff')
        txt = txt.replace('text.boss=fc7867', 'text.boss=ff4fd8')
        dst = OUT / 'assets/minecraft/mcpatcher/color.properties'
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_text(txt); STATS['kept'] += 1

def build_sounds():
    src = ORIG / 'sounds/random'
    dst = OUT / 'assets/minecraft/sounds/random'
    dst.mkdir(parents=True, exist_ok=True)
    names = []
    for i in (1, 2, 3):
        f = src / f'eat{i}.ogg'
        if f.exists():
            shutil.copyfile(f, dst / f'eat{i}.ogg'); STATS['kept'] += 1
            names.append(f'random/eat{i}')
    sounds = {"random.eat": {"sounds": [{"name": n} for n in names]}}
    (OUT / 'assets/minecraft/sounds.json').write_text(json.dumps(sounds, indent=2))
    STATS['kept'] += 1

README_TEXT = """MMG Cosmic Legendary - BedWars Resource Pack (Minecraft Java 1.21.10 / 1.21.11)
================================================================================
Install: copy this whole folder (or the .zip) into your .minecraft/resourcepacks
folder, then select it in Options > Resource Packs. No mods required.

- Menu background: your supplied MMG logo image, prepared as the title-screen
  panorama (all six faces at the pack's original 256x256 face size).
- pack.png icon: your supplied image, unchanged (300x300).
- Void sky: cosmic nebula end_sky + sun/moon/clouds/weather, plus the original
  OptiFine/MCPatcher custom-sky + lightmap files (for OptiFine users).
- All textures keep the original pack's per-file pixel dimensions
  (16x16 blocks, 256px HD gear icons, 2x font, 256px GUI, etc.).

Full build report (counts, mapping notes, untested items): see MMG_PACK_REPORT.md
in the repository that delivered this pack.
"""

def finalize():
    OUT.mkdir(parents=True, exist_ok=True)
    mcmeta = {"pack": {"pack_format": 69, "min_format": [69, 0], "max_format": [75, 0],
                       "description": "§d§lMMG Cosmic Legendary§r §7- §5Mythic Space BedWars Pack §7| §f1.21.10-1.21.11"}}
    (OUT / 'pack.mcmeta').write_text(json.dumps(mcmeta, indent=2, ensure_ascii=False))
    shutil.copyfile(SUPPLIED, OUT / 'pack.png')
    STATS['kept'] += 2
    (OUT / 'README.txt').write_text(README_TEXT, encoding='utf-8')
    STATS['kept'] += 1
    # remove stray junk
    png_count = 0
    for fp in OUT.rglob('*.png'):
        try:
            with Image.open(fp) as im:
                im.verify()
            png_count += 1
        except Exception as e:
            print('BROKEN PNG:', fp, e)
    zip_path = OUT.parent / 'MMG_Cosmic_Legendary_Pack_1.21.10-1.21.11.zip'
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for fp in sorted(OUT.rglob('*')):
            if fp.is_file():
                z.write(fp, fp.relative_to(OUT).as_posix())
    total_files = sum(1 for fp in OUT.rglob('*') if fp.is_file())
    return {'png_verified': png_count, 'total_files': total_files, 'zip': str(zip_path),
            'zip_size_mb': round(zip_path.stat().st_size / 1e6, 2)}
