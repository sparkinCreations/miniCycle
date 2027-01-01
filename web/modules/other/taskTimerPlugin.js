/**
 * Task Timer — the first catalog plugin (pluginCatalog.js).
 *
 * Adds a Play/Pause button to each task, the task's elapsed time on its row,
 * the running cycle time and a Times tab in the History modal, in the routines
 * the user turned it on for. Pressing Play on a task starts that task's timer
 * and the routine's cycle clock; the Times tab lists each cycle's time.
 *
 * THE CYCLE CLOCK (Auto and Manual Cycle) keeps counting between tasks. It
 * pauses on Stop, when the last task is checked off, on a mode change and on
 * a routine switch; Resume (or Play on a task) continues the same cycle.
 * While a cycle is paused the Help window line stays, with Resume, until the
 * cycle ends.
 *
 * TO-DO MODE has no cycle clock: each task keeps its own time, the line and
 * the strip show the Total of the tasks still in the list, and a cleared
 * task's time moves to the Times tab's To-Do section. Nothing done in To-Do
 * mode changes a cycle's time (taskTimerModel.js). The first time a routine
 * that has times is switched between To-Do mode and a cycle mode, a
 * notification says the two keep separate times (modeNoteFor); once ever.
 *
 * WHERE THE CYCLE TIME SHOWS (cycleTimePlace):
 *
 *   Help window on,  strip setting off (the default) → the Help window rests
 *       on a "Cycle time 12:34 · Stop" line while the clock runs, and on
 *       "Cycle time 12:34 · Paused · Resume" while the cycle is paused.
 *   Strip setting on (Personalization → Layout) → a strip at the bottom of the
 *       routine card, and the Help window is left alone.
 *   Help window off, strip setting off → nowhere live. The task rows still
 *       show their own times, and History → Times has the cycle's total.
 *
 * THE HIDDEN-CLOCK RULE: in that last case nobody can see the cycle clock or
 * stop it, so it runs only while a task is being timed. Pause stops it with
 * the task, so does checking the running task off, and a run found
 * interrupted is closed at its last checkpoint without asking. The cycle's
 * total is then the sum of its tasks' times.
 *
 * What is recorded, and when, is decided in taskTimerModel.js (pure). This
 * file is the part that touches the app: it turns clicks and plugin events
 * into calls on the model, saves through the host, and draws.
 *
 * - Elapsed time is always computed from stored timestamps. The one-second
 *   interval only redraws the numbers; nothing is saved per tick.
 * - Every change goes through one promise chain, so a click and the events of
 *   a state change can never interleave their writes.
 * - A run this page did not start (the app was closed while the clock ran, a
 *   backup was restored, another tab started it) is never continued silently:
 *   the Help window line (or the strip) asks, and until the user answers
 *   nothing is counted or lost.
 *
 * A plain definition object, not a subclass: it is loaded through the module
 * loader under a `?v=` URL and must not import basicPluginSystem.js (see
 * PluginManager.definePlugin). Everything it may touch arrives as `host`.
 *
 * @module other/taskTimerPlugin
 */

import { DOM_CLASSES, DOM_IDS, DOM_SELECTORS, DATA_SELECTORS, INTERVALS, LIMITS, MEDIA_QUERIES, SOUNDS, UI_TIMEOUTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createIconElement } from '../utils/icons.js';
import { getActiveRoutineId, getRoutine, getCycleMode } from '../utils/cycleMode.js';
import { PLUGIN_EVENT, PLUGIN_EVENT_SOURCE } from './pluginEvents.js';
import { readRoutineView, nextOpenTaskInView } from '../utils/routineView.js';
import { formatDateTime, formatTimeOfDay } from '../utils/timeFormat.js';
import { openCountdownDialog } from '../ui/countdownDialog.js';
import {
    TIMER_DATA_VERSION, END_REASON, TODO_MODE, RUN_MODE,
    ensureTimerData, migrateTimerData,
    startTask, pauseTask, stopRoutine, startClock, closeInterrupted, checkpoint, deleteHistory,
    clearOpenCycle, clearAllTimes, applyEvents, markModeNoteSeen, hasSeenModeNote, markStopwatchNoteSeen, hasSeenStopwatchNote, markNoticeHintSeen, hasSeenNoticeHint, markLinkNoteSeen, hasSeenLinkNote, markStartNextTipSeen, hasSeenStartNextTip,
    getCycleElapsed, getTaskElapsed, getTodoTaskElapsed, getTodoTotal, getRunningTask,
    isCycleClockRunning, hasOpenTiming, hasTodoTiming, isButtonShown, setButtonShown, TIMER_BUTTON,
    countdownSecondsOf, withCountdownSeconds, withCountdownShown, hasCountdown, isCountdownLength, isCountdownRunning, isTimedCycle, isCountdownStarted, getCountdownRemaining,
    armCountdown, pauseCountdown, resetCountdown, getRunningCountdown, countdownResults, isCountdownAlerted, markCountdownAlerted,
    listCycles, listTodoDone, summarizeTasks, cycleCoverage, formatDuration
} from './taskTimerModel.js';

export const TASK_TIMER_ID = 'taskTimer';
export const TASK_TIMER_OPTION_ID = 'taskTimer.playPause';
export const TASK_TIMER_FOOTER_ID = 'taskTimer.strip';
export const TASK_TIMER_HISTORY_TAB_ID = 'taskTimer.times';
export const TASK_TIMER_LINE_ID = 'taskTimer.line';
export const TASK_TIMER_NOTE_ID = 'taskTimer.time';
export const TASK_TIMER_COUNTDOWN_OPTION_ID = 'taskTimer.countdown';
export const TASK_TIMER_COUNTDOWN_NOTE_ID = 'taskTimer.countdownTime';
export const TASK_TIMER_RESET_ID = 'taskTimer.clearAll';
/** The on/off setting in the timer's catalog entry (pluginCatalog.js): show the strip. Off by default. */
export const TASK_TIMER_STRIP_SETTING = 'showStrip';
/** The on/off setting in the timer's catalog entry: checking off the timed task starts the next. Off by default. */
export const TASK_TIMER_START_NEXT_SETTING = 'startNextTask';
/** The on/off setting in the timer's catalog entry: Timer ▶ starts the Stopwatch too (toggleCountdown). On by default. */
export const TASK_TIMER_LINK_SETTING = 'timerStartsStopwatch';
/** The length setting in the timer's catalog entry: what a Timer starts at when the hourglass adds it. 5:00 by default. */
export const TASK_TIMER_DEFAULT_LENGTH_SETTING = 'countdownDefault';

/** What the Help window line shows (its data-kind): the question, the running clock, a paused cycle, a To-Do task's Total. */
export const TIMER_LINE_KIND = Object.freeze({ ASKING: 'asking', RUNNING: 'running', PAUSED: 'paused', TODO: 'todo' });

/** Where the running cycle time is shown (see the module header). */
export const CYCLE_TIME_PLACE = Object.freeze({ LINE: 'line', STRIP: 'strip', NONE: 'none' });

/** The version that brought the Stopwatch and the Timer (pluginCatalog.js). */
const STOPWATCH_SINCE = '1.1.0';

/** True when version `a` ("1.0.0") is older than `b`. Unreadable parts count as 0. */
export function isOlderVersion(a, b) {
    const parts = (v) => String(v).split('.').map(n => Number.parseInt(n, 10) || 0);
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
    }
    return false;
}

/** What a button on a countdown does (its data-task-timer-countdown): its play / pause, and Edit timer / Reset. */
export const COUNTDOWN_ACTION = Object.freeze({ TOGGLE: 'toggle', SET: 'set', RESET: 'reset' });

/** END_REASON → label key. */
const REASON_LABELS = Object.freeze({
    [END_REASON.MANUAL_PAUSE]: 'plugin.taskTimerReasonManualPause',
    [END_REASON.TASK_COMPLETED]: 'plugin.taskTimerReasonTaskCompleted',
    [END_REASON.SWITCHED_TASK]: 'plugin.taskTimerReasonSwitchedTask',
    [END_REASON.TASK_DELETED]: 'plugin.taskTimerReasonTaskDeleted',
    [END_REASON.ROUTINE_STOPPED]: 'plugin.taskTimerReasonRoutineStopped',
    [END_REASON.ROUTINE_SWITCHED]: 'plugin.taskTimerReasonRoutineSwitched',
    [END_REASON.ROUTINE_RESET]: 'plugin.taskTimerReasonRoutineReset',
    [END_REASON.ROUTINE_DELETED]: 'plugin.taskTimerReasonRoutineDeleted',
    [END_REASON.CYCLE_COMPLETED]: 'plugin.taskTimerReasonCycleCompleted',
    [END_REASON.PLUGIN_DISABLED]: 'plugin.taskTimerReasonPluginDisabled',
    [END_REASON.INTERRUPTED]: 'plugin.taskTimerReasonInterrupted',
    [END_REASON.ALL_TASKS_COMPLETED]: 'plugin.taskTimerReasonAllTasksCompleted',
    [END_REASON.MODE_CHANGED]: 'plugin.taskTimerReasonModeChanged',
    [END_REASON.CYCLE_UNDONE]: 'plugin.taskTimerReasonCycleUndone',
    [END_REASON.ROUTINE_REPLACED]: 'plugin.taskTimerReasonRoutineReplaced',
    [END_REASON.TASK_CLEARED]: 'plugin.taskTimerReasonTaskCleared'
});

const reasonLabel = (reason) => (Object.prototype.hasOwnProperty.call(REASON_LABELS, reason) ? getLabel(REASON_LABELS[reason]) : '');

/** Create an element with a class and, optionally, text (always as text, never HTML). */
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

/** "Dec 28, 1:30 PM" or "Dec 28, 13:30" — the Time Format setting's clock (utils/timeFormat.js). */
/**
 * A record's time as a date with its time, or nothing when the record has no
 * usable one: Intl throws on an invalid date, and a record can come from a
 * routine file or backup someone wrote by hand (one such entry would leave
 * the whole Times tab empty).
 */
