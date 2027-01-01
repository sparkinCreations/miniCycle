/**
 * History events — the one shape and the one write for a routine's History
 * → Events list (state.data.routine[id].history = { events[], maxEvents }).
 *
 * historyManager.logEvent writes through it for the routine that is open.
 * A write that happens inside another update — the daily auto-uncheck, which
 * can fire for routines that are not open, at boot, before the History
 * module has loaded, and must not add an Undo step — appends its event
 * inside that same producer with these helpers (Dec 2026: the scheduled
 * uncheck left no History entry at all).
 *
 * Pure leaf: no DOM, no state access of its own.
 *
 * @module utils/historyEvents
 */

import { LIMITS } from '../core/constants.js';

/**
 * A new event, newest-first order is the list's job.
 * @param {string} type - e.g. 'cycle_completed', 'tasks_auto_unchecked'
 * @param {Object} [details]
 * @param {number} [now]
 * @returns {{id: string, type: string, timestamp: number, details: Object}}
 */
export function createHistoryEvent(type, details = {}, now = Date.now()) {
    return {
        id: `evt-${now}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        timestamp: now,
        details
    };
}

/**
 * Put an event at the top of a routine's History and keep the list within
 * LIMITS.HISTORY_MAX_EVENTS. Mutates the routine: call inside an
 * AppState.update producer.
 * @param {Object|null|undefined} routine
 * @param {Object} event - createHistoryEvent()
 * @returns {boolean} Whether it was written
 */
export function appendHistoryEvent(routine, event) {
    if (!routine || !event) return false;
    if (!routine.history || !Array.isArray(routine.history.events)) {
        routine.history = { events: [], maxEvents: LIMITS.HISTORY_MAX_EVENTS };
    }
    routine.history.events.unshift(event);
    if (routine.history.events.length > LIMITS.HISTORY_MAX_EVENTS) {
        routine.history.events = routine.history.events.slice(0, LIMITS.HISTORY_MAX_EVENTS);
    }
    return true;
}
