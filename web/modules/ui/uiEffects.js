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
import { DOM_SELECTORS, DOM_CLASSES, Z_INDEX } from '../core/constants.js';
import { prefersReducedMotion } from '../utils/motionPreference.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

/**
 * @typedef {Object} UIEffectsDeps
 * @property {Function} querySelector - DOM query function
 * @property {Function} [getLogoTimeoutId] - Get current timeout ID
 * @property {Function} [setLogoTimeoutId] - Set timeout ID for cleanup
 */

const di = createDIModule('UIEffects', {
    querySelector: optional((sel) => document.querySelector(sel)),
    getLogoTimeoutId: optional(() => null),
    setLogoTimeoutId: optional(() => {})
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

/**
 * The task-check flash: a disc of the checkbox colour behind the logo, with
 * a soft glow, for `duration` ms (DOM_CLASSES.LOGO_FLASH; header.css draws
 * it). The colour is the Personalization checkbox fill (--pref-checkbox-bg,
 * read by the CSS); `color` is used only when none is set.
 *
 * Round, as it was until Sep 2025 (TaskCycle's round logo), and painted
 * BEHIND the logo: rounding the image's own corners crops the picture, and
 * today's check mark and ring reach into its corners. A 6px square from
 * Sep 2025 to Dec 2026.
 *
 * @param {string} [color='green'] - Fallback colour when no checkbox fill is set.
 * @param {number} [duration=300] - How long the flash shows (ms).
 * @returns {void}
 */
export function triggerLogoBackground(color = 'green', duration = 300) {
    const deps = di.resolve();

    // Target the specific logo image (not the app name)
    const logo = deps.querySelector(DOM_SELECTORS.HEADER_BRANDING_LOGO);
    if (!logo) return;

    // A flash still showing ends now; this one starts over.
    const currentTimeoutId = deps.getLogoTimeoutId?.();
    if (currentTimeoutId) {
        clearTimeout(currentTimeoutId);
        deps.setLogoTimeoutId?.(null);
    }

    logo.style.setProperty(LOGO_FLASH_FALLBACK_VAR, color);
    logo.classList.remove(DOM_CLASSES.LOGO_FLASH);
    void logo.offsetWidth;   // restart the glow when checks come quickly
    logo.classList.add(DOM_CLASSES.LOGO_FLASH);

    const newTimeoutId = setTimeout(() => {
        logo.classList.remove(DOM_CLASSES.LOGO_FLASH);
        logo.style.removeProperty(LOGO_FLASH_FALLBACK_VAR);
        deps.setLogoTimeoutId?.(null);
    }, duration);

    deps.setLogoTimeoutId?.(newTimeoutId);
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

