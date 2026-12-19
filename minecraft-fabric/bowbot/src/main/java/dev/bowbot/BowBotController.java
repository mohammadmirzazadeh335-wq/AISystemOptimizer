package dev.bowbot;

import net.minecraft.block.Blocks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ingame.CraftingScreen;
import net.minecraft.client.network.ClientPlayerEntity;
import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.item.Item;
import net.minecraft.item.Items;
import net.minecraft.screen.ScreenHandler;
import net.minecraft.screen.slot.SlotActionType;
import net.minecraft.text.Text;
import net.minecraft.util.Hand;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.hit.HitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Direction;
import net.minecraft.util.math.Vec3d;

/**
 * Tick-based state machine that runs one full BowBot cycle:
 *
 * <pre>
 *   /shop -> "معدن و مواد" -> buy stick (shift-click = instant stack)
 *         -> /shop -> "دراپ هیولا" -> buy string (shift-click = instant stack)
 *         -> open crafting table -> craft bows (3 sticks + 3 strings each)
 *         -> /sellitem (with fallbacks) -> repeat
 * </pre>
 *
 * Buying uses shift-click first because the shop tooltip says
 * "Shift + click = buy one stack instantly", which skips the quantity GUI
 * entirely and is the fastest path. If the item count does not increase,
 * the bot falls back to the quantity GUI ("خرید 1 عدد"): click "+64",
 * then the green-wool confirm button.
 *
 * <p>Every action is separated by {@code config.tickDelay} ticks (default 2)
 * so the server can sync the inventory between clicks. Set it to 1 for
 * maximum speed.
 */
public class BowBotController {

	public enum State {
		IDLE,
		SEND_SHOP,
		CLICK_CATEGORY,
		WAIT_CATEGORY_PAGE,
		BUY_ITEM,
		WAIT_BUY_RESULT,
		QTY_WAIT,
		QTY_PLUS64,
		QTY_CONFIRM,
		CLOSE_GUI,
		OPEN_CRAFTING,
		WAIT_CRAFTING,
		PLACE_STICKS,
		PLACE_STRINGS,
		TAKE_BOW,
		CHECK_MORE_BOWS,
		SELL_SETUP,
		SELL_SEND,
		SELL_WAIT,
		FINISH_CYCLE
	}

	private enum BuyPhase {
		STICK,
		STRING
	}

	private static final int STATE_TIMEOUT_TICKS = 300;
	private static final int MAX_PAGES = 3;
	private static final int MAX_BOWS_PER_CYCLE = 21; // 64 sticks + 64 strings -> 21 bows

	private final BowBotConfig config;

	private State state = State.IDLE;
	private BuyPhase buyPhase = BuyPhase.STICK;
	private int waitTicks = 0;
	private int stateTicks = 0;

	private Item targetItem = Items.STICK;
	private String targetCategory = "";
	private int categoryAttempts = 0;
	private int itemAttempts = 0;
	private static final int MAX_CATEGORY_REOPEN = 4;
	private static final int MAX_ITEM_RESTARTS = 2;
	private int countBeforeBuy = 0;
	private boolean triedQtyFallback = false;
	private int pagesTried = 0;
	private int craftingRetries = 0;

	// Crafting sub-steps
	private int craftStep = 0;
	private int craftInvSlot = -1;
	private int bowsThisCycle = 0;

	// Selling
	private int sellCommandIndex = 0;
	private int workingSellIndex = -1;
	private int bowCountBeforeSell = 0;

	// Stats
	public int bowsCrafted = 0;
	public int bowsSold = 0;
	public int cycles = 0;

	public BowBotController(BowBotConfig config) {
		this.config = config;
	}

	public boolean isRunning() {
		return state != State.IDLE;
	}

	public State getState() {
		return state;
	}

	public void start(MinecraftClient client) {
		if (isRunning()) {
			chat(client, "already running (state: " + state + "). Type /bowbot stop to stop it.");
			return;
		}
		bowsCrafted = 0;
		bowsSold = 0;
		cycles = 0;
		categoryAttempts = 0;
		itemAttempts = 0;
		buyPhase = BuyPhase.STICK;
		targetItem = Items.STICK;
		targetCategory = config.miningCategoryName;
		sellCommandIndex = 0;
		workingSellIndex = -1;
		chat(client, "started. Stand in front of a crafting table. Buying sticks, then strings, crafting bows and selling them.");
		BowBotMod.LOGGER.info("BowBot started");
		setState(State.SEND_SHOP);
		waitTicks = 5;
	}

