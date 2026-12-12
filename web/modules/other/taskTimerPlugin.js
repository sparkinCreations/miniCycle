/**
 * Task Timer — the first catalog plugin (pluginCatalog.js).
 *
 * Adds a Play/Pause button to each task, a strip at the bottom of the routine
 * card and a Times tab in the History modal, in the routines the user turned
 * it on for. Pressing Play on a task starts that task's timer and the
 * routine's cycle clock; the strip shows the cycle time, stops the clock and
 * opens History on the Times tab, which lists each cycle's time.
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
 *   the strip asks, and until the user answers nothing is counted or lost.
 *
 * A plain definition object, not a subclass: it is loaded through the module
 * loader under a `?v=` URL and must not import basicPluginSystem.js (see
 * PluginManager.definePlugin). Everything it may touch arrives as `host`.
 *
 * @module other/taskTimerPlugin
 */

import { DOM_CLASSES, INTERVALS, LIMITS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createIconElement } from '../utils/icons.js';
import { getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import {
    TIMER_DATA_VERSION, END_REASON,
    ensureTimerData, migrateTimerData,
    startTask, pauseTask, stopRoutine, closeInterrupted, checkpoint, deleteHistory, applyEvents,
    getCycleElapsed, getTaskElapsed, getRunningTask, isRoutineRunning, hasOpenTiming,
    listCycles, summarizeTasks, formatDuration
} from './taskTimerModel.js';

export const TASK_TIMER_ID = 'taskTimer';
export const TASK_TIMER_OPTION_ID = 'taskTimer.playPause';
export const TASK_TIMER_FOOTER_ID = 'taskTimer.strip';
export const TASK_TIMER_HISTORY_TAB_ID = 'taskTimer.times';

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
    [END_REASON.INTERRUPTED]: 'plugin.taskTimerReasonInterrupted'
});

const reasonLabel = (reason) => (Object.prototype.hasOwnProperty.call(REASON_LABELS, reason) ? getLabel(REASON_LABELS[reason]) : '');

/** Create an element with a class and, optionally, text (always as text, never HTML). */
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function formatWhen(timestamp) {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
}

