/**
 * Task Note Registry — the extension point for a plugin's short note on a
 * task row, on a line of its own under the task's name. The Focus View Task
 * panel's card is a note host too while it shows a task (it carries the
 * task's id), so a timed task's time is on the card as well as on its row,
 * drawn by the same definition (DOM_SELECTORS.TASK_NOTE_HOST).
 *
 * Task Timer shows a task's elapsed time there. A task button would not do:
 * the buttons sit behind the three dots for anyone who has that setting on,
 * and the time has to be visible without opening them. A first-party plugin
 * REGISTERS a definition through its host (basicPluginSystem.js) instead of
 * reaching into the row:
 *
 *   {
 *     id:       'taskTimer.time',            // unique; also the note's data attribute
 *     pluginId: 'taskTimer',                 // whose routine opt-in decides visibility
 *     render:   (ctx, existing) => HTMLElement|null
 *               // ctx = { taskId, routineId, beside } — beside: drawn in its
 *               // button's slot on the Task panel; `existing` is the element this
 *               // definition drew on that row last time, to update in place,
 *               // or null. Return null for a task with nothing to show.
 *   }
 *
 * taskRenderer calls renderTaskNotes() after every task list render, and a
 * plugin asks for a redraw (through its host) when its own state changed. The
 * rows are only the place the notes are drawn: what a note says comes from the
 * plugin's state, never from the page.
 *
 * A note is drawn only in routines the user turned the plugin on for:
 * state.plugins[pluginId].requestedEnabled and enabledRoutineIds. Nothing
 * registered means a task row has the same DOM as before plugins existed.
 *
 * Module state, on purpose: this file is only ever imported statically (never
 * through the loader's `?v=` URL), so taskRenderer and the plugin system share
 * one instance. Do not add it to moduleManifests.js.
 *
 * @module task/taskNoteRegistry
 */

import { DOM_CLASSES, DOM_SELECTORS, DATA_SELECTORS } from '../core/constants.js';
import { getActiveRoutineId } from '../utils/cycleMode.js';
import { getPluginNamespace, isValidPluginId } from '../utils/pluginData.js';

const NOTE_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/;

/** @type {Map<string, Object>} Registered definitions, in registration order */
const definitions = new Map();

/**
 * @param {*} def
 * @returns {string|null} Why the definition is unusable, or null when it is fine
 */
function describeProblem(def) {
    if (!def || typeof def !== 'object') return 'not an object';
    if (typeof def.id !== 'string' || !NOTE_ID_PATTERN.test(def.id)) return 'invalid id';
    if (!isValidPluginId(def.pluginId)) return 'invalid pluginId';
    if (typeof def.render !== 'function') return 'render must be a function';
    return null;
}

/**
 * @param {Object|null} state
 * @param {Object} def
 * @param {string|null} routineId
 * @returns {boolean} True when the user turned the owning plugin on for that routine
 */
function isShownInRoutine(state, def, routineId) {
    const ns = getPluginNamespace(state, def.pluginId);
    return !!ns && ns.requestedEnabled === true
        && Array.isArray(ns.enabledRoutineIds) && ns.enabledRoutineIds.includes(routineId);
}

/** The note a definition drew on one row, or null. */
function findNote(row, noteId) {
    return Array.from(row.querySelectorAll(DOM_SELECTORS.TASK_NOTE)).find(note => note.dataset.taskNote === noteId) || null;
}

/**
 * The row's notes line, made on first use. It sits straight under the task's
 * content (checkbox + name), lined up with the name like the due-date line.
 * Not beside the name: on phones the name keeps its right edge free for the
 * three-dots button, and a note there sat under that button (Dec 2026).
 * A host may instead keep a slot for one note (DOM_SELECTORS.TASK_NOTE_SLOT_FOR,
 * the Task panel's beside a plugin button with that noteId): that note goes
 * there.
 * @param {HTMLElement} row - The task's <li>
 * @param {string} noteId
 * @returns {HTMLElement|null} Null when the row has no content to sit under
 */
function notesLineFor(row, noteId) {
    // A slot kept for this one note (the Task panel's, beside the plugin
    // button it belongs with): the note goes there, on its own.
    const own = row.querySelector(DATA_SELECTORS.taskNoteSlotFor(noteId));
    if (own) return own;
    const existing = row.querySelector(DOM_SELECTORS.TASK_NOTES);
    if (existing) return existing;
    const line = document.createElement('div');
    line.className = DOM_CLASSES.TASK_NOTES;
    // The card keeps a row under the name for small indicators (recurring,
    // due); the note joins them there, in room the row already keeps, so the
    // card does not grow when a timer starts. A task row: after its checkbox + name.
    const slot = row.querySelector(DOM_SELECTORS.TASK_NOTE_SLOT);
    if (slot) {
        slot.appendChild(line);
        return line;
    }
    const content = row.querySelector(DOM_SELECTORS.TASK_CONTENT);
    if (!content) return null;
    content.after(line);
    return line;
}

/** Take a note off its row, and the notes line with it once it is empty. */
function removeNote(note) {
    const line = note.parentElement;
    note.remove();
    if (line && line.classList.contains(DOM_CLASSES.TASK_NOTES) && line.childElementCount === 0) line.remove();
}

