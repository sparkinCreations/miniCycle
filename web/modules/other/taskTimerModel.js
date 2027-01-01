/**
 * Task Timer — the timing rules, as pure functions over the plugin's data.
 *
 * No DOM, no AppState, no clock of its own: every function takes the data
 * (the `data` of `state.plugins.taskTimer`, see utils/pluginData.js) and the
 * time `now` in milliseconds since the epoch, and changes the data in place.
 * taskTimerPlugin.js calls these inside host.updateData(), which hands them a
 * copy and saves the result.
 *
 * Shape (TIMER_DATA_VERSION 1):
 *
 *   {
 *     running: null | {          // the one run in progress, app-wide
 *       routineId,
 *       startedAt,               // when this run of the routine clock began
 *       checkpointAt,            // last moment the app is known to have been open
 *       task: null | { taskId, text, startedAt }
 *     },
 *     open: {                    // timing of the cycle in progress, per routine
 *       [routineId]: { startedAt, elapsedMs, tasks: { [taskId]: text }, segments: [segment] }
 *     },
 *     cycles: {                  // finished cycle timings, oldest first
 *       [routineId]: [{ startedAt, endedAt, closedAt, elapsedMs, endReason, cycleNumber, tasks, segments, doneTasks?,
 *                       timers?, timersOnly? }]   // timers: { [taskId]: { lengthS, spentMs } }, how each
 *                                                // Timer of the cycle went; timersOnly: no Stopwatch time
 *     },
 *     todo: {                    // To-Do mode: times of tasks still in the list, per routine
 *       [routineId]: { tasks: { [taskId]: text }, segments: [segment] }
 *     },
 *     todoDone: {                // To-Do times of tasks that left the list, oldest first
 *       [routineId]: [{ taskId, text, startedAt, endedAt, closedAt, elapsedMs, endReason, timer?, timersOnly? }]
 *     },
 *     modeNoteSeen: true,        // optional: the user has been told that To-Do mode and the
 *                                // cycle modes keep separate times (see markModeNoteSeen)
 *     stopwatchNoteSeen: true,   // optional: told the button is now the Stopwatch (markStopwatchNoteSeen)
 *     noticeHintSeen: true,      // optional: told how to get the Timer's notification at 0:00 (markNoticeHintSeen)
 *     linkNoteSeen: true,        // optional: told a Timer starts its Stopwatch too (markLinkNoteSeen)
 *     startNextTipSeen: true,    // optional: told Start the Next Task Automatically exists (markStartNextTipSeen)
 *     buttons: {                 // optional: which of the timer's task buttons a routine
 *       [routineId]: { stopwatch?: boolean, countdown?: boolean }   // shows (TIMER_BUTTON);
 *     },                         // absent = the default, Stopwatch on and Timer off
 *     countdowns: {              // optional: the Timer (countdown) of each task that has
 *       [routineId]: {           // started one; absent = at full length
 *         [taskId]: { spentMs, armedAt, alerted?, lengthS?, firstAt?, text? }   // armedAt: when it last started
 *       }                        // counting down, null while stopped; alerted: the user
 *                                // was told it reached 0:00 (once, until Reset)
 *     }
 *   }
 *
 *   THE COUNTDOWN runs on its own clock, apart from the Stopwatch: here it
 *   counts down and nothing else, and adds to no time in History. Whether
 *   Timer ▶ also starts the task's Stopwatch is the plugin's setting (Timer
 *   Also Starts the Stopwatch, on by default: taskTimerPlugin.js
 *   toggleCountdown); until Dec 2026 the countdown was armed over the task's
 *   timing, so the two could not be parted. One Timer counts at a
 *   time: starting one pauses any other (armCountdown). Its pause, checking
 *   its task off, a routine switch, a mode change and the plugin hidden there
 *   pause it (pauseCountdown). Whether a task HAS a Timer, and its
 *   length, are not here: they are part of how the routine is set up, so they
 *   are on the task (task.plugins.taskTimer = { countdownOn, countdownSeconds },
 *   utils/pluginData.js; hasCountdown, withCountdownShown) and travel with it.
 *   The hourglass button adds a Timer to one task at the Default Timer Length
 *   and takes it off again, keeping the length (Dec 2026: until then every
 *   task showed one, at 5:00). Checking or unchecking a task
 *   leaves the countdown where it is; Reset puts it back to full length, and
 *   so does the end of a cycle (every task's) or the task leaving the list.
 *
 *   A finished cycle's `doneTasks` ({ [taskId]: text }) is every task the cycle
 *   did, timed or not, from the reset that ended it, so History can say "1 of 2
 *   tasks timed" and list the rest as Not timed. It arrived in Dec 2026 without
 *   a version bump: a record without it says nothing about coverage.
 *
 *   running.mode is 'todo' for a task timed in To-Do mode, absent (or
 *   'cycle') otherwise. `todo`, `todoDone`, `modeNoteSeen` and `buttons` arrived in
 *   Dec 2026 without a version bump: a document without them reads as having none.
 *
 *   segment = { taskId: string|null, startedAt, elapsedMs, endReason }
 *             taskId null = a run of the routine clock itself
 *
 * The unit is the CYCLE: a routine's clock runs from the first Play (or
 * Resume) to Stop, a routine switch, a mode change, the last task checked off,
 * or the cycle's end, and the runs of one cycle add up to that cycle's time.
 * Task segments are the detail underneath. Auto and Manual Cycle share the
 * cycle in progress: a mode change only pauses it.
 *
 * TO-DO MODE has no cycle clock. A task timed there records its own time in
 * `todo`, kept apart from the cycle's: nothing done in To-Do mode adds to or
 * takes from a cycle's time, and the cycle in progress waits, paused, for the
 * routine to go back to a cycle mode. When a timed task leaves the list
 * (cleared, deleted, or its routine deleted) its time moves to `todoDone`.
 *
 * Rules the functions keep (MINICYCLE_PLUGIN_SYSTEM_AND_TASK_TIMER_PLAN.md §4):
 * - one task runs at a time, in one routine at a time;
 * - a closed segment is never rewritten; the same segment is never added twice
 *   (a segment is identified by its taskId and startedAt);
 * - elapsed time is always `end - start` from stored timestamps, never a count
 *   of ticks; a negative result (the device clock moved back) is saved as 0 and
 *   one longer than LIMITS.TASK_TIMER_MAX_SEGMENT_MS is saved as that limit.
 *
 * @module other/taskTimerModel
 */

import { LIMITS } from '../core/constants.js';
import { PLUGIN_EVENT_SOURCE } from './pluginEvents.js';

/** Version of the shape above. Independent of SCHEMA.CURRENT and of a task's schemaVersion. */
export const TIMER_DATA_VERSION = 1;

/** Why a segment or a cycle's timing ended. */
export const END_REASON = Object.freeze({
    MANUAL_PAUSE: 'manual_pause',
    TASK_COMPLETED: 'task_completed',
    SWITCHED_TASK: 'switched_task',
    TASK_DELETED: 'task_deleted',
    ROUTINE_STOPPED: 'routine_stopped',
    ROUTINE_SWITCHED: 'routine_switched',
    ROUTINE_RESET: 'routine_reset',
    ROUTINE_DELETED: 'routine_deleted',
    CYCLE_COMPLETED: 'cycle_completed',
    ALL_TASKS_COMPLETED: 'all_tasks_completed',
    MODE_CHANGED: 'mode_changed',
    CYCLE_UNDONE: 'cycle_undone',
    ROUTINE_REPLACED: 'routine_replaced',   // not written since Jan 2027 (forgetReplacedRoutine drops the run); kept so its label still resolves
    TASK_CLEARED: 'task_cleared',
    PLUGIN_DISABLED: 'plugin_disabled',
    INTERRUPTED: 'interrupted'
});

/** The kind of run in progress: a cycle-mode run (the routine clock) or a To-Do task. */
export const RUN_MODE = Object.freeze({ CYCLE: 'cycle', TODO: 'todo' });

/** The routine mode (utils/cycleMode.js getCycleMode) that has no cycle clock. */
export const TODO_MODE = 'todo';

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isTime = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/**
 * `end - start`, kept inside [0, LIMITS.TASK_TIMER_MAX_SEGMENT_MS].
 * @param {number} startedAt
 * @param {number} endedAt
 * @returns {number}
 */
export function elapsedBetween(startedAt, endedAt) {
    if (!isTime(startedAt) || !isTime(endedAt)) return 0;
    return Math.min(Math.max(0, Math.round(endedAt - startedAt)), LIMITS.TASK_TIMER_MAX_SEGMENT_MS);
}

/**
 * Make `data` a usable timer document in place: missing or malformed parts are
 * replaced by empty ones. Never throws. Returns the same object when it was
 * one, a new object otherwise.
 * @param {*} data
 * @returns {Object}
 */
export function ensureTimerData(data) {
    const doc = isPlainObject(data) ? data : {};
    if (!isPlainObject(doc.open)) doc.open = {};
    if (!isPlainObject(doc.cycles)) doc.cycles = {};
    if (!isPlainObject(doc.todo)) doc.todo = {};
    if (!isPlainObject(doc.todoDone)) doc.todoDone = {};

    const run = doc.running;
    const usable = isPlainObject(run) && typeof run.routineId === 'string' && run.routineId && isTime(run.startedAt);
    if (!usable) {
        doc.running = null;
    } else {
        if (!isTime(run.checkpointAt) || run.checkpointAt < run.startedAt) run.checkpointAt = run.startedAt;
        const task = run.task;
        if (!(isPlainObject(task) && typeof task.taskId === 'string' && task.taskId && isTime(task.startedAt))) {
            run.task = null;
        }
        if (run.mode !== RUN_MODE.TODO) run.mode = RUN_MODE.CYCLE;
        // A To-Do run is its task: with the task gone there is nothing running.
        if (run.mode === RUN_MODE.TODO && !run.task) doc.running = null;
    }
    return doc;
}