	public void stop(MinecraftClient client, String reason) {
		if (!isRunning()) {
			return;
		}
		state = State.IDLE;
		waitTicks = 0;
		stateTicks = 0;
		if (client.player != null && client.currentScreen != null) {
			client.player.closeHandledScreen();
		}
		chat(client, "stopped (" + reason + "). Crafted: " + bowsCrafted + ", sold: " + bowsSold + ", cycles: " + cycles + ".");
		BowBotMod.LOGGER.info("BowBot stopped: {} (crafted={}, sold={}, cycles={})", reason, bowsCrafted, bowsSold, cycles);
	}

	public void tick(MinecraftClient client) {
		if (state == State.IDLE) {
			return;
		}
		if (client.player == null || client.world == null || client.interactionManager == null) {
			state = State.IDLE;
			return;
		}
		if (waitTicks > 0) {
			waitTicks--;
			return;
		}
		stateTicks++;
		if (stateTicks > STATE_TIMEOUT_TICKS) {
			stop(client, "timeout in state " + state + " - check the README troubleshooting section");
			return;
		}

		switch (state) {
			case SEND_SHOP -> {
				sendCommand(client, config.shopCommand);
				setState(State.CLICK_CATEGORY);
				waitTicks = config.guiWaitTicks;
			}
			case CLICK_CATEGORY -> {
				if (client.currentScreen != null && !shopGuiOpen(client)) {
					// Player inventory or chat opened by mistake - close it.
					client.player.closeHandledScreen();
					waitTicks = 5;
					break;
				}
				if (!shopGuiOpen(client)) {
					// GUI not open yet, wait a bit more.
					waitTicks = 5;
					break;
				}
				ScreenHandler handler = client.player.currentScreenHandler;
				PlayerInventory inv = client.player.getInventory();
				// Sometimes the server returns straight to the wanted category
				// page (e.g. after a purchase). Clicking the category again
				// would be wrong - just continue.
				if (currentTitleMatchesCategory(client)) {
					categoryAttempts = 0;
					setState(State.WAIT_CATEGORY_PAGE);
					waitTicks = config.guiWaitTicks;
					break;
				}
				boolean buyingStick = buyPhase == BuyPhase.STICK;
				int forcedSlot = buyingStick ? config.miningCategorySlot : config.monsterCategorySlot;
				String forcedItem = buyingStick ? config.miningCategoryItem : config.monsterCategoryItem;
				int slot = ShopHelper.findCategorySlot(handler, inv, targetCategory, forcedSlot, forcedItem);
				if (slot < 0) {
					if (categoryAttempts < MAX_CATEGORY_REOPEN) {
						// Most likely still on the previous category page:
						// close it, re-open the shop and look again.
						categoryAttempts++;
						BowBotMod.LOGGER.warn("BowBot: category '{}' not visible, re-opening {} (attempt {}/{}). Visible: {}",
								targetCategory, config.shopCommand, categoryAttempts, MAX_CATEGORY_REOPEN,
								ShopHelper.describeShopItems(handler, inv));
						if (client.currentScreen != null) {
							client.player.closeHandledScreen();
						}
						sendCommand(client, config.shopCommand);
						waitTicks = Math.max(config.guiWaitTicks, 10);
						break;
					}
					String visible = ShopHelper.describeShopItems(handler, inv);
					BowBotMod.LOGGER.error("BowBot: category '{}' not found. Visible items: {}", targetCategory, visible);
					stop(client, "category '" + targetCategory + "' not found in /shop. Visible: "
							+ (visible.length() > 180 ? visible.substring(0, 180) + "..." : visible)
							+ " -- put the exact name in config/bowbot.json");
					break;
				}
				categoryAttempts = 0;
				click(client, slot, 0, SlotActionType.PICKUP);
				setState(State.WAIT_CATEGORY_PAGE);
				waitTicks = config.guiWaitTicks;
			}
			case WAIT_CATEGORY_PAGE -> {
				ScreenHandler handler = client.player.currentScreenHandler;
				PlayerInventory inv = client.player.getInventory();
				if (!ShopHelper.hasAnyShopItem(handler, inv)) {
					waitTicks = 5;
					break;
				}
				int slot = ShopHelper.findItemSlot(handler, inv, targetItem);
				if (slot >= 0) {
					itemAttempts = 0;
					countBeforeBuy = ShopHelper.countInInventory(inv, targetItem);
					triedQtyFallback = false;
					pagesTried = 0;
					setState(State.BUY_ITEM);
					break;
				}
				// Item not on this page: try the next page button.
				int next = ShopHelper.findNextPageSlot(handler, inv);
				if (next >= 0 && pagesTried < MAX_PAGES) {
					pagesTried++;
					click(client, next, 0, SlotActionType.PICKUP);
					waitTicks = config.guiWaitTicks;
				} else if (itemAttempts < MAX_ITEM_RESTARTS) {
					// Start the shop navigation over once before giving up.
					itemAttempts++;
					pagesTried = 0;
					BowBotMod.LOGGER.warn("BowBot: {} not found in '{}' ({} page(s)), restarting shop navigation ({}/{}). Visible: {}",
							targetItem, targetCategory, pagesTried + 1, itemAttempts, MAX_ITEM_RESTARTS,
							ShopHelper.describeShopItems(handler, inv));
					if (client.currentScreen != null) {
						client.player.closeHandledScreen();
					}
					categoryAttempts = 0;
					setState(State.SEND_SHOP);
					waitTicks = Math.max(config.guiWaitTicks, 10);
				} else {
					String visible = ShopHelper.describeShopItems(handler, inv);
					BowBotMod.LOGGER.error("BowBot: {} not found in '{}'. Visible: {}", targetItem, targetCategory, visible);
					stop(client, "item " + targetItem + " not found in category '" + targetCategory
							+ "' (checked " + (pagesTried + 1) + " page(s)). Visible: "
							+ (visible.length() > 180 ? visible.substring(0, 180) + "..." : visible));
				}
			}
			case BUY_ITEM -> {
				ScreenHandler handler = client.player.currentScreenHandler;
				PlayerInventory inv = client.player.getInventory();
				int slot = ShopHelper.findItemSlot(handler, inv, targetItem);
				if (slot < 0) {
					setState(State.WAIT_CATEGORY_PAGE);
					waitTicks = 5;
					break;
				}
				// Shift-click = buy one stack instantly (fastest path, no quantity GUI).
				click(client, slot, 0, SlotActionType.QUICK_MOVE);
				setState(State.WAIT_BUY_RESULT);
				waitTicks = 5;
			}
			case WAIT_BUY_RESULT -> {
				PlayerInventory inv = client.player.getInventory();
				int after = ShopHelper.countInInventory(inv, targetItem);
				if (after > countBeforeBuy) {
					BowBotMod.LOGGER.info("Bought {} x {}", after - countBeforeBuy, targetItem);
					advanceAfterBuy();
				} else if (qtyGuiOpen(client)) {
					// This server opens the "خرید 1 عدد" GUI on shift-click
					// instead of buying a stack directly.
					triedQtyFallback = true;
					setState(State.QTY_WAIT);
					waitTicks = config.guiWaitTicks;
				} else if (!triedQtyFallback) {
					// Shift-click did not work on this server: use the quantity GUI instead.
					triedQtyFallback = true;
					ScreenHandler handler = client.player.currentScreenHandler;
					int slot = ShopHelper.findItemSlot(handler, inv, targetItem);
					if (slot < 0) {
						stop(client, "buy failed for " + targetItem + " and item slot disappeared");
						break;
					}
					click(client, slot, 0, SlotActionType.PICKUP);
					setState(State.QTY_WAIT);
					waitTicks = config.guiWaitTicks;
				} else {
					stop(client, "buy failed for " + targetItem + " (no money? shop full? check config/bowbot.json)");
				}
			}
			case QTY_WAIT -> {
				if (!qtyGuiOpen(client)) {
					waitTicks = 5;
					break;
				}
				ScreenHandler handler = client.player.currentScreenHandler;
				PlayerInventory inv = client.player.getInventory();
				int slot = ShopHelper.findPlus64Slot(handler, inv);
				if (slot < 0) {
					stop(client, "'+64' button not found in quantity GUI");
					break;
				}
				click(client, slot, 0, SlotActionType.PICKUP);
				setState(State.QTY_PLUS64);
				waitTicks = config.tickDelay;
			}
			case QTY_PLUS64 -> {
				ScreenHandler handler = client.player.currentScreenHandler;
				PlayerInventory inv = client.player.getInventory();
				int slot = ShopHelper.findConfirmSlot(handler, inv);
				if (slot < 0) {
					stop(client, "green confirm button not found in quantity GUI");
					break;
				}
				click(client, slot, 0, SlotActionType.PICKUP);
				setState(State.WAIT_BUY_RESULT);
				waitTicks = config.guiWaitTicks;
			}
			case CLOSE_GUI -> {
				if (client.currentScreen != null) {
					client.player.closeHandledScreen();
				}
				waitTicks = 5;
				if (buyPhase == BuyPhase.STICK) {
					// Stick bought, now go buy strings.
					buyPhase = BuyPhase.STRING;
					targetItem = Items.STRING;
					targetCategory = config.monsterCategoryName;
					categoryAttempts = 0;
					itemAttempts = 0;
					setState(State.SEND_SHOP);
				} else {
					// Both materials bought, go craft.
					setState(State.OPEN_CRAFTING);
				}
			}
			case OPEN_CRAFTING -> {
				if (client.currentScreen instanceof CraftingScreen) {
					craftingRetries = 0;
					setState(State.WAIT_CRAFTING);
					break;
				}
				if (!interactWithCraftingTable(client)) {
					craftingRetries++;
					if (craftingRetries >= 3) {
						stop(client, "crafting table not found. Stand right in front of it and look at it, then type /bowbot again");
						break;
					}
					waitTicks = 10;
					break;
				}
				setState(State.WAIT_CRAFTING);
				waitTicks = config.guiWaitTicks;
			}
			case WAIT_CRAFTING -> {
				if (!(client.currentScreen instanceof CraftingScreen)
						|| !CraftingHelper.isCraftingScreen(client.player.currentScreenHandler)) {
					waitTicks = 5;
					break;
				}
				PlayerInventory inv = client.player.getInventory();
				int sticks = ShopHelper.countInInventory(inv, Items.STICK);
				int strings = ShopHelper.countInInventory(inv, Items.STRING);
				if (sticks < 3 || strings < 3) {
					chat(client, "not enough materials to craft (sticks: " + sticks + ", strings: " + strings + "). Going to sell.");
					setState(State.SELL_SETUP);
					break;
				}
				bowsThisCycle = 0;
				craftStep = 0;
				setState(State.PLACE_STICKS);
			}
			case PLACE_STICKS -> placeIngredients(client, CraftingHelper.STICK_SLOTS, Items.STICK, State.PLACE_STRINGS);
			case PLACE_STRINGS -> placeIngredients(client, CraftingHelper.STRING_SLOTS, Items.STRING, State.TAKE_BOW);
			case TAKE_BOW -> {
				ScreenHandler handler = client.player.currentScreenHandler;
				if (!CraftingHelper.outputHasBow(handler)) {
					// Server has not synced the output yet, wait and retry.
					waitTicks = 2;
					break;
				}
				PlayerInventory inv = client.player.getInventory();
				if (!ShopHelper.hasEmptySlot(inv)) {
					stop(client, "inventory is full, no room for crafted bows");
					break;
				}
				// Take the bow from the output slot...
				click(client, CraftingHelper.OUTPUT_SLOT, 0, SlotActionType.PICKUP);
				// ...and deposit it into an empty inventory slot.
				int empty = CraftingHelper.findEmptyInventorySlot(handler, inv);
				if (empty >= 0) {
					click(client, empty, 0, SlotActionType.PICKUP);
				}
				bowsCrafted++;
				bowsThisCycle++;
				setState(State.CHECK_MORE_BOWS);
				waitTicks = config.tickDelay;
			}
			case CHECK_MORE_BOWS -> {
				PlayerInventory inv = client.player.getInventory();
				int sticks = ShopHelper.countInInventory(inv, Items.STICK);
				int strings = ShopHelper.countInInventory(inv, Items.STRING);
				if (sticks >= 3 && strings >= 3 && bowsThisCycle < MAX_BOWS_PER_CYCLE) {
					craftStep = 0;
					setState(State.PLACE_STICKS);
				} else {
					setState(State.CLOSE_GUI);
					// CLOSE_GUI normally advances the buy phase; for crafting we
					// need to go to selling instead. Handle it here directly:
					if (client.currentScreen != null) {
						client.player.closeHandledScreen();
					}
					waitTicks = 5;
					setState(State.SELL_SETUP);
				}
			}
			case SELL_SETUP -> {
				if (client.currentScreen != null) {
					client.player.closeHandledScreen();
					waitTicks = 5;
					break;
				}
				PlayerInventory inv = client.player.getInventory();
				int bows = ShopHelper.countInInventory(inv, Items.BOW);
				if (bows <= 0) {
					setState(State.FINISH_CYCLE);
					break;
				}
				// Put one bow into the hand (selected hotbar slot) so that
				// "/sellitem" / "/sellitem hand" can sell it.
				moveBowToHand(client);
				sellCommandIndex = workingSellIndex >= 0 ? workingSellIndex : 0;
				setState(State.SELL_SEND);
				waitTicks = config.tickDelay;
			}
			case SELL_SEND -> {
				if (sellCommandIndex >= config.sellCommands.size()) {
					stop(client, "sell failed: none of " + config.sellCommands + " sold a bow. Check sellCommands in config/bowbot.json");
					break;
				}
				bowCountBeforeSell = ShopHelper.countInInventory(client.player.getInventory(), Items.BOW);
				String cmd = config.sellCommands.get(sellCommandIndex);
				BowBotMod.LOGGER.info("Selling with /{}", cmd);
				sendCommand(client, cmd);
				setState(State.SELL_WAIT);
				waitTicks = config.guiWaitTicks;
			}
			case SELL_WAIT -> {
				int after = ShopHelper.countInInventory(client.player.getInventory(), Items.BOW);
				if (after < bowCountBeforeSell) {
					int sold = bowCountBeforeSell - after;
					bowsSold += sold;
					workingSellIndex = sellCommandIndex;
					BowBotMod.LOGGER.info("Sold {} bow(s)", sold);
					setState(State.SELL_SETUP);
					waitTicks = config.tickDelay;
				} else if (sellCommandIndex + 1 < config.sellCommands.size()) {
					// This sell command did nothing, try the next syntax.
					sellCommandIndex++;
					setState(State.SELL_SEND);
					waitTicks = config.tickDelay;
				} else {
					stop(client, "sell failed: bow is still in inventory after trying all sell commands");
				}
			}
			case FINISH_CYCLE -> {
				cycles++;
				chat(client, "cycle " + cycles + " done. Crafted: " + bowsCrafted + ", sold: " + bowsSold + ".");
				if (config.autoLoop) {
					buyPhase = BuyPhase.STICK;
					targetItem = Items.STICK;
					targetCategory = config.miningCategoryName;
					setState(State.SEND_SHOP);
					waitTicks = 5;
				} else {
					stop(client, "one cycle finished (autoLoop is off)");
				}
			}
			case IDLE -> {
				// handled above
			}
		}
	}

