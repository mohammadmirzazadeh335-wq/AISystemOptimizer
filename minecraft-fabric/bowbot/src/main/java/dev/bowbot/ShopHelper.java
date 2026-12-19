package dev.bowbot;

import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.screen.ScreenHandler;
import net.minecraft.screen.slot.Slot;

/**
 * Helpers to find things inside the server shop GUI.
 *
 * <p>Nothing here depends on fixed slot numbers: categories are found by
 * their (Persian) display name, shop items by their item type, and the
 * quantity-GUI buttons by item type / name. That keeps the bot working even
 * if the server reorders the shop layout.
 */
public final class ShopHelper {

	private ShopHelper() {
	}

	/** True for slots that belong to the shop GUI itself (not the player inventory). */
	public static boolean isShopSlot(Slot slot, PlayerInventory playerInventory) {
		return slot.inventory != playerInventory;
	}

	/**
	 * Finds a shop category button by display name.
	 * Falls back to a short keyword so minor spelling differences still match
	 * (e.g. "دراپ هیولا" vs "درای هیولا" both contain "هیولا").
	 */
	public static int findCategorySlot(ScreenHandler handler, PlayerInventory playerInventory, String categoryName) {
		String exact = categoryName.strip();
		String keyword = keywordOf(exact);
		int fallback = -1;
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (stack.isEmpty()) {
				continue;
			}
			String name = stack.getName().getString().strip();
			if (name.equals(exact) || name.contains(exact)) {
				return i;
			}
			if (fallback < 0 && !keyword.isEmpty() && name.contains(keyword)) {
				fallback = i;
			}
		}
		return fallback;
	}

	private static String keywordOf(String categoryName) {
		if (categoryName.contains("معدن")) {
			return "معدن";
		}
		if (categoryName.contains("هیولا")) {
			return "هیولا";
		}
		return "";
	}

	/** Finds a real item (stick / string) inside the shop category page. */
	public static int findItemSlot(ScreenHandler handler, PlayerInventory playerInventory, Item item) {
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (!stack.isEmpty() && stack.getItem() == item) {
				return i;
			}
		}
		return -1;
	}

	/**
	 * Finds a "next page" button in the shop GUI, if present.
	 * Shop plugins usually use an arrow / lime wool with a name containing
	 * "بعدی" (next) in the bottom row of the container.
	 */
	public static int findNextPageSlot(ScreenHandler handler, PlayerInventory playerInventory) {
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (stack.isEmpty()) {
				continue;
			}
			String name = stack.getName().getString();
			if (name.contains("بعدی") || name.contains("Next") || name.contains("next")) {
				return i;
			}
		}
		return -1;
	}

	/**
	 * Finds the "+64" button in the quantity GUI ("خرید 1 عدد").
	 * It is a green stained-glass pane whose name contains "+64" (or, failing
	 * that, any green pane showing a stack of 64).
	 */
	public static int findPlus64Slot(ScreenHandler handler, PlayerInventory playerInventory) {
		int fallback = -1;
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (stack.isEmpty()) {
				continue;
			}
			String name = stack.getName().getString();
			if (name.contains("+64")) {
				return i;
			}
			boolean greenPane = stack.getItem() == Items.LIME_STAINED_GLASS_PANE
					|| stack.getItem() == Items.GREEN_STAINED_GLASS_PANE;
			if (greenPane && stack.getCount() == 64 && fallback < 0) {
				fallback = i;
			}
		}
		return fallback;
	}

	/** Finds the green-wool confirm button in the quantity GUI. */
	public static int findConfirmSlot(ScreenHandler handler, PlayerInventory playerInventory) {
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (!stack.isEmpty() && stack.getItem() == Items.LIME_WOOL) {
				return i;
			}
		}
		return -1;
	}

	/** True if the shop GUI contains at least one non-empty shop slot (i.e. it has loaded). */
	public static boolean hasAnyShopItem(ScreenHandler handler, PlayerInventory playerInventory) {
		for (Slot slot : handler.slots) {
			if (isShopSlot(slot, playerInventory) && !slot.getStack().isEmpty()) {
				return true;
			}
		}
		return false;
	}

	/** Total count of an item in the player's main inventory (hotbar + main). */
	public static int countInInventory(PlayerInventory inventory, Item item) {
		int total = 0;
		for (int i = 0; i < inventory.size(); i++) {
			ItemStack stack = inventory.getStack(i);
			if (!stack.isEmpty() && stack.getItem() == item) {
				total += stack.getCount();
			}
		}
		return total;
	}

	/** True if the player has at least one empty inventory slot. */
	public static boolean hasEmptySlot(PlayerInventory inventory) {
		for (int i = 0; i < inventory.size(); i++) {
			if (inventory.getStack(i).isEmpty()) {
				return true;
			}
		}
		return false;
	}
}