/** @returns {boolean} True when `run` is a task timed in To-Do mode (no cycle clock) */
const isTodoRun = (run) => !!run && run.mode === RUN_MODE.TODO;

/** The routine's cycle-mode run, or null (none, another routine's, or a To-Do task). */
function cycleRunOf(data, routineId) {
    const run = isPlainObject(data) ? data.running : null;
    return run && run.routineId === routineId && !isTodoRun(run) ? run : null;
}

/**
 * Bring stored data from an older `dataVersion` to TIMER_DATA_VERSION.
 * Version 1 is the first, so there is nothing to convert yet; a later version
 * adds its step to this function and stays able to read every earlier shape.
 * @param {*} data
 * @param {number} _fromVersion
 * @returns {Object}
 */
export function migrateTimerData(data, _fromVersion) {
    return ensureTimerData(data);
}

/** @param {Object} data @param {string} routineId @returns {Object} The open cycle timing, created if missing */
/**
 * A record's segments with anything that is not a segment left out. Stored
 * data is only held to "plain JSON" on the way in (a backup, and since Jan
 * 2027 a routine file someone else wrote), so a list can hold a null or a
 * string; the writers below read a segment's fields, and one bad entry would
 * stop every later completion in that routine.
 * @param {*} segments
 * @returns {Array<Object>} The same array when there is nothing to leave out
 */
function realSegments(segments) {
    if (!Array.isArray(segments)) return [];
    return segments.every(isPlainObject) ? segments : segments.filter(isPlainObject);
}

/** @returns {number} When a segment ended, or 0 for one with no usable start */
const segmentEnd = (segment) => (isTime(segment.startedAt) ? segment.startedAt + (isTime(segment.elapsedMs) ? segment.elapsedMs : 0) : 0);

function openFor(data, routineId, now) {
    if (!own(data.open, routineId) || !isPlainObject(data.open[routineId])) {
        data.open[routineId] = { startedAt: now, elapsedMs: 0, tasks: {}, segments: [] };
    }
    const open = data.open[routineId];
    if (!isPlainObject(open.tasks)) open.tasks = {};
    open.segments = realSegments(open.segments);
    if (!isTime(open.elapsedMs)) open.elapsedMs = 0;
    if (!isTime(open.startedAt)) open.startedAt = now;
    return open;
}

/** @returns {Object} The routine's To-Do task times, created if missing */
function todoFor(data, routineId) {
    if (!own(data.todo, routineId) || !isPlainObject(data.todo[routineId])) {
        data.todo[routineId] = { tasks: {}, segments: [] };
    }
    const todo = data.todo[routineId];
    if (!isPlainObject(todo.tasks)) todo.tasks = {};
    todo.segments = realSegments(todo.segments);
    return todo;
}

/**
 * Add a closed segment unless the same one (taskId + startedAt) is there.
 * @returns {boolean} True when it was added
 */
function addSegment(open, segment) {
    const duplicate = open.segments.some(s => s && s.taskId === segment.taskId && s.startedAt === segment.startedAt);
    if (duplicate) return false;
    open.segments.push(segment);
    return true;
}

/**
 * Close the running task's segment at `endAt`, into the cycle in progress or,
 * for a To-Do run, the routine's To-Do times. The routine clock keeps running.
 * @param {Object} data
 * @param {number} endAt
 * @param {string} reason - One of END_REASON
 * @returns {boolean} True when a task was running
 */
function closeTask(data, endAt, reason) {
    const run = data.running;
    if (!run || !run.task) return false;
    const open = isTodoRun(run) ? todoFor(data, run.routineId) : openFor(data, run.routineId, run.startedAt);
    const { taskId, text, startedAt } = run.task;
    addSegment(open, { taskId, startedAt, elapsedMs: elapsedBetween(startedAt, endAt), endReason: reason });
    if (typeof text === 'string' && text) open.tasks[taskId] = text.slice(0, LIMITS.TASK_TIMER_TASK_NAME_MAX);
    run.task = null;
    return true;
}

/**
 * Start (or resume) a task. In a cycle mode it starts the routine clock when
 * that is not running; in To-Do mode (`mode: 'todo'`) only the task is timed.
 * Closes another running task first (`switched_task`), and stops a run in
 * another routine (`routine_switched`) or of the other kind (`mode_changed`)
 * first: one task, in one routine.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {string} args.taskId
 * @param {string} [args.text] - The task's name, kept for the history
 * @param {number} args.now
 * @param {string} [args.mode] - The routine's mode (getCycleMode); 'todo' times the task alone
 * @returns {boolean} True when something changed
 */
export function startTask(data, { routineId, taskId, text = '', now, mode = '' }) {
    if (typeof routineId !== 'string' || !routineId || typeof taskId !== 'string' || !taskId || !isTime(now)) return false;
    ensureTimerData(data);
    const runMode = mode === TODO_MODE ? RUN_MODE.TODO : RUN_MODE.CYCLE;

    if (data.running && data.running.routineId !== routineId) {
        stopRoutine(data, { now, reason: END_REASON.ROUTINE_SWITCHED });
    }
    if (data.running && data.running.mode !== runMode) {
        stopRoutine(data, { now, reason: END_REASON.MODE_CHANGED });
    }
    if (data.running && data.running.task && data.running.task.taskId === taskId) return false;
    if (data.running && data.running.task) closeTask(data, now, END_REASON.SWITCHED_TASK);

    if (!data.running) {
        data.running = { routineId, startedAt: now, checkpointAt: now, task: null, mode: runMode };
    }
    if (runMode === RUN_MODE.TODO) todoFor(data, routineId);
    else openFor(data, routineId, now);
    data.running.task = { taskId, text: String(text || '').slice(0, LIMITS.TASK_TIMER_TASK_NAME_MAX), startedAt: now };
    data.running.checkpointAt = Math.max(data.running.checkpointAt, now);
    return true;
}

/**
 * Pause the running task. The routine clock keeps running — unless
 * `clockFollowsTask`: the cycle time is not on screen anywhere (see the
 * hidden-clock rule in taskTimerPlugin.js), so a clock nobody can see or stop
 * must not go on counting. It stops with the task, for the same reason.
 * @param {Object} data
 * @param {Object} args
 * @param {number} args.now
 * @param {string} [args.reason]
 * @param {boolean} [args.clockFollowsTask=false]
 * @returns {boolean} True when a task was running
 */
export function pauseTask(data, { now, reason = END_REASON.MANUAL_PAUSE, clockFollowsTask = false }) {
    ensureTimerData(data);
    if (!data.running || !data.running.task) return false;
    if (clockFollowsTask || isTodoRun(data.running)) return stopRoutine(data, { now, reason });
    const closed = closeTask(data, now, reason);
    if (closed) data.running.checkpointAt = Math.max(data.running.checkpointAt, now);
    return closed;
}

/**
 * Stop the routine clock: closes the running task too, and adds this run to
 * the open cycle's time. The cycle's timing stays open — Play or Resume
 * continues it. For a To-Do run it closes the task, and that is all.
 * @param {Object} data
 * @param {Object} args
 * @param {number} args.now
 * @param {string} [args.reason]
 * @returns {boolean} True when a run was in progress
 */
export function stopRoutine(data, { now, reason = END_REASON.ROUTINE_STOPPED }) {
    ensureTimerData(data);
    const run = data.running;
    if (!run) return false;
    closeTask(data, now, reason);
    if (isTodoRun(run)) {
        data.running = null;
        return true;
    }
    const open = openFor(data, run.routineId, run.startedAt);
    const elapsedMs = elapsedBetween(run.startedAt, now);
    if (addSegment(open, { taskId: null, startedAt: run.startedAt, elapsedMs, endReason: reason })) {
        open.elapsedMs += elapsedMs;
    }
    data.running = null;
    return true;
}

/**
 * Resume: start the routine clock with no task, continuing the cycle in
 * progress. Stops a run elsewhere first, as starting a task does.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {number} args.now
 * @returns {boolean} True when the clock started
 */
export function startClock(data, { routineId, now }) {
    if (typeof routineId !== 'string' || !routineId || !isTime(now)) return false;
    ensureTimerData(data);
    if (cycleRunOf(data, routineId)) return false;
    if (data.running) {
        const reason = data.running.routineId === routineId ? END_REASON.MODE_CHANGED : END_REASON.ROUTINE_SWITCHED;
        stopRoutine(data, { now, reason });
    }
    data.running = { routineId, startedAt: now, checkpointAt: now, task: null, mode: RUN_MODE.CYCLE };
    openFor(data, routineId, now);
    return true;
}

/**
 * End the timing of a routine's cycle in progress and file it under the
 * finished cycles. Stops the clock first when it is running there. Does
 * nothing when this cycle was never timed.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {number} args.now
 * @param {string} args.reason - `cycle_completed`, `routine_reset` or `routine_deleted`
 * @param {number|null} [args.cycleNumber] - The routine's cycle count after a completion
 * @param {Object|null} [args.doneTasks] - { [taskId]: text }: the tasks the reset unchecked or cleared
 * @returns {boolean} True when a cycle timing was filed
 */
