/**
 * Task Option Registry — the extension point for plugin-supplied task buttons.
 *
 * taskButtons.js builds every task's option row from a fixed list. A trusted
 * first-party plugin adds to that row by REGISTERING a definition here (through
 * its host, see basicPluginSystem.js) instead of reaching into the DOM:
 *
 *   {
 *     id:        'taskTimer.playPause',     // unique; also the button's data attribute
 *     pluginId:  'taskTimer',               // whose routine opt-in decides visibility
 *     icon:      'play' | (ctx) => 'pause', // a name from utils/icons.js
 *     markIcon:  'clock',                   // optional; drawn small before `icon` on the task
 *                                           // rows (a 40px tab, task-options.css
 *                                           // .plugin-task-btn--marked), which says which button
 *                                           // this is when a plugin has two that play and pause.
 *                                           // Not on the Task panel, where the button's label or
 *                                           // note says it. Kept for that, unused since Dec 2026
 *                                           // (Task Timer's Stopwatch and Timer had one each)
 *     labelKey:  'plugin.x' | (ctx) => key, // a defaultLabels.js key: name, title, long-press hint
 *     isPressed: (ctx) => boolean,          // optional; makes it a toggle (aria-pressed)
 *     noteId:    'taskTimer.time',          // optional; the task note (taskNoteRegistry) that shows
 *                                           // what this button does to the task
 *     noteHidesButton: true,                // optional, with noteId; on the Task panel the button
 *                                           // goes while its note shows, the note having its own
 *                                           // controls (Task Timer's Timer: the hourglass adds the
 *                                           // countdown, whose note has play / pause and Set)
 *     panelIconOnly: true,                  // optional; on the Task panel the button shows its
 *                                           // icon(s) without the label (still its aria-label and
 *                                           // title): round with one icon, a pill with a mark
 *     panelMarkIcon: 'clock',               // optional, with panelIconOnly; drawn small before
 *                                           // `icon` there (the two-icon standard: Task Timer's
 *                                           // Stopwatch, a clock then a smaller play)
 *     onClick:   (ctx) => void | Promise    // ctx = { taskId, routineId }
 *     choice:    {                          // optional; the button is one the user chooses
 *       nameKey, descriptionKey, icon,      //   per routine in Customize Task Buttons, a
 *       isShown:  (routineId) => boolean,   //   checkbox row in the plugin's box like the
 *       setShown: (routineId, shown) => Promise<boolean>   // built-in buttons' (Dec 2026,
 *       defaultShown: boolean               //   Task Timer's Stopwatch and Timer)
 *     }
 *   }
 *
 * `noteId` matters only on the Focus View Task panel, whose buttons are drawn
 * LABELLED below the arrows: there the note is drawn beside its button instead
 * of under the task's name, and while the note shows the button is an icon
 * (Task Timer: "0:07" with pause); with no note yet it keeps its label
 * ("Start timer"). The task rows are unchanged.
 *
 * A definition is drawn only in routines the user turned the plugin on for:
 * state.plugins[pluginId].requestedEnabled and enabledRoutineIds (pluginData.js),
 * and — one with a `choice` — where its choice.isShown(routineId) says so; the
 * plugin keeps that choice in its own data.
 * Nothing registered means nothing drawn — an install with no plugin is
 * unchanged.
 *
 * Module state, on purpose: this file is only ever imported statically (never
 * through the loader's `?v=` URL), so taskButtons and the plugin system share
 * one instance. Do not add it to moduleManifests.js.
 *
 * @module task/taskOptionRegistry
 */

import { DOM_CLASSES, DATA_SELECTORS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createIconElement } from '../utils/icons.js';
import { getPluginNamespace, isValidPluginId } from '../utils/pluginData.js';

const OPTION_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;

/** @type {Map<string, Object>} Registered definitions, in registration order */
const definitions = new Map();

/** What is wrong with a definition's Task panel fields, or null. */
function describePanelProblem(def) {
    if (def.panelIconOnly !== undefined && typeof def.panelIconOnly !== 'boolean') return 'panelIconOnly must be a boolean';
    if (def.panelMarkIcon !== undefined && (typeof def.panelMarkIcon !== 'string' || def.panelIconOnly !== true)) return 'panelMarkIcon must be a name, with panelIconOnly';
    return null;
}

/**
 * @param {*} def
 * @returns {string|null} Why the definition is unusable, or null when it is fine
 */
