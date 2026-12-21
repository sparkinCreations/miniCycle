/**
 * Plugin Reset Registry — the extension point for a plugin's entry in
 * Settings → Reset Options (Task Timer's "Clear Timer History").
 *
 * A first-party plugin REGISTERS the reset through its host
 * (basicPluginSystem.js):
 *
 *   {
 *     id:                'taskTimer.clearAll',   // unique
 *     pluginId:          'taskTimer',            // filled in by the host
 *     icon:              'clock',                // utils/icons.js name
 *     labelKey:          'plugin.x',             // the button
 *     descriptionKey:    'plugin.y',             // the line under it
 *     confirmTitleKey:   'plugin.z',             // the question Settings asks first
 *     confirmMessageKey: 'plugin.w',
 *     confirmTextKey:    'plugin.v',             // the confirm button
 *     doneKey:           'plugin.u',             // the notification after it worked
 *     run:               async () => boolean     // does it; false = it failed
 *   }
 *
 * Settings draws the registered resets into its Reset Options section each
 * time it opens (settingsUIManager), asks with the plugin's wording, then
 * calls run(). The plugin does the clearing itself, so whatever it holds in
 * memory stays in step with its data. A reset goes when the plugin is
 * disabled (the host registers it as a disposer), so Reset Options offers it
 * only while the plugin is added.
 *
 * Module state, on purpose: this file is only ever imported statically (never
 * through the loader's `?v=` URL), so the plugin system and Settings share one
 * instance. Do not add it to moduleManifests.js.
 *
 * @module ui/pluginResetRegistry
 */
import { isValidPluginId } from '../utils/pluginData.js';

const RESET_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;
const KEY_FIELDS = ['labelKey', 'descriptionKey', 'confirmTitleKey', 'confirmMessageKey', 'confirmTextKey', 'doneKey'];

/** @type {Map<string, Object>} Registered resets, in registration order */
const resets = new Map();

/**
 * @param {*} def
 * @returns {string|null} Why the definition is unusable, or null when it is fine
 */
function describeProblem(def) {
    if (!def || typeof def !== 'object') return 'not an object';
    if (typeof def.id !== 'string' || !RESET_ID_PATTERN.test(def.id)) return 'invalid id';
    if (!isValidPluginId(def.pluginId)) return 'invalid pluginId';
    if (typeof def.icon !== 'string' || !def.icon) return 'an icon name is needed';
    for (const field of KEY_FIELDS) {
        if (typeof def[field] !== 'string' || !def[field]) return `${field} must be a label key`;
    }
    if (typeof def.run !== 'function') return 'run must be a function';
    return null;
}

/**
 * Register a plugin's reset. Returns the function that removes it.
 * @param {Object} def - See the module header
 * @returns {Function} Unregister
 * @throws {Error} On an unusable definition, or an id already registered
 */
export function registerPluginReset(def) {
    const problem = describeProblem(def);
    if (problem) throw new Error(`Plugin reset rejected: ${problem}`);
    if (resets.has(def.id)) throw new Error(`Plugin reset '${def.id}' is already registered`);
    const stored = Object.freeze({ ...def });
    resets.set(stored.id, stored);
    return () => {
        if (resets.get(stored.id) === stored) resets.delete(stored.id);
    };
}

/** @returns {Object[]} The registered resets, in registration order */
export function getPluginResets() {
    return [...resets.values()];
}

/**
 * @param {string} id
 * @returns {Object|null}
 */
export function getPluginReset(id) {
    return resets.get(id) || null;
}

/** Forget every reset. For boot retry and tests. */
export function clearPluginResets() {
    resets.clear();
}