export function finishCycle(data, { routineId, now, reason, cycleNumber = null, doneTasks = null }) {
    ensureTimerData(data);
    if (cycleRunOf(data, routineId)) stopRoutine(data, { now, reason });
    // How the cycle's Timers went goes with it (Dec 2026). A cycle that only
    // used Timers (the Stopwatch hidden, or not started with them) is filed
    // too, marked timersOnly: it has no time of its own to show.
    const timers = countdownResults(data, routineId, now);
    const hasTimers = Object.keys(timers).length > 0;
    const withTimers = hasTimers ? { timers } : {};
    if (!own(data.open, routineId) || openFor(data, routineId, now).segments.length === 0) {
        if (own(data.open, routineId)) delete data.open[routineId];
        return hasTimers && fileTimersOnlyCycle(data, { routineId, now, reason, cycleNumber, doneTasks, timers });
    }

    const open = openFor(data, routineId, now);
    delete data.open[routineId];

    const lastEnd = open.segments.reduce((latest, s) => Math.max(latest, segmentEnd(s)), open.startedAt);
    if (!own(data.cycles, routineId) || !Array.isArray(data.cycles[routineId])) data.cycles[routineId] = [];
    const list = data.cycles[routineId];
    if (list.some(c => c && c.startedAt === open.startedAt)) return false;
    list.push({
        ...withTimers,
        startedAt: open.startedAt,
        endedAt: lastEnd,
        elapsedMs: open.elapsedMs,
        closedAt: now,
        endReason: reason,
        cycleNumber: Number.isInteger(cycleNumber) ? cycleNumber : null,
        tasks: open.tasks,
        segments: open.segments,
        ...(isPlainObject(doneTasks) && Object.keys(doneTasks).length > 0 ? { doneTasks: { ...doneTasks } } : {})
    });
    return true;
}

/** A finished cycle that only used Timers: no Stopwatch time, so `elapsedMs` 0 and `timersOnly`. */
function fileTimersOnlyCycle(data, { routineId, now, reason, cycleNumber, doneTasks, timers }) {
    const startedAt = firstCountdownStart(data, routineId) ?? now;
    if (!own(data.cycles, routineId) || !Array.isArray(data.cycles[routineId])) data.cycles[routineId] = [];
    const list = data.cycles[routineId];
    if (list.some(c => c && c.startedAt === startedAt)) return false;
    list.push({
        startedAt, endedAt: now, elapsedMs: 0, closedAt: now, endReason: reason,
        cycleNumber: Number.isInteger(cycleNumber) ? cycleNumber : null,
        tasks: {}, segments: [], timers, timersOnly: true,
        ...(isPlainObject(doneTasks) && Object.keys(doneTasks).length > 0 ? { doneTasks: { ...doneTasks } } : {})
    });
    return true;
}

/**
 * True when a finished cycle has a time of its own (the Stopwatch timed it),
 * not only Timer results: what "Last timed cycle took" and the finish line read.
 * @param {Object|null} record
 * @returns {boolean}
 */
export function isTimedCycle(record) {
    return isPlainObject(record) && record.timersOnly !== true && isTime(record.elapsedMs);
}

/**
 * A cycle completion reaches the timer as TWO updates: the app unchecks the
 * tasks (taskCycleReset.resetTasksImpl), then raises the cycle count in a
 * write of its own (cycleCompletion.incrementCycleCount). The first looks
 * exactly like a manual reset, so the timing is filed as `routine_reset`;
 * when the count follows straight after, that record is this cycle's and is
 * relabelled. A reset the user asked for is never followed by a count.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {number} args.now - When the count was raised
 * @param {number|null} args.cycleNumber
 * @returns {boolean} True when a record was relabelled
 */
function completeJustResetCycle(data, { routineId, now, cycleNumber }) {
    if (!own(data.cycles, routineId) || !Array.isArray(data.cycles[routineId])) return false;
    const list = data.cycles[routineId];
    const record = list[list.length - 1];
    if (!record || record.endReason !== END_REASON.ROUTINE_RESET || !isTime(record.closedAt)) return false;
    const gap = now - record.closedAt;
    if (gap < 0 || gap > LIMITS.TASK_TIMER_COUNT_FOLLOWS_RESET_MS) return false;

    record.endReason = END_REASON.CYCLE_COMPLETED;
    record.cycleNumber = Number.isInteger(cycleNumber) ? cycleNumber : null;
    for (const segment of Array.isArray(record.segments) ? record.segments : []) {
        if (segment && segment.endReason === END_REASON.ROUTINE_RESET) segment.endReason = END_REASON.CYCLE_COMPLETED;
    }
    return true;
}

/**
 * The routine was written over by an import's Replace. Its times — the cycle
 * in progress, the finished cycles, the To-Do times — were already replaced
 * WITH it, in the import's own write: the old routine's dropped and the
 * file's, when it carries some, put in their place (utils/pluginData.js
 * replaceRoutinePluginData; these are the stores the catalog names in
 * `routineData`). So they are left alone here. Until Jan 2027 this dropped
 * them itself, which would now delete what had just arrived.
 *
 * What is left is this device's: a run in the old routine is dropped unfiled
 * (its task is gone, and filing it would add the old routine's time to the
 * new one's cycle in progress), and the routine starts again on the default
 * buttons with every Timer at full length.
 * @param {Object} data
 * @param {string} routineId
 * @returns {boolean} True when something was dropped
 */
export function forgetReplacedRoutine(data, routineId) {
    ensureTimerData(data);
    let changed = false;
    if (data.running && data.running.routineId === routineId) {
        data.running = null;
        changed = true;
    }
    // The routine's button choice goes with it (a replaced routine starts on the defaults).
    if (isPlainObject(data.buttons) && own(data.buttons, routineId)) {
        delete data.buttons[routineId];
        changed = true;
    }
    return clearCountdowns(data, routineId) || changed;
}

/**
 * Undo took back a cycle completion: the cycle it filed becomes the cycle in
 * progress again, with all its time, PAUSED — the user presses Play or Resume
 * to go on. Undo snapshots hold the routine, not plugin data, so without this
 * the tasks came back checked while their times stayed filed under a cycle
 * that, as far as the routine knows, never finished (Dec 2026).
 *
 * Only the cycle that completion filed is reopened: the routine's last record,
 * completed, with that cycle number. Time already counted toward the next
 * cycle (timed after the completion, before the Undo) joins it.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {number} args.cycleNumber - The cycle count before the Undo: the number the completion gave
 * @param {number} args.now
 * @returns {boolean} True when a cycle was reopened
 */
export function reopenCycle(data, { routineId, cycleNumber, now }) {
    ensureTimerData(data);
    const list = own(data.cycles, routineId) && Array.isArray(data.cycles[routineId]) ? data.cycles[routineId] : null;
    const record = list && list.length > 0 ? list[list.length - 1] : null;
    if (!isPlainObject(record) || record.endReason !== END_REASON.CYCLE_COMPLETED) return false;
    if (Number.isInteger(record.cycleNumber) && record.cycleNumber !== cycleNumber) return false;
    if (cycleRunOf(data, routineId)) stopRoutine(data, { now, reason: END_REASON.CYCLE_UNDONE });
    const later = own(data.open, routineId) && isPlainObject(data.open[routineId]) ? openFor(data, routineId, now) : null;
    list.pop();
    if (list.length === 0) delete data.cycles[routineId];
    data.open[routineId] = {
        startedAt: record.startedAt,
        elapsedMs: (isTime(record.elapsedMs) ? record.elapsedMs : 0) + (later ? later.elapsedMs : 0),
        tasks: { ...(isPlainObject(record.tasks) ? record.tasks : {}), ...(later ? later.tasks : {}) },
        segments: [...(Array.isArray(record.segments) ? record.segments : []), ...(later ? later.segments : [])]
    };
    return true;
}

/**
 * The app was closed while the clock ran and the user chose not to count the
 * gap (or could not be asked): close everything at the last checkpoint.
 * @param {Object} data
 * @returns {boolean} True when a run was closed
 */
export function closeInterrupted(data) {
    ensureTimerData(data);
    if (!data.running) return false;
    return stopRoutine(data, { now: data.running.checkpointAt, reason: END_REASON.INTERRUPTED });
}

/**
 * Record that the app is open at `now`. The checkpoint is where an
 * interrupted run is closed, so it only ever moves forward.
 * @param {Object} data
 * @param {number} now
 * @returns {boolean} True when it moved
 */
export function checkpoint(data, now) {
    ensureTimerData(data);
    if (!data.running || !isTime(now) || now <= data.running.checkpointAt) return false;
    data.running.checkpointAt = now;
    return true;
}

/**
 * Delete a routine's finished cycle timings and the To-Do times of tasks that
 * left its list. The cycle in progress, and the times of tasks still in the
 * list, are kept.
 * @param {Object} data
 * @param {string} routineId
 * @returns {number} How many records were deleted
 */
export function deleteHistory(data, routineId) {
    ensureTimerData(data);
    let count = 0;
    for (const store of [data.cycles, data.todoDone]) {
        if (!own(store, routineId)) continue;
        count += Array.isArray(store[routineId]) ? store[routineId].length : 0;
        delete store[routineId];
    }
    return count;
}

/**
 * "Clear this cycle's time": throw away the timing of the routine's cycle in
 * progress, the clock with it when it runs. Finished cycles and To-Do times
 * are kept.
 * @param {Object} data
 * @param {string} routineId
 * @returns {boolean} True when there was something to clear
 */
export function clearOpenCycle(data, routineId) {
    ensureTimerData(data);
    let cleared = false;
    if (cycleRunOf(data, routineId)) {
        data.running = null;
        cleared = true;
    }
    if (own(data.open, routineId)) {
        delete data.open[routineId];
        cleared = true;
    }
    return cleared;
}

