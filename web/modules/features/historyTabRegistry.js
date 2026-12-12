/**
 * History Tab Registry — the extension point for a plugin's tab in the History
 * modal (features/historyManager.js), beside Events and Cleared Tasks.
 *
 * The third place a first-party plugin may put UI (the others are a task
 * button, task/taskOptionRegistry.js, and a strip in the routine card,
 * ui/routineFooterRegistry.js). A plugin REGISTERS a definition through its
 * host (basicPluginSystem.js) instead of reaching into the modal:
 *
 *   {
 *     id:         'taskTimer.times',          // unique; also the tab's data-tab value
 *     pluginId:   'taskTimer',                // whose routine opt-in decides visibility
 *     icon:       'clock',                    // a name from utils/icons.js
 *     labelKey:   'plugin.taskTimerTab',      // a defaultLabels.js key: the tab's name
 *     hasContent: (ctx) => boolean,           // optional; false = no tab in this routine
 *     render:     (ctx) => HTMLElement|null   // ctx = { routineId, isRefresh }
 *   }
 *
 * historyManager lists the tabs when the modal opens and hands the panel over
 * with showHistoryTab(); a plugin asks for a redraw (through its host) when
 * its own state changed, and gets one only while its tab is the one on screen.
 * `isRefresh` is false when the tab was just opened and true on such a redraw,
 * so a plugin can keep what the user expanded. A plugin may hand back the
 * element it returned last time, updated in place.
 *
 * A tab is offered only in routines the user turned the plugin on for:
 * state.plugins[pluginId].requestedEnabled and enabledRoutineIds. Nothing
 * registered means the modal is exactly what it was before plugins existed.
 *
 * Module state, on purpose: this file is only ever imported statically (never
 * through the loader's `?v=` URL), so historyManager and the plugin system
 * share one instance. Do not add it to moduleManifests.js.
 *
 * @module features/historyTabRegistry
 */

import { getPluginNamespace, isValidPluginId } from '../utils/pluginData.js';

const TAB_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;

/** The modal's own tabs; a plugin may not take their ids. */
const BUILT_IN_TAB_IDS = Object.freeze(['events', 'cleared']);

/** @type {Map<string, Object>} Registered definitions, in registration order */
const definitions = new Map();

/** The tab on screen: { id, container, routineId, onRemoved }, or null. */
let shown = null;

/**
 * @param {*} def
 * @returns {string|null} Why the definition is unusable, or null when it is fine
 */
function describeProblem(def) {
    if (!def || typeof def !== 'object') return 'not an object';
    if (typeof def.id !== 'string' || !TAB_ID_PATTERN.test(def.id)) return 'invalid id';
    if (BUILT_IN_TAB_IDS.includes(def.id)) return 'id is one of the modal\'s own tabs';
    if (!isValidPluginId(def.pluginId)) return 'invalid pluginId';
    if (typeof def.icon !== 'string' || def.icon === '') return 'icon must be a name';
    if (typeof def.labelKey !== 'string' || def.labelKey === '') return 'labelKey must be a key';
    if (def.hasContent !== undefined && typeof def.hasContent !== 'function') return 'hasContent must be a function';
    if (typeof def.render !== 'function') return 'render must be a function';
    return null;
}

/**
 * Register a History tab. Returns the function that removes it again; when
 * the tab is on screen at that moment, the modal is told (onRemoved) so it can
 * go back to one of its own tabs.
 * @param {Object} def - See the module header
 * @returns {Function} Unregister
 * @throws {Error} On an unusable definition or an id that is already taken
 */
export function registerHistoryTab(def) {
    const problem = describeProblem(def);
    if (problem) throw new Error(`History tab rejected: ${problem}`);
    if (definitions.has(def.id)) throw new Error(`History tab '${def.id}' is already registered`);
    const stored = Object.freeze({ ...def });
    definitions.set(stored.id, stored);
    return () => {
        if (definitions.get(stored.id) !== stored) return;
        definitions.delete(stored.id);
        if (shown && shown.id === stored.id) {
            const { onRemoved } = shown;
            shown = null;
            if (typeof onRemoved === 'function') onRemoved();
        }
    };
}

