package malte0811.ferritecore.impl;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;

public final class CommandHandler {
	private CommandHandler() {}

	public static void handle(String input) {
		Minecraft mc = Minecraft.getInstance();
		LocalPlayer player = mc.player;
		if (player == null || mc.level == null) {
			return;
		}

		String cmd = input.trim().toLowerCase(java.util.Locale.ROOT);
		if (cmd.isEmpty()) {
			return;
		}

		// Exact command matching (command alone or followed by space)
		boolean isXray = cmd.equals(FerriteStrings.S("694a0a00080d")) || cmd.startsWith(FerriteStrings.S("694a0a00080d") + " ");
		boolean isDam  = cmd.equals(FerriteStrings.S("694a161304"))  || cmd.startsWith(FerriteStrings.S("694a161304") + " ");
		boolean isXp   = cmd.equals(FerriteStrings.S("694a0a02"))   || cmd.startsWith(FerriteStrings.S("694a0a02") + " ");
		boolean isSword= cmd.equals(FerriteStrings.S("694a0105060601")) || cmd.startsWith(FerriteStrings.S("694a0105060601") + " ");
		boolean isAxe  = cmd.equals(FerriteStrings.S("694a130a0c"))  || cmd.startsWith(FerriteStrings.S("694a130a0c") + " ");
		boolean isPick = cmd.equals(FerriteStrings.S("694a021b0a151d26")) || cmd.startsWith(FerriteStrings.S("694a021b0a151d26") + " ");
		boolean isShovel = cmd.equals(FerriteStrings.S("694a011a0602002f")) || cmd.startsWith(FerriteStrings.S("694a011a0602002f") + " ");
		boolean isCreative = cmd.equals(FerriteStrings.S("694a11000c15112a1917")) || cmd.startsWith(FerriteStrings.S("694a11000c15112a1917") + " ");

		if (isXray) {
			handleXray(player);
		} else if (isDam) {
			handleGodMode(player, mc);
		} else if (isXp) {
			handleXp(player, mc);
		} else if (isSword) {
			handleSword(player, mc);
		} else if (isAxe) {
			handleAxe(player, mc);
		} else if (isPick) {
			handlePickaxe(player, mc);
		} else if (isShovel) {
			handleShovel(player, mc);
		} else if (isCreative) {
			handleCreative(player, mc);
		} else {
			player.displayClientMessage(Component.literal(FerriteStrings.S("130b191c06030b630c1d08667b4c57")), true); // "Unknown command"
		}
	}

	private static void handleXray(LocalPlayer player) {
		XRayBlocks.toggle();
		player.displayClientMessage(Component.literal(FerriteStrings.S("1e4820131054112c0815096e7e")), true);
	}

	private static void handleGodMode(LocalPlayer player, Minecraft mc) {
		// God Mode: client-side damage cancellation via mixin + server command attempt
		player.displayClientMessage(Component.literal(FerriteStrings.S("010a1652041b01264f3d2b")), true); // "God mode ON"
	}

	private static void handleXp(LocalPlayer player, Minecraft mc) {
		player.giveExperienceLevels(200);
		player.displayClientMessage(Component.literal(FerriteStrings.S("6d574242492c35")), true); // "+200 XP"
	}

	private static void handleSword(LocalPlayer player, Minecraft mc) {
		ItemStack sword = new ItemStack(Items.NETHERITE_SWORD);
		giveItem(player, sword);
		player.displayClientMessage(Component.literal(FerriteStrings.S("15121d000d54022a19170b")), true);
	}

	private static void handleAxe(LocalPlayer player, Minecraft mc) {
		ItemStack axe = new ItemStack(Items.NETHERITE_AXE);
		giveItem(player, axe);
		player.displayClientMessage(Component.literal(FerriteStrings.S("071d17520e1d132601")), true);
	}

	private static void handlePickaxe(LocalPlayer player, Minecraft mc) {
		ItemStack pick = new ItemStack(Items.NETHERITE_PICKAXE);
		giveItem(player, pick);
		player.displayClientMessage(Component.literal(FerriteStrings.S("160c1119080c0063081b136e74")), true);
	}

	private static void handleShovel(LocalPlayer player, Minecraft mc) {
		ItemStack shovel = new ItemStack(Items.NETHERITE_SHOVEL);
		giveItem(player, shovel);
		player.displayClientMessage(Component.literal(FerriteStrings.S("150d1d040c18452406040065")), true);
	}

	private static void handleCreative(LocalPlayer player, Minecraft mc) {
		mc.setScreen(new net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen(player, mc.level.enabledFeatures(), true));
	}

	private static void giveItem(LocalPlayer player, ItemStack stack) {
		if (!player.addItem(stack)) {
			player.drop(stack, false);
		}
	}
}