/**
 * Settings → Reset Options → Clear Timer History: every routine's times,
 * finished and in progress, and the run in progress.
 * @param {Object} data
 * @returns {boolean} True when there was something to clear
 */
export function clearAllTimes(data) {
    ensureTimerData(data);
    const had = !!data.running
        || [data.open, data.cycles, data.todo, data.todoDone].some(store => Object.keys(store).length > 0)
        || (isPlainObject(data.countdowns) && Object.keys(data.countdowns).length > 0);
    delete data.countdowns;
    data.running = null;
    data.open = {};
    data.cycles = {};
    data.todo = {};
    data.todoDone = {};
    return had;
}

/**
 * A task left the list: move its To-Do time, if it has any, to the routine's
 * To-Do history. The running task must already be closed.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {string} args.taskId
 * @param {number} args.now
 * @param {string} args.reason - `task_cleared`, `task_deleted` or `routine_deleted`
 * @param {string} [args.text] - Its name, for a Timer filed alone (no To-Do time to carry it)
 * @param {boolean} [args.timerAlone=false] - File a Timer's result even with no To-Do time (To-Do mode)
 * @returns {boolean} True when a time (or a Timer's result) was filed
 */
export function fileTodoTask(data, { routineId, taskId, now, reason, text: givenText = '', timerAlone = false }) {
    ensureTimerData(data);
    // How its Timer went goes with it (Dec 2026), even with no Stopwatch time.
    const timer = own(countdownResults(data, routineId, now), taskId) ? countdownResults(data, routineId, now)[taskId] : null;
    const hasTodo = own(data.todo, routineId) && isPlainObject(data.todo[routineId]);
    if (!hasTodo && !timer) return false;
    const todo = hasTodo ? todoFor(data, routineId) : { tasks: {}, segments: [] };
    const mine = todo.segments.filter(s => s && s.taskId === taskId);
    const text = own(todo.tasks, taskId) ? String(todo.tasks[taskId]) : String(givenText || '');
    if (hasTodo) {
        todo.segments = todo.segments.filter(s => !(s && s.taskId === taskId));
        delete todo.tasks[taskId];
        if (todo.segments.length === 0) delete data.todo[routineId];
    }
    if (mine.length === 0 && !(timer && timerAlone)) return false;
    if (mine.length === 0) {
        if (!own(data.todoDone, routineId) || !Array.isArray(data.todoDone[routineId])) data.todoDone[routineId] = [];
        const done = data.todoDone[routineId];
        done.push({ taskId, text, startedAt: now, endedAt: now, closedAt: now, elapsedMs: 0, endReason: reason, timer, timersOnly: true });
        if (done.length > LIMITS.TASK_TIMER_TODO_HISTORY_MAX) done.splice(0, done.length - LIMITS.TASK_TIMER_TODO_HISTORY_MAX);
        return true;
    }

    const elapsedMs = mine.reduce((sum, s) => sum + (isTime(s.elapsedMs) ? s.elapsedMs : 0), 0);
    const startedAt = mine.reduce((first, s) => Math.min(first, isTime(s.startedAt) ? s.startedAt : first), now);
    const endedAt = mine.reduce((last, s) => Math.max(last, (s.startedAt || 0) + (s.elapsedMs || 0)), startedAt);
    if (!own(data.todoDone, routineId) || !Array.isArray(data.todoDone[routineId])) data.todoDone[routineId] = [];
    const list = data.todoDone[routineId];
    list.push({ taskId, text, startedAt, endedAt, closedAt: now, elapsedMs, endReason: reason, ...(timer ? { timer } : {}) });
    if (list.length > LIMITS.TASK_TIMER_TODO_HISTORY_MAX) list.splice(0, list.length - LIMITS.TASK_TIMER_TODO_HISTORY_MAX);
    return true;
}

/**
 * Undo brought back a task that had left the list: its To-Do time comes back
 * with it, off the To-Do history. Undo snapshots hold the routine, not plugin
 * data, so without this the task returned showing no time while the history
 * kept a "Cleared" row for it, and clearing it again added a second row
 * (Dec 2026). A Redo of the clear files the time again (fileTodoTask).
 *
 * The history keeps one total per task, so the time returns as one segment.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {string} args.taskId
 * @returns {boolean} True when a time was brought back
 */
export function restoreTodoTask(data, { routineId, taskId }) {
    ensureTimerData(data);
    const list = own(data.todoDone, routineId) && Array.isArray(data.todoDone[routineId]) ? data.todoDone[routineId] : null;
    if (!list) return false;
    let index = -1;
    for (let i = list.length - 1; i >= 0 && index < 0; i--) {
        if (isPlainObject(list[i]) && list[i].taskId === taskId) index = i;
    }
    if (index < 0) return false;

    const [record] = list.splice(index, 1);
    if (list.length === 0) delete data.todoDone[routineId];
    const todo = todoFor(data, routineId);
    addSegment(todo, {
        taskId,
        startedAt: isTime(record.startedAt) ? record.startedAt : 0,
        elapsedMs: isTime(record.elapsedMs) ? record.elapsedMs : 0,
        endReason: typeof record.endReason === 'string' ? record.endReason : ''
    });
    if (typeof record.text === 'string' && record.text) todo.tasks[taskId] = record.text.slice(0, LIMITS.TASK_TIMER_TASK_NAME_MAX);
    return true;
}

/**
 * The user has been told, once, that To-Do mode and the cycle modes keep
 * separate times (taskTimerPlugin.js shows it on the first mode switch of a
 * routine that has times). Kept through Clear Timer History: it is about
 * what the user knows, not about a time.
 * @param {Object} data
 * @returns {boolean} True when it was not marked before
 */
export function markModeNoteSeen(data) {
    ensureTimerData(data);
    if (data.modeNoteSeen === true) return false;
    data.modeNoteSeen = true;
    return true;
}

/** @param {Object|null} data @returns {boolean} True when the mode note has been shown */
export function hasSeenModeNote(data) {
    return isPlainObject(data) && data.modeNoteSeen === true;
}

/**
 * The user who had the timer before it had two buttons has been told, once,
 * that its button is now the Stopwatch and that a Timer counts down (version
 * 1.1.0, Dec 2026; taskTimerPlugin.js). Kept like modeNoteSeen.
 * @param {Object} data
 * @returns {boolean} True when it was not marked before
 */
export function markStopwatchNoteSeen(data) {
    ensureTimerData(data);
    if (data.stopwatchNoteSeen === true) return false;
    data.stopwatchNoteSeen = true;
    return true;
}

/** @param {Object|null} data @returns {boolean} True when the Stopwatch note has been shown */
export function hasSeenStopwatchNote(data) {
    return isPlainObject(data) && data.stopwatchNoteSeen === true;
}

/**
 * The user who started a Timer with System Notifications off has been told,
 * once, that turning it on in Reminders brings a notification at 0:00 with
 * the app in the background (Dec 2026; taskTimerPlugin.js). Kept like
 * stopwatchNoteSeen.
 * @param {Object} data
 * @returns {boolean} True when it was not marked before
 */
export function markNoticeHintSeen(data) {
    ensureTimerData(data);
    if (data.noticeHintSeen === true) return false;
    data.noticeHintSeen = true;
    return true;
}

/** @param {Object|null} data @returns {boolean} True when the notification hint has been shown */
export function hasSeenNoticeHint(data) {
    return isPlainObject(data) && data.noticeHintSeen === true;
}

/**
 * The user whose Timer started its Stopwatch (Timer Also Starts the
 * Stopwatch) has been told, once, that the two go together, that the
 * Stopwatch's own buttons leave the Timer alone, and where to change it
 * (Dec 2026, the owner's call; taskTimerPlugin.js). Kept like noticeHintSeen.
 * @param {Object} data
 * @returns {boolean} True when it was not marked before
 */
export function markLinkNoteSeen(data) {
    ensureTimerData(data);
    if (data.linkNoteSeen === true) return false;
    data.linkNoteSeen = true;
    return true;
}

/** @param {Object|null} data @returns {boolean} True when the link note has been shown */
export function hasSeenLinkNote(data) {
    return isPlainObject(data) && data.linkNoteSeen === true;
}

/**
 * The user who started a Stopwatch with its own button has been told, once,
 * that Start the Next Task Automatically exists and where to turn it on
 * (Dec 2026, the owner's call; taskTimerPlugin.js). Kept like linkNoteSeen.
 * @param {Object} data
 * @returns {boolean} True when it was not marked before
 */
export function markStartNextTipSeen(data) {
    ensureTimerData(data);
    if (data.startNextTipSeen === true) return false;
    data.startNextTipSeen = true;
    return true;
}

/** @param {Object|null} data @returns {boolean} True when the Start-next tip has been shown */
export function hasSeenStartNextTip(data) {
    return isPlainObject(data) && data.startNextTipSeen === true;
}

/**
 * The timer's task buttons, each chosen per routine in Customize Task Buttons
 * (Dec 2026): the Stopwatch, on by default — the one button the timer had —
 * and the Timer (a countdown), off until the user turns it on.
 */
export const TIMER_BUTTON = Object.freeze({ STOPWATCH: 'stopwatch', COUNTDOWN: 'countdown' });
const TIMER_BUTTON_DEFAULTS = Object.freeze({ [TIMER_BUTTON.STOPWATCH]: true, [TIMER_BUTTON.COUNTDOWN]: false });

/**
 * @param {Object|null} data
 * @param {string} routineId
 * @param {string} button - a TIMER_BUTTON value
 * @returns {boolean} Whether the routine shows that button (its default when never chosen)
 */
