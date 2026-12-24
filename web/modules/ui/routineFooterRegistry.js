/**
 * Routine Footer Registry — the extension point for a plugin's strip at the
 * bottom of the routine card.
 *
 * The second of the two places a first-party plugin may put UI (the first is a
 * task button, task/taskOptionRegistry.js). A plugin REGISTERS a definition
 * through its host (basicPluginSystem.js) instead of reaching into the page:
 *
 *   {
 *     id:       'taskTimer.strip',         // unique
 *     pluginId: 'taskTimer',               // whose routine opt-in decides visibility
 *     render:   (ctx) => HTMLElement|null  // ctx = { routineId }; null = nothing to show
 *     celebrationLine: (ctx) => string|null // optional; ctx = { routineId, cycleNumber }
 *   }
 *
 * celebrationLine: what the strip has to say about the cycle just completed,
 * as one short phrase for Focus View's cycle-complete card, which shows it in
 * its summary ("Cycle 4 · 2 tasks done · 0:03 timed") and hides the strips
 * while it plays — one style on the card, not a strip under a summary.
 * null when the plugin has nothing about THAT cycle (cycleNumber is the
 * routine's count after the completion).
 *
 * taskRenderer calls renderRoutineFooters() after every task list render, and
 * a plugin asks for a redraw (through its host) when its own state changed.
 *
 * Which card: the routine card, or — in Focus View while the Task panel is the
 * one showing — the Task panel's card, so the strip is under the task the user
 * is looking at, not on a panel slid off screen. One slot, moved between the
 * two: focusTaskPanel redraws the footers when the panel or the view changes.
 * The slot element is created only when there is something to show and removed
 * again when there is not, so a routine without a plugin has the same DOM as
 * before plugins existed.
 *
 * A footer is drawn only in routines the user turned the plugin on for:
 * state.plugins[pluginId].requestedEnabled and enabledRoutineIds.
 *
 * Module state, on purpose: this file is only ever imported statically (never
 * through the loader's `?v=` URL), so taskRenderer and the plugin system share
 * one instance. Do not add it to moduleManifests.js.
 *
 * @module ui/routineFooterRegistry
 */

import { DOM_IDS, DOM_CLASSES, DOM_SELECTORS } from '../core/constants.js';
import { getActiveRoutineId } from '../utils/cycleMode.js';
import { getPluginNamespace, isValidPluginId } from '../utils/pluginData.js';

const FOOTER_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;

/** @type {Map<string, Object>} Registered definitions, in registration order */
const definitions = new Map();

/** @type {Set<Function>} Told after every footer redraw (onRoutineFootersRendered) */
const renderListeners = new Set();

/**
 * @param {*} def
 * @returns {string|null} Why the definition is unusable, or null when it is fine
 */
function describeProblem(def) {
    if (!def || typeof def !== 'object') return 'not an object';
    if (typeof def.id !== 'string' || !FOOTER_ID_PATTERN.test(def.id)) return 'invalid id';
    if (!isValidPluginId(def.pluginId)) return 'invalid pluginId';
    if (typeof def.render !== 'function') return 'render must be a function';
    if (def.celebrationLine !== undefined && typeof def.celebrationLine !== 'function') return 'celebrationLine must be a function';
    return null;
}

/**
 * Register a routine footer. Returns the function that removes it again.
 * @param {Object} def - See the module header
 * @returns {Function} Unregister
 * @throws {Error} On an unusable definition or an id that is already taken
 */
export function registerRoutineFooter(def) {
    const problem = describeProblem(def);
    if (problem) throw new Error(`Routine footer rejected: ${problem}`);
    if (definitions.has(def.id)) throw new Error(`Routine footer '${def.id}' is already registered`);
    const stored = Object.freeze({ ...def });
    definitions.set(stored.id, stored);
    return () => {
        if (definitions.get(stored.id) === stored) definitions.delete(stored.id);
    };
}

/**
 * The definitions to draw for one routine: registered, and the user turned
 * the owning plugin on for that routine.
 * @param {Object|null} state - AppState.get()
 * @param {string|null} routineId
 * @returns {Object[]}
 */
export function getRoutineFootersForRoutine(state, routineId) {
    if (definitions.size === 0 || !routineId) return [];
    const visible = [];
    for (const def of definitions.values()) {
        const ns = getPluginNamespace(state, def.pluginId);
        if (ns && ns.requestedEnabled === true && Array.isArray(ns.enabledRoutineIds) && ns.enabledRoutineIds.includes(routineId)) {
            visible.push(def);
        }
    }
    return visible;
}

