/**
 * Plugin Catalog — the allowlist of first-party plugins.
 *
 * A plugin exists for miniCycle only if it is listed here. Each entry names a
 * DEFERRED module in moduleManifests.js, so plugin code is always a file that
 * shipped with this build (precached, covered by the DI and offline gates) —
 * never a URL, never something a backup or a routine file can introduce. An id
 * found in stored data that is not in this list stays what pluginData.js makes
 * it: opaque, kept, and never run.
 *
 * Entry fields:
 *   id             stable id; also the key of the plugin's data namespace
 *   moduleName     deferred manifest module whose init returns the definition
 *                  ({ id, onLoad(host), onUnload(host), onEvent(event, host) })
 *   version        the plugin's code version (stamped as lastUsedPluginVersion)
 *   dataVersion    the newest data version this code reads. Stored data with a
 *                  higher one came from a newer build and is left alone.
 *   icon           utils/icons.js name, shown in Customize Task Buttons
 *   nameKey        defaultLabels.js key for its name
 *   descriptionKey defaultLabels.js key for the one-line description
 *   devOnly        listed only on the local dev server (see isDevHost)
 *   routineData    optional: the stores inside the plugin's `data` that are
 *                  keyed by routine id and hold what it recorded FOR that
 *                  routine (Task Timer's times). Naming them is all it takes
 *                  for that record to travel with the routine: into a routine
 *                  file that carries history, and out of one under the
 *                  imported routine's new id, with no plugin code running
 *                  (utils/pluginData.js exportRoutinePluginData,
 *                  replaceRoutinePluginData). A store name is written into
 *                  .mcyc files, so one that has shipped keeps importing: a
 *                  rename needs a new dataVersion and a reader for the old name
 *                  (MCYC_FILE_FORMAT.md, Compatibility commitment). Leave out
 *                  what belongs to the device and not to the routine's record.
 *   announce       optional `{ since }` (a time in ms). Offer the plugin once,
 *                  in its introduction a moment after launch, to people whose
 *                  document was created before `since` and who have never
 *                  added it (ui/pluginAnnouncement.js). `since` is the day the
 *                  announcement ships: anyone who starts later had the plugin
 *                  from their first day and is not told it is new. Never a
 *                  date still to come: until it passed, everyone would count
 *                  as returning, a brand-new user included.
 *   defaultButton  true: once the plugin is added, its task button is one of a
 *                  routine's default task buttons — a routine created, imported
 *                  or duplicated afterwards shows it, and Default in Customize
 *                  Task Buttons turns it back on. Removing the plugin ends that
 *                  (pluginController.js). Without it the button shows only
 *                  where the user turns it on.
 *   settings       optional settings the user can change, once the plugin is
 *                  added: [{ id, labelKey, descriptionKey, default, place }],
 *                  each a switch, or with `type: 'length'`, `min`, `max` and
 *                  `hintKey` a length in seconds, set in the Edit timer window
 *                  (PLUGIN_SETTING_TYPES). Optional `groupKey` (and `groupIcon`,
 *                  an ICONS name): settings that share one are drawn under a
 *                  small heading of that name, so a plugin with two parts says
 *                  which a setting is for (Task Timer's Timer and Stopwatch).
 *                  Settings of one group sit next to each other in the list. `place` is one of PLUGIN_SETTING_PLACES: where in
 *                  the app the switch is offered, beside the app's own switches
 *                  of the same kind. Not in Customize Task Buttons: that window
 *                  chooses which buttons a task has, and a plugin's settings are
 *                  about more than its button (Dec 2026). The choice is stored
 *                  in the plugin's namespace (`settings`, pluginData.js) and
 *                  read by the plugin with host.getSetting(id).
 *
 * Task Timer (other/taskTimerPlugin.js) is the first released entry
 * (docs/future-work/MINICYCLE_PLUGIN_SYSTEM_AND_TASK_TIMER_PLAN.md, Milestone
 * D). The sample button stays dev-only, as the small plugin to debug the
 * plumbing with.
 *
 * Pure: no DOM, no DI, no storage access.
 *
 * @module other/pluginCatalog
 */

import { LIMITS } from '../core/constants.js';

