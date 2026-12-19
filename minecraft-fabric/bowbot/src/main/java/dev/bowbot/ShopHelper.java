package dev.bowbot;

import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.screen.ScreenHandler;
import net.minecraft.screen.slot.Slot;

import java.util.ArrayList;
import java.util.List;

/**
 * Helpers to find things inside the server shop GUI.
 *
 * <p>Nothing here depends on fixed slot numbers: categories are found by
 * their (Persian) display name, shop items by their item type, and the
 * quantity-GUI buttons by item type / name. That keeps the bot working even
 * if the server reorders the shop layout.
 *
 * <p><b>Persian text is tricky.</b> Two strings can look identical on screen
 * but use different Unicode code points:
 * <ul>
 *   <li>Arabic yeh {@code ي} (U+064A) vs Persian yeh {@code ی} (U+06CC)</li>
 *   <li>Arabic kaf {@code ك} (U+0643) vs Persian kaf {@code ک} (U+06A9)</li>
 *   <li>invisible bidi marks (RLM / LRM / RLE / PDF), ZWNJ and tatweel,
 *       often inserted <i>inside</i> a word</li>
 *   <li>Arabic-Indic ({@code ٦٤}) vs Persian ({@code ۶۴}) vs ASCII ({@code 64}) digits</li>
 * </ul>
 * {@link #normalize(String)} folds all of these into one canonical form, and
 * {@link #compact(String)} additionally drops whitespace, so
 * {@code "دراپ هيولا"} and {@code "دراپ هیولا"} compare equal.
 */
public final class ShopHelper {

	private ShopHelper() {
	}

	// ------------------------------------------------------------------
	// Persian text normalisation
	// ------------------------------------------------------------------

	/** Canonical form: no invisible characters, unified letters and digits. */
	public static String normalize(String text) {
		if (text == null || text.isEmpty()) {
			return "";
		}
		StringBuilder out = new StringBuilder(text.length());
		boolean lastWasSpace = false;
		for (int i = 0; i < text.length(); i++) {
			char c = text.charAt(i);
			if (isInvisible(c) || c == '\u00A7') {
				continue;
			}
			c = fold(c);
			if (c == ' ') {
				if (lastWasSpace || out.length() == 0) {
					continue;
				}
				lastWasSpace = true;
				out.append(c);
				continue;
			}
			lastWasSpace = false;
			out.append(c);
		}
		return out.toString().strip();
	}

	/** Canonical form with every whitespace character removed. */
	public static String compact(String text) {
		String normalized = normalize(text);
		StringBuilder out = new StringBuilder(normalized.length());
		for (int i = 0; i < normalized.length(); i++) {
			char c = normalized.charAt(i);
			if (!Character.isWhitespace(c)) {
				out.append(c);
			}
		}
		return out.toString();
	}

	private static boolean isInvisible(char c) {
		return c == '\u200B'          // zero width space
				|| c == '\u200C'      // ZWNJ (نیم‌فاصله)
				|| c == '\u200D'      // ZWJ
				|| c == '\u200E'      // LRM
				|| c == '\u200F'      // RLM
				|| c == '\u202A' || c == '\u202B' || c == '\u202C'
				|| c == '\u202D' || c == '\u202E'
				|| c == '\u2066' || c == '\u2067' || c == '\u2068' || c == '\u2069'
				|| c == '\uFEFF'
				|| c == '\u0640'                        // tatweel (کشیدگی)
				|| (c >= '\u064B' && c <= '\u0652')     // Arabic diacritics
				|| c == '\u0670';
	}

	private static char fold(char c) {
		// Arabic letter variants -> Persian equivalents
		switch (c) {
			case '\u064A', '\u0649', '\u06D2':  // ي / ى / ے
				return '\u06CC';                // ی
			case '\u0643':                      // ك
				return '\u06A9';                // ک
			case '\u0629', '\u06C0':            // ة / ۀ
				return '\u0647';                // ه
			case '\u0622', '\u0623', '\u0625':  // آ / أ / إ
				return '\u0627';                // ا
			case '\u0624':                      // ؤ
				return '\u0648';                // و
			default:
				break;
		}
		// Arabic-Indic and Persian digits -> ASCII digits
		if (c >= '\u0660' && c <= '\u0669') {
			return (char) ('0' + (c - '\u0660'));
		}
		if (c >= '\u06F0' && c <= '\u06F9') {
			return (char) ('0' + (c - '\u06F0'));
		}
		return c;
	}

	// ------------------------------------------------------------------
	// Slot inspection
	// ------------------------------------------------------------------

	/** True for slots that belong to the shop GUI itself (not the player inventory). */
	public static boolean isShopSlot(Slot slot, PlayerInventory playerInventory) {
		return slot.inventory != playerInventory;
	}

	/** Item id-ish string, e.g. {@code block.minecraft.purple_glazed_terracotta}. */
	private static String itemKey(ItemStack stack) {
		try {
			return stack.getItem().getTranslationKey();
		} catch (Exception e) {
			return "";
		}
	}

