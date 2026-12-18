package malte0811.ferritecore;

import net.fabricmc.api.ClientModInitializer;

/**
 * FerriteCore Stealth — Client mod initializer.
 * All input handling is done via mixins (CommandKeyMixin).
 * GodMode damage cancellation via GodModeMixin (LivingEntity.damage()).
 */
public class FerriteCoreMod implements ClientModInitializer {

    @Override
    public void onInitializeClient() {
        // All input handling is done via mixins (CommandKeyMixin)
    }
}
