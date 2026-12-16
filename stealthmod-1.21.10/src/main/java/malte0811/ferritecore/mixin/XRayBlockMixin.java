package malte0811.ferritecore.mixin;

import malte0811.ferritecore.impl.XRayBlocks;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.RenderShape;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Block.class)
public abstract class XRayBlockMixin {

	@Inject(
		method = "getRenderShape",
		at = @At("HEAD"),
		cancellable = true,
		require = 0
	)
	private void onGetRenderShape(BlockState state, CallbackInfoReturnable<RenderShape> cir) {
		if (XRayBlocks.isEnabled() && !XRayBlocks.isBlockVisible(state)) {
			cir.setReturnValue(RenderShape.INVISIBLE);
		}
	}
}