	private void advanceAfterBuy() {
		setState(State.CLOSE_GUI);
		waitTicks = config.tickDelay;
	}

	/**
	 * Places one ingredient type into the crafting grid, one item per slot,
	 * using right-click placement so a whole stack is not dumped into one slot.
	 * Sub-steps: 0 = pick up stack, 1..n = place into each target slot,
	 * n+1 = return the remainder to the inventory.
	 */
	private void placeIngredients(MinecraftClient client, int[] targetSlots, Item item, State nextState) {
		ScreenHandler handler = client.player.currentScreenHandler;
		PlayerInventory inv = client.player.getInventory();

		if (craftStep == 0) {
			craftInvSlot = CraftingHelper.findInventorySlot(handler, inv, item);
			if (craftInvSlot < 0) {
				stop(client, "no " + item + " found in inventory while crafting");
				return;
			}
			click(client, craftInvSlot, 0, SlotActionType.PICKUP);
			craftStep = 1;
			waitTicks = config.tickDelay;
			return;
		}

		if (craftStep >= 1 && craftStep <= targetSlots.length) {
			int gridSlot = targetSlots[craftStep - 1];
			// Right-click places exactly one item from the cursor stack.
			click(client, gridSlot, 1, SlotActionType.PICKUP);
			craftStep++;
			waitTicks = config.tickDelay;
			return;
		}

		// Return whatever is left on the cursor to the inventory slot.
		if (craftInvSlot >= 0) {
			click(client, craftInvSlot, 0, SlotActionType.PICKUP);
		}
		craftStep = 0;
		setState(nextState);
		waitTicks = config.tickDelay;
	}