function formatWhen(timestamp) {
    if (typeof timestamp !== 'number' || !Number.isFinite(new Date(timestamp).getTime())) return '';
    return formatDateTime(timestamp, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function formatClock(timestamp) {
    return formatTimeOfDay(timestamp);
}

// ----------------------------------------------------------------------
// The introduction (ui/pluginIntroRegistry.js): four slides, each a small
// mock-up of the real part it explains, in the theme's colours. Decorative
// (the dialog hides diagrams from screen readers); the sample tasks are
// labels, so the pictures read in the user's language.
//
// Outside createTaskTimer on purpose: the slides need only the app's state,
// so they can be shown BEFORE the timer is added (the announcement to
// returning users, ui/pluginAnnouncement.js, through describeIntro below).
// ----------------------------------------------------------------------

/**
 * Task Timer's introduction slides.
 * @param {Function} getState - Returns the app state now: host.getState once the timer is added, AppState.get before
 * @returns {Array<{titleKey: string|Function, bodyKey: string|Function, render: Function}>}
 */
export function taskTimerIntroSlides(getState) {
    function introIcon(name) {
        const icon = el('span', DOM_CLASSES.ICON);
        icon.appendChild(createIconElement(name));
        return icon;
    }

    /**
     * A task being timed, as it looks with its buttons open: the bar of task
     * buttons above the row (where the play / pause button really is — it is
     * one of the task's buttons, not on the row itself), the pause button
     * marked, and the time under the name.
     */
    /**
     * A task with its buttons open: edit, repeat, delete, then the timer's
     * Stopwatch (play / pause) and Timer (the hourglass that gives the
     * task its countdown) as the rows draw them, the one being used pressed;
     * under the name, its time (the countdown with its own pause).
     * @param {'stopwatch'|'countdown'} using - Which of the two is running
     */
    function introRowDiagram(using) {
        const task = el('div', DOM_CLASSES.TASK_TIMER_INTRO_TASK);
        const bar = el('div', DOM_CLASSES.TASK_TIMER_INTRO_BAR);
        for (const icon of ['edit', 'repeat', 'trash']) {
            const button = el('span', DOM_CLASSES.TASK_TIMER_INTRO_BUTTON);
            button.appendChild(createIconElement(icon));
            bar.appendChild(button);
        }
        // The Stopwatch: play / pause. The Timer: the hourglass, pressed while
        // the task has a Timer; its play is on the countdown.
        const counting = using === TIMER_BUTTON.COUNTDOWN;
        const stopwatch = el('span', `${DOM_CLASSES.TASK_TIMER_INTRO_BUTTON}${counting ? '' : ` ${DOM_CLASSES.ACTIVE}`}`);
        stopwatch.appendChild(createIconElement(counting ? 'play' : 'pause'));
        const timer = el('span', `${DOM_CLASSES.TASK_TIMER_INTRO_BUTTON}${counting ? ` ${DOM_CLASSES.ACTIVE}` : ''}`);
        timer.appendChild(createIconElement('hourglass'));
        bar.append(stopwatch, timer);
        const row = el('div', DOM_CLASSES.TASK_TIMER_INTRO_ROW);
        const name = el('div', DOM_CLASSES.TASK_TIMER_INTRO_NAME);
        name.appendChild(el('span', '', getLabel('plugin.taskTimerIntroSampleTask')));
        const note = el('span', `${DOM_CLASSES.TASK_TIMER_NOTE} ${DOM_CLASSES.TASK_TIMER_NOTE_RUNNING}`);
        note.append(introIcon(counting ? 'hourglass' : 'clock'),
            el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration((counting ? 4 * 60 + 18 : 42) * 1000)));
        if (counting) note.appendChild(introIcon('pause'));
        name.appendChild(note);
        row.append(el('span', DOM_CLASSES.TASK_TIMER_INTRO_CHECK), name);
        task.append(bar, row);
        return task;
    }

    /** True when the open routine is in To-Do mode: the slides then explain task times instead of the cycle clock. */
    const introTodo = () => {
        const state = getState();
        return getCycleMode(getRoutine(state, getActiveRoutineId(state))) === TODO_MODE;
    };

    /** The Help window resting on the cycle time (To-Do mode: the Total), with Stop. */
    function introLineDiagram() {
        const line = el('div', DOM_CLASSES.TASK_TIMER_INTRO_LINE);
        line.append(
            introIcon('clock'),
            el('span', DOM_CLASSES.TASK_TIMER_LABEL, getLabel(introTodo() ? 'plugin.taskTimerTotal' : 'plugin.taskTimerCycleTime')),
            el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration((12 * 60 + 34) * 1000)),
            el('span', DOM_CLASSES.TASK_TIMER_INTRO_STOP, getLabel('plugin.taskTimerStop'))
        );
        return line;
    }

    /** A finished cycle in the Times tab (To-Do mode: the To-Do tasks): its total, then each task's time. */
    function introTimesDiagram() {
        const card = el('div', DOM_CLASSES.TASK_TIMER_INTRO_TIMES);
        const heading = el('div', DOM_CLASSES.TASK_TIMER_CYCLE_SUMMARY);
        if (introTodo()) {
            heading.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_TITLE, getLabel('plugin.taskTimerTodoSection')));
        } else {
            heading.append(
                el('span', DOM_CLASSES.TASK_TIMER_CYCLE_TITLE, getLabel('plugin.taskTimerIntroSampleCycle')),
                el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration((18 * 60 + 20) * 1000))
            );
        }
        card.appendChild(heading);
        for (const [key, seconds] of [['plugin.taskTimerIntroSampleTask', 4 * 60 + 10], ['plugin.taskTimerIntroSampleTask2', 2 * 60 + 5]]) {
            const row = el('div', DOM_CLASSES.TASK_TIMER_TASK_ROW);
            row.append(el('span', DOM_CLASSES.TASK_TIMER_TASK_NAME, getLabel(key)), el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration(seconds * 1000)));
            card.appendChild(row);
        }
        return card;
    }

    /**
     * How this user opens a task's buttons, for the first slide: the three
     * dots when they are on (Settings), else hover with a mouse or trackpad
     * (task-options.css shows them on hover only then), else a long press,
     * which works everywhere. Read when the slide is drawn.
     * @returns {string} Label key
     */
    function introOpenButtonsKey() {
        if (getState()?.settings?.showThreeDots === true) return 'plugin.taskTimerIntroTimeBodyThreeDots';
        const hover = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(MEDIA_QUERIES.HOVER_POINTER).matches;
        return hover ? 'plugin.taskTimerIntroTimeBodyHover' : 'plugin.taskTimerIntroTimeBodyLongPress';
    }

    function introSlides() {
        return [
            { titleKey: 'plugin.taskTimerIntroTimeTitle', bodyKey: introOpenButtonsKey, render: () => introRowDiagram(TIMER_BUTTON.STOPWATCH) },
            {
                titleKey: 'plugin.taskTimerIntroTimerTitle',
                bodyKey: () => (introTodo() ? 'plugin.taskTimerIntroTimerBodyTodo' : 'plugin.taskTimerIntroTimerBody'),
                render: () => introRowDiagram(TIMER_BUTTON.COUNTDOWN)
            },
            {
                titleKey: () => (introTodo() ? 'plugin.taskTimerIntroTodoTitle' : 'plugin.taskTimerIntroCycleTitle'),
                bodyKey: () => (introTodo() ? 'plugin.taskTimerIntroTodoBody' : 'plugin.taskTimerIntroCycleBody'),
                render: introLineDiagram
            },
            {
                titleKey: 'plugin.taskTimerIntroTimesTitle',
                bodyKey: () => (introTodo() ? 'plugin.taskTimerIntroTimesBodyTodo' : 'plugin.taskTimerIntroTimesBody'),
                render: introTimesDiagram
            }
        ];
    }

    return introSlides();
}

/**
 * One running Task Timer, bound to a host. Exported for tests, which drive it
 * with a fake clock.
 * @param {Object} host - See PluginManager._createHost
 * @param {Object} [env]
 * @param {() => number} [env.now] - Clock, milliseconds since the epoch
 * @returns {Object} load / unload / handleEvent, plus the actions the UI calls
 */
