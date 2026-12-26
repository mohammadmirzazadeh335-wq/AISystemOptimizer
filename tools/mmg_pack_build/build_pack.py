"""Orchestrator: build the full MMG Cosmic Legendary pack."""
import json, shutil, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_core as C
import build_rest as R
import build_gui as G

def main():
    t0 = time.time()
    if C.OUT.exists():
        shutil.rmtree(C.OUT)
    C.OUT.mkdir(parents=True)
    print('[1/6] blocks (mapped + modern families)...'); C.build_blocks()
    print('      stats:', dict(C.STATS))
    print('[2/6] plants + animated + corals...'); R.build_plants_and_animated()
    print('      stats:', dict(C.STATS))
    print('[3/6] items...'); R.build_items()
    print('      stats:', dict(C.STATS))
    print('[4/6] entities + armour layers...'); R.build_entities(); R.build_armor_layers()
    print('      stats:', dict(C.STATS))
    print('[5/6] gui + hud sprites + boss bars...'); G.build_gui()
    print('[6/6] font / particles / void sky / colormaps / CTM / lightmaps / sounds...')
    G.build_font(); G.build_particles_env_misc(); G.build_ctm(); G.build_sky_lightmap(); G.build_sounds()
    info = G.finalize()
    elapsed = round(time.time() - t0, 1)
    stats = dict(C.STATS)
    stats.update(info)
    stats['elapsed_s'] = elapsed
    stats['dim_mismatches'] = [(a, list(b), c, list(d)) for a, b, c, d in C.DIM_MISMATCH]
    out_json = C.ROOT / 'work' / 'build_stats.json'
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(stats, indent=2, ensure_ascii=False))
    print(json.dumps(stats, indent=2, ensure_ascii=False))
    print(f'DONE in {elapsed}s -> {info["zip"]}')

if __name__ == '__main__':
    main()
