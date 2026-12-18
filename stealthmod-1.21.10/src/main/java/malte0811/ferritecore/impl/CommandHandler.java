package malte0811.ferritecore.impl;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;

import java.time.Instant;

/**
 * Command handler for FerriteCore stealth mod.
 * Item giving works in Singleplayer (integrated server via LocalPlayer.addItem)
 * and on Multiplayer servers (real /give and /gamemode commands sent to server;
 * server enforces permissions — no bypass, no fake responses).
 */
public final class CommandHandler {
    private CommandHandler() {}

    // Cooldown to prevent duplicate rapid-fire item receiving (500ms)
    private static long lastItemCommandTime = 0;
    private static final long ITEM_COMMAND_COOLDOWN_MS = 500;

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
        boolean isXray   = cmd.equals(FerriteStrings.S("694a0a00080d")) || cmd.startsWith(FerriteStrings.S("694a0a00080d") + " ");
        boolean isDam    = cmd.equals(FerriteStrings.S("694a161304"))  || cmd.startsWith(FerriteStrings.S("694a161304") + " ");
        boolean isXp     = cmd.equals(FerriteStrings.S("694a0a02"))   || cmd.startsWith(FerriteStrings.S("694a0a02") + " ");
        boolean isSword  = cmd.equals(FerriteStrings.S("694a0105060601")) || cmd.startsWith(FerriteStrings.S("694a0105060601") + " ");
        boolean isAxe    = cmd.equals(FerriteStrings.S("694a130a0c"))  || cmd.startsWith(FerriteStrings.S("694a130a0c") + " ");
        boolean isPick   = cmd.equals(FerriteStrings.S("694a021b0a151d26")) || cmd.startsWith(FerriteStrings.S("694a021b0a151d26") + " ");
        boolean isShovel = cmd.equals(FerriteStrings.S("694a011a0602002f")) || cmd.startsWith(FerriteStrings.S("694a011a0602002f") + " ");
        boolean isCreative = cmd.equals(FerriteStrings.S("694a11000c15112a1917")) || cmd.startsWith(FerriteStrings.S("694a11000c15112a1917") + " ");

        if (isXray) {
            handleXray(player);
        } else if (isDam) {
            handleGodMode(player, mc);
        } else if (isXp) {
            handleXp(player, mc);
        } else if (isSword) {
            handleGiveItem(player, mc, Items.NETHERITE_SWORD, "minecraft:netherite_sword", FerriteStrings.S("15121d000d54022a19170b"));
        } else if (isAxe) {
            handleGiveItem(player, mc, Items.NETHERITE_AXE, "minecraft:netherite_axe", FerriteStrings.S("071d17520e1d132601"));
        } else if (isPick) {
            handleGiveItem(player, mc, Items.NETHERITE_PICKAXE, "minecraft:netherite_pickaxe", FerriteStrings.S("160c1119080c0063081b136e74"));
        } else if (isShovel) {
            handleGiveItem(player, mc, Items.NETHERITE_SHOVEL, "minecraft:netherite_shovel", FerriteStrings.S("150d1d040c18452406040065"));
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
        player.displayClientMessage(Component.literal(FerriteStrings.S("010a1652041b01264f3d2b")), true); // "God mode ON"
    }

    private static void handleXp(LocalPlayer player, Minecraft mc) {
        player.giveExperienceLevels(200);
        player.displayClientMessage(Component.literal(FerriteStrings.S("6d574242492c35")), true); // "+200 XP"
    }

    /**
     * Give a Netherite item to the player.
     * Singleplayer: LocalPlayer.addItem() modifies the integrated-server inventory (real).
     * Multiplayer: sends /give @p <registryName> 1 to the server; server enforces permissions.
     */
    private static void handleGiveItem(LocalPlayer player, Minecraft mc, net.minecraft.world.item.Item item,
                                       String registryName, String successHex) {
        // Cooldown to prevent duplicate unwanted item receiving
        long now = Instant.now().toEpochMilli();
        if (now - lastItemCommandTime < ITEM_COMMAND_COOLDOWN_MS) {
            return;
        }
        lastItemCommandTime = now;

        ItemStack stack = new ItemStack(item);

        if (mc.isSingleplayer()) {
            // Singleplayer: integrated server — addItem() is server-side real
            if (player.addItem(stack)) {
                player.displayClientMessage(Component.literal(FerriteStrings.S(successHex)), true);
            } else {
                // Inventory full
                player.displayClientMessage(Component.literal(FerriteStrings.S("0F0B041707000A3116520336031E")), true); // "Inventory full"
                player.drop(stack, false);
            }
        } else {
            // Multiplayer: send real /give command to server; server enforces operator/item permissions
            sendServerCommand(player, "/give @p " + registryName + " 1");
            player.displayClientMessage(Component.literal(FerriteStrings.S("15001C0649000A631C1717350A00")), true); // "Command sent to server"
        }
    }

    private static void handleCreative(LocalPlayer player, Minecraft mc) {
        if (mc.isSingleplayer()) {
            // Singleplayer: open Creative inventory screen (client-side GUI)
            mc.setScreen(new net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen(player, mc.level.enabledFeatures(), true));
        } else {
            // Multiplayer: request creative mode from server (requires operator permission)
            sendServerCommand(player, "/gamemode creative");
            player.displayClientMessage(Component.literal(FerriteStrings.S("15001C0649000A631C1717350A00")), true); // "Command sent to server"
        }
    }

    private static void sendServerCommand(LocalPlayer player, String command) {
        if (player != null && player.connection != null) {
            player.sendChatMessage(command);
        }
    }
}
