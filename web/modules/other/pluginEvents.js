/**
 * ==========================================
 * 🔌 PLUGIN EVENTS — derived from AppState changes
 * ==========================================
 *
 * The plugin host does not ask core modules to announce what they did. It
 * compares the state before and after each AppState.update() and derives the
 * lifecycle events from the difference. One route covers every path that can
 * change a routine — checkbox, Complete All, auto and manual reset, To-Do
 * clears, recurring respawn, delete, undo/redo, import, another tab — and it
 * never adds an await to the task-completion → auto-reset sequence
 * (MINICYCLE_PLUGIN_SYSTEM_AND_TASK_TIMER_PLAN.md §2 "timing seam").
 *
 * This file is pure: no DOM, no AppState, no DI. The host passes in both
 * states plus the context it knows (`source`, a clock and an id maker).
 *
 * Event order within one update is fixed and documented on
 * derivePluginEvents(); a plugin may rely on it.
 *
 * @module pluginEvents
 */

import { getRoutines, getRoutine, getActiveRoutineId, getCycleMode } from '../utils/cycleMode.js';
import { getPluginNamespace } from '../utils/pluginData.js';

/** Event types a plugin can receive through `onEvent(event)`. */
export const PLUGIN_EVENT = Object.freeze({
    TASK_ADDED: 'taskAdded',
    TASK_COMPLETED: 'taskCompleted',
    TASK_UNCOMPLETED: 'taskUncompleted',
    TASK_REMOVED: 'taskRemoved',
    // Every task of the routine is now checked off (it has at least one).
    ALL_TASKS_COMPLETED: 'allTasksCompleted',
    CYCLE_COMPLETED: 'cycleCompleted',
    // The cycle count went DOWN: an Undo of a completion (source 'undo'), or
    // History's Reset Routine Progress (source 'user').
    CYCLE_UNCOMPLETED: 'cycleUncompleted',
    // The routine moved between Auto Cycle, Manual Cycle and To-Do (utils/cycleMode.js getCycleMode).
    ROUTINE_MODE_CHANGED: 'routineModeChanged',
    // The routine's vocabulary theme changed (routine.theme): its words did too
    // ("cycle" → "check-in"), so a plugin redraws what it labelled with them.
    ROUTINE_THEME_CHANGED: 'routineThemeChanged',
    ROUTINE_REMOVED: 'routineRemoved',
    // A routine written over in place: same id, a new createdAt (an import's
    // Replace, cycleImportManager). Its tasks are a different list now, so no
    // task events are derived for it. What a plugin recorded for the old one in
    // the stores its catalog entry names (`routineData`) is already replaced,
    // in the import's own write; a plugin drops whatever else it held for it.
    ROUTINE_REPLACED: 'routineReplaced',
    ROUTINE_SWITCHED: 'routineSwitched',
    // Sent only to the plugin they are about (derivePluginVisibilityEvents).
    PLUGIN_SHOWN: 'pluginShown',
    PLUGIN_HIDDEN: 'pluginHidden'
});

/**
 * What caused the state change, as far as the host can tell.
 * - `user`: an ordinary action
 * - `reset`: a routine reset was in progress (AppGlobalState.isResetting)
 * - `undo`: undo or redo was being applied (AppGlobalState.isPerformingUndoRedo)
 * - `external`: another tab's save was adopted
 */
export const PLUGIN_EVENT_SOURCE = Object.freeze({
    USER: 'user',
    RESET: 'reset',
    UNDO: 'undo',
    EXTERNAL: 'external'
});

/**
 * Map a routine's task array to `id → task`. Tasks without a string id are
 * skipped: they cannot be tracked across updates, so no event is derived for them.
 * @param {Object|null} routine
 * @returns {Map<string, Object>}
 */
function tasksById(routine) {
    const map = new Map();
    const tasks = Array.isArray(routine?.tasks) ? routine.tasks : [];
    for (const task of tasks) {
        if (task && typeof task.id === 'string' && task.id) map.set(task.id, task);
    }
    return map;
}

/**
 * @param {Object|null} routine
 * @returns {number}
 */