/**
 * The footers' phrases for the cycle-complete card (see the module header),
 * in registration order. A plugin whose celebrationLine() throws, or answers
 * anything but a non-empty string, adds nothing.
 * @param {Object|null} state - AppState.get()
 * @param {string|null} routineId
 * @param {number} cycleNumber - The routine's cycle count after the completion
 * @returns {string[]}
 */
export function getRoutineFooterCelebrationLines(state, routineId, cycleNumber) {
    const lines = [];
    for (const def of getRoutineFootersForRoutine(state, routineId)) {
        if (typeof def.celebrationLine !== 'function') continue;
        try {
            const line = def.celebrationLine({ routineId, cycleNumber });
            if (typeof line === 'string' && line.trim()) lines.push(line.trim());
        } catch (error) {
            console.error(`Routine footer '${def.id}' failed to describe the cycle`, error);
        }
    }
    return lines;
}

/**
 * The card the footers go in (see the module header).
 * @returns {HTMLElement|null}
 */
function footerHost() {
    const taskPanel = document.getElementById(DOM_IDS.FOCUS_TASK_PANEL);
    if (document.body.classList.contains(DOM_CLASSES.FOCUS_MODE) && taskPanel && !taskPanel.inert) {
        const focusCard = document.querySelector(DOM_SELECTORS.FOCUS_TASK_CARD);
        if (focusCard) return focusCard;
    }
    return document.querySelector(DOM_SELECTORS.TASK_CARD);
}

/**
 * Draw the footers of the open routine into its card (footerHost), from the
 * plugins' current state. Replaces what was drawn before; removes the slot
 * when nothing is to be shown. A plugin whose render() throws is skipped.
 * @param {Object|null} state - AppState.get()
 * @returns {number} How many footers are on screen
 */
export function renderRoutineFooters(state) {
    const drawn = drawRoutineFooters(state);
    renderListeners.forEach((listener) => {
        try {
            listener(state);
        } catch (error) {
            console.error('Routine footer listener failed', error);
        }
    });
    return drawn;
}

/**
 * Be told after every footer redraw — the moment a plugin's own state has
 * changed. Focus View's cycle-complete card listens, because a plugin may
 * record the completed cycle just after the card has drawn its summary.
 * @param {Function} listener - (state) => void
 * @returns {Function} Stops listening
 */
export function onRoutineFootersRendered(listener) {
    if (typeof listener !== 'function') return () => {};
    renderListeners.add(listener);
    return () => renderListeners.delete(listener);
}

/** renderRoutineFooters' drawing, without telling the listeners. */
function drawRoutineFooters(state) {
    if (typeof document === 'undefined') return 0;
    const existing = document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT);
    const routineId = getActiveRoutineId(state);
    const elements = [];

    for (const def of getRoutineFootersForRoutine(state, routineId)) {
        try {
            const el = def.render({ routineId });
            if (el instanceof HTMLElement) {
                el.dataset.routineFooter = def.id;
                elements.push(el);
            }
        } catch (error) {
            console.error(`Routine footer '${def.id}' failed to render`, error);
        }
    }

    if (elements.length === 0) {
        if (existing) existing.remove();
        return 0;
    }

    const card = footerHost();
    if (!card) return 0;
    let slot = existing;
    if (!slot) {
        slot = document.createElement('div');
        slot.id = DOM_IDS.ROUTINE_FOOTER_SLOT;
        slot.className = DOM_CLASSES.ROUTINE_FOOTER_SLOT;
    }
    if (slot.parentElement !== card || card.lastElementChild !== slot) card.appendChild(slot);

    // Keep keyboard focus when the element holding it is redrawn: a plugin
    // marks a control with data-footer-focus and gets focus back on the
    // control with the same mark.
    // A plugin may hand back the element it returned last time, updated in
    // place. Leave the slot alone then: re-inserting a node drops focus inside it.
    const unchanged = slot.children.length === elements.length && elements.every((el, i) => slot.children[i] === el);
    if (unchanged) return elements.length;

    const active = document.activeElement;
    const focusKey = active && slot.contains(active) ? active.dataset.footerFocus : null;
    slot.replaceChildren(...elements);
    if (focusKey) {
        const marked = [...slot.querySelectorAll(DOM_SELECTORS.ROUTINE_FOOTER_FOCUS)];
        const next = marked.find(el => el.dataset.footerFocus === focusKey) || marked[0];
        if (next) next.focus();
    }
    return elements.length;
}

/**
 * Forget every definition and take the slot off the page. For boot retry and tests.
 */
export function clearRoutineFooters() {
    definitions.clear();
    if (typeof document !== 'undefined') {
        const slot = document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT);
        if (slot) slot.remove();
    }
}
