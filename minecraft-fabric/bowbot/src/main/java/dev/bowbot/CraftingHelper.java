package dev.bowbot;

import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.screen.CraftingScreenHandler;
import net.minecraft.screen.ScreenHandler;
import net.minecraft.screen.slot.Slot;

/**
 * Helpers for crafting bows inside a crafting table (3x3 grid).
 *
 * <p>Bow recipe (CraftingScreenHandler slot indices):
 * <pre>
 *   . | Stick  | String      slots:  .  2  3
 *   Stick | .  | String      slots:  4  .  6
 *   . | Stick  | String      slots:  .  8  9
 * </pre>
 * Slot 0 is the crafting output.
 */
public final class CraftingHelper {

	public static final int OUTPUT_SLOT = 0;
	public static final int[] STICK_SLOTS = {2, 4, 8};
	public static final int[] STRING_SLOTS = {3, 6, 9};

	private CraftingHelper() {
	}

	public static boolean isCraftingScreen(ScreenHandler handler) {
		return handler instanceof CraftingScreenHandler;
	}

	/** Finds a handler slot in the player's own inventory holding the given item. */
	public static int findInventorySlot(ScreenHandler handler, PlayerInventory playerInventory, Item item) {
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (slot.inventory != playerInventory) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (!stack.isEmpty() && stack.getItem() == item) {
				return i;
			}
		}
		return -1;
	}

	/** Finds an empty handler slot in the player's own inventory. */
	public static int findEmptyInventorySlot(ScreenHandler handler, PlayerInventory playerInventory) {
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (slot.inventory != playerInventory) {
				continue;
			}
			if (slot.getStack().isEmpty()) {
				return i;
			}
		}
		return -1;
	}

	/** True when the crafting output slot currently holds a bow. */
	public static boolean outputHasBow(ScreenHandler handler) {
		if (handler.slots.isEmpty()) {
			return false;
		}
		ItemStack stack = handler.slots.get(OUTPUT_SLOT).getStack();
		return !stack.isEmpty() && stack.getItem() == Items.BOW;
	}
}
