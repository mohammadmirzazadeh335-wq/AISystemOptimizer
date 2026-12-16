package malte0811.ferritecore.impl;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.client.Minecraft;
import org.lwjgl.glfw.GLFW;

public final class CommandScreen extends Screen {
	private EditBox commandField;

	public CommandScreen() {
		super(Component.literal(""));
	}

	@Override
	protected void init() {
		int boxW = 340;
		int boxH = 150;
		int left = (this.width - boxW) / 2;
		int top = (this.height - boxH) / 2;

		commandField = new EditBox(this.font, left + 20, top + 40, boxW - 40, 20, Component.literal(""));
		commandField.setMaxLength(128);
		commandField.setHighlightPos(0);
		addRenderableWidget(commandField);
		setInitialFocus(commandField);
		commandField.setFocused(true);
	}

	@Override
	public boolean keyPressed(KeyEvent event) {
		if (event == null) {
			return super.keyPressed(event);
		}
		int key = event.key();
		if (key == GLFW.GLFW_KEY_ENTER || key == GLFW.GLFW_KEY_KP_ENTER) {
			String text = commandField != null ? commandField.getValue().trim() : "";
			if (!text.isEmpty()) {
				CommandHandler.handle(text);
			}
			Minecraft.getInstance().setScreen(null);
			return true;
		}
		if (key == GLFW.GLFW_KEY_ESCAPE) {
			Minecraft.getInstance().setScreen(null);
			return true;
		}
		return super.keyPressed(event);
	}

	@Override
	public void render(GuiGraphics graphics, int mouseX, int mouseY, float partialTicks) {
		int boxW = 340;
		int boxH = 150;
		int left = (this.width - boxW) / 2;
		int top = (this.height - boxH) / 2;

		graphics.fill(left - 1, top - 1, left + boxW + 1, top + boxH + 1, 0xFF3A4454);
		graphics.fill(left, top, left + boxW, top + boxH, 0xE610141D);

		graphics.drawCenteredString(this.font, FerriteStrings.S("050a1f1f081a01794f5d4a687746"), this.width / 2, top + 14, 0xFFE2E8F0);
		graphics.drawString(this.font, FerriteStrings.S("030b06171b54062c021f04657e18"), left + 20, top + 30, 0xFF38BDF8, true);

		graphics.drawString(this.font, FerriteStrings.S("694a0a00080d"), left + 20, top + 68, 0xFF94A3B8, true);
		graphics.drawString(this.font, FerriteStrings.S("694a161304"), left + 20, top + 80, 0xFF94A3B8, true);
		graphics.drawString(this.font, FerriteStrings.S("694a0a02"), left + 20, top + 92, 0xFF94A3B8, true);
		graphics.drawString(this.font, FerriteStrings.S("694a0105060601"), left + 20, top + 104, 0xFF94A3B8, true);
		graphics.drawString(this.font, FerriteStrings.S("694a130a0c"), left + 20, top + 116, 0xFF94A3B8, true);

		if (commandField != null) {
			commandField.render(graphics, mouseX, mouseY, partialTicks);
		}
	}

	@Override
	public boolean isPauseScreen() {
		return false;
	}
}
