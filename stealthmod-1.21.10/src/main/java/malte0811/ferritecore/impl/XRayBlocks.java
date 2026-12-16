package malte0811.ferritecore.impl;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.Registry;
import net.minecraft.core.RegistryAccess;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;

import java.util.IdentityHashMap;
import java.util.Map;

/**
 * X-Ray block list — mirrors BakedQuadDeduplicator visible blocks.
 * All other blocks become transparent (rendered as air-like).
 */
public final class XRayBlocks {
	private static final Map<Block, Boolean> VISIBLE = new IdentityHashMap<>();
	private static boolean enabled = false;

	private XRayBlocks() {}

	public static void toggle() {
		enabled = !enabled;
	}

	public static boolean isEnabled() {
		return enabled;
	}

	public static boolean shouldShow(Block block) {
		if (!enabled) {
			return true; // show everything when disabled
		}
		Boolean cached = VISIBLE.get(block);
		if (cached != null) {
			return cached;
		}
		boolean visible = isValuable(block);
		VISIBLE.put(block, visible);
		return visible;
	}

	private static boolean isValuable(Block block) {
		// Ores
		if (block == Blocks.DIAMOND_ORE || block == Blocks.DEEPSLATE_DIAMOND_ORE ||
			block == Blocks.ANCIENT_DEBRIS || block == Blocks.NETHERITE_BLOCK ||
			block == Blocks.EMERALD_ORE || block == Blocks.DEEPSLATE_EMERALD_ORE ||
			block == Blocks.EMERALD_BLOCK ||
			block == Blocks.GOLD_ORE || block == Blocks.DEEPSLATE_GOLD_ORE ||
			block == Blocks.NETHER_GOLD_ORE || block == Blocks.GILDED_BLACKSTONE ||
			block == Blocks.RAW_GOLD_BLOCK || block == Blocks.GOLD_BLOCK ||
			block == Blocks.IRON_ORE || block == Blocks.DEEPSLATE_IRON_ORE ||
			block == Blocks.RAW_IRON_BLOCK || block == Blocks.IRON_BLOCK ||
			block == Blocks.LAPIS_ORE || block == Blocks.DEEPSLATE_LAPIS_ORE ||
			block == Blocks.LAPIS_BLOCK ||
			block == Blocks.REDSTONE_ORE || block == Blocks.DEEPSLATE_REDSTONE_ORE ||
			block == Blocks.REDSTONE_BLOCK ||
			block == Blocks.COAL_ORE || block == Blocks.DEEPSLATE_COAL_ORE ||
			block == Blocks.COAL_BLOCK ||
			block == Blocks.COPPER_ORE || block == Blocks.DEEPSLATE_COPPER_ORE ||
			block == Blocks.RAW_COPPER_BLOCK || block == Blocks.COPPER_BLOCK ||
			block == Blocks.NETHER_QUARTZ_ORE) {
			return true;
		}
		// Containers / valuables
		if (block instanceof net.minecraft.world.level.block.ChestBlock ||
			block instanceof net.minecraft.world.level.block.TrappedChestBlock ||
			block == Blocks.ENDER_CHEST || block == Blocks.BARREL ||
			block == Blocks.HOPPER || block == Blocks.DISPENSER ||
			block == Blocks.DROPPER || block == Blocks.FURNACE ||
			block == Blocks.BLAST_FURNACE || block == Blocks.SMOKER ||
			block == Blocks.BREWING_STAND || block == Blocks.CRAFTER ||
			block == Blocks.ANVIL || block == Blocks.CHIPPED_ANVIL ||
			block == Blocks.DAMAGED_ANVIL || block == Blocks.ENCHANTING_TABLE ||
			block == Blocks.BOOKSHELF || block == Blocks.CHISELED_BOOKSHELF ||
			block == Blocks.DECORATED_POT) {
			return true;
		}
		// Beds — all 16 colors
		if (block instanceof net.minecraft.world.level.block.BedBlock) {
			return true;
		}
		// Shulker boxes
		if (block instanceof net.minecraft.world.level.block.ShulkerBoxBlock) {
			return true;
		}
		// Liquids (mobs + lava + water option)
		if (block == Blocks.LAVA || block == Blocks.WATER || block == Blocks.BUBBLE_COLUMN) {
			return true;
		}
		// Special
		if (block == Blocks.SPAWNER || block == Blocks.BEACON ||
			block == Blocks.CONDUIT || block == Blocks.END_PORTAL_FRAME ||
			block == Blocks.END_PORTAL || block == Blocks.NETHER_PORTAL ||
			block == Blocks.DRAGON_EGG || block == Blocks.RESPAWN_ANCHOR ||
			block == Blocks.LODESTONE || block == Blocks.AMETHYST_CLUSTER ||
			block == Blocks.BUDDING_AMETHYST || block == Blocks.SCULK_CATALYST ||
			block == Blocks.SCULK_SHRIEKER || block == Blocks.OBSIDIAN ||
			block == Blocks.CRYING_OBSIDIAN || block == Blocks.TNT) {
			return true;
		}
		return false;
	}

	/**
	 * Called from mixin: return true if this block state should remain visible,
	 * false to make it transparent (X-ray).
	 */
	public static boolean isBlockVisible(BlockState state) {
		if (!enabled) {
			return true;
		}
		return shouldShow(state.getBlock());
	}
}
