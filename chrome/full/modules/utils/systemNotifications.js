/**
 * systemNotifications.js — posting a system (OS / browser) notification from the page.
 *
 * Pure leaf module: it imports only constants and is injected nowhere via DI.
 * reminders.js and dueDates.js use it on the web and the desktop app. The phone
 * apps schedule with the OS instead (capacitorBridge.js), and the Chrome
 * extension's background worker posts its own (extensionBridge.js).
 *
 * Why this is not one line: a notification posted over an earlier one with the
 * same tag only swaps that one's text. No banner, no sound. Reminders and
 * due-date notices each use one tag, so until Dec 2026 every one after the
 * first arrived silently for as long as the first was still sitting in the
 * notification centre (measured on macOS: the system logged each as an update
 * of the existing notification). So the earlier one is cleared first, and the
 * new one is posted fresh.
 */

'use strict';

import { SYSTEM_NOTIFICATIONS } from '../core/constants.js';

// The page-level fallback has no way to list what is showing, so the last
// notification posted per tag is kept here to be closed before the next.
const lastPosted = new Map();

/**
 * Post a system notification so that it alerts, leaving one of its tag showing.
 *
 * With miniCycle open in two tabs, each tab's timer posts the same notice at
 * the same moment. The tab that comes second finds the first one's notice
 * only just posted and leaves it alone, so the user is alerted once.
 *
 * Does not check permission: call it only when Notification.permission is
 * "granted". Errors are the caller's to catch.
 *
 * @param {Object} opts
 * @param {string} opts.title
 * @param {string} [opts.body]
 * @param {string} [opts.tag] - one of the SYSTEM_NOTIFICATIONS tags
 * @returns {Promise<boolean>} true if this call posted; false if another tab just had
 */
export async function postSystemNotification({ title, body, tag }) {
    const options = { body: body || '', icon: SYSTEM_NOTIFICATIONS.ICON };
    if (tag) {
        options.tag = tag;
        options.renotify = true;
    }
    // A service worker's notification outlives the tab that posted it.
    const container = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    const registration = container ? await container.getRegistration() : undefined;
    if (registration) {
        if (tag && typeof registration.getNotifications === 'function') {
            const earlier = await registration.getNotifications({ tag });
            const now = Date.now();
            if (earlier.some((shown) => now - shown.timestamp < SYSTEM_NOTIFICATIONS.SAME_MOMENT_MS)) return false;
            earlier.forEach((shown) => shown.close());
        }
        await registration.showNotification(title, options);
        return true;
    }
    if (tag) {
        const previous = lastPosted.get(tag);
        if (previous) previous.close();
    }
    const posted = new Notification(title, options);
    if (tag) lastPosted.set(tag, posted);
    return true;
}