	/** Moves one bow into the selected hotbar slot (the hand). */
	private void moveBowToHand(MinecraftClient client) {
		PlayerInventory inv = client.player.getInventory();
		int selected = inv.getSelectedSlot();
		if (inv.getStack(selected).getItem() == Items.BOW) {
			return;
		}
		for (int i = 0; i < inv.size(); i++) {
			if (inv.getStack(i).getItem() != Items.BOW) {
				continue;
			}
			if (i < 9) {
				// Already in the hotbar: just select it.
				inv.setSelectedSlot(i);
			} else {
				// Swap with the selected hotbar slot. In the player screen
				// handler, main-inventory slots keep their index (9..35).
				ScreenHandler handler = client.player.currentScreenHandler;
				client.interactionManager.clickSlot(handler.syncId, i, selected, SlotActionType.SWAP, client.player);
				waitTicks = config.tickDelay;
			}
			return;
		}
	}

	/** True when the open container's title already names the needed category. */
	private boolean currentTitleMatchesCategory(MinecraftClient client) {
		if (client.currentScreen == null) {
			return false;
		}
		Text title = client.currentScreen.getTitle();
		return ShopHelper.titleMatchesCategory(title.getString(), targetCategory);
	}

	/** Tries to open the crafting table the player is standing in front of. */
	private boolean interactWithCraftingTable(MinecraftClient client) {
		ClientPlayerEntity player = client.player;

		// 1) Whatever the crosshair is pointing at.
		HitResult hit = client.crosshairTarget;
		if (hit instanceof BlockHitResult blockHit
				&& client.world.getBlockState(blockHit.getBlockPos()).isOf(Blocks.CRAFTING_TABLE)) {
			client.interactionManager.interactBlock(player, Hand.MAIN_HAND, blockHit);
			return true;
		}

		// 2) Nearest crafting table within reach (the player is standing in front of it).
		BlockPos playerPos = player.getBlockPos();
		BlockPos best = null;
		double bestDist = Double.MAX_VALUE;
		for (BlockPos pos : BlockPos.iterate(playerPos.add(-5, -3, -5), playerPos.add(5, 3, 5))) {
			if (!client.world.getBlockState(pos).isOf(Blocks.CRAFTING_TABLE)) {
				continue;
			}
			double dist = playerPos.getSquaredDistance(pos);
			if (dist < bestDist) {
				bestDist = dist;
				best = pos.toImmutable();
			}
		}
		if (best == null) {
			return false;
		}

		// Face the crafting table, then interact with it.
		Vec3d eye = player.getEyePos();
		Vec3d center = new Vec3d(best.getX() + 0.5, best.getY() + 0.5, best.getZ() + 0.5);
		double dx = center.x - eye.x;
		double dy = center.y - eye.y;
		double dz = center.z - eye.z;
		double horizontal = Math.sqrt(dx * dx + dz * dz);
		player.setYaw((float) Math.toDegrees(Math.atan2(-dx, dz)));
		player.setPitch((float) -Math.toDegrees(Math.atan2(dy, horizontal)));

		BlockHitResult blockHit = new BlockHitResult(center, Direction.UP, best, false);
		client.interactionManager.interactBlock(player, Hand.MAIN_HAND, blockHit);
		return true;
	}