export function createTaskTimer(host, env = {}) {
    const now = typeof env.now === 'function' ? env.now : () => Date.now();

    /** `startedAt` of the run this page started or took over; null when none. */
    let ownedRun = null;
    /** True while a run this page does not own waits for the user's answer. */
    let awaitingResume = false;
    let chain = Promise.resolve();
    let pendingEvents = [];
    let tickId = null;
    let checkpointId = null;
    let saveWarned = false;
    let unloaded = false;
    /** The strip's root element; one for the life of the plugin, redrawn in place. */
    let strip = null;
    /** Elements the tick rewrites: { routineId, cycle, elapsed, task, taskId, taskElapsed }. */
    let display = null;
    /** The strip's buttons as last drawn, by action. */
    let stripButtons = {};
    /**
     * The strip's History button; one for the life of the plugin. History is a
     * modal dialog that hands focus back to what opened it, and the strip is
     * redrawn while it is open (a checkpoint a minute): a button made anew on
     * every redraw would be gone by the time the dialog closes.
     */
    let historyButton = null;
    /** The Times tab's content, one element for the life of the plugin, and the parts of it that are redrawn. */
    let historyRoot = null;
    let historyParts = null;
    let historyShown = LIMITS.TASK_TIMER_HISTORY_PAGE;
    /** The To-Do section's ⓘ note is open: kept across refills of the Times tab. */
    let todoInfoOpen = false;
    /** The Help window line; one element for the life of the plugin, redrawn in place. */
    let line = null;
    /** What the tick rewrites in the line: { routineId, cycle, elapsed }. */
    let lineDisplay = null;
    /** True while the "keep running, or stop?" dialog is open. */
    let questionOpen = false;
    /** True while a stop under the hidden-clock rule is queued. */
    let stoppingHiddenClock = false;
    /** True while the Edit timer dialog is open (one at a time). */
    let settingCountdown = false;
    /** True while a countdown's 0:00 is being announced (the tick runs every second). */
    let announcing = false;
    /** When the scheduled system notice is due, or null when none is (see syncSystemNotice). */
    let noticeAt = null;

    // ------------------------------------------------------------------
    // Reading
    // ------------------------------------------------------------------

    /** The stored data as it is (may be null or damaged: the model reads defensively). */
    const read = () => host.getData();

    /** The run in progress, if the stored one is usable. */
    function currentRun(data = read()) {
        const run = data && typeof data === 'object' ? data.running : null;
        const usable = run && typeof run === 'object' && typeof run.routineId === 'string'
            && typeof run.startedAt === 'number' && Number.isFinite(run.startedAt);
        return usable ? run : null;
    }

    function isTaskRunning({ taskId, routineId }) {
        const task = getRunningTask(read(), routineId);
        return !!task && task.taskId === taskId;
    }

    /** The task in state, or null when it is gone. */
    function taskOf({ taskId, routineId }) {
        const routine = getRoutine(host.getState(), routineId);
        return routine && Array.isArray(routine.tasks) ? routine.tasks.find(t => t && t.id === taskId) || null : null;
    }

    /** A task's countdown length in seconds: what it stores, or the default. */
    /** Default Timer Length (Settings): what the hourglass gives a task. */
    const defaultCountdownSeconds = () => {
        const seconds = host.getSetting(TASK_TIMER_DEFAULT_LENGTH_SETTING, LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S);
        return isCountdownLength(seconds) ? seconds : LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S;
    };
    const countdownSeconds = (ctx) => countdownSecondsOf(host.getTaskData(ctx.routineId, ctx.taskId), defaultCountdownSeconds());
    /** True when the task has a Timer (the hourglass added one): only those show a countdown. */
    const hasTimer = (ctx) => hasCountdown(host.getTaskData(ctx.routineId, ctx.taskId));
    /** True while this task's countdown is counting down. */
    const isCountingDown = (ctx) => isCountdownRunning(read(), ctx.routineId, ctx.taskId);

    /** A routine's mode now (utils/cycleMode.js): 'auto', 'manual' or 'todo'. */
    const modeOf = (routineId) => getCycleMode(getRoutine(host.getState(), routineId));
    const inTodoMode = (routineId) => modeOf(routineId) === TODO_MODE;

    /** The time shown as the routine's total: the cycle time, or To-Do mode's Total. */
    const totalReader = (routineId) => (inTodoMode(routineId) ? getTodoTotal : getCycleElapsed);
    /** A task's time as its row shows it: in the cycle in progress, or in To-Do mode. */
    const taskReader = (routineId) => (inTodoMode(routineId) ? getTodoTaskElapsed : getTaskElapsed);

    /** True while a task of this routine is being timed in To-Do mode. */
    function isTodoTaskRunning(data, routineId) {
        const run = currentRun(data);
        return !!run && run.routineId === routineId && run.mode === RUN_MODE.TODO && !!run.task;
    }
    /** Where the running cycle time shows right now (see the module header). */
    function cycleTimePlace() {
        if (host.getSetting(TASK_TIMER_STRIP_SETTING, false)) return CYCLE_TIME_PLACE.STRIP;
        return host.isHelpWindowOn() ? CYCLE_TIME_PLACE.LINE : CYCLE_TIME_PLACE.NONE;
    }

    /** The hidden-clock rule: with the cycle time shown nowhere, the clock runs only while a task is timed. */
    const clockFollowsTask = () => cycleTimePlace() === CYCLE_TIME_PLACE.NONE;

    /** The moment the displayed times are read at: the last checkpoint while the user is being asked. */
    function displayAt(data) {
        const run = currentRun(data);
        return awaitingResume && run ? run.checkpointAt : now();
    }

    // ------------------------------------------------------------------
    // Writing
    // ------------------------------------------------------------------

    /** Run `fn` after everything queued before it. Errors are logged, never thrown into the app. */
    function enqueue(fn) {
        chain = chain.then(fn).catch(error => console.error('Task Timer:', error));
        return chain;
    }

    /**
     * Change the timer's data. `producer` receives the data and returns true
     * when it changed something; when it would change nothing, nothing is
     * written (most plugin events are about tasks the timer is not timing).
     * @param {(data: Object) => boolean} producer
     * @param {Object} [options]
     * @param {boolean} [options.adopt=true] - This page now owns whatever run results
     * @param {boolean} [options.immediate=true] - Save now rather than debounced
     * @returns {Promise<boolean>} True when the change was saved
     */
    async function mutate(producer, { adopt = true, immediate = true } = {}) {
        const stored = read();
        const trial = ensureTimerData(stored && typeof stored === 'object' ? JSON.parse(JSON.stringify(stored)) : {});
        if (!producer(trial)) return false;

        const saved = await host.updateData(draft => {
            const data = ensureTimerData(draft);
            producer(data);
            return data;
        }, immediate);

        if (!saved) {
            if (!saveWarned) {
                saveWarned = true;
                host.notify(getLabel('plugin.taskTimerNotSaved'), 'error');
            }
            return false;
        }
        saveWarned = false;
        if (adopt) {
            const run = currentRun();
            ownedRun = run ? run.startedAt : null;
            awaitingResume = false;
        }
        refreshUI();
        return true;
    }

    /**
     * Look at a run this page does not own. In the open routine, with the
     * timer shown there and somewhere to ask (the Help window line or the
     * strip), the user is asked. Anywhere else there is nobody to ask and time
     * away from a routine never counts, so the run is closed at its last
     * checkpoint.
     */
    function reconcile() {
        const run = currentRun();
        if (!run) {
            awaitingResume = false;
            return;
        }
        if (run.startedAt === ownedRun) return;

        const state = host.getState();
        const askable = run.routineId === getActiveRoutineId(state)
            && !!getRoutine(state, run.routineId)
            && host.isShownInRoutine(run.routineId)
            && cycleTimePlace() !== CYCLE_TIME_PLACE.NONE;
        if (askable) {
            if (!awaitingResume) {
                awaitingResume = true;
                refreshUI();
            }
        } else {
            awaitingResume = false;
            enqueue(() => mutate(data => closeInterrupted(data)));
        }
    }

    // ------------------------------------------------------------------
    // Actions
    // ------------------------------------------------------------------

    /**
     * What a press of a task button would do: pause (true) or start. The
     * Stopwatch pauses the task while it is timed; the Timer pauses while its
     * countdown counts. Each looks only at itself.
     */
    const pressPauses = (ctx, countdown) => (countdown ? isCountingDown(ctx) : isTaskRunning(ctx));

    /**
     * Timer Also Starts the Stopwatch (Settings, on unless turned off), in a
     * routine that shows the Stopwatch: where it is hidden, a Timer only
     * counts down and records nothing (the owner's call, Dec 2026: time
     * quietly recorded by a Stopwatch nobody can see surprised).
     */
    const timerStartsStopwatch = (routineId) => host.getSetting(TASK_TIMER_LINK_SETTING, true) !== false
        && isButtonShown(read(), routineId, TIMER_BUTTON.STOPWATCH);
    /** True when the Stopwatch is timing this task (in `data`, inside a mutate). */
    const stopwatchOn = (data, { routineId, taskId }) => getRunningTask(data, routineId)?.taskId === taskId;

    /**
     * The Timer button: start this task's countdown, or pause it. One
     * countdown at a time (armCountdown pauses another).
     *
     * With Timer Also Starts the Stopwatch (the default) its play starts the
     * task's Stopwatch too, and its pause pauses the Stopwatch when that is
     * timing this task; the Stopwatch's own pause never touches the Timer
     * (toggleTask). Off, the Timer is its own clock and nothing else: no
     * Stopwatch, no cycle clock, nothing in History. Until Dec 2026 the two
     * were one, with no way to part them.
     */
    async function toggleCountdown(ctx) {
        if (unloaded) return;
        const linked = timerStartsStopwatch(ctx.routineId);
        if (isCountingDown(ctx)) {
            await mutate(data => {
                const at = now();
                const paused = pauseCountdown(data, { ...ctx, now: at });
                const stopped = linked && stopwatchOn(data, ctx) && pauseTask(data, { now: at, clockFollowsTask: clockFollowsTask() });
                return paused || stopped;
            });
            return;
        }
        const task = taskOf(ctx);
        if (!task) return;
        if (task.completed === true) {
            host.notify(getLabel('plugin.taskTimerTaskDone'), 'info');
            return;
        }
        // Reached with the question unanswered only when something other than
        // the task button calls it (pressTaskButton asks first).
        if (linked && awaitingResume) await mutate(data => closeInterrupted(data));
        let armed = false;
        let started = false;
        await mutate(data => {
            const at = now();
            started = linked && startTask(data, {
                ...ctx, text: typeof task.text === 'string' ? task.text : '', now: at, mode: modeOf(ctx.routineId)
            });
            armed = armCountdown(data, { ...ctx, now: at, seconds: countdownSeconds(ctx), text: typeof task.text === 'string' ? task.text : '' });
            return armed || started;
        });
        if (!armed) return;
        // One notice at a time: the link note, the first time it applies,
        // else the System Notifications hint (it waits for the next start).
        if (!(started && await explainLink())) await hintAtSystemNotices();
    }

    /**
     * The first time a Timer starts its Stopwatch (Timer Also Starts the
     * Stopwatch), say so once: the two go together, the Stopwatch's own
     * buttons leave the Timer alone, and where to change it, with a button to
     * that setting (Dec 2026, the owner's call: a Stopwatch starting by
     * itself surprised).
     * @returns {Promise<boolean>} True when the note was shown
     */
    async function explainLink() {
        if (hasSeenLinkNote(read())) return false;
        if (!(await mutate(data => markLinkNoteSeen(data), { adopt: false }))) return false;
        host.notify(getLabel('plugin.taskTimerLinkNote'), 'info', UI_TIMEOUTS.TASK_TIMER_LINK_NOTE, {
            label: getLabel('plugin.taskTimerLinkNoteSettings'),
            opensPluginSettings: true
        });
        return true;
    }

    /**
     * The Stopwatch button: start this task, or pause it. One task at a time.
     */
    async function toggleTask({ taskId, routineId }) {
        if (unloaded) return;
        const pausing = pressPauses({ taskId, routineId }, false);

        // Reached with the question unanswered only when something other than
        // the task button calls it (pressTaskButton asks first): anything but
        // "Keep running" answers the question the other way.
        if (awaitingResume) {
            await mutate(data => closeInterrupted(data));
            if (pausing) return;
        } else if (pausing) {
            await mutate(data => pauseTask(data, { now: now(), clockFollowsTask: clockFollowsTask() }));
            return;
        }

        const task = taskOf({ taskId, routineId });
        if (!task) return;
        if (task.completed === true) {
            host.notify(getLabel('plugin.taskTimerTaskDone'), 'info');
            return;
        }
        const started = await mutate(data => startTask(data, {
            routineId, taskId, text: typeof task.text === 'string' ? task.text : '', now: now(), mode: modeOf(routineId)
        }));
        if (started) await suggestStartNext({ taskId, routineId });
    }

    /**
     * The first time a Stopwatch is started with its own button, say once that
     * Start the Next Task Automatically exists (it is off by default and only
     * Settings names it), with a button to it (Dec 2026, the owner's call).
     * Not when it is already on, and not while no other unchecked task is
     * there to start next: then it waits for a later start. A Timer starting
     * its Stopwatch never comes here (toggleCountdown has its own note).
     * @returns {Promise<boolean>} True when the tip was shown
     */
    async function suggestStartNext({ taskId, routineId }) {
        if (hasSeenStartNextTip(read()) || host.getSetting(TASK_TIMER_START_NEXT_SETTING, false)) return false;
        const state = host.getState();
        const routine = getRoutine(state, routineId);
        const next = nextOpenTaskInView(routine && Array.isArray(routine.tasks) ? routine.tasks : [],
            readRoutineView(state, routineId), taskId);
        if (!next) return false;
        if (!(await mutate(data => markStartNextTipSeen(data), { adopt: false }))) return false;
        host.notify(getLabel('plugin.taskTimerStartNextTip', { vars: { setting: getLabel('plugin.taskTimerStartNext') } }),
            'info', UI_TIMEOUTS.TASK_TIMER_START_NEXT_TIP, {
                label: getLabel('plugin.taskTimerStartNextTipSettings'),
                opensPluginSettings: true
            });
        return true;
    }

    /**
     * A Timer started with System Notifications off (Reminders) reaches
     * nobody at 0:00 with the app in the background: say once where to turn
     * it on. Never a permission prompt here — that stays behind the switch,
     * with its privacy notice, where the user asks for it.
     */
    async function hintAtSystemNotices() {
        if (host.areSystemNoticesOn() || hasSeenNoticeHint(read())) return;
        if (await mutate(data => markNoticeHintSeen(data), { adopt: false })) {
            // With a button to the switch (Dec 2026, the owner's call).
            host.notify(getLabel('plugin.taskTimerNoticeHint'), 'info', UI_TIMEOUTS.TASK_TIMER_NOTICE_HINT, {
                label: getLabel('plugin.taskTimerNoticeHintReminders'),
                opensReminders: true
            });
        }
    }

    /**
     * The hourglass button: give this task a Timer, or take it off. Added, it
     * starts at the length the task had before (taken off, a Timer keeps it)
     * or else at Default Timer Length, and a notice says so, with Change for
     * Edit timer. Taken off, its countdown goes back to full length; one that
     * has started is asked about first, and one counting stops as its Reset
     * would. Starting and pausing is the countdown's own play button.
     */
    async function toggleTimerOnTask(ctx) {
        if (unloaded) return;
        const task = taskOf(ctx);
        if (!task) return;
        const name = typeof task.text === 'string' ? task.text : '';
        if (!hasTimer(ctx)) {
            const saved = await host.updateTaskData(ctx.routineId, ctx.taskId,
                value => withCountdownShown(value, true, defaultCountdownSeconds()));
            if (!saved) {
                host.notify(getLabel('plugin.taskTimerNotSaved'), 'error');
                return;
            }
            refreshUI();
            host.notify(getLabel('plugin.taskTimerAdded', { vars: { name, time: formatDuration(countdownSeconds(ctx) * 1000) } }),
                'info', UI_TIMEOUTS.TASK_TIMER_ADDED, { label: getLabel('plugin.taskTimerAddedChange'), onClick: () => setCountdownOf(ctx) });
            return;
        }
        if (isCountdownStarted(read(), ctx.routineId, ctx.taskId)) {
            const confirmed = await host.confirm({
                title: getLabel('plugin.taskTimerRemoveTitle'),
                message: getLabel('plugin.taskTimerRemoveMessage', { vars: { name } }),
                confirmText: getLabel('plugin.taskTimerRemoveConfirm'),
                cancelText: getLabel('button.cancel')
            });
            if (!confirmed || unloaded) return;
            await resetCountdownOf(ctx);
        }
        const saved = await host.updateTaskData(ctx.routineId, ctx.taskId, value => withCountdownShown(value, false));
        if (!saved) host.notify(getLabel('plugin.taskTimerNotSaved'), 'error');
        refreshUI();
    }

    /**
     * Reset: the task's countdown back to full length, stopped. With Timer
     * Also Starts the Stopwatch, a Reset of a counting Timer pauses the
     * Stopwatch on that task too, as its pause does.
     */
    async function resetCountdownOf(ctx) {
        if (unloaded) return;
        const linked = timerStartsStopwatch(ctx.routineId);
        await enqueue(() => mutate(data => {
            const stopped = linked && isCountdownRunning(data, ctx.routineId, ctx.taskId) && stopwatchOn(data, ctx)
                && pauseTask(data, { now: now(), clockFollowsTask: clockFollowsTask() });
            return resetCountdown(data, ctx) || stopped;
        }));
    }

    /**
     * Edit timer: ask how long the task's countdown runs, and keep it on the
     * task (task.plugins.taskTimer), where it travels with the task.
     */
    async function setCountdownOf(ctx) {
        const task = taskOf(ctx);
        if (unloaded || settingCountdown || !task) return;
        settingCountdown = true;
        let seconds = null;
        try {
            seconds = await openCountdownDialog({
                taskText: typeof task.text === 'string' ? task.text : '',
                seconds: countdownSeconds(ctx),
                hintKey: inTodoMode(ctx.routineId) ? 'plugin.taskTimerSetHintTodo' : 'plugin.taskTimerSetHintCycle'
            });
        } finally {
            settingCountdown = false;
        }
        if (seconds === null || unloaded) return;
        const saved = await host.updateTaskData(ctx.routineId, ctx.taskId, value => withCountdownSeconds(value, seconds));
        if (!saved) host.notify(getLabel('plugin.taskTimerNotSaved'), 'error');
        refreshUI();
    }

    /** A countdown's play / pause, Edit timer and Reset (one listener for every row and the Task panel). */
    function onCountdownActionClick(event) {
        const button = event.target instanceof Element ? event.target.closest(DOM_SELECTORS.TASK_TIMER_COUNTDOWN_ACTION) : null;
        const noteHost = button ? button.closest(DOM_SELECTORS.TASK_NOTE_HOST) : null;
        const taskId = noteHost ? noteHost.dataset.taskId : '';
        const routineId = getActiveRoutineId(host.getState());
        if (!taskId || !routineId || unloaded) return;
        const ctx = { taskId, routineId };
        const action = button.dataset.taskTimerCountdown;
        if (action === COUNTDOWN_ACTION.TOGGLE) {
            // Inside the tap: lets iPhone and iPad play the ding at 0:00 (soundEffects.prepare).
            host.prepareSound(SOUNDS.TIMER);
            pressTaskButton(ctx, { countdown: true });
        } else if (action === COUNTDOWN_ACTION.RESET) resetCountdownOf(ctx);
        else setCountdownOf(ctx);
    }

    /** Resume: continue the paused cycle's clock without a task. Not in To-Do mode, which has none. */
    async function resumeClock(routineId) {
        if (unloaded || !routineId || inTodoMode(routineId)) return;
        if (awaitingResume) await mutate(data => closeInterrupted(data));
        await mutate(data => startClock(data, { routineId, now: now() }));
    }

    /** Stop (in the Help window line or the strip): close the task and the routine clock. The cycle's time is kept. */
    async function stopClock() {
        if (unloaded) return;
        if (awaitingResume) {
            await mutate(data => closeInterrupted(data));
            return;
        }
        await mutate(data => stopRoutine(data, { now: now(), reason: END_REASON.ROUTINE_STOPPED }));
    }

    /** "Keep running": the time since the app closed counts, and this page owns the run. */
    async function keepRunning() {
        const run = currentRun();
        if (unloaded || !run) return;
        ownedRun = run.startedAt;
        awaitingResume = false;
        await mutate(data => checkpoint(data, now()));
        refreshUI();
    }

    /** "Stop at …": close the run at its last checkpoint. */
    async function stopAtCheckpoint() {
        if (unloaded) return;
        await mutate(data => closeInterrupted(data));
    }

    /**
     * The Help window line's question about an interrupted run, as a dialog
     * with the two answers. Putting it off (Not now, Escape) leaves the line
     * asking: nothing is counted or lost until the user answers.
     * @returns {Promise<void>}
     */
    async function askInterrupted() {
        const answer = await chooseInterrupted();
        if (unloaded || !awaitingResume) return;
        if (answer === 'keep') await enqueue(keepRunning);
        else if (answer === 'stop-at') await enqueue(stopAtCheckpoint);
    }

    /**
     * Ask the interrupted-run question and return the answer: 'keep',
     * 'stop-at', or null (Not now, or nothing to ask). Changes nothing itself.
     * Never called from inside the write queue: the dialog waits for the user,
     * and the queue must not wait with it.
     * @returns {Promise<string|null>}
     */
    async function chooseInterrupted() {
        const run = currentRun();
        if (unloaded || questionOpen || !awaitingResume || !run) return null;
        questionOpen = true;
        let answer = null;
        try {
            answer = await host.choose({
                title: getLabel('plugin.taskTimerInterruptedTitle'),
                message: getLabel('plugin.taskTimerInterrupted'),
                icon: 'clock',
                choices: [
                    { value: 'keep', text: getLabel('plugin.taskTimerKeepRunning'), description: getLabel('plugin.taskTimerKeepRunningDetail') },
                    {
                        value: 'stop-at',
                        text: getLabel('plugin.taskTimerStopAt', { vars: { time: formatClock(run.checkpointAt) } }),
                        description: getLabel('plugin.taskTimerStopAtDetail')
                    }
                ],
                cancelText: getLabel('plugin.taskTimerDecideLater')
            });
        } finally {
            questionOpen = false;
        }
        return answer === 'keep' || answer === 'stop-at' ? answer : null;
    }

    /**
     * A task's timer button (in its row, or Focus View's Task panel). While an
     * interrupted run waits for its answer, the button asks the same question
     * the Help window does, then does what was pressed: Pause on the task
     * that was running pauses it (once Keep running has counted the time
     * away); Play on another task switches to it. Not now does nothing. Until
     * Dec 2026 the button answered "Stop at" silently.
     * @param {{taskId: string, routineId: string}} ctx
     * @returns {Promise<void>}
     */
    async function pressTaskButton(ctx, options = {}) {
        if (unloaded) return;
        const countdown = options.countdown === true;
        const toggle = () => (countdown ? toggleCountdown(ctx) : toggleTask(ctx));
        // A Timer that starts no Stopwatch has nothing to do with an interrupted run: no question.
        if (!awaitingResume || (countdown && !timerStartsStopwatch(ctx.routineId))) {
            await enqueue(toggle);
            return;
        }
        const wasRunningHere = pressPauses(ctx, countdown);
        const answer = await chooseInterrupted();
        if (!answer || unloaded) return;
        await enqueue(async () => {
            if (!awaitingResume) return;
            if (answer === 'keep') await keepRunning();
            else await stopAtCheckpoint();
        });
        // Stop at has closed the run: the task that was running is already
        // stopped. A Timer counting still is: the press pauses it.
        if (wasRunningHere && answer === 'stop-at' && !countdown) return;
        await enqueue(toggle);
    }

    async function removeHistory(routineId) {
        const confirmed = await host.confirm({
            title: getLabel('plugin.taskTimerDeleteTitle'),
            message: getLabel('plugin.taskTimerDeleteMessage'),
            confirmText: getLabel('button.delete'),
            cancelText: getLabel('button.cancel'),
            destructive: true
        });
        if (!confirmed || unloaded) return;
        const deleted = await enqueue(() => mutate(data => deleteHistory(data, routineId) > 0, { adopt: false }));
        if (deleted) host.notify(getLabel('plugin.taskTimerHistoryDeleted'), 'success');
    }

    /** "Clear this cycle's time" in the Times tab. */
    async function clearCycle(routineId) {
        const confirmed = await host.confirm({
            title: getLabel('plugin.taskTimerClearCycleTitle'),
            message: getLabel('plugin.taskTimerClearCycleMessage'),
            confirmText: getLabel('plugin.taskTimerClearConfirm'),
            cancelText: getLabel('button.cancel'),
            destructive: true
        });
        if (!confirmed || unloaded) return;
        const cleared = await enqueue(() => mutate(data => clearOpenCycle(data, routineId), { adopt: false }));
        if (cleared) host.notify(getLabel('plugin.taskTimerCycleCleared'), 'success');
    }

    /**
     * Settings → Reset Options → Clear Timer History (ui/pluginResetRegistry.js):
     * Settings asks first, then calls this.
     * @returns {Promise<boolean>} True when the times were cleared (or there were none)
     */
    async function clearEverything() {
        if (unloaded) return false;
        const stored = read();
        const before = ensureTimerData(stored && typeof stored === 'object' ? JSON.parse(JSON.stringify(stored)) : {});
        if (!clearAllTimes(before)) return true;
        return enqueue(() => mutate(data => clearAllTimes(data), { adopt: false }));
    }

    // ------------------------------------------------------------------
    // Plugin events
    // ------------------------------------------------------------------

    /**
     * The host delivers the events of one state change in one synchronous
     * loop, so collecting them here and applying them together sees the whole
     * change (applyEvents needs that to tell a completed cycle from a reset).
     */
    function handleEvent(event) {
        if (unloaded) return;
        pendingEvents.push(event);
        if (pendingEvents.length === 1) enqueue(drainEvents);
    }

    /**
     * The one-time note for a mode switch: the label key to show, or null.
     * To-Do mode and the cycle modes keep separate times, so on a switch the
     * times on the rows go (and the other mode's come back). The first time
     * that happens to a routine that has times, the user is told why; once
     * ever, remembered in the timer's data (markModeNoteSeen). Auto and
     * Manual Cycle share their times, so a switch between them says nothing.
     * @param {Array<Object>} batch - The events about to be applied
     * @param {Object|null} data - The timer's data before they are
     * @returns {string|null}
     */
    function modeNoteFor(batch, data) {
        if (hasSeenModeNote(data)) return null;
        const state = host.getState();
        const event = batch.find(e => e.type === PLUGIN_EVENT.ROUTINE_MODE_CHANGED && e.source === PLUGIN_EVENT_SOURCE.USER
            && (e.fromMode === TODO_MODE) !== (e.mode === TODO_MODE)
            && e.routineId === getActiveRoutineId(state) && host.isShownInRoutine(e.routineId)
            && (hasOpenTiming(data, e.routineId) || hasTodoTiming(data, e.routineId)));
        if (!event) return null;
        return event.mode === TODO_MODE ? 'plugin.taskTimerModeNoteToTodo' : 'plugin.taskTimerModeNoteToCycle';
    }

    /**
     * Start the Next Task Automatically: the task to time after the one the
     * user just checked off, or null. Only for the user's own tap on the task
     * this page is timing (not a reset, Undo or another tab; not a run waiting
     * for "keep running?"), in a routine that shows the timer. The next task
     * is the next one not checked off in the order the list shows, skipping
     * what its search hides (utils/routineView.js) — read from state, never
     * from the rows.
     * @param {Array<Object>} batch
     * @returns {{routineId: string, afterTaskId: string, taskId: string, text: string}|null}
     */
    function nextTaskFor(batch) {
        if (!host.getSetting(TASK_TIMER_START_NEXT_SETTING, false)) return null;
        // What was running on the task checked off: the Stopwatch (this page's
        // own run) or a Timer. The model moves on only the one that was.
        const run = currentRun();
        const timed = run && run.task && !awaitingResume && run.startedAt === ownedRun
            ? { routineId: run.routineId, taskId: run.task.taskId } : null;
        const counting = getRunningCountdown(read());
        const done = batch.find(e => e.type === PLUGIN_EVENT.TASK_COMPLETED && e.source === PLUGIN_EVENT_SOURCE.USER
            && [timed, counting].some(r => r && e.routineId === r.routineId && e.taskId === r.taskId));
        if (!done || !host.isShownInRoutine(done.routineId)) return null;
        const state = host.getState();
        const routine = getRoutine(state, done.routineId);
        const timersShown = isButtonShown(read(), done.routineId, TIMER_BUTTON.COUNTDOWN);
        const hasTimerOn = (task) => timersShown && hasCountdown(host.getTaskData(done.routineId, task.id));
        // The Stopwatch timing the task checked off goes to the very next
        // task, which it can time whatever it is. A Timer moving on alone
        // (the Stopwatch hidden or not started) skips to the next task that
        // has a Timer: one without has nothing to start (the owner's call,
        // Dec 2026). None further on: timing stops, as at the list's end.
        const stopwatchOnDone = !!timed && timed.routineId === done.routineId && timed.taskId === done.taskId;
        const next = nextOpenTaskInView(routine && Array.isArray(routine.tasks) ? routine.tasks : [],
            readRoutineView(state, done.routineId), done.taskId, stopwatchOnDone ? null : hasTimerOn);
        return next ? {
            routineId: done.routineId, afterTaskId: done.taskId, taskId: next.id, text: String(next.text || ''),
            // The next task's Timer starts too where the routine shows that
            // button and that task has one; with Timer Also Starts the
            // Stopwatch, it starts the next task's Stopwatch as it would by hand.
            countdown: hasTimerOn(next),
            seconds: countdownSeconds({ routineId: done.routineId, taskId: next.id }),
            linked: timerStartsStopwatch(done.routineId)
        } : null;
    }

    async function drainEvents() {
        const batch = pendingEvents.splice(0);
        if (unloaded || batch.length === 0) return;
        const wasRunning = !!currentRun() && !awaitingResume;
        const follows = clockFollowsTask();
        const modeNote = modeNoteFor(batch, read());
        const nextTask = nextTaskFor(batch);
        const changed = await mutate(data => {
            const applied = applyEvents(data, batch, now(), { clockFollowsTask: follows, nextTask });
            const noted = !!modeNote && markModeNoteSeen(data);
            return applied || noted;
        });
        const stoppedBy = (type) => changed && wasRunning && !currentRun() && batch.some(e => e.type === type && e.source !== PLUGIN_EVENT_SOURCE.EXTERNAL);
        if (changed && modeNote) {
            // The To-Do note says the cycle is paused; the other way round a
            // To-Do task that was being timed has stopped, and the usual line says so.
            const parts = [getLabel(modeNote)];
            if (modeNote === 'plugin.taskTimerModeNoteToCycle' && stoppedBy(PLUGIN_EVENT.ROUTINE_MODE_CHANGED)) {
                parts.push(getLabel('plugin.taskTimerPausedOnModeChange'));
            }
            host.notify(parts.join('\n\n'), 'info', UI_TIMEOUTS.TASK_TIMER_MODE_NOTE);
        } else if (stoppedBy(PLUGIN_EVENT.ROUTINE_SWITCHED)) host.notify(getLabel('plugin.taskTimerStoppedOnSwitch'), 'info');
        else if (stoppedBy(PLUGIN_EVENT.ROUTINE_MODE_CHANGED)) host.notify(getLabel('plugin.taskTimerPausedOnModeChange'), 'info');
        // A routine switch redraws the task list before this ran; draw the
        // strip for the routine now open even when nothing was written. A
        // theme change (routineThemeChanged) writes nothing either, and is
        // why the strip's words ("cycle", "check-in") follow the new theme.
        if (!changed) refreshUI();
    }

    // ------------------------------------------------------------------
    // Timers (display and checkpoints)
    // ------------------------------------------------------------------

    /**
     * The hidden-clock rule for a clock that is already running with no task:
     * the user paused while the cycle time was on screen, then switched the
     * Help window (or the strip) off. Checked on the tick because that
     * setting change is not a plugin event.
     */
    function stopHiddenClock() {
        const run = currentRun();
        if (stoppingHiddenClock || !run || run.task || run.startedAt !== ownedRun || !clockFollowsTask()) return;
        stoppingHiddenClock = true;
        enqueue(async () => {
            try {
                await mutate(data => (data.running && !data.running.task
                    ? stopRoutine(data, { now: now(), reason: END_REASON.ROUTINE_STOPPED })
                    : false));
            } finally {
                stoppingHiddenClock = false;
            }
        });
    }

    /**
     * 0:00: tell the user once — a short ding (Settings → Sound effects
     * decides) and a notice that the timer counts on. Only the page timing
     * it does this (the tick runs only there). Seen late, after the app was in
     * the background, the system notification already alerted: the notice
     * still shows, the ding does not.
     */
    function announceTimeUp(ctx, overMs) {
        if (announcing) return;
        announcing = true;
        const task = taskOf(ctx);
        const name = task && typeof task.text === 'string' ? task.text : '';
        const time = formatDuration(countdownSeconds(ctx) * 1000);
        enqueue(async () => {
            try {
                const marked = await mutate(data => markCountdownAlerted(data, ctx), { adopt: false });
                if (!marked) return;
                if (overMs < LIMITS.TASK_TIMER_DING_LATE_MS) host.playSound(SOUNDS.TIMER);
                host.notify(getLabel('plugin.taskTimerTimesUp', { vars: { name, time } }), 'info', UI_TIMEOUTS.TASK_TIMER_TIMES_UP);
            } finally {
                announcing = false;
            }
        });
    }

    /**
     * The countdown counting, with how long is left; null when none is. Its
     * own clock: it needs no Stopwatch run, so any page can show it, and the
     * stored `alerted` mark makes its 0:00 come once whichever page sees it.
     */
    function runningCountdown(data = read()) {
        const ctx = getRunningCountdown(data);
        if (!ctx) return null;
        return { ctx, remaining: getCountdownRemaining(data, ctx.routineId, ctx.taskId, countdownSeconds(ctx), now()) };
    }

    /**
     * Keep the system notice (the plugin host's: OS, extension, or a page
     * timer while hidden) set for the moment the running countdown reaches
     * 0:00, and gone when nothing counts down to it — paused, reset, checked
     * off, already announced. Called after every change (refreshUI).
     */
    function syncSystemNotice() {
        const data = read();
        const counting = runningCountdown(data);
        const due = counting && counting.remaining > 0 && !isCountdownAlerted(data, counting.ctx.routineId, counting.ctx.taskId)
            ? now() + counting.remaining : null;
        if (due === null) {
            if (noticeAt !== null) host.cancelSystemNotice();
            noticeAt = null;
            return;
        }
        if (noticeAt !== null && Math.abs(noticeAt - due) < INTERVALS.TASK_TIMER_TICK) return;
        noticeAt = due;
        const task = taskOf(counting.ctx);
        const name = task && typeof task.text === 'string' ? task.text : '';
        host.scheduleSystemNotice({
            at: due,
            title: getLabel('plugin.taskTimerTimesUpTitle'),
            body: getLabel('plugin.taskTimerTimesUpBody', { vars: { name, time: formatDuration(countdownSeconds(counting.ctx) * 1000) } })
        });
    }

    function tick() {
        if (unloaded || document.hidden) return;
        stopHiddenClock();
        const data = read();
        const at = displayAt(data);
        for (const shown of [display, lineDisplay]) {
            if (shown && shown.cycle && shown.cycle.isConnected) {
                shown.cycle.textContent = formatDuration(shown.elapsed(data, shown.routineId, at));
            }
        }
        if (display && display.task && display.task.isConnected && display.taskId) {
            display.task.textContent = formatDuration(display.taskElapsed(data, display.routineId, display.taskId, at));
        }
        // The running task's time on its row, and the counting Timer's on its.
        const run = currentRun(data);
        if (run && run.task) host.refreshTaskNote(TASK_TIMER_NOTE_ID, run.task.taskId);
        const counting = runningCountdown(data);
        if (counting) host.refreshTaskNote(TASK_TIMER_COUNTDOWN_NOTE_ID, counting.ctx.taskId);
        if (counting && counting.remaining <= 0 && !isCountdownAlerted(data, counting.ctx.routineId, counting.ctx.taskId)) {
            announceTimeUp(counting.ctx, -counting.remaining);
        }
    }

    function saveCheckpoint(immediate) {
        const run = currentRun();
        if (unloaded || !run || run.startedAt !== ownedRun) return;
        enqueue(() => mutate(data => checkpoint(data, now()), { adopt: false, immediate }));
    }

    /**
     * The tick runs while this page owns a run or a Timer counts; the
     * checkpoint only for a run (a countdown keeps its start, nothing to save).
     */
    function syncTimers() {
        const run = currentRun();
        const active = !unloaded && !!run && run.startedAt === ownedRun;
        const ticking = active || (!unloaded && !!getRunningCountdown(read()));
        if (ticking && tickId === null) tickId = setInterval(tick, INTERVALS.TASK_TIMER_TICK);
        if (!ticking && tickId !== null) {
            clearInterval(tickId);
            tickId = null;
        }
        if (active && checkpointId === null) {
            checkpointId = setInterval(() => saveCheckpoint(false), INTERVALS.TASK_TIMER_CHECKPOINT);
        }
        if (!active && checkpointId !== null) {
            clearInterval(checkpointId);
            checkpointId = null;
        }
    }

    function onVisibilityChange() {
        if (document.hidden) saveCheckpoint(true);
        else tick();
    }

    const onPageHide = () => saveCheckpoint(true);

    // ------------------------------------------------------------------
    // The strip
    // ------------------------------------------------------------------

    function stripButton(action, labelKey, ariaKey, vars) {
        const button = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM}`, getLabel(labelKey, vars ? { vars } : undefined));
        button.type = 'button';
        button.dataset.timerAction = action;
        button.dataset.footerFocus = action;
        if (ariaKey) button.setAttribute('aria-label', getLabel(ariaKey));
        stripButtons[action] = button;
        return button;
    }

    /** The strip's History button: the same element on every redraw, its texts brought up to date. */
    function historyStripButton() {
        if (!historyButton) {
            historyButton = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM}`);
            historyButton.type = 'button';
            historyButton.dataset.timerAction = 'history';
            historyButton.dataset.footerFocus = 'history';
        }
        historyButton.textContent = getLabel('plugin.taskTimerHistory');
        historyButton.setAttribute('aria-label', getLabel('plugin.taskTimerHistoryAria'));
        stripButtons.history = historyButton;
        return historyButton;
    }

    function timeElement(name, text) {
        const node = el('span', DOM_CLASSES.TASK_TIMER_TIME, text);
        node.setAttribute('role', 'timer');
        node.setAttribute('aria-label', name);
        return node;
    }

    /**
     * A draw found a run this page does not own: look at it, unless the user
     * is already being asked somewhere they can answer. (Asked, and then the
     * Help window or the strip was switched off: there is nowhere left to
     * answer, and reconcile() closes the run at its checkpoint.)
     */
    function lookAtForeignRun(run) {
        if (!run || run.startedAt === ownedRun) return;
        if (!awaitingResume || cycleTimePlace() === CYCLE_TIME_PLACE.NONE) enqueue(reconcile);
    }

    /** The strip asking what to do with an interrupted run. */
    function fillStripAsking(readout, actions, run) {
        readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_MESSAGE, getLabel('plugin.taskTimerInterrupted')));
        actions.appendChild(stripButton('keep', 'plugin.taskTimerKeepRunning'));
        actions.appendChild(stripButton('stop-at', 'plugin.taskTimerStopAt', null, { time: formatClock(run.checkpointAt) }));
    }

    /**
     * The strip for time in progress: the cycle time (To-Do mode: the Total),
     * the task being timed or "Paused", and Stop or Resume.
     */
    function fillStripOpen(readout, actions, { data, routineId, todoMode, running }) {
        const at = now();
        const labelKey = todoMode ? 'plugin.taskTimerTotal' : 'plugin.taskTimerCycleTime';
        const elapsed = totalReader(routineId);
        const taskElapsed = taskReader(routineId);
        readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_LABEL, getLabel(labelKey)));
        const cycle = timeElement(getLabel(labelKey), formatDuration(elapsed(data, routineId, at)));
        readout.appendChild(cycle);
        display = { routineId, cycle, elapsed, task: null, taskId: null, taskElapsed };

        const task = getRunningTask(data, routineId);
        if (task) {
            const name = task.text || getLabel('plugin.taskTimerUnnamedTask');
            const detail = el('span', DOM_CLASSES.TASK_TIMER_TASK);
            detail.appendChild(el('span', DOM_CLASSES.TASK_TIMER_TASK_NAME, name));
            const taskTime = timeElement(name, formatDuration(taskElapsed(data, routineId, task.taskId, at)));
            detail.appendChild(taskTime);
            readout.appendChild(detail);
            display.task = taskTime;
            display.taskId = task.taskId;
        } else if (!running && !todoMode) {
            readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_STATUS, getLabel('plugin.taskTimerPaused')));
        }
        if (running) {
            actions.appendChild(stripButton('stop', 'plugin.taskTimerStop', todoMode ? 'plugin.taskTimerStopTaskAria' : 'plugin.taskTimerStopAria'));
        } else if (!todoMode) {
            actions.appendChild(stripButton('resume', 'plugin.taskTimerResume', 'plugin.taskTimerResumeAria'));
        }
        actions.appendChild(historyStripButton());
    }

    /** The strip between cycles: the last cycle's time and History. */
    function fillStripLast(readout, actions, last) {
        // "Last cycle took 12:34": one sentence, the time in it marked as a time.
        const sentence = getLabel('plugin.taskTimerLastCycleTook', { vars: { time: '\u0000' } });
        const [before, after = ''] = sentence.split('\u0000');
        const label = el('span', DOM_CLASSES.TASK_TIMER_LABEL);
        label.append(before, el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration(last.elapsedMs)), after);
        readout.appendChild(label);
        actions.appendChild(historyStripButton());
    }

    /**
     * Draw the strip for a routine from the stored data. Returns the strip's
     * root (the same element every time), or null: the strip setting is off,
     * or this routine has nothing to show (never timed, no finished cycle; in
     * To-Do mode, no task in the list has a time).
     */
    function renderStrip({ routineId }) {
        if (unloaded) return null;
        const data = read();
        const run = currentRun(data);
        lookAtForeignRun(run);
        if (cycleTimePlace() !== CYCLE_TIME_PLACE.STRIP) {
            display = null;
            return null;
        }

        const asking = awaitingResume && !!run && run.routineId === routineId;
        const todoMode = inTodoMode(routineId);
        const open = todoMode ? hasTodoTiming(data, routineId) : hasOpenTiming(data, routineId);
        // A cycle of Timers only has no time to say "took" about.
        const last = open || todoMode ? null : listCycles(data, routineId).find(isTimedCycle) || null;
        if (!asking && !open && !last) {
            display = null;
            return null;
        }

        if (!strip) {
            strip = el('div', DOM_CLASSES.TASK_TIMER_STRIP);
            strip.setAttribute('role', 'group');
            strip.addEventListener('click', onStripClick);
        }
        strip.setAttribute('aria-label', getLabel('plugin.taskTimerStripAria'));
        // The History button is moved, not rebuilt, and moving a node drops
        // its focus like rebuilding does: note the focus first, give it back after.
        const focused = strip.contains(document.activeElement) ? document.activeElement.dataset.footerFocus : null;

        const running = !asking && (todoMode ? isTodoTaskRunning(data, routineId) : isCycleClockRunning(data, routineId));
        strip.classList.toggle(DOM_CLASSES.TASK_TIMER_STRIP_RUNNING, running);
        strip.classList.toggle(DOM_CLASSES.TASK_TIMER_STRIP_ASKING, asking);

        const icon = el('span', `${DOM_CLASSES.ICON} ${DOM_CLASSES.TASK_TIMER_ICON}`);
        icon.setAttribute('aria-hidden', 'true');
        icon.appendChild(createIconElement('clock'));

        const readout = el('div', DOM_CLASSES.TASK_TIMER_READOUT);
        const actions = el('div', DOM_CLASSES.TASK_TIMER_ACTIONS);
        display = null;
        stripButtons = {};

        if (asking) fillStripAsking(readout, actions, run);
        else if (open) fillStripOpen(readout, actions, { data, routineId, todoMode, running });
        else fillStripLast(readout, actions, last);

        strip.dataset.routineId = routineId;
        strip.replaceChildren(icon, readout, actions);
        if (focused) {
            // Stop and Resume take each other's place.
            const swapped = { stop: 'resume', resume: 'stop' }[focused];
            const next = stripButtons[focused] || (swapped && stripButtons[swapped]) || actions.firstElementChild;
            if (next) next.focus();
        }
        return strip;
    }

    /**
     * The cycle-complete card's phrase ("0:03 timed"): the time of the cycle
     * just completed, in the card's summary, where the strip would otherwise
     * sit under it in a style of its own. Only that cycle: a completion that
     * was not timed says nothing, rather than an older cycle's time.
     * @param {{routineId: string, cycleNumber: number}} ctx
     * @returns {string|null}
     */
    function describeCompletedCycle({ routineId, cycleNumber }) {
        if (unloaded || inTodoMode(routineId)) return null;
        const last = listCycles(read(), routineId)[0];
        if (!last || !isTimedCycle(last) || last.endReason !== END_REASON.CYCLE_COMPLETED || last.cycleNumber !== cycleNumber) return null;
        return getLabel('plugin.taskTimerCelebrationTime', { vars: { time: formatDuration(last.elapsedMs) } });
    }

    function onStripClick(event) {
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        if (!button || !strip || !strip.contains(button)) return;
        switch (button.dataset.timerAction) {
            case 'stop': enqueue(stopClock); break;
            case 'resume': {
                const routineId = strip.dataset.routineId;
                enqueue(() => resumeClock(routineId));
                break;
            }
            case 'keep': enqueue(keepRunning); break;
            case 'stop-at': enqueue(stopAtCheckpoint); break;
            case 'history': host.openHistoryTab(TASK_TIMER_HISTORY_TAB_ID); break;
            default: break;
        }
    }

    // ------------------------------------------------------------------
    // The Help window line (ui/helpLineRegistry.js)
    // ------------------------------------------------------------------

    /**
     * The line the Help window rests on: the cycle time and Stop while the
     * clock runs, the cycle time and Resume while the cycle is paused, the
     * To-Do Total and Stop while a To-Do task is timed, or the question about
     * an interrupted run. Returns the same element every time, or null when
     * there is nothing to show — no cycle in progress (in To-Do mode, no task
     * being timed), or the cycle time shows in the strip instead.
     */
    function renderLine({ routineId }) {
        if (unloaded) return null;
        const data = read();
        const run = currentRun(data);
        lookAtForeignRun(run);
        const asking = awaitingResume && !!run && run.routineId === routineId;
        const todoMode = inTodoMode(routineId);
        let kind = null;
        if (asking) kind = TIMER_LINE_KIND.ASKING;
        else if (todoMode) kind = isTodoTaskRunning(data, routineId) ? TIMER_LINE_KIND.TODO : null;
        else if (isCycleClockRunning(data, routineId)) kind = TIMER_LINE_KIND.RUNNING;
        else if (hasOpenTiming(data, routineId)) kind = TIMER_LINE_KIND.PAUSED;
        if (cycleTimePlace() !== CYCLE_TIME_PLACE.LINE || !kind) {
            lineDisplay = null;
            return null;
        }

        if (!line) {
            line = el('p', DOM_CLASSES.TASK_TIMER_LINE);
            line.addEventListener('click', onLineClick);
        }
        const paused = kind === TIMER_LINE_KIND.PAUSED;
        const labelKey = todoMode ? 'plugin.taskTimerTotal' : 'plugin.taskTimerCycleTime';
        const ariaKey = paused ? 'plugin.taskTimerResumeAria' : (todoMode ? 'plugin.taskTimerStopTaskAria' : 'plugin.taskTimerStopAria');
        // The words follow the routine's theme ("Cycle time", "Check-in
        // time"), so they are part of what the line shows: a theme switch
        // leaves kind and routine alone and must still redraw it (Dec 2026
        // review — the clock kept the old theme's word until a routine switch).
        const words = asking ? getLabel('plugin.taskTimerInterruptedLine') : `${getLabel(labelKey)}\n${getLabel(ariaKey)}`;
        // Redrawn only when what it shows changes: the tick rewrites the time,
        // and a button rebuilt under the user's finger would miss the tap.
        if (line.dataset.kind === kind && line.dataset.routineId === routineId && line.dataset.words === words
            && (asking || lineDisplay)) {
            if (lineDisplay) lineDisplay.cycle.textContent = formatDuration(lineDisplay.elapsed(data, routineId, now()));
            return line;
        }
        line.dataset.kind = kind;
        line.dataset.routineId = routineId;
        line.dataset.words = words;
        line.classList.toggle(DOM_CLASSES.TASK_TIMER_LINE_ASKING, asking);

        const icon = el('span', `${DOM_CLASSES.ICON} ${DOM_CLASSES.HELP_WINDOW_ICON}`);
        icon.setAttribute('aria-hidden', 'true');
        icon.appendChild(createIconElement('clock'));

        if (asking) {
            lineDisplay = null;
            // A sentence, laid out as text: the space after the icon is the gap (as in the status line).
            line.replaceChildren(icon, ' ', el('span', DOM_CLASSES.TASK_TIMER_MESSAGE, words));
            return line;
        }

        const elapsed = totalReader(routineId);
        const cycle = timeElement(getLabel(labelKey), formatDuration(elapsed(data, routineId, now())));
        lineDisplay = { routineId, cycle, elapsed };
        const button = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM}`,
            getLabel(paused ? 'plugin.taskTimerResume' : 'plugin.taskTimerStop'));
        button.type = 'button';
        button.dataset.timerAction = paused ? 'resume' : 'stop';
        button.setAttribute('aria-label', getLabel(ariaKey));
        const parts = [icon, el('span', DOM_CLASSES.TASK_TIMER_LABEL, getLabel(labelKey)), cycle];
        if (paused) parts.push(el('span', DOM_CLASSES.TASK_TIMER_STATUS, getLabel('plugin.taskTimerPaused')));
        parts.push(button);
        line.replaceChildren(...parts);
        return line;
    }

    /** A tap on the line itself: while it asks, the tap opens the question. */
    function onLineTap() {
        if (!awaitingResume) return false;
        askInterrupted();
        return true;
    }

    function onLineClick(event) {
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        if (!button || !line || !line.contains(button)) return;
        const action = button.dataset.timerAction;
        if (action !== 'stop' && action !== 'resume') return;
        // Stop and Resume take each other's place in the line; when the line
        // goes (a To-Do task stopped), the focus goes to the task that was
        // being timed.
        const hadFocus = document.activeElement === button;
        const run = currentRun();
        const taskId = run && run.task ? run.task.taskId : null;
        const routineId = line.dataset.routineId;
        const done = action === 'resume' ? enqueue(() => resumeClock(routineId)) : enqueue(stopClock);
        done.then(() => {
            if (!hadFocus) return;
            const next = line && line.isConnected ? line.querySelector('button') : null;
            if (next) {
                next.focus();
                return;
            }
            const row = taskId ? document.querySelector(DATA_SELECTORS.taskById(taskId)) : null;
            const name = row ? row.querySelector(DOM_SELECTORS.TASK_TEXT) : null;
            if (name) name.focus();
        });
    }

    // ------------------------------------------------------------------
    // The time on a task's row (task/taskNoteRegistry.js)
    // ------------------------------------------------------------------

    /**
     * A task's time in the cycle in progress, after its name: ticking while it
     * is the task being timed, and kept as its total for the rest of the
     * cycle. In To-Do mode, its To-Do time while it is in the list. Null for a
     * task that has not been timed.
     * @param {{taskId: string, routineId: string}} ctx
     * @param {HTMLElement|null} existing - The note already on that row
     * @returns {HTMLElement|null}
     */
    function renderNote({ taskId, routineId }, existing) {
        if (unloaded) return null;
        const data = read();
        // With the Stopwatch off in this routine its time is not shown (the
        // Timer's countdown is): a Timer-only routine still records the time.
        if (!isButtonShown(data, routineId, TIMER_BUTTON.STOPWATCH)) return null;
        const task = getRunningTask(data, routineId);
        const running = !!task && task.taskId === taskId;
        const elapsed = taskReader(routineId)(data, routineId, taskId, displayAt(data));
        if (!running && elapsed <= 0) return null;

        let note = existing;
        let time = note ? note.querySelector(`.${DOM_CLASSES.TASK_TIMER_TIME}`) : null;
        if (!note || !time) {
            note = el('span', DOM_CLASSES.TASK_TIMER_NOTE);
            const icon = el('span', DOM_CLASSES.ICON);
            icon.setAttribute('aria-hidden', 'true');
            icon.appendChild(createIconElement('clock'));
            time = timeElement(getLabel('plugin.taskTimerTaskTime'), '');
            note.append(icon, time);
        }
        // Its name follows the theme ("Time on this habit"), and the note is
        // kept across draws, so a theme switch renames it here.
        const name = getLabel('plugin.taskTimerTaskTime');
        if (time.getAttribute('aria-label') !== name) time.setAttribute('aria-label', name);
        const text = formatDuration(elapsed);
        if (time.textContent !== text) time.textContent = text;
        note.classList.toggle(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING, running && !awaitingResume);
        return note;
    }

    /**
     * A task's countdown under its name, when the routine shows the Timer:
     * the time left ("4:12"), past zero how far over ("+0:42"), and beside it
     * Edit timer at full length or Reset once it has started (running or
     * paused). On the Task panel (ctx.beside, the note beside its button) Set
     * timer is "Set". A checked-off task shows it only once started, so it can
     * be reset. Updated in place, so the button keeps focus when Reset turns
     * into Set; its click is onCountdownActionClick.
     * @param {{taskId: string, routineId: string, beside?: boolean}} ctx
     * @param {HTMLElement|null} existing
     * @returns {HTMLElement|null}
     */
    function renderCountdownNote(ctx, existing) {
        if (unloaded) return null;
        const data = read();
        const { taskId, routineId } = ctx;
        if (!isButtonShown(data, routineId, TIMER_BUTTON.COUNTDOWN)) return null;
        const task = taskOf(ctx);
        if (!task || !hasTimer(ctx)) return null;
        const started = isCountdownStarted(data, routineId, taskId);
        if (task.completed === true && !started) return null;

        const seconds = countdownSeconds(ctx);
        const remaining = getCountdownRemaining(data, routineId, taskId, seconds, displayAt(data));
        const over = remaining < 0;

        let note = existing;
        let time = note ? note.querySelector(`.${DOM_CLASSES.TASK_TIMER_TIME}`) : null;
        let play = note ? note.querySelector(`.${DOM_CLASSES.TASK_TIMER_COUNTDOWN_PLAY}`) : null;
        let button = note ? note.querySelector(`.${DOM_CLASSES.TASK_TIMER_COUNTDOWN_BTN}`) : null;
        if (!note || !time || !play || !button) {
            note = el('span', `${DOM_CLASSES.TASK_TIMER_NOTE} ${DOM_CLASSES.TASK_TIMER_COUNTDOWN}`);
            const icon = el('span', DOM_CLASSES.ICON);
            icon.setAttribute('aria-hidden', 'true');
            icon.appendChild(createIconElement('hourglass'));
            time = timeElement('', '');
            // Play / pause: an icon button, named by its aria-label.
            play = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_ICON} ${DOM_CLASSES.TASK_TIMER_COUNTDOWN_PLAY}`);
            play.type = 'button';
            play.dataset.taskTimerCountdown = COUNTDOWN_ACTION.TOGGLE;
            button = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM} ${DOM_CLASSES.BTN_COMPACT} ${DOM_CLASSES.TASK_TIMER_COUNTDOWN_BTN}`);
            button.type = 'button';
            note.append(icon, time, play, button);
        }
        const counting = isCountdownRunning(data, routineId, taskId);
        const playIcon = counting ? 'pause' : 'play';
        if (play.dataset.icon !== playIcon) {
            play.dataset.icon = playIcon;
            play.replaceChildren(createIconElement(playIcon));
        }
        const playLabel = getLabel(counting ? 'plugin.taskTimerCountdownPause' : 'plugin.taskTimerCountdownStart');
        if (play.getAttribute('aria-label') !== playLabel) {
            play.setAttribute('aria-label', playLabel);
            play.setAttribute('title', playLabel);
        }
        play.setAttribute('aria-pressed', String(counting));
        // Counting down, a part second shows as the whole one still to go, so
        // 0:00 comes exactly at zero; past it, the whole seconds over.
        const text = over ? `+${formatDuration(-remaining)}` : formatDuration(Math.ceil(remaining / 1000) * 1000);
        time = countdownTime(time, !started);
        const name = started
            ? getLabel(over ? 'plugin.taskTimerCountdownOver' : 'plugin.taskTimerCountdownLeft')
            : getLabel('plugin.taskTimerEditTimerAria', { vars: { time: text } });
        if (time.getAttribute('aria-label') !== name) time.setAttribute('aria-label', name);
        if (time.textContent !== text) time.textContent = text;

        resetButtonState(button, play, started, seconds);
        note.classList.toggle(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING, counting);
        note.classList.toggle(DOM_CLASSES.TASK_TIMER_COUNTDOWN_OVER, over);
        return note;
    }

    /**
     * The countdown's time. Before the Timer starts it is the control that
     * edits it (the owner's call, Dec 2026: tap the 5:00 rather than an
     * Edit timer button), a button with the Set action and a dotted
     * underline (task-timer.css); once started, plain text again, a timer
     * (its length cannot change mid-run: History keeps the length it started
     * at). Swapped in place when that changes.
     * @param {HTMLElement} time - The element drawn now
     * @param {boolean} editable
     * @returns {HTMLElement} The element to draw into
     */
    function countdownTime(time, editable) {
        if ((time.tagName === 'BUTTON') === editable) return time;
        let next;
        if (editable) {
            next = el('button', `${DOM_CLASSES.TASK_TIMER_TIME} ${DOM_CLASSES.TASK_TIMER_COUNTDOWN_EDIT}`);
            next.type = 'button';
            next.dataset.taskTimerCountdown = COUNTDOWN_ACTION.SET;
            next.setAttribute('title', getLabel('plugin.taskTimerEditTimer'));
        } else {
            next = timeElement('', '');
        }
        time.replaceWith(next);
        return next;
    }

    /**
     * The note's second button, Reset: shown only once the Timer has started
     * (before then the time itself edits it). When a reset hides it while it
     * holds the keyboard focus, the focus goes to the play button beside it.
     */
    function resetButtonState(button, play, started, seconds) {
        const hadFocus = typeof document !== 'undefined' && document.activeElement === button;
        if (button.dataset.taskTimerCountdown !== COUNTDOWN_ACTION.RESET) button.dataset.taskTimerCountdown = COUNTDOWN_ACTION.RESET;
        const label = getLabel('plugin.taskTimerReset');
        if (button.textContent !== label) button.textContent = label;
        const aria = getLabel('plugin.taskTimerResetAria', { vars: { time: formatDuration(seconds * 1000) } });
        if (button.getAttribute('aria-label') !== aria) {
            button.setAttribute('aria-label', aria);
            button.setAttribute('title', aria);
        }
        button.classList.toggle(DOM_CLASSES.HIDDEN, !started);
        if (!started && hadFocus) play.focus({ preventScroll: true });
    }

    // ------------------------------------------------------------------
    // The Times tab in the History modal
    // ------------------------------------------------------------------

    function sectionTitle(labelKey) {
        return el('h3', DOM_CLASSES.TASK_TIMER_HISTORY_SECTION, getLabel(labelKey));
    }

    /**
     * How a Timer went, for History: "Timer 5:00 · 1:12 left", or past its
     * length "Timer 5:00 · 0:42 over" (taskTimerModel countdownResults).
     * @param {{lengthS: number, spentMs: number}|null} result
     * @returns {HTMLElement|null}
     */
    function timerResult(result) {
        if (!result || !Number.isFinite(result.lengthS) || !Number.isFinite(result.spentMs)) return null;
        const leftMs = result.lengthS * 1000 - result.spentMs;
        const vars = { length: formatDuration(result.lengthS * 1000), time: formatDuration(Math.abs(leftMs)) };
        const line = el('span', DOM_CLASSES.TASK_TIMER_TASK_COUNTDOWN);
        line.append(historyIcon('hourglass'),
            getLabel(leftMs < 0 ? 'plugin.taskTimerResultOver' : 'plugin.taskTimerResultLeft', { vars }));
        return line;
    }

    /**
     * Which clock a History time is from (Dec 2026, the owner's call: the
     * two must read apart): the row's own icons, a clock for the Stopwatch,
     * an hourglass for the Timer. Decoration only: the words beside them
     * already name the part ("Stopwatch paused", "Timer 5:00 · …").
     */
    function historyIcon(name) {
        const icon = el('span', `${DOM_CLASSES.ICON} ${DOM_CLASSES.TASK_TIMER_HISTORY_ICON}`);
        icon.setAttribute('aria-hidden', 'true');
        icon.appendChild(createIconElement(name));
        return icon;
    }

    /** A Stopwatch time in History: the clock icon, then the time. */
    function stopwatchTime(ms) {
        const time = el('span', DOM_CLASSES.TASK_TIMER_HISTORY_TIME);
        time.append(historyIcon('clock'), el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration(ms)));
        return time;
    }

    /**
     * One task in an opened cycle: its name, why its timing ended, its
     * time, and on a line of its own how its Timer went, if it had one — none for a task the
     * Stopwatch did not time (`elapsedMs` null), drawn as untimed.
     */
    function taskRow(text, reason, elapsedMs, timer) {
        const item = el('li', elapsedMs === null ? `${DOM_CLASSES.TASK_TIMER_TASK_ROW} ${DOM_CLASSES.TASK_TIMER_TASK_UNTIMED}` : DOM_CLASSES.TASK_TIMER_TASK_ROW);
        const name = el('span', DOM_CLASSES.TASK_TIMER_TASK_NAME, text || getLabel('plugin.taskTimerUnnamedTask'));
        item.append(name, el('span', DOM_CLASSES.TASK_TIMER_TASK_REASON, reason));
        if (elapsedMs !== null) item.appendChild(stopwatchTime(elapsedMs));
        const result = timerResult(timer);
        if (result) item.appendChild(result);
        return item;
    }

    /** A record's Timer results ({ [taskId]: result }), or none. */
    const timersOf = (record) => (record && record.timers && typeof record.timers === 'object' ? record.timers : {});
    const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

    /**
     * The To-Do section's title with an ⓘ (the shared .info-btn, as Stats'
     * "what counts toward badges"): a tap shows, under the title, what Time
     * on your list (the Help window's and the strip's To-Do time) counts and
     * what clearing does to it. A hint the user opens, not a paragraph always
     * there (the owner's call, Dec 2026).
     * @returns {HTMLElement[]} The title, then the note
     */
    function todoSectionHead() {
        const title = sectionTitle('plugin.taskTimerTodoSection');
        const label = getLabel('plugin.taskTimerTodoInfoAria');
        const info = el('button', DOM_CLASSES.INFO_BTN);
        info.type = 'button';
        info.dataset.timerAction = 'todo-info';
        info.setAttribute('aria-label', label);
        info.title = label;
        info.setAttribute('aria-expanded', String(todoInfoOpen));
        info.setAttribute('aria-controls', DOM_IDS.TASK_TIMER_TODO_INFO);
        const icon = el('span', DOM_CLASSES.ICON);
        icon.setAttribute('aria-hidden', 'true');
        icon.appendChild(createIconElement('info-circle'));
        info.appendChild(icon);
        title.appendChild(info);
        const note = el('p', DOM_CLASSES.TASK_TIMER_HISTORY_NOTE, getLabel('plugin.taskTimerTodoExplain'));
        note.id = DOM_IDS.TASK_TIMER_TODO_INFO;
        note.hidden = !todoInfoOpen;
        return [title, note];
    }

    /**
     * The To-Do section: the tasks still in the list that have a time, then
     * the tasks that left it, newest first.
     */
    function todoList(data, routineId, at, shown) {
        const list = el('ul', `${DOM_CLASSES.TASK_TIMER_TASK_LIST} ${DOM_CLASSES.TASK_TIMER_TODO_LIST}`);
        // elapsedMs null: no Stopwatch time (a Timer filed alone), so no time.
        const row = (text, when, note, elapsedMs, timer = null) => {
            const item = el('li', DOM_CLASSES.TASK_TIMER_TASK_ROW);
            const name = el('span', DOM_CLASSES.TASK_TIMER_TASK_NAME, text || getLabel('plugin.taskTimerUnnamedTask'));
            if (when) name.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_WHEN, when));
            item.append(name, el('span', DOM_CLASSES.TASK_TIMER_TASK_REASON, note));
            if (elapsedMs !== null) item.appendChild(stopwatchTime(elapsedMs));
            const result = timerResult(timer);
            if (result) item.appendChild(result);
            list.appendChild(item);
        };
        const live = countdownResults(data, routineId, at);
        const todo = data && data.todo && typeof data.todo === 'object'
            && Object.prototype.hasOwnProperty.call(data.todo, routineId) ? data.todo[routineId] : null;
        const inList = summarizeTasks(todo || {});
        const runningTask = isTodoTaskRunning(data, routineId) ? getRunningTask(data, routineId) : null;
        if (runningTask && !inList.some(r => r.taskId === runningTask.taskId)) {
            inList.push({ taskId: runningTask.taskId, text: runningTask.text, elapsedMs: 0 });
        }
        for (const entry of inList) {
            row(entry.text, '', getLabel('plugin.taskTimerInList'), getTodoTaskElapsed(data, routineId, entry.taskId, at),
                own(live, entry.taskId) ? live[entry.taskId] : null);
        }
        for (const record of listTodoDone(data, routineId).slice(0, shown)) {
            row(record.text, formatWhen(record.closedAt), reasonLabel(record.endReason),
                record.timersOnly === true ? null : record.elapsedMs, record.timer || null);
        }
        return list;
    }

    function cycleEntry({ title, when, elapsedMs, note, record, isOpen, canClear }) {
        const details = el('details', DOM_CLASSES.TASK_TIMER_CYCLE);
        // Keyed by when the cycle started, which it keeps once it finishes, so
        // a refill can put back what the user opened or closed.
        details.dataset.cycleStart = String(record.startedAt);
        if (isOpen) details.open = true;
        const summary = el('summary', DOM_CLASSES.TASK_TIMER_CYCLE_SUMMARY);
        const heading = el('span', DOM_CLASSES.TASK_TIMER_CYCLE_HEADING);
        heading.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_TITLE, title));
        heading.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_WHEN, when));
        // Timing coverage (Dec 2026): a cycle whose tasks were not all timed
        // says so, so a half-timed run does not read as a fast one. Only for
        // cycles that recorded the tasks they did (cycleCoverage).
        const coverage = cycleCoverage(record);
        if (coverage && coverage.untimed.length > 0) {
            heading.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_COVERAGE, getLabel('plugin.taskTimerCoverage', {
                vars: { timed: coverage.timed, total: coverage.total, noun: getLabel('noun.task', { count: coverage.total }) }
            })));
        }
        summary.appendChild(heading);
        const total = el('span', DOM_CLASSES.TASK_TIMER_CYCLE_TOTAL);
        // A cycle of Timers only has no time of its own (record.timersOnly).
        if (record.timersOnly === true) total.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_NOTE, getLabel('plugin.taskTimerTimersOnly')));
        else total.appendChild(stopwatchTime(elapsedMs));
        if (note) total.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_NOTE, note));
        summary.appendChild(total);
        details.appendChild(summary);

        const rows = summarizeTasks(record);
        const untimed = coverage ? coverage.untimed : [];
        const timers = timersOf(record);
        // Timers on tasks the Stopwatch did not time and the cycle's list does
        // not name: their own rows, so every Timer's result is shown.
        const shownIds = new Set([...rows.map(r => r.taskId), ...untimed.map(t => t.taskId)]);
        const timerOnly = Object.keys(timers).filter(id => !shownIds.has(id) && !!timers[id] && typeof timers[id] === 'object');
        if (rows.length === 0 && untimed.length === 0 && timerOnly.length === 0) {
            details.appendChild(el('p', DOM_CLASSES.TASK_TIMER_CYCLE_EMPTY, getLabel('plugin.taskTimerNoTaskTimes')));
        } else {
            const list = el('ul', DOM_CLASSES.TASK_TIMER_TASK_LIST);
            const timerOf = (taskId) => (own(timers, taskId) ? timers[taskId] : null);
            for (const row of rows) {
                list.appendChild(taskRow(row.text, reasonLabel(row.endReason), row.elapsedMs, timerOf(row.taskId)));
            }
            // The tasks the cycle did without the Stopwatch: named, with no time.
            for (const task of untimed) {
                list.appendChild(taskRow(task.text, getLabel('plugin.taskTimerNotTimed'), null, timerOf(task.taskId)));
            }
            for (const taskId of timerOnly) {
                list.appendChild(taskRow(timers[taskId].text, getLabel('plugin.taskTimerNotTimed'), null, timers[taskId]));
            }
            details.appendChild(list);
        }
        if (canClear) {
            const clear = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM} ${DOM_CLASSES.TASK_TIMER_CLEAR_CYCLE}`,
                getLabel('plugin.taskTimerClearCycle'));
            clear.type = 'button';
            clear.dataset.timerAction = 'clear-cycle';
            details.appendChild(clear);
        }
        return details;
    }

    /** The open cycle's timing as a record summarizeTasks can read, the running task included. */
    function openRecord(data, routineId, at) {
        const open = data && data.open && typeof data.open === 'object'
            && Object.prototype.hasOwnProperty.call(data.open, routineId) ? data.open[routineId] : null;
        const segments = open && Array.isArray(open.segments) ? open.segments.slice() : [];
        const tasks = { ...(open && open.tasks && typeof open.tasks === 'object' ? open.tasks : {}) };
        const task = getRunningTask(data, routineId);
        if (task) {
            segments.push({
                taskId: task.taskId, startedAt: task.startedAt,
                elapsedMs: Math.min(Math.max(0, at - task.startedAt), LIMITS.TASK_TIMER_MAX_SEGMENT_MS), endReason: ''
            });
            tasks[task.taskId] = task.text || '';
        }
        const run = currentRun(data);
        return { startedAt: open ? open.startedAt : (run ? run.startedAt : at), segments, tasks, timers: countdownResults(data, routineId, at) };
    }

    /** True when a routine has anything for the Times tab: a cycle being timed, a finished one, or To-Do times. */
    function hasHistory({ routineId }) {
        const data = read();
        return hasOpenTiming(data, routineId) || listCycles(data, routineId).length > 0
            || hasTodoTiming(data, routineId) || listTodoDone(data, routineId).length > 0;
    }

    function fillHistory() {
        if (!historyRoot) return;
        const routineId = historyRoot.dataset.routineId;
        const data = read();
        const { list: body, older, remove, hint } = historyParts;
        // Every checkpoint save redraws the tab while a timer runs (once a
        // minute). Rebuilt with the defaults, an entry the user had opened
        // snapped shut under them, and the shorter list pulled the panel's
        // scroll position back with it.
        const userOpen = new Map();
        for (const child of body.children) {
            if (child.dataset.cycleStart !== undefined) userOpen.set(child.dataset.cycleStart, child.open);
        }
        const isOpen = (record, byDefault) => {
            const key = String(record.startedAt);
            return userOpen.has(key) ? userOpen.get(key) : byDefault;
        };

        const at = displayAt(data);
        const cycleEntries = [];
        if (hasOpenTiming(data, routineId)) {
            const record = openRecord(data, routineId, at);
            cycleEntries.push(cycleEntry({
                title: getLabel('plugin.taskTimerThisCycle'),
                when: formatWhen(record.startedAt),
                elapsedMs: getCycleElapsed(data, routineId, at),
                note: getLabel(isCycleClockRunning(data, routineId) ? 'plugin.taskTimerInProgress' : 'plugin.taskTimerPaused'),
                record, isOpen: isOpen(record, true), canClear: true
            }));
        }
        const cycles = listCycles(data, routineId);
        for (const record of cycles.slice(0, historyShown)) {
            cycleEntries.push(cycleEntry({
                title: Number.isInteger(record.cycleNumber)
                    ? getLabel('plugin.taskTimerCycleNumber', { vars: { number: record.cycleNumber } })
                    : getLabel('plugin.taskTimerUntitledCycle'),
                when: formatWhen(record.startedAt),
                elapsedMs: record.elapsedMs,
                note: reasonLabel(record.endReason),
                record, isOpen: isOpen(record, false)
            }));
        }

        // The To-Do section appears only once a task has To-Do time; with it,
        // both sections are titled, and the open routine's mode goes first.
        const todoDone = listTodoDone(data, routineId);
        const hasTodo = hasTodoTiming(data, routineId) || todoDone.length > 0;
        const entries = [];
        if (hasTodo) {
            const todoSection = [...todoSectionHead(), todoList(data, routineId, at, historyShown)];
            const cycleSection = cycleEntries.length > 0 ? [sectionTitle('plugin.taskTimerCyclesSection'), ...cycleEntries] : [];
            if (inTodoMode(routineId)) entries.push(...todoSection, ...cycleSection);
            else entries.push(...cycleSection, ...todoSection);
        } else {
            entries.push(...cycleEntries);
        }
        if (entries.length === 0) entries.push(el('p', DOM_CLASSES.TASK_TIMER_HISTORY_EMPTY, getLabel('plugin.taskTimerHistoryEmpty')));
        body.replaceChildren(...entries);
        // The hint only while there is a cycle to open; its words follow the theme and the device.
        hint.textContent = getLabel('plugin.taskTimerHistoryHint');
        hint.hidden = cycleEntries.length === 0;
        older.hidden = cycles.length <= historyShown && todoDone.length <= historyShown;
        remove.disabled = cycles.length === 0 && todoDone.length === 0;
    }

    function onHistoryClick(event) {
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        if (!button || !historyRoot || !historyRoot.contains(button)) return;
        switch (button.dataset.timerAction) {
            case 'older':
                historyShown += LIMITS.TASK_TIMER_HISTORY_PAGE;
                fillHistory();
                break;
            case 'delete': removeHistory(historyRoot.dataset.routineId); break;
            case 'clear-cycle': clearCycle(historyRoot.dataset.routineId); break;
            case 'todo-info': {
                todoInfoOpen = !todoInfoOpen;
                const note = historyRoot.querySelector(`#${DOM_IDS.TASK_TIMER_TODO_INFO}`);
                if (note) note.hidden = !todoInfoOpen;
                button.setAttribute('aria-expanded', String(todoInfoOpen));
                break;
            }
            default: break;
        }
    }

    /**
     * The Times tab's content for a routine (historyTabRegistry.js): the same
     * element every time, filled from the stored data. Opened afresh, the list
     * starts from its defaults: this cycle expanded, finished ones closed, the
     * first page. On a redraw it keeps what the user expanded and paged to.
     * @param {Object} ctx
     * @param {string} ctx.routineId
     * @param {boolean} ctx.isRefresh - False when the tab was just opened
     * @returns {HTMLElement|null}
     */
    function renderHistoryTab({ routineId, isRefresh }) {
        if (unloaded) return null;
        if (!historyRoot) {
            historyRoot = el('div', DOM_CLASSES.TASK_TIMER_HISTORY);
            const hint = el('p', DOM_CLASSES.TASK_TIMER_HISTORY_HINT);
            const list = el('div', DOM_CLASSES.TASK_TIMER_HISTORY_LIST);
            const tools = el('div', DOM_CLASSES.TASK_TIMER_HISTORY_TOOLS);
            const older = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM}`);
            older.type = 'button';
            older.dataset.timerAction = 'older';
            const remove = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_DANGER} ${DOM_CLASSES.BTN_SM}`);
            remove.type = 'button';
            remove.dataset.timerAction = 'delete';
            tools.append(older, remove);
            historyRoot.append(hint, list, tools);
            historyRoot.addEventListener('click', onHistoryClick);
            historyParts = { list, older, remove, hint };
        }
        if (!isRefresh || historyRoot.dataset.routineId !== routineId) {
            historyShown = LIMITS.TASK_TIMER_HISTORY_PAGE;
            historyParts.list.replaceChildren();
        }
        historyRoot.dataset.routineId = routineId;
        historyParts.older.textContent = getLabel('plugin.taskTimerShowOlder');
        historyParts.remove.textContent = getLabel('plugin.taskTimerDeleteHistory');
        fillHistory();
        return historyRoot;
    }

    // ------------------------------------------------------------------
    // Lifecycle
    // ------------------------------------------------------------------

    function refreshUI() {
        if (unloaded) return;
        host.refreshTaskOption(TASK_TIMER_OPTION_ID);
        host.refreshTaskOption(TASK_TIMER_COUNTDOWN_OPTION_ID);
        host.refreshTaskNote(TASK_TIMER_NOTE_ID);
        host.refreshTaskNote(TASK_TIMER_COUNTDOWN_NOTE_ID);
        host.refreshRoutineFooters();
        host.refreshHelpLine();
        syncTimers();
        host.refreshHistoryTab(TASK_TIMER_HISTORY_TAB_ID);
        syncSystemNotice();
    }

    /**
     * A task button's per-routine choice (Customize Task Buttons): read from
     * the timer's own data, written through the same queue as everything else.
     * @returns {Object} the registry's `choice`
     */
    function buttonChoice(button, nameKey, descriptionKey, icon) {
        return {
            nameKey,
            descriptionKey,
            icon,
            defaultShown: isButtonShown(null, '', button),
            isShown: (routineId) => isButtonShown(read(), routineId, button),
            setShown: (routineId, shown) => enqueue(async () => {
                await mutate(data => setButtonShown(data, routineId, button, shown), { adopt: false });
                return isButtonShown(read(), routineId, button) === (shown === true);
            })
        };
    }

    async function load() {
        const stored = host.getDataVersion();
        if (stored !== null && stored < TIMER_DATA_VERSION) {
            await host.migrateData(TIMER_DATA_VERSION, migrateTimerData);
        }

        host.registerTaskOption({
            id: TASK_TIMER_OPTION_ID,
            // A plain play / pause again (Dec 2026): its clock mark told it from
            // the Timer's play, and the Timer's play is on its countdown now.
            // The Task panel draws it as its icons: a clock, then a smaller
            // play (the two-icon standard), not "Start stopwatch" (the
            // owner's call, Dec 2026); running, the time and a round pause.
            panelIconOnly: true,
            panelMarkIcon: 'clock',
            icon: (ctx) => (isTaskRunning(ctx) ? 'pause' : 'play'),
            labelKey: (ctx) => (isTaskRunning(ctx) ? 'plugin.taskTimerPause' : 'plugin.taskTimerStart'),
            isPressed: (ctx) => isTaskRunning(ctx),
            // The Task panel draws the time beside this button, which is then an icon.
            noteId: TASK_TIMER_NOTE_ID,
            onClick: (ctx) => pressTaskButton(ctx),
            // The Stopwatch: one of the timer's buttons, chosen per routine.
            choice: buttonChoice(TIMER_BUTTON.STOPWATCH, 'plugin.taskTimerStopwatch', 'plugin.taskTimerStopwatchDescription', 'clock')
        });
        // The Timer: the hourglass gives a task its countdown or takes it off;
        // the countdown (its note) has its own play / pause and Edit timer
        // (taskTimerModel THE COUNTDOWN). On the Task panel the button goes
        // while the countdown shows (noteHidesButton).
        host.registerTaskOption({
            id: TASK_TIMER_COUNTDOWN_OPTION_ID,
            icon: 'hourglass',
            labelKey: (ctx) => (hasTimer(ctx) ? 'plugin.taskTimerRemoveTimer' : 'plugin.taskTimerAddTimer'),
            isPressed: (ctx) => hasTimer(ctx),
            noteId: TASK_TIMER_COUNTDOWN_NOTE_ID,
            noteHidesButton: true,
            // On the Task panel a round hourglass, not "Add timer".
            panelIconOnly: true,
            // Not through the queue itself: it asks (a dialog the queue must not
            // wait on) and its Reset is queued (resetCountdownOf).
            onClick: (ctx) => toggleTimerOnTask(ctx),
            choice: buttonChoice(TIMER_BUTTON.COUNTDOWN, 'plugin.taskTimerTimer', 'plugin.taskTimerTimerDescription', 'hourglass')
        });
        host.registerTaskNote({ id: TASK_TIMER_NOTE_ID, render: renderNote });
        host.registerTaskNote({ id: TASK_TIMER_COUNTDOWN_NOTE_ID, render: renderCountdownNote });
        host.registerRoutineFooter({ id: TASK_TIMER_FOOTER_ID, render: renderStrip, celebrationLine: describeCompletedCycle });
        host.registerHelpLine({
            id: TASK_TIMER_LINE_ID,
            render: renderLine,
            onTap: onLineTap,
            tapLabelKey: () => (awaitingResume ? 'plugin.taskTimerInterruptedAction' : null)
        });
        host.registerIntro({ slides: taskTimerIntroSlides(() => host.getState()) });
        host.registerResetOption({
            id: TASK_TIMER_RESET_ID,
            icon: 'clock',
            labelKey: 'plugin.taskTimerClearAll',
            descriptionKey: 'plugin.taskTimerClearAllDesc',
            confirmTitleKey: 'plugin.taskTimerClearAllTitle',
            confirmMessageKey: 'plugin.taskTimerClearAllMessage',
            confirmTextKey: 'plugin.taskTimerClearConfirm',
            doneKey: 'plugin.taskTimerClearedAll',
            run: clearEverything
        });
        host.registerHistoryTab({
            id: TASK_TIMER_HISTORY_TAB_ID,
            icon: 'clock',
            labelKey: 'plugin.taskTimerTab',
            hasContent: hasHistory,
            render: renderHistoryTab
        });

        document.addEventListener('visibilitychange', onVisibilityChange);
        document.addEventListener('click', onCountdownActionClick);
        window.addEventListener('pagehide', onPageHide);
        host.addDisposer(teardown);

        reconcile();
        refreshUI();
        tellAboutStopwatch();
    }

    /**
     * Once, to someone who had the timer before 1.1.0 (its data says so):
     * the button they knew is now the Stopwatch, and there is a Timer. Someone
     * adding it now is stamped 1.1.0 by the add and is never told.
     */
    function tellAboutStopwatch() {
        const stored = host.getLastUsedVersion();
        if (typeof stored !== 'string' || !isOlderVersion(stored, STOPWATCH_SINCE) || hasSeenStopwatchNote(read())) return;
        enqueue(async () => {
            if (await mutate(data => markStopwatchNoteSeen(data), { adopt: false })) {
                host.notify(getLabel('plugin.taskTimerStopwatchNote'), 'info', UI_TIMEOUTS.TASK_TIMER_STOPWATCH_NOTE);
            }
        });
    }

    /** Everything that must go even if unload() failed halfway. Safe to run twice. */
    function teardown() {
        unloaded = true;
        if (tickId !== null) clearInterval(tickId);
        if (checkpointId !== null) clearInterval(checkpointId);
        tickId = null;
        checkpointId = null;
        document.removeEventListener('visibilitychange', onVisibilityChange);
        document.removeEventListener('click', onCountdownActionClick);
        window.removeEventListener('pagehide', onPageHide);
        if (strip) strip.removeEventListener('click', onStripClick);
        if (historyRoot) historyRoot.removeEventListener('click', onHistoryClick);
        if (line) line.removeEventListener('click', onLineClick);
        line = null;
        lineDisplay = null;
        strip = null;
        display = null;
        stripButtons = {};
        historyButton = null;
        historyRoot = null;
        historyParts = null;
        pendingEvents = [];
    }

    /**
     * The plugin is being turned off. A run in progress is closed and saved
     * first (`plugin_disabled`) — at its last checkpoint when it is one the
     * user was still being asked about. A Timer counting is paused: it would
     * count on unseen, and ding the moment the plugin came back.
     */
    async function unload() {
        await enqueue(async () => {
            const counting = getRunningCountdown(read());
            if (counting) await mutate(data => pauseCountdown(data, { ...counting, now: now() }));
            if (!currentRun()) return;
            if (awaitingResume || currentRun().startedAt !== ownedRun) {
                await mutate(data => closeInterrupted(data));
            } else {
                await mutate(data => stopRoutine(data, { now: now(), reason: END_REASON.PLUGIN_DISABLED }));
            }
        });
        teardown();
    }

    return Object.freeze({
        load, unload, handleEvent,
        toggleTask: (ctx) => pressTaskButton(ctx),
        /** The Timer's button, its Reset, and Edit timer (the dialog). */
        toggleCountdown: (ctx) => pressTaskButton(ctx, { countdown: true }),
        resetCountdown: (ctx) => resetCountdownOf(ctx),
        setCountdown: (ctx) => setCountdownOf(ctx),
        stopClock: () => enqueue(stopClock),
        resumeClock: (routineId) => enqueue(() => resumeClock(routineId)),
        clearCycle,
        clearEverything,
        keepRunning: () => enqueue(keepRunning),
        stopAtCheckpoint: () => enqueue(stopAtCheckpoint),
        askInterrupted,
        cycleTimePlace,
        /** Resolves when everything queued so far has run. For tests. */
        settled: () => chain,
        /** One tick of the display clock, and when the system notice is due (null: none). For tests. */
        tick: () => tick(),
        noticeDueAt: () => noticeAt,
        isAwaitingResume: () => awaitingResume
    });
}

/** One timer per host: a plugin is enabled once at a time. */
const timers = new WeakMap();

export const taskTimerPlugin = Object.freeze({
    id: TASK_TIMER_ID,

    /**
     * The introduction, for showing before the timer is added: nothing is
     * registered or started (pluginController.previewIntro).
     * @param {Function} getState - Returns the app state now
     * @returns {{slides: Array<Object>}}
     */
    describeIntro(getState) {
        return { slides: taskTimerIntroSlides(getState) };
    },

    async onLoad(host) {
        const timer = createTaskTimer(host);
        timers.set(host, timer);
        await timer.load();
    },

    async onUnload(host) {
        const timer = timers.get(host);
        timers.delete(host);
        if (timer) await timer.unload();
    },

    onEvent(event, host) {
        const timer = timers.get(host);
        if (timer) timer.handleEvent(event);
    }
});

/**
 * Module loader entry point (moduleManifests.js `taskTimerPlugin`). Returns
 * the definition; pluginController registers and enables it.
 * @returns {Object}
 */
export function initTaskTimerPlugin() {
    return taskTimerPlugin;
}