/**
 * Where a plugin setting's switch is offered: with the app's own switches of
 * its kind. What shows on screen in Personalization → Layout; what the plugin
 * does in Settings → Behavior (Dec 2026, Task Timer's Start the Next Task
 * Automatically). The Plugins window opens each place from the plugin's card.
 */
export const PLUGIN_SETTING_PLACES = Object.freeze({
    LAYOUT: 'layout',       // Personalization → Layout, under Show Help Window (preferencesManager.js): what shows
    SETTINGS: 'settings'    // Settings → Plugins (settingsUIManager.js): what the plugin does
});

/**
 * What a plugin setting holds. A switch (the default: no `type`), or a length
 * in whole seconds within `min`..`max`, drawn as the length and a Set button
 * that opens the Edit timer window (Dec 2026, Task Timer's Default Timer
 * Length). A length is offered only in Settings.
 */
export const PLUGIN_SETTING_TYPES = Object.freeze({
    TOGGLE: 'toggle',
    LENGTH: 'length'
});

export const FIRST_PARTY_PLUGINS = Object.freeze([
    Object.freeze({
        id: 'taskTimer',
        moduleName: 'taskTimerPlugin',
        // 1.1.0 (Dec 2026): two buttons, the Stopwatch and the Timer. Data
        // stamped with an older version belongs to someone told once (taskTimerPlugin).
        version: '1.1.0',
        dataVersion: 1,             // TIMER_DATA_VERSION in taskTimerModel.js; a test keeps the two equal
        icon: 'clock',
        nameKey: 'plugin.taskTimerName',
        descriptionKey: 'plugin.taskTimerDescription',
        // Announced to people who were using miniCycle before 20 Dec 2026.
        announce: Object.freeze({ since: Date.UTC(2026, 11, 20) }),
        // Once added, a default task button (the user's call, Dec 2026).
        defaultButton: true,
        // The times of a routine (taskTimerModel.js, "Shape"): its cycle in
        // progress, its finished cycles, its To-Do tasks still in the list and
        // the ones that left it. Not `running` (one run, app-wide, of this
        // device), `countdowns` (where each Timer stands right now) or
        // `buttons` (which timer buttons the routine shows here).
        routineData: Object.freeze(['open', 'cycles', 'todo', 'todoDone']),
        // It posts system notifications (the Timer's "Time's up"), so the
        // Reminders window says so under System Notifications, the switch
        // they follow (basicPluginSystem.scheduleSystemNotice).
        systemNoticeNoteKey: 'reminders.timerNote',
        settings: Object.freeze([
            // Off: the cycle time shows in the Help window (when that is on).
            // On: in a strip under the task list, and the Help window is left alone.
            Object.freeze({
                id: 'showStrip',
                labelKey: 'plugin.taskTimerShowStrip',
                descriptionKey: 'plugin.taskTimerShowStripDescription',
                default: false,
                // What shows on screen, like Show Help Window beside it.
                place: PLUGIN_SETTING_PLACES.LAYOUT
            }),
            // What a Timer starts at when the hourglass gives a task one: the
            // task keeps it after (taskTimerModel withCountdownShown).
            Object.freeze({
                id: 'countdownDefault',
                type: PLUGIN_SETTING_TYPES.LENGTH,
                labelKey: 'plugin.taskTimerDefaultLength',
                descriptionKey: 'plugin.taskTimerDefaultLengthDescription',
                default: LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S,
                min: 1,
                max: LIMITS.TASK_TIMER_COUNTDOWN_MAX_S,
                // The line under the boxes in the Edit timer window it opens.
                hintKey: 'plugin.taskTimerDefaultLengthHint',
                place: PLUGIN_SETTING_PLACES.SETTINGS,
                groupKey: 'plugin.taskTimerGroupTimer',
                groupIcon: 'hourglass'
            }),
            // On (the default): Timer ▶ starts the task's Stopwatch too, and
            // the Timer's pause (or Reset) pauses it; the Stopwatch's pause
            // leaves the Timer counting. Off: the two run separately
            // (taskTimerPlugin.js toggleCountdown).
            Object.freeze({
                id: 'timerStartsStopwatch',
                labelKey: 'plugin.taskTimerLinkStopwatch',
                descriptionKey: 'plugin.taskTimerLinkStopwatchDescription',
                default: true,
                place: PLUGIN_SETTING_PLACES.SETTINGS,
                groupKey: 'plugin.taskTimerGroupTimer',
                groupIcon: 'hourglass'
            }),
            // On: checking off the task being timed starts the next one: its
            // Stopwatch, and its Timer if it has one; a Timer moving on alone
            // skips to the next task that has a Timer (taskTimerPlugin.js
            // nextTaskFor, taskTimerModel taskCompleted). Off: both stop with it.
            Object.freeze({
                id: 'startNextTask',
                labelKey: 'plugin.taskTimerStartNext',
                descriptionKey: 'plugin.taskTimerStartNextDescription',
                default: false,
                // What the timer does, so with the app's own behaviour switches.
                place: PLUGIN_SETTING_PLACES.SETTINGS,
                groupKey: 'plugin.taskTimerGroupBoth'
            })
        ])
    }),
    Object.freeze({
        id: 'sampleButton',
        moduleName: 'sampleButtonPlugin',
        version: '1.0.0',
        dataVersion: 1,
        icon: 'star',
        nameKey: 'plugin.sampleButtonName',
        descriptionKey: 'plugin.sampleButtonDescription',
        devOnly: true
    })
]);

