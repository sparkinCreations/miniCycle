/**
 * Task Timer Tests — Milestone D of the Task Timer plan.
 *
 * - the timing state machine (modules/other/taskTimerModel.js), pure
 * - the routine footer registry (modules/ui/routineFooterRegistry.js)
 * - plugin visibility events (modules/other/pluginEvents.js)
 * - the plugin itself (modules/other/taskTimerPlugin.js), running in a real
 *   PluginManager behind a real PluginController, with a clock the test moves.
 *   Only AppState and the module loader are stand-ins.
 * - what a backup restore does with timer data (modules/utils/pluginData.js
 *   and the restore question in modules/ui/backupRestoreManager.js)
 *
 * Imported WITHOUT a cache-busting query on purpose: the registries and the
 * catalog are shared by static import, so the tests must reach the same
 * instances the modules under test do.
 */

import {
    TIMER_DATA_VERSION, END_REASON,
    elapsedBetween, ensureTimerData, migrateTimerData, startTask, pauseTask, stopRoutine, finishCycle,
    closeInterrupted, checkpoint, deleteHistory, applyEvents,
    getCycleElapsed, getTaskElapsed, isRoutineRunning, getRunningTask, hasOpenTiming, listCycles,
    summarizeTasks, formatDuration
} from '../modules/other/taskTimerModel.js';
import {
    TASK_TIMER_ID, TASK_TIMER_OPTION_ID, TASK_TIMER_FOOTER_ID, TASK_TIMER_HISTORY_TAB_ID, createTaskTimer, initTaskTimerPlugin
} from '../modules/other/taskTimerPlugin.js';
import {
    registerRoutineFooter, getRoutineFootersForRoutine, renderRoutineFooters, clearRoutineFooters
} from '../modules/ui/routineFooterRegistry.js';
import { PLUGIN_EVENT, derivePluginVisibilityEvents } from '../modules/other/pluginEvents.js';
import { FIRST_PARTY_PLUGINS, getCatalogEntry, listAvailablePlugins } from '../modules/other/pluginCatalog.js';
import { PluginController, setPluginControllerDependencies } from '../modules/other/pluginController.js';
import { PluginManager, setBasicPluginSystemDependencies } from '../modules/other/basicPluginSystem.js';
import { getTaskOption, getTaskOptionsForRoutine, clearTaskOptions } from '../modules/task/taskOptionRegistry.js';
import { MODULE_MANIFESTS } from '../modules/boot/moduleManifests.js';
import { describePluginsInBackup, getPluginNamespace, preparePluginsForRestore } from '../modules/utils/pluginData.js';
import { buildRestoreMessage } from '../modules/ui/backupRestoreManager.js';
import { getLabel } from '../modules/labels/labelResolver.js';
import { HistoryManager, setHistoryManagerDependencies } from '../modules/features/historyManager.js';
import { clearHistoryTabs, getHistoryTab, getHistoryTabsForRoutine } from '../modules/features/historyTabRegistry.js';
import { DOM_IDS, DOM_CLASSES, LIMITS, PLUGIN_STORAGE } from '../modules/core/constants.js';

const R = 'routine-a';
const T0 = 1_800_000_000_000;
const SECOND = 1000;
const MINUTE = 60 * SECOND;

/**
 * A stand-in AppState with the real notification contract (appState.js):
 * subscribers run synchronously inside update() as (newState, oldState, meta).
 * It records the options each write was made with.
 */
function createFakeAppState(initial) {
    const data = structuredClone(initial);
    const listeners = new Map();
    const writes = [];
    return {
        get: () => data,
        isReady: () => true,
        writes,
        subscribe(key, cb) {
            if (!listeners.has(key)) listeners.set(key, []);
            listeners.get(key).push(cb);
        },
        unsubscribe(key, cb) {
            const list = listeners.get(key) || [];
            const i = list.indexOf(cb);
            if (i === -1) return false;
            list.splice(i, 1);
            if (list.length === 0) listeners.delete(key);
            return true;
        },
        async update(fn, immediate, options) {
            const old = structuredClone(data);
            fn(data);
            writes.push({ immediate, options, touchedPlugins: JSON.stringify(old.plugins) !== JSON.stringify(data.plugins) });
            listeners.forEach(list => list.forEach(cb => cb(data, old, {})));
        }
    };
}

