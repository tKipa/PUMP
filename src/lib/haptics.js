/** Subtle vibration feedback. No-ops when unsupported or disabled. */
export function haptic(pattern, enabled = true) {
    if (!enabled)
        return;
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function")
        return;
    try {
        navigator.vibrate(pattern);
    }
    catch {
        /* ignore */
    }
}
export const HAPTIC_BUY = [12, 40, 18];
export const HAPTIC_CASHOUT = [18, 30, 28];
