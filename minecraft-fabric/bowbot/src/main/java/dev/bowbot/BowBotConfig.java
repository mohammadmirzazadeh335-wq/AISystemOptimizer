package dev.bowbot;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParseException;
import net.fabricmc.loader.api.FabricLoader;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * BowBot configuration, stored as JSON in {@code config/bowbot.json}.
 *
 * <p>All user-facing strings (shop command, sell commands, Persian category
 * names) live here so they can be adjusted without recompiling the mod.
 */
public class BowBotConfig {

	/** Command (without the leading slash) that opens the shop GUI. */
	public String shopCommand = "shop";

	/**
	 * Sell commands tried in order (without the leading slash) until one of
	 * them actually removes a bow from the inventory. The first entry is the
	 * one from the request ({@code /sellitem}); the others cover servers that
	 * require an explicit argument.
	 */
	public List<String> sellCommands = new ArrayList<>(List.of("sellitem", "sellitem hand", "sellitem all"));

	/** Display name of the mining/materials category in the shop GUI. */
	public String miningCategoryName = "معدن و مواد";

	/** Display name of the monster-drops category in the shop GUI. */
	public String monsterCategoryName = "دراپ هیولا";

	/**
	 * Optional hard override: raw slot index of the category button inside the
	 * shop GUI. -1 = find it by name (recommended). Use it only if the server
	 * uses a spelling the bot cannot match; the slot numbers are shown by the
	 * {@code /bowbot dump} command and in the "Visible: ..." error message.
	 */
	public int miningCategorySlot = -1;

	/** Slot override for the monster-drops category, see {@link #miningCategorySlot}. */
	public int monsterCategorySlot = -1;

	/**
	 * Optional item-type fallback, e.g. {@code block.minecraft.purple_glazed_terracotta}.
	 * The value is the {@code {}} part printed by {@code /bowbot dump}.
	 * Empty = disabled.
	 */
	public String monsterCategoryItem = "";

	/** Item-type fallback for the mining category, see {@link #monsterCategoryItem}. */
	public String miningCategoryItem = "";

	/** Ticks to wait between two inventory clicks. 1 = maximum speed, 2 = default. */
	public int tickDelay = 2;

	/** Ticks to wait after sending a chat command / opening a GUI. */
	public int guiWaitTicks = 10;

	/** Keep looping (buy -> craft -> sell) until the bot is stopped manually. */
	public boolean autoLoop = true;

	private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();

	public static Path configPath() {
		return FabricLoader.getInstance().getConfigDir().resolve("bowbot.json");
	}

	public static BowBotConfig load() {
		Path path = configPath();
		if (Files.exists(path)) {
			try (Reader reader = Files.newBufferedReader(path, StandardCharsets.UTF_8)) {
				BowBotConfig loaded = GSON.fromJson(reader, BowBotConfig.class);
				if (loaded != null) {
					loaded.sanitize();
					return loaded;
				}
			} catch (IOException | JsonParseException e) {
				BowBotMod.LOGGER.warn("Could not read bowbot.json, using defaults: {}", e.getMessage());
			}
		}
		BowBotConfig config = new BowBotConfig();
		config.save();
		return config;
	}

	public void save() {
		Path path = configPath();
		try {
			Files.createDirectories(path.getParent());
			try (Writer writer = Files.newBufferedWriter(path, StandardCharsets.UTF_8)) {
				GSON.toJson(this, writer);
			}
		} catch (IOException e) {
			BowBotMod.LOGGER.warn("Could not write bowbot.json: {}", e.getMessage());
		}
	}

	private void sanitize() {
		if (shopCommand == null || shopCommand.isBlank()) {
			shopCommand = "shop";
		}
		shopCommand = shopCommand.strip().replaceFirst("^/", "");
		if (sellCommands == null || sellCommands.isEmpty()) {
			sellCommands = new ArrayList<>(List.of("sellitem", "sellitem hand", "sellitem all"));
		}
		sellCommands.removeIf(s -> s == null || s.isBlank());
		sellCommands.replaceAll(s -> s.strip().replaceFirst("^/", ""));
		if (sellCommands.isEmpty()) {
			sellCommands.add("sellitem");
		}
		if (miningCategoryName == null || miningCategoryName.isBlank()) {
			miningCategoryName = "معدن و مواد";
		}
		if (monsterCategoryName == null || monsterCategoryName.isBlank()) {
			monsterCategoryName = "دراپ هیولا";
		}
		if (monsterCategoryItem == null) {
			monsterCategoryItem = "";
		}
		if (miningCategoryItem == null) {
			miningCategoryItem = "";
		}
		monsterCategoryItem = monsterCategoryItem.strip();
		miningCategoryItem = miningCategoryItem.strip();
		tickDelay = Math.max(1, Math.min(20, tickDelay));
		guiWaitTicks = Math.max(1, Math.min(100, guiWaitTicks));
	}
}