function describeProblem(def) {
    if (!def || typeof def !== 'object') return 'not an object';
    if (typeof def.id !== 'string' || !OPTION_ID_PATTERN.test(def.id)) return 'invalid id';
    if (!isValidPluginId(def.pluginId)) return 'invalid pluginId';
    if (typeof def.icon !== 'string' && typeof def.icon !== 'function') return 'icon must be a name or a function';
    if (def.markIcon !== undefined && typeof def.markIcon !== 'string') return 'markIcon must be a name';
    if (typeof def.labelKey !== 'string' && typeof def.labelKey !== 'function') return 'labelKey must be a key or a function';
    if (typeof def.onClick !== 'function') return 'onClick must be a function';
    if (def.isPressed !== undefined && typeof def.isPressed !== 'function') return 'isPressed must be a function';
    if (def.noteId !== undefined && (typeof def.noteId !== 'string' || !OPTION_ID_PATTERN.test(def.noteId))) return 'invalid noteId';
    if (def.noteHidesButton !== undefined && (typeof def.noteHidesButton !== 'boolean' || def.noteId === undefined)) return 'noteHidesButton must be a boolean, with a noteId';
    const panelProblem = describePanelProblem(def);
    if (panelProblem) return panelProblem;
    if (def.choice !== undefined) {
        const c = def.choice;
        if (!c || typeof c !== 'object') return 'choice must be an object';
        if (typeof c.nameKey !== 'string' || typeof c.icon !== 'string') return 'choice needs a nameKey and an icon';
        if (typeof c.isShown !== 'function' || typeof c.setShown !== 'function') return 'choice needs isShown and setShown';
    }
    return null;
}

/** True when a definition is drawn in this routine as far as its own choice goes. */
function isChosen(def, routineId) {
    if (!def.choice) return true;
    try {
        return def.choice.isShown(routineId) === true;
    } catch (error) {
        console.error(`Task option '${def.id}': isShown failed`, error);
        return false;
    }
}

/**
 * Register a task option. Returns the function that removes it again.
 * @param {Object} def - See the module header
 * @returns {Function} Unregister
 * @throws {Error} On an unusable definition or an id that is already taken
 */
export function registerTaskOption(def) {
    const problem = describeProblem(def);
    if (problem) throw new Error(`Task option rejected: ${problem}`);
    if (definitions.has(def.id)) throw new Error(`Task option '${def.id}' is already registered`);
    const stored = Object.freeze({ ...def });
    definitions.set(stored.id, stored);
    return () => {
        if (definitions.get(stored.id) === stored) definitions.delete(stored.id);
    };
}

/**
 * @param {string} id
 * @returns {Object|null} The registered definition, or null
 */
export function getTaskOption(id) {
    return definitions.get(id) || null;
}

/**
 * The definitions to draw for one routine: registered, and the user turned
 * the owning plugin on for that routine.
 * @param {Object|null} state - AppState.get()
 * @param {string|null} routineId
 * @returns {Object[]}
 */
export function getTaskOptionsForRoutine(state, routineId) {
    if (definitions.size === 0 || !routineId) return [];
    const visible = [];
    for (const def of definitions.values()) {
        const ns = getPluginNamespace(state, def.pluginId);
        if (ns && ns.requestedEnabled === true && Array.isArray(ns.enabledRoutineIds) && ns.enabledRoutineIds.includes(routineId)
            && isChosen(def, routineId)) {
            visible.push(def);
        }
    }
    return visible;
}

/**
 * A plugin's buttons that the user chooses per routine (definitions with a
 * `choice`), in registration order — Customize Task Buttons draws one
 * checkbox row each in the plugin's box.
 * @param {string} pluginId
 * @returns {Object[]}
 */
export function getTaskOptionChoices(pluginId) {
    return [...definitions.values()].filter(def => def.pluginId === pluginId && def.choice);
}

/**
 * Whether a chosen button is on in a routine (its plugin's own record).
 * @param {Object} def - A definition with a `choice`
 * @param {string} routineId
 * @returns {boolean}
 */
export function isTaskOptionChosen(def, routineId) {
    return !!def && isChosen(def, routineId);
}

/**
 * Read one of a definition's values that may be a constant or a function of
 * the task. A throwing plugin callback yields the fallback, never an error in
 * the task list.
 */
function resolve(value, ctx, fallback) {
    if (typeof value !== 'function') return value === undefined ? fallback : value;
    try {
        const result = value(ctx);
        return result === undefined ? fallback : result;
    } catch (error) {
        console.error('Task option callback failed', error);
        return fallback;
    }
}

/**
 * The label for one task's button right now (re-read on every use: a
 * Play/Pause label follows the plugin's state).
 * @param {Object} def
 * @param {{taskId: string, routineId: string}} ctx
 * @returns {string}
 */