	/** Keywords worth trying for one category name (plus a few server synonyms). */
	private static List<String> keywordsOf(String categoryName) {
		List<String> keywords = new ArrayList<>();
		String compactName = compact(categoryName);
		if (compactName.contains(compact("معدن"))) {
			keywords.add(compact("معدن"));
			keywords.add("mining");
			keywords.add("mine");
			keywords.add(compact("ماین"));
		}
		if (compactName.contains(compact("هیولا")) || compactName.contains(compact("دراپ"))) {
			keywords.add(compact("هیولا"));
			keywords.add(compact("دراپ"));
			keywords.add("monster");
			keywords.add("drop");
			keywords.add(compact("ماب"));
		}
		// Also try every meaningful word of the configured name.
		for (String word : normalize(categoryName).split("\\s+")) {
			String w = compact(word);
			if (w.length() >= 3 && !w.equals(compact("و")) && !keywords.contains(w)) {
				keywords.add(w);
			}
		}
		return keywords;
	}

	private static boolean hitAnyKeyword(String compactText, List<String> keywords) {
		for (String keyword : keywords) {
			if (!keyword.isEmpty() && compactText.contains(keyword)) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Finds a shop category button.
	 *
	 * <p>Matching order (first hit wins):
	 * <ol>
	 *   <li>explicit slot from the config ({@code miningCategorySlot} /
	 *       {@code monsterCategorySlot}) - lets the user pin it by hand</li>
	 *   <li>exact match of the normalised display name</li>
	 *   <li>display name contains the normalised name</li>
	 *   <li>display name contains a keyword ("هیولا", "معدن", ...)</li>
	 *   <li>item type from the config ({@code miningCategoryItem} / ...)</li>
	 * </ol>
	 */
	public static int findCategorySlot(ScreenHandler handler, PlayerInventory playerInventory,
									   String categoryName, int forcedSlot, String forcedItemKey) {
		// 1) explicit slot
		if (forcedSlot >= 0 && forcedSlot < handler.slots.size()) {
			Slot slot = handler.slots.get(forcedSlot);
			if (isShopSlot(slot, playerInventory) && !slot.getStack().isEmpty()) {
				return forcedSlot;
			}
		}

		String target = compact(categoryName);
		List<String> keywords = keywordsOf(categoryName);
		int partialHit = -1;
		int keywordHit = -1;
		int itemHit = -1;
		String itemKey = forcedItemKey == null ? "" : forcedItemKey.strip();

		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (stack.isEmpty()) {
				continue;
			}
			String name = compact(stack.getName().getString());
			if (!target.isEmpty() && name.equals(target)) {
				return i;
			}
			if (partialHit < 0 && !target.isEmpty() && name.contains(target)) {
				partialHit = i;
			}
			if (keywordHit < 0 && !name.isEmpty() && hitAnyKeyword(name, keywords)) {
				keywordHit = i;
			}
			if (itemHit < 0 && !itemKey.isEmpty() && itemKey.equals(itemKey(stack))) {
				itemHit = i;
			}
		}

		if (partialHit >= 0) {
			return partialHit;
		}
		if (keywordHit >= 0) {
			return keywordHit;
		}
		if (itemHit >= 0) {
			return itemHit;
		}
		// 6) last resort: trust the configured slot even if it looks empty now.
		if (forcedSlot >= 0 && forcedSlot < handler.slots.size()) {
			return forcedSlot;
		}
		return -1;
	}

	/**
	 * True when the container title already names the wanted category, e.g.
	 * "فروشگاه » دراپ هیولا (1/2)". Used to skip a needless category click.
	 */
	public static boolean titleMatchesCategory(String title, String categoryName) {
		String t = compact(title);
		if (t.isEmpty()) {
			return false;
		}
		String target = compact(categoryName);
		if (!target.isEmpty() && t.contains(target)) {
			return true;
		}
		return hitAnyKeyword(t, keywordsOf(categoryName));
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
			String name = normalize(stack.getName().getString());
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
		int named = -1;
		int greenPane = -1;
		int greenPaneBig = -1;
		for (int i = 0; i < handler.slots.size(); i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (stack.isEmpty()) {
				continue;
			}
			String name = compact(stack.getName().getString());
			if (named < 0 && name.contains("+64")) {
				named = i;
			}
			boolean isGreen = stack.getItem() == Items.LIME_STAINED_GLASS_PANE
					|| stack.getItem() == Items.GREEN_STAINED_GLASS_PANE;
			if (isGreen && stack.getCount() == 64 && greenPaneBig < 0) {
				greenPaneBig = i;
			}
			if (isGreen && greenPane < 0) {
				greenPane = i;
			}
		}
		if (named >= 0) {
			return named;
		}
		if (greenPaneBig >= 0) {
			return greenPaneBig;
		}
		return greenPane;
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

	/** Human readable dump of the shop slots, used for error messages / logs. */
	public static String describeShopItems(ScreenHandler handler, PlayerInventory playerInventory) {
		StringBuilder sb = new StringBuilder();
		int shown = 0;
		for (int i = 0; i < handler.slots.size() && shown < 14; i++) {
			Slot slot = handler.slots.get(i);
			if (!isShopSlot(slot, playerInventory)) {
				continue;
			}
			ItemStack stack = slot.getStack();
			if (stack.isEmpty()) {
				continue;
			}
			if (shown > 0) {
				sb.append(" | ");
			}
			String name = normalize(stack.getName().getString());
			if (name.isEmpty()) {
				name = "?";
			}
			sb.append(i).append(':').append(name).append('{').append(itemKey(stack)).append('}');
			shown++;
		}
		return sb.length() == 0 ? "(no items visible)" : sb.toString();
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