export function isButtonShown(data, routineId, button) {
    const fallback = own(TIMER_BUTTON_DEFAULTS, button) ? TIMER_BUTTON_DEFAULTS[button] : false;
    const buttons = isPlainObject(data) && isPlainObject(data.buttons) ? data.buttons : null;
    const record = buttons && typeof routineId === 'string' && own(buttons, routineId) && isPlainObject(buttons[routineId])
        ? buttons[routineId] : null;
    return record && typeof record[button] === 'boolean' ? record[button] : fallback;
}

/**
 * Choose whether a routine shows one of the timer's buttons.
 * @param {Object} data
 * @param {string} routineId
 * @param {string} button - a TIMER_BUTTON value
 * @param {boolean} shown
 * @returns {boolean} True when the choice changed
 */
export function setButtonShown(data, routineId, button, shown) {
    ensureTimerData(data);
    if (!own(TIMER_BUTTON_DEFAULTS, button) || typeof routineId !== 'string' || !routineId) return false;
    if (isButtonShown(data, routineId, button) === (shown === true)) return false;
    if (!isPlainObject(data.buttons)) data.buttons = {};
    const record = own(data.buttons, routineId) && isPlainObject(data.buttons[routineId]) ? data.buttons[routineId] : {};
    record[button] = shown === true;
    data.buttons[routineId] = record;
    return true;
}

/** @param {Object|null} data @param {string} routineId @returns {boolean} True when the routine shows any of the timer's buttons */
export function showsAnyButton(data, routineId) {
    return Object.values(TIMER_BUTTON).some(button => isButtonShown(data, routineId, button));
}

// ---------------------------------------------------------------------------
// The countdown (the Timer button) — see THE COUNTDOWN in the header
// ---------------------------------------------------------------------------

/** A countdown length that can be used: whole seconds, 1 to LIMITS.TASK_TIMER_COUNTDOWN_MAX_S. */
export function isCountdownLength(seconds) {
    return Number.isInteger(seconds) && seconds >= 1 && seconds <= LIMITS.TASK_TIMER_COUNTDOWN_MAX_S;
}

/**
 * A task's countdown length, in seconds, from what the task stores
 * (task.plugins.taskTimer, utils/pluginData.js getTaskPluginData). Anything
 * unusable — absent, not a whole number, out of range — is `fallback`: the
 * Default Timer Length setting where the plugin reads it.
 * @param {*} taskValue - The timer's value on the task, or null
 * @param {number} [fallback=LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S]
 * @returns {number}
 */
export function countdownSecondsOf(taskValue, fallback = LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S) {
    const seconds = isPlainObject(taskValue) ? taskValue.countdownSeconds : undefined;
    if (isCountdownLength(seconds)) return seconds;
    return isCountdownLength(fallback) ? fallback : LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S;
}

/**
 * True when the task has a Timer: the hourglass button added one (`countdownOn`).
 * A task stored before Dec 2026, when every task showed one, has a Timer if
 * the user set its length (`countdownSeconds` with no `countdownOn`): those
 * keep theirs, the ones left at the default lose it.
 * @param {*} taskValue - The timer's value on the task, or null
 * @returns {boolean}
 */
export function hasCountdown(taskValue) {
    if (!isPlainObject(taskValue)) return false;
    if (typeof taskValue.countdownOn === 'boolean') return taskValue.countdownOn;
    return isCountdownLength(taskValue.countdownSeconds);
}

/**
 * The timer's value on a task with its Timer added or taken off. Taken off,
 * the length stays, so adding it again brings back the length the user set;
 * added with none set, it starts at `seconds` (the Default Timer Length) and
 * keeps that, so a later change of the default leaves it alone.
 * @param {*} taskValue - The current value (may carry other keys, kept)
 * @param {boolean} on
 * @param {number} [seconds] - The length for a task that has none
 * @returns {Object} The new value
 */
export function withCountdownShown(taskValue, on, seconds) {
    const next = isPlainObject(taskValue) ? { ...taskValue } : {};
    next.countdownOn = on === true;
    if (next.countdownOn && !isCountdownLength(next.countdownSeconds)) next.countdownSeconds = countdownSecondsOf(null, seconds);
    return next;
}

/**
 * The timer's value on a task after Edit timer: the length, stored as chosen
 * (whole seconds, kept in range), on a task that has its Timer.
 * @param {*} taskValue - The current value (may carry other keys, kept)
 * @param {number} seconds
 * @returns {Object|null} The new value, or null when `seconds` is no number
 */
export function withCountdownSeconds(taskValue, seconds) {
    const whole = Math.round(Number(seconds));
    if (!Number.isFinite(whole)) return isPlainObject(taskValue) ? { ...taskValue } : null;
    return { ...(isPlainObject(taskValue) ? taskValue : {}), countdownOn: true,
        countdownSeconds: Math.min(Math.max(whole, 1), LIMITS.TASK_TIMER_COUNTDOWN_MAX_S) };
}

/** The stored countdown of one task, or null. Read only: it may be the live stored data. */
function countdownOf(data, routineId, taskId) {
    const routines = isPlainObject(data) && isPlainObject(data.countdowns) ? data.countdowns : null;
    const tasks = routines && own(routines, routineId) && isPlainObject(routines[routineId]) ? routines[routineId] : null;
    return tasks && own(tasks, taskId) && isPlainObject(tasks[taskId]) ? tasks[taskId] : null;
}

/** A countdown's used time and arm, damaged values read as none. */
const spentOf = (entry) => (isTime(entry.spentMs) ? entry.spentMs : 0);
const armOf = (entry) => (isTime(entry.armedAt) ? entry.armedAt : null);
/** A countdown's entry as written: its time, its arm, and whether 0:00 was announced. */
const countdownEntry = (entry, spentMs, armedAt) => ({
    spentMs, armedAt,
    ...(entry && entry.alerted === true ? { alerted: true } : {}),
    // Its length when it started (Edit timer is only offered before then), and
    // when it first did: how the Timer went is filed with the cycle
    // (countdownResults), and a cycle of Timers only is keyed by firstAt.
    ...(entry && isCountdownLength(entry.lengthS) ? { lengthS: entry.lengthS } : {}),
    ...(entry && isTime(entry.firstAt) ? { firstAt: entry.firstAt } : {}),
    ...(entry && typeof entry.text === 'string' && entry.text ? { text: entry.text.slice(0, LIMITS.TASK_TIMER_TASK_NAME_MAX) } : {})
});

/** True once the user was told this countdown reached 0:00 (it stays so until Reset). */
export function isCountdownAlerted(data, routineId, taskId) {
    const entry = countdownOf(data, routineId, taskId);
    return !!entry && entry.alerted === true;
}

/**
 * Remember that the user was told the countdown reached 0:00, so the ding and
 * the notice come once — not again after a pause, a reload, or in another tab.
 * @returns {boolean} True when it changed
 */
export function markCountdownAlerted(data, { routineId, taskId }) {
    const entry = countdownOf(data, routineId, taskId);
    if (!entry || entry.alerted === true) return false;
    data.countdowns[routineId][taskId] = { ...countdownEntry(entry, spentOf(entry), armOf(entry)), alerted: true };
    return true;
}

/** True while the task's countdown is counting down (armed). The Stopwatch has nothing to do with it. */
export function isCountdownRunning(data, routineId, taskId) {
    const entry = countdownOf(data, routineId, taskId);
    return !!entry && armOf(entry) !== null;
}

/**
 * The countdown counting down, if one is: one at a time (armCountdown).
 * @param {Object|null} data
 * @returns {{routineId: string, taskId: string}|null}
 */
export function getRunningCountdown(data) {
    const routines = isPlainObject(data) && isPlainObject(data.countdowns) ? data.countdowns : null;
    if (!routines) return null;
    for (const routineId of Object.keys(routines)) {
        const tasks = isPlainObject(routines[routineId]) ? routines[routineId] : null;
        if (!tasks) continue;
        for (const taskId of Object.keys(tasks)) {
            if (isPlainObject(tasks[taskId]) && armOf(tasks[taskId]) !== null) return { routineId, taskId };
        }
    }
    return null;
}

/** True once the countdown has started (running or stopped part-way): Set reads Reset then. */
export function isCountdownStarted(data, routineId, taskId) {
    return !!countdownOf(data, routineId, taskId);
}

/**
 * Time the countdown has used, including the stretch counting now.
 * @returns {number} Milliseconds
 */
export function getCountdownSpent(data, routineId, taskId, now) {
    const entry = countdownOf(data, routineId, taskId);
    if (!entry) return 0;
    if (armOf(entry) === null) return spentOf(entry);
    return spentOf(entry) + elapsedBetween(armOf(entry), now);
}

/**
 * What the countdown shows: time left, or past zero how far over (negative).
 * @param {Object|null} data
 * @param {string} routineId
 * @param {string} taskId
 * @param {number} seconds - The task's length (countdownSecondsOf)
 * @param {number} now
 * @returns {number} Milliseconds left; below 0 once time is up
 */
export function getCountdownRemaining(data, routineId, taskId, seconds, now) {
    return seconds * 1000 - getCountdownSpent(data, routineId, taskId, now);
}

/**
 * Start (or continue) a task's countdown: Timer ▶. The Stopwatch is not
 * touched. Any other countdown counting is paused first: one at a time.
 * @param {Object} data
 * @param {Object} args
 * @param {string} args.routineId
 * @param {string} args.taskId
 * @param {number} args.now
 * @param {number} [args.seconds] - Its length, kept for History (countdownResults)
 * @param {string} [args.text] - The task's name, for a Timer History shows without a Stopwatch time
 * @returns {boolean} True when it started counting down
 */
