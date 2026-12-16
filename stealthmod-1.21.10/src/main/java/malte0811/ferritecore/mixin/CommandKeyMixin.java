package malte0811.ferritecore.mixin;

import malte0811.ferritecore.impl.CommandScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import org.lwjgl.glfw.GLFW;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Screen.class)
public abstract class CommandKeyMixin {

	@Inject(
		method = "keyPressed",
		at = @At("HEAD"),
		cancellable = true,
		require = 0
	)
	private void onKeyPressed(KeyEvent event, CallbackInfoReturnable<Boolean> cir) {
		if (event == null) {
			return;
		}
		if (event.key() == GLFW.GLFW_KEY_X) {
			Minecraft mc = Minecraft.getInstance();
			if (mc != null && mc.player != null && mc.screen == null) {
				mc.setScreen(new CommandScreen());
				cir.setReturnValue(true); // consume the key event
			}
		}
	}
}
