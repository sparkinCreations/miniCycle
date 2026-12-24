/**
 * UI Effects Module (DI-Pure)
 *
 * Handles visual effects and animations including:
 * - The task-check logo flash (a glowing disc behind the logo)
 * - Visual indicators for user actions
 *
 * @module modules/ui/uiEffects
 */

import { createDIModule, required, optional, createFallback } from '../core/diBase.js';
import { DOM_SELECTORS, DOM_CLASSES, Z_INDEX, UI_TIMEOUTS } from '../core/constants.js';
import { prefersReducedMotion } from '../utils/motionPreference.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

/**
 * @typedef {Object} UIEffectsDeps
 * @property {Function} querySelector - DOM query function
 */

const di = createDIModule('UIEffects', {
    querySelector: optional((sel) => document.querySelector(sel))
});

/**
 * Set dependencies for UIEffects module
 * @param {UIEffectsDeps} dependencies - Injected dependencies
 * @returns {void}
 */
export const setUIEffectsDependencies = (dependencies) => di.setDependencies(dependencies);

// ============================================================================
// MODULE IMPLEMENTATION
// ============================================================================

/** The flash's colour when no checkbox fill is set (header.css reads it). */
const LOGO_FLASH_FALLBACK_VAR = '--logo-flash-fallback';

/** The flash showing now: the logo it is on and the timer that ends it. */
let _flash = null;

/** End the flash showing now, if any: its timer, its class, its colour. */
function endLogoFlash() {
    if (!_flash) return;
    clearTimeout(_flash.timer);
    _flash.logo.classList.remove(DOM_CLASSES.LOGO_FLASH);
    _flash.logo.style.removeProperty(LOGO_FLASH_FALLBACK_VAR);
    _flash = null;
}

/**
 * The task-check flash: a disc of the checkbox colour behind the logo, with
 * a soft glow, for `duration` ms (DOM_CLASSES.LOGO_FLASH; header.css draws
 * it). The colour is the Personalization checkbox fill (--pref-checkbox-bg,
 * read by the CSS), else `color`, else the theme's success colour.
 *
 * Round, as it was until Sep 2025 (TaskCycle's round logo), and painted
 * BEHIND the logo: rounding the image's own corners crops the picture, and
 * today's check mark and ring reach into its corners. A 6px square from
 * Sep 2025 to Dec 2026.
 *
 * A second check inside the duration starts the flash over and keeps it on
 * for its own full duration: the timer is the module's own. (It lived in two
 * dependency hooks nothing supplied after Apr 2026, so the first check's
 * timer cut the second flash short.)
 *
 * @param {string|null} [color=null] - Fallback colour when no checkbox fill is set
 * @param {number} [duration=UI_TIMEOUTS.LOGO_FLASH] - How long the flash shows (ms)
 * @returns {void}
 */
export function triggerLogoBackground(color = null, duration = UI_TIMEOUTS.LOGO_FLASH) {
    const deps = di.resolve();

    // Target the specific logo image (not the app name)
    const logo = deps.querySelector(DOM_SELECTORS.HEADER_BRANDING_LOGO);
    if (!logo) return;

    endLogoFlash();
    if (typeof color === 'string' && color) logo.style.setProperty(LOGO_FLASH_FALLBACK_VAR, color);
    void logo.offsetWidth;   // restart the glow when checks come quickly
    logo.classList.add(DOM_CLASSES.LOGO_FLASH);
    _flash = { logo, timer: setTimeout(endLogoFlash, duration) };
}

/**
 * Module init for the loader (findInitFunction). Nothing to set up; it is
 * here so the loader keeps the handle and destroyAllModules reaches the
 * flash's timer on a boot retry.
 * @returns {{destroy: Function}}
 */
export function initUiEffects() {
    return { destroy: destroyUiEffects };
}

/** Undo initUiEffects: end a flash still showing (its timer and class). */
export function destroyUiEffects() {
    endLogoFlash();
}

/**
 * Triggers a scan line effect on the logo (used for to-do mode task clearing).
 * A blue rectangle sweeps from top to bottom of the logo.
 *
 * @param {number} [duration=400] - The duration (in milliseconds) of the scan animation.
 * @returns {void}
 */
export function triggerLogoScan(duration = 400) {
    const deps = di.resolve();
    const logo = deps.querySelector(DOM_SELECTORS.HEADER_BRANDING_LOGO);

    if (logo) {
        // Get logo's exact screen position
        const logoRect = logo.getBoundingClientRect();

        // Get clear button color from personalization settings, fallback to blue
        const clearBtnColor = getComputedStyle(document.documentElement)
            .getPropertyValue('--pref-clear-btn')
            .trim() || '#3b82f6';

        // Create scan line element - bold rectangle with fixed positioning and glow
        const scanLine = document.createElement('div');
        scanLine.style.cssText = `
            position: fixed;
            left: ${logoRect.left}px;
            top: ${logoRect.top}px;
            width: ${logoRect.width}px;
            height: 5px;
            background: linear-gradient(90deg, transparent, ${clearBtnColor}, ${clearBtnColor}, ${clearBtnColor}, transparent);
            box-shadow: 0 0 8px ${clearBtnColor}, 0 0 15px ${clearBtnColor}99;
            border-radius: 2px;
            z-index: ${Z_INDEX.MODAL};
            pointer-events: none;
        `;

        // Add scan line to body for reliable positioning
        document.body.appendChild(scanLine);

        // Skip animation frames if user prefers reduced motion
        if (prefersReducedMotion()) {
            scanLine.remove();
            return;
        }

        // Animate from top to bottom
        const startTime = performance.now();
        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);

            scanLine.style.top = `${logoRect.top + (logoRect.height * progress)}px`;

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                scanLine.remove();
            }
        };

        requestAnimationFrame(animate);
    }
}