export function armCountdown(data, { routineId, taskId, now, seconds, text }) {
    if (!isPlainObject(data) || !isTime(now) || typeof routineId !== 'string' || !routineId
        || typeof taskId !== 'string' || !taskId) return false;
    if (isCountdownRunning(data, routineId, taskId)) return false;
    pauseCountdowns(data, now);
    if (!isPlainObject(data.countdowns)) data.countdowns = {};
    if (!own(data.countdowns, routineId) || !isPlainObject(data.countdowns[routineId])) data.countdowns[routineId] = {};
    const entry = countdownOf(data, routineId, taskId);
    const kept = { ...(entry || {}),
        ...(isCountdownLength(seconds) && !(entry && isCountdownLength(entry.lengthS)) ? { lengthS: seconds } : {}),
        ...(entry && isTime(entry.firstAt) ? {} : { firstAt: now }),
        ...(typeof text === 'string' && text ? { text } : {}) };
    data.countdowns[routineId][taskId] = countdownEntry(kept, entry ? spentOf(entry) : 0, now);
    return true;
}

/**
 * How each of a routine's Timers went, for History: its length and the time
 * it used (past its length when it ran over). Only Timers that started and
 * whose length was kept (countdowns started before Dec 2026 have none).
 * @param {Object} data
 * @param {string} routineId
 * @param {number} now - Counted to here for one still counting
 * @returns {Object} { [taskId]: { lengthS, spentMs, text? } }, empty when none
 */
export function countdownResults(data, routineId, now) {
    const out = {};
    const tasks = isPlainObject(data) && isPlainObject(data.countdowns) && own(data.countdowns, routineId)
        && isPlainObject(data.countdowns[routineId]) ? data.countdowns[routineId] : null;
    if (!tasks) return out;
    for (const taskId of Object.keys(tasks)) {
        const entry = isPlainObject(tasks[taskId]) ? tasks[taskId] : null;
        if (!entry || !isCountdownLength(entry.lengthS)) continue;
        const spentMs = spentOf(entry) + (armOf(entry) === null ? 0 : elapsedBetween(armOf(entry), now));
        if (spentMs > 0) out[taskId] = { lengthS: entry.lengthS, spentMs, ...(typeof entry.text === 'string' && entry.text ? { text: entry.text } : {}) };
    }
    return out;
}

/** The earliest start among a routine's Timers (firstAt), or null. */
function firstCountdownStart(data, routineId) {
    const tasks = isPlainObject(data.countdowns) && own(data.countdowns, routineId) && isPlainObject(data.countdowns[routineId])
        ? data.countdowns[routineId] : {};
    let first = null;
    for (const entry of Object.values(tasks)) {
        if (isPlainObject(entry) && isTime(entry.firstAt) && (first === null || entry.firstAt < first)) first = entry.firstAt;
    }
    return first;
}

/**
 * Pause a task's countdown, keeping what it used: Timer ⏸, or its task
 * checked off.
 * @param {Object} data
 * @param {{routineId: string, taskId: string, now: number}} args
 * @returns {boolean} True when it was counting
 */
export function pauseCountdown(data, { routineId, taskId, now }) {
    const entry = countdownOf(data, routineId, taskId);
    if (!entry || armOf(entry) === null || !isTime(now)) return false;
    data.countdowns[routineId][taskId] = countdownEntry(entry, spentOf(entry) + elapsedBetween(armOf(entry), now), null);
    return true;
}

/**
 * Pause the countdown counting, if any: every routine's, or only
 * `routineId`'s (its mode changed, the plugin was hidden there), or every one
 * but `keepRoutineId`'s (a switch to that routine).
 * @returns {boolean} True when one was paused
 */
function pauseCountdowns(data, now, { routineId = null, keepRoutineId = null } = {}) {
    const running = getRunningCountdown(data);
    if (!running || (routineId !== null && running.routineId !== routineId)
        || (keepRoutineId !== null && running.routineId === keepRoutineId)) return false;
    return pauseCountdown(data, { ...running, now });
}

/**
 * Reset: the task's countdown back to full length, stopped, whether it was
 * counting or not.
 * @param {Object} data
 * @param {{routineId: string, taskId: string}} args
 * @returns {boolean} True when there was one to reset
 */
export function resetCountdown(data, { routineId, taskId }) {
    if (!countdownOf(data, routineId, taskId)) return false;
    const tasks = data.countdowns[routineId];
    delete tasks[taskId];
    if (Object.keys(tasks).length === 0) delete data.countdowns[routineId];
    if (Object.keys(data.countdowns).length === 0) delete data.countdowns;
    return true;
}

/** Every countdown of a routine back to full length (a cycle's end, the routine gone). */
function clearCountdowns(data, routineId) {
    if (!isPlainObject(data.countdowns) || !own(data.countdowns, routineId)) return false;
    delete data.countdowns[routineId];
    if (Object.keys(data.countdowns).length === 0) delete data.countdowns;
    return true;
}

/**
 * Apply the plugin events of ONE AppState update (pluginEvents.js) to the
 * timer. They are taken together because the reason a cycle's timing ends
 * depends on the whole update: tasks unchecked by a reset with the cycle count
 * raised is `cycle_completed`; the same without it is `routine_reset` (and
 * becomes `cycle_completed` if the count follows in the next update, which is
 * how the app writes a completion today: see completeJustResetCycle).
 *
 * Events from another tab (`source: 'external'`) are ignored: the tab that
 * made the change does the bookkeeping, and doing it twice would race.
 *
 * With `clockFollowsTask` (the cycle time is not on screen anywhere: the
 * hidden-clock rule in taskTimerPlugin.js) the routine clock stops with the
 * running task when that task is checked off or removed, so the cycle's time
 * is the sum of its tasks' times.
 *
 * The routine clock also stops when the last task is checked off
 * (`allTasksCompleted`) and when the routine changes mode; the cycle stays
 * open. A cycle completion or reset that happens in To-Do mode (events carry
 * the routine's `mode`) does not file the cycle in progress: that cycle is
 * waiting for the routine to go back to a cycle mode. A task that leaves the
 * list takes its To-Do time to the To-Do history (fileTodoTask).
 *
 * UNDO (`source: 'undo'`, which is also what a Redo carries). Undo snapshots
 * hold the routine, not plugin data, so the timer follows the routine back:
 * an undone completion reopens its cycle (reopenCycle), and a task that
 * comes back takes its To-Do time off the history (restoreTodoTask). A cycle
 * count that goes UP under Undo files a cycle only when the same update
 * changed the tasks, as a Redo of a completion does: an Undo of History's
 * Reset Routine Progress puts the count back and completes nothing.
 *
 * @param {Object} data
 * @param {Array<Object>} events - In the order the host delivered them
 * @param {number} now - Used only for an event that carries no `occurredAt`
 * START THE NEXT TASK (Settings → Start the Next Task Automatically). When
 * `nextTask` names the task to time after one, and the user checks that one
 * off while it is being timed (`source: 'user'`), what was running goes
 * straight on to the next task. The Stopwatch: the finished task is closed as
 * completed and the next one starts at the same moment, in the same run — no
 * pause between them, even under the hidden-clock rule. The Timer: its
 * countdown pauses and the next task's starts, where the routine shows the
 * Timer button (`nextTask.countdown`), with its Stopwatch when the two are
 * linked (`nextTask.linked`, Timer Also Starts the Stopwatch). Each goes on
 * only if it was the one running. Which task is next is the plugin's to decide
 * (utils/routineView.js nextOpenTaskInView); the model only applies it.
 *
 * @param {Object} data
 * @param {Array<Object>} events - In the order the host delivered them
 * @param {number} now - Used only for an event that carries no `occurredAt`
 * @param {Object} [options]
 * @param {boolean} [options.clockFollowsTask=false]
 * @param {{routineId: string, afterTaskId: string, taskId: string, text?: string, countdown?: boolean, linked?: boolean}|null} [options.nextTask=null]
 * @returns {boolean} True when the data changed
 */
export function applyEvents(data, events, now, { clockFollowsTask = false, nextTask = null } = {}) {
    ensureTimerData(data);
    const list = (Array.isArray(events) ? events : []).filter(e => e && e.source !== PLUGIN_EVENT_SOURCE.EXTERNAL);
    if (list.length === 0) return false;

    // Events of one update share one `occurredAt`; that is what "the same
    // update" means here, so events that queued up from two updates are not
    // mistaken for one.
    const updateKey = (event) => `${event.routineId}@${event.occurredAt}`;
    const completedCycles = new Set(list.filter(e => e.type === 'cycleCompleted').map(updateKey));
    const ctx = {
        data,
        clockFollowsTask,
        nextTask,
        updateKey,
        completedCycles,
        // Updates that unchecked or removed a task: what a completion does to its routine.
        taskChanges: new Set(list.filter(e => e.type === 'taskUncompleted' || e.type === 'taskRemoved').map(updateKey)),
        // Per update, the tasks a cycle did: the ones its reset unchecked or
        // cleared (a checked task removed). Filed with the cycle as doneTasks.
        doneTasks: doneTasksByUpdate(list, updateKey, completedCycles),
        resetHandled: new Set(),
        timeOf: (event) => (isTime(event.occurredAt) ? event.occurredAt : now)
    };
    let changed = false;
    for (const event of list) {
        const handle = own(EVENT_HANDLERS, event.type) ? EVENT_HANDLERS[event.type] : null;
        if (handle) changed = handle(ctx, event) || changed;
    }
    return changed;
}

