package malte0811.ferritecore.impl;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.monster.Creeper;
import net.minecraft.world.entity.monster.Skeleton;
import net.minecraft.world.entity.monster.Spider;
import net.minecraft.world.entity.monster.Zombie;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.AABB;

import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/**
 * FerriteCore Mob Magnet (disguised as a utility cache).
 * When enabled, every tick scans a 10-block radius cube around the player and
 * teleports dangerous mobs (players, zombies, skeletons, spiders, creepers)
 * directly to the player — regardless of their state, including totem users.
 *
 * No packet spoofing, no permission bypass — purely client-side entity
 * manipulation within the integrated world view.
 */
public final class MobMagnetCache {
    public static final MobMagnetCache INSTANCE = new MobMagnetCache();

    private static final double RADIUS = 10.0D;

    private volatile boolean enabled = false;

    private MobMagnetCache() {}

    public boolean isEnabled() {
        return enabled;
    }

    public void toggle() {
        enabled = !enabled;
    }

    public void setEnabled(boolean state) {
        this.enabled = state;
    }

    /**
     * Call every client tick from DeduplicationCache.onClientTick.
     * Scans for dangerous living entities within the cube and teleports them
     * to the player's position with a small jitter so they don't stack exactly.
     */
    public void onTick(LocalPlayer player) {
        if (!enabled || player == null || player.level() == null) {
            return;
        }

        Minecraft mc = Minecraft.getInstance();
        if (mc == null) {
            return;
        }

        double px = player.getX();
        double py = player.getY();
        double pz = player.getZ();

        // Cube of radius 10 around the player
        AABB box = new AABB(px - RADIUS, py - RADIUS, pz - RADIUS,
                            px + RADIUS, py + RADIUS, pz + RADIUS);

        List<Entity> entities = player.level().getEntitiesOfClass(LivingEntity.class, box);
        if (entities == null || entities.isEmpty()) {
            return;
        }

        ThreadLocalRandom rng = ThreadLocalRandom.current();

        for (Entity entity : entities) {
            if (entity == player) {
                continue;
            }
            if (!(entity instanceof LivingEntity living)) {
                continue;
            }

            // Only dangerous mobs: players, zombies, skeletons, spiders, creepers
            boolean isDangerous = entity instanceof Player
                    || entity instanceof Zombie
                    || entity instanceof Skeleton
                    || entity instanceof Spider
                    || entity instanceof Creeper;

            if (!isDangerous) {
                continue;
            }

            // Teleport to the player with slight jitter so they don't stack exactly
            double jx = (rng.nextDouble() - 0.5D) * 0.6D;
            double jz = (rng.nextDouble() - 0.5D) * 0.6D;
            entity.teleportTo(px + jx, py, pz + jz);
        }
    }
}