function formatClock(timestamp) {
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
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
    /** Elements the tick rewrites: { routineId, cycle, task, taskId }. */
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
     * timer shown there, the strip asks the user. Anywhere else there is
     * nobody to ask and time away from a routine never counts, so the run is
     * closed at its last checkpoint.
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
            && host.isShownInRoutine(run.routineId);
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

    /** The task button: start this task, or pause it when it is the one running. */
    async function toggleTask({ taskId, routineId }) {
        if (unloaded) return;
        const wasRunningHere = isTaskRunning({ taskId, routineId });

        // Anything but "Keep running" answers the question the other way.
        if (awaitingResume) {
            await mutate(data => closeInterrupted(data));
            if (wasRunningHere) return;
        } else if (wasRunningHere) {
            await mutate(data => pauseTask(data, { now: now() }));
            return;
        }

        const routine = getRoutine(host.getState(), routineId);
        const task = routine && Array.isArray(routine.tasks) ? routine.tasks.find(t => t && t.id === taskId) : null;
        if (!task) return;
        if (task.completed === true) {
            host.notify(getLabel('plugin.taskTimerTaskDone'), 'info');
            return;
        }
        await mutate(data => startTask(data, { routineId, taskId, text: typeof task.text === 'string' ? task.text : '', now: now() }));
    }

    /** The strip's Stop: close the task and the routine clock. The cycle's time is kept. */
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

    async function drainEvents() {
        const batch = pendingEvents.splice(0);
        if (unloaded || batch.length === 0) return;
        const wasRunning = !!currentRun() && !awaitingResume;
        const changed = await mutate(data => applyEvents(data, batch, now()));
        if (changed && wasRunning && !currentRun() && batch.some(e => e.type === 'routineSwitched' && e.source !== 'external')) {
            host.notify(getLabel('plugin.taskTimerStoppedOnSwitch'), 'info');
        }
        // A routine switch redraws the task list before this ran; draw the
        // strip for the routine now open even when nothing was written.
        if (!changed) refreshUI();
    }

    // ------------------------------------------------------------------
    // Timers (display and checkpoints)
    // ------------------------------------------------------------------

    function tick() {
        if (!display || document.hidden) return;
        const data = read();
        const at = awaitingResume && currentRun(data) ? currentRun(data).checkpointAt : now();
        if (display.cycle && display.cycle.isConnected) {
            display.cycle.textContent = formatDuration(getCycleElapsed(data, display.routineId, at));
        }
        if (display.task && display.task.isConnected && display.taskId) {
            display.task.textContent = formatDuration(getTaskElapsed(data, display.routineId, display.taskId, at));
        }
    }

    function saveCheckpoint(immediate) {
        const run = currentRun();
        if (unloaded || !run || run.startedAt !== ownedRun) return;
        enqueue(() => mutate(data => checkpoint(data, now()), { adopt: false, immediate }));
    }

    /** Run the intervals only while this page owns a run. */
    function syncTimers() {
        const run = currentRun();
        const active = !unloaded && !!run && run.startedAt === ownedRun;
        if (active && tickId === null) tickId = setInterval(tick, INTERVALS.TASK_TIMER_TICK);
        if (!active && tickId !== null) {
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
     * Draw the strip for a routine from the stored data. Returns the strip's
     * root (the same element every time), or null when this routine has
     * nothing to show: never timed, and no finished cycle.
     */
    function renderStrip({ routineId }) {
        if (unloaded) return null;
        const data = read();
        const run = currentRun(data);

        // A run this page does not own and has not looked at yet.
        if (run && run.startedAt !== ownedRun && !awaitingResume) enqueue(reconcile);

        const asking = awaitingResume && !!run && run.routineId === routineId;
        const open = hasOpenTiming(data, routineId);
        const last = open ? null : listCycles(data, routineId)[0];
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

        const running = isRoutineRunning(data, routineId) && !asking;
        strip.classList.toggle(DOM_CLASSES.TASK_TIMER_STRIP_RUNNING, running);
        strip.classList.toggle(DOM_CLASSES.TASK_TIMER_STRIP_ASKING, asking);

        const icon = el('span', `${DOM_CLASSES.ICON} ${DOM_CLASSES.TASK_TIMER_ICON}`);
        icon.setAttribute('aria-hidden', 'true');
        icon.appendChild(createIconElement('clock'));

        const readout = el('div', DOM_CLASSES.TASK_TIMER_READOUT);
        const actions = el('div', DOM_CLASSES.TASK_TIMER_ACTIONS);
        display = null;
        stripButtons = {};

        if (asking) {
            readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_MESSAGE, getLabel('plugin.taskTimerInterrupted')));
            actions.appendChild(stripButton('keep', 'plugin.taskTimerKeepRunning'));
            actions.appendChild(stripButton('stop-at', 'plugin.taskTimerStopAt', null, { time: formatClock(run.checkpointAt) }));
        } else if (open) {
            const at = now();
            readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_LABEL, getLabel('plugin.taskTimerCycleTime')));
            const cycle = timeElement(getLabel('plugin.taskTimerCycleTime'), formatDuration(getCycleElapsed(data, routineId, at)));
            readout.appendChild(cycle);
            display = { routineId, cycle, task: null, taskId: null };

            const task = getRunningTask(data, routineId);
            if (task) {
                const detail = el('span', DOM_CLASSES.TASK_TIMER_TASK);
                detail.appendChild(el('span', DOM_CLASSES.TASK_TIMER_TASK_NAME, task.text || getLabel('plugin.taskTimerUnnamedTask')));
                const taskTime = timeElement(task.text || getLabel('plugin.taskTimerUnnamedTask'), formatDuration(getTaskElapsed(data, routineId, task.taskId, at)));
                detail.appendChild(taskTime);
                readout.appendChild(detail);
                display.task = taskTime;
                display.taskId = task.taskId;
            } else if (!running) {
                readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_STATUS, getLabel('plugin.taskTimerStopped')));
            }
            if (running) actions.appendChild(stripButton('stop', 'plugin.taskTimerStop', 'plugin.taskTimerStopAria'));
            actions.appendChild(historyStripButton());
        } else {
            readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_LABEL, getLabel('plugin.taskTimerLastCycle')));
            readout.appendChild(el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration(last.elapsedMs)));
            actions.appendChild(historyStripButton());
        }

        strip.dataset.routineId = routineId;
        strip.replaceChildren(icon, readout, actions);
        if (focused) {
            const next = stripButtons[focused] || actions.firstElementChild;
            if (next) next.focus();
        }
        return strip;
    }

    function onStripClick(event) {
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        if (!button || !strip || !strip.contains(button)) return;
        switch (button.dataset.timerAction) {
            case 'stop': enqueue(stopClock); break;
            case 'keep': enqueue(keepRunning); break;
            case 'stop-at': enqueue(stopAtCheckpoint); break;
            case 'history': host.openHistoryTab(TASK_TIMER_HISTORY_TAB_ID); break;
            default: break;
        }
    }

    // ------------------------------------------------------------------
    // The Times tab in the History modal
    // ------------------------------------------------------------------

    function cycleEntry({ title, when, elapsedMs, note, record, isOpen }) {
        const details = el('details', DOM_CLASSES.TASK_TIMER_CYCLE);
        // Keyed by when the cycle started, which it keeps once it finishes, so
        // a refill can put back what the user opened or closed.
        details.dataset.cycleStart = String(record.startedAt);
        if (isOpen) details.open = true;
        const summary = el('summary', DOM_CLASSES.TASK_TIMER_CYCLE_SUMMARY);
        const heading = el('span', DOM_CLASSES.TASK_TIMER_CYCLE_HEADING);
        heading.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_TITLE, title));
        heading.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_WHEN, when));
        summary.appendChild(heading);
        const total = el('span', DOM_CLASSES.TASK_TIMER_CYCLE_TOTAL);
        total.appendChild(el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration(elapsedMs)));
        if (note) total.appendChild(el('span', DOM_CLASSES.TASK_TIMER_CYCLE_NOTE, note));
        summary.appendChild(total);
        details.appendChild(summary);

        const rows = summarizeTasks(record);
        if (rows.length === 0) {
            details.appendChild(el('p', DOM_CLASSES.TASK_TIMER_CYCLE_EMPTY, getLabel('plugin.taskTimerNoTaskTimes')));
        } else {
            const list = el('ul', DOM_CLASSES.TASK_TIMER_TASK_LIST);
            for (const row of rows) {
                const item = el('li', DOM_CLASSES.TASK_TIMER_TASK_ROW);
                item.appendChild(el('span', DOM_CLASSES.TASK_TIMER_TASK_NAME, row.text || getLabel('plugin.taskTimerUnnamedTask')));
                item.appendChild(el('span', DOM_CLASSES.TASK_TIMER_TASK_REASON, reasonLabel(row.endReason)));
                item.appendChild(el('span', DOM_CLASSES.TASK_TIMER_TIME, formatDuration(row.elapsedMs)));
                list.appendChild(item);
            }
            details.appendChild(list);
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
        return { startedAt: open ? open.startedAt : (run ? run.startedAt : at), segments, tasks };
    }

    /** True when a routine has anything for the Times tab: a cycle being timed, or a finished one. */
    function hasHistory({ routineId }) {
        const data = read();
        return hasOpenTiming(data, routineId) || listCycles(data, routineId).length > 0;
    }

    function fillHistory() {
        if (!historyRoot) return;
        const routineId = historyRoot.dataset.routineId;
        const data = read();
        const { list: body, older, remove } = historyParts;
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

        const entries = [];
        if (hasOpenTiming(data, routineId)) {
            const at = awaitingResume && currentRun(data) ? currentRun(data).checkpointAt : now();
            const record = openRecord(data, routineId, at);
            entries.push(cycleEntry({
                title: getLabel('plugin.taskTimerThisCycle'),
                when: formatWhen(record.startedAt),
                elapsedMs: getCycleElapsed(data, routineId, at),
                note: getLabel('plugin.taskTimerInProgress'),
                record, isOpen: isOpen(record, true)
            }));
        }
        const cycles = listCycles(data, routineId);
        for (const record of cycles.slice(0, historyShown)) {
            entries.push(cycleEntry({
                title: Number.isInteger(record.cycleNumber)
                    ? getLabel('plugin.taskTimerCycleNumber', { vars: { number: record.cycleNumber } })
                    : getLabel('plugin.taskTimerUntitledCycle'),
                when: formatWhen(record.startedAt),
                elapsedMs: record.elapsedMs,
                note: reasonLabel(record.endReason),
                record, isOpen: isOpen(record, false)
            }));
        }
        if (entries.length === 0) entries.push(el('p', DOM_CLASSES.TASK_TIMER_HISTORY_EMPTY, getLabel('plugin.taskTimerHistoryEmpty')));
        body.replaceChildren(...entries);
        older.hidden = cycles.length <= historyShown;
        remove.disabled = cycles.length === 0;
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
            const list = el('div', DOM_CLASSES.TASK_TIMER_HISTORY_LIST);
            const tools = el('div', DOM_CLASSES.TASK_TIMER_HISTORY_TOOLS);
            const older = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM}`);
            older.type = 'button';
            older.dataset.timerAction = 'older';
            const remove = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_DANGER} ${DOM_CLASSES.BTN_SM}`);
            remove.type = 'button';
            remove.dataset.timerAction = 'delete';
            tools.append(older, remove);
            historyRoot.append(list, tools);
            historyRoot.addEventListener('click', onHistoryClick);
            historyParts = { list, older, remove };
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
        host.refreshRoutineFooters();
        syncTimers();
        host.refreshHistoryTab(TASK_TIMER_HISTORY_TAB_ID);
    }

    async function load() {
        const stored = host.getDataVersion();
        if (stored !== null && stored < TIMER_DATA_VERSION) {
            await host.migrateData(TIMER_DATA_VERSION, migrateTimerData);
        }

        host.registerTaskOption({
            id: TASK_TIMER_OPTION_ID,
            icon: (ctx) => (isTaskRunning(ctx) ? 'pause' : 'play'),
            labelKey: (ctx) => (isTaskRunning(ctx) ? 'plugin.taskTimerPause' : 'plugin.taskTimerStart'),
            isPressed: (ctx) => isTaskRunning(ctx),
            onClick: (ctx) => enqueue(() => toggleTask(ctx))
        });
        host.registerRoutineFooter({ id: TASK_TIMER_FOOTER_ID, render: renderStrip });
        host.registerHistoryTab({
            id: TASK_TIMER_HISTORY_TAB_ID,
            icon: 'clock',
            labelKey: 'plugin.taskTimerTab',
            hasContent: hasHistory,
            render: renderHistoryTab
        });

        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pagehide', onPageHide);
        host.addDisposer(teardown);

        reconcile();
        refreshUI();
    }

    /** Everything that must go even if unload() failed halfway. Safe to run twice. */
    function teardown() {
        unloaded = true;
        if (tickId !== null) clearInterval(tickId);
        if (checkpointId !== null) clearInterval(checkpointId);
        tickId = null;
        checkpointId = null;
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('pagehide', onPageHide);
        if (strip) strip.removeEventListener('click', onStripClick);
        if (historyRoot) historyRoot.removeEventListener('click', onHistoryClick);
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
     * user was still being asked about.
     */
    async function unload() {
        await enqueue(async () => {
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
        toggleTask: (ctx) => enqueue(() => toggleTask(ctx)),
        stopClock: () => enqueue(stopClock),
        keepRunning: () => enqueue(keepRunning),
        stopAtCheckpoint: () => enqueue(stopAtCheckpoint),
        /** Resolves when everything queued so far has run. For tests. */
        settled: () => chain,
        isAwaitingResume: () => awaitingResume
    });
}

/** One timer per host: a plugin is enabled once at a time. */
const timers = new WeakMap();

export const taskTimerPlugin = Object.freeze({
    id: TASK_TIMER_ID,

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
