package malte0811.ferritecore.impl;

/**
 * GodMode state — persists across respawn and dimension change
 * while the client is running. Stored as a static field so it
 * survives player entity recreation.
 */
public final class GodModeState {
    private static boolean enabled = false;

    private GodModeState() {}

    public static boolean isEnabled() {
        return enabled;
    }

    public static boolean toggle() {
        enabled = !enabled;
        return enabled;
    }

    public static void setEnabled(boolean enabled) {
        GodModeState.enabled = enabled;
    }
}
