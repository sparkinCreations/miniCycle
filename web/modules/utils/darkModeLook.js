/**
 * What dark mode is hiding.
 *
 * Dark mode paints its own colours: a colour preset, colours the user picked in
 * Personalization, and an unlockable theme's colours (Habit Tracker, Fitness…)
 * only show in light mode. Nothing said so, and a theme picked while dark mode
 * was on looked like it had done nothing (Dec 2026). This names what is hidden
 * so the notice in Personalization and the notifications can say so.
 *
 * An unlockable theme wins over custom colours: while one is on, the custom
 * colours are not shown in light mode either.
 *
 * @module utils/darkModeLook
 */

import { DOM_IDS, DOM_CLASSES } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { hasCustomColors } from '../ui/quickPresetData.js';

/**
 * @param {Object|null|undefined} settings - state.settings
 * @param {HTMLElement|null|undefined} root - <html>, which carries data-vocab-theme
 * @returns {{ kind: 'theme', name: string } | { kind: 'colors' } | null}
 *   What light mode would show that dark mode does not, or null when the look
 *   is the default one either way.
 */
export function lookHiddenByDarkMode(settings, root) {
    const themeId = root?.dataset?.vocabTheme;
    if (themeId && themeId !== 'classic') {
        return { kind: 'theme', name: root.dataset.vocabThemeName || themeId };
    }
    return hasCustomColors(settings) ? { kind: 'colors' } : null;
}

/**
 * @param {HTMLElement|null|undefined} body
 * @returns {boolean} Whether dark mode is on.
 */
export function isDarkModeOn(body) {
    return !!body?.classList.contains(DOM_CLASSES.DARK_MODE);
}

/**
 * Leave dark mode the way the moon button does: through the Settings switch, so
 * the saved setting, every other switch, the button's icon and the spoken
 * state all follow (themeManager.toggleDarkMode).
 * @param {(id: string) => HTMLElement|null} getElementById
 * @returns {boolean} false when dark mode was not on, or there is no switch.
 */
export function switchToLightMode(getElementById) {
    const toggle = getElementById(DOM_IDS.DARK_MODE_TOGGLE);
    if (!toggle || !toggle.checked) return false;
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    return true;
}

/**
 * The "Switch to light mode" button a notification about a hidden look carries
 * (showNotification's actionButton option).
 * @param {(id: string) => HTMLElement|null} getElementById
 * @returns {{ label: string, onClick: Function }}
 */
export function lightModeAction(getElementById) {
    return { label: getLabel('nav.darkModeHintOff'), onClick: () => switchToLightMode(getElementById) };
}