	private boolean shopGuiOpen(MinecraftClient client) {
		if (client.currentScreen == null || client.player == null) {
			return false;
		}
		// A container (shop / category / quantity GUI) is open - not the
		// player's own inventory and not chat.
		return client.player.currentScreenHandler != client.player.playerScreenHandler;
	}

	private boolean qtyGuiOpen(MinecraftClient client) {
		if (client.currentScreen == null) {
			return false;
		}
		String title = ShopHelper.normalize(client.currentScreen.getTitle().getString());
		return title.contains("خرید") || title.contains("buy") || title.contains("Buy");
	}

	private void click(MinecraftClient client, int slot, int button, SlotActionType action) {
		ScreenHandler handler = client.player.currentScreenHandler;
		client.interactionManager.clickSlot(handler.syncId, slot, button, action, client.player);
		waitTicks = config.tickDelay;
	}

	private void sendCommand(MinecraftClient client, String command) {
		BowBotMod.LOGGER.info("Sending /{}", command);
		client.player.networkHandler.sendChatCommand(command);
	}

	private void setState(State next) {
		state = next;
		stateTicks = 0;
	}

	private void chat(MinecraftClient client, String message) {
		if (client.player != null) {
			client.player.sendMessage(Text.of("[BowBot] " + message), false);
		}
	}
}