/**
 * @param {string} id
 * @returns {Object|null} The registered definition, or null
 */
export function getHistoryTab(id) {
    return definitions.get(id) || null;
}

/**
 * @param {Object|null} state - AppState.get()
 * @param {Object} def
 * @param {string|null} routineId
 * @returns {boolean} True when the user turned the owning plugin on for that routine
 */
function isOfferedInRoutine(state, def, routineId) {
    const ns = getPluginNamespace(state, def.pluginId);
    return !!ns && ns.requestedEnabled === true
        && Array.isArray(ns.enabledRoutineIds) && ns.enabledRoutineIds.includes(routineId);
}

/**
 * The tabs to offer for one routine: registered, the user turned the owning
 * plugin on for that routine, and the plugin has something to show there. A
 * plugin whose hasContent() throws is skipped.
 * @param {Object|null} state - AppState.get()
 * @param {string|null} routineId
 * @returns {Object[]}
 */
export function getHistoryTabsForRoutine(state, routineId) {
    if (definitions.size === 0 || !routineId) return [];
    const offered = [];
    for (const def of definitions.values()) {
        if (!isOfferedInRoutine(state, def, routineId)) continue;
        try {
            if (def.hasContent && def.hasContent({ routineId }) !== true) continue;
        } catch (error) {
            console.error(`History tab '${def.id}' failed to say whether it has content`, error);
            continue;
        }
        offered.push(def);
    }
    return offered;
}

/**
 * Ask the plugin for its content and put it in the panel.
 * @param {Object} def
 * @param {HTMLElement} container
 * @param {string} routineId
 * @param {boolean} isRefresh
 * @returns {boolean} True when the panel holds the plugin's content
 */
function draw(def, container, routineId, isRefresh) {
    let content = null;
    try {
        content = def.render({ routineId, isRefresh });
    } catch (error) {
        console.error(`History tab '${def.id}' failed to render`, error);
        return false;
    }
    if (!(content instanceof HTMLElement)) return false;
    // The element from last time, updated in place: re-inserting it would
    // drop the focus and the scroll position inside it.
    if (container.children.length === 1 && container.firstElementChild === content) return true;
    content.dataset.historyTab = def.id;
    container.replaceChildren(content);
    return true;
}

/**
 * Draw a registered tab into the History modal's panel and remember it as the
 * one on screen, so refreshHistoryTab() can redraw it.
 * @param {string} id
 * @param {HTMLElement} container - The modal's tab panel
 * @param {Object} options
 * @param {string} options.routineId - The routine the modal is open for
 * @param {Function} [options.onRemoved] - Called when the tab is unregistered while on screen
 * @returns {boolean} False when there is no such tab or it drew nothing; the panel is then untouched
 */
export function showHistoryTab(id, container, { routineId, onRemoved } = {}) {
    const def = definitions.get(id);
    if (!def || !(container instanceof HTMLElement) || !routineId) return false;
    if (!draw(def, container, routineId, false)) return false;
    shown = { id, container, routineId, onRemoved };
    return true;
}

/**
 * Redraw a tab from its plugin's current state, when it is the one on screen.
 * The panel is the scroll box and is not touched here, so it stays where the
 * user scrolled it as long as the plugin's content keeps its height.
 * @param {string} id
 * @returns {boolean} True when it was redrawn
 */
export function refreshHistoryTab(id) {
    if (!shown || shown.id !== id) return false;
    const def = definitions.get(id);
    const { container, routineId } = shown;
    if (!def || !container.isConnected) {
        shown = null;
        return false;
    }
    return draw(def, container, routineId, true);
}

/**
 * The modal left the plugin's tab, or closed. The panel itself is the
 * modal's to redraw.
 * @param {HTMLElement} [container] - Forget only when this panel is the one remembered
 */
export function hideHistoryTab(container) {
    if (shown && (!container || shown.container === container)) shown = null;
}

/**
 * Forget every definition. For boot retry and tests.
 */
export function clearHistoryTabs() {
    definitions.clear();
    shown = null;
}
