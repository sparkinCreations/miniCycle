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

import { getRoutines, getRoutine, getActiveRoutineId } from '../utils/cycleMode.js';

/** Event types a plugin can receive through `onEvent(event)`. */
export const PLUGIN_EVENT = Object.freeze({
    TASK_ADDED: 'taskAdded',
    TASK_COMPLETED: 'taskCompleted',
    TASK_UNCOMPLETED: 'taskUncompleted',
    TASK_REMOVED: 'taskRemoved',
    CYCLE_COMPLETED: 'cycleCompleted',
    ROUTINE_REMOVED: 'routineRemoved',
    ROUTINE_SWITCHED: 'routineSwitched'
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
 * Emit one routine's task and cycle events, in the documented order:
 * taskRemoved → taskCompleted / taskUncompleted → taskAdded → cycleCompleted.
 * @param {string} routineId
 * @param {Object} before - The routine before the update
 * @param {Object} after - The routine after the update
 * @param {(type: string, fields: Object) => void} emit
 */
function diffRoutine(routineId, before, after, emit) {
    const oldTasks = tasksById(before);
    const newTasks = tasksById(after);

    for (const [taskId, task] of oldTasks) {
        if (!newTasks.has(taskId)) {
            emit(PLUGIN_EVENT.TASK_REMOVED, { routineId, taskId, wasCompleted: task.completed === true });
        }
    }

    for (const [taskId, task] of newTasks) {
        const prev = oldTasks.get(taskId);
        if (!prev) continue;
        const was = prev.completed === true;
        const is = task.completed === true;
        if (!was && is) emit(PLUGIN_EVENT.TASK_COMPLETED, { routineId, taskId });
        else if (was && !is) emit(PLUGIN_EVENT.TASK_UNCOMPLETED, { routineId, taskId });
    }

    for (const taskId of newTasks.keys()) {
        if (!oldTasks.has(taskId)) emit(PLUGIN_EVENT.TASK_ADDED, { routineId, taskId });
    }

    const newCount = cycleCountOf(after);
    if (newCount > cycleCountOf(before)) {
        emit(PLUGIN_EVENT.CYCLE_COMPLETED, { routineId, cycleCount: newCount });
    }
}

/**
 * Derive the plugin events implied by one state change.
 *
 * Order (stable, relied on by plugins):
 *   1. per routine present before and after, in the NEW state's key order:
 *      taskRemoved → taskCompleted / taskUncompleted → taskAdded → cycleCompleted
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
        if (before && after) diffRoutine(routineId, before, after, emit);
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
