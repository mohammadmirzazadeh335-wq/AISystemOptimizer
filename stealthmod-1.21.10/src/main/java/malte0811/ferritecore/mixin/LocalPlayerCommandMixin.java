package malte0811.ferritecore.mixin;

import net.minecraft.client.player.LocalPlayer;
import net.minecraft.network.protocol.game.ServerboundCommandPacket;
import org.spongepowered.asm.mixin.Mixin;

/**
 * Exposes a public method on LocalPlayer to send a command packet to the server.
 * Used by CommandHandler for /give and /gamemode on multiplayer servers.
 * The server enforces operator/item permissions — no bypass, no fake responses.
 */
@Mixin(LocalPlayer.class)
public abstract class LocalPlayerCommandMixin {
    public void sendCommand(String command) {
        connection.send(new ServerboundCommandPacket(command, 1));
    }
}