function cycleCountOf(routine) {
    const n = routine?.cycleCount;
    return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

/**
 * @param {Map<string, Object>} tasks
 * @returns {boolean} True when there is at least one task and every one is checked off
 */
function allCompleted(tasks) {
    if (tasks.size === 0) return false;
    for (const task of tasks.values()) {
        if (task.completed !== true) return false;
    }
    return true;
}

/**
 * A task's name, for the events that end its part in a cycle (taskRemoved,
 * taskUncompleted): the Task Timer lists the tasks a cycle did, timed or not
 * (Dec 2026). Plain text, never markup.
 * @param {Object} task
 * @returns {string}
 */
function taskText(task) {
    return typeof task?.text === 'string' ? task.text : '';
}

/**
 * Emit one routine's task and cycle events, in the documented order:
 * taskRemoved → taskCompleted / taskUncompleted → taskAdded →
 * allTasksCompleted → cycleCompleted / cycleUncompleted → routineModeChanged
 * → routineThemeChanged.
 * Each of them carries `mode`: the routine's mode after the update.
 * @param {string} routineId
 * @param {Object} before - The routine before the update
 * @param {Object} after - The routine after the update
 * @param {(type: string, fields: Object) => void} emit
 */
function diffRoutine(routineId, before, after, emit) {
    const oldTasks = tasksById(before);
    const newTasks = tasksById(after);
    const fromMode = getCycleMode(before);
    const mode = getCycleMode(after);
    const emitHere = (type, fields) => emit(type, { ...fields, mode });

    for (const [taskId, task] of oldTasks) {
        if (!newTasks.has(taskId)) {
            emitHere(PLUGIN_EVENT.TASK_REMOVED, { routineId, taskId, wasCompleted: task.completed === true, text: taskText(task) });
        }
    }

    for (const [taskId, task] of newTasks) {
        const prev = oldTasks.get(taskId);
        if (!prev) continue;
        const was = prev.completed === true;
        const is = task.completed === true;
        if (!was && is) emitHere(PLUGIN_EVENT.TASK_COMPLETED, { routineId, taskId });
        else if (was && !is) emitHere(PLUGIN_EVENT.TASK_UNCOMPLETED, { routineId, taskId, text: taskText(task) });
    }

    for (const taskId of newTasks.keys()) {
        if (!oldTasks.has(taskId)) emitHere(PLUGIN_EVENT.TASK_ADDED, { routineId, taskId });
    }

    // Only on the update that checks the last one off: a routine already
    // finished that gains or loses a checked task says nothing new.
    if (allCompleted(newTasks) && !allCompleted(oldTasks)) {
        emitHere(PLUGIN_EVENT.ALL_TASKS_COMPLETED, { routineId });
    }

    const newCount = cycleCountOf(after);
    if (newCount > cycleCountOf(before)) {
        emitHere(PLUGIN_EVENT.CYCLE_COMPLETED, { routineId, cycleCount: newCount });
    } else if (newCount < cycleCountOf(before)) {
        emitHere(PLUGIN_EVENT.CYCLE_UNCOMPLETED, { routineId, cycleCount: newCount, fromCount: cycleCountOf(before) });
    }

    if (mode !== fromMode) {
        emitHere(PLUGIN_EVENT.ROUTINE_MODE_CHANGED, { routineId, fromMode });
    }

    // The stored values, not the resolved theme: a routine without its own
    // theme follows settings.defaultTheme, and only a change to the routine's
    // own is this routine's event (Dec 2026 review: the timer strip kept the
    // old theme's word until something else redrew it).
    if (after.theme !== before.theme) {
        emitHere(PLUGIN_EVENT.ROUTINE_THEME_CHANGED, { routineId, fromTheme: before.theme ?? null });
    }
}

/**
 * Only creating a routine sets `createdAt`; a routine whose id stayed while
 * its createdAt changed was written over (an import's Replace).
 * @param {Object} before
 * @param {Object} after
 * @returns {boolean}
 */
function wasReplaced(before, after) {
    return typeof after.createdAt === 'number' && after.createdAt !== before.createdAt;
}

/**
 * Derive the plugin events implied by one state change.
 *
 * Order (stable, relied on by plugins):
 *   1. per routine present before and after, in the NEW state's key order
 *      (a routine written over in place gives routineReplaced instead):
 *      taskRemoved → taskCompleted / taskUncompleted → taskAdded →
 *      allTasksCompleted → cycleCompleted / cycleUncompleted → routineModeChanged
 *      → routineThemeChanged
 *      (each with `mode`, the routine's mode after the update;
 *      routineModeChanged also has `fromMode`, routineThemeChanged `fromTheme`)
 *   2. routineRemoved, for each routine that no longer exists
 *   3. routineSwitched, if the active routine changed
 *
 * A task's own segment therefore closes (removed/completed) before its
 * routine's cycle closes, and both before the app moves to another routine.
 *
 * Routines that appear for the first time produce no task events: a created,
 * imported or duplicated routine is not "tasks added" by the user.
 *
 * @param {Object|null} oldState - State before the update (a clone)
 * @param {Object|null} newState - State after the update
 * @param {Object} [context]
 * @param {string} [context.source] - One of PLUGIN_EVENT_SOURCE
 * @param {() => number} [context.now] - Clock (ms since epoch)
 * @param {() => string} [context.makeId] - Unique event id maker
 * @returns {Array<Object>} Events, possibly empty. Never throws on odd shapes.
 */
export function derivePluginEvents(oldState, newState, context = {}) {
    if (!getRoutines(oldState) || !getRoutines(newState)) return [];

    const source = context.source || PLUGIN_EVENT_SOURCE.USER;
    const occurredAt = typeof context.now === 'function' ? context.now() : Date.now();
    let counter = 0;
    const makeId = typeof context.makeId === 'function'
        ? context.makeId
        : () => `evt-${occurredAt}-${counter++}`;

    const events = [];
    const emit = (type, fields) => {
        events.push({ type, ...fields, source, occurredAt, eventId: makeId() });
    };

    const oldRoutines = getRoutines(oldState);
    const newRoutines = getRoutines(newState);

    // 1. Changes inside routines that exist on both sides.
    for (const routineId of Object.keys(newRoutines)) {
        const before = getRoutine(oldState, routineId);
        const after = getRoutine(newState, routineId);
        if (!before || !after) continue;
        if (wasReplaced(before, after)) emit(PLUGIN_EVENT.ROUTINE_REPLACED, { routineId, mode: getCycleMode(after) });
        else diffRoutine(routineId, before, after, emit);
    }

    // 2. Routines that are gone.
    for (const routineId of Object.keys(oldRoutines)) {
        if (!getRoutine(newState, routineId)) {
            emit(PLUGIN_EVENT.ROUTINE_REMOVED, { routineId });
        }
    }

    // 3. The open routine changed.
    const fromRoutineId = getActiveRoutineId(oldState);
    const toRoutineId = getActiveRoutineId(newState);
    if (fromRoutineId !== toRoutineId) {
        emit(PLUGIN_EVENT.ROUTINE_SWITCHED, { fromRoutineId, toRoutineId });
    }

    return events;
}

/**
 * The routines a plugin is shown in: it is added on this device
 * (`requestedEnabled`) and the routine is in its `enabledRoutineIds`.
 * @param {Object|null} state
 * @param {string} pluginId
 * @returns {Set<string>}
 */
function visibleRoutines(state, pluginId) {
    const ns = getPluginNamespace(state, pluginId);
    if (!ns || ns.requestedEnabled !== true || !Array.isArray(ns.enabledRoutineIds)) return new Set();
    return new Set(ns.enabledRoutineIds.filter(id => typeof id === 'string'));
}

/**
 * Derive `pluginHidden` / `pluginShown` for the given plugins: the user
 * unticked (or ticked) the plugin for a routine, or removed (or added) it on
 * this device. Each event carries `pluginId` and is delivered to that plugin
 * only. Hidden events come before shown ones.
 *
 * A plugin needs this to finish what it was doing in a routine it is leaving:
 * the timer closes a running session there instead of timing a routine that
 * no longer shows it.
 *
 * @param {Object|null} oldState
 * @param {Object|null} newState
 * @param {string[]} pluginIds - The enabled plugins
 * @param {Object} [context] - As for derivePluginEvents
 * @returns {Array<Object>} Events, possibly empty. Never throws on odd shapes.
 */
export function derivePluginVisibilityEvents(oldState, newState, pluginIds, context = {}) {
    const source = context.source || PLUGIN_EVENT_SOURCE.USER;
    const occurredAt = typeof context.now === 'function' ? context.now() : Date.now();
    let counter = 0;
    const makeId = typeof context.makeId === 'function'
        ? context.makeId
        : () => `evt-vis-${occurredAt}-${counter++}`;

    const events = [];
    for (const pluginId of Array.isArray(pluginIds) ? pluginIds : []) {
        const before = visibleRoutines(oldState, pluginId);
        const after = visibleRoutines(newState, pluginId);
        for (const routineId of before) {
            if (!after.has(routineId)) {
                events.push({ type: PLUGIN_EVENT.PLUGIN_HIDDEN, pluginId, routineId, source, occurredAt, eventId: makeId() });
            }
        }
        for (const routineId of after) {
            if (!before.has(routineId)) {
                events.push({ type: PLUGIN_EVENT.PLUGIN_SHOWN, pluginId, routineId, source, occurredAt, eventId: makeId() });
            }
        }
    }
    return events;
}
