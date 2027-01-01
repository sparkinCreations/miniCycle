/**
 * Task Timer Tests — Milestone D of the Task Timer plan.
 *
 * - the timing state machine (modules/other/taskTimerModel.js), pure
 * - the routine footer registry (modules/ui/routineFooterRegistry.js), the
 *   Help window line registry (modules/ui/helpLineRegistry.js) and the task
 *   note registry (modules/task/taskNoteRegistry.js)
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
    TIMER_DATA_VERSION, END_REASON, RUN_MODE,
    elapsedBetween, ensureTimerData, migrateTimerData, startTask, pauseTask, stopRoutine, startClock, finishCycle, reopenCycle, forgetReplacedRoutine,
    closeInterrupted, checkpoint, deleteHistory, clearOpenCycle, clearAllTimes, fileTodoTask, applyEvents,
    restoreTodoTask, markModeNoteSeen, hasSeenModeNote, isButtonShown, setButtonShown, showsAnyButton, TIMER_BUTTON,
    countdownSecondsOf, withCountdownSeconds, withCountdownShown, hasCountdown, isCountdownRunning, countdownResults, isTimedCycle, isCountdownStarted, getCountdownSpent, getCountdownRemaining,
    armCountdown, pauseCountdown, resetCountdown, getRunningCountdown, isCountdownAlerted,
    getCycleElapsed, getTaskElapsed, getTodoTaskElapsed, getTodoTotal, isRoutineRunning, isCycleClockRunning,
    getRunningTask, hasOpenTiming, hasTodoTiming, listCycles, listTodoDone,
    summarizeTasks, cycleCoverage, formatDuration
} from '../modules/other/taskTimerModel.js';
import {
    TASK_TIMER_ID, TASK_TIMER_OPTION_ID, TASK_TIMER_COUNTDOWN_OPTION_ID, TASK_TIMER_COUNTDOWN_NOTE_ID, COUNTDOWN_ACTION, TASK_TIMER_FOOTER_ID, TASK_TIMER_HISTORY_TAB_ID,
    TASK_TIMER_LINE_ID, TASK_TIMER_NOTE_ID, TASK_TIMER_RESET_ID, TASK_TIMER_STRIP_SETTING, TASK_TIMER_START_NEXT_SETTING, TASK_TIMER_LINK_SETTING, TASK_TIMER_DEFAULT_LENGTH_SETTING, CYCLE_TIME_PLACE, TIMER_LINE_KIND,
    createTaskTimer, initTaskTimerPlugin, isOlderVersion
} from '../modules/other/taskTimerPlugin.js';
import {
    registerHelpLine, getHelpLine, refreshHelpLines, setHelpLineListener, isHelpWindowOn, clearHelpLines
} from '../modules/ui/helpLineRegistry.js';
import { registerTaskNote, renderTaskNotes, refreshTaskNote, clearTaskNotes } from '../modules/task/taskNoteRegistry.js';
import {
    registerRoutineFooter, getRoutineFootersForRoutine, renderRoutineFooters, clearRoutineFooters,
    getRoutineFooterCelebrationLines, onRoutineFootersRendered
} from '../modules/ui/routineFooterRegistry.js';
import { PLUGIN_EVENT, derivePluginEvents, derivePluginVisibilityEvents } from '../modules/other/pluginEvents.js';
import { getPluginResets, getPluginReset, clearPluginResets } from '../modules/ui/pluginResetRegistry.js';
import { FIRST_PARTY_PLUGINS, getCatalogEntry, getPluginSettingDefinitions, listAvailablePlugins, PLUGIN_SETTING_PLACES } from '../modules/other/pluginCatalog.js';
import { nextOpenTaskInView, taskMatchesView, readRoutineView } from '../modules/utils/routineView.js';
import { PluginController, setPluginControllerDependencies } from '../modules/other/pluginController.js';
import { PluginManager, setBasicPluginSystemDependencies } from '../modules/other/basicPluginSystem.js';
import { getTaskOption, getTaskOptionsForRoutine, clearTaskOptions, getTaskOptionChoices, isTaskOptionChosen } from '../modules/task/taskOptionRegistry.js';
import { TaskOptionsCustomizer, setTaskOptionsCustomizerDependencies } from '../modules/ui/taskOptionsCustomizer.js';
import { MODULE_MANIFESTS } from '../modules/boot/moduleManifests.js';
import { describePluginsInBackup, getPluginNamespace, getPluginSetting, preparePluginsForRestore } from '../modules/utils/pluginData.js';
import { buildRestoreMessage } from '../modules/ui/backupRestoreManager.js';
import { getLabel, setLabelResolverDependencies } from '../modules/labels/labelResolver.js';
import { THEME_DEFINITIONS } from '../modules/labels/themes.js';
import { getPluginIntro } from '../modules/ui/pluginIntroRegistry.js';
import { HistoryManager, setHistoryManagerDependencies } from '../modules/features/historyManager.js';
import { clearHistoryTabs, getHistoryTab, getHistoryTabsForRoutine } from '../modules/features/historyTabRegistry.js';
import { DOM_IDS, DOM_CLASSES, DOM_SELECTORS, LIMITS, PLUGIN_STORAGE, UI_TIMEOUTS } from '../modules/core/constants.js';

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

/** True for timer data with no run and no times of any kind. */
const isEmptyTimer = (data) => data.running === null
    && ['open', 'cycles', 'todo', 'todoDone'].every(key => Object.keys(data[key]).length === 0);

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
        clearHelpLines();
        clearTaskNotes();
        clearPluginResets();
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
            clearHelpLines();
            clearTaskNotes();
            clearPluginResets();
            setHelpLineListener(null);
            setBasicPluginSystemDependencies({ AppState: null, AppGlobalState: null, showNotification: null, appInit: null, showConfirmationModal: null, showChoiceModal: null, openHistoryModal: null });
            // History is a real modal <dialog>: left open it makes the page inert for every later test.
            document.querySelectorAll(`#${DOM_IDS.HISTORY_MODAL_DIALOG}, .task-timer-test-card`).forEach(el => el.remove());
        }
    }

    /** One task row as taskDOM builds it, as far as the task note registry looks: the <li>, its content, the name. */
    function addRow(list, task) {
        const row = document.createElement('li');
        row.className = DOM_CLASSES.TASK;
        row.dataset.taskId = task.id;
        const content = document.createElement('div');
        content.className = DOM_CLASSES.TASK_CONTENT;
        const name = document.createElement('span');
        name.className = DOM_CLASSES.TASK_TEXT;
        name.tabIndex = 0;
        name.textContent = task.text;
        content.appendChild(name);
        row.appendChild(content);
        list.appendChild(row);
        return row;
    }

    /** A routine card for the footer slot to be drawn into, holding a row for each task of the open routine. */
    function addCard(tasks = []) {
        const card = document.createElement('div');
        card.className = 'task-card task-timer-test-card';
        const list = document.createElement('ul');
        tasks.forEach(task => addRow(list, task));
        card.appendChild(list);
        document.body.appendChild(card);
        return card;
    }

    /**
     * The timer running in a real PluginManager behind a real controller. The
     * clock is the test's: `clock.now` is what both the timer and the host
     * (Date.now, for event times) read.
     *
     * `strip` turns the timer's "Show timer strip" setting on (it is off by
     * default, and the cycle time then rests in the Help window); `helpWindow:
     * false` is a user who switched the Help window off.
     */
    async function createWorld({ document: doc = createDocument(), at = T0, add = true, confirmAnswer = true, strip = false, helpWindow = true } = {}) {
        if (!helpWindow) doc.settings = { ...doc.settings, customColors: { ...(doc.settings && doc.settings.customColors), showHelpWindow: false } };
        if (strip && doc.plugins && doc.plugins[TASK_TIMER_ID]) {
            doc.plugins[TASK_TIMER_ID].settings = { ...doc.plugins[TASK_TIMER_ID].settings, [TASK_TIMER_STRIP_SETTING]: true };
        }
        const appState = createFakeAppState(doc);
        const globalState = {};
        const manager = new PluginManager();
        const clock = { now: at };
        const notices = [];
        const settingsOpened = [];
        const remindersOpened = [];
        const confirms = [];
        const chooses = [];
        const answers = { confirm: confirmAnswer, choose: null };
        const sounds = [];
        const prepared = [];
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
            showNotification: (message, type, duration, extra) => notices.push({ message, type, duration, action: extra?.actionButton || null, replayAction: extra?.replayAction || null }),
            showConfirmationModal: (options) => { confirms.push(options); options.callback(answers.confirm); },
            showChoiceModal: (options) => { chooses.push(options); options.callback(answers.choose); },
            openHistoryModal: (tabId) => history.openModal(tabId),
            openSettingsModal: (options) => { settingsOpened.push(options); return true; },
            openRemindersModal: () => { remindersOpened.push(true); },
            playSound: (name) => sounds.push(name),
            prepareSound: (name) => prepared.push(name)
        });
        setPluginControllerDependencies({
            AppState: appState, appInit: null,
            ensureModuleLoaded: async (name) => (name === 'basicPluginSystem' ? manager : name === 'taskTimerPlugin' ? definition : null),
            renderTaskList: async () => { renderRoutineFooters(appState.get()); renderTaskNotes(appState.get()); }
        });
        const controller = new PluginController();
        const openRoutine = appState.get().data.routine[appState.get().appState.activeRoutineId];
        const card = addCard(openRoutine ? openRoutine.tasks : []);
        /** What the Help window would rest on for the open routine: { def, element } or null. */
        const helpLine = () => getHelpLine(appState.get(), appState.get().appState.activeRoutineId);

        const world = {
            appState, globalState, manager, controller, clock, notices, settingsOpened, remindersOpened, confirms, chooses, answers, card, history, sounds, prepared,
            timer: () => timer,
            /** The timer's line in the Help window (drawn afresh, as the window does), or null. */
            line: () => { const found = helpLine(); return found ? found.element : null; },
            lineDef: () => { const found = helpLine(); return found ? found.def : null; },
            /** The timer's note on a task's row, and the time it shows. */
            note: (taskId) => card.querySelector(`.${DOM_CLASSES.TASK}[data-task-id="${taskId}"] .${DOM_CLASSES.TASK_TIMER_NOTE}:not(.${DOM_CLASSES.TASK_TIMER_COUNTDOWN})`),
            /** The Timer's countdown note on a task's row: its time and its Edit timer / Reset button. */
            countdown: (taskId) => card.querySelector(`.${DOM_CLASSES.TASK}[data-task-id="${taskId}"] .${DOM_CLASSES.TASK_TIMER_COUNTDOWN}`),
            countdownTime: (taskId) => world.countdown(taskId)?.querySelector(`.${DOM_CLASSES.TASK_TIMER_TIME}`).textContent ?? null,
            countdownButton: (taskId) => world.countdown(taskId)?.querySelector(`.${DOM_CLASSES.TASK_TIMER_COUNTDOWN_BTN}`) ?? null,
            /** The countdown's time while it edits the Timer (before it starts), or null. */
            countdownEdit: (taskId) => world.countdown(taskId)?.querySelector(`button.${DOM_CLASSES.TASK_TIMER_COUNTDOWN_EDIT}`) ?? null,
            /** The countdown's own play / pause button. */
            countdownPlay: (taskId) => world.countdown(taskId)?.querySelector(`.${DOM_CLASSES.TASK_TIMER_COUNTDOWN_PLAY}`) ?? null,
            noteTime: (taskId) => {
                const note = world.note(taskId);
                return note ? note.querySelector(`.${DOM_CLASSES.TASK_TIMER_TIME}`).textContent : null;
            },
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
            if (strip) equal(await controller.setSetting(TASK_TIMER_ID, TASK_TIMER_STRIP_SETTING, true), 'ok', 'switching the strip on');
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
        equal(JSON.stringify(migrateTimerData({ running: 3 }, 0)), JSON.stringify({ running: null, open: {}, cycles: {}, todo: {}, todoDone: {} }), 'migration of damaged data');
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

    await test('when the clock follows the task, Pause and checking off or deleting the running task stop the routine clock too', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        equal(pauseTask(data, { now: T0 + 30 * SECOND, clockFollowsTask: true }), true, 'pause');
        equal(data.running, null, 'the routine clock stopped with the task');
        equal(pauseTask(data, { now: T0 + 40 * SECOND, clockFollowsTask: true }), false, 'nothing to pause twice');
        equal(data.open[R].segments.filter(s => s.taskId === 'task-1')[0].endReason, END_REASON.MANUAL_PAUSE, 'the task says paused');

        startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + 10 * MINUTE });
        const completed = events(T0 + 11 * MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-2' });
        equal(applyEvents(data, completed, T0 + 11 * MINUTE, { clockFollowsTask: true }), true, 'completion applied');
        equal(data.running, null, 'checking the running task off stopped the clock');

        startTask(data, { routineId: R, taskId: 'task-3', text: 'Read', now: T0 + 20 * MINUTE });
        const other = events(T0 + 21 * MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1' });
        equal(applyEvents(data, other, T0 + 21 * MINUTE, { clockFollowsTask: true }), false, 'another task changes nothing');
        const removed = events(T0 + 22 * MINUTE, 'user', { type: 'taskRemoved', taskId: 'task-3' });
        applyEvents(data, removed, T0 + 22 * MINUTE, { clockFollowsTask: true });
        equal(data.running, null, 'deleting the running task stopped the clock');

        // 30s + 1 min + 2 min of tasks; none of the gaps between them.
        equal(getCycleElapsed(data, R, T0 + 60 * MINUTE), 3 * MINUTE + 30 * SECOND, 'the cycle total is the sum of the task times');
        const taskTotal = summarizeTasks(data.open[R]).reduce((sum, row) => sum + row.elapsedMs, 0);
        equal(taskTotal, 3 * MINUTE + 30 * SECOND, 'task times');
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

    // Dec 2026 feedback: a cycle with an untimed task read as a fast run.
    await test('a finished cycle records every task it did, timed or not, and its coverage says so', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(data, events(T0 + 2 * MINUTE, 'reset',
            { type: 'taskUncompleted', taskId: 'task-1', text: 'Stretch' },
            { type: 'taskUncompleted', taskId: 'task-2', text: 'Drink water' },
            { type: 'taskRemoved', taskId: 'task-3', wasCompleted: true, text: 'Wipe the bench' },
            { type: 'cycleCompleted', cycleCount: 5 }), T0);
        const record = listCycles(data, R)[0];
        equal(Object.keys(record.doneTasks || {}).sort().join('|'), 'task-1|task-2|task-3', 'the tasks the cycle did');
        const coverage = cycleCoverage(record);
        equal(`${coverage.timed} of ${coverage.total}`, '1 of 3', 'coverage');
        equal(coverage.untimed.map(t => t.text).join('|'), 'Drink water|Wipe the bench', 'the untimed tasks, by name');
        // In two updates (reset, then the count) the reset's tasks are kept.
        const two = ensureTimerData({});
        startTask(two, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(two, events(T0 + MINUTE, 'reset', { type: 'taskUncompleted', taskId: 'task-1', text: 'Stretch' }, { type: 'taskUncompleted', taskId: 'task-2', text: 'Drink water' }), T0);
        applyEvents(two, events(T0 + MINUTE + 2, 'reset', { type: 'cycleCompleted', cycleCount: 5 }), T0);
        equal(cycleCoverage(listCycles(two, R)[0]).total, 2, 'two-update completion keeps its tasks');
        // A Redo of a completion unchecks with source "undo" in the update that completes.
        const redo = ensureTimerData({});
        startTask(redo, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(redo, events(T0 + MINUTE, 'undo',
            { type: 'taskUncompleted', taskId: 'task-1', text: 'Stretch' },
            { type: 'taskUncompleted', taskId: 'task-2', text: 'Drink water' },
            { type: 'cycleCompleted', cycleCount: 6 }), T0);
        const redone = listCycles(redo, R)[0];
        equal(redone && cycleCoverage(redone) ? `${cycleCoverage(redone).timed} of ${cycleCoverage(redone).total}` : 'none', '1 of 2', 'a redone completion keeps its tasks');
        // An Undo uncheck with no completion in the update is not a task the cycle did.
        // A record from before this says nothing.
        equal(cycleCoverage({ segments: [], tasks: {} }), null, 'an older record has no coverage');
        // An uncheck by hand is not a task the cycle did.
        const hand = ensureTimerData({});
        startTask(hand, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(hand, events(T0 + MINUTE, 'user', { type: 'taskUncompleted', taskId: 'task-2', text: 'Drink water' }), T0);
        applyEvents(hand, events(T0 + 2 * MINUTE, 'reset', { type: 'taskUncompleted', taskId: 'task-1', text: 'Stretch' }, { type: 'cycleCompleted', cycleCount: 2 }), T0);
        equal(Object.keys(listCycles(hand, R)[0].doneTasks).join('|'), 'task-1', 'only the reset\'s tasks');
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

    await test('a footer\'s celebration phrase: only from a function, only non-empty text, a failure skipped; redraws are announced', () => {
        addCard();
        const state = createDocument();
        const ns = { requestedEnabled: true, enabledRoutineIds: [R], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null };
        state.plugins = { one: ns, two: ns, three: ns, four: ns };
        let threw = false;
        try { registerRoutineFooter({ id: 'one.strip', pluginId: 'one', render: () => null, celebrationLine: 'text' }); } catch { threw = true; }
        equal(threw, true, 'a celebrationLine that is not a function is refused');
        const seen = [];
        registerRoutineFooter({ id: 'one.strip', pluginId: 'one', render: () => null, celebrationLine: (ctx) => { seen.push(ctx); return ' 1:00 timed '; } });
        registerRoutineFooter({ id: 'two.strip', pluginId: 'two', render: () => null, celebrationLine: () => { throw new Error('boom'); } });
        registerRoutineFooter({ id: 'three.strip', pluginId: 'three', render: () => null, celebrationLine: () => '' });
        registerRoutineFooter({ id: 'four.strip', pluginId: 'four', render: () => null });
        const realError = console.error;
        const reported = [];
        console.error = (...args) => reported.push(args);
        cleanups.push(() => { console.error = realError; });
        equal(getRoutineFooterCelebrationLines(state, R, 7).join('|'), '1:00 timed', 'one phrase, trimmed');
        equal(reported.length, 1, 'the failing plugin was reported');
        equal(seen[0].routineId === R && seen[0].cycleNumber === 7, true, 'asked about this routine\'s cycle');
        equal(getRoutineFooterCelebrationLines(state, 'routine-b', 7).length, 0, 'not in a routine the plugins are not shown in');

        const heard = [];
        const stop = onRoutineFootersRendered((s) => heard.push(s));
        renderRoutineFooters(state);
        stop();
        renderRoutineFooters(state);
        equal(heard.length, 1, 'told once, then no more after stopping');
        equal(heard[0], state, 'with the state drawn from');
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

    // === HELP WINDOW LINE REGISTRY ===
    resultsDiv.innerHTML += '<h4 class="test-section">💬 Help window line</h4>';

    /** A document with a plugin added and shown in routine-a. */
    function documentWithPlugin(pluginId) {
        const doc = createDocument();
        doc.plugins = { [pluginId]: { requestedEnabled: true, enabledRoutineIds: [R], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } };
        return doc;
    }

    await test('a Help window line is offered only in a routine its plugin is shown in, and only while it has something to show', () => {
        const doc = documentWithPlugin('demo');
        const element = document.createElement('p');
        let show = true;
        const seen = [];
        const unregister = registerHelpLine({ id: 'demo.line', pluginId: 'demo', render: (ctx) => { seen.push(ctx.routineId); return show ? element : null; } });

        const found = getHelpLine(doc, R);
        equal(found.element, element, 'the plugin\'s own element');
        equal(found.def.id, 'demo.line', 'its definition');
        equal(element.dataset.helpLine, 'demo.line', 'marked, so a button inside it is the plugin\'s');
        equal(seen.join(), R, 'render is told the routine');
        equal(getHelpLine(doc, 'routine-b'), null, 'not in a routine the plugin is not shown in');
        equal(getHelpLine(doc, null), null, 'no routine');
        equal(getHelpLine(createDocument(), R), null, 'not for a document without the plugin');
        show = false;
        equal(getHelpLine(doc, R), null, 'nothing to show right now');
        unregister();
        show = true;
        equal(getHelpLine(doc, R), null, 'gone once unregistered');
    });

    await test('the Help window is told when a line comes, goes or changes; a broken plugin does not hide another\'s line', () => {
        const doc = documentWithPlugin('demo');
        doc.plugins.other = { ...doc.plugins.demo };
        let calls = 0;
        setHelpLineListener(() => { calls++; });
        const stop = registerHelpLine({ id: 'demo.broken', pluginId: 'demo', render: () => { throw new Error('boom'); } });
        equal(calls, 1, 'told on register');
        const good = document.createElement('p');
        registerHelpLine({ id: 'other.line', pluginId: 'other', render: () => good });
        equal(getHelpLine(doc, R).element, good, 'the line after the broken one is used');
        refreshHelpLines();
        equal(calls, 3, 'told on refresh');
        stop();
        equal(calls, 4, 'told on unregister');
        setHelpLineListener(null);
        refreshHelpLines();
        equal(calls, 4, 'nobody to tell after the window is gone');

        for (const bad of [null, { id: 'x' }, { id: 'a b', pluginId: 'demo', render() {} }, { id: 'ok.id', pluginId: 'demo' },
            { id: 'ok.id', pluginId: 'demo', render() {}, onTap: 'tap' }, { id: 'ok.id', pluginId: 'demo', render() {}, tapLabelKey: 'key' }]) {
            let threw = false;
            try { registerHelpLine(bad); } catch { threw = true; }
            equal(threw, true, `rejected: ${JSON.stringify(bad)}`);
        }
        let duplicate = false;
        try { registerHelpLine({ id: 'other.line', pluginId: 'other', render: () => null }); } catch { duplicate = true; }
        equal(duplicate, true, 'an id is registered once');

        equal(isHelpWindowOn({ settings: {} }), true, 'on unless switched off');
        equal(isHelpWindowOn({ settings: { customColors: { showHelpWindow: false } } }), false, 'switched off');
        equal(isHelpWindowOn(null), true, 'no document yet');
    });

    // === TASK NOTE REGISTRY ===
    resultsDiv.innerHTML += '<h4 class="test-section">🏷️ Task note</h4>';

    await test('a task note is drawn on a line under the name, updated in place, and removed when its plugin has nothing to say', () => {
        const doc = documentWithPlugin('demo');
        const card = addCard(doc.data.routine[R].tasks);
        const row = (taskId) => card.querySelector(`.${DOM_CLASSES.TASK}[data-task-id="${taskId}"]`);
        const noteOn = (taskId) => row(taskId).querySelector(`.${DOM_CLASSES.TASK_NOTE}`);
        const texts = { 'task-1': 'one', 'task-3': 'three' };
        const handedBack = [];
        registerTaskNote({
            id: 'demo.note', pluginId: 'demo',
            render: ({ taskId, routineId }, existing) => {
                handedBack.push(`${taskId}@${routineId}:${existing ? 'existing' : 'new'}`);
                if (!Object.prototype.hasOwnProperty.call(texts, taskId)) return null;
                const note = existing || document.createElement('span');
                note.textContent = texts[taskId];
                return note;
            }
        });

        equal(renderTaskNotes(doc), 2, 'two tasks have a note');
        const first = noteOn('task-1');
        equal(first.textContent, 'one', 'the note');
        equal(first.dataset.taskNote, 'demo.note', 'marked with its definition');
        // Under the name, not beside it: beside it, on a phone, it sat under the three-dots button.
        const line = first.parentElement;
        equal(line.classList.contains(DOM_CLASSES.TASK_NOTES), true, 'on the row\'s notes line');
        equal(line.parentElement, row('task-1'), 'the line is the row\'s own');
        equal(line.previousElementSibling.classList.contains(DOM_CLASSES.TASK_CONTENT), true, 'straight under the name');
        equal(row('task-1').querySelector(`.${DOM_CLASSES.TASK_CONTENT} .${DOM_CLASSES.TASK_NOTE}`), null, 'not inside the name\'s line');
        equal(row('task-2').querySelector(`.${DOM_CLASSES.TASK_NOTES}`), null, 'no empty line on a task without a note');
        equal(noteOn('task-2'), null, 'nothing on a task without one');

        handedBack.length = 0;
        texts['task-1'] = 'uno';
        equal(refreshTaskNote(doc, 'demo.note', 'task-1'), 1, 'one row refreshed');
        equal(handedBack.join(), `task-1@${R}:existing`, 'only that task, with the note it already has');
        equal(noteOn('task-1'), first, 'updated in place');
        equal(first.textContent, 'uno', 'new text');

        delete texts['task-3'];
        equal(refreshTaskNote(doc, 'demo.note'), 1, 'every row refreshed');
        equal(noteOn('task-3'), null, 'a note with nothing to say is removed');
        equal(row('task-3').querySelector(`.${DOM_CLASSES.TASK_NOTES}`), null, 'and its empty line with it');

        // Not shown in this routine any more: the notes go.
        doc.plugins.demo.enabledRoutineIds = [];
        equal(renderTaskNotes(doc), 0, 'none drawn');
        equal(card.querySelector(`.${DOM_CLASSES.TASK_NOTE}`), null, 'none left on the page');
    });

    await test('unregistering takes a plugin\'s notes off the page; a broken plugin does not stop another\'s', () => {
        const doc = documentWithPlugin('demo');
        const card = addCard(doc.data.routine[R].tasks);
        registerTaskNote({ id: 'demo.broken', pluginId: 'demo', render: () => { throw new Error('boom'); } });
        const unregister = registerTaskNote({ id: 'demo.good', pluginId: 'demo', render: () => document.createElement('span') });
        equal(renderTaskNotes(doc), 3, 'the working plugin\'s notes are drawn');
        unregister();
        equal(card.querySelector(`.${DOM_CLASSES.TASK_NOTE}`), null, 'gone with the plugin');
        equal(card.querySelector(`.${DOM_CLASSES.TASK_NOTES}`), null, 'no empty notes lines left behind');
        equal(renderTaskNotes(doc), 0, 'and not drawn again');

        for (const bad of [null, { id: 'x' }, { id: 'a b', pluginId: 'demo', render() {} }, { id: 'ok.id', pluginId: 'demo' }]) {
            let threw = false;
            try { registerTaskNote(bad); } catch { threw = true; }
            equal(threw, true, `rejected: ${JSON.stringify(bad)}`);
        }
    });

    // === PLUGIN ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔌 Plugin in the host</h4>';

    await test('its introduction: four slides (Stopwatch, Timer, cycle clock, times), and the first says how THIS user opens a task\'s buttons', async () => {
        // A tap on a task completes it, so the slide may never say "tap the task"
        // (Dec 2026). Three dots on → ⋮; off with a mouse → hover; off on touch → long press.
        const world = await createWorld();
        const intro = getPluginIntro(TASK_TIMER_ID);
        equal(!!intro, true, 'registered on load');
        equal(intro.slides.length, 4, 'four slides');
        equal(intro.slides[1].titleKey, 'plugin.taskTimerIntroTimerTitle', 'the second is the Timer\'s');
        const timerPicture = intro.slides[1].render();
        equal(timerPicture.querySelector(`.${DOM_CLASSES.TASK_TIMER_TIME}`).textContent, '4:18', 'it shows a countdown');
        equal(timerPicture.querySelectorAll(`.${DOM_CLASSES.PLUGIN_TASK_BTN_MARKED}`).length, 0, 'every button one icon, as the rows draw them');
        equal(!!timerPicture.querySelector(`.${DOM_CLASSES.TASK_TIMER_INTRO_BUTTON}.${DOM_CLASSES.ACTIVE} [data-icon="hourglass"], .${DOM_CLASSES.TASK_TIMER_INTRO_BUTTON}.${DOM_CLASSES.ACTIVE} .icon`), true, 'and the Timer\'s hourglass, pressed');
        for (const key of ['plugin.taskTimerIntroTimeBodyHover', 'plugin.taskTimerIntroTimeBodyLongPress']) {
            // By its look (a clock, then a small play), not "Start stopwatch";
            // "clock button" since the slides were shortened (Dec 2026).
            if (!/clock button below the arrows/.test(getLabel(key)) || /Start (timer|stopwatch) button/.test(getLabel(key))) throw new Error(`${key} does not name the Task panel's clock button`);
        }
        const firstKey = () => intro.slides[0].bodyKey();
        await world.change(state => { state.settings = { ...state.settings, showThreeDots: true }; });
        equal(firstKey(), 'plugin.taskTimerIntroTimeBodyThreeDots', 'three dots on');
        await world.change(state => { state.settings = { ...state.settings, showThreeDots: false }; });
        const realMatchMedia = window.matchMedia;
        try {
            window.matchMedia = (query) => ({ matches: query === '(hover: hover) and (pointer: fine)', media: query });
            equal(firstKey(), 'plugin.taskTimerIntroTimeBodyHover', 'three dots off, a mouse');
            window.matchMedia = (query) => ({ matches: false, media: query });
            equal(firstKey(), 'plugin.taskTimerIntroTimeBodyLongPress', 'three dots off, touch');
        } finally { window.matchMedia = realMatchMedia; }
        for (const key of ['plugin.taskTimerIntroTimeBodyThreeDots', 'plugin.taskTimerIntroTimeBodyHover', 'plugin.taskTimerIntroTimeBodyLongPress']) {
            const text = getLabel(key);
            if (!text || text === key) throw new Error(`${key} does not resolve`);
            if (/tap the task/i.test(text)) throw new Error(`${key} tells people to tap the task, which completes it`);
        }
        for (const slide of intro.slides) {
            if (typeof slide.render !== 'function' || !(slide.render() instanceof HTMLElement)) throw new Error(`${slide.titleKey}: no diagram`);
        }
        await world.controller.removePlugin(TASK_TIMER_ID);
        equal(getPluginIntro(TASK_TIMER_ID), null, 'gone when the plugin is removed');
    });

    await test('adding the plugin offers Play on tasks and shows nothing else until something is timed', async () => {
        const world = await createWorld();
        equal(world.line(), null, 'no Help window line');
        equal(world.note('task-1'), null, 'no time on the rows');
        const options = getTaskOptionsForRoutine(world.appState.get(), R);
        equal(options.length, 1, 'task options');
        equal(options[0].id, TASK_TIMER_OPTION_ID, 'option id');
        equal(getTaskOptionsForRoutine(world.appState.get(), 'routine-b').length, 0, 'not offered in a routine it was not added to');
        equal(world.strip(), null, 'strip');
        equal(document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT), null, 'slot');
        equal(world.data(), null, 'nothing stored before first use');
    });

    await test('with the strip switched on, Play times the task and shows the strip; every plugin write skips the undo snapshot', async () => {
        const world = await createWorld({ strip: true });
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
        if (pluginWrites.length < 3) throw new Error('fixture: expected the add, the setting and the Play to write');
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

    await test('Play on another task switches; Play on the running one pauses; the strip\'s Stop stops the routine', async () => {
        const world = await createWorld({ strip: true });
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
        const world = await createWorld({ strip: true });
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
        // The clock paused when the last task was checked off: the second
        // before Complete Cycle is not the cycle's.
        equal(cycles[0].elapsedMs, 3 * MINUTE, 'cycle time');
        equal(world.data().running, null, 'running');
        equal(hasOpenTiming(world.data(), R), false, 'open timing');
        equal(world.strip().querySelector('.task-timer-label').textContent,
            getLabel('plugin.taskTimerLastCycleTook', { vars: { time: formatDuration(3 * MINUTE) } }), 'strip says how long the last cycle took');
        equal(world.stripButton('stop'), null, 'no Stop');
        // Focus View's cycle-complete card says it in its summary instead.
        equal(getRoutineFooterCelebrationLines(world.appState.get(), R, 5).join(),
            getLabel('plugin.taskTimerCelebrationTime', { vars: { time: formatDuration(3 * MINUTE) } }), 'the card\'s phrase for this cycle');
        equal(getRoutineFooterCelebrationLines(world.appState.get(), R, 6).length, 0, 'nothing for another cycle\'s completion (an untimed one)');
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
        equal(getRoutineFooterCelebrationLines(world.appState.get(), R, 5).length, 0, 'a reset is no completed cycle: no phrase for the card');
    });

    await test('switching routines stops the timer and says so; Play on return continues the same cycle', async () => {
        const world = await createWorld({ strip: true });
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
        clearHelpLines();
        clearTaskNotes();
        first.card.remove();
        return stored;
    }

    await test('with the strip on, after a reload mid-run the strip asks; Keep running counts the time away', async () => {
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false, strip: true });
        equal(world.line(), null, 'the Help window is left alone');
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

    await test('with the strip on, after a reload mid-run, Stop at closes the run at the last checkpoint', async () => {
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false, strip: true });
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
        const world = await createWorld({ strip: true });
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

    await test('Times: a cycle that did a task with no timer says "1 of 2 tasks timed" and lists it as Not timed', async () => {
        const world = await worldWithHistory();
        world.stripButton('history').click();
        const entries = [...world.times().querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_CYCLE}`)];
        const finished = entries[1];
        const coverage = finished.querySelector(`.${DOM_CLASSES.TASK_TIMER_CYCLE_COVERAGE}`);
        const tasks = world.appState.get().data.routine[R].tasks;   // only task-1 was timed in cycle 5
        const expected = getLabel('plugin.taskTimerCoverage', { vars: { timed: 1, total: tasks.length, noun: getLabel('noun.task', { count: tasks.length }) } });
        equal(coverage ? coverage.textContent : null, expected, 'coverage under the title');
        const untimed = [...finished.querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_TASK_UNTIMED}`)];
        equal(untimed.length, tasks.length - 1, 'a row for each untimed task');
        const name = tasks.find(t => t.id === 'task-2').text;
        equal(untimed.some(row => row.querySelector(`.${DOM_CLASSES.TASK_TIMER_TASK_NAME}`).textContent === name), true, 'named');
        equal(untimed[0].querySelector(`.${DOM_CLASSES.TASK_TIMER_TASK_REASON}`).textContent, getLabel('plugin.taskTimerNotTimed'), 'Not timed');
        equal(untimed[0].querySelector(`.${DOM_CLASSES.TASK_TIMER_TIME}`), null, 'no time shown for it');
        equal(entries[0].querySelector(`.${DOM_CLASSES.TASK_TIMER_CYCLE_COVERAGE}`), null, 'the cycle in progress says nothing yet');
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

    await test('the Times tab still draws when a finished cycle has no date and a Timer result that is not one (a hand-written file)', async () => {
        const world = await worldWithHistory();
        await world.appState.update(state => {
            state.plugins.taskTimer.data.cycles[R].push(
                { elapsedMs: MINUTE, cycleNumber: 8, endReason: 'cycle_completed' },
                { startedAt: 'last week', closedAt: 9e15, elapsedMs: MINUTE, cycleNumber: 9, timers: { ghost: null } }
            );
        }, true);
        await world.settle();
        world.stripButton('history').click();
        if (!world.times()) throw new Error('the Times tab is empty: one entry without a usable date stopped the whole list');
        equal(world.times().querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_CYCLE}`).length, 4, 'this cycle, the real finished one and both hand-written ones');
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
        const world = await createWorld({ strip: true });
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


    // === PAUSES, RESUME AND TO-DO MODE (Dec 2026) ===
    resultsDiv.innerHTML += '<h4 class="test-section">⏸️ Pauses, Resume and To-Do mode</h4>';

    await test('the cycle clock runs on past a checked task and pauses when the last one is checked off', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        applyEvents(data, events(T0 + 2 * MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1' }), T0);
        equal(isCycleClockRunning(data, R), true, 'one task done: the clock runs on');
        equal(data.running.task, null, 'the task\'s own time stopped');
        applyEvents(data, events(T0 + 3 * MINUTE, 'user', { type: 'allTasksCompleted' }), T0);
        equal(data.running, null, 'paused at the last task');
        equal(getCycleElapsed(data, R, T0 + 60 * MINUTE), 3 * MINUTE, 'the time after it does not count');
        equal(hasOpenTiming(data, R), true, 'the cycle stays open');
        const segments = data.open[R].segments;
        equal(segments[segments.length - 1].endReason, END_REASON.ALL_TASKS_COMPLETED, 'why it paused');
    });

    await test('a mode change pauses the clock, and Resume continues the same cycle', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        applyEvents(data, events(T0 + MINUTE, 'user', { type: 'routineModeChanged', mode: 'auto', fromMode: 'manual' }), T0);
        equal(data.running, null, 'paused');
        equal(data.open[R].segments[1].endReason, END_REASON.MODE_CHANGED, 'why');
        equal(startClock(data, { routineId: R, now: T0 + 10 * MINUTE }), true, 'Resume');
        equal(data.running.task, null, 'the clock alone');
        equal(data.running.mode, RUN_MODE.CYCLE, 'a cycle run');
        equal(startClock(data, { routineId: R, now: T0 + 11 * MINUTE }), false, 'already running');
        equal(getCycleElapsed(data, R, T0 + 12 * MINUTE), 3 * MINUTE, 'the same cycle, the paused time left out');
    });

    await test('To-Do mode times a task alone, apart from the cycle, and a cleared task keeps its time', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        stopRoutine(data, { now: T0 + 2 * MINUTE });

        startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + 10 * MINUTE, mode: 'todo' });
        equal(data.running.mode, RUN_MODE.TODO, 'a To-Do run');
        equal(isCycleClockRunning(data, R), false, 'no cycle clock');
        equal(getCycleElapsed(data, R, T0 + 15 * MINUTE), 2 * MINUTE, 'the cycle waits');
        equal(getTodoTotal(data, R, T0 + 15 * MINUTE), 5 * MINUTE, 'Total');
        equal(getTodoTaskElapsed(data, R, 'task-2', T0 + 15 * MINUTE), 5 * MINUTE, 'the task\'s time');
        equal(getTaskElapsed(data, R, 'task-2', T0 + 15 * MINUTE), 0, 'not a cycle task time');

        pauseTask(data, { now: T0 + 16 * MINUTE });
        equal(data.running, null, 'Pause ends a To-Do run');
        equal(hasTodoTiming(data, R), true, 'its time stays with the task');

        // To-Do's Clear: the checked task goes, and the cycle count goes up.
        applyEvents(data, events(T0 + 17 * MINUTE, 'reset',
            { type: 'taskRemoved', taskId: 'task-2', wasCompleted: true, mode: 'todo' },
            { type: 'cycleCompleted', cycleCount: 5, mode: 'todo' }), T0);
        equal(listCycles(data, R).length, 0, 'a completion in To-Do mode files no cycle');
        equal(getCycleElapsed(data, R, T0 + 60 * MINUTE), 2 * MINUTE, 'the cycle in progress is untouched');
        const done = listTodoDone(data, R);
        equal(done.length, 1, 'filed');
        equal(done[0].text, 'Drink water', 'name');
        equal(done[0].elapsedMs, 6 * MINUTE, 'time');
        equal(done[0].endReason, END_REASON.TASK_CLEARED, 'cleared');
        equal(getTodoTotal(data, R, T0 + 60 * MINUTE), 0, 'Total counts only the tasks in the list');
        equal(hasTodoTiming(data, R), false, 'nothing left in the list');
    });

    await test('a To-Do task that stays in the list keeps adding to its time across list completions', () => {
        const data = ensureTimerData({});
        // The owner's decision (Dec 2026): a task not marked for clearing is one task with one running total.
        for (let pass = 0; pass < 3; pass++) {
            const start = T0 + pass * 60 * MINUTE;
            startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: start, mode: 'todo' });
            applyEvents(data, events(start + 10 * MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'todo' }), T0);
            equal(data.running, null, `pass ${pass + 1}: checking it off stops the clock`);
            // The list completes: the task is unchecked and stays, and the count goes up.
            applyEvents(data, events(start + 11 * MINUTE, 'reset',
                { type: 'taskUncompleted', taskId: 'task-1', mode: 'todo' },
                { type: 'cycleCompleted', cycleCount: pass + 1, mode: 'todo' }), T0);
            equal(getTodoTaskElapsed(data, R, 'task-1', start + 30 * MINUTE), (pass + 1) * 10 * MINUTE, `pass ${pass + 1}: its time carries on`);
        }
        equal(listTodoDone(data, R).length, 0, 'nothing is filed while the task stays');
        equal(listCycles(data, R).length, 0, 'and no cycle is filed');
        equal(getTodoTotal(data, R, T0 + 300 * MINUTE), 30 * MINUTE, 'Total');
    });

    await test('starting a task in the other kind of mode closes the run of the first', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        startTask(data, { routineId: R, taskId: 'task-2', now: T0 + MINUTE, mode: 'todo' });
        equal(data.running.mode, RUN_MODE.TODO, 'To-Do run');
        equal(getCycleElapsed(data, R, T0 + 5 * MINUTE), MINUTE, 'the cycle clock stopped');
        equal(data.open[R].segments[1].endReason, END_REASON.MODE_CHANGED, 'why');
        // A deleted (not checked) task's To-Do time is kept as deleted.
        applyEvents(data, events(T0 + 2 * MINUTE, 'user', { type: 'taskRemoved', taskId: 'task-2', wasCompleted: false, mode: 'todo' }), T0);
        equal(data.running, null, 'the run ended with its task');
        equal(listTodoDone(data, R)[0].endReason, END_REASON.TASK_DELETED, 'deleted');
    });

    await test('clearing: this cycle\'s time, a routine\'s history, everything', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        finishCycle(data, { routineId: R, now: T0 + MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 5 });
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 + 2 * MINUTE });
        equal(clearOpenCycle(data, R), true, 'cleared');
        equal(data.running, null, 'the running clock went with it');
        equal(hasOpenTiming(data, R), false, 'no cycle in progress');
        equal(listCycles(data, R).length, 1, 'finished cycles kept');
        equal(clearOpenCycle(data, R), false, 'nothing left to clear');

        startTask(data, { routineId: R, taskId: 'task-2', now: T0 + 3 * MINUTE, mode: 'todo' });
        pauseTask(data, { now: T0 + 4 * MINUTE });
        fileTodoTask(data, { routineId: R, taskId: 'task-2', now: T0 + 5 * MINUTE, reason: END_REASON.TASK_CLEARED });
        equal(deleteHistory(data, R), 2, 'a finished cycle and a To-Do time');
        equal(listTodoDone(data, R).length, 0, 'To-Do history deleted too');

        startTask(data, { routineId: 'routine-b', taskId: 'task-9', now: T0 + 6 * MINUTE });
        equal(clearAllTimes(data), true, 'everything');
        equal(isEmptyTimer(data), true, 'empty');
        equal(clearAllTimes(data), false, 'nothing left');
    });

    await test('the To-Do history keeps the newest tasks up to its limit', () => {
        const data = ensureTimerData({});
        const count = LIMITS.TASK_TIMER_TODO_HISTORY_MAX + 3;
        for (let i = 0; i < count; i++) {
            startTask(data, { routineId: R, taskId: `t${i}`, text: `T${i}`, now: T0 + i * MINUTE, mode: 'todo' });
            pauseTask(data, { now: T0 + i * MINUTE + SECOND });
            fileTodoTask(data, { routineId: R, taskId: `t${i}`, now: T0 + i * MINUTE + 2 * SECOND, reason: END_REASON.TASK_CLEARED });
        }
        const done = listTodoDone(data, R);
        equal(done.length, LIMITS.TASK_TIMER_TODO_HISTORY_MAX, 'capped');
        equal(done[0].text, `T${count - 1}`, 'newest first');
        equal(done[done.length - 1].text, 'T3', 'the oldest went');
    });

    await test('reopenCycle: Undo of a completion brings the filed cycle back, paused, with all its time', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        pauseTask(data, { now: T0 + 2 * MINUTE });
        finishCycle(data, { routineId: R, now: T0 + 3 * MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 5 });
        // A little of the next cycle timed before the Undo joins it.
        startTask(data, { routineId: R, taskId: 'task-2', now: T0 + 4 * MINUTE });
        equal(reopenCycle(data, { routineId: R, cycleNumber: 4, now: T0 + 5 * MINUTE }), false, 'not a different cycle number');
        equal(reopenCycle(data, { routineId: R, cycleNumber: 5, now: T0 + 5 * MINUTE }), true, 'reopened');
        equal(data.running, null, 'paused: Play or Resume goes on');
        equal(listCycles(data, R).length, 0, 'no longer filed as finished');
        equal(getCycleElapsed(data, R, T0 + 60 * MINUTE), 4 * MINUTE, 'its 3 minutes and the 1 since');
        equal(getTaskElapsed(data, R, 'task-1', T0 + 60 * MINUTE), 2 * MINUTE, 'task times are back');
        equal(reopenCycle(data, { routineId: R, cycleNumber: 5, now: T0 + 6 * MINUTE }), false, 'only once');
    });

    await test('an Undo of a completion reopens the timing; Reset Routine Progress does not', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        finishCycle(data, { routineId: R, now: T0 + MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 5 });
        applyEvents(data, events(T0 + 2 * MINUTE, 'user', { type: 'cycleUncompleted', cycleCount: 0, fromCount: 5, mode: 'auto' }), T0);
        equal(listCycles(data, R).length, 1, 'a progress reset leaves the timing filed');
        applyEvents(data, events(T0 + 2 * MINUTE, 'undo', { type: 'cycleUncompleted', cycleCount: 4, fromCount: 5, mode: 'auto' }), T0);
        equal(hasOpenTiming(data, R), true, 'Undo reopened it');
        equal(listCycles(data, R).length, 0, 'and took it off the finished list');
        // Redo completes it again: the snapshot unchecks the tasks and raises the count in one update.
        applyEvents(data, events(T0 + 3 * MINUTE, 'undo',
            { type: 'taskUncompleted', taskId: 'task-1', mode: 'auto' },
            { type: 'cycleCompleted', cycleCount: 5, mode: 'auto' }), T0);
        equal(listCycles(data, R)[0].cycleNumber, 5, 'Redo files it again');
    });

    await test('REGRESSION: a cycle count put back by Undo, with no task changed, files nothing', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        // History's Reset Routine Progress, then Undo: the count goes down and comes back, the tasks stay.
        applyEvents(data, events(T0 + MINUTE, 'user', { type: 'cycleUncompleted', cycleCount: 0, fromCount: 5, mode: 'auto' }), T0);
        equal(applyEvents(data, events(T0 + 2 * MINUTE, 'undo', { type: 'cycleCompleted', cycleCount: 5, mode: 'auto' }), T0), false, 'nothing changed');
        equal(listCycles(data, R).length, 0, 'the cycle in progress is not filed as finished');
        equal(isCycleClockRunning(data, R), true, 'and its clock is still running');
        equal(getCycleElapsed(data, R, T0 + 10 * MINUTE), 10 * MINUTE, 'with its time');
    });

    await test('REGRESSION: a To-Do task that Undo brings back takes its time off the history; Redo files it again', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0, mode: 'todo' });
        applyEvents(data, events(T0 + 5 * MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'todo' }), T0);
        applyEvents(data, events(T0 + 6 * MINUTE, 'reset', { type: 'taskRemoved', taskId: 'task-1', wasCompleted: true, mode: 'todo' }), T0);
        equal(listTodoDone(data, R).length, 1, 'fixture: filed as cleared');
        equal(hasTodoTiming(data, R), false, 'fixture: no time left in the list');

        // A task added by hand, or one Undo brings back that was never timed, restores nothing.
        equal(applyEvents(data, events(T0 + 7 * MINUTE, 'user', { type: 'taskAdded', taskId: 'task-1', mode: 'todo' }), T0), false, 'not on an ordinary add');
        equal(applyEvents(data, events(T0 + 7 * MINUTE, 'undo', { type: 'taskAdded', taskId: 'task-2', mode: 'todo' }), T0), false, 'not for a task with no time');

        applyEvents(data, events(T0 + 8 * MINUTE, 'undo', { type: 'taskAdded', taskId: 'task-1', mode: 'todo' }), T0);
        equal(getTodoTaskElapsed(data, R, 'task-1', T0 + 9 * MINUTE), 5 * MINUTE, 'the task has its time again');
        equal(getTodoTotal(data, R, T0 + 9 * MINUTE), 5 * MINUTE, 'and the Total counts it');
        equal(listTodoDone(data, R).length, 0, 'the history row is gone');
        equal(data.todo[R].tasks['task-1'], 'Stretch', 'with its name');

        // Timed some more, then cleared again (the Redo, or a new clear): one row, the whole time.
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 + 10 * MINUTE, mode: 'todo' });
        pauseTask(data, { now: T0 + 12 * MINUTE });
        applyEvents(data, events(T0 + 13 * MINUTE, 'undo', { type: 'taskRemoved', taskId: 'task-1', wasCompleted: true, mode: 'todo' }), T0);
        equal(listTodoDone(data, R).length, 1, 'one row');
        equal(listTodoDone(data, R)[0].elapsedMs, 7 * MINUTE, 'all of its time');
        equal(restoreTodoTask(data, { routineId: R, taskId: 'task-9' }), false, 'nothing to restore for another task');
    });

    await test('the mode note is remembered once, and Clear Timer History does not forget it', () => {
        const data = ensureTimerData({});
        equal(hasSeenModeNote(data), false, 'not seen yet');
        equal(hasSeenModeNote(null), false, 'no data: not seen');
        equal(markModeNoteSeen(data), true, 'marked');
        equal(markModeNoteSeen(data), false, 'once');
        clearAllTimes(data);
        equal(hasSeenModeNote(ensureTimerData(data)), true, 'kept');
    });

    await test('a routine replaced by an import: one routineReplaced event; the timer drops its run there and leaves the times to the import', () => {
        const before = createDocument();
        before.data.routine[R].createdAt = 100;
        const after = structuredClone(before);
        after.data.routine[R].createdAt = 200;
        after.data.routine[R].tasks = [{ id: 'new-1', text: 'New', completed: false }];
        const list = derivePluginEvents(before, after, { now: () => T0 });
        equal(list.map(e => e.type).join(), PLUGIN_EVENT.ROUTINE_REPLACED, 'one event, no task events for a different list');
        equal(list[0].routineId, R, 'which routine');
        // Unchanged createdAt (an ordinary edit) is not a replace.
        const edited = structuredClone(before);
        edited.data.routine[R].tasks[0].completed = true;
        equal(derivePluginEvents(before, edited, { now: () => T0 }).some(e => e.type === PLUGIN_EVENT.ROUTINE_REPLACED), false, 'an edit is not a replace');

        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', now: T0 });
        finishCycle(data, { routineId: R, now: T0 + MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 5 });
        startTask(data, { routineId: R, taskId: 'task-2', now: T0 + 2 * MINUTE });
        startTask(data, { routineId: 'routine-b', taskId: 'task-9', now: T0 + 3 * MINUTE });
        stopRoutine(data, { now: T0 + 4 * MINUTE });
        startTask(data, { routineId: R, taskId: 'task-2', now: T0 + 5 * MINUTE });
        // The import's own write replaced the routine's times before this event
        // is delivered (utils/pluginData.js replaceRoutinePluginData): whatever is
        // under the id now came with the file, so the timer must leave it there.
        // Until Jan 2027 it dropped them here, which deleted times a file brought.
        const openBefore = JSON.stringify(data.open[R]);
        const cyclesBefore = JSON.stringify(data.cycles[R]);
        setButtonShown(data, R, TIMER_BUTTON.COUNTDOWN, true);
        applyEvents(data, events(T0 + 6 * MINUTE, 'user', { type: 'routineReplaced', mode: 'auto' }), T0);
        equal(data.running, null, 'the run in the old routine is dropped');
        equal(JSON.stringify(data.open[R]), openBefore, 'and not filed: the cycle in progress is exactly what was there');
        equal(JSON.stringify(data.cycles[R]), cyclesBefore, 'the finished cycles are left to the import');
        equal(isButtonShown(data, R, TIMER_BUTTON.COUNTDOWN), false, 'the routine is back on the default buttons');
        equal(hasOpenTiming(data, 'routine-b'), true, 'another routine keeps its times');
        equal(forgetReplacedRoutine(data, R), false, 'nothing of this device left to drop');
    });

    await test('model: a cycle in progress from a hand-written file (a null, a word for a time) still files when the cycle completes', () => {
        // Stored data is only held to "plain JSON" on the way in. Until Jan 2027
        // one entry that was not a segment made every later completion throw.
        const data = ensureTimerData({});
        data.open[R] = { startedAt: T0, elapsedMs: 0, tasks: { 'task-1': 'One' }, segments: [
            null, 'text', { taskId: 'task-1', startedAt: 'yesterday', elapsedMs: 5000, endReason: 'manual_pause' },
            { taskId: 'task-1', startedAt: T0, elapsedMs: MINUTE, endReason: 'manual_pause' }
        ] };
        equal(finishCycle(data, { routineId: R, now: T0 + 2 * MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 3 }), true, 'filed');
        const [record] = listCycles(data, R);
        equal(record.segments.length, 2, 'only real segments are kept');
        equal(Number.isFinite(record.endedAt) && record.endedAt >= T0 + MINUTE, true, `a real end time (${record.endedAt})`);
        // The To-Do list's keeper repairs its list the same way.
        data.todo[R] = { tasks: { 'todo-1': 'Kept' }, segments: [null, { taskId: 'todo-1', startedAt: T0, elapsedMs: MINUTE, endReason: 'manual_pause' }] };
        equal(fileTodoTask(data, { routineId: R, taskId: 'todo-1', now: T0 + 3 * MINUTE, reason: END_REASON.TASK_COMPLETED }), true, 'a To-Do task files past a null');
    });

    await test('catalog: every store Task Timer sends with a routine is one the model keeps per routine', async () => {
        const { FIRST_PARTY_PLUGINS } = await import('../modules/other/pluginCatalog.js');
        const entry = FIRST_PARTY_PLUGINS.find(item => item.id === 'taskTimer');
        const stores = entry.routineData;
        equal(Array.isArray(stores) && stores.length > 0, true, 'the entry names its per-routine stores');
        // One routine with something in every kind of store, so a renamed or
        // new store is noticed: it would be missing from the file.
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'One', now: T0 });
        finishCycle(data, { routineId: R, now: T0 + MINUTE, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 1 });
        startTask(data, { routineId: R, taskId: 'task-2', text: 'Two', now: T0 + 2 * MINUTE });
        pauseTask(data, { now: T0 + 3 * MINUTE });
        startTask(data, { routineId: R, taskId: 'todo-1', text: 'Kept', now: T0 + 4 * MINUTE, mode: 'todo' });
        pauseTask(data, { now: T0 + 5 * MINUTE });
        startTask(data, { routineId: R, taskId: 'todo-2', text: 'Left', now: T0 + 6 * MINUTE, mode: 'todo' });
        pauseTask(data, { now: T0 + 7 * MINUTE });
        fileTodoTask(data, { routineId: R, taskId: 'todo-2', now: T0 + 8 * MINUTE, reason: END_REASON.TASK_COMPLETED });
        const perRoutine = Object.keys(data).filter(key => data[key] && typeof data[key] === 'object' && !Array.isArray(data[key]) && R in data[key]);
        equal(perRoutine.sort().join(), [...stores].sort().join(), 'the stores holding this routine\'s times are exactly the ones the catalog names');
    });

    await test('plugin events: the last task checked off and a mode change are told once, with the mode', () => {
        const before = createDocument();
        before.data.routine[R].tasks[0].completed = true;
        before.data.routine[R].tasks[1].completed = true;
        const after = structuredClone(before);
        after.data.routine[R].tasks[2].completed = true;
        let list = derivePluginEvents(before, after, { now: () => T0 });
        equal(list.map(e => e.type).join(','), 'taskCompleted,allTasksCompleted', 'order');
        equal(list.every(e => e.mode === 'manual'), true, 'each carries the mode');

        // Already finished: a checked task added says nothing new.
        const more = structuredClone(after);
        more.data.routine[R].tasks.push({ id: 'task-4', text: 'Extra', completed: true });
        list = derivePluginEvents(after, more, { now: () => T0 });
        equal(list.some(e => e.type === PLUGIN_EVENT.ALL_TASKS_COMPLETED), false, 'not again');

        const todo = structuredClone(before);
        todo.data.routine[R].deleteCheckedTasks = true;
        list = derivePluginEvents(before, todo, { now: () => T0 });
        equal(list.length, 1, 'one event');
        equal(list[0].type, PLUGIN_EVENT.ROUTINE_MODE_CHANGED, 'mode changed');
        equal(list[0].fromMode, 'manual', 'from');
        equal(list[0].mode, 'todo', 'to');
    });

    await test('switching modes pauses the timer and says so; Resume in the line continues the cycle', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(2 * MINUTE);
        await world.change(state => { state.data.routine[R].autoReset = true; });
        equal(world.data().running, null, 'paused');
        equal(world.notices.some(n => n.message === getLabel('plugin.taskTimerPausedOnModeChange')), true, 'said so');
        const line = world.line();
        equal(line.dataset.kind, TIMER_LINE_KIND.PAUSED, 'the line shows the paused cycle');
        line.querySelector('[data-timer-action="resume"]').click();
        await world.settle();
        equal(isCycleClockRunning(world.data(), R), true, 'resumed');
        equal(world.data().running.task, null, 'with no task');
        equal(world.line().dataset.kind, TIMER_LINE_KIND.RUNNING, 'Stop is back');
        world.advance(MINUTE);
        equal(getCycleElapsed(world.data(), R, world.clock.now), 3 * MINUTE, 'the same cycle');
    });

    await test('the first switch between To-Do and a cycle mode of a routine with times explains the separate times, once', async () => {
        const noteToTodo = getLabel('plugin.taskTimerModeNoteToTodo');
        const noteToCycle = getLabel('plugin.taskTimerModeNoteToCycle');
        const paused = getLabel('plugin.taskTimerPausedOnModeChange');
        const said = (world, message) => world.notices.filter(n => n.message === message);

        // No times yet: nothing to explain, and it is not used up.
        const world = await createWorld();
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        equal(world.notices.length, 0, 'a routine with no times says nothing');
        equal(hasSeenModeNote(world.data()), false, 'and the note is still to come');
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = false; });

        // Auto <-> Manual share their times: the short line only.
        await world.play('task-1');
        world.advance(2 * MINUTE);
        await world.change(state => { state.data.routine[R].autoReset = true; });
        equal(said(world, paused).length, 1, 'Manual to Auto: the usual line');
        equal(hasSeenModeNote(world.data()), false, 'not the note');

        // Paused cycle, then To-Do: the note, without the timer running.
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        equal(said(world, noteToTodo).length, 1, 'the note, with the timer paused');
        equal(said(world, noteToTodo)[0].duration, UI_TIMEOUTS.TASK_TIMER_MODE_NOTE, 'shown for longer');
        equal(said(world, noteToTodo)[0].type, 'info', 'as information');
        equal(hasSeenModeNote(world.data()), true, 'remembered in the timer\'s data');
        equal(world.appState.writes.filter(w => w.touchedPlugins).pop().options.system, true, 'written outside Undo');

        // Later switches: the usual line when the timer was running, nothing otherwise.
        await world.play('task-2');
        world.advance(MINUTE);
        const before = world.notices.length;
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = false; });
        equal(said(world, noteToCycle).length, 0, 'the note is not repeated the other way');
        equal(world.notices.length, before + 1, 'one notification');
        equal(world.notices[before].message, paused, 'the usual line');
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        equal(world.notices.length, before + 1, 'and nothing when nothing was running');
    });

    await test('the mode note from To-Do to a cycle mode also says a To-Do task that was being timed has stopped', async () => {
        const noteToCycle = getLabel('plugin.taskTimerModeNoteToCycle');
        const paused = getLabel('plugin.taskTimerPausedOnModeChange');
        const said = (world, message) => world.notices.filter(n => n.message === message);
        const world = await createWorld();
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = false; });
        equal(said(world, `${noteToCycle}\n\n${paused}`).length, 1, 'To-Do to a cycle mode, timer running');
        equal(said(world, paused).length, 0, 'not as a second notification');
        equal(world.data().running, null, 'fixture: the To-Do task stopped');
    });

    await test('a mode switch made by Undo does not use up the mode note', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.globalState.isPerformingUndoRedo = true;
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        world.globalState.isPerformingUndoRedo = false;
        equal(hasSeenModeNote(world.data()), false, 'not on an Undo');
    });

    await test('REGRESSION: Undo of a To-Do clear shows the task\'s time on its row again', async () => {
        const world = await createWorld({ strip: true });
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        await world.play('task-1');
        world.advance(3 * MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        const cleared = structuredClone(world.appState.get().data.routine[R].tasks[0]);
        world.globalState.isResetting = true;
        await world.change(state => { state.data.routine[R].tasks.splice(0, 1); });
        world.globalState.isResetting = false;
        equal(listTodoDone(world.data(), R).length, 1, 'fixture: filed as cleared');
        equal(world.strip(), null, 'fixture: no strip, no task in the list has a time');

        world.globalState.isPerformingUndoRedo = true;
        await world.change(state => { state.data.routine[R].tasks.unshift(cleared); });
        world.globalState.isPerformingUndoRedo = false;
        equal(listTodoDone(world.data(), R).length, 0, 'off the history');
        equal(getTodoTaskElapsed(world.data(), R, 'task-1', world.clock.now), 3 * MINUTE, 'the time is the task\'s again');
        equal(world.strip().querySelector('[role="timer"]').textContent, '3:00', 'and the Total shows it');
    });

    await test('REGRESSION: Undo of Reset Routine Progress leaves the cycle being timed alone', async () => {
        const world = await createWorld({ strip: true });
        await world.change(state => { state.data.routine[R].cycleCount = 5; });
        await world.play('task-1');
        world.advance(2 * MINUTE);
        const filed = listCycles(world.data(), R).length;
        await world.change(state => { state.data.routine[R].cycleCount = 0; });
        equal(world.data().running !== null, true, 'fixture: the reset itself leaves the timer running');
        world.globalState.isPerformingUndoRedo = true;
        await world.change(state => { state.data.routine[R].cycleCount = 5; });
        world.globalState.isPerformingUndoRedo = false;
        equal(listCycles(world.data(), R).length, filed, 'no cycle is filed');
        equal(world.data().running !== null, true, 'the timer is still running');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), 2 * MINUTE, 'and the task keeps its time');
    });

    await test('in To-Do mode the strip shows the Total and a cleared task\'s time moves to the Times tab', async () => {
        const world = await createWorld({ strip: true });
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        await world.play('task-1');
        equal(world.data().running.mode, RUN_MODE.TODO, 'a To-Do run');
        equal(world.strip().querySelector(`.${DOM_CLASSES.TASK_TIMER_LABEL}`).textContent, getLabel('plugin.taskTimerTotal'), 'Total');
        equal(world.stripButton('resume'), null, 'no Resume in To-Do mode');
        equal(world.stripButton('stop').getAttribute('aria-label'), getLabel('plugin.taskTimerStopTaskAria'), 'Stop names the task');
        world.advance(3 * MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        equal(world.data().running, null, 'checking it off ends its time');
        equal(world.noteTime('task-1'), '3:00', 'the row keeps its time');
        equal(world.strip().querySelector('[role="timer"]').textContent, '3:00', 'the Total still counts it');

        world.stripButton('history').click();
        equal(world.times().querySelector(`.${DOM_CLASSES.TASK_TIMER_HISTORY_SECTION}`).textContent, getLabel('plugin.taskTimerTodoSection'), 'To-Do section');
        equal(world.times().querySelector(`.${DOM_CLASSES.TASK_TIMER_TODO_LIST} .${DOM_CLASSES.TASK_TIMER_TASK_REASON}`).textContent, getLabel('plugin.taskTimerInList'), 'still in the list');

        await world.change(state => { state.data.routine[R].tasks.splice(0, 1); });
        equal(listTodoDone(world.data(), R)[0].elapsedMs, 3 * MINUTE, 'filed');
        equal(world.times().querySelector(`.${DOM_CLASSES.TASK_TIMER_TODO_LIST} .${DOM_CLASSES.TASK_TIMER_TASK_REASON}`).textContent, getLabel('plugin.taskTimerReasonTaskCleared'), 'shown as cleared');
        equal(world.strip(), null, 'no strip: no task in the list has a time');
        await world.closeHistory();
    });

    await test('REGRESSION: Undo of a cycle completion shows the task times again, paused, with a hint in the Times tab', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(2 * MINUTE);
        await world.play('task-1');
        // Complete Cycle, written as the app writes it (two updates, reset flag up).
        await world.change(state => { state.data.routine[R].tasks.forEach(task => { task.completed = true; }); });
        world.globalState.isResetting = true;
        await world.appState.update(state => { state.data.routine[R].tasks.forEach(task => { task.completed = false; }); }, true);
        await world.appState.update(state => { state.data.routine[R].cycleCount += 1; }, true);
        world.globalState.isResetting = false;
        await world.settle();
        equal(listCycles(world.data(), R).length, 1, 'fixture: the cycle was filed');
        equal(world.noteTime('task-1'), null, 'fixture: the new cycle shows no time yet');

        // Undo: the snapshot puts the tasks back checked and the count back.
        world.globalState.isPerformingUndoRedo = true;
        await world.appState.update(state => {
            state.data.routine[R].tasks.forEach(task => { task.completed = true; });
            state.data.routine[R].cycleCount -= 1;
        }, true);
        world.globalState.isPerformingUndoRedo = false;
        await world.settle();
        equal(hasOpenTiming(world.data(), R), true, 'the cycle is in progress again');
        equal(world.data().running, null, 'paused, not running');
        equal(world.noteTime('task-1'), '2:00', 'the task shows its time again');
        equal(world.line().dataset.kind, TIMER_LINE_KIND.PAUSED, 'the Help window shows it paused, with Resume');

        world.history.openModal(TASK_TIMER_HISTORY_TAB_ID);
        await world.settle();
        const hint = world.times().querySelector(`.${DOM_CLASSES.TASK_TIMER_HISTORY_HINT}`);
        equal(!!hint && !hint.hidden, true, 'the Times tab says what opening a cycle shows');
        equal(hint.textContent, getLabel('plugin.taskTimerHistoryHint'), 'in its words');
        await world.closeHistory();
    });

    await test('Clear this cycle\'s time, in the Times tab, asks and clears only the cycle in progress', async () => {
        const world = await createWorld({ strip: true });
        await world.play('task-1');
        world.advance(MINUTE);
        world.stripButton('history').click();
        const clear = () => world.times().querySelector('[data-timer-action="clear-cycle"]');
        equal(clear().textContent, getLabel('plugin.taskTimerClearCycle'), 'the button');
        world.answers.confirm = false;
        clear().click();
        await world.settle();
        equal(hasOpenTiming(world.data(), R), true, 'kept when the user cancels');
        world.answers.confirm = true;
        clear().click();
        await world.settle();
        equal(world.confirms[world.confirms.length - 1].destructive, true, 'asked as destructive');
        equal(hasOpenTiming(world.data(), R), false, 'cleared');
        equal(world.data().running, null, 'the clock stopped');
        equal(clear(), null, 'no cycle in progress, no button');
        equal(world.notices.some(n => n.message === getLabel('plugin.taskTimerCycleCleared')), true, 'notice');
        await world.closeHistory();
    });

    await test('the timer offers Clear Timer History in Reset Options while it is added', async () => {
        const world = await createWorld();
        await world.play('task-1');
        const reset = getPluginReset(TASK_TIMER_RESET_ID);
        if (!reset) throw new Error('no reset registered');
        equal(reset.pluginId, TASK_TIMER_ID, 'the timer\'s');
        equal(reset.labelKey, 'plugin.taskTimerClearAll', 'label');
        equal(await reset.run(), true, 'ran');
        await world.settle();
        equal(isEmptyTimer(world.data()), true, 'every time gone');
        equal(await world.controller.removePlugin(TASK_TIMER_ID), 'ok', 'removed');
        await world.settle();
        equal(getPluginResets().length, 0, 'gone with the plugin');
    });

    await test('the timer speaks the theme\'s words: a Fitness routine has Workout time', async () => {
        const world = await createWorld({ strip: true });
        setLabelResolverDependencies({ getActiveLens: () => THEME_DEFINITIONS.fitness, getRoutineLens: null }, { replace: true });
        try {
            await world.play('task-1');
            world.advance(MINUTE);
            await world.change(state => { state.data.routine[R].tasks[1].completed = true; });
            renderRoutineFooters(world.appState.get());
            const label = () => world.strip().querySelector(`.${DOM_CLASSES.TASK_TIMER_LABEL}`).textContent;
            equal(label(), 'Workout time', 'the strip');
            equal(getLabel('plugin.taskTimerThisCycle'), 'This workout', 'This workout');
            equal(getLabel('plugin.taskTimerCyclesSection'), 'Workouts', 'section title');
            equal(getLabel('plugin.taskTimerTodoSection'), 'To-Do exercises', 'To-Do section');
            equal(getLabel('plugin.taskTimerLastCycleTook', { vars: { time: '1:00' } }), 'Last timed workout took 1:00', 'last cycle line');
            equal(getLabel('plugin.taskTimerReasonCycleCompleted'), 'Workout completed', 'reason');
            equal(getLabel('plugin.taskTimerIntroTimeBodyHover').includes('{'), false, 'intro text fills in');
        } finally {
            setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
        }
    });

    await test('REGRESSION: switching the routine\'s theme redraws the strip in the new theme\'s words', async () => {
        // Dec 2026 review: after a theme switch the strip kept the old theme's
        // word ("cycle" or "check-in") until something else redrew it — a theme
        // change produced no plugin event. The lens follows the routine's
        // stored theme, as the app's does, and nothing here redraws by hand.
        const world = await createWorld({ strip: true });
        setLabelResolverDependencies({
            getActiveLens: () => THEME_DEFINITIONS[world.appState.get()?.data?.routine?.[R]?.theme] || null,
            getRoutineLens: null
        }, { replace: true });
        try {
            await world.play('task-1');
            world.advance(MINUTE);
            await world.change(state => { state.data.routine[R].tasks[1].completed = true; });
            renderRoutineFooters(world.appState.get());
            const label = () => world.strip().querySelector(`.${DOM_CLASSES.TASK_TIMER_LABEL}`).textContent;
            const classicWords = label();
            await world.change(state => { state.data.routine[R].theme = 'fitness'; });
            equal(label(), 'Workout time', `the strip after the switch (it read "${classicWords}" before)`);
        } finally {
            setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
        }
    });

    await test('REGRESSION: switching the routine\'s theme renames the Help window clock and the task time', async () => {
        // Dec 2026 review, after v2.725: the strip followed a theme switch,
        // but the Help window line kept "Check-in time" (it redraws only when
        // its kind or routine changes) and the task's time kept its old name.
        const world = await createWorld();
        setLabelResolverDependencies({
            getActiveLens: () => THEME_DEFINITIONS[world.appState.get()?.data?.routine?.[R]?.theme] || null,
            getRoutineLens: null
        }, { replace: true });
        try {
            await world.play('task-1');
            const line = world.line();
            if (!line) throw new Error('no Help window line');
            const label = () => world.line().querySelector(`.${DOM_CLASSES.TASK_TIMER_LABEL}`).textContent;
            const classicWords = label();
            const note = () => world.note('task-1').querySelector('[role="timer"]');
            const classicName = note().getAttribute('aria-label');
            await world.change(state => { state.data.routine[R].theme = 'fitness'; });
            equal(label(), 'Workout time', `the Help window clock after the switch (it read "${classicWords}" before)`);
            equal(world.line().querySelector('[data-timer-action="stop"]').getAttribute('aria-label'), getLabel('plugin.taskTimerStopAria'), 'Stop renamed too');
            equal(note().getAttribute('aria-label'), getLabel('plugin.taskTimerTaskTime'), 'the task time renamed');
            equal(note().getAttribute('aria-label') !== classicName, true, `in the Fitness words (it was "${classicName}")`);
            world.advance(MINUTE);
            const kept = world.line();
            equal(world.line(), kept, 'a tick still keeps the same line');
        } finally {
            setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
        }
    });

    await test('between cycles the strip says how long the last one took, in one sentence', async () => {
        const world = await createWorld({ strip: true });
        await world.play('task-1');
        world.advance(2 * MINUTE);
        await world.change(state => { state.data.routine[R].tasks.forEach(task => { task.completed = true; }); });
        world.globalState.isResetting = true;
        await world.appState.update(state => { state.data.routine[R].tasks.forEach(task => { task.completed = false; }); }, true);
        await world.appState.update(state => { state.data.routine[R].cycleCount += 1; }, true);
        world.globalState.isResetting = false;
        await world.settle();
        const label = world.strip().querySelector(`.${DOM_CLASSES.TASK_TIMER_LABEL}`);
        equal(label.textContent, getLabel('plugin.taskTimerLastCycleTook', { vars: { time: '2:00' } }), 'the sentence');
        equal(label.querySelector(`.${DOM_CLASSES.TASK_TIMER_TIME}`).textContent, '2:00', 'the time is marked as a time');
    });

    await test('the intro\'s cycle slide follows the open routine\'s mode', async () => {
        const world = await createWorld();
        const intro = getPluginIntro(TASK_TIMER_ID);
        equal(intro.slides[2].titleKey(), 'plugin.taskTimerIntroCycleTitle', 'cycle mode');
        equal(intro.slides[1].bodyKey(), 'plugin.taskTimerIntroTimerBody', 'the Timer starts again every cycle');
        await world.change(state => { state.data.routine[R].deleteCheckedTasks = true; });
        equal(intro.slides[2].titleKey(), 'plugin.taskTimerIntroTodoTitle', 'To-Do mode title');
        equal(intro.slides[2].bodyKey(), 'plugin.taskTimerIntroTodoBody', 'To-Do mode text');
        equal(intro.slides[1].bodyKey(), 'plugin.taskTimerIntroTimerBodyTodo', 'the Timer slide: only Reset starts it again');
        equal(intro.slides[3].bodyKey(), 'plugin.taskTimerIntroTimesBodyTodo', 'Times slide too');
        equal(intro.slides[2].render().querySelector(`.${DOM_CLASSES.TASK_TIMER_LABEL}`).textContent, getLabel('plugin.taskTimerTotal'), 'the picture says Total');
    });

    // === WHERE THE CYCLE TIME SHOWS ===
    resultsDiv.innerHTML += '<h4 class="test-section">📍 Where the times show</h4>';

    const lineTime = (line) => line.querySelector('[role="timer"]').textContent;

    await test('by default the cycle time rests in the Help window with Stop, and no strip is drawn', async () => {
        const world = await createWorld();
        await world.play('task-1');
        equal(world.timer().cycleTimePlace(), CYCLE_TIME_PLACE.LINE, 'place');
        const line = world.line();
        if (!line) throw new Error('no Help window line');
        equal(world.lineDef().id, TASK_TIMER_LINE_ID, 'the timer\'s line');
        equal(line.classList.contains(DOM_CLASSES.TASK_TIMER_LINE), true, 'class');
        equal(lineTime(line), '0:00', 'cycle time');
        equal(line.querySelector(`.${DOM_CLASSES.TASK_TIMER_TASK_NAME}`), null, 'the overall time only, not the task');
        equal(line.querySelector(`.${DOM_CLASSES.HELP_WINDOW_ICON}`) !== null, true, 'its icon is one Focus View hides');
        const stop = line.querySelector('[data-timer-action="stop"]');
        if (!stop) throw new Error('no Stop in the line');
        equal(stop.getAttribute('aria-label'), getLabel('plugin.taskTimerStopAria'), 'Stop is named');
        equal(world.strip(), null, 'no strip');
        equal(document.getElementById(DOM_IDS.ROUTINE_FOOTER_SLOT), null, 'no footer slot');

        world.advance(90 * SECOND);
        equal(world.line(), line, 'the same element on every draw');
        equal(lineTime(line), '1:30', 'a draw brings the time up to date');
        equal(line.querySelector('[data-timer-action="stop"]'), stop, 'Stop is not rebuilt under the user\'s finger');
        equal(world.lineDef().onTap({ routineId: R }), false, 'a tap on the running line is the window\'s (it steps on)');
        equal(world.lineDef().tapLabelKey({ routineId: R }), null, 'and the window names it');

        // Paused: the task stops, the cycle clock and its line go on.
        await world.play('task-1');
        equal(world.data().running.task, null, 'task paused');
        equal(isRoutineRunning(world.data(), R), true, 'cycle clock still running');
        equal(world.line(), line, 'line still there');

        world.advance(30 * SECOND);
        stop.click();
        await world.settle();
        equal(world.data().running, null, 'Stop stopped the clock');
        equal(world.line(), line, 'the line stays while the cycle is paused');
        equal(line.dataset.kind, TIMER_LINE_KIND.PAUSED, 'paused');
        const resume = line.querySelector('[data-timer-action="resume"]');
        if (!resume) throw new Error('no Resume in the paused line');
        equal(resume.getAttribute('aria-label'), getLabel('plugin.taskTimerResumeAria'), 'Resume is named');
        equal(line.querySelector(`.${DOM_CLASSES.TASK_TIMER_STATUS}`).textContent, getLabel('plugin.taskTimerPaused'), 'says Paused');
        equal(getCycleElapsed(world.data(), R, world.clock.now + 60 * MINUTE), 2 * MINUTE, 'cycle time kept');
        equal(getHistoryTabsForRoutine(world.appState.get(), R).length, 1, 'History has the Times tab');
    });

    await test('a task\'s time shows on its row while it runs and stays as its total until the cycle ends', async () => {
        const world = await createWorld();
        await world.play('task-1');
        const note = world.note('task-1');
        if (!note) throw new Error('no time on the running task\'s row');
        equal(note.dataset.taskNote, TASK_TIMER_NOTE_ID, 'the timer\'s note');
        equal(world.noteTime('task-1'), '0:00', 'time');
        equal(note.classList.contains(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING), true, 'marked as the one running');
        equal(note.querySelector('[role="timer"]').getAttribute('aria-label'), getLabel('plugin.taskTimerTaskTime'), 'named for screen readers');
        equal(world.note('task-2'), null, 'no note on a task that was not timed');

        world.advance(65 * SECOND);
        await world.play('task-2');
        equal(world.note('task-1'), note, 'updated in place');
        equal(world.noteTime('task-1'), '1:05', 'the first task keeps its total');
        equal(note.classList.contains(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING), false, 'no longer the one running');
        equal(world.note('task-2').classList.contains(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING), true, 'the second one is');

        world.advance(30 * SECOND);
        await world.change(state => { state.data.routine[R].tasks[1].completed = true; });
        equal(world.noteTime('task-2'), '0:30', 'a checked-off task keeps its time');
        equal(world.note('task-2').classList.contains(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING), false, 'and is not running');

        // The task list is rebuilt on every render: the notes come back from the stored times.
        world.card.querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_NOTE}`).forEach(el => el.remove());
        renderTaskNotes(world.appState.get());
        equal(world.noteTime('task-1'), '1:05', 'redrawn from state');
        equal(world.noteTime('task-2'), '0:30', 'redrawn from state');

        // The cycle ends: its task times are history, and the rows are clean.
        await world.change(state => { state.data.routine[R].tasks.forEach(task => { task.completed = true; }); });
        world.globalState.isResetting = true;
        await world.appState.update(state => {
            state.data.routine[R].tasks.forEach(task => { task.completed = false; });
            state.data.routine[R].cycleCount += 1;
        }, true);
        world.globalState.isResetting = false;
        await world.settle();
        equal(listCycles(world.data(), R).length, 1, 'cycle filed');
        equal(world.card.querySelector(`.${DOM_CLASSES.TASK_TIMER_NOTE}`), null, 'no times left on the rows');
        equal(world.line(), null, 'and no line');
    });

    await test('after a reload mid-run the Help window line asks; a tap opens the question, and putting it off leaves it asking', async () => {
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false });
        equal(world.timer().isAwaitingResume(), true, 'asking');
        const line = world.line();
        if (!line) throw new Error('no line');
        equal(line.classList.contains(DOM_CLASSES.TASK_TIMER_LINE_ASKING), true, 'asking class');
        equal(line.querySelector(`.${DOM_CLASSES.TASK_TIMER_MESSAGE}`).textContent, getLabel('plugin.taskTimerInterruptedLine'), 'what it says');
        equal(line.querySelector('button'), null, 'no Stop while it asks');
        equal(world.noteTime('task-1'), '5:00', 'the row shows the time up to the last checkpoint');
        equal(world.note('task-1').classList.contains(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING), false, 'not shown as running');
        equal(world.lineDef().tapLabelKey({ routineId: R }), 'plugin.taskTimerInterruptedAction', 'the tap is named for the keyboard button');

        // Not now (or Escape): nothing is counted or lost.
        equal(world.lineDef().onTap({ routineId: R }), true, 'the timer takes the tap');
        await world.settle();
        equal(world.chooses.length, 1, 'the question was asked');
        equal(world.chooses[0].choices.map(c => c.value).join(), 'keep,stop-at', 'the two answers');
        equal(world.chooses[0].choices[1].text, getLabel('plugin.taskTimerStopAt', { vars: { time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(T0 + 5 * MINUTE)) } }), 'Stop at names the checkpoint');
        equal(world.timer().isAwaitingResume(), true, 'still asking');
        equal(world.data().running.startedAt, T0, 'nothing changed');
        equal(world.data().running.checkpointAt, T0 + 5 * MINUTE, 'checkpoint untouched');

        world.answers.choose = 'keep';
        world.lineDef().onTap({ routineId: R });
        await world.settle();
        equal(world.timer().isAwaitingResume(), false, 'answered');
        equal(getCycleElapsed(world.data(), R, world.clock.now), 20 * MINUTE, 'time away counted');
        const running = world.line();
        equal(running.classList.contains(DOM_CLASSES.TASK_TIMER_LINE_ASKING), false, 'line back to the cycle time');
        equal(lineTime(running), '20:00', 'cycle time');
        if (!running.querySelector('[data-timer-action="stop"]')) throw new Error('Stop did not come back');
        equal(world.noteTime('task-1'), '20:00', 'the row counts the time away too');
    });

    await test('REGRESSION: after a reload mid-run, the task\'s own button asks the same question, then does what was pressed', async () => {
        // Dec 2026: the button answered "Stop at" silently, and only the Help
        // window asked. Pause on the interrupted task asks (this test); Play on
        // another task does too (the next).
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false });
        equal(world.timer().isAwaitingResume(), true, 'fixture: the run is waiting for an answer');
        world.answers.choose = null;   // Not now
        await world.play('task-1');
        equal(world.chooses.length, 1, 'Pause asked');
        equal(world.chooses[0].title, getLabel('plugin.taskTimerInterruptedTitle'), 'the same question as the Help window');
        equal(world.timer().isAwaitingResume(), true, 'Not now: still waiting');
        equal(world.data().running.task.taskId, 'task-1', 'Not now: nothing changed');

        world.answers.choose = 'keep';
        await world.play('task-1');
        equal(world.chooses.length, 2, 'asked again');
        equal(world.data().running.task, null, 'Keep running, then the Pause: the task is paused');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), 20 * MINUTE, 'the time away was counted');
    });

    await test('REGRESSION: after a reload mid-run, Play on another task asks first, then switches to it', async () => {
        // Answered Stop at: the run closes at the checkpoint, then that task starts.
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false });
        world.answers.choose = 'stop-at';
        await world.play('task-2');
        equal(world.chooses.length, 1, 'Play on another task asked first');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), 5 * MINUTE, 'only up to the checkpoint');
        equal(world.data().running.task.taskId, 'task-2', 'then the pressed task started');
        equal(world.timer().isAwaitingResume(), false, 'answered');
    });

    await test('Stop at, chosen from the Help window\'s question, closes the run at the last checkpoint', async () => {
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false });
        world.answers.choose = 'stop-at';
        world.lineDef().onTap({ routineId: R });
        await world.settle();
        equal(world.data().running, null, 'stopped');
        equal(getCycleElapsed(world.data(), R, world.clock.now), 5 * MINUTE, 'only the time up to the checkpoint');
        equal(world.timer().isAwaitingResume(), false, 'answered');
        equal(world.line().dataset.kind, TIMER_LINE_KIND.PAUSED, 'the line shows the paused cycle');
        equal(world.noteTime('task-1'), '5:00', 'the row keeps the task\'s time');
    });

    await test('with the Help window and the strip both off, the cycle clock runs only while a task is timed', async () => {
        const world = await createWorld({ helpWindow: false });
        await world.play('task-1');
        equal(world.timer().cycleTimePlace(), CYCLE_TIME_PLACE.NONE, 'place');
        equal(world.line(), null, 'no Help window line');
        equal(world.strip(), null, 'no strip');
        equal(world.noteTime('task-1'), '0:00', 'the row still shows the task\'s time');

        world.advance(MINUTE);
        await world.play('task-1');
        equal(world.data().running, null, 'Pause stopped the cycle clock with the task');
        equal(world.data().open[R].segments.filter(s => s.taskId === 'task-1')[0].endReason, END_REASON.MANUAL_PAUSE, 'recorded as a pause');

        world.advance(10 * MINUTE);
        await world.play('task-2');
        world.advance(2 * MINUTE);
        await world.change(state => { state.data.routine[R].tasks[1].completed = true; });
        equal(world.data().running, null, 'checking the running task off stopped the clock');

        equal(getCycleElapsed(world.data(), R, world.clock.now + 60 * MINUTE), 3 * MINUTE, 'the cycle total is the sum of the task times');
        equal(world.noteTime('task-1'), '1:00', 'first task');
        equal(world.noteTime('task-2'), '2:00', 'second task');
        equal(getHistoryTabsForRoutine(world.appState.get(), R).length, 1, 'History → Times has it');
    });

    await test('with nowhere to ask, a run found interrupted is closed at its last checkpoint', async () => {
        const doc = await interruptedDocument();
        const world = await createWorld({ document: doc, at: T0 + 20 * MINUTE, add: false, helpWindow: false });
        equal(world.timer().isAwaitingResume(), false, 'not asking');
        equal(world.data().running, null, 'closed');
        equal(getCycleElapsed(world.data(), R, world.clock.now), 5 * MINUTE, 'time up to the checkpoint');
        equal(world.chooses.length, 0, 'no question');
    });

    await test('the strip setting moves the cycle time between the Help window and the strip, and is the timer\'s own stored choice', async () => {
        const world = await createWorld();
        const listed = () => world.controller.listPlugins(R).find(plugin => plugin.id === TASK_TIMER_ID).settings;
        equal(listed().map(setting => `${setting.id}:${setting.value}`).join(),
            `${TASK_TIMER_STRIP_SETTING}:false,${TASK_TIMER_DEFAULT_LENGTH_SETTING}:300,${TASK_TIMER_LINK_SETTING}:true,${TASK_TIMER_START_NEXT_SETTING}:false`, 'offered, at their defaults');
        equal(getPluginNamespace(world.appState.get(), TASK_TIMER_ID).settings, undefined, 'nothing stored until it is changed');
        await world.play('task-1');
        equal(!!world.line(), true, 'in the Help window');

        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_STRIP_SETTING, true), 'ok', 'switched on');
        await world.settle();
        equal(world.timer().cycleTimePlace(), CYCLE_TIME_PLACE.STRIP, 'place');
        equal(world.line(), null, 'the Help window is left alone');
        if (!world.strip() || !world.stripButton('stop')) throw new Error('the strip did not appear with Stop');
        equal(getPluginNamespace(world.appState.get(), TASK_TIMER_ID).settings[TASK_TIMER_STRIP_SETTING], true, 'stored in the timer\'s section');
        equal(listed()[0].value, true, 'listed as on');
        equal(isRoutineRunning(world.data(), R), true, 'the timer kept running through the change');
        equal(world.noteTime('task-1'), '0:00', 'the row keeps its time');

        equal(await world.controller.setSetting(TASK_TIMER_ID, 'nonsense', true), 'unknown', 'a setting the catalog does not list is refused');
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_STRIP_SETTING, 'yes'), 'unknown', 'only on or off');
        equal(await world.controller.setSetting('sampleButton', TASK_TIMER_STRIP_SETTING, true), 'unknown', 'not another plugin\'s setting');

        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_STRIP_SETTING, false), 'ok', 'switched off');
        await world.settle();
        equal(world.strip(), null, 'strip gone');
        equal(!!world.line(), true, 'back in the Help window');
    });

    await test('with the Help window off and the strip on, the strip shows the cycle time and Pause leaves the clock running', async () => {
        const world = await createWorld({ strip: true, helpWindow: false });
        await world.play('task-1');
        equal(world.timer().cycleTimePlace(), CYCLE_TIME_PLACE.STRIP, 'place');
        equal(world.line(), null, 'no Help window line');
        world.advance(MINUTE);
        await world.play('task-1');
        equal(isRoutineRunning(world.data(), R), true, 'the cycle clock runs on: the strip shows it and can stop it');
        world.stripButton('stop').click();
        await world.settle();
        equal(world.data().running, null, 'stopped from the strip');
    });

    await test('switching the Help window off while a task is paused stops the clock nobody can see', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(MINUTE);
        await world.play('task-1');
        equal(isRoutineRunning(world.data(), R), true, 'paused with the cycle clock running, in the Help window');

        world.advance(MINUTE);
        await world.change(state => { state.settings.customColors = { showHelpWindow: false }; });
        // Not a plugin event: the timer notices on its next tick.
        await new Promise(resolve => setTimeout(resolve, 1300));
        await world.settle();
        equal(world.data().running, null, 'clock stopped');
        equal(getCycleElapsed(world.data(), R, world.clock.now + 60 * MINUTE), 2 * MINUTE, 'time up to that moment is kept');
    });

    await test('the timer\'s catalog entry offers its settings, each in its place, at its default, with labels that exist', () => {
        const settings = getPluginSettingDefinitions(getCatalogEntry(TASK_TIMER_ID, { devHost: false }));
        equal(settings.map(setting => `${setting.id}@${setting.place}`).join(),
            `${TASK_TIMER_STRIP_SETTING}@${PLUGIN_SETTING_PLACES.LAYOUT},${TASK_TIMER_DEFAULT_LENGTH_SETTING}@${PLUGIN_SETTING_PLACES.SETTINGS},${TASK_TIMER_LINK_SETTING}@${PLUGIN_SETTING_PLACES.SETTINGS},${TASK_TIMER_START_NEXT_SETTING}@${PLUGIN_SETTING_PLACES.SETTINGS}`,
            'the ids the plugin reads: what shows in Layout, what it does in Settings');
        for (const setting of settings) {
            // Timer Also Starts the Stopwatch is on: a Timer's time goes into History unless the user parts them.
            // Default Timer Length is a length: 5:00.
            const wanted = setting.id === TASK_TIMER_DEFAULT_LENGTH_SETTING ? 300 : setting.id === TASK_TIMER_LINK_SETTING;
            equal(setting.default, wanted, `${setting.id} defaults to ${wanted}`);
            equal(getLabel(setting.labelKey) !== setting.labelKey, true, `${setting.id} label resolves`);
            equal(getLabel(setting.descriptionKey) !== setting.descriptionKey, true, `${setting.id} description resolves`);
        }
        equal(getPluginSettingDefinitions(getCatalogEntry('sampleButton', { devHost: true })).length, 0, 'a plugin without settings');
        equal(getPluginSettingDefinitions(null).length, 0, 'an unknown plugin');
    });

    // === STOPWATCH AND TIMER: THE BUTTONS A ROUTINE SHOWS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔘 Stopwatch and Timer buttons</h4>';

    await test('model: each routine chooses its buttons; never chosen means Stopwatch on, Timer off; stored only when it differs', () => {
        const data = ensureTimerData({});
        equal(isButtonShown(data, R, TIMER_BUTTON.STOPWATCH), true, 'Stopwatch on by default');
        equal(isButtonShown(data, R, TIMER_BUTTON.COUNTDOWN), false, 'Timer off by default');
        equal(setButtonShown(data, R, TIMER_BUTTON.STOPWATCH, true), false, 'choosing the default changes nothing');
        equal(data.buttons, undefined, 'nothing stored for a choice that is the default');
        equal(setButtonShown(data, R, TIMER_BUTTON.COUNTDOWN, true), true, 'Timer on');
        equal(setButtonShown(data, R, TIMER_BUTTON.STOPWATCH, false), true, 'Stopwatch off');
        equal(JSON.stringify(data.buttons), JSON.stringify({ [R]: { countdown: true, stopwatch: false } }), 'stored per routine');
        equal(isButtonShown(data, 'routine-b', TIMER_BUTTON.COUNTDOWN), false, 'another routine keeps the default');
        equal(setButtonShown(data, R, 'nonsense', true), false, 'an unknown button is refused');
        setButtonShown(data, R, TIMER_BUTTON.COUNTDOWN, false);
        equal(showsAnyButton(data, R), false, 'none left');
        equal(isButtonShown({ buttons: { [R]: { stopwatch: 'yes' } } }, R, TIMER_BUTTON.STOPWATCH), true, 'a damaged choice reads as the default');
        forgetReplacedRoutine(data, R);
        equal(data.buttons[R], undefined, 'a replaced routine starts on the defaults');
    });

    await test('model: shown again in a routine with no button left, the Stopwatch comes back', () => {
        const data = ensureTimerData({});
        setButtonShown(data, R, TIMER_BUTTON.STOPWATCH, false);
        applyEvents(data, events(T0, 'user', { type: 'pluginShown' }), T0);
        equal(isButtonShown(data, R, TIMER_BUTTON.STOPWATCH), true, 'Stopwatch back');
        setButtonShown(data, R, TIMER_BUTTON.COUNTDOWN, true);
        setButtonShown(data, R, TIMER_BUTTON.STOPWATCH, false);
        applyEvents(data, events(T0, 'user', { type: 'pluginShown' }), T0);
        equal(isButtonShown(data, R, TIMER_BUTTON.STOPWATCH), false, 'a routine with the Timer on keeps its choice');
    });

    await test('the Stopwatch is a chosen button: the task list draws it only where the routine has it on', async () => {
        const world = await createWorld();
        const choices = getTaskOptionChoices(TASK_TIMER_ID);
        equal(choices.map(def => def.id).join(), `${TASK_TIMER_OPTION_ID},${TASK_TIMER_COUNTDOWN_OPTION_ID}`, 'the Stopwatch and the Timer are the timer\'s chosen buttons');
        const stopwatch = choices[0];
        equal(getLabel(choices[1].choice.nameKey), 'Timer', 'the second is the Timer');
        equal(choices[1].choice.defaultShown, false, 'off by default');
        equal(isTaskOptionChosen(choices[1], R), false, 'not drawn until chosen');
        equal(getLabel(stopwatch.choice.nameKey), 'Stopwatch', 'named Stopwatch');
        equal(stopwatch.choice.defaultShown, true, 'on by default');
        equal(isTaskOptionChosen(stopwatch, R), true, 'on in the routine');
        equal(await stopwatch.choice.setShown(R, false), true, 'turned off');
        equal(getTaskOptionsForRoutine(world.appState.get(), R).length, 0, 'not drawn');
        equal(await stopwatch.choice.setShown(R, true), true, 'turned on');
        equal(getTaskOptionsForRoutine(world.appState.get(), R).map(def => def.id).join(), TASK_TIMER_OPTION_ID, 'drawn again');
        equal(getLabel('plugin.taskTimerStart'), 'Start stopwatch', 'its button says what it starts');
    });

    await test('Customize Task Buttons: Task Timer is a box with a Stopwatch row; unchecking the last row hides the timer in the routine, checking shows it', async () => {
        const world = await createWorld();
        const rendered = [];
        setTaskOptionsCustomizerDependencies({
            AppState: world.appState, appInit: null, showNotification: () => {},
            renderTaskList: async () => { rendered.push(1); },
            safeAddEventListener: (el, type, fn, opts) => el.addEventListener(type, fn, opts),
            showTaskOptionsTourNotification: null,
            pluginController: () => world.controller
        });
        const customizer = new TaskOptionsCustomizer();
        await customizer.showCustomizationModal(R);
        const modal = document.getElementById('task-options-customizer-modal');
        try {
            const host = modal.querySelector('#task-options-plugins');
            const box = host.querySelector(`.plugin-option-box[data-plugin-id="${TASK_TIMER_ID}"]`);
            equal(!!box, true, 'Task Timer has a box');
            equal(!!box.querySelector(`[data-plugin-remove="${TASK_TIMER_ID}"]`), true, 'with Remove');
            equal(!!box.querySelector('[data-plugin-toggle]'), false, 'and no plugin-wide checkbox');
            const row = () => host.querySelector(`[data-plugin-choice-toggle="${TASK_TIMER_OPTION_ID}"]`);
            equal(row().checked, true, 'Stopwatch row checked');
            equal(row().closest('.task-option-item').querySelector('.option-label').textContent, 'Stopwatch', 'named Stopwatch');

            row().click();
            const deadline = Date.now() + 3000;
            while (world.controller.listPlugins(R).find(p => p.id === TASK_TIMER_ID).shownInRoutine && Date.now() < deadline) {
                await new Promise(resolve => setTimeout(resolve, 20));
            }
            equal(world.controller.listPlugins(R).find(p => p.id === TASK_TIMER_ID).shownInRoutine, false, 'the last button off hides the timer here');
            equal(row().checked, false, 'redrawn unchecked');

            row().click();
            const back = Date.now() + 3000;
            while (!world.controller.listPlugins(R).find(p => p.id === TASK_TIMER_ID).shownInRoutine && Date.now() < back) {
                await new Promise(resolve => setTimeout(resolve, 20));
            }
            await world.settle();
            equal(world.controller.listPlugins(R).find(p => p.id === TASK_TIMER_ID).shownInRoutine, true, 'checking it shows the timer again');
            equal(row().checked, true, 'redrawn checked');
            equal(getTaskOptionsForRoutine(world.appState.get(), R).map(def => def.id).join(), TASK_TIMER_OPTION_ID, 'and the Stopwatch is drawn');
        } finally {
            customizer.closeModal(modal);
        }
    });

    // === THE COUNTDOWN (the Timer button): THE RULES ===
    resultsDiv.innerHTML += '<h4 class="test-section">⏳ Countdown rules</h4>';

    await test('model: a task has a Timer only once the hourglass adds one; its length is the task\'s, else the default', () => {
        equal(countdownSecondsOf(null), 300, 'no value: 5 minutes');
        equal(countdownSecondsOf(null, 900), 900, 'no value: the Default Timer Length given');
        equal(countdownSecondsOf({ countdownSeconds: 1500 }, 900), 1500, 'a set length wins');
        for (const bad of [0, -5, 1.5, '60', 86400, null]) equal(countdownSecondsOf({ countdownSeconds: bad }), 300, `unusable ${JSON.stringify(bad)} reads as the default`);
        equal(JSON.stringify(withCountdownSeconds(null, 1500)), JSON.stringify({ countdownOn: true, countdownSeconds: 1500 }), 'Edit timer stores the length');
        equal(withCountdownSeconds({ countdownSeconds: 1500 }, 300).countdownSeconds, 300, 'even the 5:00 default: a task\'s Timer keeps its own length');
        equal(withCountdownSeconds({ other: 1 }, 300).other, 1, 'other keys kept');
        equal(withCountdownSeconds(null, 99999).countdownSeconds, 86399, 'kept under 24 hours');

        equal(hasCountdown(null), false, 'a task nobody gave one: no Timer');
        equal(hasCountdown({ countdownSeconds: 1500 }), true, 'stored before Dec 2026 with a length the user set: keeps its Timer');
        equal(hasCountdown({ countdownSeconds: 0 }), false, 'a damaged length is no Timer');
        const added = withCountdownShown(null, true, 600);
        equal(JSON.stringify(added), JSON.stringify({ countdownOn: true, countdownSeconds: 600 }), 'added at the default it is given, kept on the task');
        const off = withCountdownShown({ countdownOn: true, countdownSeconds: 1500 }, false);
        equal(hasCountdown(off), false, 'taken off');
        equal(off.countdownSeconds, 1500, '…keeping its length');
        equal(withCountdownShown(off, true, 300).countdownSeconds, 1500, 'added again: the length it had, not the default');
    });

    await test('model: Timer ▶ counts down on its own clock: no Stopwatch, no task time, one Timer at a time', () => {
        const data = ensureTimerData({});
        equal(armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 }), true, 'armed with nothing timed');
        equal(armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 }), false, 'once');
        equal(data.running, null, 'the Stopwatch and the cycle clock are not started');
        equal(getTaskElapsed(data, R, 'task-1', T0 + 3 * MINUTE), 0, 'no task time is recorded');
        equal(JSON.stringify(getRunningCountdown(data)), JSON.stringify({ routineId: R, taskId: 'task-1' }), 'the one counting');
        equal(getCountdownSpent(data, R, 'task-1', T0 + 3 * MINUTE), 3 * MINUTE, 'counts from its start');
        equal(getCountdownRemaining(data, R, 'task-1', 300, T0 + 3 * MINUTE), 2 * MINUTE, 'remaining');
        equal(pauseCountdown(data, { routineId: R, taskId: 'task-1', now: T0 + 4 * MINUTE }), true, 'Timer pause');
        equal(isCountdownRunning(data, R, 'task-1'), false, 'paused');
        equal(isCountdownStarted(data, R, 'task-1'), true, 'started: Set reads Reset');
        equal(getCountdownSpent(data, R, 'task-1', T0 + 60 * MINUTE), 4 * MINUTE, 'keeps what it used, and stays put');

        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 + 10 * MINUTE });
        equal(isCountdownRunning(data, R, 'task-1'), false, 'the Stopwatch does not start the Timer');
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 + 10 * MINUTE });
        pauseTask(data, { now: T0 + 11 * MINUTE });
        equal(isCountdownRunning(data, R, 'task-1'), true, 'the Stopwatch\'s pause leaves the Timer counting');
        startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + 12 * MINUTE });
        equal(isCountdownRunning(data, R, 'task-1'), true, 'the Stopwatch on another task leaves it too');
        armCountdown(data, { routineId: R, taskId: 'task-2', now: T0 + 12 * MINUTE });
        equal(isCountdownRunning(data, R, 'task-1'), false, 'another Timer started pauses it: one at a time');
        equal(getCountdownSpent(data, R, 'task-1', T0 + 30 * MINUTE), 6 * MINUTE, 'with what it used');
        equal(getCountdownRemaining(data, R, 'task-1', 240, T0), -2 * MINUTE, 'past zero reads as over');
        equal(resetCountdown(data, { routineId: R, taskId: 'task-1' }), true, 'Reset');
        equal(isCountdownStarted(data, R, 'task-1'), false, 'back at full length');
        equal(resetCountdown(data, { routineId: R, taskId: 'task-2' }), true, 'Reset while counting');
        equal('countdowns' in data, false, 'nothing left stored');
    });

    await test('model: a routine switch, a mode change and the plugin hidden pause the Timer; the Stopwatch is not started', () => {
        const data = ensureTimerData({});
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 });
        applyEvents(data, [{ type: 'routineSwitched', fromRoutineId: R, toRoutineId: 'routine-b', source: 'user', occurredAt: T0 + MINUTE }], T0);
        equal(getCountdownSpent(data, R, 'task-1', T0 + 9 * MINUTE), MINUTE, 'switched away: paused');
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 + 2 * MINUTE });
        applyEvents(data, [{ type: 'routineSwitched', fromRoutineId: 'routine-b', toRoutineId: R, source: 'user', occurredAt: T0 + 3 * MINUTE }], T0);
        equal(isCountdownRunning(data, R, 'task-1'), true, 'a switch to its own routine leaves it');
        applyEvents(data, events(T0 + 4 * MINUTE, 'user', { type: 'routineModeChanged', mode: 'auto', fromMode: 'manual' }), T0);
        equal(getCountdownSpent(data, R, 'task-1', T0 + 9 * MINUTE), 3 * MINUTE, 'a mode change pauses it');
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 + 5 * MINUTE });
        applyEvents(data, events(T0 + 6 * MINUTE, 'user', { type: 'pluginHidden', pluginId: TASK_TIMER_ID }), T0);
        equal(getCountdownSpent(data, R, 'task-1', T0 + 9 * MINUTE), 4 * MINUTE, 'the plugin hidden pauses it');
        equal(data.running, null, 'none of it started the Stopwatch');
    });

    await test('model: a Timer alone checked off pauses; with Start the Next Task it goes on to the next Timer, never to the Stopwatch', () => {
        const data = ensureTimerData({});
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 });
        applyEvents(data, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0 + MINUTE,
            { nextTask: { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water', countdown: true } });
        equal(getCountdownSpent(data, R, 'task-1', T0 + 9 * MINUTE), MINUTE, 'checked off: paused where it was');
        equal(isCountdownRunning(data, R, 'task-2'), true, 'the next task\'s Timer starts');
        equal(data.running, null, 'and the Stopwatch does not');
        const other = ensureTimerData({});
        startTask(other, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        armCountdown(other, { routineId: R, taskId: 'task-3', now: T0 });
        applyEvents(other, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0 + MINUTE,
            { nextTask: { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water', countdown: true } });
        equal(other.running.task.taskId, 'task-2', 'the Stopwatch goes on to the next task');
        equal(isCountdownRunning(other, R, 'task-3'), true, 'and a Timer on another task is left alone');
        equal(isCountdownRunning(other, R, 'task-2'), false, 'the next task\'s Timer waits: starting it would pause the one counting');
        const linked = ensureTimerData({});
        armCountdown(linked, { routineId: R, taskId: 'task-1', now: T0 });
        applyEvents(linked, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0 + MINUTE,
            { nextTask: { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water', countdown: true, linked: true } });
        equal(isCountdownRunning(linked, R, 'task-2'), true, 'linked: the next Timer starts');
        equal(linked.running.task.taskId, 'task-2', 'linked: with its Stopwatch, as a press would');
    });

    await test('model: checking off and unchecking leave the countdown; a cycle\'s end and a task leaving the list reset it', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 });
        applyEvents(data, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0 + MINUTE);
        equal(getCountdownSpent(data, R, 'task-1', T0 + 9 * MINUTE), MINUTE, 'checked off: stopped where it was');
        applyEvents(data, events(T0 + 2 * MINUTE, 'user', { type: 'taskUncompleted', taskId: 'task-1', mode: 'auto' }), T0 + 2 * MINUTE);
        equal(isCountdownStarted(data, R, 'task-1'), true, 'unchecked by hand: kept');
        applyEvents(data, events(T0 + 3 * MINUTE, 'reset', { type: 'taskUncompleted', taskId: 'task-2', mode: 'auto' }), T0 + 3 * MINUTE);
        equal(isCountdownStarted(data, R, 'task-1'), false, 'a cycle\'s reset puts every Timer of the routine back');

        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 + 4 * MINUTE });
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 + 4 * MINUTE });
        applyEvents(data, events(T0 + 5 * MINUTE, 'user', { type: 'taskRemoved', taskId: 'task-1', mode: 'auto', wasCompleted: false }), T0 + 5 * MINUTE);
        equal(isCountdownStarted(data, R, 'task-1'), false, 'deleted: gone');

        startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 + 6 * MINUTE });
        armCountdown(data, { routineId: R, taskId: 'task-2', now: T0 + 6 * MINUTE });
        applyEvents(data, events(T0 + 7 * MINUTE, 'user', { type: 'cycleCompleted', mode: 'auto', cycleCount: 5 }), T0 + 7 * MINUTE);
        equal(isCountdownStarted(data, R, 'task-2'), false, 'a completed cycle resets them');

        const todo = ensureTimerData({});
        startTask(todo, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0, mode: 'todo' });
        armCountdown(todo, { routineId: R, taskId: 'task-1', now: T0 });
        applyEvents(todo, events(T0 + MINUTE, 'reset', { type: 'taskUncompleted', taskId: 'task-1', mode: 'todo' }), T0 + MINUTE);
        equal(isCountdownStarted(todo, R, 'task-1'), true, 'To-Do mode has no cycle: only Reset resets');
    });

    await test('model: how each Timer went is filed with its cycle; a cycle of Timers only is filed too, and is not a timed cycle', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0, seconds: 300, text: 'Stretch' });
        equal(JSON.stringify(countdownResults(data, R, T0 + 2 * MINUTE)['task-1']), JSON.stringify({ lengthS: 300, spentMs: 2 * MINUTE, text: 'Stretch' }), 'counted to now while it counts');
        armCountdown(data, { routineId: R, taskId: 'task-2', now: T0 + 3 * MINUTE, seconds: 60, text: 'Drink water' });   // pauses task-1 at 3:00
        equal(finishCycle(data, { routineId: R, now: T0 + 5 * MINUTE, reason: END_REASON.ROUTINE_RESET }), true, 'filed');
        const record = data.cycles[R][0];
        equal(record.timers['task-1'].spentMs, 3 * MINUTE, 'task-1: 3:00 of its 5:00');
        equal(record.timers['task-2'].spentMs, 2 * MINUTE, 'task-2: two minutes of a one-minute Timer: over');
        equal(isTimedCycle(record), true, 'a Stopwatch time of its own');

        const only = ensureTimerData({});
        armCountdown(only, { routineId: R, taskId: 'task-1', now: T0, seconds: 300, text: 'Stretch' });
        equal(finishCycle(only, { routineId: R, now: T0 + MINUTE, reason: END_REASON.ROUTINE_RESET }), true, 'a cycle of Timers only is filed');
        equal(only.cycles[R][0].timersOnly, true, 'marked');
        equal(only.cycles[R][0].timers['task-1'].text, 'Stretch', 'with the task\'s name');
        equal(isTimedCycle(only.cycles[R][0]), false, '"Last timed cycle took" skips it');
        const none = ensureTimerData({});
        equal(finishCycle(none, { routineId: R, now: T0, reason: END_REASON.ROUTINE_RESET }), false, 'no Timer, no Stopwatch: nothing filed');
    });

    await test('model: a To-Do task cleared files its Timer, even alone; a cycle\'s reset taking a task off keeps its Timer for the cycle', () => {
        const todo = ensureTimerData({});
        armCountdown(todo, { routineId: R, taskId: 'task-1', now: T0, seconds: 300, text: 'Stretch' });
        applyEvents(todo, events(T0 + MINUTE, 'user', { type: 'taskRemoved', taskId: 'task-1', mode: 'todo', wasCompleted: true, text: 'Stretch' }), T0 + MINUTE);
        const filed = listTodoDone(todo, R)[0];
        equal(filed && filed.timersOnly, true, 'filed with no Stopwatch time');
        equal(filed.timer.spentMs, MINUTE, 'with how its Timer went');
        equal(isCountdownStarted(todo, R, 'task-1'), false, 'and back to full length');

        const deleted = ensureTimerData({});
        armCountdown(deleted, { routineId: R, taskId: 'task-1', now: T0, seconds: 300 });
        applyEvents(deleted, events(T0 + MINUTE, 'user', { type: 'taskRemoved', taskId: 'task-1', mode: 'auto', wasCompleted: false }), T0 + MINUTE);
        equal(listTodoDone(deleted, R).length, 0, 'in a cycle mode a deleted task files no To-Do row');

        const cycle = ensureTimerData({});
        armCountdown(cycle, { routineId: R, taskId: 'task-1', now: T0, seconds: 300 });
        applyEvents(cycle, events(T0 + MINUTE, 'reset', { type: 'taskRemoved', taskId: 'task-1', mode: 'auto', wasCompleted: true }), T0 + MINUTE);
        equal(isCountdownStarted(cycle, R, 'task-1'), true, 'taken off by the cycle\'s reset: kept for the cycle to file');
    });

    await test('model: a countdown armed in the stored data counts on from its start; damaged values read as none', () => {
        const data = ensureTimerData({ countdowns: { [R]: { 'task-1': { spentMs: MINUTE, armedAt: T0 } } } });
        equal(isCountdownRunning(data, R, 'task-1'), true, 'its own clock: no run needed');
        equal(getCountdownSpent(data, R, 'task-1', T0 + 30 * MINUTE), 31 * MINUTE, 'what it used, plus since its start');
        const damaged = ensureTimerData({ countdowns: { [R]: { 'task-1': { spentMs: 'x', armedAt: 'y' } } } });
        equal(isCountdownRunning(damaged, R, 'task-1'), false, 'a damaged start is not counting');
        equal(getCountdownSpent(damaged, R, 'task-1', T0), 0, 'damaged values read as none');
        equal(damaged.countdowns[R]['task-1'].spentMs, 'x', 'and reading writes nothing');
    });

    await test('model: an interrupted Stopwatch run leaves the Timer counting; Clear Timer History and a replaced routine reset it', () => {
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 });
        checkpoint(data, T0 + 2 * MINUTE);
        closeInterrupted(data);
        equal(isCountdownRunning(data, R, 'task-1'), true, 'the Stopwatch run closed at its checkpoint; the Timer counts on');
        forgetReplacedRoutine(data, R);
        equal(isCountdownStarted(data, R, 'task-1'), false, 'replaced routine');
        armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 });
        equal(clearAllTimes(data), true, 'cleared');
        equal('countdowns' in data, false, 'Clear Timer History');
    });

    await test('model: start-next: the next task\'s Timer starts too when it has one, whichever clock timed this task', () => {
        for (const countdown of [true, false]) {
            const data = ensureTimerData({});
            startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
            armCountdown(data, { routineId: R, taskId: 'task-1', now: T0 });
            applyEvents(data, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0 + MINUTE,
                { nextTask: { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water', countdown } });
            equal(data.running.task.taskId, 'task-2', 'the next task is timed');
            equal(isCountdownRunning(data, R, 'task-2'), countdown, `its Timer runs: ${countdown}`);
        }
        const data = ensureTimerData({});
        startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(data, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0 + MINUTE,
            { nextTask: { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water', countdown: true, seconds: 120 } });
        equal(data.running.task.taskId, 'task-2', 'timed with the Stopwatch: the Stopwatch moves on');
        equal(isCountdownRunning(data, R, 'task-2'), true, 'and the next task\'s Timer starts with it (the owner\'s call, Dec 2026)');
        equal(countdownResults(data, R, T0 + 2 * MINUTE)['task-2'].lengthS, 120, 'at its own length, kept for History');
        const idle = ensureTimerData({});
        applyEvents(idle, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0 + MINUTE,
            { nextTask: { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water', countdown: true } });
        equal(isCountdownRunning(idle, R, 'task-2'), false, 'a task checked off with neither clock running starts nothing');
    });

    // === THE TIMER ON THE PAGE ===
    resultsDiv.innerHTML += '<h4 class="test-section">⏳ The Timer on the page</h4>';

    /** A world with the Timer chosen in the routine (the Stopwatch too, unless `stopwatch: false`). */
    /** …and `linked: false` turns Timer Also Starts the Stopwatch off (it is on by default). */
    /** …and every task a Timer (the hourglass pressed on each), unless `timers: false`. */
    async function timerWorld({ stopwatch = true, linked = true, timers = true, ...options } = {}) {
        const world = await createWorld(options);
        if (timers) await world.change(state => state.data.routine[R].tasks.forEach(task => { task.plugins = { taskTimer: { countdownOn: true } }; }));
        const [stopwatchDef, timerDef] = getTaskOptionChoices(TASK_TIMER_ID);
        equal(await timerDef.choice.setShown(R, true), true, 'Timer chosen');
        if (!stopwatch) equal(await stopwatchDef.choice.setShown(R, false), true, 'Stopwatch off');
        if (!linked) equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_LINK_SETTING, false), 'ok', 'Timer Also Starts the Stopwatch off');
        renderTaskNotes(world.appState.get());
        await world.settle();
        return world;
    }

    await test('the hourglass gives one task its countdown at the Default Timer Length, says so with Change, and takes it off keeping the length', async () => {
        const world = await timerWorld({ timers: false });
        const ctx = { taskId: 'task-1', routineId: R };
        const hourglass = getTaskOption(TASK_TIMER_COUNTDOWN_OPTION_ID);
        for (const id of ['task-1', 'task-2', 'task-3']) equal(world.countdown(id), null, `${id}: no countdown until the hourglass adds one`);
        equal(hourglass.isPressed(ctx), false, 'the hourglass is not pressed');
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_DEFAULT_LENGTH_SETTING, 600), 'ok', 'Default Timer Length 10:00');
        await hourglass.onClick(ctx);
        await world.settle();
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '10:00', 'task-1 has its countdown, at the default');
        equal(world.countdown('task-2'), null, 'task-2 still has none');
        equal(hourglass.isPressed(ctx), true, 'pressed');
        equal(!!world.countdownPlay('task-1'), true, 'with its own play button');
        const added = world.notices.find(n => n.message.startsWith('Timer added'));
        equal(added?.message, getLabel('plugin.taskTimerAdded', { vars: { name: 'Stretch', time: '10:00' } }), 'the notice says so');
        equal(/the time to change it\.$/.test(added.message), true, 'and how to change it later: the time itself');
        equal(added?.duration, UI_TIMEOUTS.TASK_TIMER_ADDED, 'long enough to reach its button');
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_DEFAULT_LENGTH_SETTING, 900), 'ok', 'the default changed later');
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '10:00', 'a Timer already added keeps its length');

        await hourglass.onClick(ctx);
        await world.settle();
        renderTaskNotes(world.appState.get());
        equal(world.countdown('task-1'), null, 'not started: taken off without asking');
        equal(world.confirms.length, 0, 'no question');
        await hourglass.onClick(ctx);
        await world.settle();
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '10:00', 'added again: its own length, not the new default');

        await world.timer().toggleCountdown(ctx);
        await world.settle();
        world.answers.confirm = false;
        await hourglass.onClick(ctx);
        await world.settle();
        equal(world.confirms.length, 1, 'started: asked first');
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'Cancel: it counts on');
        world.answers.confirm = true;
        await hourglass.onClick(ctx);
        await world.settle();
        renderTaskNotes(world.appState.get());
        equal(world.countdown('task-1'), null, 'Remove: gone');
        equal(isCountdownStarted(world.data(), R, 'task-1'), false, 'back at full length');
        equal(getRunningTask(world.data(), R), null, 'and, linked, its Stopwatch paused as a Reset would');
    });

    await test('a task given its Timer shows it at full length: its time edits it, then play; no Reset until it starts', async () => {
        const plain = await createWorld();
        equal(plain.countdown('task-1'), null, 'not chosen: no countdown');
        await plain.controller.removePlugin?.(TASK_TIMER_ID);
        const world = await timerWorld();
        for (const id of ['task-1', 'task-2', 'task-3']) {
            equal(world.countdownTime(id), '5:00', `${id}: 5 minutes`);
            equal(world.countdownEdit(id)?.dataset.taskTimerCountdown, COUNTDOWN_ACTION.SET, `${id}: the time edits it`);
            equal(world.countdownEdit(id).getAttribute('aria-label'), 'Edit timer: 5:00', 'named for what a press does');
            equal(world.countdownEdit(id).title, 'Edit timer', 'its tooltip');
            equal(world.countdownButton(id).classList.contains(DOM_CLASSES.HIDDEN), true, 'Reset waits until it starts');
            equal(world.countdownPlay(id).dataset.taskTimerCountdown, COUNTDOWN_ACTION.TOGGLE, 'and play');
            equal(world.countdownPlay(id).getAttribute('aria-label'), 'Start timer', 'named');
        }
        equal(world.countdown('task-1').querySelector('[role="timer"]'), null, 'not a timer for a screen reader until it counts: the Edit timer button');
        equal(getTaskOptionsForRoutine(world.appState.get(), R).map(def => def.id).join(), `${TASK_TIMER_OPTION_ID},${TASK_TIMER_COUNTDOWN_OPTION_ID}`, 'both buttons drawn');
    });

    await test('Timer Also Starts the Stopwatch (the default): Timer ▶ starts both; the Timer\'s pause or Reset pauses the Stopwatch; the Stopwatch\'s pause leaves the Timer', async () => {
        const world = await timerWorld();
        const ctx = { taskId: 'task-1', routineId: R };
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'the Timer counts down');
        equal(getRunningTask(world.data(), R)?.taskId, 'task-1', 'and the Stopwatch times the task');
        world.advance(MINUTE);
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(isCountdownRunning(world.data(), R, 'task-1'), false, 'the Timer\'s pause pauses it');
        equal(getRunningTask(world.data(), R), null, '…and the Stopwatch');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), MINUTE, 'the minute is in the task\'s time');

        await world.timer().toggleCountdown(ctx);
        await world.settle();
        await world.play('task-1');
        equal(getRunningTask(world.data(), R), null, 'the Stopwatch paused');
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'the Timer counts on');
        await world.play('task-1');
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'the Stopwatch\'s play leaves the Timer as it was');
        await world.timer().resetCountdown(ctx);
        await world.settle();
        equal(isCountdownStarted(world.data(), R, 'task-1'), false, 'Reset');
        equal(getRunningTask(world.data(), R), null, 'a Reset of a counting Timer pauses the Stopwatch too');

        await world.play('task-2');
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(getRunningTask(world.data(), R)?.taskId, 'task-1', 'the Timer on another task moves the Stopwatch to it: one task at a time');
    });

    await test('Timer Also Starts the Stopwatch off: Timer ▶ counts down and nothing else; Set turns into Reset; its pause pauses it; Reset puts it back', async () => {
        const world = await timerWorld({ linked: false });
        const ctx = { taskId: 'task-1', routineId: R };
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'its countdown runs');
        equal(getRunningTask(world.data(), R), null, 'the task is not timed: the Stopwatch does not start');
        const pressed = (id) => getTaskOptionsForRoutine(world.appState.get(), R).find(def => def.id === id).isPressed(ctx);
        equal(pressed(TASK_TIMER_OPTION_ID), false, 'the Stopwatch button stays unlit');
        equal(pressed(TASK_TIMER_COUNTDOWN_OPTION_ID), true, 'the Timer button is lit');
        world.advance(61 * 1000);
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '3:59', 'counting down');
        equal(world.note('task-1'), null, 'no Stopwatch time appears');
        equal(world.countdownButton('task-1').textContent, 'Reset', 'started: Reset');
        equal(world.countdownButton('task-1').classList.contains(DOM_CLASSES.HIDDEN), false, 'shown once started');
        equal(world.countdownButton('task-1').getAttribute('aria-label'), 'Reset the timer to 5:00', 'says what Reset does');
        equal(world.countdownEdit('task-1'), null, 'started: the time no longer edits it (its length stays)');
        equal(world.countdown('task-1').querySelector('[role="timer"]').getAttribute('aria-label'), 'Time left on this task', 'a timer, named for a screen reader');
        equal(world.countdown('task-1').classList.contains(DOM_CLASSES.TASK_TIMER_NOTE_RUNNING), true, 'drawn as running');

        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(isCountdownRunning(world.data(), R, 'task-1'), false, 'its pause pauses it');
        world.advance(10 * MINUTE);
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '3:59', 'paused: stays put');
        equal(world.countdownButton('task-1').textContent, 'Reset', 'paused part-way: still Reset');

        await world.timer().toggleCountdown(ctx);
        await world.settle();
        world.advance(30 * 1000);
        const button = world.countdownButton('task-1');
        button.focus();
        await world.timer().resetCountdown(ctx);
        await world.settle();
        equal(isCountdownStarted(world.data(), R, 'task-1'), false, 'back at full length');
        equal(isCountdownRunning(world.data(), R, 'task-1'), false, 'and stopped');
        equal(world.countdownTime('task-1'), '5:00', 'shows 5:00');
        equal(world.countdownButton('task-1'), button, 'the same button, redrawn in place');
        equal(button.classList.contains(DOM_CLASSES.HIDDEN), true, 'Reset goes again');
        equal(world.countdownEdit('task-1')?.dataset.taskTimerCountdown, COUNTDOWN_ACTION.SET, 'and the time edits it again');
        equal(document.activeElement, world.countdownPlay('task-1'), 'the focus Reset held goes to play beside it');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), 0, 'no task time was recorded');
    });

    await test('off, the Stopwatch and the Timer run side by side, each with its own button; neither starts or stops the other', async () => {
        const world = await timerWorld({ linked: false });
        const ctx = { taskId: 'task-2', routineId: R };
        await world.play('task-2');
        world.advance(MINUTE);
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-2'), '5:00', 'the Stopwatch does not count the Timer down');
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(getRunningTask(world.data(), R)?.taskId, 'task-2', 'the Stopwatch carries on');
        world.advance(MINUTE);
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-2'), '4:00', 'counts from the press');
        equal(world.noteTime('task-2'), '2:00', 'the Stopwatch counts its own time');
        await world.play('task-2');
        equal(getRunningTask(world.data(), R), null, 'the Stopwatch paused');
        equal(isCountdownRunning(world.data(), R, 'task-2'), true, 'and the Timer counts on');
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        await world.play('task-2');
        equal(isCountdownRunning(world.data(), R, 'task-2'), false, 'the Stopwatch\'s play does not start the Timer');
    });

    await test('past zero the countdown counts on ("+0:42"), and never checks the task off', async () => {
        const world = await timerWorld();
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        world.advance(5 * MINUTE + 42 * 1000);
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '+0:42', 'over');
        equal(world.countdown('task-1').classList.contains(DOM_CLASSES.TASK_TIMER_COUNTDOWN_OVER), true, 'drawn as over');
        equal(world.countdown('task-1').querySelector('[role="timer"]').getAttribute('aria-label'), 'Over time on this task', 'named as over');
        equal(world.appState.get().data.routine[R].tasks[0].completed, false, 'not checked off');
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'still counting');
    });

    await test('checked off: the countdown stops where it was and still shows Reset; a task never started shows none', async () => {
        const world = await timerWorld();
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; state.data.routine[R].tasks[1].completed = true; });
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '4:00', 'stopped where it was');
        equal(world.countdownButton('task-1').textContent, 'Reset', 'can be reset');
        equal(world.countdown('task-2'), null, 'a checked task never started: nothing');
        await world.change(state => { state.data.routine[R].tasks[0].completed = false; });
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-1'), '4:00', 'unchecked: still where it was');
    });

    const linkNotes = (world) => world.notices.filter(n => n.message === getLabel('plugin.taskTimerLinkNote'));

    await test('the first time a Timer starts its Stopwatch, a notice says so once, with Settings to Behavior', async () => {
        const world = await timerWorld();
        const ctx = { taskId: 'task-1', routineId: R };
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(linkNotes(world).length, 1, 'shown when the Timer started the Stopwatch');
        equal(linkNotes(world)[0].duration, UI_TIMEOUTS.TASK_TIMER_LINK_NOTE, 'long enough to read and reach its button');
        equal(linkNotes(world)[0].action?.label, getLabel('plugin.taskTimerLinkNoteSettings'), 'with a Settings button');
        linkNotes(world)[0].action.onClick();
        equal(JSON.stringify(linkNotes(world)[0].replayAction), JSON.stringify({ type: 'openSettings', section: 'plugins' }), 'and names that button, so it comes back with the notice after a reload');
        equal(JSON.stringify(world.settingsOpened), JSON.stringify([{ section: 'plugins' }]), 'which opens Settings on Plugins, where the switch is');
        equal(world.data().linkNoteSeen, true, 'remembered');
        equal(world.notices.some(n => n.message === getLabel('plugin.taskTimerNoticeHint')), false, 'one notice at a time: the System Notifications hint waits');
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        await world.timer().toggleCountdown({ taskId: 'task-2', routineId: R });
        await world.settle();
        equal(linkNotes(world).length, 1, 'once only');
        equal(world.notices.filter(n => n.message === getLabel('plugin.taskTimerNoticeHint')).length, 1, 'and the hint comes on a later start');
    });

    const startNextTips = (world) => world.notices.filter(n => n.message === getLabel('plugin.taskTimerStartNextTip', { vars: { setting: getLabel('plugin.taskTimerStartNext') } }));

    await test('the first Stopwatch start says once that Start the Next Task Automatically exists, with Settings to Plugins', async () => {
        const world = await createWorld();
        await world.play('task-1');
        equal(startNextTips(world).length, 1, 'shown on the first start');
        equal(startNextTips(world)[0].duration, UI_TIMEOUTS.TASK_TIMER_START_NEXT_TIP, 'long enough to read and reach its button');
        equal(startNextTips(world)[0].action?.label, getLabel('plugin.taskTimerStartNextTipSettings'), 'with a Settings button');
        startNextTips(world)[0].action.onClick();
        equal(JSON.stringify(startNextTips(world)[0].replayAction), JSON.stringify({ type: 'openSettings', section: 'plugins' }), 'and names that button, so it comes back with the notice after a reload');
        equal(JSON.stringify(world.settingsOpened), JSON.stringify([{ section: 'plugins' }]), 'which opens Settings on Plugins, where the switch is');
        equal(world.data().startNextTipSeen, true, 'remembered');
        await world.play('task-1');   // pause
        await world.play('task-2');
        equal(startNextTips(world).length, 1, 'once only');
    });

    await test('the Start-next tip never shows with the setting already on', async () => {
        const on = await createWorld();
        equal(await on.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_START_NEXT_SETTING, true), 'ok', 'switched on');
        await on.play('task-1');
        equal(startNextTips(on).length, 0, 'nothing to suggest');
    });

    await test('the Start-next tip: with no other unchecked task it waits for a later start', async () => {
        const world = await createWorld();
        await world.change(state => { state.data.routine[R].tasks[1].completed = true; state.data.routine[R].tasks[2].completed = true; });
        await world.play('task-1');
        equal(startNextTips(world).length, 0, 'no next task: not shown');
        equal(world.data().startNextTipSeen === true, false, 'and not used up');
        await world.play('task-1');   // pause
        await world.change(state => { state.data.routine[R].tasks[2].completed = false; });
        await world.play('task-1');
        equal(startNextTips(world).length, 1, 'shown on a later start once there is a next task');
    });

    await test('the Start-next tip never shows when a Timer starts its Stopwatch', async () => {
        const world = await timerWorld();
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        equal(startNextTips(world).length, 0, 'the Timer\'s own note covers that start');
    });

    await test('the link note never shows with Timer Also Starts the Stopwatch off', async () => {
        const world = await timerWorld({ linked: false });
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        equal(linkNotes(world).length, 0, 'nothing to explain');
    });

    await test('the link note never shows in a routine without the Stopwatch', async () => {
        const world = await timerWorld({ stopwatch: false });
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        equal(linkNotes(world).length, 0, 'no Stopwatch starts, nothing to explain');
    });

    await test('Timer only: with the Stopwatch hidden, Timer Also Starts the Stopwatch records nothing either', async () => {
        const world = await timerWorld({ stopwatch: false });
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        world.advance(MINUTE);
        renderTaskNotes(world.appState.get());
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'the Timer counts down');
        equal(world.note('task-1'), null, 'no Stopwatch time on the row');
        equal(getRunningTask(world.data(), R), null, 'no hidden Stopwatch started');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), 0, 'nothing recorded (the owner\'s call: no time a Stopwatch nobody sees kept)');
    });

    await test('History: a Timer shows how it went beside its task ("Timer 5:00 · 4:00 left")', async () => {
        const world = await timerWorld();
        const ctx = { taskId: 'task-1', routineId: R };
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        world.advance(MINUTE);
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        world.history.openModal(TASK_TIMER_HISTORY_TAB_ID);
        await world.settle();
        const results = [...world.times().querySelectorAll(`.${DOM_CLASSES.TASK_TIMER_TASK_COUNTDOWN}`)].map(n => n.textContent);
        equal(results.join('|'), 'Timer 5:00 \u00B7 4:00 left', `this cycle's Timer: ${results.join('|')}`);
        await world.closeHistory();
    });

    await test('Timer only, parted: no Stopwatch on the row, and no time recorded', async () => {
        const world = await timerWorld({ stopwatch: false, linked: false });
        equal(getTaskOptionsForRoutine(world.appState.get(), R).map(def => def.id).join(), TASK_TIMER_COUNTDOWN_OPTION_ID, 'only the Timer drawn');
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        world.advance(MINUTE);
        renderTaskNotes(world.appState.get());
        equal(world.note('task-1'), null, 'no Stopwatch time on the row');
        equal(world.countdownTime('task-1'), '4:00', 'the countdown');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), 0, 'nothing recorded: History counts only the Stopwatch');
    });

    await test('Edit timer: a quick choice or the boxes set the length on the task; Cancel and 0:00 change nothing', async () => {
        const world = await timerWorld();
        const ctx = { taskId: 'task-3', routineId: R };
        const dialog = () => document.querySelector(`.${DOM_CLASSES.COUNTDOWN_DIALOG}`);
        const opened = world.timer().setCountdown(ctx);
        await tick();
        equal(!!dialog() && dialog().open, true, 'the dialog is open, modal');
        equal(dialog().getAttribute('aria-labelledby'), DOM_IDS.COUNTDOWN_DIALOG_TITLE, 'named by its title');
        equal(dialog().querySelector(`.${DOM_CLASSES.COUNTDOWN_TASK}`).textContent, 'Read', 'for this task');
        const chips = [...dialog().querySelectorAll('[data-countdown-preset]')].map(c => c.textContent);
        equal(chips.join(','), '5 min,10 min,15 min,25 min,45 min,1 hr', 'quick choices');
        equal(dialog().querySelector('[data-countdown-preset="300"]').getAttribute('aria-pressed'), 'true', 'the current length is pressed');
        dialog().querySelector('[data-countdown-preset="1500"]').click();
        const inputs = [...dialog().querySelectorAll('input[role="combobox"]')];
        equal(inputs.map(i => i.value).join(':'), '0:25:0', 'the boxes follow');
        inputs[0].value = '1'; inputs[0].dispatchEvent(new Event('change', { bubbles: true })); inputs[0].dispatchEvent(new FocusEvent('blur'));
        dialog().querySelector(`.${DOM_CLASSES.BTN_PRIMARY}:not([data-countdown-preset])`).click();
        await opened;
        await world.settle();
        equal(dialog(), null, 'closed');
        const stored = world.appState.get().data.routine[R].tasks[2].plugins;
        equal(stored?.taskTimer?.countdownSeconds, 5100, 'kept on the task: 1:25:00');
        renderTaskNotes(world.appState.get());
        equal(world.countdownTime('task-3'), '1:25:00', 'hours shown when needed');

        const again = world.timer().setCountdown(ctx);
        await tick();
        dialog().querySelector(`.${DOM_CLASSES.BTN_SECONDARY}:not([data-countdown-preset])`).click();
        await again;
        equal(world.appState.get().data.routine[R].tasks[2].plugins.taskTimer.countdownSeconds, 5100, 'Cancel: unchanged');

        const zero = world.timer().setCountdown(ctx);
        await tick();
        for (const input of dialog().querySelectorAll('input[role="combobox"]')) {
            input.value = '0'; input.dispatchEvent(new Event('change', { bubbles: true })); input.dispatchEvent(new FocusEvent('blur'));
        }
        dialog().querySelector(`.${DOM_CLASSES.BTN_PRIMARY}:not([data-countdown-preset])`).click();
        equal(dialog().querySelector(`.${DOM_CLASSES.COUNTDOWN_ERROR}`).textContent, 'Choose a length longer than 0:00.', '0:00 is refused, and says so');
        equal(dialog().open, true, 'still open');
        dialog().dispatchEvent(new Event('cancel'));
        await zero;
        equal(dialog(), null, 'Escape closes it');

        const back = world.timer().setCountdown(ctx);
        await tick();
        dialog().querySelector('[data-countdown-preset="300"]').click();
        dialog().querySelector(`.${DOM_CLASSES.BTN_PRIMARY}:not([data-countdown-preset])`).click();
        await back;
        await world.settle();
        equal(world.appState.get().data.routine[R].tasks[2].plugins.taskTimer.countdownSeconds, 300, 'back to 5 minutes, kept on the task');
    });

    await test('the time (edit) and Reset on a row work by click, and a click there never checks the task off', async () => {
        const world = await timerWorld();
        world.countdownEdit('task-1').click();
        await tick();
        const dialog = document.querySelector(`.${DOM_CLASSES.COUNTDOWN_DIALOG}`);
        equal(!!dialog, true, 'the time opens Edit timer');
        dialog.dispatchEvent(new Event('cancel'));
        await world.settle();
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        world.countdownButton('task-1').click();
        await world.settle();
        equal(isCountdownStarted(world.data(), R, 'task-1'), false, 'Reset by click');
        equal(world.appState.get().data.routine[R].tasks[0].completed, false, 'the task stays as it was');
    });

    // === THE TIMER AT 0:00 ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔔 The Timer at 0:00</h4>';

    await test('at 0:00: one ding and one notice that the timer counts on; not again after a pause, until Reset', async () => {
        const world = await timerWorld();
        const ctx = { taskId: 'task-1', routineId: R };
        world.countdownPlay('task-1').click();
        await world.settle();
        equal(world.prepared.join(), 'timer', 'the tap on the countdown\'s play readied the ding');
        world.advance(4 * MINUTE);
        world.timer().tick();
        await world.settle();
        equal(world.sounds.length, 0, 'nothing before 0:00');
        world.advance(MINUTE + 1000);
        world.timer().tick();
        await world.settle();
        equal(world.sounds.join(), 'timer', 'the ding');
        const said = world.notices.map(n => n.message);
        equal(said.includes('Time\'s up for "Stretch" (5:00). The timer keeps counting until you check it off or pause it.'), true, `the notice: ${JSON.stringify(said)}`);
        equal(world.notices.find(n => n.message.startsWith('Time\'s up')).duration, UI_TIMEOUTS.TASK_TIMER_TIMES_UP, 'kept long enough to read');
        equal(isCountdownAlerted(world.data(), R, 'task-1'), true, 'remembered');
        world.advance(1000);
        world.timer().tick();
        await world.settle();
        equal(world.sounds.length, 1, 'once');
        await world.timer().toggleCountdown(ctx);
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        world.advance(1000);
        world.timer().tick();
        await world.settle();
        equal(world.sounds.length, 1, 'not again after a pause');
        equal(isCountdownRunning(world.data(), R, 'task-1'), true, 'it counts on');
        await world.timer().resetCountdown(ctx);
        await world.settle();
        equal(isCountdownAlerted(world.data(), R, 'task-1'), false, 'Reset starts it afresh');
    });

    await test('0:00 seen late (the app was in the background): the notice, but no ding — the system notification alerted', async () => {
        const world = await timerWorld();
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        world.advance(5 * MINUTE + LIMITS.TASK_TIMER_DING_LATE_MS + 1000);
        world.timer().tick();
        await world.settle();
        equal(world.sounds.length, 0, 'no ding');
        equal(world.notices.some(n => n.message.startsWith('Time\'s up')), true, 'the notice');
    });

    await test('the system notice is set for 0:00 while a countdown runs, and dropped when it stops', async () => {
        const world = await timerWorld();
        const ctx = { taskId: 'task-2', routineId: R };
        equal(world.timer().noticeDueAt(), null, 'nothing counting: none');
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(world.timer().noticeDueAt(), world.clock.now + 5 * MINUTE, 'due at 0:00');
        world.advance(MINUTE);
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(world.timer().noticeDueAt(), null, 'paused: dropped');
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        equal(world.timer().noticeDueAt(), world.clock.now + 4 * MINUTE, 'resumed: due at the new 0:00');
        await world.play('task-3');
        equal(world.timer().noticeDueAt(), world.clock.now + 4 * MINUTE, 'the Stopwatch on another task leaves it');
        await world.timer().toggleCountdown({ taskId: 'task-3', routineId: R });
        await world.settle();
        equal(world.timer().noticeDueAt(), world.clock.now + 5 * MINUTE, 'another Timer: due at its 0:00, one at a time');
        await world.timer().toggleCountdown({ taskId: 'task-3', routineId: R });
        await world.settle();
        equal(world.timer().noticeDueAt(), null, 'paused: dropped');
        await world.timer().toggleCountdown(ctx);
        await world.settle();
        await world.timer().resetCountdown(ctx);
        await world.settle();
        equal(world.timer().noticeDueAt(), null, 'Reset: dropped');
        await world.play('task-2');
        equal(world.timer().noticeDueAt(), null, 'the Stopwatch alone: none');
    });

    await test('a Timer started with System Notifications off says once where to turn them on; with them on, nothing', async () => {
        const hint = getLabel('plugin.taskTimerNoticeHint');
        equal(hint.includes('Reminders'), true, 'the hint says where');
        // The link off, so the one-time link note does not go first (see below).
        const off = await timerWorld({ linked: false });
        await off.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await off.settle();
        equal(off.notices.filter(n => n.message === hint).length, 1, 'told');
        equal(off.notices.find(n => n.message === hint).duration, UI_TIMEOUTS.TASK_TIMER_NOTICE_HINT, 'kept long enough to read');
        const hintNotice = off.notices.find(n => n.message === hint);
        equal(hintNotice.action?.label, getLabel('plugin.taskTimerNoticeHintReminders'), 'with a Reminders button');
        hintNotice.action.onClick();
        equal(off.remindersOpened.length, 1, 'which opens the Reminders window, where the switch is');
        equal(JSON.stringify(hintNotice.replayAction), JSON.stringify({ type: 'openReminders' }), 'and names that button, so it comes back with the notice after a reload');
        equal(off.data().noticeHintSeen, true, 'remembered');
        await off.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await off.timer().toggleCountdown({ taskId: 'task-2', routineId: R });
        await off.settle();
        equal(off.notices.filter(n => n.message === hint).length, 1, 'once');
        await off.play('task-3');
        equal(off.notices.filter(n => n.message === hint).length, 1, 'the Stopwatch says nothing');
        await off.manager.disable(TASK_TIMER_ID);
        await off.controller.syncWithState();
        await off.settle();
        const doc = createDocument();
        doc.customReminders = { browserNotifications: true };
        const on = await timerWorld({ document: doc });
        await on.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await on.settle();
        equal(on.notices.some(n => n.message === hint), false, 'switch on: not told');
    });

    await test('someone who had the timer before 1.1.0 is told once that its button is now the Stopwatch; someone adding it now is not', async () => {
        const note = getLabel('plugin.taskTimerStopwatchNote');
        equal(note.includes('Stopwatch') && note.includes('Customize Task Buttons'), true, 'the note says what changed and where');
        const doc = createDocument();
        doc.plugins = { [TASK_TIMER_ID]: { requestedEnabled: true, enabledRoutineIds: [R], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } };
        const before = await createWorld({ document: doc, add: false });
        equal(before.notices.filter(n => n.message === note).length, 1, 'told');
        equal(before.notices.find(n => n.message === note).duration, UI_TIMEOUTS.TASK_TIMER_STOPWATCH_NOTE, 'kept long enough to read');
        equal(before.data().stopwatchNoteSeen, true, 'remembered');
        await before.manager.disable(TASK_TIMER_ID);
        await before.controller.syncWithState();
        await before.settle();
        equal(before.notices.filter(n => n.message === note).length, 1, 'once');
        const fresh = await createWorld();
        equal(fresh.notices.some(n => n.message === note), false, 'a new user is not told');
        equal(isOlderVersion('1.0.0', '1.1.0') && !isOlderVersion('1.1.0', '1.1.0') && !isOlderVersion('2.0', '1.1.0') && isOlderVersion('1.0.9', '1.1'), true, 'version order');
    });

    // === START THE NEXT TASK AUTOMATICALLY ===
    resultsDiv.innerHTML += '<h4 class="test-section">⏭️ Start the next task automatically</h4>';

    await test('next task: down the list from the one finished, then back for the ones above; never a checked or hidden task', () => {
        const tasks = [
            { id: 'a', text: 'Alpha', completed: false },
            { id: 'b', text: 'Bravo', completed: true },
            { id: 'c', text: 'Charlie', completed: false },
            { id: 'd', text: 'Delta', completed: false }
        ];
        const all = readRoutineView(null, R);
        equal(nextOpenTaskInView(tasks, all, 'c')?.id, 'd', 'the next one down');
        equal(nextOpenTaskInView(tasks, all, 'd')?.id, 'a', 'from the last: back to the first unchecked above');
        equal(nextOpenTaskInView(tasks, all, 'a')?.id, 'c', 'a checked task is passed over');
        equal(nextOpenTaskInView(tasks, { query: 'ta' }, 'a')?.id, 'd', 'a task the search hides is passed over');
        equal(nextOpenTaskInView(tasks, { filter: 'completed' }, 'a'), null, 'nothing the view shows is unchecked');
        equal(nextOpenTaskInView(tasks, { sort: 'az', direction: 'desc' }, 'd')?.id, 'c', 'in the order the sort shows (Z–A)');
        equal(nextOpenTaskInView([tasks[0]], all, 'a'), null, 'never the finished task itself');
        equal(nextOpenTaskInView(tasks, all, 'gone')?.id, 'a', 'a finished task no longer listed: the first unchecked');
        equal(taskMatchesView({ text: 'Drink WATER' }, { query: '  water ' }), true, 'search text: case and spaces ignored');
        equal(taskMatchesView({ text: 'x', priority: 'high' }, { filter: 'priority' }), true, 'the Priority chip reads the level');
        equal(taskMatchesView({ text: 'x' }, { filter: 'no-such-chip' }), true, 'an unknown filter narrows nothing');
        const state = { appState: { routineViews: { [R]: { query: 'ea', filter: 'incomplete', sort: 'az', direction: 'desc', open: true } } } };
        equal(JSON.stringify(readRoutineView(state, R)), JSON.stringify({ query: 'ea', filter: 'incomplete', sort: 'az', direction: 'desc' }), 'the saved view, read from state');
        equal(readRoutineView(state, 'constructor').query, '', 'a routine with nothing saved (and no prototype keys) is the clean view');
    });

    await test('model: with a next task, the checked-off task closes as completed and the next starts at the same moment, in the same run', () => {
        for (const clockFollowsTask of [false, true]) {
            const data = ensureTimerData({});
            startTask(data, { routineId: R, taskId: 'task-2', text: 'Drink water', now: T0 });
            const at = T0 + 5 * MINUTE;
            const nextTask = { routineId: R, afterTaskId: 'task-2', taskId: 'task-3', text: 'Read' };
            equal(applyEvents(data, events(at, 'user', { type: 'taskCompleted', taskId: 'task-2', mode: 'auto' }), T0, { clockFollowsTask, nextTask }), true, 'changed');
            equal(data.running.task.taskId, 'task-3', `the next task is timed (clockFollowsTask ${clockFollowsTask})`);
            equal(data.running.task.startedAt, at, 'from the moment the other finished');
            equal(data.running.startedAt, T0, 'the same run: nothing paused between them');
            equal(data.open[R].segments.length, 1, 'one closed segment');
            equal(data.open[R].segments[0].endReason, END_REASON.TASK_COMPLETED, 'closed as completed');
            equal(data.open[R].segments[0].elapsedMs, 5 * MINUTE, 'its time');
            equal(getCycleElapsed(data, R, at + MINUTE), 6 * MINUTE, 'the cycle clock ran on');
        }
        const todo = ensureTimerData({});
        startTask(todo, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0, mode: 'todo' });
        applyEvents(todo, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-1', mode: 'todo' }), T0,
            { nextTask: { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water' } });
        equal(todo.running.task.taskId, 'task-2', 'To-Do mode: the next task is timed too');
        equal(getTodoTaskElapsed(todo, R, 'task-1', T0 + 9 * MINUTE), MINUTE, 'the finished To-Do task keeps its time');
    });

    await test('model: a next task is taken only for the user\'s own check-off of the task being timed', () => {
        const nextTask = { routineId: R, afterTaskId: 'task-1', taskId: 'task-2', text: 'Drink water' };
        for (const source of ['reset', 'undo', 'external']) {
            const data = ensureTimerData({});
            startTask(data, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
            applyEvents(data, events(T0 + MINUTE, source, { type: 'taskCompleted', taskId: 'task-1', mode: 'auto' }), T0, { nextTask });
            equal(data.running && data.running.task ? data.running.task.taskId : null, source === 'external' ? 'task-1' : null, `${source}: no next task started`);
        }
        const other = ensureTimerData({});
        startTask(other, { routineId: R, taskId: 'task-1', text: 'Stretch', now: T0 });
        applyEvents(other, events(T0 + MINUTE, 'user', { type: 'taskCompleted', taskId: 'task-3', mode: 'auto' }), T0, { nextTask });
        equal(other.running.task.taskId, 'task-1', 'another task checked off: the timed one carries on');
    });

    await test('off (the default): checking off the timed task stops its timer and starts none', async () => {
        const world = await createWorld();
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        equal(world.data().running.task, null, 'no task timed');
    });

    await test('on: started in the middle, the timer goes on down the list, comes back for the task above, and stops when all are done', async () => {
        const world = await createWorld();
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_START_NEXT_SETTING, true), 'ok', 'switching it on');
        await world.play('task-2');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[1].completed = true; });
        equal(getRunningTask(world.data(), R)?.taskId, 'task-3', 'the next task down');
        world.advance(2 * MINUTE);
        await world.change(state => { state.data.routine[R].tasks[2].completed = true; });
        equal(getRunningTask(world.data(), R)?.taskId, 'task-1', 'then the one skipped above');
        world.advance(3 * MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        equal(getRunningTask(world.data(), R), null, 'all done: nothing left to time');
        equal(isCycleClockRunning(world.data(), R), false, 'and the cycle clock paused, as before');
        equal(getTaskElapsed(world.data(), R, 'task-2', world.clock.now), MINUTE, 'task 2');
        equal(getTaskElapsed(world.data(), R, 'task-3', world.clock.now), 2 * MINUTE, 'task 3');
        equal(getTaskElapsed(world.data(), R, 'task-1', world.clock.now), 3 * MINUTE, 'task 1');
        equal(getCycleElapsed(world.data(), R, world.clock.now), 6 * MINUTE, 'no gap between them');
    });

    await test('on: a task the routine\'s search hides is skipped; with the Help window off the clock carries straight on', async () => {
        const world = await createWorld({ helpWindow: false });
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_START_NEXT_SETTING, true), 'ok', 'switching it on');
        await world.change(state => { state.appState.routineViews = { [R]: { query: 'ea', filter: 'all', sort: 'default', direction: 'asc' } }; });
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        equal(getRunningTask(world.data(), R)?.taskId, 'task-3', '"Drink water" is hidden by the search "ea"; "Read" is next');
        equal(isCycleClockRunning(world.data(), R), true, 'the clock runs: a task is being timed');
    });

    await test('on: a reset, Undo or another task checked off starts nothing', async () => {
        const world = await createWorld();
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_START_NEXT_SETTING, true), 'ok', 'switching it on');
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[2].completed = true; });
        equal(getRunningTask(world.data(), R)?.taskId, 'task-1', 'another task checked off: the timed one carries on');
        world.globalState.isPerformingUndoRedo = true;
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        world.globalState.isPerformingUndoRedo = false;
        equal(getRunningTask(world.data(), R), null, 'checked off by Redo: its timer stops, no next task');
    });

    await test('on, Stopwatch hidden, Timers on some tasks: a Timer skips ahead to the next task with a Timer', async () => {
        const world = await timerWorld({ stopwatch: false, timers: false });
        await world.change(state => [0, 2].forEach(i => { state.data.routine[R].tasks[i].plugins = { taskTimer: { countdownOn: true } }; }));
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_START_NEXT_SETTING, true), 'ok', 'switching it on');
        await world.timer().toggleCountdown({ taskId: 'task-1', routineId: R });
        await world.settle();
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        await world.settle();
        equal(isCountdownRunning(world.data(), R, 'task-3'), true, '"Drink water" has no Timer: "Read" is next with one');
        equal(isCountdownStarted(world.data(), R, 'task-2'), false, 'the task without a Timer is passed');
        equal(getRunningTask(world.data(), R), null, 'no Stopwatch started');
        await world.change(state => { state.data.routine[R].tasks[2].completed = true; });
        await world.settle();
        equal(getRunningCountdown(world.data()), null, 'no task further on has a Timer: timing stops');
    });

    await test('on, the Stopwatch timing: it goes to the very next task, Timer or not', async () => {
        const world = await timerWorld({ timers: false });
        await world.change(state => [0, 2].forEach(i => { state.data.routine[R].tasks[i].plugins = { taskTimer: { countdownOn: true } }; }));
        equal(await world.controller.setSetting(TASK_TIMER_ID, TASK_TIMER_START_NEXT_SETTING, true), 'ok', 'switching it on');
        await world.play('task-1');
        world.advance(MINUTE);
        await world.change(state => { state.data.routine[R].tasks[0].completed = true; });
        await world.settle();
        equal(getRunningTask(world.data(), R)?.taskId, 'task-2', 'the Stopwatch times "Drink water", which has no Timer');
        equal(getRunningCountdown(world.data()), null, 'and no Timer starts');
    });

    // === BACKUP AND RESTORE ===
    resultsDiv.innerHTML += '<h4 class="test-section">💾 Backup and restore</h4>';

    await test('timer history survives a backup restored on a device without it, and the timer runs from it', async () => {
        const source = await createWorld({ strip: true });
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
        clearHelpLines();
        clearTaskNotes();
        source.card.remove();

        const prepared = preparePluginsForRestore(backup, createDocument());
        equal(prepared.status, 'restored', 'restore status');
        const world = await createWorld({ document: JSON.parse(prepared.payload), at: T0 + 24 * 60 * MINUTE, add: false });
        equal(world.controller.isActive(TASK_TIMER_ID), true, 'the timer starts from the restored choice, with no setup');
        const cycles = listCycles(world.data(), R);
        equal(cycles.length, 1, 'restored cycles');
        equal(cycles[0].elapsedMs, 4 * MINUTE, 'restored cycle time');
        equal(getPluginSetting(world.appState.get(), TASK_TIMER_ID, TASK_TIMER_STRIP_SETTING, false), true, 'the strip setting came back with the backup');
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