/**
 * { updateKey: { [taskId]: text } } for the tasks each reset took through:
 * unchecked by the reset, or removed while checked (Clear on Reset). A Redo
 * of a completion unchecks its tasks with source `undo`, in the same update
 * as its cycleCompleted: those count too, or the redone cycle would list
 * none of the tasks it unchecked.
 * @param {Array<Object>} list
 * @param {(event: Object) => string} updateKey
 * @param {Set<string>} completedCycles - Updates that completed a cycle
 * @returns {Map<string, Object>}
 */
function doneTasksByUpdate(list, updateKey, completedCycles) {
    const byUpdate = new Map();
    for (const e of list) {
        const unchecked = e.type === 'taskUncompleted' && (e.source === PLUGIN_EVENT_SOURCE.RESET
            || (e.source === PLUGIN_EVENT_SOURCE.UNDO && completedCycles.has(updateKey(e))));
        const done = unchecked || (e.type === 'taskRemoved' && e.wasCompleted === true);
        if (!done || typeof e.taskId !== 'string') continue;
        const key = updateKey(e);
        if (!byUpdate.has(key)) byUpdate.set(key, {});
        byUpdate.get(key)[e.taskId] = typeof e.text === 'string' ? e.text : '';
    }
    return byUpdate;
}

/** True when the run in progress is timing this event's task. */
function runningTaskIs(data, event) {
    return !!data.running && data.running.routineId === event.routineId
        && !!data.running.task && data.running.task.taskId === event.taskId;
}

/**
 * The running task ended: close it, and the routine clock with it when the
 * clock follows the task. A To-Do run is its task, so it ends too.
 */
function endRunningTask(ctx, event, reason) {
    const { data } = ctx;
    return ctx.clockFollowsTask || isTodoRun(data.running)
        ? stopRoutine(data, { now: ctx.timeOf(event), reason })
        : closeTask(data, ctx.timeOf(event), reason);
}

/**
 * The task the Stopwatch was timing was checked off and the next one starts:
 * close it as completed, then time the next from the same moment. The run
 * (and in a cycle mode the cycle clock) carries on, so nothing is paused
 * between the two.
 */
function startNextTask(ctx, event, next) {
    const at = ctx.timeOf(event);
    closeTask(ctx.data, at, END_REASON.TASK_COMPLETED);
    startTask(ctx.data, { routineId: event.routineId, taskId: next.taskId, text: next.text, now: at, mode: event.mode });
    return true;
}

/** The task to go on to when this checked-off one was timed (Start the Next Task Automatically), or null. */
function nextTaskAfter(ctx, event) {
    const next = ctx.nextTask;
    return next && event.source === PLUGIN_EVENT_SOURCE.USER && next.routineId === event.routineId
        && next.afterTaskId === event.taskId && typeof next.taskId === 'string' && next.taskId !== event.taskId
        ? next : null;
}

/** Stop the run in progress when it is in this routine. */
function stopRunIn(ctx, event, reason) {
    const { data } = ctx;
    return !!data.running && data.running.routineId === event.routineId
        && stopRoutine(data, { now: ctx.timeOf(event), reason });
}

const inTodoMode = (event) => event.mode === TODO_MODE;

/** Each plugin event's effect on the timer (applyEvents). Each returns true when the data changed. */
const EVENT_HANDLERS = Object.freeze({
    // The Stopwatch and the Timer each stop for a task checked off, and each
    // goes on to the next task (when the setting is on) only if it was the
    // one running. The Stopwatch never starts a Timer; a Timer starts the
    // next task's Stopwatch only when they are linked (next.linked).
    taskCompleted: (ctx, event) => {
        const { data } = ctx;
        const timed = runningTaskIs(data, event);
        const counting = isCountdownRunning(data, event.routineId, event.taskId);
        if (!timed && !counting) return false;
        const at = ctx.timeOf(event);
        const next = nextTaskAfter(ctx, event);
        if (counting) pauseCountdown(data, { routineId: event.routineId, taskId: event.taskId, now: at });
        if (timed) {
            if (next) startNextTask(ctx, event, next);
            else endRunningTask(ctx, event, END_REASON.TASK_COMPLETED);
        }
        // The next task's Timer starts too when it has one, where the routine
        // shows the Timer button (next.countdown, from the plugin), whichever
        // clock was timing this task (the owner's call, Dec 2026: Start the
        // Next Task moves on what you were timing, and the next task's Timer
        // is part of it). With Timer Also Starts the Stopwatch (next.linked),
        // the Timer brings its Stopwatch, as a press of it would. A Timer
        // counting on another task is left alone: one counts at a time, and
        // starting this one would pause it.
        if (next && next.countdown === true && (counting || getRunningCountdown(data) === null)) {
            armCountdown(data, { routineId: event.routineId, taskId: next.taskId, now: at, seconds: next.seconds, text: next.text });
            if (next.linked === true && !timed) {
                startTask(data, { routineId: event.routineId, taskId: next.taskId, text: next.text, now: at, mode: event.mode });
            }
        }
        return true;
    },

    // A task that Undo brings back takes its To-Do time off the history.
    taskAdded: (ctx, event) => event.source === PLUGIN_EVENT_SOURCE.UNDO
        && restoreTodoTask(ctx.data, { routineId: event.routineId, taskId: event.taskId }),

    taskRemoved: (ctx, event) => {
        const ended = runningTaskIs(ctx.data, event) && endRunningTask(ctx, event, END_REASON.TASK_DELETED);
        // A checked-off task that goes was cleared; one still open was deleted.
        // Filed first, with how its Timer went (in To-Do mode even a Timer
        // alone is filed: there is no cycle to carry it).
        const filed = fileTodoTask(ctx.data, {
            routineId: event.routineId, taskId: event.taskId, now: ctx.timeOf(event),
            reason: event.wasCompleted === true ? END_REASON.TASK_CLEARED : END_REASON.TASK_DELETED,
            text: typeof event.text === 'string' ? event.text : '', timerAlone: inTodoMode(event)
        });
        // Cleared, deleted, or taken off by a reset: a task that comes back
        // (recurring, Undo) starts at full length. One a cycle's reset takes
        // off keeps its Timer until the cycle is filed with it (the reset
        // then puts every Timer back: taskUncompleted / cycleCompleted).
        const byCycleReset = event.source === PLUGIN_EVENT_SOURCE.RESET && !inTodoMode(event);
        const reset = !byCycleReset && resetCountdown(ctx.data, { routineId: event.routineId, taskId: event.taskId });
        return ended || filed || reset;
    },

    // Unchecking by hand or by Undo leaves recorded time alone.
    // A cycle's reset puts every Timer of the routine back to full length.
    taskUncompleted: (ctx, event) => {
        const key = ctx.updateKey(event);
        if (event.source !== PLUGIN_EVENT_SOURCE.RESET || inTodoMode(event)) return false;
        if (ctx.completedCycles.has(key) || ctx.resetHandled.has(key)) return clearCountdowns(ctx.data, event.routineId);
        ctx.resetHandled.add(key);
        const filed = finishCycle(ctx.data, { routineId: event.routineId, now: ctx.timeOf(event), reason: END_REASON.ROUTINE_RESET, doneTasks: ctx.doneTasks.get(key) || null });
        return clearCountdowns(ctx.data, event.routineId) || filed;
    },

    allTasksCompleted: (ctx, event) => !!cycleRunOf(ctx.data, event.routineId)
        && stopRoutine(ctx.data, { now: ctx.timeOf(event), reason: END_REASON.ALL_TASKS_COMPLETED }),

    routineModeChanged: (ctx, event) => {
        const paused = pauseCountdowns(ctx.data, ctx.timeOf(event), { routineId: event.routineId });
        return stopRunIn(ctx, event, END_REASON.MODE_CHANGED) || paused;
    },

    // Only Undo reopens: History's Reset Routine Progress also lowers the count.
    cycleUncompleted: (ctx, event) => event.source === PLUGIN_EVENT_SOURCE.UNDO && !inTodoMode(event)
        && reopenCycle(ctx.data, { routineId: event.routineId, cycleNumber: event.fromCount, now: ctx.timeOf(event) }),

    cycleCompleted: (ctx, event) => {
        if (inTodoMode(event)) return false;
        // A count put back by Undo (of Reset Routine Progress) completes nothing;
        // a Redo of a completion unchecks or removes tasks in the same update.
        if (event.source === PLUGIN_EVENT_SOURCE.UNDO && !ctx.taskChanges.has(ctx.updateKey(event))) return false;
        const completion = { routineId: event.routineId, now: ctx.timeOf(event), cycleNumber: event.cycleCount };
        const filed = finishCycle(ctx.data, { ...completion, reason: END_REASON.CYCLE_COMPLETED, doneTasks: ctx.doneTasks.get(ctx.updateKey(event)) || null })
            || completeJustResetCycle(ctx.data, completion);
        return clearCountdowns(ctx.data, event.routineId) || filed;
    },

    routineRemoved: (ctx, event) => {
        const { data } = ctx;
        const stopped = stopRunIn(ctx, event, END_REASON.ROUTINE_DELETED);
        const filed = finishCycle(data, { routineId: event.routineId, now: ctx.timeOf(event), reason: END_REASON.ROUTINE_DELETED });
        const todo = own(data.todo, event.routineId) ? todoFor(data, event.routineId) : null;
        const taskIds = todo ? [...new Set(todo.segments.map(s => s && s.taskId))].filter(id => typeof id === 'string') : [];
        let todoFiled = false;
        for (const taskId of taskIds) {
            todoFiled = fileTodoTask(data, { routineId: event.routineId, taskId, now: ctx.timeOf(event), reason: END_REASON.ROUTINE_DELETED }) || todoFiled;
        }
        return clearCountdowns(data, event.routineId) || stopped || filed || todoFiled;
    },

    // A Timer left counting in the routine being left would ding over another one.
    routineSwitched: (ctx, event) => {
        const paused = pauseCountdowns(ctx.data, ctx.timeOf(event), { keepRoutineId: event.toRoutineId });
        const stopped = !!ctx.data.running && ctx.data.running.routineId !== event.toRoutineId
            && stopRoutine(ctx.data, { now: ctx.timeOf(event), reason: END_REASON.ROUTINE_SWITCHED });
        return stopped || paused;
    },

    pluginHidden: (ctx, event) => {
        const paused = pauseCountdowns(ctx.data, ctx.timeOf(event), { routineId: event.routineId });
        return stopRunIn(ctx, event, END_REASON.PLUGIN_DISABLED) || paused;
    },

    // Shown in a routine whose buttons were all turned off (the last one
    // unchecked hides the plugin there): the Stopwatch comes back, so showing
    // it again is never a timer with no button.
    pluginShown: (ctx, event) => !showsAnyButton(ctx.data, event.routineId)
        && setButtonShown(ctx.data, event.routineId, TIMER_BUTTON.STOPWATCH, true),

    routineReplaced: (ctx, event) => forgetReplacedRoutine(ctx.data, event.routineId)
});

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/**
 * Time on a routine's cycle in progress: its closed runs plus the run in
 * progress, if it is this routine's.
 * @param {Object|null} data
 * @param {string} routineId
 * @param {number} now
 * @returns {number} Milliseconds
 */
