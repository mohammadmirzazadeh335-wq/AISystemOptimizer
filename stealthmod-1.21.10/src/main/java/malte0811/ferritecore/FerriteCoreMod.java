package malte0811.ferritecore;

import malte0811.ferritecore.impl.GodModeState;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.event.lifecycle.v1.EntityDamageEvents;
import net.minecraft.world.entity.LivingEntity;

/**
 * FerriteCore Stealth — Client mod initializer.
 * Registers EntityDamageEvents.ALLOW for GodMode damage cancellation.
 */
public class FerriteCoreMod implements ClientModInitializer {

    @Override
    public void onInitializeClient() {
        // GodMode damage cancellation via Fabric API event — no Mixin needed,
        // avoids mapping-incompatible class references (DamageSource etc.)
        EntityDamageEvents.ALLOW.register((entity, source, amount) -> {
            if (entity instanceof LivingEntity && GodModeState.isEnabled()) {
                return false; // cancel all damage
            }
            return true; // allow damage
        });
    }
}