/**
 * Bring one definition's note on one row in line with the plugin's state.
 * @param {HTMLElement} row - The task's <li>
 * @param {Object} def
 * @param {string} routineId
 * @param {boolean} shown - False removes the note
 * @returns {boolean} True when the row holds the note afterwards
 */
function drawNote(row, def, routineId, shown) {
    const existing = findNote(row, def.id);
    let next = null;
    if (shown) {
        try {
            // beside: the note sits in its button's slot (the Task panel), where it can say less.
            const beside = !!row.querySelector(DATA_SELECTORS.taskNoteSlotFor(def.id));
            next = def.render({ taskId: row.dataset.taskId, routineId, beside }, existing);
        } catch (error) {
            console.error(`Task note '${def.id}' failed to render`, error);
        }
    }
    if (!(next instanceof HTMLElement)) {
        if (existing) removeNote(existing);
        return false;
    }
    next.classList.add(DOM_CLASSES.TASK_NOTE);
    next.dataset.taskNote = def.id;
    // A note drawn before its own slot existed sits in the notes line. On a
    // reload into Focus View's Task panel the card is drawn before the plugin
    // loads, the plugin's notes land in the line under the name, above
    // Complete task, and the panel makes the slots beside its buttons after
    // (Dec 2026). Once the slot is there, the note moves into it.
    const own = row.querySelector(DATA_SELECTORS.taskNoteSlotFor(def.id));
    const placed = !existing || !own || own.contains(existing);
    if (next === existing && placed) return true;
    if (existing && placed) {
        existing.replaceWith(next);
        return true;
    }
    if (existing) removeNote(existing);
    const line = notesLineFor(row, def.id);
    if (!line) return false;
    // In registration order, whichever appears first (Task Timer's Stopwatch
    // time before its Timer's countdown, which shows from the start).
    const order = [...definitions.keys()];
    const rank = order.indexOf(def.id);
    const after = [...line.children].find(child => child.dataset && order.indexOf(child.dataset.taskNote) > rank);
    line.insertBefore(next, after || null);
    return true;
}

/**
 * Register a task note. Returns the function that removes it again and takes
 * its notes off the page.
 * @param {Object} def - See the module header
 * @returns {Function} Unregister
 * @throws {Error} On an unusable definition or an id that is already taken
 */
export function registerTaskNote(def) {
    const problem = describeProblem(def);
    if (problem) throw new Error(`Task note rejected: ${problem}`);
    if (definitions.has(def.id)) throw new Error(`Task note '${def.id}' is already registered`);
    const stored = Object.freeze({ ...def });
    definitions.set(stored.id, stored);
    return () => {
        if (definitions.get(stored.id) !== stored) return;
        definitions.delete(stored.id);
        if (typeof document === 'undefined') return;
        document.querySelectorAll(DOM_SELECTORS.TASK_NOTE).forEach(note => {
            if (note.dataset.taskNote === stored.id) removeNote(note);
        });
    };
}

/**
 * Draw every registered note onto the task rows on screen, from the plugins'
 * current state. Called after each task list render.
 * @param {Object|null} state - AppState.get()
 * @returns {number} How many notes are on screen
 */
export function renderTaskNotes(state) {
    if (definitions.size === 0 || typeof document === 'undefined') return 0;
    const routineId = getActiveRoutineId(state);
    let drawn = 0;
    for (const def of definitions.values()) {
        const shown = !!routineId && isShownInRoutine(state, def, routineId);
        document.querySelectorAll(DOM_SELECTORS.TASK_NOTE_HOST).forEach(row => {
            if (drawNote(row, def, routineId, shown)) drawn++;
        });
    }
    return drawn;
}

/**
 * Redraw one definition's notes from the plugin's current state — what a
 * plugin calls after its own state changed. No task list re-render.
 * @param {Object|null} state - AppState.get()
 * @param {string} noteId
 * @param {string} [taskId] - Only this task's note; every task when omitted
 * @returns {number} How many notes are on screen for it afterwards
 */
export function refreshTaskNote(state, noteId, taskId) {
    const def = definitions.get(noteId);
    if (!def || typeof document === 'undefined') return 0;
    const routineId = getActiveRoutineId(state);
    const shown = !!routineId && isShownInRoutine(state, def, routineId);
    const rows = taskId
        ? document.querySelectorAll(DATA_SELECTORS.taskNoteHostById(taskId))
        : document.querySelectorAll(DOM_SELECTORS.TASK_NOTE_HOST);
    let drawn = 0;
    rows.forEach(row => {
        if (drawNote(row, def, routineId, shown)) drawn++;
    });
    return drawn;
}

/**
 * Take every plugin note off one host — the Focus View Task panel card when it
 * stops showing a task (all done, empty routine), so a time is never left
 * under no task. The notes are drawn again by the next renderTaskNotes().
 * @param {HTMLElement|null} host
 */
export function clearTaskNotesOn(host) {
    if (!host) return;
    host.querySelectorAll(DOM_SELECTORS.TASK_NOTES).forEach(line => line.remove());
    host.querySelectorAll(DOM_SELECTORS.TASK_NOTE_SLOT_FOR).forEach(slot => slot.replaceChildren());
}

/**
 * Forget every definition and take the notes off the page. For boot retry and tests.
 */
export function clearTaskNotes() {
    definitions.clear();
    if (typeof document !== 'undefined') {
        document.querySelectorAll(DOM_SELECTORS.TASK_NOTE).forEach(removeNote);
    }
}
