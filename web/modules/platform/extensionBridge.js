/**
 * extensionBridge.js — the single point of contact with the Chrome extension shell.
 *
 * Pure leaf module, the extension twin of capacitorBridge.js and
 * desktopBridge.js: it imports nothing from other app modules and is injected
 * nowhere via DI. Import it directly. It ships verbatim in the web app and in
 * every packaged build (chrome/full is generated from web/ by
 * scripts/build-chrome-full.cjs), so this file is identical everywhere.
 *
 * The contract that keeps the web app safe: `chrome.runtime.id` exists only on
 * an extension's own pages. On the web, on the desktop and inside the Capacitor
 * apps it does not, so `isExtensionApp()` is false and callers keep their
 * existing behaviour unchanged.
 *
 * Why notifications need this at all: an extension page is not a website. The
 * web's `Notification.requestPermission()` has nothing to ask there — whether
 * the page may notify is decided by the extension's own "notifications"
 * permission. The manifest lists it as OPTIONAL (asked for when the user turns
 * notifications on, never at install, so an update cannot switch anybody's
 * extension off until they re-approve it), and this module is where it is
 * asked for. Once granted, `Notification.permission` reads "granted" on the
 * extension's pages and the app's ordinary web paths work as they are.
 * See chrome/BUILD_AND_DIFFERENCES.md.
 */

'use strict';

/** The extension permission that lets the extension's pages post notifications. */
const NOTIFICATIONS_PERMISSION = Object.freeze({ permissions: ['notifications'] });

function api() {
    // globalThis avoids a hard window.* reference (also works in workers).
    return typeof globalThis !== 'undefined' ? globalThis.chrome : undefined;
}

/** True only on the Chrome extension's own pages. False on the web and in every other shell. */
export function isExtensionApp() {
    const chromeApi = api();
    return !!(chromeApi && chromeApi.runtime && typeof chromeApi.runtime.id === 'string' && chromeApi.runtime.id);
}

/**
 * Does the extension hold its notifications permission right now?
 * @returns {Promise<boolean>} false outside the extension
 */
export async function hasExtensionNotificationPermission() {
    if (!isExtensionApp()) return false;
    const permissions = api().permissions;
    if (!permissions || typeof permissions.contains !== 'function') return false;
    try {
        return (await permissions.contains(NOTIFICATIONS_PERMISSION)) === true;
    } catch (e) {
        console.warn('[extensionBridge] reading the notifications permission failed:', e);
        return false;
    }
}

/**
 * Ask Chrome for the extension's notifications permission. Chrome shows its
 * own dialog and only inside a user action, so call this straight from the
 * click that turns notifications on. Already granted: resolves without a dialog.
 * @returns {Promise<'granted'|'denied'|'unsupported'>} the same words
 *   Notification.requestPermission() answers with, plus 'unsupported' outside
 *   the extension or on a build whose manifest does not offer the permission
 */
export async function requestExtensionNotificationPermission() {
    if (!isExtensionApp()) return 'unsupported';
    const permissions = api().permissions;
    if (!permissions || typeof permissions.request !== 'function') return 'unsupported';
    try {
        return (await permissions.request(NOTIFICATIONS_PERMISSION)) === true ? 'granted' : 'denied';
    } catch (e) {
        // Thrown (not answered "no") when the manifest does not list the
        // permission as optional, or the call came from outside a user action.
        console.warn('[extensionBridge] requesting the notifications permission failed:', e);
        return 'unsupported';
    }
}