export function getTaskOptionLabel(def, ctx) {
    const key = resolve(def.labelKey, ctx, null);
    return getLabel(typeof key === 'string' ? key : 'taskOption.showOptions');
}

/** applyTaskOptionState for a Task panel button (data-plugin-option-labelled). */
function applyPanelState(button, def, ctx, iconName, label) {
    // panelIconOnly (Dec 2026, the owner's call): the icons without the
    // label, so named by aria-label and title; with panelMarkIcon, the
    // mark small before the icon (the two-icon standard, as a pill).
    const iconsOnly = def.panelIconOnly === true;
    const mark = iconsOnly && def.panelMarkIcon ? def.panelMarkIcon : '';
    const drawnIcon = mark ? `${mark}+${iconName}` : iconName;
    if (button.dataset.pluginIcon !== drawnIcon || button.dataset.pluginLabel !== label) {
        button.dataset.pluginIcon = drawnIcon;
        button.dataset.pluginLabel = label;
        const icon = createIconElement(iconName);   // aria-hidden wrapper
        if (iconsOnly) {
            button.classList.toggle(DOM_CLASSES.PLUGIN_TASK_BTN_MARKED, !!mark);
            button.replaceChildren(...(mark ? [createIconElement(mark, DOM_CLASSES.PLUGIN_TASK_BTN_MARK)] : []), icon);
        } else {
            const text = document.createElement('span');
            text.className = `${DOM_CLASSES.BTN_LABEL} ${DOM_CLASSES.PLUGIN_OPTION_LABEL}`;
            text.textContent = label;
            button.replaceChildren(icon, text);
        }
    }
    if (def.noteId || iconsOnly) {
        button.setAttribute('aria-label', label);
        button.setAttribute('title', label);
    }
    if (typeof def.isPressed === 'function') {
        button.classList.toggle(DOM_CLASSES.ACTIVE, resolve(def.isPressed, ctx, false) === true);
    }
}

/**
 * Bring one button in line with the plugin's current state: icon, accessible
 * name, title and — for a toggle — aria-pressed and the active class.
 * The state comes from the definition's callbacks, never from the DOM.
 * @param {HTMLButtonElement} button
 * @param {Object} def
 * @param {{taskId: string, routineId: string}} ctx
 */
export function applyTaskOptionState(button, def, ctx) {
    const iconName = resolve(def.icon, ctx, '');
    const label = getTaskOptionLabel(def, ctx);

    // A LABELLED button (data-plugin-option-labelled, the Focus View Task
    // panel's): icon and visible label, which name it, so no aria-label or
    // title; and no aria-pressed, since its label already says what a press
    // does ("Start timer" / "Pause timer") and a pressed state that also
    // renames itself reads twice. One with a note (def.noteId) becomes an
    // icon beside it, its label hidden (.btn-icon), so it is named by
    // aria-label as well, the same words as the label.
    if (button.dataset.pluginOptionLabelled === 'true') {
        applyPanelState(button, def, ctx, iconName, label);
        return;
    }

    const drawn = def.markIcon ? `${def.markIcon}+${iconName}` : iconName;
    if (button.dataset.pluginIcon !== drawn) {
        button.dataset.pluginIcon = drawn;
        if (def.markIcon) {
            button.classList.add(DOM_CLASSES.PLUGIN_TASK_BTN_MARKED);
            button.replaceChildren(createIconElement(def.markIcon, DOM_CLASSES.PLUGIN_TASK_BTN_MARK), createIconElement(iconName));
        } else {
            button.replaceChildren(createIconElement(iconName));
        }
    }

    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);

    if (typeof def.isPressed === 'function') {
        const pressed = resolve(def.isPressed, ctx, false) === true;
        button.classList.toggle(DOM_CLASSES.ACTIVE, pressed);
        button.setAttribute('aria-pressed', String(pressed));
    }
}

/**
 * Re-apply a registered option's state to the buttons already on screen —
 * what a plugin calls after its own state changed. No task list re-render.
 * @param {string} optionId
 * @param {string} [taskId] - Only this task's button; every task when omitted
 * @returns {number} How many buttons were updated
 */
export function refreshTaskOption(optionId, taskId) {
    const def = definitions.get(optionId);
    if (!def || typeof document === 'undefined') return 0;
    let updated = 0;
    document.querySelectorAll(DATA_SELECTORS.pluginTaskOptionById(optionId)).forEach(button => {
        const ctx = button._pluginOptionContext;
        if (!ctx || (taskId && ctx.taskId !== taskId)) return;
        applyTaskOptionState(button, def, ctx);
        updated++;
    });
    return updated;
}

/**
 * Forget every definition. For boot retry and tests.
 */
export function clearTaskOptions() {
    definitions.clear();
}
