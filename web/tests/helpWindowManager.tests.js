/**
 * HelpWindowManager Tests
 * Tests for modules/ui/helpWindowManager.js
 *
 * The help window is a status line plus temporary messages that share one
 * queue. These tests cover:
 * - Module exports and construction
 * - The status line: read from STATE, never from the page
 * - Status rendering and escaping
 * - The queue: who takes the window, who waits, who is dropped
 * - The on-screen clock: a message's time starts when it can be seen
 * - A task change ends a temporary message (the count is never stale)
 * - Recall and dismiss (tap, and the button for keyboard / screen readers)
 * - The customizer tip retiring after real use
 * - First-use notices, and their notification when the window is off
 * - Rotating tips, their limits, and the tips file they read
 * - Announcements and teardown
 * - A plugin's line to rest on (ui/helpLineRegistry.js), and the taps that step through it
 */

import {
    setupTestEnvironment,
    createMockData
} from './testHelpers.js';

import {
    setHelpWindowManagerDependencies,
    HelpWindowManager,
    initHelpWindowManager,
    getHelpWindowManager,
    LABEL_ROTATING_TIP_IDS
} from '../modules/ui/helpWindowManager.js';
import { UI_TIMEOUTS, LIMITS, DOM_CLASSES, MEDIA_QUERIES } from '../modules/core/constants.js';
import { getLabel } from '../modules/labels/labelResolver.js';
import { VALID_ACTION_IDS } from '../modules/ui/actionUsage.js';
import { registerHelpLine, refreshHelpLines, clearHelpLines } from '../modules/ui/helpLineRegistry.js';

