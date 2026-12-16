package malte0811.ferritecore.impl;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.game.ServerboundCommandPacket;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;

public final class CommandHandler {
	private CommandHandler() {}

	public static void handle(String input) {
		Minecraft mc = Minecraft.getInstance();
		LocalPlayer player = mc.player;
		if (player == null || mc.level == null || mc.getConnection() == null) {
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

	/**
	 * Send a command to the server (requires operator permissions on most servers).
	 */
	private static void sendServerCommand(Minecraft mc, String command) {
		if (mc.getConnection() != null) {
			try {
				mc.getConnection().send(new ServerboundCommandPacket(command));
			} catch (Throwable ignored) {}
		}
	}

	private static void handleXray(LocalPlayer player) {
		XRayBlocks.toggle();
		player.displayClientMessage(Component.literal(FerriteStrings.S("1e4820131054112c0815096e7e")), true);
	}

	private static void handleGodMode(LocalPlayer player, Minecraft mc) {
		GodModeMixin.setGodMode(!GodModeMixin.isGodMode());
		boolean on = GodModeMixin.isGodMode();

		// Client-side: cancel damage via mixin
		// Server-side: try to send gamemode/health commands if player has permissions
		sendServerCommand(mc, "/effect give " + player.getName().getString() + " resistance 99999 255 true");
		sendServerCommand(mc, "/effect give " + player.getName().getString() + " regeneration 99999 255 true");

		player.displayClientMessage(Component.literal(on
			? FerriteStrings.S("010a1652041b01264f3d2b")   // "God mode ON"
			: FerriteStrings.S("010a1652041b01264f3d234d")), true); // "God mode OFF"
	}

	private static void handleXp(LocalPlayer player, Minecraft mc) {
		// Client-side: give levels
		player.giveExperienceLevels(200);

		// Server-side: try to send xp command
		sendServerCommand(mc, "/xp add " + player.getName().getString() + " 200 levels");

		player.displayClientMessage(Component.literal(FerriteStrings.S("6d574242492c35")), true); // "+200 XP"
	}

	private static void handleSword(LocalPlayer player, Minecraft mc) {
		ItemStack sword = new ItemStack(Items.NETHERITE_SWORD);
		addMaxEnchants(sword);
		giveItem(player, sword, mc);
		player.displayClientMessage(Component.literal(FerriteStrings.S("15121d000d54022a19170b")), true);
	}

	private static void handleAxe(LocalPlayer player, Minecraft mc) {
		ItemStack axe = new ItemStack(Items.NETHERITE_AXE);
		addMaxEnchants(axe);
		giveItem(player, axe, mc);
		player.displayClientMessage(Component.literal(FerriteStrings.S("071d17520e1d132601")), true);
	}

	private static void handlePickaxe(LocalPlayer player, Minecraft mc) {
		ItemStack pick = new ItemStack(Items.NETHERITE_PICKAXE);
		addPickEnchants(pick);
		giveItem(player, pick, mc);
		player.displayClientMessage(Component.literal(FerriteStrings.S("160c1119080c0063081b136e74")), true);
	}

	private static void handleShovel(LocalPlayer player, Minecraft mc) {
		ItemStack shovel = new ItemStack(Items.NETHERITE_SHOVEL);
		addPickEnchants(shovel);
		giveItem(player, shovel, mc);
		player.displayClientMessage(Component.literal(FerriteStrings.S("150d1d040c18452406040065")), true);
	}

	private static void handleCreative(LocalPlayer player, Minecraft mc) {
		// Client-side: set creative mode
		player.setGameType(GameType.CREATIVE);

		// Server-side: try to send gamemode command
		sendServerCommand(mc, "/gamemode creative " + player.getName().getString());

		mc.setScreen(new net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen(player, mc.level.enabledFeatures(), true));
	}

	private static void addEnchant(ItemStack stack, String id, int level) {
		net.minecraft.nbt.CompoundTag tag = stack.getTag();
		if (tag == null) {
			tag = new net.minecraft.nbt.CompoundTag();
			stack.setTag(tag);
		}
		net.minecraft.nbt.ListTag list = tag.getList("Enchantments", 10);
		net.minecraft.nbt.CompoundTag entry = new net.minecraft.nbt.CompoundTag();
		entry.putString("id", id);
		entry.putShort("lvl", (short) level);
		list.add(entry);
		tag.put("Enchantments", list);
	}

	private static void addMaxEnchants(ItemStack stack) {
		addEnchant(stack, "minecraft:sharpness", 255);
		addEnchant(stack, "minecraft:looting", 255);
		addEnchant(stack, "minecraft:fire_aspect", 255);
		addEnchant(stack, "minecraft:unbreaking", 255);
		addEnchant(stack, "minecraft:sweeping", 255);
		addEnchant(stack, "minecraft:efficiency", 255);
	}

	private static void addPickEnchants(ItemStack stack) {
		addEnchant(stack, "minecraft:looting", 255);
		addEnchant(stack, "minecraft:unbreaking", 255);
		addEnchant(stack, "minecraft:efficiency", 255);
		addEnchant(stack, "minecraft:silk_touch", 255);
	}

	private static void giveItem(LocalPlayer player, ItemStack stack, Minecraft mc) {
		// Client-side: add to inventory
		if (!player.addItem(stack)) {
			player.drop(stack, false);
		}

		// Server-side: try to give via command
		sendServerCommand(mc, "/give " + player.getName().getString() + " " + stack.getItem().getDescriptionId().replace("item.", "minecraft:") + " 1");
	}
}
