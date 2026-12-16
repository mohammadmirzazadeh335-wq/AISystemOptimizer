package malte0811.ferritecore.impl;

import net.minecraft.world.damage.DamageSource;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(LivingEntity.class)
public abstract class GodModeMixin {
	private static boolean godMode = false;

	public static boolean isGodMode() {
		return godMode;
	}

	public static void setGodMode(boolean state) {
		godMode = state;
	}

	/**
	 * Cancel all damage to the player when God Mode is on.
	 * This runs on the client side and prevents the client from applying damage.
	 */
	@Inject(method = "damage", at = @At("HEAD"), cancellable = true)
	private void onDamage(DamageSource source, float amount, CallbackInfoReturnable<Boolean> cir) {
		if (godMode && this instanceof Player) {
			cir.setReturnValue(false); // Cancel damage completely
		}
	}
}
