package dev.bowbot;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandManager;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.HudRenderCallback;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;
import org.lwjgl.glfw.GLFW;

/**
 * Client entrypoint: registers the {@code /bowbot} client command, the
 * {@code B} toggle key and the on-screen status HUD.
 */
public class BowBotClient implements ClientModInitializer {

	public static BowBotConfig config;
	public static BowBotController controller;

	private static KeyBinding toggleKey;

	@Override
	public void onInitializeClient() {
		config = BowBotConfig.load();
		controller = new BowBotController(config);

		toggleKey = KeyBindingHelper.registerKeyBinding(new KeyBinding(
				"key.bowbot.toggle",
				InputUtil.Type.KEYSYM,
				GLFW.GLFW_KEY_B,
				KeyBinding.Category.create(Identifier.of("bowbot", "bowbot"))));

		ClientCommandRegistrationCallback.EVENT.register((dispatcher, registryAccess) -> {
			dispatcher.register(
					ClientCommandManager.literal("bowbot")
							.executes(context -> {
								toggle(MinecraftClient.getInstance());
								return 1;
							})
							.then(ClientCommandManager.literal("stop").executes(context -> {
								controller.stop(MinecraftClient.getInstance(), "stopped by command");
								return 1;
							}))
							.then(ClientCommandManager.literal("dump").executes(context -> {
								MinecraftClient client = MinecraftClient.getInstance();
								if (client.player == null || client.currentScreen == null) {
									if (client.player != null) {
										client.player.sendMessage(Text.of("[BowBot] No container open. Open the shop first."), false);
									}
									return 1;
								}
								String items = ShopHelper.describeShopItems(client.player.currentScreenHandler,
										client.player.getInventory());
								BowBotMod.LOGGER.info("BowBot DUMP title='{}' items={}",
										client.currentScreen.getTitle().getString(), items);
								if (client.player != null) {
									client.player.sendMessage(Text.of("[BowBot] " + items), false);
								}
								return 1;
							}))
							.then(ClientCommandManager.literal("status").executes(context -> {
								MinecraftClient client = MinecraftClient.getInstance();
								String status = controller.isRunning()
										? "running, state: " + controller.getState()
										: "not running";
								if (client.player != null) {
									client.player.sendMessage(Text.of("[BowBot] " + status
											+ ". Crafted: " + controller.bowsCrafted
											+ ", sold: " + controller.bowsSold
											+ ", cycles: " + controller.cycles + "."), false);
								}
								return 1;
							})));
		});

		ClientTickEvents.END_CLIENT_TICK.register(client -> {
			while (toggleKey.wasPressed()) {
				toggle(client);
			}
			controller.tick(client);
		});

		HudRenderCallback.EVENT.register((drawContext, tickCounter) -> {
			MinecraftClient client = MinecraftClient.getInstance();
			if (client.options.hudHidden || !controller.isRunning()) {
				return;
			}
			int x = 10;
			int y = 10;
			drawContext.drawText(client.textRenderer,
					"BowBot: " + controller.getState(), x, y, 0x55FFFF, true);
			drawContext.drawText(client.textRenderer,
					"Crafted: " + controller.bowsCrafted + "  Sold: " + controller.bowsSold
							+ "  Cycles: " + controller.cycles,
					x, y + 10, 0xFFFFFF, true);
			drawContext.drawText(client.textRenderer,
					"Press B or type /bowbot stop to stop", x, y + 20, 0xAAAAAA, true);
		});

		BowBotMod.LOGGER.info("BowBot initialized. Type /bowbot to start.");
	}

	private static void toggle(MinecraftClient client) {
		if (controller.isRunning()) {
			controller.stop(client, "stopped by key/command");
		} else {
			controller.start(client);
		}
	}
}
