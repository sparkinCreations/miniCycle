/**
 * A routine's "view" — the search, filter and sort the user left it on —
 * read from state, and the questions other features ask of it. Pure: no DOM,
 * no AppState, no DI.
 *
 * The view is saved per routine in state.appState.routineViews by the task
 * search (ui/taskSearch.js), which also draws it. What a task's row shows is
 * decided here, from the task's record, so the search and anything that has
 * to agree with it (Task Timer's "start the next task", the Focus View Task
 * card) decide the same way (Dec 2026).
 *
 * @module utils/routineView
 */

import { LIMITS } from '../core/constants.js';
import { getPriorityLevel } from './priorityLevel.js';
import { sortTasksBySort, SORT_DIRECTION, TASK_SORT } from './taskSort.js';

/** The filter that keeps every task. */
export const VIEW_FILTER_ALL = 'all';

/** A routine nobody has searched, filtered or sorted. */
export const CLEAN_ROUTINE_VIEW = Object.freeze({
    query: '', filter: VIEW_FILTER_ALL, sort: TASK_SORT.DEFAULT, direction: SORT_DIRECTION.ASC
});

/**
 * A routine's saved view, checked for shape. A value this build does not know
 * is kept as is: taskMatchesView treats an unknown filter as All and the sort
 * an unknown sort as Default, so it narrows and orders nothing.
 * @param {Object|null} state
 * @param {string} routineId
 * @returns {{query: string, filter: string, sort: string, direction: string}}
 */
export function readRoutineView(state, routineId) {
    const views = state && state.appState ? state.appState.routineViews : null;
    const raw = views && typeof views === 'object' && typeof routineId === 'string'
        && Object.prototype.hasOwnProperty.call(views, routineId) ? views[routineId] : null;
    if (!raw || typeof raw !== 'object') return CLEAN_ROUTINE_VIEW;
    return {
        query: typeof raw.query === 'string' ? raw.query.slice(0, LIMITS.TASK_SEARCH_QUERY_MAX) : '',
        filter: typeof raw.filter === 'string' ? raw.filter : VIEW_FILTER_ALL,
        sort: typeof raw.sort === 'string' ? raw.sort : TASK_SORT.DEFAULT,
        direction: raw.direction === SORT_DIRECTION.DESC ? SORT_DIRECTION.DESC : SORT_DIRECTION.ASC
    };
}

/**
 * True when the category filter keeps this task.
 * @param {Object|undefined} task - The task's state record
 * @param {string} filter
 * @returns {boolean}
 */
export function taskMatchesFilter(task, filter) {
    switch (filter) {
        case 'incomplete': return task?.completed !== true;
        case 'completed':  return task?.completed === true;
        case 'priority':   return getPriorityLevel(task) !== null;
        case 'due-date':   return !!task?.dueDate;
        case 'recurring':  return task?.recurring === true;
        default:           return true;
    }
}

/**
 * True when the view shows this task: its name contains the search text
 * (case ignored, the text trimmed) and the filter keeps it.
 * @param {Object|undefined} task
 * @param {{query?: string, filter?: string}} view
 * @returns {boolean}
 */
export function taskMatchesView(task, view) {
    const query = String(view?.query ?? '').toLowerCase().trim();
    const textMatch = query === '' || String(task?.text ?? '').toLowerCase().includes(query);
    return textMatch && taskMatchesFilter(task, view?.filter);
}

/**
 * The task that comes next after one is finished: the first task that is not
 * checked off and that the view shows, looking down the list in the view's
 * order from the finished task, then from the top down to it. Started in the
 * middle of the list, that goes on down it and comes back for the tasks left
 * above. Null when there is none. `accept` narrows it further: the Task
 * Timer's Timer moving on alone skips to the next task that has a Timer.
 * @param {Object[]} tasks - The routine's tasks, in routine order
 * @param {{query?: string, filter?: string, sort?: string, direction?: string}} view
 * @param {string} afterTaskId - The task just finished (never returned)
 * @param {(task: Object) => boolean} [accept] - Only a task this accepts
 * @returns {Object|null}
 */
export function nextOpenTaskInView(tasks, view, afterTaskId, accept = null) {
    const ordered = sortTasksBySort(tasks, view?.sort, view?.direction);
    const from = ordered.findIndex(task => task && task.id === afterTaskId);
    const candidates = from === -1 ? ordered : [...ordered.slice(from + 1), ...ordered.slice(0, from)];
    return candidates.find(task => task && typeof task.id === 'string' && task.id !== afterTaskId
        && task.completed !== true && taskMatchesView(task, view)
        && (typeof accept !== 'function' || accept(task) === true)) || null;
}