export function getCycleElapsed(data, routineId, now) {
    if (!isPlainObject(data)) return 0;
    const open = isPlainObject(data.open) && own(data.open, routineId) ? data.open[routineId] : null;
    const closed = open && isTime(open.elapsedMs) ? open.elapsedMs : 0;
    const run = cycleRunOf(data, routineId);
    return closed + (run ? elapsedBetween(run.startedAt, now) : 0);
}

/**
 * Time on one task in the routine's cycle in progress.
 * @param {Object|null} data
 * @param {string} routineId
 * @param {string} taskId
 * @param {number} now
 * @returns {number} Milliseconds
 */
export function getTaskElapsed(data, routineId, taskId, now) {
    if (!isPlainObject(data)) return 0;
    const open = isPlainObject(data.open) && own(data.open, routineId) ? data.open[routineId] : null;
    const segments = open && Array.isArray(open.segments) ? open.segments : [];
    let total = segments.reduce((sum, s) => sum + (s && s.taskId === taskId && isTime(s.elapsedMs) ? s.elapsedMs : 0), 0);
    const run = cycleRunOf(data, routineId);
    if (run && run.task && run.task.taskId === taskId) total += elapsedBetween(run.task.startedAt, now);
    return total;
}

/**
 * Time on one task in To-Do mode, while it is in the list.
 * @param {Object|null} data
 * @param {string} routineId
 * @param {string} taskId
 * @param {number} now
 * @returns {number} Milliseconds
 */
export function getTodoTaskElapsed(data, routineId, taskId, now) {
    if (!isPlainObject(data)) return 0;
    const todo = isPlainObject(data.todo) && own(data.todo, routineId) ? data.todo[routineId] : null;
    const segments = todo && Array.isArray(todo.segments) ? todo.segments : [];
    let total = segments.reduce((sum, s) => sum + (s && s.taskId === taskId && isTime(s.elapsedMs) ? s.elapsedMs : 0), 0);
    const run = data.running;
    if (isTodoRun(run) && run.routineId === routineId && run.task && run.task.taskId === taskId) {
        total += elapsedBetween(run.task.startedAt, now);
    }
    return total;
}

/**
 * To-Do mode's Total: the time on the tasks still in the list.
 * @param {Object|null} data
 * @param {string} routineId
 * @param {number} now
 * @returns {number} Milliseconds
 */
export function getTodoTotal(data, routineId, now) {
    if (!isPlainObject(data)) return 0;
    const todo = isPlainObject(data.todo) && own(data.todo, routineId) ? data.todo[routineId] : null;
    const segments = todo && Array.isArray(todo.segments) ? todo.segments : [];
    let total = segments.reduce((sum, s) => sum + (s && isTime(s.elapsedMs) ? s.elapsedMs : 0), 0);
    const run = data.running;
    if (isTodoRun(run) && run.routineId === routineId && run.task) total += elapsedBetween(run.task.startedAt, now);
    return total;
}

/**
 * @param {Object|null} data
 * @param {string} routineId
 * @returns {boolean} True when a task in the list has To-Do time, or one is being timed in To-Do mode
 */
export function hasTodoTiming(data, routineId) {
    if (!isPlainObject(data)) return false;
    if (isTodoRun(data.running) && data.running.routineId === routineId) return true;
    const todo = isPlainObject(data.todo) && own(data.todo, routineId) ? data.todo[routineId] : null;
    return !!todo && Array.isArray(todo.segments) && todo.segments.length > 0;
}

/**
 * The To-Do times of tasks that left a routine's list, newest first.
 * @param {Object|null} data
 * @param {string} routineId
 * @returns {Array<Object>}
 */
export function listTodoDone(data, routineId) {
    if (!isPlainObject(data) || !isPlainObject(data.todoDone) || !own(data.todoDone, routineId)) return [];
    const list = data.todoDone[routineId];
    return Array.isArray(list) ? list.filter(isPlainObject).slice().reverse() : [];
}

/**
 * @param {Object|null} data
 * @param {string} routineId
 * @returns {boolean} True while this routine's cycle clock runs (not a To-Do task)
 */
export function isCycleClockRunning(data, routineId) {
    return !!cycleRunOf(data, routineId);
}

/**
 * @param {Object|null} data
 * @param {string} routineId
 * @returns {boolean} True while this routine's clock runs
 */
export function isRoutineRunning(data, routineId) {
    return isPlainObject(data) && !!data.running && data.running.routineId === routineId;
}

/**
 * @param {Object|null} data
 * @param {string} routineId
 * @returns {{taskId: string, text: string, startedAt: number}|null} The task being timed in this routine
 */
export function getRunningTask(data, routineId) {
    return isRoutineRunning(data, routineId) && data.running.task ? data.running.task : null;
}

/**
 * @param {Object|null} data
 * @param {string} routineId
 * @returns {boolean} True when the cycle in progress has recorded or running time
 */
export function hasOpenTiming(data, routineId) {
    if (!isPlainObject(data)) return false;
    if (cycleRunOf(data, routineId)) return true;
    const open = isPlainObject(data.open) && own(data.open, routineId) ? data.open[routineId] : null;
    return !!open && Array.isArray(open.segments) && open.segments.length > 0;
}

/**
 * A routine's finished cycle timings, newest first.
 * @param {Object|null} data
 * @param {string} routineId
 * @returns {Array<Object>}
 */
export function listCycles(data, routineId) {
    if (!isPlainObject(data) || !isPlainObject(data.cycles) || !own(data.cycles, routineId)) return [];
    const list = data.cycles[routineId];
    return Array.isArray(list) ? list.filter(isPlainObject).slice().reverse() : [];
}

/**
 * One line per task for a cycle timing (finished, or the open one): total
 * time, how many times it was started, and why it last stopped. In the order
 * the tasks were first started.
 * @param {Object} record - A cycle record or an open cycle timing
 * @returns {Array<{taskId: string, text: string, elapsedMs: number, runs: number, endReason: string}>}
 */
export function summarizeTasks(record) {
    const segments = record && Array.isArray(record.segments) ? record.segments : [];
    const names = record && isPlainObject(record.tasks) ? record.tasks : {};
    const byTask = new Map();
    for (const segment of segments) {
        if (!segment || typeof segment.taskId !== 'string') continue;
        if (!byTask.has(segment.taskId)) {
            byTask.set(segment.taskId, {
                taskId: segment.taskId,
                text: own(names, segment.taskId) ? String(names[segment.taskId]) : '',
                elapsedMs: 0, runs: 0, endReason: ''
            });
        }
        const row = byTask.get(segment.taskId);
        row.elapsedMs += isTime(segment.elapsedMs) ? segment.elapsedMs : 0;
        row.runs += 1;
        row.endReason = segment.endReason || '';
    }
    return [...byTask.values()];
}

/**
 * How much of a finished cycle was timed: of the tasks it did (doneTasks) and
 * the tasks it timed, how many were timed, and the ones that were not. Null
 * for a record that predates doneTasks: it cannot say.
 * @param {Object} record - A finished cycle
 * @returns {{ timed: number, total: number, untimed: Array<{ taskId: string, text: string }> }|null}
 */
export function cycleCoverage(record) {
    if (!record || !isPlainObject(record.doneTasks)) return null;
    const timedIds = new Set(summarizeTasks(record).map(row => row.taskId));
    const untimed = Object.keys(record.doneTasks)
        .filter(id => !timedIds.has(id))
        .map(id => ({ taskId: id, text: String(record.doneTasks[id] || '') }));
    return { timed: timedIds.size, total: timedIds.size + untimed.length, untimed };
}

/**
 * `m:ss`, or `h:mm:ss` from one hour up. Whole seconds, rounded down.
 * @param {number} ms
 * @returns {string}
 */
export function formatDuration(ms) {
    const totalSeconds = Math.max(0, Math.floor((isTime(ms) ? ms : 0) / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const two = (n) => String(n).padStart(2, '0');
    return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}
