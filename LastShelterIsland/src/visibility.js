// ============================================================
//  LAST SHELTER — simple line-of-sight check (sampling ray)
// ============================================================
import { terrainHeight } from './world.js';

export class Visibility {
  constructor(game) { this.game = game; }

  // Can entity at (x1,z1) see entity at (x2,z2)?
  // Returns 0..1 confidence: 0 = fully occluded, 1 = clear line of sight.
  canSee(x1, z1, x2, z2, confidence = 1.0) {
    const dx = x2 - x1, dz = z2 - z1;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 1.2) return 1.0;
    // sample points along the ray
    const steps = Math.max(2, Math.floor(dist * 0.6));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const mx = x1 + dx * t, mz = z1 + dz * t;
      // cheap occlusion: ray height vs terrain / buildings
      const rayH = 1.6; // eye height
      const ground = terrainHeight(mx, mz);
      if (ground > rayH + 0.8) return 0; // terrain blocks line of sight
    }
    // distance decay
    const cd = 1 - Math.min(1, (dist - 8) / 40);
    return clamp(confidence, 0.05, 1.0) * cd;
  }
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