/** A two-routine 2.6 document keyed by generated ids, routine-a open. */
function createDocument() {
    return {
        schemaVersion: '2.6',
        appState: { activeRoutineId: R },
        settings: {},
        data: {
            routine: {
                [R]: {
                    id: R, title: 'Morning', cycleCount: 4,
                    tasks: [
                        { id: 'task-1', text: 'Stretch', completed: false },
                        { id: 'task-2', text: 'Drink water', completed: false },
                        { id: 'task-3', text: 'Read', completed: false }
                    ]
                },
                'routine-b': {
                    id: 'routine-b', title: 'Evening', cycleCount: 0,
                    tasks: [{ id: 'task-9', text: 'Tidy desk', completed: false }]
                }
            }
        }
    };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

function equal(actual, expected, what) {
    if (actual !== expected) throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

/** `type` events for the model, all of one update. */
function events(at, source, ...list) {
    return list.map(event => ({ source, occurredAt: at, routineId: R, ...event }));
}

export async function runTaskTimerTests(resultsDiv) {
    resultsDiv.innerHTML = '<h2>Task Timer Tests</h2><h3>Running tests...</h3>';
    let passed = 0, total = 0;
    const realNow = Date.now;
    let cleanups = [];

    async function test(name, testFn) {
        total++;
        clearTaskOptions();
        clearRoutineFooters();
        clearHistoryTabs();
        try {
            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        } finally {
            for (const cleanup of cleanups.splice(0)) {
                try { await cleanup(); } catch (error) { console.warn('cleanup failed', error); }
            }
            Date.now = realNow;
            clearTaskOptions();
            clearRoutineFooters();
            clearHistoryTabs();
            setBasicPluginSystemDependencies({ AppState: null, AppGlobalState: null, showNotification: null, appInit: null, showConfirmationModal: null, openHistoryModal: null });
            // History is a real modal <dialog>: left open it makes the page inert for every later test.
            document.querySelectorAll(`#${DOM_IDS.HISTORY_MODAL_DIALOG}, .task-timer-test-card`).forEach(el => el.remove());
        }
    }

    /** A routine card for the footer slot to be drawn into. */
    function addCard() {
        const card = document.createElement('div');
        card.className = 'task-card task-timer-test-card';
        card.appendChild(document.createElement('div'));
        document.body.appendChild(card);
        return card;
    }

    /**
     * The timer running in a real PluginManager behind a real controller. The
     * clock is the test's: `clock.now` is what both the timer and the host
     * (Date.now, for event times) read.
     */
    async function createWorld({ document: doc = createDocument(), at = T0, add = true, confirmAnswer = true } = {}) {
        const appState = createFakeAppState(doc);
        const globalState = {};
        const manager = new PluginManager();
        const clock = { now: at };
        const notices = [];
        const confirms = [];
        const answers = { confirm: confirmAnswer };
        let timer = null;
        Date.now = () => clock.now;

        const definition = {
            id: TASK_TIMER_ID,
            async onLoad(host) {
                timer = createTaskTimer(host, { now: () => clock.now });
                await timer.load();
            },
            async onUnload() {
                const current = timer;
                timer = null;
                if (current) await current.unload();
            },
            onEvent(event) {
                if (timer) timer.handleEvent(event);
            }
        };

        // The real History modal, on the same state: the strip's History button
        // opens it on the timer's Times tab.
        setHistoryManagerDependencies({ AppState: appState, appInit: { waitForCore: () => Promise.resolve(), isCoreReady: () => true }, showNotification: () => {} });
        const history = new HistoryManager();
        cleanups.push(async () => {
            if (!history.modalOverlay) return;
            history.closeModal();
            await new Promise(resolve => setTimeout(resolve, 300));
        });

        setBasicPluginSystemDependencies({
            AppState: appState, AppGlobalState: globalState, appInit: null,
            showNotification: (message, type) => notices.push({ message, type }),
            showConfirmationModal: (options) => { confirms.push(options); options.callback(answers.confirm); },
            openHistoryModal: (tabId) => history.openModal(tabId)
        });
        setPluginControllerDependencies({
            AppState: appState, appInit: null,
            ensureModuleLoaded: async (name) => (name === 'basicPluginSystem' ? manager : name === 'taskTimerPlugin' ? definition : null),
            renderTaskList: async () => { renderRoutineFooters(appState.get()); }
        });
        const controller = new PluginController();
        const card = addCard();

        const world = {
            appState, globalState, manager, controller, clock, notices, confirms, answers, card, history,
            timer: () => timer,
            /** The History modal while open, and the timer's content in it. */
            historyDialog: () => document.getElementById(DOM_IDS.HISTORY_MODAL_DIALOG),
            times: () => document.querySelector(`#${DOM_IDS.HISTORY_MODAL_DIALOG} .${DOM_CLASSES.TASK_TIMER_HISTORY}`),
            async closeHistory() {
                history.closeModal();
                await new Promise(resolve => setTimeout(resolve, 300));
            },
            data: () => getPluginNamespace(appState.get(), TASK_TIMER_ID)?.data ?? null,
            strip: () => card.querySelector(`.${DOM_CLASSES.TASK_TIMER_STRIP}`),
            stripButton: (action) => card.querySelector(`.${DOM_CLASSES.TASK_TIMER_STRIP} [data-timer-action="${action}"]`),
            advance: (ms) => { clock.now += ms; },
            /** Let delivered events and everything the timer queued finish. */
            async settle() {
                for (let i = 0; i < 4; i++) {
                    await tick();
                    if (timer) await timer.settled();
                }
            },
            async play(taskId, routineId = R) {
                await timer.toggleTask({ taskId, routineId });
                await world.settle();
            },
            async change(producer) {
                await appState.update(producer, true);
                await world.settle();
            }
        };
        cleanups.push(async () => {
            if (manager.plugins.get(TASK_TIMER_ID)?.enabled) await manager.disable(TASK_TIMER_ID);
        });

        if (add) {
            equal(await controller.addPlugin(TASK_TIMER_ID, R), 'ok', 'adding the plugin');
            await world.settle();
        } else {
            await controller.syncWithState();
            await world.settle();
        }
        return world;
    }

    // === MODEL ===
    resultsDiv.innerHTML += '<h4 class="test-section">⏱️ Timing state machine</h4>';

    await test('ensureTimerData repairs missing and damaged data without throwing', () => {
        for (const bad of [{}, { running: 'yes', open: [], cycles: 7 }, { running: { routineId: 5 } }]) {
            const data = ensureTimerData(bad);
            if (data.running !== null) throw new Error('a damaged run survived');
            if (!data.open || Array.isArray(data.open) || !data.cycles || Array.isArray(data.cycles)) throw new Error('open/cycles not repaired');
        }
        equal(JSON.stringify(migrateTimerData({ running: 3 }, 0)), JSON.stringify({ running: null, open: {}, cycles: {} }), 'migration of damaged data');
    });

    await test('Play starts the routine clock and the task together', () => {
        const data = ensureTimerData({});
        equal(startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 }), true, 'startTask');
        equal(isRoutineRunning(data, R), true, 'routine running');
        equal(getRunningTask(data, R).taskId, 'task-1', 'running task');
        equal(getCycleElapsed(data, R, T0 + 90 * SECOND), 90 * SECOND, 'cycle elapsed');
        equal(getTaskElapsed(data, R, 'task-1', T0 + 90 * SECOND), 90 * SECOND, 'task elapsed');
        equal(getTaskElapsed(data, R, 'task-2', T0 + 90 * SECOND), 0, 'another task');
        equal(isRoutineRunning(data, 'routine-b'), false, 'another routine');
    });

    await test('only one task runs: starting another closes the first, once', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + MINUTE });
        equal(getRunningTask(data, R).taskId, 'task-2', 'running task');
        const segments = data.open[R].segments;
        equal(segments.length, 1, 'closed segments');
        equal(segments[0].endReason, END_REASON.SWITCHED_TASK, 'reason');
        equal(segments[0].elapsedMs, MINUTE, 'first task time');
        equal(data.running.startedAt, T0, 'the routine clock was not restarted');
        equal(startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + 2 * MINUTE }), false, 'starting the running task again');
    });

    await test('Pause closes the task and leaves the routine clock running; pausing twice records once', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        equal(pauseTask(data, { now: T0 + 30 * SECOND }), true, 'pause');
        equal(pauseTask(data, { now: T0 + 40 * SECOND }), false, 'second pause');
        equal(data.open[R].segments.length, 1, 'segments');
        equal(data.open[R].segments[0].endReason, END_REASON.MANUAL_PAUSE, 'reason');
        equal(isRoutineRunning(data, R), true, 'routine still running');
        equal(getRunningTask(data, R), null, 'no running task');
        equal(getTaskElapsed(data, R, 'task-1', T0 + 5 * MINUTE), 30 * SECOND, 'paused task does not grow');
    });

    await test('Stop closes task and routine; Play afterwards continues the same cycle', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        equal(stopRoutine(data, { now: T0 + 2 * MINUTE }), true, 'stop');
        equal(stopRoutine(data, { now: T0 + 3 * MINUTE }), false, 'second stop');
        equal(data.running, null, 'running');
        equal(getCycleElapsed(data, R, T0 + 10 * MINUTE), 2 * MINUTE, 'stopped time does not grow');
        equal(data.open[R].segments.map(s => s.endReason).join(), 'routine_stopped,routine_stopped', 'both closed as stopped');
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 + 10 * MINUTE });
        equal(getCycleElapsed(data, R, T0 + 11 * MINUTE), 3 * MINUTE, 'time away is not counted, earlier time is kept');
        equal(getTaskElapsed(data, R, 'task-1', T0 + 11 * MINUTE), 3 * MINUTE, 'task time adds up over runs');
    });

    await test('starting in another routine stops the first one', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        startTask(data, { routineId: 'routine-b', taskId: 'task-9', text: 'Tidy desk', now: T0 + MINUTE });
        equal(data.running.routineId, 'routine-b', 'running routine');
        equal(getCycleElapsed(data, R, T0 + 5 * MINUTE), MINUTE, 'first routine stopped at the switch');
    });

    await test('durations are never negative and one run is capped at 24 hours', () => {
        equal(elapsedBetween(T0, T0 - MINUTE), 0, 'clock moved back');
        equal(elapsedBetween(T0, T0 + 3 * LIMITS.TASK_TIMER_MAX_SEGMENT_MS), LIMITS.TASK_TIMER_MAX_SEGMENT_MS, 'left running for days');
        equal(elapsedBetween(NaN, T0), 0, 'bad start');
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        stopRoutine(data, { now: T0 - MINUTE });
        equal(getCycleElapsed(data, R, T0), 0, 'a clock set back saves zero, not a negative time');
    });

    await test('the checkpoint only moves forward, and an interrupted run closes there', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        equal(checkpoint(data, T0 + 5 * MINUTE), true, 'checkpoint');
        equal(checkpoint(data, T0 + MINUTE), false, 'earlier checkpoint');
        equal(closeInterrupted(data), true, 'close');
        equal(data.running, null, 'running');
        equal(getCycleElapsed(data, R, T0 + 9 * 60 * MINUTE), 5 * MINUTE, 'time after the checkpoint is not counted');
        equal(data.open[R].segments.every(s => s.endReason === END_REASON.INTERRUPTED), true, 'reason');
        equal(closeInterrupted(data), false, 'nothing left to close');
    });

    await test('completing or deleting the running task closes it; other tasks change nothing', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        equal(applyEvents(data, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-2' }), T0), false, 'another task completed');
        equal(applyEvents(data, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1' }), T0), true, 'running task completed');
        equal(data.open[R].segments[0].endReason, END_REASON.TASK_COMPLETED, 'reason');
        equal(isRoutineRunning(data, R), true, 'the routine clock keeps running');
        startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + 2 * MINUTE });
        applyEvents(data, events(T0 + 3 * MINUTE, 'user', { type: 'taskRemoved', taskId: 'task-2' }), T0);
        equal(data.open[R].segments[1].endReason, END_REASON.TASK_DELETED, 'deleted reason');
        equal(data.open[R].tasks['task-2'], 'Drink water', 'the name of a deleted task is kept for the history');
    });

    await test('a completed cycle in one update is filed once, with its number', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        const update = events(T0 + 5 * MINUTE, 'reset',
            { type: 'taskUncompleted', taskId: 'task-1' }, { type: 'taskUncompleted', taskId: 'task-2' },
            { type: 'cycleCompleted', cycleCount: 5 });
        equal(applyEvents(data, update, T0), true, 'applied');
        equal(applyEvents(data, update, T0), false, 'the same events again');
        const cycles = listCycles(data, R);
        equal(cycles.length, 1, 'cycles filed');
        equal(cycles[0].endReason, END_REASON.CYCLE_COMPLETED, 'reason');
        equal(cycles[0].cycleNumber, 5, 'cycle number');
        equal(cycles[0].elapsedMs, 5 * MINUTE, 'cycle time');
        equal(data.running, null, 'running');
        equal(hasOpenTiming(data, R), false, 'open timing');
    });

    await test('a completion the app writes as two updates (reset, then count) is still one completed cycle', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(data, events(T0 + MINUTE, 'reset', { type: 'taskUncompleted', taskId: 'task-1' }, { type: 'taskUncompleted', taskId: 'task-2' }), T0);
        equal(listCycles(data, R)[0].endReason, END_REASON.ROUTINE_RESET, 'after the first update');
        equal(applyEvents(data, events(T0 + MINUTE + 2, 'reset', { type: 'cycleCompleted', cycleCount: 5 }), T0), true, 'count applied');
        const cycles = listCycles(data, R);
        equal(cycles.length, 1, 'cycles filed');
        equal(cycles[0].endReason, END_REASON.CYCLE_COMPLETED, 'reason');
        equal(cycles[0].cycleNumber, 5, 'cycle number');
        equal(cycles[0].segments.some(s => s.endReason === END_REASON.ROUTINE_RESET), false, 'no segment still says reset');
    });

    await test('a reset the user asked for stays a reset, even when a later cycle completes untimed', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(data, events(T0 + MINUTE, 'reset', { type: 'taskUncompleted', taskId: 'task-1' }), T0);
        applyEvents(data, events(T0 + MINUTE + LIMITS.TASK_TIMER_COUNT_FOLLOWS_RESET_MS + 1, 'reset', { type: 'cycleCompleted', cycleCount: 5 }), T0);
        const cycles = listCycles(data, R);
        equal(cycles.length, 1, 'cycles filed');
        equal(cycles[0].endReason, END_REASON.ROUTINE_RESET, 'reason');
        equal(cycles[0].cycleNumber, null, 'cycle number');
    });

    await test('unchecking by hand or by Undo, and changes from another tab, leave recorded time alone', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        const before = JSON.stringify(data);
        equal(applyEvents(data, events(T0 + MINUTE, 'user', { type: 'taskUncompleted', taskId: 'task-1' }), T0), false, 'manual uncheck');
        equal(applyEvents(data, events(T0 + MINUTE, 'undo', { type: 'taskUncompleted', taskId: 'task-1' }), T0), false, 'undo');
        equal(applyEvents(data, events(T0 + MINUTE, 'external', { type: 'taskCompleted', taskId: 'task-1' }, { type: 'cycleCompleted', cycleCount: 9 }), T0), false, 'another tab');
        equal(JSON.stringify(data), before, 'data');
    });

    await test('switching routines stops the clock and keeps the cycle open; hiding the plugin does the same', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(data, [{ type: 'routineSwitched', fromRoutineId: R, toRoutineId: 'routine-b', source: 'user', occurredAt: T0 + MINUTE }], T0);
        equal(data.running, null, 'running');
        equal(hasOpenTiming(data, R), true, 'cycle still open');
        equal(data.open[R].segments.every(s => s.endReason === END_REASON.ROUTINE_SWITCHED), true, 'reason');
        equal(listCycles(data, R).length, 0, 'nothing filed');

        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 + 10 * MINUTE });
        applyEvents(data, events(T0 + 11 * MINUTE, 'user', { type: 'pluginHidden', pluginId: TASK_TIMER_ID }), T0);
        equal(data.running, null, 'running after hide');
        equal(getCycleElapsed(data, R, T0 + 60 * MINUTE), 2 * MINUTE, 'both runs counted, the gap not');
        equal(data.open[R].segments[data.open[R].segments.length - 1].endReason, END_REASON.PLUGIN_DISABLED, 'reason');
    });

    await test('deleting a routine files its open timing; a cycle that was never timed files nothing', () => {
        const data = ensureTimerData({});
        equal(finishCycle(data, { routineId: R, now: T0, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 1 }), false, 'untimed cycle');
        equal(applyEvents(data, events(T0, 'reset', { type: 'cycleCompleted', cycleCount: 1 }), T0), false, 'untimed completion');
        equal(listCycles(data, R).length, 0, 'cycles');
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(data, events(T0 + MINUTE, 'user', { type: 'routineRemoved' }), T0);
        equal(listCycles(data, R)[0].endReason, END_REASON.ROUTINE_DELETED, 'reason');
        equal(data.running, null, 'running');
    });

    await test('history reads newest first, sums each task, and deletes one routine only', () => {
        const data = ensureTimerData({});
        for (let i = 0; i < 3; i++) {
            const start = T0 + i * 60 * MINUTE;
            startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: start });
            startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: start + MINUTE });
            startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: start + 2 * MINUTE });
            finishCycle(data, { routineId: R, now: start + 4 * MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: i + 1 });
        }
        startTask(data, { routineId: 'routine-b', taskId: 'task-9', text: 'Tidy desk', now: T0 + 500 * MINUTE });
        finishCycle(data, { routineId: 'routine-b', now: T0 + 501 * MINUTE, reason: END_REASON.ROUTINE_RESET });

        const cycles = listCycles(data, R);
        equal(cycles.map(c => c.cycleNumber).join(), '3,2,1', 'newest first');
        const rows = summarizeTasks(cycles[0]);
        equal(rows.length, 2, 'task rows');
        equal(rows[0].text, 'Stretch', 'first row');
        equal(rows[0].elapsedMs, 3 * MINUTE, 'Stretch over two runs');
        equal(rows[0].runs, 2, 'runs');
        equal(rows[1].elapsedMs, MINUTE, 'Drink water');

        equal(deleteHistory(data, R), 3, 'deleted count');
        equal(listCycles(data, R).length, 0, 'this routine');
        equal(listCycles(data, 'routine-b').length, 1, 'the other routine');
        equal(deleteHistory(data, R), 0, 'deleting again');
    });

    await test('timer data is plain JSON, and durations read as m:ss or h:mm:ss', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        finishCycle(data, { routineId: R, now: T0 + MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 1 });
        startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + 2 * MINUTE });
        equal(JSON.stringify(JSON.parse(JSON.stringify(data))), JSON.stringify(data), 'JSON round trip');
        equal(formatDuration(0), '0:00', 'zero');
        equal(formatDuration(65 * SECOND + 999), '1:05', 'minutes');
        equal(formatDuration(3 * 60 * MINUTE + 7 * MINUTE + 9 * SECOND), '3:07:09', 'hours');
        equal(formatDuration(-5), '0:00', 'negative');
        equal(formatDuration(undefined), '0:00', 'missing');
    });

    // === CATALOG ===
    resultsDiv.innerHTML += '<h4 class="test-section">📇 Catalog</h4>';

    await test('Task Timer is offered on released builds, as a deferred module, at the model\'s data version', () => {
        const entry = getCatalogEntry(TASK_TIMER_ID, { devHost: false });
        if (!entry) throw new Error('not offered on a released build');
        equal(entry.dataVersion, TIMER_DATA_VERSION, 'catalog dataVersion');
        equal(MODULE_MANIFESTS[entry.moduleName].deferred, true, 'deferred');
        equal(initTaskTimerPlugin().id, TASK_TIMER_ID, 'the module hands back its definition');
        equal(FIRST_PARTY_PLUGINS[0].id, TASK_TIMER_ID, 'listed first');
    });

    // === FOOTER REGISTRY ===
    resultsDiv.innerHTML += '<h4 class="test-section">🧱 Routine footer</h4>';

    await test('a footer is drawn only for a routine its plugin is shown in, as the card\'s last child', () => {
        const card = addCard();
        const state = createDocument();
        state.plugins = { demo: { requestedEnabled: true, enabledRoutineIds: ['routine-b'], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } };
        const element = document.createElement('div');
        registerRoutineFooter({ id: 'demo.strip', pluginId: 'demo', render: () => element });

        equal(getRoutineFootersForRoutine(state, R).length, 0, 'footers for a routine it is not shown in');
        equal(renderRoutineFooters(state), 0, 'drawn');
        equal(document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT), null, 'no slot when nothing shows');

        state.appState.activeRoutineId = 'routine-b';
        equal(renderRoutineFooters(state), 1, 'drawn in its routine');
        const slot = document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT);
        equal(card.lastElementChild, slot, 'slot is the last child of the card');
        equal(slot.firstElementChild, element, 'element in the slot');

        state.plugins.demo.requestedEnabled = false;
        equal(renderRoutineFooters(state), 0, 'drawn after removal');
        equal(document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT), null, 'slot removed again');
    });

    await test('a redraw keeps keyboard focus, and one plugin\'s failure does not hide another\'s footer', () => {
        addCard();
        const state = createDocument();
        const ns = { requestedEnabled: true, enabledRoutineIds: [R], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null };
        state.plugins = { good: ns, bad: ns };
        const build = () => {
            const root = document.createElement('div');
            const button = document.createElement('button');
            button.dataset.footerFocus = 'stop';
            root.appendChild(button);
            return root;
        };
        const kept = build();
        let fresh = false;
        registerRoutineFooter({ id: 'bad.strip', pluginId: 'bad', render: () => { throw new Error('boom'); } });
        const unregister = registerRoutineFooter({ id: 'good.strip', pluginId: 'good', render: () => (fresh ? build() : kept) });

        // The registry reports the failing plugin on the console each time.
        const realError = console.error;
        const reported = [];
        console.error = (...args) => reported.push(args);
        cleanups.push(() => { console.error = realError; });

        equal(renderRoutineFooters(state), 1, 'drawn despite the failing plugin');
        equal(reported.length, 1, 'the failure was reported');
        kept.querySelector('button').focus();
        renderRoutineFooters(state);
        equal(document.activeElement, kept.querySelector('button'), 'same element: focus untouched');
        fresh = true;
        renderRoutineFooters(state);
        equal(document.activeElement?.dataset.footerFocus, 'stop', 'new element: focus moved to the matching control');
        if (document.activeElement === kept.querySelector('button')) throw new Error('focus stayed on the replaced element');

        let threw = false;
        try { registerRoutineFooter({ id: 'good.strip', pluginId: 'good', render: build }); } catch { threw = true; }
        equal(threw, true, 'a taken id is refused');
        unregister();
        equal(renderRoutineFooters(state), 0, 'unregistered');
    });

    await test('visibility events: hidden when a routine is unticked or the plugin removed, shown when added', () => {
        const ns = (routines, on = true) => ({ plugins: { [TASK_TIMER_ID]: { requestedEnabled: on, enabledRoutineIds: routines, lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } } });
        const types = (list) => list.map(e => `${e.type}:${e.routineId}`).join();
        equal(types(derivePluginVisibilityEvents(ns([R]), ns(['routine-b']), [TASK_TIMER_ID])), `${PLUGIN_EVENT.PLUGIN_HIDDEN}:${R},${PLUGIN_EVENT.PLUGIN_SHOWN}:routine-b`, 'moved between routines');
        equal(types(derivePluginVisibilityEvents(ns([R]), ns([R], false), [TASK_TIMER_ID])), `${PLUGIN_EVENT.PLUGIN_HIDDEN}:${R}`, 'removed');
        equal(derivePluginVisibilityEvents(ns([R]), ns([R]), [TASK_TIMER_ID]).length, 0, 'no change');
        equal(derivePluginVisibilityEvents(ns([R]), ns([]), []).length, 0, 'a plugin that is not running gets none');
        equal(derivePluginVisibilityEvents(null, undefined, [TASK_TIMER_ID]).length, 0, 'odd shapes');
    });

    // === PLUGIN ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔌 Plugin in the host</h4>';

    await test('adding the plugin offers Play on tasks and draws no strip until something is timed', async () => {
        const world = await createWorld();
        const options = getTaskOptionsForRoutine(world.appState.get(), R);
        equal(options.length, 1, 'task options');
        equal(options[0].id, TASK_TIMER_OPTION_ID, 'option id');
        equal(getTaskOptionsForRoutine(world.appState.get(), 'routine-b').length, 0, 'not offered in a routine it was not added to');
        equal(world.strip(), null, 'strip');
        equal(document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT), null, 'slot');
        equal(world.data(), null, 'nothing stored before first use');
    });

    await test('Play times the task and shows the strip; every plugin write skips the undo snapshot', async () => {
        const world = await createWorld();
        await world.play('task-1');
        const data = world.data();
        equal(data.running.task.taskId, 'task-1', 'stored running task');
        equal(getTaskOption(TASK_TIMER_OPTION_ID).isPressed({ taskId: 'task-1', routineId: R }), true, 'button pressed on that task');
        equal(getTaskOption(TASK_TIMER_OPTION_ID).isPressed({ taskId: 'task-2', routineId: R }), false, 'not pressed on another');

        const strip = world.strip();
        if (!strip) throw new Error('no strip');
        equal(world.card.lastElementChild.contains(strip), true, 'strip is in the card\'s last child');
        equal(strip.querySelector('.task-timer-task-name').textContent, 'Stretch', 'task name');
        equal(strip.classList.contains(DOM_CLASSES.TASK_TIMER_STRIP_RUNNING), true, 'running class');
        if (!world.stripButton('stop') || !world.stripButton('history')) throw new Error('Stop and History buttons missing');
        equal(strip.getAttribute('role'), 'group', 'role');
        equal(!!strip.getAttribute('aria-label'), true, 'labelled');

        const pluginWrites = world.appState.writes.filter(w => w.touchedPlugins);
        if (pluginWrites.length < 2) throw new Error('fixture: expected the add and the Play to write');
        equal(pluginWrites.every(w => w.options && w.options.system === true), true, 'plugin writes marked system (no empty Undo steps)');
        equal(pluginWrites.every(w => w.immediate === true), true, 'plugin writes saved immediately');
    });

    await test('Play on a completed task says so and times nothing', async () => {
        const doc = createDocument();
        doc.data.routine[R].tasks[0].completed = true;
        const world = await createWorld({ document: doc });
        await world.play('task-1');
        equal(world.data(), null, 'stored data');
        equal(world.notices.some(n => n.message === getLabel('plugin.taskTimerTaskDone')), true, 'notice');
    });

    await test('Play on another task switches; Play on the running one pauses; Stop stops the routine', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(MINUTE);
        await world.play('task-2');
        equal(world.data().running.task.taskId, 'task-2', 'running task');
        equal(world.strip().querySelector('.task-timer-task-name').textContent, 'Drink water', 'strip names the new task');

        world.advance(30 * SECOND);
        await world.play('task-2');
        equal(world.data().running.task, null, 'paused');
        equal(isRoutineRunning(world.data(), R), true, 'routine still running');

        world.advance(30 * SECOND);
        world.stripButton('stop').click();
        await world.settle();
        equal(world.data().running, null, 'stopped');
        equal(getCycleElapsed(world.data(), R, world.clock.now + 60 * MINUTE), 2 * MINUTE, 'cycle time');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), MINUTE, 'first task');
        equal(getTaskElapsed(world.data(), R, 'task-2', world.clock.now), 30 * SECOND, 'second task');
        equal(world.stripButton('stop'), null, 'no Stop while stopped');
        equal(world.strip().classList.contains(DOM_CLASSES.TASK_TIMER_STRIP_RUNNING), false, 'running class');
        equal(world.strip().querySelector('.task-timer-time').textContent, '2:00', 'strip shows the cycle time');
    });

    await test('completing the running task closes it and keeps the routine clock; deleting does too', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        equal(world.data().running.task, null, 'task closed');
        equal(world.data().open[R].segments[0].endReason, END_REASON.TASK_COMPLETED, 'reason');
        equal(world.data().open[R].segments[0].elapsedMs, MINUTE, 'time');
        equal(isRoutineRunning(world.data(), R), true, 'routine clock');

        await world.play('task-2');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks.splice(1, 1); });
        equal(world.data().running.task, null, 'deleted task closed');
        equal(world.data().open[R].segments[1].endReason, END_REASON.TASK_DELETED, 'reason');
    });

    await test('Complete Cycle, written the way the app writes it, files one completed cycle', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(3 * MINUTE);
        await world.change(state => { state.data.routine[R].tasks.forEach(task => { task.completed = true; }); });

        // taskCycleReset unchecks the tasks, then cycleCompletion raises the
        // count in a second write; both while the reset flag is up.
        world.advance(SECOND);
        world.globalState.isResetting = true;
        await world.appState.update(state => { state.data.routine[R].tasks.forEach(task => { task.completed = false; }); }, true);
        world.advance(2);
        await world.appState.update(state => { state.data.routine[R].cycleCount += 1; }, true);
        world.globalState.isResetting = false;
        await world.settle();

        const cycles = listCycles(world.data(), R);
        equal(cycles.length, 1, 'cycles filed');
        equal(cycles[0].endReason, END_REASON.CYCLE_COMPLETED, 'reason');
        equal(cycles[0].cycleNumber, 5, 'cycle number');
        equal(cycles[0].elapsedMs, 3 * MINUTE + SECOND, 'cycle time');
        equal(world.data().running, null, 'running');
        equal(hasOpenTiming(world.data(), R), false, 'open timing');
        equal(world.strip().querySelector('.task-timer-label').textContent, getLabel('plugin.taskTimerLastCycle'), 'strip shows the last cycle');
        equal(world.stripButton('stop'), null, 'no Stop');
    });

    await test('a manual reset files the timing as a reset, without a cycle number', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        world.globalState.isResetting = true;
        await world.appState.update(state => { state.data.routine[R].tasks[0].completed = false; }, true);
        world.globalState.isResetting = false;
        await world.settle();
        const cycles = listCycles(world.data(), R);
        equal(cycles.length, 1, 'cycles filed');
        equal(cycles[0].endReason, END_REASON.ROUTINE_RESET, 'reason');
        equal(cycles[0].cycleNumber, null, 'number');
    });

    await test('switching routines stops the timer and says so; Play on return continues the same cycle', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(2 * MINUTE);
        await world.change(state => { state.appState.activeRoutineId = 'routine-b'; });
        equal(world.data().running, null, 'stopped');
        equal(world.notices.some(n => n.message === getLabel('plugin.taskTimerStoppedOnSwitch')), true, 'notice');
        equal(world.strip(), null, 'no strip in a routine the timer is not shown in');

        world.advance(30 * MINUTE);
        await world.change(state => { state.appState.activeRoutineId = R; });
        equal(world.strip().querySelector('.task-timer-time').textContent, '2:00', 'strip is back with the time so far');
        await world.play('task-1');
        world.advance(MINUTE);
        equal(getCycleElapsed(world.data(), R, world.clock.now), 3 * MINUTE, 'the 30 minutes away are not counted');
        equal(listCycles(world.data(), R).length, 0, 'still one open cycle');
    });

    await test('unticking the routine stops the timer; removing the plugin stops it and keeps the data', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(MINUTE);
        await world.controller.setShownInRoutine(TASK_TIMER_ID, R, false);
        await world.settle();
        equal(world.data().running, null, 'stopped when hidden');
        equal(world.data().open[R].segments.some(s => s.endReason === END_REASON.PLUGIN_DISABLED), true, 'reason');
        equal(world.strip(), null, 'strip gone');

        await world.controller.setShownInRoutine(TASK_TIMER_ID, R, true);
        await world.settle();
        await world.play('task-2');
        world.advance(MINUTE);
        await world.controller.removePlugin(TASK_TIMER_ID);
        await world.settle();
        const ns = getPluginNamespace(world.appState.get(), TASK_TIMER_ID);
        equal(ns.requestedEnabled, false, 'removed');
        equal(ns.data.running, null, 'run closed on removal');
        equal(getCycleElapsed(ns.data, R, world.clock.now + 60 * MINUTE), 2 * MINUTE, 'recorded time kept');
        equal(getTaskOption(TASK_TIMER_OPTION_ID), null, 'task option gone');
        equal(document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT), null, 'footer gone');
    });

    await test('leaving the page saves a checkpoint', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(7 * MINUTE);
        window.dispatchEvent(new Event('pagehide'));
        await world.settle();
        equal(world.data().running.checkpointAt, T0 + 7 * MINUTE, 'checkpoint');
    });

    /** A stored document with a run in progress, as a reload would find it. */
    async function interruptedDocument({ switchTo = null } = {}) {
        const first = await createWorld();
        await first.play('task-1');
        first.advance(5 * MINUTE);
        window.dispatchEvent(new Event('pagehide'));
        await first.settle();
        const doc = structuredClone(first.appState.get());
        // The page goes away without unloading the plugin.
        await first.manager.disable(TASK_TIMER_ID);
        const stored = structuredClone(doc);
        if (switchTo) stored.appState.activeRoutineId = switchTo;
        clearTaskOptions();
        clearRoutineFooters();
        first.card.remove();
        return stored;
    }

    await test('after a reload mid-run the strip asks; Keep running counts the time away', async () => {
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false });
        equal(world.timer().isAwaitingResume(), true, 'asking');
        equal(world.strip().classList.contains(DOM_CLASSES.TASK_TIMER_STRIP_ASKING), true, 'asking class');
        equal(world.strip().querySelector('.task-timer-message').textContent, getLabel('plugin.taskTimerInterrupted'), 'question');
        if (!world.stripButton('keep') || !world.stripButton('stop-at')) throw new Error('the two answers are missing');
        equal(world.data().running.startedAt, T0, 'nothing changed before the answer');

        world.stripButton('keep').click();
        await world.settle();
        equal(world.timer().isAwaitingResume(), false, 'answered');
        equal(world.data().running.startedAt, T0, 'same run');
        equal(getCycleElapsed(world.data(), R, world.clock.now), 20 * MINUTE, 'time away counted');
        if (!world.stripButton('stop')) throw new Error('strip did not go back to running');
    });

    await test('after a reload mid-run, Stop at closes the run at the last checkpoint', async () => {
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false });
        world.stripButton('stop-at').click();
        await world.settle();
        equal(world.data().running, null, 'stopped');
        equal(getCycleElapsed(world.data(), R, world.clock.now), 5 * MINUTE, 'only the time up to the checkpoint');
        equal(world.data().open[R].segments.every(s => s.endReason === END_REASON.INTERRUPTED), true, 'reason');
        equal(world.timer().isAwaitingResume(), false, 'answered');
    });

    await test('a run left in a routine that is not open is closed at its checkpoint without asking', async () => {
        const doc = await interruptedDocument({ switchTo: 'routine-b' });
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false });
        equal(world.timer().isAwaitingResume(), false, 'not asking');
        equal(world.data().running, null, 'closed');
        equal(getCycleElapsed(world.data(), R, world.clock.now), 5 * MINUTE, 'time up to the checkpoint');
    });

    /** One finished cycle (number 5) and a second one being timed. */
    async function worldWithHistory() {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks.forEach(task => { task.completed = true; }); });
        world.globalState.isResetting = true;
        await world.appState.update(state => {
            state.data.routine[R].tasks.forEach(task => { task.completed = false; });
            state.data.routine[R].cycleCount += 1;
        }, true);
        world.globalState.isResetting = false;
        await world.settle();
        await world.play('task-2');
        return world;
    }

    await test('the strip\'s History button opens the History modal on the Times tab, which lists this cycle and finished ones', async () => {
        const world = await worldWithHistory();
        world.stripButton('history').click();
        const dialog = world.historyDialog();
        if (!dialog || !dialog.open) throw new Error('the History modal did not open');
        equal(world.history.activeTab, TASK_TIMER_HISTORY_TAB_ID, 'active tab');
        const tabs = [...dialog.querySelectorAll(`.${DOM_CLASSES.HISTORY_TAB}`)];
        equal(tabs.map(tab => tab.dataset.tab).join('|'), `events|${TASK_TIMER_HISTORY_TAB_ID}`, 'tabs');
        const timesTab = tabs[1];
        equal(timesTab.textContent.trim(), getLabel('plugin.taskTimerTab'), 'the tab\'s name');
        equal(timesTab.getAttribute('aria-selected'), 'true', 'the tab is selected');
        equal(dialog.querySelector('.history-action-btn').hidden, true, 'Clear All is not offered on Times');
        if (!world.times()) throw new Error('the timer\'s content is not in the panel');
        const titles = [...world.times().querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_CYCLE_TITLE}`)].map(el => el.textContent);
        equal(titles.join('|'), [getLabel('plugin.taskTimerThisCycle'), getLabel('plugin.taskTimerCycleNumber', { vars: { number: 5 } })].join('|'), 'entries');
        equal(document.querySelectorAll('dialog[open]').length, 1, 'one dialog, not one on top of another');

        // Events is still there, and coming back draws Times again.
        tabs[0].click();
        equal(world.times(), null, 'Times left the panel');
        timesTab.click();
        equal(world.times().querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_CYCLE}`).length, 2, 'Times drawn again');
    });

    await test('Delete timer history asks first, leaves events and the cycle in progress alone, and focus returns to the strip', async () => {
        const world = await worldWithHistory();
        await world.appState.update(state => {
            state.data.routine[R].history = { events: [{ id: 'e1', type: 'cycle_completed', timestamp: T0, details: { cycleCount: 5 } }], maxEvents: 100 };
        }, true);
        await world.settle();

        const historyButton = world.stripButton('history');
        historyButton.focus();
        historyButton.click();
        const remove = () => world.times().querySelector('[data-timer-action="delete"]');
        equal(remove().textContent, getLabel('plugin.taskTimerDeleteHistory'), 'the button names what it deletes');
        equal(remove().disabled, false, 'Delete enabled while there is history');

        world.answers.confirm = false;
        remove().click();
        await world.settle();
        equal(listCycles(world.data(), R).length, 1, 'kept when the user cancels');
        equal(world.confirms.length, 1, 'asked');
        equal(world.confirms[0].destructive, true, 'asked as a destructive action');

        world.answers.confirm = true;
        remove().click();
        await world.settle();
        equal(listCycles(world.data(), R).length, 0, 'deleted');
        equal(isRoutineRunning(world.data(), R), true, 'the cycle in progress is untouched');
        equal(world.appState.get().data.routine[R].history.events.length, 1, 'History events are untouched');
        equal(world.times().querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_CYCLE}`).length, 1, 'tab redrawn');
        equal(remove().disabled, true, 'Delete disabled when nothing is left');
        equal(world.notices.some(n => n.message === getLabel('plugin.taskTimerHistoryDeleted')), true, 'notice');

        // The strip was redrawn while the modal was open; its History button
        // is the same element, so focus has somewhere to return to.
        equal(world.stripButton('history'), historyButton, 'the History button survived the redraws');
        await world.closeHistory();
        equal(world.historyDialog(), null, 'modal removed');
        equal(document.activeElement, historyButton, 'focus back on History');
    });

    await test('a checkpoint save while the Times tab is open keeps the entries the user opened and closed', async () => {
        const world = await worldWithHistory();
        world.stripButton('history').click();
        const entries = () => [...world.times().querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_CYCLE}`)];
        equal(entries().map(d => d.open).join('|'), 'true|false', 'defaults: this cycle open, finished ones closed');
        entries()[0].open = false;
        entries()[1].open = true;

        // A running timer saves a checkpoint (once a minute, and on pagehide),
        // and every save redraws the tab.
        world.advance(MINUTE);
        window.dispatchEvent(new Event('pagehide'));
        await world.settle();
        equal(world.data().running.checkpointAt, T0 + 2 * MINUTE, 'the checkpoint was saved');
        equal(entries().map(d => d.open).join('|'), 'false|true', 'what the user opened and closed is kept');

        // Leaving the tab and coming back is a fresh open, like closing the modal.
        const tabs = [...world.historyDialog().querySelectorAll(`.${DOM_CLASSES.HISTORY_TAB}`)];
        tabs[0].click();
        tabs[1].click();
        equal(entries().map(d => d.open).join('|'), 'true|false', 'a fresh look at the tab starts from the defaults');

        entries()[1].open = true;
        await world.closeHistory();
        world.stripButton('history').click();
        equal(entries().map(d => d.open).join('|'), 'true|false', 'a fresh open starts from the defaults');
    });

    await test('the Times tab is offered only where there is something timed, and goes with the plugin', async () => {
        const world = await createWorld();
        const state = () => world.appState.get();
        equal(!!getHistoryTab(TASK_TIMER_HISTORY_TAB_ID), true, 'registered while the plugin is on');
        equal(getHistoryTabsForRoutine(state(), R).length, 0, 'no tab before anything was timed');
        world.history.openModal();
        equal(world.historyDialog().querySelector(`.${DOM_CLASSES.HISTORY_TAB}`), null, 'History has no tab row');
        await world.closeHistory();

        await world.play('task-1');
        equal(getHistoryTabsForRoutine(state(), R).length, 1, 'offered once a cycle is being timed');
        equal(getHistoryTabsForRoutine(state(), 'routine-b').length, 0, 'not in a routine the timer is off for');

        // Turning the plugin off with its tab on screen: History goes back to Events.
        world.stripButton('history').click();
        equal(world.history.activeTab, TASK_TIMER_HISTORY_TAB_ID, 'open on Times');
        await world.manager.disable(TASK_TIMER_ID);
        equal(getHistoryTab(TASK_TIMER_HISTORY_TAB_ID), null, 'unregistered with the plugin');
        equal(world.history.activeTab, 'events', 'History fell back to Events');
        equal(world.times(), null, 'the timer\'s content left the panel');
        equal(listCycles(world.data(), R).length + (world.data().open && world.data().open[R] ? 1 : 0) > 0, true, 'the timings are kept');
    });

    await test('a write the store refuses is reported once and times nothing', async () => {
        const world = await createWorld();
        await world.appState.update(state => {
            state.plugins.filler = { requestedEnabled: false, enabledRoutineIds: [], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: { blob: '' } };
            const room = PLUGIN_STORAGE.MAX_BYTES - new TextEncoder().encode(JSON.stringify(state.plugins)).length;
            state.plugins.filler.data.blob = 'x'.repeat(room - 20);
        }, true);
        await world.play('task-1');
        await world.play('task-1');
        equal(world.data(), null, 'nothing stored');
        equal(world.notices.filter(n => n.message === getLabel('plugin.taskTimerNotSaved')).length, 1, 'one notice');
        equal(getTaskOption(TASK_TIMER_OPTION_ID).isPressed({ taskId: 'task-1', routineId: R }), false, 'button not shown as running');
    });

    // === BACKUP AND RESTORE ===
    resultsDiv.innerHTML += '<h4 class="test-section">💾 Backup and restore</h4>';

    await test('timer history survives a backup restored on a device without it, and the timer runs from it', async () => {
        const source = await createWorld();
        await source.play('task-1');
        source.advance(4 * MINUTE);
        source.stripButton('stop').click();
        await source.settle();
        await source.change(state => { state.data.routine[R].tasks.forEach(task => { task.completed = true; }); });
        source.globalState.isResetting = true;
        await source.appState.update(state => {
            state.data.routine[R].tasks.forEach(task => { task.completed = false; });
            state.data.routine[R].cycleCount += 1;
        }, true);
        source.globalState.isResetting = false;
        await source.settle();
        const backup = JSON.stringify(source.appState.get());
        await source.manager.disable(TASK_TIMER_ID);
        clearTaskOptions();
        clearRoutineFooters();
        source.card.remove();

        const prepared = preparePluginsForRestore(backup, createDocument());
        equal(prepared.status, 'restored', 'restore status');
        const world = await createWorld({ document: JSON.parse(prepared.payload), at: T0 + 24 * 60 * MINUTE, add: false });
        equal(world.controller.isActive(TASK_TIMER_ID), true, 'the timer starts from the restored choice, with no setup');
        const cycles = listCycles(world.data(), R);
        equal(cycles.length, 1, 'restored cycles');
        equal(cycles[0].elapsedMs, 4 * MINUTE, 'restored cycle time');
        equal(world.strip().querySelector('.task-timer-time').textContent, '4:00', 'strip shows the restored last cycle');
        await world.play('task-2');
        equal(isRoutineRunning(world.data(), R), true, 'timing works after the restore');
    });

    await test('the restore question lists the plugins found in the backup and what happens to each', () => {
        const ns = (extra = {}) => ({ requestedEnabled: true, enabledRoutineIds: [R], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: { cycles: {} }, ...extra });
        const offered = listAvailablePlugins({ devHost: false });
        const payload = (plugins) => JSON.stringify({ ...createDocument(), plugins });
        const statuses = (plugins) => describePluginsInBackup(payload(plugins), offered).map(p => `${p.id}:${p.status}`).join();

        equal(statuses({ [TASK_TIMER_ID]: ns() }), `${TASK_TIMER_ID}:restores`, 'added in the backup');
        equal(statuses({ [TASK_TIMER_ID]: ns({ requestedEnabled: false }) }), `${TASK_TIMER_ID}:notAdded`, 'removed in the backup');
        equal(statuses({ [TASK_TIMER_ID]: ns({ dataVersion: TIMER_DATA_VERSION + 1 }) }), `${TASK_TIMER_ID}:newer`, 'newer data');
        equal(statuses({ futurePlugin: ns() }), 'futurePlugin:unknown', 'a plugin this version does not offer');
        equal(statuses({ [TASK_TIMER_ID]: ns(), broken: 'nonsense' }), `${TASK_TIMER_ID}:restores,broken:unreadable`, 'a malformed entry');
        equal(describePluginsInBackup(JSON.stringify(createDocument()), offered).length, 0, 'a backup without plugins');
        equal(describePluginsInBackup('not json', offered).length, 0, 'not JSON');

        const base = getLabel('modal.restoreBackupMessage');
        equal(buildRestoreMessage(base, JSON.stringify(createDocument()), offered), base, 'unchanged without plugin data');
        const message = buildRestoreMessage(base, payload({ [TASK_TIMER_ID]: ns(), futurePlugin: ns() }), offered);
        equal(message.startsWith(base), true, 'the question still comes first');
        equal(message.includes(getLabel('modal.restorePluginRestores', { vars: { name: getLabel('plugin.taskTimerName') } })), true, 'Task Timer named, as restored');
        equal(message.includes(getLabel('modal.restorePluginUnknown', { vars: { name: 'futurePlugin' } })), true, 'unknown plugin named by its id, as kept');
    });

    resultsDiv.innerHTML += `<h3>Results: ${passed}/${total} tests passed</h3>`;
    resultsDiv.innerHTML += passed === total
        ? '<div class="result pass">✅ All tests passed!</div>'
        : '<div class="result fail">⚠️ Some tests failed</div>';

    // Leave the shared registries and the clock as other suites expect them.
    clearTaskOptions();
    clearRoutineFooters();
    Date.now = realNow;

    return { passed, total };
}
