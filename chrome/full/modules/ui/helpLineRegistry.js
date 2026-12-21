/**
 * Help Line Registry — the extension point for a plugin's line in the Help
 * window (ui/helpWindowManager.js).
 *
 * The Help window rests on its status line ("6 tasks remaining • 3 cycles
 * completed • ~6 KB") between temporary messages. A first-party plugin may
 * offer a line of its own to rest on instead — Task Timer's running cycle
 * time — by REGISTERING a definition through its host (basicPluginSystem.js):
 *
 *   {
 *     id:       'taskTimer.line',            // unique
 *     pluginId: 'taskTimer',                 // whose routine opt-in decides visibility
 *     render:   (ctx) => HTMLElement|null,   // ctx = { routineId }; null = nothing to show now
 *     onTap:    (ctx) => boolean,            // optional; true = the plugin handled the tap
 *     tapLabelKey: (ctx) => string|null      // optional; the label key naming what a tap does
 *                                            // while onTap would take it (for the window's
 *                                            // keyboard / screen-reader button)
 *   }
 *
 * While a plugin has a line, the window rests on it. Temporary messages still
 * take the window for their time and the line comes back after them. A tap
 * steps on: the plugin's line → the status line → the last message → the
 * plugin's line (helpWindowManager._activate). A button inside the line is
 * the plugin's own and does not count as a tap on the window.
 *
 * render() is called whenever the window re-reads the routine, so it must be
 * cheap; a plugin hands back the same element every time and updates it in
 * place (a running time is rewritten by the plugin's own tick).
 *
 * A line is offered only in routines the user turned the plugin on for:
 * state.plugins[pluginId].requestedEnabled and enabledRoutineIds. Nothing
 * registered means the window is exactly what it was before plugins existed.
 *
 * Module state, on purpose: this file is only ever imported statically (never
 * through the loader's `?v=` URL), so helpWindowManager and the plugin system
 * share one instance. Do not add it to moduleManifests.js.
 *
 * @module ui/helpLineRegistry
 */

import { getPluginNamespace, isValidPluginId } from '../utils/pluginData.js';

const LINE_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;

/** @type {Map<string, Object>} Registered definitions, in registration order */
const definitions = new Map();

/** The Help window's "look again" callback, or null while no window is listening. */
let listener = null;

/**
 * @param {*} def
 * @returns {string|null} Why the definition is unusable, or null when it is fine
 */
function describeProblem(def) {
    if (!def || typeof def !== 'object') return 'not an object';
    if (typeof def.id !== 'string' || !LINE_ID_PATTERN.test(def.id)) return 'invalid id';
    if (!isValidPluginId(def.pluginId)) return 'invalid pluginId';
    if (typeof def.render !== 'function') return 'render must be a function';
    if (def.onTap !== undefined && typeof def.onTap !== 'function') return 'onTap must be a function';
    if (def.tapLabelKey !== undefined && typeof def.tapLabelKey !== 'function') return 'tapLabelKey must be a function';
    return null;
}

/** Tell the Help window to look again. A listener that throws is logged, never thrown at a plugin. */
function notify() {
    if (typeof listener !== 'function') return;
    try {
        listener();
    } catch (error) {
        console.error('Help line listener failed', error);
    }
}

/**
 * Register a Help window line. Returns the function that removes it again;
 * the window is told both times.
 * @param {Object} def - See the module header
 * @returns {Function} Unregister
 * @throws {Error} On an unusable definition or an id that is already taken
 */
export function registerHelpLine(def) {
    const problem = describeProblem(def);
    if (problem) throw new Error(`Help line rejected: ${problem}`);
    if (definitions.has(def.id)) throw new Error(`Help line '${def.id}' is already registered`);
    const stored = Object.freeze({ ...def });
    definitions.set(stored.id, stored);
    notify();
    return () => {
        if (definitions.get(stored.id) !== stored) return;
        definitions.delete(stored.id);
        notify();
    };
}

/**
 * The plugin line to rest on for one routine: the first registered definition
 * the user turned on for that routine whose render() returns an element. A
 * plugin whose render() throws is skipped.
 * @param {Object|null} state - AppState.get()
 * @param {string|null} routineId
 * @returns {{def: Object, element: HTMLElement}|null}
 */
export function getHelpLine(state, routineId) {
    if (definitions.size === 0 || !routineId) return null;
    for (const def of definitions.values()) {
        const ns = getPluginNamespace(state, def.pluginId);
        const offered = !!ns && ns.requestedEnabled === true
            && Array.isArray(ns.enabledRoutineIds) && ns.enabledRoutineIds.includes(routineId);
        if (!offered) continue;
        try {
            const element = def.render({ routineId });
            if (element instanceof HTMLElement) {
                element.dataset.helpLine = def.id;
                return { def, element };
            }
        } catch (error) {
            console.error(`Help line '${def.id}' failed to render`, error);
        }
    }
    return null;
}

/**
 * A plugin's state changed in a way that shows or hides its line (its tick
 * rewrites a running time by itself): have the Help window look again.
 */
export function refreshHelpLines() {
    notify();
}

/**
 * The Help window registers itself here; null when it is torn down.
 * @param {Function|null} fn
 */
export function setHelpLineListener(fn) {
    listener = typeof fn === 'function' ? fn : null;
}

/**
 * Has the user left the Help window on? (Settings / Personalization switch.)
 * The one place that reads the setting: the window itself and a plugin
 * deciding where to show something both ask here.
 * @param {Object|null|undefined} state - AppState.get()
 * @returns {boolean}
 */
export function isHelpWindowOn(state) {
    return state?.settings?.customColors?.showHelpWindow !== false;
}

/**
 * Forget every definition. For boot retry and tests. The listener stays: it
 * belongs to the Help window, not to a plugin.
 */
export function clearHelpLines() {
    definitions.clear();
    notify();
}
