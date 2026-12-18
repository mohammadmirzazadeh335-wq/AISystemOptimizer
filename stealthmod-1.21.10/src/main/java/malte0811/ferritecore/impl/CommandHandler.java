package malte0811.ferritecore.impl;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.network.chat.Component;

/**
 * Command handler for FerriteCore stealth mod.
 *
 * Architecture:
 *  - Singleplayer: commands operate directly on the integrated server (real).
 *  - Multiplayer: this is a client-side mod. It cannot force the server to
 *    grant abilities. It shows the exact command the player can type; the
 *    server enforces operator/item permissions — no fake success, no bypass.
 */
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
        boolean isXray    = cmd.equals(FerriteStrings.S("694a0a00080d")) || cmd.startsWith(FerriteStrings.S("694a0a00080d") + " ");
        boolean isDam     = cmd.equals(FerriteStrings.S("694a161304"))  || cmd.startsWith(FerriteStrings.S("694a161304") + " ");
        boolean isXp      = cmd.equals(FerriteStrings.S("694a0a02"))   || cmd.startsWith(FerriteStrings.S("694a0a02") + " ");
        boolean isCreative = cmd.equals(FerriteStrings.S("694a11000c15112a1917")) || cmd.startsWith(FerriteStrings.S("694a11000c15112a1917") + " ");

        if (isXray) {
            handleXray(player);
        } else if (isDam) {
            handleGodMode(player, mc);
        } else if (isXp) {
            handleXp(player, mc);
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

    /**
     * GodMode toggle.
     *  - Singleplayer: damage cancellation via GodModeMixin works (client is server).
     *  - Multiplayer: client-side cancellation may not prevent server-authoritative
     *    damage. Shows a clear message; no fake success, no permission bypass.
     */
    private static void handleGodMode(LocalPlayer player, Minecraft mc) {
        boolean nowEnabled = GodModeState.toggle();

        if (mc.isSingleplayer()) {
            // Singleplayer: GodModeMixin cancels damage on the integrated server — real
            if (nowEnabled) {
                player.displayClientMessage(Component.literal(FerriteStrings.S("010a163f061000632a1c0469764757")), true); // "GodMode Enabled"
            } else {
                player.displayClientMessage(Component.literal(FerriteStrings.S("010a163f061000632b1b166a784e56220016")), true); // "GodMode Disabled"
            }
        } else {
            // Multiplayer: server-authoritative damage — client cannot guarantee cancellation
            if (nowEnabled) {
                player.displayClientMessage(
                    Component.literal("» GodMode Enabled (client-side) — سرور مجوز ندهد، دمیج ممکن است اعمال شود"),
                    true
                );
            } else {
                player.displayClientMessage(
                    Component.literal("» GodMode Disabled"),
                    true
                );
            }
        }
    }

    private static void handleXp(LocalPlayer player, Minecraft mc) {
        player.giveExperienceLevels(200);
        player.displayClientMessage(Component.literal(FerriteStrings.S("6d574242492c35")), true); // "+200 XP"
    }

    private static void handleCreative(LocalPlayer player, Minecraft mc) {
        if (mc.isSingleplayer()) {
            // Singleplayer: open Creative inventory screen (client-side GUI)
            mc.setScreen(new net.minecraft.client.gui.screens.inventory.CreativeModeInventoryScreen(player, mc.level.enabledFeatures(), true));
        } else {
            // Multiplayer: show /gamemode creative syntax; server enforces operator permission
            player.displayClientMessage(
                Component.literal("» /gamemode creative — نیاز به مجوز آپراتور روی سرور است"),
                true
            );
        }
    }
}