/**
 * How a plugin request ended (pluginController.js returns these; the
 * customizer turns them into messages). Lives here because this file is only
 * ever imported statically, so both sides share one copy.
 */
export const PLUGIN_RESULT = Object.freeze({
    OK: 'ok',
    UNKNOWN: 'unknown',             // not in this build's catalog
    NEWER_DATA: 'newer-data',       // stored data came from a newer plugin version
    NOT_SAVED: 'not-saved',         // the choice could not be stored
    LOAD_FAILED: 'load-failed',     // the plugin's code could not be started
    NOT_ADDED: 'not-added'          // per-routine change for a plugin that is not added
});

/**
 * True only on the local development server: plain http on localhost or a LAN
 * address (phone testing). Every shipped build is something else — https on
 * minicycle.app, `https://localhost` in the Android app, `capacitor://` on
 * iOS, `app://` on desktop, `chrome-extension://` in the extension — so a
 * devOnly plugin cannot appear in any of them.
 * @param {{protocol?: string, hostname?: string}} [loc]
 * @returns {boolean}
 */
export function isDevHost(loc = globalThis.location) {
    if (!loc || loc.protocol !== 'http:') return false;
    const host = loc.hostname || '';
    return host === 'localhost' || /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

/**
 * The plugins this build offers on this host.
 * @param {Object} [options]
 * @param {boolean} [options.devHost] - Override host detection (tests)
 * @param {ReadonlyArray<Object>} [options.catalog] - Override the list (tests)
 * @returns {Object[]}
 */
export function listAvailablePlugins({ devHost = isDevHost(), catalog = FIRST_PARTY_PLUGINS } = {}) {
    return catalog.filter(entry => devHost || entry.devOnly !== true);
}

/**
 * One offered plugin by id, or null. An id that is unknown — or dev-only on a
 * released build — is not offered, so it is never loaded.
 * @param {string} id
 * @param {Object} [options] - Same as listAvailablePlugins
 * @returns {Object|null}
 */
export function getCatalogEntry(id, options) {
    return listAvailablePlugins(options).find(entry => entry.id === id) || null;
}

/** A setting's kind (PLUGIN_SETTING_TYPES): a switch unless it says it is a length. */
export function pluginSettingType(setting) {
    return setting && setting.type === PLUGIN_SETTING_TYPES.LENGTH ? PLUGIN_SETTING_TYPES.LENGTH : PLUGIN_SETTING_TYPES.TOGGLE;
}

/**
 * True when `value` is one the setting can hold: on or off for a switch, a
 * whole number of seconds in its range for a length.
 */
export function isPluginSettingValue(setting, value) {
    if (pluginSettingType(setting) === PLUGIN_SETTING_TYPES.TOGGLE) return typeof value === 'boolean';
    return Number.isInteger(value) && value >= setting.min && value <= setting.max;
}

/**
 * The settings a catalog entry offers (never undefined).
 * @param {Object|null} entry
 * @returns {ReadonlyArray<{id: string, labelKey: string, descriptionKey: string, default: (boolean|number), type?: string, min?: number, max?: number}>}
 */
export function getPluginSettingDefinitions(entry) {
    return entry && Array.isArray(entry.settings) ? entry.settings : [];
}