export async function runHelpWindowManagerTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>HelpWindowManager Tests</h2><h3>Setting up mocks...</h3>';

    const env = await setupTestEnvironment();

    // The test page's help window is not laid out (display: none), so the real
    // "can the user see it?" check would hold every message's clock forever.
    // Every test runs with the window counted as on screen unless it says
    // otherwise; the real check has its own tests further down.
    const realIsOnScreen = HelpWindowManager.prototype._isOnScreen;
    let onScreen = true;
    HelpWindowManager.prototype._isOnScreen = () => onScreen;

    const baseDeps = {
        safeAddEventListener: env.deps.safeAddEventListener,
        getModal: (name) => name === 'help' ? document.getElementById('help-window') : null
    };
    setHelpWindowManagerDependencies(baseDeps);

    // Loads the storage helpers the status line needs. The singleton it makes
    // is switched off again: only the managers each test builds may write to
    // the shared element.
    const singleton = await initHelpWindowManager();
    singleton.destroy();

    resultsDiv.innerHTML = '<h2>HelpWindowManager Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };

    // Save real app data
    let savedRealData = {};
    if (!isPartOfSuite) {
        const protectedKeys = ['miniCycleData', 'miniCycleForceFullVersion'];
        protectedKeys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) {
                savedRealData[key] = value;
            }
        });
    }

    function restoreOriginalData() {
        if (!isPartOfSuite) {
            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
        }
    }

    let helpWindowEl = null;
    let taskListEl = null;
    let madeHelpWindow = false;
    let madeTaskList = false;

    function setupTestDOM() {
        helpWindowEl = document.getElementById('help-window');
        if (!helpWindowEl) {
            helpWindowEl = document.createElement('div');
            helpWindowEl.id = 'help-window';
            helpWindowEl.style.display = 'none';
            document.body.appendChild(helpWindowEl);
            madeHelpWindow = true;
        }

        taskListEl = document.getElementById('taskList');
        if (!taskListEl) {
            taskListEl = document.createElement('div');
            taskListEl.id = 'taskList';
            document.body.appendChild(taskListEl);
            madeTaskList = true;
        }

        helpWindowEl.innerHTML = '';
        helpWindowEl.className = '';
        taskListEl.innerHTML = '';
    }

    function cleanupTestDOM() {
        if (madeHelpWindow && helpWindowEl && helpWindowEl.parentNode) {
            helpWindowEl.parentNode.removeChild(helpWindowEl);
        }
        if (madeTaskList && taskListEl && taskListEl.parentNode) {
            taskListEl.parentNode.removeChild(taskListEl);
        }
    }

    /** `count` tasks, the first `completed` of them done: what STATE holds. */
    function makeTasks(count, completed = 0) {
        const tasks = [];
        for (let i = 0; i < count; i++) {
            tasks.push({ id: `task-${i}`, text: `Task ${i}`, completed: i < completed });
        }
        return tasks;
    }

    /**
     * A stand-in for AppState: one open routine, settings, working update()
     * and subscribe(). Rotating tips are OFF unless a test turns them on, so
     * the tip that follows the welcome line does not land in tests about
     * something else.
     */
    function createMockAppState({ tasks = [], cycleCount = 0, settings = {}, routine = {}, ready = true } = {}) {
        const state = {
            appState: { activeRoutineId: 'routine-main' },
            settings: Object.assign({ helpTipsEnabled: false }, settings),
            data: {
                routine: {
                    'routine-main': Object.assign({
                        id: 'routine-main',
                        title: 'Test Routine',
                        cycleCount,
                        tasks
                    }, routine)
                }
            }
        };
        const subscribers = [];
        return {
            state,
            subscribers,
            isReady: () => ready,
            get: () => (ready ? state : null),
            update: (producer) => { producer(state); },
            subscribe: (name, fn) => { subscribers.push({ name, fn }); },
            unsubscribe: (name, fn) => {
                const at = subscribers.findIndex((entry) => entry.name === name && entry.fn === fn);
                if (at !== -1) subscribers.splice(at, 1);
            }
        };
    }

    // Every manager a test builds is torn down when the test ends: each one
    // holds document listeners and an interval.
    let built = [];
    let notifications = [];

    /**
     * Build a manager on a fresh mock state.
     * @param {Object} [opts] - createMockAppState options, plus:
     *   settle (default true): end the welcome line so the status line shows;
     *   appState: use this mock instead of building one.
     */
    function makeManager(opts = {}) {
        const appState = opts.appState || createMockAppState(opts);
        notifications = [];
        setHelpWindowManagerDependencies(Object.assign({}, baseDeps, {
            AppState: appState,
            showNotification: (message, type, duration) => { notifications.push({ message, type, duration }); }
        }));
        const manager = new HelpWindowManager();
        built.push(manager);
        if (opts.settle !== false) manager.dismissMessage();
        return { manager, appState, state: appState.state };
    }

    /**
     * Run `fn` with timers captured instead of scheduled, so a message's real
     * end-of-time callback can be fired without waiting it out.
     * clock.fire(ms) runs every pending timer set for exactly `ms`.
     */
    async function withFakeTimers(fn) {
        const real = {
            setTimeout: window.setTimeout,
            clearTimeout: window.clearTimeout,
            setInterval: window.setInterval
        };
        const timers = [];
        let nextId = 5000000;
        window.setTimeout = (cb, ms) => {
            const timer = { id: ++nextId, cb, ms: ms || 0, done: false };
            timers.push(timer);
            return timer.id;
        };
        window.clearTimeout = (id) => {
            const timer = timers.find((entry) => entry.id === id);
            if (timer) timer.done = true;
            else real.clearTimeout.call(window, id);
        };
        window.setInterval = () => ++nextId;
        const clock = {
            pending: (ms) => timers.filter((timer) => !timer.done && (ms === undefined || timer.ms === ms)),
            fire: (ms) => {
                const due = clock.pending(ms);
                if (due.length === 0) throw new Error(`no ${ms}ms timer is pending`);
                due.forEach((timer) => { timer.done = true; timer.cb(); });
            }
        };
        try {
            return await fn(clock);
        } finally {
            window.setTimeout = real.setTimeout;
            window.clearTimeout = real.clearTimeout;
            window.setInterval = real.setInterval;
        }
    }

    const shownText = () => (helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`)?.textContent || '')
        .replace(/\s+/g, ' ').trim();
    const assert = (condition, message) => { if (!condition) throw new Error(message); };

    async function test(name, testFn) {
        total.count++;
        try {
            localStorage.clear();
            setupTestDOM();
            onScreen = true;

            const mockSchemaData = createMockData();
            localStorage.setItem('miniCycleData', JSON.stringify(mockSchemaData));

            const result = testFn();
            if (result instanceof Promise) await result;
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        } finally {
            built.forEach((manager) => manager.destroy());
            built = [];
            clearHelpLines();
            document.body.classList.remove(DOM_CLASSES.FOCUS_MODE);
        }
    }

    // === MODULE EXPORTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Exports</h4>';

    await test('setHelpWindowManagerDependencies is a function', () => {
        if (typeof setHelpWindowManagerDependencies !== 'function') {
            throw new Error('setHelpWindowManagerDependencies should be a function');
        }
    });

    await test('HelpWindowManager constructs an instance', () => {
        const { manager } = makeManager();
        if (!(manager instanceof HelpWindowManager)) {
            throw new Error('HelpWindowManager should construct an instance');
        }
    });

    await test('initHelpWindowManager resolves the same singleton each call', async () => {
        const a = await initHelpWindowManager();
        const b = await initHelpWindowManager();
        if (!(a instanceof HelpWindowManager)) throw new Error('init should resolve a HelpWindowManager');
        if (a !== b) throw new Error('init should return the same singleton on repeat calls');
    });

    await test('getHelpWindowManager returns the initialized singleton', async () => {
        const inited = await initHelpWindowManager();
        if (getHelpWindowManager() !== inited) {
            throw new Error('getHelpWindowManager should return the singleton created by init');
        }
    });

    // === CONSTRUCTION ===
    resultsDiv.innerHTML += '<h4 class="test-section">🏗️ Construction</h4>';

    await test('constructing a manager runs init(): initialized, bound to #help-window, show class on', () => {
        const { manager } = makeManager({ settle: false });
        assert(manager.initialized === true, 'constructor init() should set initialized=true');
        assert(manager.helpWindow === document.getElementById('help-window'), 'helpWindow should be the #help-window element');
        assert(helpWindowEl.classList.contains(DOM_CLASSES.SHOW), 'init() should add the show class');
    });

    await test('the window opens on the welcome line: "Welcome back" for a returning user', () => {
        const { manager } = makeManager({ settle: false });
        assert(manager.activeMessageKind === 'welcome', `expected the welcome line, got ${manager.activeMessageKind}`);
        assert(shownText() === getLabel('help.welcomeBack'), `window shows "${shownText()}"`);
    });

    await test('a first run (no saved data yet: AppState not ready) is greeted "Welcome to miniCycle"', () => {
        const appState = Object.assign(createMockAppState({}), { isReady: () => false });
        makeManager({ settle: false, appState });
        assert(shownText() === getLabel('help.welcome'), `window shows "${shownText()}"`);
    });

    await test('init is idempotent (guard prevents a second run)', () => {
        const { manager } = makeManager();
        const before = helpWindowEl.innerHTML;
        manager.init();
        assert(manager.activeMessageKind === null, 'a second init() must not queue another welcome line');
        assert(helpWindowEl.innerHTML === before, 'a second init() must not redraw the window');
    });

    await test('setupEventListeners wires task handlers + a MutationObserver (once)', () => {
        const { manager } = makeManager();
        if (manager._eventListenersInitialized !== true) throw new Error('should flag listeners initialized');
        if (typeof manager._changeHandler !== 'function') throw new Error('_changeHandler should be wired');
        if (typeof manager._clickHandler !== 'function') throw new Error('_clickHandler should be wired');
        if (!(manager._taskListObserver instanceof MutationObserver)) throw new Error('_taskListObserver should be a MutationObserver');

        const prevChange = manager._changeHandler;
        const prevObserver = manager._taskListObserver;
        manager.setupEventListeners();
        if (manager._changeHandler !== prevChange) throw new Error('repeat setup must not re-create _changeHandler');
        if (manager._taskListObserver !== prevObserver) throw new Error('repeat setup must not re-create the observer');
    });

    await test('the window keeps a message area and a recall button; a message rewrites only the area', () => {
        const { manager } = makeManager();
        const content = helpWindowEl.querySelector(`:scope > .${DOM_CLASSES.HELP_WINDOW_CONTENT}`);
        const recall = helpWindowEl.querySelector(`:scope > .${DOM_CLASSES.HELP_WINDOW_RECALL}`);
        assert(content && recall, 'the message area and the recall button should be direct children');
        assert(recall.tagName === 'BUTTON' && recall.type === 'button', 'the recall control should be a real button');

        // taskViewLayoutManager keeps its drag handle in here too.
        const handle = document.createElement('button');
        handle.className = DOM_CLASSES.TVL_HANDLE;
        helpWindowEl.appendChild(handle);

        manager.showModeDescription('todo-mode');
        manager.dismissMessage();
        manager.updateContent('plain line');

        assert(handle.parentElement === helpWindowEl, 'a message threw the drag handle out of the window');
        assert(helpWindowEl.querySelector(`:scope > .${DOM_CLASSES.HELP_WINDOW_RECALL}`) === recall, 'the recall button was replaced');
        assert(helpWindowEl.querySelectorAll(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`).length === 1, 'there should be one message area');
    });

    await test('markup written over the window is repaired without losing the drag handle', () => {
        const { manager } = makeManager();
        helpWindowEl.innerHTML = '<p>something else wrote here</p>';
        const handle = document.createElement('button');
        handle.className = DOM_CLASSES.TVL_HANDLE;
        helpWindowEl.appendChild(handle);

        manager.updateContent('back again');

        assert(shownText() === 'back again', `window shows "${shownText()}"`);
        assert(!helpWindowEl.textContent.includes('something else'), 'the stray markup is still there');
        assert(handle.parentElement === helpWindowEl, 'the repair dropped the drag handle');
    });

    // === STATUS LINE ===
    resultsDiv.innerHTML += '<h4 class="test-section">📝 Status Line</h4>';

    await test('getCurrentStatusMessage returns parts object', () => {
        const { manager } = makeManager();
        const parts = manager.getCurrentStatusMessage();

        if (typeof parts !== 'object' || parts === null) {
            throw new Error('Should return a parts object, not a string');
        }
        if (!('icon' in parts) || !('body' in parts) || !('size' in parts) || !('cta' in parts)) {
            throw new Error('Parts must have icon, body, size, and cta keys');
        }
    });

    await test('an empty routine asks for a first task, with the edit icon', () => {
        const { manager } = makeManager({ tasks: [] });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.body.includes('Add your first task'), `body was "${parts.body}"`);
        assert(parts.icon === 'edit', `empty list icon should be 'edit', got: ${parts.icon}`);
    });

    // Dec 2026 review: with everything checked in Manual Cycle the line said
    // "All tasks complete! • 3 cycles completed" and never what to press.
    await test('all checked: Manual Cycle and To-Do say which button to press, by its name in the view; Auto Cycle keeps the count', async () => {
        const { themeWordVars } = await import('../modules/labels/themeWords.js');
        const step = (key, buttonKey) => getLabel(key, { vars: themeWordVars({ button: getLabel(buttonKey).replace(/\s*\n\s*/g, ' ') }) });
        const done = makeTasks(3, 3);
        const manual = makeManager({ tasks: done, routine: { autoReset: false, deleteCheckedTasks: false } }).manager.getCurrentStatusMessage();
        assert(manual.cta === step('help.allCompleteNextCycle', 'action.completeCycle'), `Manual Cycle, Home View: "${manual.cta}"`);
        const todo = makeManager({ tasks: done, routine: { autoReset: false, deleteCheckedTasks: true } }).manager.getCurrentStatusMessage();
        assert(todo.cta === step('help.allCompleteNextTodo', 'action.clearCompletedTasks'), `To-Do, Home View: "${todo.cta}"`);
        assert(todo.ctaIcon === 'broom', `To-Do icon: ${todo.ctaIcon}`);
        document.body.classList.add(DOM_CLASSES.FOCUS_MODE);
        try {
            const focus = makeManager({ tasks: done, routine: { autoReset: false, deleteCheckedTasks: false } }).manager.getCurrentStatusMessage();
            assert(focus.cta === step('help.allCompleteNextCycle', 'focusMode.cycleActionLabel'), `Focus View names its round button: "${focus.cta}"`);
        } finally { document.body.classList.remove(DOM_CLASSES.FOCUS_MODE); }
        const auto = makeManager({ tasks: done, cycleCount: 4, routine: { autoReset: true, deleteCheckedTasks: false } }).manager.getCurrentStatusMessage();
        assert(!/Tap|Click/.test(auto.cta) && auto.cta.includes('4'), `Auto Cycle: "${auto.cta}"`);
    });

    await test('status line counts remaining tasks from state', () => {
        const { manager } = makeManager({ tasks: makeTasks(5, 2) });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.body.includes('3 tasks remaining'), `body was "${parts.body}"`);
        assert(parts.icon === 'list', `in-progress icon should be 'list', got: ${parts.icon}`);
    });

    await test('status line uses the singular for one task remaining', () => {
        const { manager } = makeManager({ tasks: makeTasks(3, 2) });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.body.includes('1 task remaining'), `body was "${parts.body}"`);
    });

    await test('all tasks done reads as complete, with the trophy icon', () => {
        const { manager } = makeManager({ tasks: makeTasks(3, 3) });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.body.includes('All tasks complete'), `body was "${parts.body}"`);
        assert(parts.icon === 'trophy', `all-complete icon should be 'trophy', got: ${parts.icon}`);
    });

    // The page holds only what is drawn right now: a filtered, collapsed or
    // half-rendered list gave wrong numbers with no error (CLAUDE.md #14).
    await test('the count ignores the page: rows in #taskList that state does not have are not counted', () => {
        for (let i = 0; i < 4; i++) {
            const row = document.createElement('div');
            row.className = 'task';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = true;
            row.appendChild(checkbox);
            taskListEl.appendChild(row);
        }
        const { manager } = makeManager({ tasks: makeTasks(2, 0) });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.body.includes('2 tasks remaining'), `the page's four checked rows leaked into the count: "${parts.body}"`);
    });

    await test('status line includes the cycle count from state', () => {
        const { manager } = makeManager({ tasks: makeTasks(3, 1), cycleCount: 5 });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.cta.includes('5 cycles completed'), `cta was "${parts.cta}"`);
        assert(parts.ctaIcon === 'mode-auto', `cycle progress should carry the cycle arrows, got ${parts.ctaIcon}`);
    });

    await test('status line uses the singular for one cycle', () => {
        // Auto Cycle: with every task checked, Manual Cycle and To-Do show what
        // to press there instead of the count (Dec 2026).
        const { manager } = makeManager({ tasks: makeTasks(3, 3), cycleCount: 1, routine: { autoReset: true } });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.cta.includes('1 cycle completed'), `cta was "${parts.cta}"`);
    });

    await test('with no cycles yet the status line prompts for the first one, without a progress icon', () => {
        const { manager } = makeManager({ tasks: makeTasks(3, 1), cycleCount: 0 });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.cta.includes('Complete your first cycle'), `cta was "${parts.cta}"`);
        assert(!parts.ctaIcon, 'a first-time prompt must not get the progress icon');
    });

    await test('To-Do mode reports tasks cleared, with the broom', () => {
        const { manager } = makeManager({
            tasks: makeTasks(3, 1),
            routine: { deleteCheckedTasks: true, clearedTasks: { entries: [], totalCleared: 4 } }
        });
        const parts = manager.getCurrentStatusMessage();
        assert(/4 completed tasks cleared/i.test(parts.cta), `cta was "${parts.cta}"`);
        assert(parts.ctaIcon === 'broom', `To-Do progress should carry the broom, got ${parts.ctaIcon}`);
    });

    await test('the storage size is whole kilobytes with a tilde', () => {
        const { manager } = makeManager({ tasks: makeTasks(3, 1) });
        const parts = manager.getCurrentStatusMessage();
        assert(/^~\d+ (B|KB|MB)$/.test(parts.size), `size was "${parts.size}"`);
    });

    await test('before state is ready the figures stay at zero', () => {
        const { manager } = makeManager({ tasks: makeTasks(3, 1), cycleCount: 9, ready: false });
        const parts = manager.getCurrentStatusMessage();
        assert(parts.body.includes('Add your first task'), `expected the empty-routine line, got "${parts.body}"`);
        assert(typeof parts.cta === 'string' && !/9 cycles/.test(parts.cta), `a cycle count leaked through: "${parts.cta}"`);
        assert(parts.size === '', `no size should be shown before state is ready, got "${parts.size}"`);
    });

    await test('updateConstantMessage redraws when the routine changes, and not when it has not', () => {
        const { manager, state } = makeManager({ tasks: makeTasks(3, 0) });
        assert(shownText().includes('3 tasks remaining'), `window shows "${shownText()}"`);

        const untouched = helpWindowEl.querySelector('p');
        manager.updateConstantMessage();
        assert(helpWindowEl.querySelector('p') === untouched, 'an unchanged status line was redrawn');

        state.data.routine['routine-main'].tasks[0].completed = true;
        manager.updateConstantMessage();
        assert(shownText().includes('2 tasks remaining'), `window shows "${shownText()}"`);
    });

    await test('a change to state reaches the status line through the AppState subscription', async () => {
        await withFakeTimers(async (clock) => {
            const { appState, state } = makeManager({ tasks: makeTasks(2, 0) });
            assert(appState.subscribers.length === 1, 'the manager should subscribe to AppState once');

            state.data.routine['routine-main'].tasks.push({ id: 'new', text: 'New', completed: false });
            appState.subscribers[0].fn();
            appState.subscribers[0].fn();   // a burst of saves is one re-read
            assert(clock.pending(UI_TIMEOUTS.HELP_STATUS_AFTER_CHANGE).length === 1, 'a burst of saves should schedule one re-read');
            clock.fire(UI_TIMEOUTS.HELP_STATUS_AFTER_CHANGE);

            assert(shownText().includes('3 tasks remaining'), `window shows "${shownText()}"`);
        });
    });

    // === PARTS RENDERING & XSS ESCAPING ===
    resultsDiv.innerHTML += '<h4 class="test-section">🛡️ Parts Rendering & XSS</h4>';

    await test('_renderStatusContent escapes script tags in body', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({
            icon: 'list',
            body: '<script>alert(1)</script>',
            size: ''
        });
        if (helpWindowEl.innerHTML.includes('<script>')) {
            throw new Error('Body must not render raw <script> tags');
        }
        if (!helpWindowEl.innerHTML.includes('&lt;script&gt;')) {
            throw new Error('Body should be HTML-entity-escaped');
        }
    });

    await test('_renderStatusContent escapes HTML in size', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({
            icon: 'list',
            body: 'safe text',
            size: '<img src=x onerror=alert(1)>'
        });
        if (helpWindowEl.querySelector('img')) {
            throw new Error('Size must not render raw event handlers');
        }
    });

    await test('_renderStatusContent escapes HTML in icon', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({
            icon: '<img src=x onerror=alert(1)>',
            body: 'safe',
            size: ''
        });
        if (helpWindowEl.querySelector('img')) {
            throw new Error('Icon must not render raw event handlers');
        }
    });

    await test('_renderStatusContent wraps icon in .help-window-icon span', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({ icon: 'list', body: 'test', size: '' });
        if (!helpWindowEl.querySelector('.help-window-icon svg')) {
            throw new Error('Icon should be an SVG inside a .help-window-icon span');
        }
    });

    await test('_renderStatusContent puts the progress icon in front of the progress phrase', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({ icon: 'list', body: '2 tasks remaining', cta: '3 cycles completed', ctaIcon: 'mode-auto', size: '' });
        if (!helpWindowEl.querySelector('.help-window-cta .help-window-cta-icon svg')) throw new Error('no icon in the CTA');
        manager._renderStatusContent({ icon: 'list', body: '2 tasks remaining', cta: 'Complete your first cycle!', size: '' });
        if (helpWindowEl.querySelector('.help-window-cta-icon')) throw new Error('a first-time prompt must not get the progress icon');
    });

    await test('_renderStatusContent draws nothing for a name not in ICONS', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({ icon: 'not-an-icon', body: 'test', size: '' });
        if (helpWindowEl.querySelector('.help-window-icon')) {
            throw new Error('An unknown icon name should render no icon span');
        }
    });

    // The size is one unit for line breaking: its bullet travels with it, and
    // the break opportunity (the space) sits in front of the span.
    await test('_renderStatusContent keeps the size, its bullet and its icon in one .help-window-size span', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({ icon: 'list', body: 'test', size: '~6 KB' });
        const size = helpWindowEl.querySelector('.help-window-size');
        if (!size) throw new Error('Size should be wrapped in .help-window-size span');
        const text = size.textContent.replace(/\s+/g, ' ').trim();
        assert(text === '• ~6 KB', `the size unit reads "${text}"`);
        assert(size.querySelector('svg'), 'the size unit lost its icon');
        assert(size.previousSibling && size.previousSibling.nodeType === Node.TEXT_NODE && /\s$/.test(size.previousSibling.textContent),
            'there must be a space before the size span: it is where the line may break');
    });

    await test('_renderStatusContent omits icon span when icon is empty', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({ icon: '', body: 'test', size: '~1 KB' });
        if (helpWindowEl.querySelector('.help-window-icon')) {
            throw new Error('Icon span should be omitted when icon is empty');
        }
    });

    await test('_renderStatusContent omits size span when size is empty', () => {
        const { manager } = makeManager();
        manager._renderStatusContent({ icon: 'list', body: 'test', size: '' });
        if (helpWindowEl.querySelector('.help-window-size')) {
            throw new Error('Size span should be omitted when size is empty');
        }
    });

    await test('updateContent shows plain text, escaped', () => {
        const { manager } = makeManager();
        manager.updateContent('<b>Test</b> message');
        assert(shownText() === '<b>Test</b> message', `window shows "${shownText()}"`);
        assert(!helpWindowEl.querySelector('b'), 'updateContent must not render markup from its text');
    });

    // === THE WELCOME LINE ===
    resultsDiv.innerHTML += '<h4 class="test-section">👋 Welcome Line</h4>';

    await test('the welcome line holds for HELP_WELCOME, then the status line takes over', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager({ tasks: makeTasks(2, 0), settle: false });
            assert(clock.pending(UI_TIMEOUTS.HELP_WELCOME).length === 1, 'the welcome line should be on a HELP_WELCOME clock');
            clock.fire(UI_TIMEOUTS.HELP_WELCOME);
            assert(manager.activeMessageKind === null, `still showing ${manager.activeMessageKind}`);
            assert(shownText().includes('2 tasks remaining'), `window shows "${shownText()}"`);
        });
    });

    // Measured Dec 2026: its clock ran from boot, behind the loading screen,
    // and it was on screen for about a tenth of a second.
    await test('the welcome line\'s clock does not start until the window can be seen', async () => {
        await withFakeTimers(async (clock) => {
            onScreen = false;
            const { manager } = makeManager({ settle: false });
            assert(clock.pending(UI_TIMEOUTS.HELP_WELCOME).length === 0, 'the clock started behind the loading screen');

            // Still hidden at the next look: keep waiting, however long.
            clock.fire(UI_TIMEOUTS.HELP_ON_SCREEN_POLL);
            assert(manager.activeMessageKind === 'welcome' && clock.pending(UI_TIMEOUTS.HELP_WELCOME).length === 0,
                'the welcome line should still be waiting to be seen');

            onScreen = true;
            clock.fire(UI_TIMEOUTS.HELP_ON_SCREEN_POLL);
            assert(clock.pending(UI_TIMEOUTS.HELP_WELCOME).length === 1, 'the clock should start once the window is on screen');
        });
    });

    await test('a task changing does not cut the welcome line short', () => {
        const { manager, state } = makeManager({ tasks: makeTasks(3, 0), settle: false });
        state.data.routine['routine-main'].tasks[0].completed = true;
        manager.updateConstantMessage();
        assert(manager.activeMessageKind === 'welcome', 'a task change ended the welcome line');
    });

    // === MODE DESCRIPTIONS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🎯 Mode Descriptions</h4>';

    await test('showModeDescription shows each mode\'s title and description', () => {
        const { manager } = makeManager();
        const expected = {
            'auto-cycle': getLabel('mode.autoTitle'),
            'manual-cycle': getLabel('mode.manualTitle'),
            'todo-mode': getLabel('mode.todoTitle')
        };
        Object.keys(expected).forEach((mode) => {
            manager.showModeDescription(mode);
            assert(manager.activeMessageKind === 'mode', `no mode description for ${mode}`);
            const title = helpWindowEl.querySelector('.mode-help-content h4');
            assert(title && title.textContent.includes(expected[mode]), `${mode} shows the title "${title && title.textContent}"`);
            assert(helpWindowEl.querySelector('.mode-help-content p').textContent.trim().length > 10, `${mode} has no description`);
        });
    });

    await test('showModeDescription falls back to Auto Cycle for an unknown mode', () => {
        const { manager } = makeManager();
        manager.showModeDescription('unknown-mode');
        assert(helpWindowEl.textContent.includes(getLabel('mode.autoTitle')), `window shows "${shownText()}"`);
    });

    // Under the routine the title is hidden by CSS and the mode's own icon
    // leads the sentence instead; both are in the markup.
    await test('a mode description carries the mode icon for the title and for the sentence', () => {
        const { manager } = makeManager();
        manager.showModeDescription('manual-cycle');
        assert(helpWindowEl.querySelector('.mode-help-content h4 svg'), 'the title has no icon');
        assert(helpWindowEl.querySelector('.mode-help-content p .help-window-mode-icon svg'), 'the sentence has no icon');
    });

    await test('a mode description lasts HELP_MODE_DESCRIPTION, then the status line returns', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager({ tasks: makeTasks(2, 0) });
            const statusHTML = helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`).innerHTML;

            manager.showModeDescription('todo-mode');
            assert(clock.pending(UI_TIMEOUTS.HELP_MODE_DESCRIPTION).length === 1, 'no HELP_MODE_DESCRIPTION clock');
            clock.fire(UI_TIMEOUTS.HELP_MODE_DESCRIPTION);

            assert(manager.activeMessageKind === null, 'the mode description is still active');
            assert(helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`).innerHTML === statusHTML,
                'the status line was not restored as it was');
        });
    });

    await test('switching mode again describes the new mode at once', () => {
        const { manager } = makeManager();
        manager.showModeDescription('auto-cycle');
        manager.showModeDescription('todo-mode');
        assert(helpWindowEl.textContent.includes(getLabel('mode.todoTitle')), `window shows "${shownText()}"`);
        assert(manager._queue.length === 0, 'the replaced description must not come back afterwards');
    });

    await test('a mode description marks #task-view while it shows, and unmarks it after', () => {
        let taskView = document.getElementById('task-view');
        const made = !taskView;
        if (made) {
            taskView = document.createElement('div');
            taskView.id = 'task-view';
            document.body.appendChild(taskView);
        }
        try {
            const { manager } = makeManager();
            manager.showModeDescription('auto-cycle');
            assert(taskView.classList.contains(DOM_CLASSES.MODE_DESCRIPTION_VISIBLE), '#task-view was not marked');
            manager.dismissMessage();
            assert(!taskView.classList.contains(DOM_CLASSES.MODE_DESCRIPTION_VISIBLE), '#task-view is still marked');
        } finally {
            if (made) taskView.remove();
            else taskView.classList.remove(DOM_CLASSES.MODE_DESCRIPTION_VISIBLE);
        }
    });

    // === A TASK CHANGE ENDS A MESSAGE ===
    resultsDiv.innerHTML += '<h4 class="test-section">✅ The count is never stale</h4>';

    // Measured Dec 2026: a mode description froze the count for 30s and a tip
    // for 10s, however many tasks were checked under it.
    await test('checking a task ends a mode description and shows the new count', () => {
        const { manager, state } = makeManager({ tasks: makeTasks(3, 0) });
        manager.showModeDescription('auto-cycle');

        manager.updateConstantMessage();
        assert(manager.activeMessageKind === 'mode', 'a re-read with nothing changed ended the message');

        state.data.routine['routine-main'].tasks[0].completed = true;
        manager.updateConstantMessage();
        assert(manager.activeMessageKind === null, 'the mode description outlived a task change');
        assert(shownText().includes('2 tasks remaining'), `window shows "${shownText()}"`);
    });

    await test('adding a task ends a tip', () => {
        const { manager, state } = makeManager({ tasks: makeTasks(1, 0) });
        manager.showCustomizerTip('three-dots');
        assert(manager.activeMessageKind === 'tip', 'the customizer tip did not show');

        state.data.routine['routine-main'].tasks.push({ id: 'added', text: 'Added', completed: false });
        manager.updateConstantMessage();
        assert(manager.activeMessageKind === null, 'the tip outlived a task being added');
        assert(shownText().includes('2 tasks remaining'), `window shows "${shownText()}"`);
    });

    await test('a celebration holds its time through the reset that follows it', () => {
        const { manager, state } = makeManager({ tasks: makeTasks(3, 3) });
        manager.showCycleCompleteMessage();
        state.data.routine['routine-main'].tasks.forEach((task) => { task.completed = false; });
        manager.updateConstantMessage();
        assert(manager.activeMessageKind === 'celebration', 'the reset ended "Cycle Complete!"');
    });

    // === THE QUEUE ===
    resultsDiv.innerHTML += '<h4 class="test-section">🚦 One queue</h4>';

    await test('showCycleCompleteMessage shows the completion line for HELP_CELEBRATION', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showCycleCompleteMessage();
            assert(shownText() === getLabel('help.cycleComplete'), `window shows "${shownText()}"`);
            assert(clock.pending(UI_TIMEOUTS.HELP_CELEBRATION).length === 1, 'no HELP_CELEBRATION clock');
            clock.fire(UI_TIMEOUTS.HELP_CELEBRATION);
            assert(manager.activeMessageKind === null, 'the celebration did not end');
        });
    });

    await test('showCycleCompleteMessage uses the completion line the user picked, and none when turned off', () => {
        const picked = makeManager({ settings: { cycleCompletionToast: 'nailed' } });
        picked.manager.showCycleCompleteMessage();
        assert(shownText() === getLabel('prefs.toastNailed'), `window shows "${shownText()}"`);

        const off = makeManager({ settings: { disableCompletionToast: true } });
        off.manager.showCycleCompleteMessage();
        assert(off.manager.activeMessageKind === null, 'a turned-off completion line still showed');
    });

    await test('showTasksClearedMessage counts the cleared tasks', () => {
        const { manager } = makeManager();
        manager.showTasksClearedMessage(3);
        assert(/3 tasks cleared/i.test(shownText()), `window shows "${shownText()}"`);
        manager.showTasksClearedMessage(1);
        assert(manager.activeMessageKind === 'celebration', 'the celebration was lost');
    });

    await test('a clear with recurring tasks says, in one line, what was cleared and what the recurring ones will do', () => {
        const { manager } = makeManager();
        manager.showTasksClearedMessage(1, { returning: 1, paused: 0 });
        const one = shownText();
        const expected = [getLabel('help.tasksClearedPart', { count: 1 }), getLabel('help.recurringReturnPart', { count: 1 })].join(` ${getLabel('help.clearedPartSeparator')} `);
        assert(one === expected, `window shows "${one}", expected "${expected}"`);
        assert(one === '1 task cleared · 1 recurring task will return on schedule', `the reviewer's wording: "${one}"`);
        // Each clear on a window of its own: one Clear shows one message.
        makeManager().manager.showTasksClearedMessage(0, { returning: 2, paused: 1 });
        assert(shownText() === '2 recurring tasks will return on schedule · 1 recurring task is paused', `window shows "${shownText()}"`);
        makeManager().manager.showTasksClearedMessage(2);
        assert(/2 tasks cleared!/.test(shownText()), `an ordinary clear: "${shownText()}"`);
    });

    await test('a celebration takes the window from a mode description, which does not come back', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showModeDescription('auto-cycle');
            manager.showCycleCompleteMessage();
            assert(manager.activeMessageKind === 'celebration', `showing ${manager.activeMessageKind}`);
            assert(clock.pending(UI_TIMEOUTS.HELP_MODE_DESCRIPTION).length === 0, 'the replaced message kept its timer');

            clock.fire(UI_TIMEOUTS.HELP_CELEBRATION);
            assert(manager.activeMessageKind === null, `the replaced description came back as ${manager.activeMessageKind}`);
        });
    });

    // Before Dec 2026 each message wrote the window directly: a mode switch
    // right after a cycle completed replaced "Cycle Complete!".
    await test('a mode description asked for during a celebration waits and follows it', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showCycleCompleteMessage();
            manager.showModeDescription('todo-mode');
            assert(shownText() === getLabel('help.cycleComplete'), 'the mode description overwrote the celebration');

            clock.fire(UI_TIMEOUTS.HELP_CELEBRATION);
            assert(manager.activeMessageKind === 'mode', `after the celebration: ${manager.activeMessageKind}`);
            assert(helpWindowEl.textContent.includes(getLabel('mode.todoTitle')), `window shows "${shownText()}"`);
        });
    });

    await test('"recurring tasks removed" follows the celebration it is raised with', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showCycleCompleteMessage();
            manager.showRecurringRemovedMessage();
            assert(manager.activeMessageKind === 'celebration', 'the follow-up jumped the celebration');

            clock.fire(UI_TIMEOUTS.HELP_CELEBRATION);
            assert(manager.activeMessageKind === 'follow-up', `after the celebration: ${manager.activeMessageKind}`);
            clock.fire(UI_TIMEOUTS.HELP_TIP);
            assert(manager.activeMessageKind === null, 'the follow-up did not end');
        });
    });

    await test('a tip does not wait: with something more important showing it is dropped', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showModeDescription('auto-cycle');
            manager.showCustomizerTip('three-dots');
            assert(manager.activeMessageKind === 'mode', 'a tip took the window from a mode description');
            assert(manager._queue.length === 0, 'a tip about a moment that has passed was queued');
            clock.fire(UI_TIMEOUTS.HELP_MODE_DESCRIPTION);
            assert(manager.activeMessageKind === null, `the dropped tip showed afterwards as ${manager.activeMessageKind}`);
        });
    });

    // Measured Dec 2026: three presses of the three-dots button kept the tip
    // up for 15s, each press restarting its 10s.
    await test('asking for the message already showing does not restart its clock', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showCustomizerTip('three-dots');
            const timer = clock.pending(UI_TIMEOUTS.HELP_TIP)[0];
            manager.showCustomizerTip('three-dots');
            manager.showCustomizerTip('three-dots');
            const pending = clock.pending(UI_TIMEOUTS.HELP_TIP);
            assert(pending.length === 1 && pending[0] === timer, 'a repeat press restarted the tip');
        });
    });

    await test('the queue holds at most HELP_QUEUE_MAX waiting messages, the most important first', () => {
        const { manager } = makeManager();
        manager.showCycleCompleteMessage();
        const base = { durationMs: 1000, waits: true, render: () => '<p>x</p>' };
        for (let i = 0; i < LIMITS.HELP_QUEUE_MAX + 3; i++) {
            manager._enqueue(Object.assign({}, base, { kind: 'notice', key: `n${i}`, rank: 5 }));
        }
        manager._enqueue(Object.assign({}, base, { kind: 'mode', key: 'important', rank: 3 }));
        assert(manager._queue.length === LIMITS.HELP_QUEUE_MAX, `the queue holds ${manager._queue.length}`);
        assert(manager._queue[0].key === 'important', `first in line is ${manager._queue[0].key}`);
        assert(manager._queue[1].key === 'n0', 'messages of one rank should keep the order they arrived in');
    });

    await test('a message that never becomes visible is dropped after its longest wait', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            onScreen = false;
            manager.showModeDescription('auto-cycle');
            assert(manager.activeMessageKind === 'mode', 'the description should be waiting to be seen');

            manager._active.shownAt = Date.now() - UI_TIMEOUTS.HELP_OFF_SCREEN_MAX_WAIT - 1000;
            clock.fire(UI_TIMEOUTS.HELP_ON_SCREEN_POLL);
            assert(manager.activeMessageKind === null, 'a description of a mode chosen a minute ago was still held');
        });
    });

    await test('switching routine drops what was about the old one, and the recall with it', () => {
        const { manager } = makeManager();
        manager.showCycleCompleteMessage();
        manager.showModeDescription('auto-cycle');      // waiting
        manager.clearTemporaryMessage();
        assert(manager.activeMessageKind === null, `still showing ${manager.activeMessageKind}`);
        assert(manager._queue.length === 0, 'a message about the old routine is still waiting');

        manager.showCustomizerTip('three-dots');
        manager.dismissMessage();
        assert(manager.hasRecallableMessage, 'precondition: the tip should be recallable');
        manager.clearTemporaryMessage();
        assert(!manager.hasRecallableMessage, 'the last routine\'s message can still be recalled');
    });

    await test('switching routine leaves the welcome line alone', () => {
        const { manager } = makeManager({ settle: false });
        manager.clearTemporaryMessage();
        assert(manager.activeMessageKind === 'welcome', 'a routine switch ended the welcome line');
    });

    // === TIPS ===
    resultsDiv.innerHTML += '<h4 class="test-section">💡 Tips about what was touched</h4>';

    await test('the customizer tip lasts HELP_TIP and gives the window back as it was', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager({ tasks: makeTasks(2, 0) });
            const content = helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`);
            const statusHTML = content.innerHTML;

            manager.showCustomizerTip('three-dots');
            assert(content.textContent.includes('+/-') || content.textContent.includes('＋/－'), `the tip reads "${shownText()}"`);
            clock.fire(UI_TIMEOUTS.HELP_TIP);

            assert(content.innerHTML === statusHTML, 'the status line was not restored after the tip');
        });
    });

    // As if the page loaded HELP_CUSTOMIZER_HOVER_GRACE ago.
    const pastHoverGrace = (manager) => { manager._startedAt = Date.now() - UI_TIMEOUTS.HELP_CUSTOMIZER_HOVER_GRACE; };

    await test('the customizer tip shows once per page load on hover', () => {
        const { manager } = makeManager();
        pastHoverGrace(manager);
        manager.showCustomizerTip('hover');
        assert(manager.activeMessageKind === 'tip', 'the first hover did not show the tip');
        manager.dismissMessage();
        manager.showCustomizerTip('hover');
        assert(manager.activeMessageKind === null, 'a second hover showed the tip again');
    });

    // MJ, Dec 2026: the pointer is often already on a task as the page loads.
    await test('a hover in the first HELP_CUSTOMIZER_HOVER_GRACE neither shows the tip nor uses it up', () => {
        const { manager } = makeManager();
        manager.showCustomizerTip('hover');
        assert(manager.activeMessageKind === null, 'a hover right after the page loaded showed the tip');
        pastHoverGrace(manager);
        manager.showCustomizerTip('hover');
        assert(manager.activeMessageKind === 'tip', 'the first hover after the grace did not show the tip');
    });

    await test('a hover the welcome line blocks does not use up the hover tip', () => {
        const { manager } = makeManager({ settle: false });
        pastHoverGrace(manager);
        assert(manager.activeMessageKind === 'welcome', 'fixture: the welcome line is not showing');
        manager.showCustomizerTip('hover');
        assert(manager.activeMessageKind === 'welcome', 'the tip replaced the welcome line');
        manager.dismissMessage();
        manager.showCustomizerTip('hover');
        assert(manager.activeMessageKind === 'tip', 'the tip never appeared: the blocked hover used it up');
    });

    // MJ, Dec 2026: someone who has never pressed +/- still needs the tip, so
    // it does not retire by being shown. Using the button twice retires it.
    await test('the customizer tip does not retire by being shown', () => {
        const { manager } = makeManager();
        for (let i = 0; i < 8; i++) {
            manager.showCustomizerTip('three-dots');
            assert(manager.activeMessageKind === 'tip', `showing ${i + 1} did not appear`);
            manager.dismissMessage();
        }
    });

    await test('the customizer tip retires once the +/- button has been used HELP_CUSTOMIZER_TIP_RETIRE_USES times', () => {
        const { manager, state } = makeManager();
        const row = document.createElement('div');
        row.className = 'task';
        const button = document.createElement('button');
        button.className = 'customize-btn';
        // The real button stops its click from bubbling (taskButtons.js).
        button.addEventListener('click', (e) => e.stopPropagation());
        row.appendChild(button);
        taskListEl.appendChild(row);

        for (let i = 1; i < LIMITS.HELP_CUSTOMIZER_TIP_RETIRE_USES; i++) button.click();
        assert(state.settings.customizerOpenCount === LIMITS.HELP_CUSTOMIZER_TIP_RETIRE_USES - 1,
            `counted ${state.settings.customizerOpenCount} opens`);
        manager.showCustomizerTip('three-dots');
        assert(manager.activeMessageKind === 'tip', 'the tip retired one use early');
        manager.dismissMessage();

        button.click();
        manager.showCustomizerTip('three-dots');
        assert(manager.activeMessageKind === null, 'the tip still shows after the button was used enough');

        button.click();
        assert(state.settings.customizerOpenCount === LIMITS.HELP_CUSTOMIZER_TIP_RETIRE_USES, 'opens are still being counted after the tip retired');
    });

    await test('a customize button outside a task does not count as using the customizer', () => {
        const { state } = makeManager();
        const stray = document.createElement('button');
        stray.className = 'customize-btn';
        document.body.appendChild(stray);
        try {
            stray.click();
            assert(!state.settings.customizerOpenCount, 'a button outside a task was counted');
        } finally {
            stray.remove();
        }
    });

    await test('the Focus View exit tip shows once per page load on hover', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showFocusExitTip('hover');
            assert(shownText().includes('leaves Focus View'), `the tip reads "${shownText()}"`);
            clock.fire(UI_TIMEOUTS.HELP_TIP);
            assert(manager.activeMessageKind === null, 'the tip did not end');

            manager.showFocusExitTip('hover');
            assert(manager.activeMessageKind === null && clock.pending(UI_TIMEOUTS.HELP_TIP).length === 0,
                'a second hover showed the tip again');
        });
    });

    await test('a Focus View exit hover the welcome line blocks does not use up that tip', () => {
        const { manager } = makeManager({ settle: false });
        manager.showFocusExitTip('hover');
        assert(manager.activeMessageKind === 'welcome', 'the tip replaced the welcome line');
        manager.dismissMessage();
        manager.showFocusExitTip('hover');
        assert(manager.activeMessageKind === 'tip', 'the tip never appeared: the blocked hover used it up');
    });

    // === RECALL AND DISMISS ===
    resultsDiv.innerHTML += '<h4 class="test-section">↩️ Recall and dismiss</h4>';

    await test('a tap on a showing message dismisses it', () => {
        const { manager } = makeManager({ tasks: makeTasks(2, 0) });
        manager.showModeDescription('auto-cycle');
        helpWindowEl.click();
        assert(manager.activeMessageKind === null, 'the tap did not dismiss the message');
        assert(shownText().includes('2 tasks remaining'), `window shows "${shownText()}"`);
    });

    await test('a tap on the status line brings the last message back, for its normal time', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showModeDescription('todo-mode');
            clock.fire(UI_TIMEOUTS.HELP_MODE_DESCRIPTION);
            assert(manager.hasRecallableMessage, 'a mode description should be recallable');

            helpWindowEl.click();
            assert(manager.activeMessageKind === 'mode', 'the tap did not bring the message back');
            assert(helpWindowEl.textContent.includes(getLabel('mode.todoTitle')), `window shows "${shownText()}"`);
            assert(clock.pending(UI_TIMEOUTS.HELP_MODE_DESCRIPTION).length === 1, 'the recalled message has no clock');

            helpWindowEl.click();
            assert(manager.activeMessageKind === null, 'a tap on the recalled message did not dismiss it');
            assert(manager.hasRecallableMessage, 'the message should still be recallable after being recalled');
        });
    });

    await test('with nothing to recall, a tap on the status line does nothing', () => {
        const { manager } = makeManager({ tasks: makeTasks(1, 0) });
        const before = helpWindowEl.innerHTML;
        helpWindowEl.click();
        assert(manager.activeMessageKind === null && helpWindowEl.innerHTML === before, 'a tap changed the window');
        assert(!helpWindowEl.classList.contains(DOM_CLASSES.HELP_WINDOW_ACTIONABLE), 'the window looks tappable with nothing to do');
    });

    await test('the welcome line and celebrations are not what a tap brings back', () => {
        const { manager } = makeManager();   // the welcome line has been and gone
        assert(!manager.hasRecallableMessage, 'the welcome line became the last message');
        manager.showCycleCompleteMessage();
        manager.dismissMessage();
        assert(!manager.hasRecallableMessage, 'a celebration became the last message');
    });

    await test('a message that was never seen is not what a tap brings back', async () => {
        await withFakeTimers(async () => {
            const { manager } = makeManager();
            onScreen = false;
            manager.showModeDescription('auto-cycle');
            manager.dismissMessage();
            assert(!manager.hasRecallableMessage, 'a message nobody saw became the last message');
        });
    });

    // On a first visit the welcome line sits under the first-run screen: Tab
    // must not reach a control under there.
    await test('the recall button stays hidden while the message showing cannot be seen', async () => {
        await withFakeTimers(async (clock) => {
            onScreen = false;
            makeManager({ settle: false });
            const recall = helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_RECALL}`);
            assert(recall.hidden === true, 'the recall button is offered for a message nobody can see');
            assert(!helpWindowEl.classList.contains(DOM_CLASSES.HELP_WINDOW_ACTIONABLE), 'the window looks tappable under the screen on top');

            onScreen = true;
            clock.fire(UI_TIMEOUTS.HELP_ON_SCREEN_POLL);
            assert(recall.hidden === false, 'the recall button stayed hidden once the message could be seen');
        });
    });

    await test('the recall button is hidden with nothing to do, and names what it would do', () => {
        const { manager } = makeManager();
        const recall = helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_RECALL}`);
        assert(recall.hidden === true, 'the recall button is offered with nothing to recall');

        manager.showModeDescription('auto-cycle');
        assert(recall.hidden === false, 'the recall button is hidden while a message shows');
        assert(recall.getAttribute('aria-label') === getLabel('help.dismissAction'), `named "${recall.getAttribute('aria-label')}"`);

        recall.click();
        assert(manager.activeMessageKind === null, 'the button did not dismiss the message');
        assert(recall.hidden === false, 'the recall button is hidden with a message to bring back');
        assert(recall.getAttribute('aria-label') === getLabel('help.recallAction'), `named "${recall.getAttribute('aria-label')}"`);

        recall.click();
        assert(manager.activeMessageKind === 'mode', 'the button did not bring the message back');
    });

    await test('a click on the drag handle is not a tap on the window', () => {
        const { manager } = makeManager();
        const handle = document.createElement('button');
        handle.className = DOM_CLASSES.TVL_HANDLE;
        helpWindowEl.appendChild(handle);
        manager.showModeDescription('auto-cycle');
        handle.click();
        assert(manager.activeMessageKind === 'mode', 'the drag handle dismissed the message');
    });

    // === A PLUGIN'S LINE ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔌 A plugin\'s line</h4>';

    /**
     * A manager on a routine a plugin is shown in, and that plugin's line: a
     * paragraph with a time and a button of its own, as Task Timer's is.
     */
    function makeManagerWithLine(opts = {}, definition = {}) {
        const made = makeManager(Object.assign({ tasks: makeTasks(2, 0) }, opts));
        made.state.plugins = { demo: { requestedEnabled: true, enabledRoutineIds: ['routine-main'], lastUsedPluginVersion: null, dataVersion: 1, data: null } };
        const line = document.createElement('p');
        line.textContent = 'Cycle time 1:00 ';
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Stop';
        line.appendChild(button);
        const plugin = { show: true, presses: 0, taps: 0 };
        button.addEventListener('click', () => { plugin.presses++; });
        const unregister = registerHelpLine(Object.assign({ id: 'demo.line', pluginId: 'demo', render: () => (plugin.show ? line : null) }, definition));
        const content = () => helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`);
        const onLine = () => content().firstElementChild === line;
        const recall = helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_RECALL}`);
        return Object.assign(made, { line, button, plugin, unregister, onLine, recall });
    }

    await test('while a plugin offers a line the window rests on it, and a message still takes its time and hands back', async () => {
        await withFakeTimers(async (clock) => {
            const { manager, line, onLine, state } = makeManagerWithLine();
            assert(onLine(), `the window should rest on the plugin's line, shows "${shownText()}"`);
            assert(!shownText().includes('tasks remaining'), 'the status line is still showing');

            // The plugin's element is moved in, never copied: the plugin updates it in place.
            line.firstChild.textContent = 'Cycle time 1:01 ';
            assert(shownText().includes('1:01'), 'the window shows a copy of the line');

            // A task is checked off: nothing the line reports, so it stays.
            state.data.routine['routine-main'].tasks[0].completed = true;
            manager.updateConstantMessage();
            assert(onLine(), 'a change to the routine replaced the plugin\'s line');

            manager.showModeDescription('auto-cycle');
            assert(manager.activeMessageKind === 'mode' && !onLine(), 'a message did not take the window');
            clock.fire(UI_TIMEOUTS.HELP_MODE_DESCRIPTION);
            assert(manager.activeMessageKind === null && onLine(), `the plugin's line did not return, shows "${shownText()}"`);
        });
    });

    await test('a line that arrives under a tip or a mode description takes the window at once; a notice or a celebration keeps its time', async () => {
        await withFakeTimers(async (clock) => {
            const { manager, plugin, onLine } = makeManagerWithLine();
            plugin.show = false;
            refreshHelpLines();
            assert(!onLine() && shownText().includes('2 tasks remaining'), 'precondition: no line, the status line shows');

            // Play pressed while a mode description is up: the time shows now.
            manager.showModeDescription('auto-cycle');
            plugin.show = true;
            refreshHelpLines();
            assert(manager.activeMessageKind === null && onLine(), `the line waited behind the description, shows "${shownText()}"`);

            // The description can still be brought back: line → status → message.
            helpWindowEl.click();
            helpWindowEl.click();
            assert(manager.activeMessageKind === 'mode', 'the description it replaced cannot be recalled');
            // A line that was already offered when the message came does not end it.
            refreshHelpLines();
            assert(manager.activeMessageKind === 'mode', 'a redraw of the line ended a message shown over it');
            manager.dismissMessage();

            // A first-use notice and a celebration are not cut short.
            plugin.show = false;
            refreshHelpLines();
            manager._enqueue({ kind: 'notice', key: 'n', rank: 5, durationMs: 1000, waits: true, render: () => '<p>notice</p>' });
            plugin.show = true;
            refreshHelpLines();
            assert(manager.activeMessageKind === 'notice', 'the line cut a first-use notice short');
            clock.fire(1000);
            assert(manager.activeMessageKind === null && onLine(), `the line did not follow the notice, shows "${shownText()}"`);

            plugin.show = false;
            refreshHelpLines();
            manager.showCycleCompleteMessage();
            plugin.show = true;
            refreshHelpLines();
            assert(manager.activeMessageKind === 'celebration', 'the line cut a celebration short');
        });
    });

    await test('a tap steps on: the plugin\'s line, the status line, the last message, and back to the line', async () => {
        await withFakeTimers(async (clock) => {
            const { manager, onLine, recall } = makeManagerWithLine();
            assert(helpWindowEl.classList.contains(DOM_CLASSES.HELP_WINDOW_ACTIONABLE), 'the window does not look tappable on the plugin\'s line');
            assert(recall.hidden === false, 'the keyboard button is hidden on the plugin\'s line');
            assert(recall.getAttribute('aria-label') === getLabel('help.showStatusAction'), `named "${recall.getAttribute('aria-label')}"`);

            // With no message to bring back: line → status → line.
            helpWindowEl.click();
            assert(!onLine() && shownText().includes('2 tasks remaining'), `first tap shows "${shownText()}"`);
            assert(recall.getAttribute('aria-label') === getLabel('help.showPluginLineAction'), `named "${recall.getAttribute('aria-label')}"`);
            recall.click();
            assert(onLine(), 'the second tap did not return to the plugin\'s line');

            // With one: line → status → the message → line.
            manager.showModeDescription('todo-mode');
            clock.fire(UI_TIMEOUTS.HELP_MODE_DESCRIPTION);
            assert(onLine(), 'precondition: back on the line after the message');
            helpWindowEl.click();
            assert(shownText().includes('2 tasks remaining'), `expected the status line, shows "${shownText()}"`);
            assert(recall.getAttribute('aria-label') === getLabel('help.recallAction'), `named "${recall.getAttribute('aria-label')}"`);
            helpWindowEl.click();
            assert(manager.activeMessageKind === 'mode', 'the tap on the status line did not bring the last message back');
            assert(recall.getAttribute('aria-label') === getLabel('help.dismissAction'), `named "${recall.getAttribute('aria-label')}"`);
            helpWindowEl.click();
            assert(manager.activeMessageKind === null && onLine(), `a tap on the message did not end on the plugin's line, shows "${shownText()}"`);
        });
    });

    await test('the status line the user tapped across to stays through a message, until they tap back', async () => {
        await withFakeTimers(async () => {
            const { manager, onLine } = makeManagerWithLine();
            helpWindowEl.click();
            assert(shownText().includes('2 tasks remaining'), 'precondition: on the status line');
            manager.showCycleCompleteMessage();
            manager.dismissMessage();
            assert(!onLine() && shownText().includes('2 tasks remaining'), `a message put the plugin's line back, shows "${shownText()}"`);
            helpWindowEl.click();
            assert(onLine(), 'a tap did not return to the plugin\'s line');
        });
    });

    await test('a button inside the plugin\'s line is the plugin\'s, not a tap on the window', () => {
        const { button, plugin, onLine } = makeManagerWithLine();
        button.click();
        assert(plugin.presses === 1, 'the plugin\'s button did not get its click');
        assert(onLine(), 'the click on the plugin\'s button stepped the window on');
    });

    await test('the plugin may take a tap on its own line, and then names it; one that throws has not taken it', () => {
        let takes = true;
        let taps = 0;
        const { onLine, recall } = makeManagerWithLine({}, {
            onTap: () => {
                taps++;
                if (takes === 'throw') throw new Error('boom');
                return takes;
            },
            tapLabelKey: () => (takes === true ? 'plugin.taskTimerInterruptedAction' : null)
        });
        refreshHelpLines();
        assert(recall.getAttribute('aria-label') === getLabel('plugin.taskTimerInterruptedAction'), `named "${recall.getAttribute('aria-label')}"`);
        helpWindowEl.click();
        assert(taps === 1 && onLine(), 'the plugin took the tap but the window stepped on');

        takes = false;
        refreshHelpLines();
        assert(recall.getAttribute('aria-label') === getLabel('help.showStatusAction'), `named "${recall.getAttribute('aria-label')}"`);
        helpWindowEl.click();
        assert(taps === 2 && !onLine(), 'the plugin declined the tap and the window did not step on');

        helpWindowEl.click();
        assert(onLine(), 'precondition: back on the line');
        takes = 'throw';
        helpWindowEl.click();
        assert(!onLine(), 'a plugin that threw kept the tap');
    });

    await test('the line goes when the plugin has nothing to show, and the next one shows itself', () => {
        const { plugin, onLine, recall, unregister } = makeManagerWithLine();
        helpWindowEl.click();
        assert(!onLine(), 'precondition: the user tapped across to the status line');

        plugin.show = false;
        refreshHelpLines();
        assert(shownText().includes('2 tasks remaining'), `expected the status line, shows "${shownText()}"`);
        assert(recall.hidden === true, 'the keyboard button is offered with nothing to do');
        assert(!helpWindowEl.classList.contains(DOM_CLASSES.HELP_WINDOW_ACTIONABLE), 'the window looks tappable with nothing to do');

        plugin.show = true;
        refreshHelpLines();
        assert(onLine(), 'a line offered anew stayed behind the status line');

        unregister();
        assert(!onLine() && shownText().includes('2 tasks remaining'), 'the line outlived its plugin');
    });

    await test('no plugin line with the Help window off, in a routine the plugin is not shown in, or before state is ready', () => {
        const off = makeManagerWithLine({ settings: { customColors: { showHelpWindow: false } } });
        assert(!off.onLine(), 'a line was drawn with the Help window switched off');
        off.unregister();

        const elsewhere = makeManagerWithLine();
        elsewhere.state.plugins.demo.enabledRoutineIds = ['another-routine'];
        refreshHelpLines();
        assert(!elsewhere.onLine(), 'a line was drawn in a routine the plugin is not shown in');
        elsewhere.unregister();

        const early = makeManagerWithLine({ ready: false });
        assert(!early.onLine(), 'a line was drawn before state was ready');
    });

    await test('destroy stops listening for plugin lines', () => {
        const { manager, plugin, onLine } = makeManagerWithLine();
        manager.destroy();
        plugin.show = false;
        refreshHelpLines();
        assert(onLine(), 'a destroyed window still redrew for a plugin');
    });

    // === NOTICES ===
    resultsDiv.innerHTML += '<h4 class="test-section">📣 First-use notices</h4>';

    await test('a notice shows for HELP_NOTICE', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showNotice('offline-ready');
            assert(manager.activeMessageKind === 'notice', 'the notice did not show');
            assert(shownText() === getLabel('help.noticeOfflineReady'), `window shows "${shownText()}"`);
            clock.fire(UI_TIMEOUTS.HELP_NOTICE);
            assert(manager.activeMessageKind === null, 'the notice did not end');
        });
    });

    await test('an unknown notice kind shows nothing', () => {
        const { manager } = makeManager();
        manager.showNotice('toString');
        manager.showNotice('nope');
        assert(manager.activeMessageKind === null, 'an unknown notice kind showed something');
    });

    // The first visit's "works offline" arrives while the first-run screen
    // covers the app. It is a one-time event, so it waits however long.
    await test('a notice waits behind the welcome line and then waits to be seen', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager({ settle: false });
            manager.showNotice('offline-ready');
            assert(manager.activeMessageKind === 'welcome', 'the notice took the window from the welcome line');

            clock.fire(UI_TIMEOUTS.HELP_WELCOME);
            assert(manager.activeMessageKind === 'notice', `after the welcome line: ${manager.activeMessageKind}`);
        });

        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            onScreen = false;
            manager.showNotice('install');
            manager._active.shownAt = Date.now() - 10 * UI_TIMEOUTS.HELP_OFF_SCREEN_MAX_WAIT;
            clock.fire(UI_TIMEOUTS.HELP_ON_SCREEN_POLL);
            assert(manager.activeMessageKind === 'notice', 'a notice nobody has seen was given up on');
            assert(clock.pending(UI_TIMEOUTS.HELP_NOTICE).length === 0, 'the notice\'s clock ran while it was hidden');
        });
    });

    await test('a notice interrupted by a celebration comes back afterwards', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showNotice('offline-ready');
            manager.showCycleCompleteMessage();
            assert(manager.activeMessageKind === 'celebration', 'the celebration did not take the window');
            clock.fire(UI_TIMEOUTS.HELP_CELEBRATION);
            assert(manager.activeMessageKind === 'notice', `after the celebration: ${manager.activeMessageKind}`);
        });
    });

    await test('two notices take turns', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showNotice('offline-ready');
            manager.showNotice('install');
            assert(shownText() === getLabel('help.noticeOfflineReady'), 'the second notice replaced the first');
            clock.fire(UI_TIMEOUTS.HELP_NOTICE);
            assert(shownText() === getLabel('help.noticeInstall'), `window shows "${shownText()}"`);
        });
    });

    // Before Dec 2026 a user who had turned the Help window off never learned
    // the app works offline: the notice was written into a hidden element.
    await test('with the Help window turned off a notice is a notification instead', () => {
        const { manager } = makeManager({ settings: { customColors: { showHelpWindow: false } } });
        manager.showNotice('offline-ready');
        assert(manager.activeMessageKind === null, 'a message was put in a window that is switched off');
        assert(notifications.length === 1, `expected one notification, got ${notifications.length}`);
        assert(notifications[0].message === getLabel('help.noticeOfflineReady'), `notified "${notifications[0].message}"`);
        assert(notifications[0].duration === UI_TIMEOUTS.HELP_NOTICE, 'the notification should last as long as the notice would');
    });

    await test('with the Help window turned off other messages are not notifications, and its status line stays current', () => {
        const { manager } = makeManager({ tasks: makeTasks(2, 0), settings: { customColors: { showHelpWindow: false } }, settle: false });
        assert(manager.activeMessageKind === null, 'the welcome line was queued for a window that is off');
        assert(shownText().includes('2 tasks remaining'), `the hidden window holds "${shownText()}"`);

        manager.showModeDescription('auto-cycle');
        manager.showCustomizerTip('three-dots');
        manager.showCycleCompleteMessage();
        assert(notifications.length === 0, `${notifications.length} notifications were raised`);
    });

    // === ROTATING TIPS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔁 Rotating tips</h4>';

    const tipsFile = await fetch('/modules/labels/loading-tips.json').then((response) => response.json());

    await test('every Help window tip in loading-tips.json names an in-app tip word for word', () => {
        const listed = tipsFile.helpWindow;
        assert(Array.isArray(listed) && listed.length > 0, 'loading-tips.json has no helpWindow list');
        const inApp = new Set(tipsFile.inApp);
        const ids = new Set();
        listed.forEach((entry) => {
            assert(typeof entry.id === 'string' && entry.id, 'an entry has no id');
            assert(!ids.has(entry.id), `the id "${entry.id}" is used twice`);
            ids.add(entry.id);
            assert(inApp.has(entry.tip), `"${entry.tip}" is not an inApp tip (the app would skip it)`);
            assert(!entry.action || VALID_ACTION_IDS.has(entry.action), `"${entry.action}" is not a Quick Actions id, so "${entry.id}" could never retire by use`);
            assert(!LABEL_ROTATING_TIP_IDS.includes(entry.id), `the id "${entry.id}" belongs to a tip kept in labels`);
        });
    });

    // Tips are turned on AFTER the welcome line has gone, so the tip that
    // follows it on arrival does not get in the way of what a test asks for.
    const makeManagerWithTips = async (opts = {}) => {
        const made = makeManager(opts);
        made.state.settings.helpTipsEnabled = true;
        await made.manager._loadRotatingTips();
        return made;
    };

    const idleLongEnough = (manager) => {
        manager._lastInputAt = Date.now() - UI_TIMEOUTS.HELP_ROTATING_TIP_IDLE - 1000;
        manager._lastRotatingTipAt = 0;
    };

    await test('a rotating tip shows on arrival, right after the welcome line', async () => {
        await withFakeTimers(async (clock) => {
            const { manager, state } = makeManager({ settings: { helpTipsEnabled: true }, settle: false });
            await manager._loadRotatingTips();
            clock.fire(UI_TIMEOUTS.HELP_WELCOME);
            assert(manager.activeMessageKind === 'rotating-tip', `after the welcome line: ${manager.activeMessageKind}`);
            assert(shownText().length > 10, 'the tip is empty');
            const counted = Object.keys(manager._unsavedTipShows);
            assert(counted.length === 1 && manager._unsavedTipShows[counted[0]] === 1, 'the showing was not counted once');
        });
    });

    await test('REGRESSION: saving the tip count is not an undo step (system write)', async () => {
        // Dec 2026 review: the count is saved on the next key press or tap, and
        // after a reload that save became an undo step and cleared Redo —
        // Alt+Shift+F, or any tap, right after an Undo lost the Redo.
        const { manager, appState } = await makeManagerWithTips();
        const calls = [];
        const realUpdate = appState.update;
        appState.update = (producer, immediate, options) => { calls.push(options); realUpdate(producer); };
        idleLongEnough(manager);
        assert(manager._maybeShowRotatingTip() === true, 'no rotating tip showed');
        document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
        assert(calls.length === 1, `expected one save, got ${calls.length}`);
        assert(calls[0]?.system === true, `the save is a user step: options ${JSON.stringify(calls[0])}`);
    });

    // A tip shows while the app sits idle, and an idle app must not save: a
    // save moves lastModified and wakes every other open tab. The count is
    // written the next time the user does something.
    await test('showing a rotating tip saves nothing until the user next touches the app', async () => {
        const { manager, appState, state } = await makeManagerWithTips();
        let saves = 0;
        const realUpdate = appState.update;
        appState.update = (producer) => { saves++; realUpdate(producer); };

        idleLongEnough(manager);
        assert(manager._maybeShowRotatingTip() === true, 'no rotating tip showed');
        const id = Object.keys(manager._unsavedTipShows)[0];
        assert(saves === 0 && !state.settings.helpTipShows, 'showing a tip wrote to state while the app was idle');
        // Counted all the same: it is already one showing nearer its limit.
        state.settings.helpTipShows = { [id]: LIMITS.HELP_ROTATING_TIP_MAX_SHOWS - 1 };
        assert(!manager._rotatingTipCandidates().some((tip) => tip.id === id), 'an unsaved showing was not counted towards the limit');
        delete state.settings.helpTipShows;

        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        assert(saves === 1 && state.settings.helpTipShows[id] === 1, `after a tap: ${saves} saves, stored ${JSON.stringify(state.settings.helpTipShows)}`);

        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        assert(saves === 1, 'a second tap saved again with nothing new to save');
    });

    // NOT FOR PUBLIC USE YET (MJ, Dec 2026): there is no switch for this in
    // the app. The setting exists so one can be added later.
    await test('settings.helpTipsEnabled === false turns rotating tips off', async () => {
        const { manager } = makeManager({ settings: { helpTipsEnabled: false } });
        await manager._loadRotatingTips();
        idleLongEnough(manager);
        assert(manager._maybeShowRotatingTip() === false, 'a rotating tip showed with tips turned off');
        assert(manager._maybeShowRotatingTip({ arrival: true }) === false, 'the arrival tip showed with tips turned off');
    });

    await test('rotating tips are on when the setting is absent', async () => {
        const { manager, state } = makeManager();
        delete state.settings.helpTipsEnabled;
        await manager._loadRotatingTips();
        idleLongEnough(manager);
        assert(manager._maybeShowRotatingTip() === true, 'no rotating tip with the setting absent');
    });

    await test('a rotating tip waits for a pause, and for the gap since the last one', async () => {
        const { manager } = await makeManagerWithTips();

        manager._lastInputAt = Date.now();
        manager._lastRotatingTipAt = 0;
        assert(manager._maybeShowRotatingTip() === false, 'a tip showed while the user was busy');

        idleLongEnough(manager);
        manager._lastRotatingTipAt = Date.now() - 1000;
        assert(manager._maybeShowRotatingTip() === false, 'a tip showed a second after the last one');

        idleLongEnough(manager);
        assert(manager._maybeShowRotatingTip() === true, 'no tip after a pause and a gap');
    });

    await test('a tap or a key press counts as the user being busy', async () => {
        const { manager } = await makeManagerWithTips();
        idleLongEnough(manager);
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        assert(Date.now() - manager._lastInputAt < 1000, 'a tap did not restart the wait');
        idleLongEnough(manager);
        document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }));
        assert(Date.now() - manager._lastInputAt < 1000, 'a key press did not restart the wait');
    });

    await test('a rotating tip never takes the window from another message, or shows unseen', async () => {
        const { manager } = await makeManagerWithTips();
        idleLongEnough(manager);

        manager.showModeDescription('auto-cycle');
        assert(manager._maybeShowRotatingTip() === false && manager.activeMessageKind === 'mode', 'a rotating tip interrupted a message');
        manager.dismissMessage();

        onScreen = false;
        assert(manager._maybeShowRotatingTip() === false, 'a rotating tip was spent on a window nobody can see');
        onScreen = true;

        document.body.classList.add(DOM_CLASSES.FIRST_RUN_WELCOME_ACTIVE);
        try {
            assert(manager._maybeShowRotatingTip() === false, 'a rotating tip showed during the first-run screen');
        } finally {
            document.body.classList.remove(DOM_CLASSES.FIRST_RUN_WELCOME_ACTIVE);
        }
    });

    await test('a rotating tip stops after HELP_ROTATING_TIP_MAX_SHOWS showings', async () => {
        const { manager, state } = await makeManagerWithTips();
        const first = manager._rotatingTipCandidates()[0];
        assert(first, 'there are no rotating tips at all');

        state.settings.helpTipShows = { [first.id]: LIMITS.HELP_ROTATING_TIP_MAX_SHOWS };
        assert(!manager._rotatingTipCandidates().some((tip) => tip.id === first.id), `"${first.id}" is still offered after its last showing`);
    });

    await test('the least-shown tip goes first', async () => {
        const { manager, state } = await makeManagerWithTips();
        const all = manager._rotatingTipCandidates();
        assert(all.length >= 3, `expected several tips, got ${all.length}`);

        const shows = {};
        all.forEach((tip) => { shows[tip.id] = 2; });
        shows[all[all.length - 1].id] = 0;
        state.settings.helpTipShows = shows;
        assert(manager._rotatingTipCandidates()[0].id === all[all.length - 1].id, 'a tip shown twice went before one never shown');
    });

    await test('a tip about an action retires once the action has been used HELP_ROTATING_TIP_RETIRE_USES times', async () => {
        const { manager, state } = await makeManagerWithTips();
        const about = tipsFile.helpWindow.find((entry) => entry.action);
        assert(manager._rotatingTipCandidates().some((tip) => tip.id === about.id), `precondition: "${about.id}" should be offered`);

        state.settings.quickActions = { counts: { [about.action]: LIMITS.HELP_ROTATING_TIP_RETIRE_USES - 1 } };
        assert(manager._rotatingTipCandidates().some((tip) => tip.id === about.id), `"${about.id}" retired one use early`);

        state.settings.quickActions.counts[about.action] = LIMITS.HELP_ROTATING_TIP_RETIRE_USES;
        assert(!manager._rotatingTipCandidates().some((tip) => tip.id === about.id), `"${about.id}" still shows to someone who uses the feature`);
    });

    // The tips in the file describe Home View's buttons.
    await test('in Focus View only the tips kept in labels are offered', async () => {
        const { manager } = await makeManagerWithTips();
        document.body.classList.add(DOM_CLASSES.FOCUS_MODE);
        const fileIds = new Set(tipsFile.helpWindow.map((entry) => entry.id));
        const offered = manager._rotatingTipCandidates();
        assert(offered.length > 0, 'no tips at all in Focus View');
        assert(!offered.some((tip) => fileIds.has(tip.id)), 'a Home View tip was offered in Focus View');
    });

    // Dec 2026 tip audit: tips that are only true on some devices, with some
    // settings or in one view live in labels and say when they apply.
    const offeredIds = (manager) => manager._rotatingTipCandidates().map((tip) => tip.id);
    const showOnly = (manager, state, id) => {
        const shows = {};
        manager._rotatingTipCandidates().forEach((tip) => { if (tip.id !== id) shows[tip.id] = LIMITS.HELP_ROTATING_TIP_MAX_SHOWS; });
        state.settings.helpTipShows = shows;
        idleLongEnough(manager);
        assert(manager._maybeShowRotatingTip() === true, `the "${id}" tip did not show`);
        return shownText();
    };
    const withHover = async (hover, fn) => {
        const real = window.matchMedia;
        window.matchMedia = (query) => ({ matches: query === MEDIA_QUERIES.HOVER_POINTER ? hover : real.call(window, query).matches, media: query, addEventListener() {}, removeEventListener() {} });
        try { return await fn(); } finally { window.matchMedia = real; }
    };

    await test('the task-buttons tip names how this user opens them: three dots, hover, or a long press', async () => {
        await withHover(false, async () => {
            const { manager, state } = await makeManagerWithTips();
            state.settings.showThreeDots = true;
            assert(/⋮/.test(showOnly(manager, state, 'task-buttons')), `three dots on: "${shownText()}"`);
        });
        await withHover(true, async () => {
            const { manager, state } = await makeManagerWithTips();
            state.settings.showThreeDots = false;
            assert(/^Hover over/.test(showOnly(manager, state, 'task-buttons')), `mouse, no dots: "${shownText()}"`);
        });
        await withHover(false, async () => {
            const { manager, state } = await makeManagerWithTips();
            state.settings.showThreeDots = false;
            assert(/^Long-press/.test(showOnly(manager, state, 'task-buttons')), `touch, no dots: "${shownText()}"`);
        });
    });

    await test('the search tip waits until the routine has enough tasks for the search button', async () => {
        const { manager, state } = await makeManagerWithTips();
        const tasks = state.data.routine['routine-main'].tasks;
        tasks.length = 0;
        for (let i = 0; i < LIMITS.TASK_SEARCH_MIN_TASKS - 1; i++) tasks.push({ id: `t${i}`, text: `Task ${i}` });
        assert(!offeredIds(manager).includes('search'), 'the search tip is offered with no search button');
        tasks.push({ id: 'last', text: 'Last' });
        assert(offeredIds(manager).includes('search'), 'the search tip is not offered once the button shows');
    });

    await test('the Task Timer tip stops once the timer has been added', async () => {
        const { manager, state } = await makeManagerWithTips();
        assert(offeredIds(manager).includes('task-timer'), 'the Task Timer tip is not offered');
        state.plugins = { taskTimer: { requestedEnabled: true } };
        assert(!offeredIds(manager).includes('task-timer'), 'the Task Timer tip is offered to someone who added it');
    });

    await test('keyboard tips only with a mouse, and they name this platform\'s keys and the undo limit', async () => {
        await withHover(false, async () => {
            const { manager } = await makeManagerWithTips();
            const ids = offeredIds(manager);
            assert(!ids.includes('undo-shortcuts') && !ids.includes('focus-shortcut'), 'keyboard tips offered on a touch screen');
            assert(ids.includes('icon-names'), 'the press-and-hold tip is not offered on a touch screen');
        });
        await withHover(true, async () => {
            const { manager, state } = await makeManagerWithTips();
            assert(!offeredIds(manager).includes('icon-names'), 'the press-and-hold tip is offered with a mouse');
            const text = showOnly(manager, state, 'undo-shortcuts');
            assert(/\+Z/.test(text) && text.includes(String(LIMITS.UNDO_STACK)) && !/\{/.test(text), `undo tip reads "${text}"`);
        });
    });

    await test('Focus View tips only in Focus View, and Home View tips kept in labels only in Home View', async () => {
        await withHover(true, async () => {
            const { manager, state } = await makeManagerWithTips();
            state.data.routine['routine-main'].tasks = Array.from({ length: LIMITS.TASK_SEARCH_MIN_TASKS }, (_, i) => ({ id: `t${i}`, text: `T${i}` }));
            const focusOnly = ['focus-move', 'focus-leave', 'focus-menu'];
            const homeOnly = ['task-buttons', 'search', 'focus-shortcut'];
            let ids = offeredIds(manager);
            assert(!focusOnly.some((id) => ids.includes(id)), `a Focus View tip in Home View: ${ids.join(', ')}`);
            assert(homeOnly.every((id) => ids.includes(id)), `a Home View tip is missing: ${ids.join(', ')}`);
            document.body.classList.add(DOM_CLASSES.FOCUS_MODE);
            ids = offeredIds(manager);
            assert(focusOnly.every((id) => ids.includes(id)), `a Focus View tip is missing: ${ids.join(', ')}`);
            assert(!homeOnly.some((id) => ids.includes(id)), `a Home View tip in Focus View: ${ids.join(', ')}`);
            assert(/Esc/.test(showOnly(manager, state, 'focus-leave')), `with a mouse the leave tip reads "${shownText()}"`);
        });
    });

    // Dec 2026: nothing said the Task tab exists. Once, the first time it is there.
    const withTaskDot = async (fn) => {
        const dot = document.createElement('button');
        dot.className = 'dot focus-task-dot';
        let opened = 0;
        dot.addEventListener('click', () => { opened++; });
        document.body.appendChild(dot);
        document.body.classList.add(DOM_CLASSES.FOCUS_MODE);
        try { return await fn(dot, () => opened); } finally { dot.remove(); }
    };

    await test('the Task tab is introduced once in Focus View; a tap opens it; it is saved on the next touch, not while idle', async () => {
        await withTaskDot(async (dot, opened) => {
            const { manager, appState, state } = makeManager();
            const calls = [];
            const realUpdate = appState.update;
            appState.update = (producer, immediate, options) => { calls.push(options); realUpdate(producer); };
            assert(manager._maybeIntroduceTaskTab() === true, 'the Task tab was not introduced');
            assert(manager.activeMessageKind === 'notice', `showing: ${manager.activeMessageKind}`);
            assert(/Task tab/.test(shownText()), `the window reads "${shownText()}"`);
            assert(manager._maybeIntroduceTaskTab() === false, 'introduced twice in one visit');
            assert(calls.length === 0, 'saved while the app sat idle');
            helpWindowEl.click();
            assert(opened() === 1, 'a tap on the notice did not open the Task tab');
            document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
            assert(state.settings.taskTabIntroduced === true, 'not remembered after the next touch');
            assert(calls.length === 1 && calls[0]?.system === true, `the save is a user step: ${JSON.stringify(calls)}`);
            const again = makeManager({ settings: { taskTabIntroduced: true } });
            assert(again.manager._maybeIntroduceTaskTab() === false, 'introduced again after a reload');
        });
    });

    await test('the Task tab introduction waits while the first run\'s Focus View notice is up, then comes', async () => {
        await withTaskDot(async () => {
            const notice = document.createElement('div');
            notice.className = `notification ${DOM_CLASSES.FOCUS_FIRST_RUN_NOTICE}`;
            document.body.appendChild(notice);
            try {
                const { manager } = makeManager();
                assert(manager._maybeIntroduceTaskTab() === false, 'introduced while the Focus View notice was up');
                assert(manager.activeMessageKind !== 'notice', 'the Help window spoke over the notice');
                notice.remove();
                assert(manager._maybeIntroduceTaskTab() === true, 'not introduced once the notice had gone');
            } finally { notice.remove(); }
        });
    });

    await test('opening the Task tab first drops the introduction; none in Home View or during the first-run introduction', async () => {
        await withTaskDot(async () => {
            const { manager, state } = makeManager();
            manager.showModeDescription('todo-mode');                 // something showing, so the notice waits
            assert(manager._maybeIntroduceTaskTab() === true, 'not queued');
            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: { id: 'focus-task-panel' } }));
            manager.dismissMessage();
            assert(manager.activeMessageKind !== 'notice', 'the introduction showed after the user had opened the tab');
            document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
            assert(state.settings.taskTabIntroduced === true, 'opening the tab was not remembered');

            document.body.classList.add(DOM_CLASSES.FIRST_RUN_WELCOME_ACTIVE);
            assert(makeManager().manager._maybeIntroduceTaskTab() === false, 'introduced during the first-run introduction');
            document.body.classList.remove(DOM_CLASSES.FIRST_RUN_WELCOME_ACTIVE);
            document.body.classList.remove(DOM_CLASSES.FOCUS_MODE);
            assert(makeManager().manager._maybeIntroduceTaskTab() === false, 'introduced in Home View, where there is no Task tab');
        });
    });

    await test('the "tap here to recall" tip is only offered once there is something to recall, and a tap on it recalls', async () => {
        const { manager, state } = await makeManagerWithTips();
        assert(!manager._rotatingTipCandidates().some((tip) => tip.id === 'recall'), 'the recall tip is offered with nothing to recall');

        manager.showModeDescription('todo-mode');
        manager.dismissMessage();
        assert(manager._rotatingTipCandidates().some((tip) => tip.id === 'recall'), 'the recall tip is not offered');

        // Make it the only tip left so it is the one shown.
        const shows = {};
        manager._rotatingTipCandidates().forEach((tip) => { if (tip.id !== 'recall') shows[tip.id] = LIMITS.HELP_ROTATING_TIP_MAX_SHOWS; });
        state.settings.helpTipShows = shows;
        idleLongEnough(manager);
        assert(manager._maybeShowRotatingTip() === true, 'the recall tip did not show');
        assert(/see the last one again/.test(shownText()), `the tip reads "${shownText()}"`);

        helpWindowEl.click();
        assert(manager.activeMessageKind === 'mode', `a tap on "tap here" showed ${manager.activeMessageKind}`);
        assert(manager._last && manager._last.kind === 'mode', 'the recall tip replaced the message it points at');
    });

    await test('a rotating tip from the file is escaped', async () => {
        const { manager } = makeManager();
        manager._enqueue(manager._tipMessage(null, { icon: 'lightbulb', text: '<img src=x onerror=alert(1)> tip' }));
        assert(!helpWindowEl.querySelector('img'), 'text from the tips file reached the page as markup');
        assert(shownText().includes('<img'), `the tip reads "${shownText()}"`);
    });

    // === THE REAL ON-SCREEN CHECK ===
    resultsDiv.innerHTML += '<h4 class="test-section">👁️ Is it on screen?</h4>';

    await test('_isOnScreen: false with no size, true when laid out in view, false when covered or off the edge', () => {
        const { manager } = makeManager();
        const check = () => realIsOnScreen.call(manager);
        const style = helpWindowEl.getAttribute('style');
        const cover = document.createElement('div');
        try {
            assert(check() === false, 'a window with no size counts as on screen');

            helpWindowEl.style.cssText = 'display:block;position:fixed;top:20px;left:20px;width:200px;height:40px;z-index:2147483000;';
            assert(check() === true, 'a window laid out in view does not count as on screen');

            cover.style.cssText = 'position:fixed;inset:0;z-index:2147483600;';
            document.body.appendChild(cover);
            assert(check() === false, 'a window under a full-screen layer counts as on screen');
            cover.remove();

            helpWindowEl.style.left = '-5000px';
            assert(check() === false, 'a window off the edge counts as on screen');
        } finally {
            cover.remove();
            if (style === null) helpWindowEl.removeAttribute('style');
            else helpWindowEl.setAttribute('style', style);
        }
    });

    // === ANNOUNCEMENTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔊 Announcements</h4>';

    // Nov 2026: #help-window is role="note", not a live region — its status line
    // was re-spoken after nearly every action. The one-off messages are
    // announced explicitly instead; the status line is not.
    const spokenAfterFrame = async () => {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        return document.getElementById('live-region')?.textContent || '';
    };
    const withLiveRegion = async (fn) => {
        let region = document.getElementById('live-region');
        const made = !region;
        if (made) { region = document.createElement('div'); region.id = 'live-region'; document.body.appendChild(region); }
        const before = region.textContent;
        try { region.textContent = ''; return await fn(); } finally { if (made) region.remove(); else region.textContent = before; }
    };

    await test('a mode description is announced, as the window shows it', async () => {
        await withLiveRegion(async () => {
            const { manager } = makeManager();
            manager.showModeDescription('todo-mode');
            const spoken = await spokenAfterFrame();
            if (!spoken.trim()) throw new Error('the mode description was not announced');
            if (spoken.trim() !== shownText()) {
                throw new Error(`announced text differs from what the window shows: "${spoken}"`);
            }
        });
    });

    await test('a message is not announced until it can be seen', async () => {
        await withLiveRegion(async () => {
            const { manager } = makeManager();
            onScreen = false;
            manager.showModeDescription('todo-mode');
            if ((await spokenAfterFrame()).trim()) throw new Error('a message behind something else was announced');
        });
    });

    await test('a status-line refresh is not announced', async () => {
        await withLiveRegion(async () => {
            const { manager } = makeManager({ tasks: makeTasks(2, 0) });
            manager._restoreConstantMessage();
            if (await spokenAfterFrame()) throw new Error('the status line was announced');
        });
    });

    await test('a celebration is not announced here (cycleCompletion announces it)', async () => {
        await withLiveRegion(async () => {
            const { manager } = makeManager();
            manager.showCycleCompleteMessage();
            if (await spokenAfterFrame()) throw new Error('the help window announced the celebration as well');
        });
    });

    // === LABELS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🏷️ Labels</h4>';

    await test('refreshLabels redraws the showing message and keeps its clock', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showModeDescription('auto-cycle');
            const timer = clock.pending(UI_TIMEOUTS.HELP_MODE_DESCRIPTION)[0];
            helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`).innerHTML = '<p>stale words</p>';

            manager.refreshLabels();

            assert(helpWindowEl.textContent.includes(getLabel('mode.autoTitle')), `window shows "${shownText()}"`);
            const pending = clock.pending(UI_TIMEOUTS.HELP_MODE_DESCRIPTION);
            assert(pending.length === 1 && pending[0] === timer, 'a label refresh restarted the message');
        });
    });

    await test('refreshLabels redraws the status line when no message is showing', () => {
        const { manager } = makeManager({ tasks: makeTasks(2, 0) });
        helpWindowEl.querySelector(`.${DOM_CLASSES.HELP_WINDOW_CONTENT}`).innerHTML = '<p>stale words</p>';
        manager.refreshLabels();
        assert(shownText().includes('2 tasks remaining'), `window shows "${shownText()}"`);
    });

    await test('the app\'s markup names the window from the label system', async () => {
        const html = await fetch('/miniCycle.html').then((response) => response.text());
        const tag = (html.match(/<div[^>]*\bid="help-window"[^>]*>/) || [])[0];
        assert(tag, 'miniCycle.html has no #help-window');
        assert(tag.includes('data-label-aria-key="help.windowLabel"'), `the window is not named from a label: ${tag}`);
        assert(tag.includes('role="note"'), 'the window should stay role="note": as a live region it re-spoke its status line');
        const name = getLabel('help.windowLabel');
        assert(name && name !== 'help.windowLabel', 'help.windowLabel does not resolve');
    });

    // === TEARDOWN ===
    resultsDiv.innerHTML += '<h4 class="test-section">🗑️ Cleanup</h4>';

    await test('destroy ends the showing message\'s clock and empties the queue', async () => {
        await withFakeTimers(async (clock) => {
            const { manager } = makeManager();
            manager.showCycleCompleteMessage();
            manager.showModeDescription('auto-cycle');
            manager.destroy();
            assert(clock.pending(UI_TIMEOUTS.HELP_CELEBRATION).length === 0, 'the celebration\'s timer survived destroy()');
            assert(manager.activeMessageKind === null && manager._queue.length === 0 && !manager.hasRecallableMessage,
                'destroy() left messages behind');
        });
    });

    await test('destroy tears down timers, listeners, the subscription and the observer (idempotently)', () => {
        const { manager, appState, state } = makeManager();
        manager.destroy();
        if (manager._changeHandler !== null) throw new Error('_changeHandler should be null after destroy');
        if (manager._clickHandler !== null) throw new Error('_clickHandler should be null after destroy');
        if (manager._customizeClickHandler !== null) throw new Error('_customizeClickHandler should be null after destroy');
        if (manager._taskListObserver !== null) throw new Error('observer should be disconnected/nulled after destroy');
        if (manager._eventListenersInitialized !== false) throw new Error('should reset the listeners-initialized flag');
        if (manager._rotatingTipInterval !== null) throw new Error('the rotating-tip interval should be cleared');
        if (appState.subscribers.length !== 0) throw new Error('the AppState subscription survived destroy()');
        if (helpWindowEl.classList.contains(DOM_CLASSES.HELP_WINDOW_ACTIONABLE)) throw new Error('the window still looks tappable');

        // The listeners are really gone, not just forgotten.
        helpWindowEl.click();
        const row = document.createElement('div');
        row.className = 'task';
        const button = document.createElement('button');
        button.className = 'customize-btn';
        row.appendChild(button);
        taskListEl.appendChild(row);
        button.click();
        if (state.settings.customizerOpenCount) throw new Error('a destroyed manager still counts customizer opens');

        manager.destroy();   // a second teardown must be safe
    });

    // === SUMMARY ===
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += '<div class="result fail">⚠️ Some tests failed</div>';
    }

    HelpWindowManager.prototype._isOnScreen = realIsOnScreen;
    setHelpWindowManagerDependencies(baseDeps);
    cleanupTestDOM();
    restoreOriginalData();

    return { passed: passed.count, total: total.count };
}
