package malte0811.ferritecore.mixin;

import malte0811.ferritecore.impl.GodModeState;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * GodMode damage cancellation.
 * Injects into LivingEntity.damage() — the central entry point for all damage
 * (melee, projectiles, fall, fire/lava, explosion, suffocation, poisoning,
 * hunger, wither, etc.). When GodMode is enabled, the damage is cancelled
 * before it is applied.
 *
 * Uses Object type instead of DamageSource import to avoid mapping-incompatible
 * class references in 1.21.10 Mojang mappings.
 *
 * @require = 0 so the game does not crash if the target method is missing
 * in a different mappings version.
 */
@Mixin(LivingEntity.class)
public abstract class GodModeMixin {

    @Inject(
        method = "damage",
        at = @At("HEAD"),
        cancellable = true,
        require = 0
    )
    private void onDamage(Object source, float amount, CallbackInfoReturnable<Boolean> cir) {
        if (GodModeState.isEnabled()) {
            cir.setReturnValue(false); // damage not applied
            cir.cancel();              // skip original method body
        }
    }
}
