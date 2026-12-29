/**
 * timeFormat.js — the one answer to "how is a time of day written?"
 *
 * Settings → Display → Time Format (`settings.timeFormat`): Automatic (the
 * default) follows the phone or computer's own 12- or 24-hour clock; 12-hour
 * and 24-hour set it for the whole app. Every time the app shows goes through
 * the formatters here, so they all agree — until Dec 2026 the recurring
 * summary and the daily-reset message always said AM/PM while the reminder
 * line followed the device, and a computer whose browser language uses AM/PM
 * offered no way to 24-hour at all (the "Use 24-hour format" box went with the
 * native time picker in v2.278).
 *
 * The applied choice lives on <html> as data-time-format, like Reduced
 * Motion's class (motionPreference.js): the pre-paint reader in miniCycle.html
 * sets it from storage before anything renders, and settingsUIManager keeps it
 * in step with the stored setting. Reading it there keeps this a pure leaf
 * that any module can import statically, before DI is wired.
 *
 * Stored times are not touched: recurring times keep their { hour, minute,
 * meridiem } shape and due times their "HH:MM". Only how they are written and
 * typed follows the setting.
 *
 * @module utils/timeFormat
 */
import { TIME_FORMAT, TIME_FORMAT_DATASET_KEY, EVENTS } from '../core/constants.js';

/** True for one of TIME_FORMAT's values. */
export function isTimeFormat(value) {
    return value === TIME_FORMAT.AUTO || value === TIME_FORMAT.H12 || value === TIME_FORMAT.H24;
}

/**
 * The stored choice, checked: anything unknown (or no value at all, every user
 * from before Dec 2026) is Automatic.
 * @param {Object|null|undefined} state - AppState.get()
 * @returns {string} a TIME_FORMAT value
 */
export function getStoredTimeFormat(state) {
    const value = state?.settings?.timeFormat;
    return isTimeFormat(value) ? value : TIME_FORMAT.AUTO;
}

/** @returns {string} the applied TIME_FORMAT value (Automatic when none is applied) */
export function getTimeFormat() {
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    const value = root ? root.dataset[TIME_FORMAT_DATASET_KEY] : undefined;
    return isTimeFormat(value) ? value : TIME_FORMAT.AUTO;
}

/**
 * Apply a choice to the page: <html data-time-format>, and EVENTS.TIME_FORMAT_CHANGED
 * on document when it changed, so time boxes swap and shown times redraw.
 * @param {string} value - a TIME_FORMAT value (anything else is Automatic)
 * @returns {boolean} true when the applied format changed
 */
export function applyTimeFormat(value) {
    if (typeof document === 'undefined') return false;
    const format = isTimeFormat(value) ? value : TIME_FORMAT.AUTO;
    const before = getTimeFormat();
    document.documentElement.dataset[TIME_FORMAT_DATASET_KEY] = format;
    if (before === format) return false;
    document.dispatchEvent(new CustomEvent(EVENTS.TIME_FORMAT_CHANGED, { detail: { format } }));
    return true;
}

/**
 * Intl options with the hour cycle the format asks for. Automatic leaves the
 * locale's own; 24-hour is `hourCycle: 'h23'` ("00:30", never "24:30").
 * @param {Object} options - Intl.DateTimeFormat options with an hour
 * @param {string} [format] - a TIME_FORMAT value; the applied one by default
 * @returns {Object}
 */
export function withHourCycle(options, format = getTimeFormat()) {
    const out = { ...options };
    delete out.hour12;
    delete out.hourCycle;
    if (format === TIME_FORMAT.H12) out.hour12 = true;
    else if (format === TIME_FORMAT.H24) out.hourCycle = 'h23';
    return out;
}

/**
 * True when times are written on a 24-hour clock: the choice, or for
 * Automatic what the device's locale does.
 * @param {string} [format]
 * @returns {boolean}
 */
export function uses24Hour(format = getTimeFormat()) {
    if (format === TIME_FORMAT.H24) return true;
    if (format === TIME_FORMAT.H12) return false;
    try {
        const resolved = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
        if (resolved.hourCycle) return resolved.hourCycle === 'h23' || resolved.hourCycle === 'h24';
        return resolved.hour12 === false;
    } catch {
        return false;
    }
}

/**
 * A time of day: "1:30 PM" or "13:30".
 * @param {Date|number} date
 * @param {Object} [options] - Intl options for the time part (hour / minute / second)
 * @returns {string}
 */
export function formatTimeOfDay(date, options = { hour: 'numeric', minute: '2-digit' }) {
    return new Intl.DateTimeFormat(undefined, withHourCycle(options)).format(date instanceof Date ? date : new Date(date));
}

/**
 * An hour and minute on the clock (no date): "9:00 AM" or "09:00".
 * @param {number} hour24 - 0–23
 * @param {number} minute - 0–59
 * @returns {string}
 */
export function formatClockTime(hour24, minute) {
    return formatTimeOfDay(new Date(2000, 0, 1, hour24, minute));
}

/**
 * A date with its time: "Dec 28, 1:30 PM" or "Dec 28, 13:30".
 * @param {Date|number} date
 * @param {Object} [options] - Intl options; must include an hour
 * @returns {string}
 */
export function formatDateTime(date, options = { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) {
    return new Intl.DateTimeFormat(undefined, withHourCycle(options)).format(date instanceof Date ? date : new Date(date));
}
