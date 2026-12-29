/**
 * BasicPluginSystem Tests
 * Tests for modules/other/basicPluginSystem.js
 *
 * Tests plugin system functionality:
 * - Module exports and DI
 * - EventBus class
 * - MiniCyclePlugin base class
 * - PluginManager class
 * - Plugin registration and lifecycle
 * - Hook system
 */

import {
    setupTestEnvironment,
    createMockData
} from './testHelpers.js';

import {
    setBasicPluginSystemDependencies,
    initBasicPluginSystem,
    PluginManager,
    MiniCyclePlugin,
    EventBus,
    pluginManager
} from '../modules/other/basicPluginSystem.js';

import {
    derivePluginEvents,
    PLUGIN_EVENT,
    PLUGIN_EVENT_SOURCE
} from '../modules/other/pluginEvents.js';

/**
 * A stand-in AppState with the real notification contract
 * (appState.js notifyListeners): subscribers are called synchronously inside
 * update() as (newState, oldState, meta), where oldState is a structuredClone
 * taken before the producer ran and newState is the live document.
 */
function createFakeAppState(initial) {
    let data = structuredClone(initial);
    const listeners = new Map();
    return {
        get: () => data,
        subscribe(key, cb) {
            if (!listeners.has(key)) listeners.set(key, []);
            listeners.get(key).push(cb);
        },
        unsubscribe(key, cb) {
            const list = listeners.get(key);
            if (!list) return false;
            const i = list.indexOf(cb);
            if (i === -1) return false;
            list.splice(i, 1);
            if (list.length === 0) listeners.delete(key);
            return true;
        },
        listenerCount: (key) => (listeners.get(key) || []).length,
        update(fn, _immediate, meta = {}) {
            const old = structuredClone(data);
            fn(data);
            listeners.forEach(list => list.forEach(cb => cb(data, old, meta)));
        }
    };
}

/** A two-routine 2.6 document, keyed by generated ids like the app writes. */
function createRoutineState() {
    return {
        schemaVersion: '2.6',
        appState: { activeRoutineId: 'routine-a' },
        settings: {},
        data: {
            routine: {
                'routine-a': {
                    id: 'routine-a', title: 'Morning', cycleCount: 0,
                    tasks: [
                        { id: 'task-1', text: 'One', completed: false },
                        { id: 'task-2', text: 'Two', completed: false }
                    ]
                },
                'routine-b': {
                    id: 'routine-b', title: 'Evening', cycleCount: 3,
                    tasks: [{ id: 'task-9', text: 'Nine', completed: false }]
                }
            }
        }
    };
}

/** Let queued microtasks (the host's event flush) run. */
const flushMicrotasks = () => new Promise(resolve => setTimeout(resolve, 0));

/** A plugin that records every event it receives. */
class RecordingPlugin extends MiniCyclePlugin {
    constructor(name = 'recorder') {
        super(name);
        this.events = [];
    }
    async onLoad() {}
    onEvent(event) {
        this.events.push(event);
    }
}

export async function runBasicPluginSystemTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>BasicPluginSystem Tests</h2><h3>Setting up...</h3>';

    const env = await setupTestEnvironment();

    resultsDiv.innerHTML = '<h2>BasicPluginSystem Tests</h2><h3>Running tests...</h3>';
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

    async function test(name, testFn) {
        total.count++;
        try {
            localStorage.clear();
            const mockSchemaData = createMockData();
            localStorage.setItem('miniCycleData', JSON.stringify(mockSchemaData));

            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        }
    }

    // === MODULE EXPORTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Exports</h4>';

    await test('setBasicPluginSystemDependencies is exported', () => {
        if (typeof setBasicPluginSystemDependencies !== 'function') {
            throw new Error('Should export setBasicPluginSystemDependencies');
        }
    });

    await test('PluginManager class is exported', () => {
        if (typeof PluginManager !== 'function') {
            throw new Error('Should export PluginManager class');
        }
    });

    await test('MiniCyclePlugin class is exported', () => {
        if (typeof MiniCyclePlugin !== 'function') {
            throw new Error('Should export MiniCyclePlugin class');
        }
    });

    await test('EventBus class is exported', () => {
        if (typeof EventBus !== 'function') {
            throw new Error('Should export EventBus class');
        }
    });

    await test('pluginManager singleton is exported', () => {
        if (!pluginManager) {
            throw new Error('Should export pluginManager instance');
        }
        if (!(pluginManager instanceof PluginManager)) {
            throw new Error('pluginManager should be PluginManager instance');
        }
    });

    // === EVENTBUS CLASS ===
    resultsDiv.innerHTML += '<h4 class="test-section">📡 EventBus Class</h4>';

    await test('EventBus can be instantiated', () => {
        const bus = new EventBus();
        if (!bus) {
            throw new Error('Should create EventBus instance');
        }
    });

    await test('EventBus has listeners Map', () => {
        const bus = new EventBus();
        if (!(bus.listeners instanceof Map)) {
            throw new Error('Should have listeners Map');
        }
    });

    await test('EventBus.on adds listener', () => {
        const bus = new EventBus();
        const callback = () => {};
        bus.on('test-event', callback);

        if (!bus.listeners.has('test-event')) {
            throw new Error('Should add event to listeners');
        }
        if (bus.listeners.get('test-event').length !== 1) {
            throw new Error('Should have one listener');
        }
    });

    await test('EventBus.emit calls listener', () => {
        const bus = new EventBus();
        let called = false;
        let receivedData = null;

        bus.on('test-event', (data) => {
            called = true;
            receivedData = data;
        });

        bus.emit('test-event', { foo: 'bar' });

        if (!called) {
            throw new Error('Listener should be called');
        }
        if (receivedData.foo !== 'bar') {
            throw new Error('Should receive correct data');
        }
    });

    await test('EventBus.emit handles multiple listeners', () => {
        const bus = new EventBus();
        let count = 0;

        bus.on('test-event', () => count++);
        bus.on('test-event', () => count++);
        bus.on('test-event', () => count++);

        bus.emit('test-event', {});

        if (count !== 3) {
            throw new Error('Should call all listeners');
        }
    });

    await test('EventBus.emit handles errors gracefully', () => {
        const bus = new EventBus();
        let secondCalled = false;

        bus.on('test-event', () => { throw new Error('First fails'); });
        bus.on('test-event', () => { secondCalled = true; });

        // Should not throw
        bus.emit('test-event', {});

        if (!secondCalled) {
            throw new Error('Should continue after error');
        }
    });

    await test('EventBus.off removes listener', () => {
        const bus = new EventBus();
        const callback = () => {};

        bus.on('test-event', callback);
        bus.off('test-event', callback);

        if (bus.listeners.get('test-event').length !== 0) {
            throw new Error('Should remove listener');
        }
    });

    await test('EventBus.emit does nothing for unknown event', () => {
        const bus = new EventBus();
        // Should not throw
        bus.emit('unknown-event', {});
    });

    // === MINICYCLEPLUGIN CLASS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔌 MiniCyclePlugin Class</h4>';

    await test('MiniCyclePlugin can be instantiated', () => {
        const plugin = new MiniCyclePlugin('test-plugin');
        if (!plugin) {
            throw new Error('Should create plugin instance');
        }
    });

    await test('MiniCyclePlugin has name property', () => {
        const plugin = new MiniCyclePlugin('my-plugin');
        if (plugin.name !== 'my-plugin') {
            throw new Error('Should have correct name');
        }
    });

    await test('MiniCyclePlugin has version property', () => {
        const plugin = new MiniCyclePlugin('test', '2.0.0');
        if (plugin.version !== '2.0.0') {
            throw new Error('Should have correct version');
        }
    });

    await test('MiniCyclePlugin has default version 1.0.0', () => {
        const plugin = new MiniCyclePlugin('test');
        if (plugin.version !== '1.0.0') {
            throw new Error('Should default to 1.0.0');
        }
    });

    await test('MiniCyclePlugin has enabled property', () => {
        const plugin = new MiniCyclePlugin('test');
        if (typeof plugin.enabled !== 'boolean') {
            throw new Error('Should have enabled property');
        }
        if (plugin.enabled !== false) {
            throw new Error('Should default to false');
        }
    });

    await test('MiniCyclePlugin has initialized property', () => {
        const plugin = new MiniCyclePlugin('test');
        if (typeof plugin.initialized !== 'boolean') {
            throw new Error('Should have initialized property');
        }
        if (plugin.initialized !== false) {
            throw new Error('Should default to false');
        }
    });

    await test('MiniCyclePlugin has lifecycle methods', () => {
        const plugin = new MiniCyclePlugin('test');
        if (typeof plugin.onLoad !== 'function') {
            throw new Error('Should have onLoad method');
        }
        if (typeof plugin.onUnload !== 'function') {
            throw new Error('Should have onUnload method');
        }
    });

    await test('MiniCyclePlugin has event hook methods', () => {
        const plugin = new MiniCyclePlugin('test');
        const hooks = ['onTaskAdded', 'onTaskCompleted', 'onTaskDeleted', 'onCycleCompleted', 'onCycleReset'];

        for (const hook of hooks) {
            if (typeof plugin[hook] !== 'function') {
                throw new Error(`Should have ${hook} method`);
            }
        }
    });

    await test('MiniCyclePlugin has helper methods', () => {
        const plugin = new MiniCyclePlugin('test');
        if (typeof plugin.addNotification !== 'function') {
            throw new Error('Should have addNotification method');
        }
        if (typeof plugin.getCurrentTasks !== 'function') {
            throw new Error('Should have getCurrentTasks method');
        }
        if (typeof plugin.getCurrentCycle !== 'function') {
            throw new Error('Should have getCurrentCycle method');
        }
    });

    await test('MiniCyclePlugin.addNotification uses deps.showNotification', () => {
        let notificationCalled = false;
        let notificationMessage = '';

        setBasicPluginSystemDependencies({
            showNotification: (msg) => {
                notificationCalled = true;
                notificationMessage = msg;
            }
        });

        const plugin = new MiniCyclePlugin('test');
        plugin.addNotification('Test message');

        if (!notificationCalled) {
            throw new Error('Should call showNotification');
        }
        if (notificationMessage !== 'Test message') {
            throw new Error('Should pass correct message');
        }
    });

    await test('MiniCyclePlugin.getCurrentTasks returns empty array by default', () => {
        setBasicPluginSystemDependencies({
            getTaskList: null,
            AppState: null
        });

        const plugin = new MiniCyclePlugin('test');
        const tasks = plugin.getCurrentTasks();

        if (!Array.isArray(tasks)) {
            throw new Error('Should return array');
        }
    });

    // === PLUGINMANAGER CLASS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🎛️ PluginManager Class</h4>';

    await test('PluginManager can be instantiated', () => {
        const manager = new PluginManager();
        if (!manager) {
            throw new Error('Should create PluginManager instance');
        }
    });

    await test('PluginManager has plugins Map', () => {
        const manager = new PluginManager();
        if (!(manager.plugins instanceof Map)) {
            throw new Error('Should have plugins Map');
        }
    });

    await test('PluginManager has eventBus', () => {
        const manager = new PluginManager();
        if (!(manager.eventBus instanceof EventBus)) {
            throw new Error('Should have eventBus');
        }
    });

    await test('PluginManager has hooks Map', () => {
        const manager = new PluginManager();
        if (!(manager.hooks instanceof Map)) {
            throw new Error('Should have hooks Map');
        }
    });

    await test('PluginManager initializes built-in hooks', () => {
        const manager = new PluginManager();
        // Note: hooks are stored with camelCase keys in initEventHooks
        const expectedHooks = ['taskAdded', 'taskCompleted', 'taskDeleted', 'cycleCompleted', 'cycleReset'];

        for (const hookName of expectedHooks) {
            if (!manager.hooks.has(hookName)) {
                throw new Error(`Should have ${hookName} hook`);
            }
        }
    });

    await test('PluginManager.register adds plugin', async () => {
        const manager = new PluginManager();
        const plugin = new MiniCyclePlugin('test-register');

        const result = await manager.register(plugin);

        if (result !== true) {
            throw new Error('Should return true');
        }
        if (!manager.plugins.has('test-register')) {
            throw new Error('Should add plugin to Map');
        }
    });

    await test('PluginManager.register rejects non-MiniCyclePlugin', async () => {
        const manager = new PluginManager();

        let threw = false;
        try {
            await manager.register({ name: 'fake' });
        } catch (e) {
            threw = true;
            if (!e.message.includes('MiniCyclePlugin')) {
                throw new Error('Should mention MiniCyclePlugin class');
            }
        }

        if (!threw) {
            throw new Error('Should throw for invalid plugin');
        }
    });

    await test('PluginManager.register prevents duplicates', async () => {
        const manager = new PluginManager();
        const plugin = new MiniCyclePlugin('duplicate-test');

        await manager.register(plugin);
        const result = await manager.register(plugin);

        if (result !== false) {
            throw new Error('Should return false for duplicate');
        }
    });

    await test('PluginManager.enable enables plugin', async () => {
        const manager = new PluginManager();
        const plugin = new MiniCyclePlugin('enable-test');

        await manager.register(plugin);
        const result = await manager.enable('enable-test');

        if (result !== true) {
            throw new Error('Should return true');
        }
        if (!plugin.enabled) {
            throw new Error('Plugin should be enabled');
        }
        if (!plugin.initialized) {
            throw new Error('Plugin should be initialized');
        }
    });

    await test('PluginManager.enable returns false for unknown plugin', async () => {
        const manager = new PluginManager();
        const result = await manager.enable('unknown-plugin');

        if (result !== false) {
            throw new Error('Should return false');
        }
    });

    await test('PluginManager.enable returns true if already enabled', async () => {
        const manager = new PluginManager();
        const plugin = new MiniCyclePlugin('already-enabled');

        await manager.register(plugin);
        await manager.enable('already-enabled');
        const result = await manager.enable('already-enabled');

        if (result !== true) {
            throw new Error('Should return true for already enabled');
        }
    });

    await test('PluginManager.disable disables plugin', async () => {
        const manager = new PluginManager();
        const plugin = new MiniCyclePlugin('disable-test');

        await manager.register(plugin);
        await manager.enable('disable-test');
        const result = await manager.disable('disable-test');

        if (result !== true) {
            throw new Error('Should return true');
        }
        if (plugin.enabled !== false) {
            throw new Error('Plugin should be disabled');
        }
    });

    await test('PluginManager.disable returns false for unknown plugin', async () => {
        const manager = new PluginManager();
        const result = await manager.disable('unknown-plugin');

        if (result !== false) {
            throw new Error('Should return false');
        }
    });

    await test('PluginManager.getPluginStatus returns status object', async () => {
        const manager = new PluginManager();
        const plugin = new MiniCyclePlugin('status-test', '1.5.0');

        await manager.register(plugin);
        await manager.enable('status-test');

        const status = manager.getPluginStatus();

        if (!status['status-test']) {
            throw new Error('Should include plugin in status');
        }
        if (status['status-test'].version !== '1.5.0') {
            throw new Error('Should have correct version');
        }
        if (status['status-test'].enabled !== true) {
            throw new Error('Should show enabled status');
        }
    });

    await test('PluginManager.triggerHook calls plugin hooks', async () => {
        const manager = new PluginManager();
        let hookCalled = false;

        class TestPlugin extends MiniCyclePlugin {
            constructor() {
                super('hook-test');
            }
            onTaskAdded(task) {
                hookCalled = true;
            }
        }

        const plugin = new TestPlugin();
        await manager.register(plugin);
        await manager.enable('hook-test');

        // Hooks are now auto-registered when plugin is enabled
        manager.triggerHook('taskAdded', { id: '123' });

        if (!hookCalled) {
            throw new Error('Hook should be called');
        }
    });

    await test('PluginManager.triggerHook handles errors gracefully', async () => {
        const manager = new PluginManager();
        let secondCalled = false;

        class ErrorPlugin extends MiniCyclePlugin {
            constructor() {
                super('error-plugin');
            }
            onTaskAdded() {
                throw new Error('Plugin error');
            }
        }

        class GoodPlugin extends MiniCyclePlugin {
            constructor() {
                super('good-plugin');
            }
            onTaskAdded() {
                secondCalled = true;
            }
        }

        await manager.register(new ErrorPlugin());
        await manager.register(new GoodPlugin());
        await manager.enable('error-plugin');
        await manager.enable('good-plugin');

        // Should not throw - hooks are auto-registered on enable
        manager.triggerHook('taskAdded', {});

        if (!secondCalled) {
            throw new Error('Should continue after error');
        }
    });

    await test('PluginManager.enableAll enables all plugins', async () => {
        const manager = new PluginManager();

        await manager.register(new MiniCyclePlugin('plugin-1'));
        await manager.register(new MiniCyclePlugin('plugin-2'));
        await manager.register(new MiniCyclePlugin('plugin-3'));

        await manager.enableAll();

        const status = manager.getPluginStatus();
        if (!status['plugin-1'].enabled || !status['plugin-2'].enabled || !status['plugin-3'].enabled) {
            throw new Error('All plugins should be enabled');
        }
    });

    await test('PluginManager.disableAll disables all plugins', async () => {
        const manager = new PluginManager();

        await manager.register(new MiniCyclePlugin('disable-1'));
        await manager.register(new MiniCyclePlugin('disable-2'));

        await manager.enableAll();
        await manager.disableAll();

        const status = manager.getPluginStatus();
        if (status['disable-1'].enabled || status['disable-2'].enabled) {
            throw new Error('All plugins should be disabled');
        }
    });

    // === DERIVED EVENTS (pluginEvents.js) ===
    resultsDiv.innerHTML += '<h4 class="test-section">🧭 Derived Events</h4>';

    const ids = () => { let i = 0; return () => `e${i++}`; };
    const derive = (before, mutate, context = {}) => {
        const after = structuredClone(before);
        mutate(after);
        return derivePluginEvents(before, after, { now: () => 1000, makeId: ids(), ...context });
    };
    const types = (events) => events.map(e => e.type).join(',');

    await test('derive: checking a task gives exactly one taskCompleted', () => {
        const events = derive(createRoutineState(), s => { s.data.routine['routine-a'].tasks[0].completed = true; });
        if (types(events) !== PLUGIN_EVENT.TASK_COMPLETED) throw new Error(`got ${types(events)}`);
        const e = events[0];
        if (e.routineId !== 'routine-a' || e.taskId !== 'task-1') throw new Error('wrong ids');
        if (e.occurredAt !== 1000 || e.eventId !== 'e0' || e.source !== PLUGIN_EVENT_SOURCE.USER) {
            throw new Error(`wrong envelope ${JSON.stringify(e)}`);
        }
    });

    await test('derive: unchecking gives taskUncompleted', () => {
        const start = createRoutineState();
        start.data.routine['routine-a'].tasks[1].completed = true;
        const events = derive(start, s => { s.data.routine['routine-a'].tasks[1].completed = false; });
        if (types(events) !== PLUGIN_EVENT.TASK_UNCOMPLETED) throw new Error(`got ${types(events)}`);
    });

    await test('derive: a reset (uncheck + clear, then cycle count) keeps task events before cycleCompleted', () => {
        // The app writes a reset as two updates: unchecking/clearing, then
        // incrementCycleCount. Each must produce its own events, in this order.
        const start = createRoutineState();
        start.data.routine['routine-a'].tasks.forEach(t => { t.completed = true; });
        const first = derive(start, s => {
            const r = s.data.routine['routine-a'];
            r.tasks = [{ ...r.tasks[0], completed: false }];   // task-2 cleared on reset
        }, { source: PLUGIN_EVENT_SOURCE.RESET });
        if (types(first) !== 'taskRemoved,taskUncompleted') throw new Error(`first update: ${types(first)}`);
        if (first[0].wasCompleted !== true) throw new Error('cleared task should report wasCompleted');
        if (first.some(e => e.source !== PLUGIN_EVENT_SOURCE.RESET)) throw new Error('source not carried');

        const mid = structuredClone(start);
        mid.data.routine['routine-a'].tasks = [{ ...start.data.routine['routine-a'].tasks[0], completed: false }];
        const second = derive(mid, s => { s.data.routine['routine-a'].cycleCount = 1; });
        if (types(second) !== PLUGIN_EVENT.CYCLE_COMPLETED || second[0].cycleCount !== 1) {
            throw new Error(`second update: ${JSON.stringify(second)}`);
        }
    });

    await test('derive: order within one update is removed → completed → added → cycle → routineRemoved → switched', () => {
        const events = derive(createRoutineState(), s => {
            const a = s.data.routine['routine-a'];
            a.tasks = [{ ...a.tasks[0], completed: true }, { id: 'task-new', text: 'New', completed: false }];
            a.cycleCount = 1;
            delete s.data.routine['routine-b'];
            s.appState.activeRoutineId = 'routine-c';
            s.data.routine['routine-c'] = { id: 'routine-c', title: 'C', tasks: [{ id: 'x', completed: false }] };
        });
        const expected = 'taskRemoved,taskCompleted,taskAdded,cycleCompleted,routineRemoved,routineSwitched';
        if (types(events) !== expected) throw new Error(`got ${types(events)}`);
        const sw = events[events.length - 1];
        if (sw.fromRoutineId !== 'routine-a' || sw.toRoutineId !== 'routine-c') throw new Error('wrong switch ids');
    });

    await test('derive: a new routine produces no taskAdded events', () => {
        const events = derive(createRoutineState(), s => {
            s.data.routine['routine-new'] = { id: 'routine-new', tasks: [{ id: 'n1', completed: false }] };
        });
        if (events.length !== 0) throw new Error(`got ${types(events)}`);
    });

    await test('derive: edits that change no tracked field produce nothing', () => {
        const events = derive(createRoutineState(), s => {
            s.data.routine['routine-a'].tasks[0].text = 'Renamed';
            s.data.routine['routine-a'].title = 'Renamed routine';
            s.settings.darkMode = true;
        });
        if (events.length !== 0) throw new Error(`got ${types(events)}`);
    });

    await test('derive: a routine\'s theme change gives routineThemeChanged, after its other events', () => {
        // Dec 2026 review: with no event for it, the timer strip kept the old
        // theme's word until something else redrew it.
        const events = derive(createRoutineState(), s => {
            s.data.routine['routine-a'].tasks[0].completed = true;
            s.data.routine['routine-a'].theme = 'habit-tracker';
        });
        if (types(events) !== `${PLUGIN_EVENT.TASK_COMPLETED},${PLUGIN_EVENT.ROUTINE_THEME_CHANGED}`) throw new Error(`got ${types(events)}`);
        const e = events[1];
        if (e.routineId !== 'routine-a' || e.fromTheme !== null) throw new Error(`wrong fields ${JSON.stringify(e)}`);
        const back = derive(structuredClone(createRoutineState()), s => { s.data.routine['routine-a'].theme = 'classic'; });
        if (types(back) !== PLUGIN_EVENT.ROUTINE_THEME_CHANGED) throw new Error(`setting a theme where none was stored: ${types(back)}`);
        const same = derive((() => { const st = createRoutineState(); st.data.routine['routine-a'].theme = 'fitness'; return st; })(), s => { s.data.routine['routine-a'].title = 'x'; });
        if (same.length !== 0) throw new Error(`an unchanged theme gave ${types(same)}`);
    });

    await test('derive: missing or odd state never throws and yields nothing', () => {
        const odd = [
            [null, createRoutineState()],
            [createRoutineState(), undefined],
            [{ data: {} }, { data: { routine: null } }],
            [{ data: { routine: { r: { tasks: 'nope' } } } }, { data: { routine: { r: { tasks: [null, 5, { completed: true }] } } } }]
        ];
        for (const [a, b] of odd) {
            const events = derivePluginEvents(a, b);
            if (!Array.isArray(events) || events.length !== 0) throw new Error(`odd input gave ${JSON.stringify(events)}`);
        }
    });

    await test('derive: routine ids named like Object.prototype members are plain routines', () => {
        // Two tasks, so checking one off is all that happens (no allTasksCompleted).
        const before = { appState: {}, data: { routine: { constructor: { tasks: [{ id: 't', completed: false }, { id: 'u', completed: false }] } } } };
        const events = derive(before, s => { s.data.routine.constructor.tasks[0].completed = true; });
        if (types(events) !== PLUGIN_EVENT.TASK_COMPLETED || events[0].routineId !== 'constructor') {
            throw new Error(`got ${JSON.stringify(events)}`);
        }
    });

    // === PLUGIN HOST ===
    resultsDiv.innerHTML += '<h4 class="test-section">📡 Plugin Host</h4>';

    const restoreDeps = () => setBasicPluginSystemDependencies({ AppState: null, AppGlobalState: null });

    await test('host: not subscribed until a plugin is enabled, unsubscribed after the last is disabled', async () => {
        const fake = createFakeAppState(createRoutineState());
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: {} });
        try {
            const manager = new PluginManager();
            await manager.register(new RecordingPlugin('one'));
            await manager.register(new RecordingPlugin('two'));
            if (fake.listenerCount('pluginHost') !== 0) throw new Error('subscribed with nothing enabled');

            await manager.enable('one');
            await manager.enable('two');
            if (fake.listenerCount('pluginHost') !== 1) throw new Error(`expected one subscription, got ${fake.listenerCount('pluginHost')}`);

            await manager.disable('one');
            if (!manager.isHostAttached()) throw new Error('detached while a plugin is still enabled');
            await manager.disable('two');
            if (fake.listenerCount('pluginHost') !== 0 || manager.isHostAttached()) throw new Error('still subscribed');
        } finally {
            restoreDeps();
        }
    });

    await test('host: events arrive after update() returns, in order, with the right source', async () => {
        const fake = createFakeAppState(createRoutineState());
        const gs = { isResetting: false, isPerformingUndoRedo: false };
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: gs });
        try {
            const manager = new PluginManager();
            const rec = new RecordingPlugin();
            await manager.register(rec);
            await manager.enable('recorder');

            fake.update(s => { s.data.routine['routine-a'].tasks[0].completed = true; });
            if (rec.events.length !== 0) throw new Error('plugin ran inside update()');

            gs.isResetting = true;
            fake.update(s => { s.data.routine['routine-a'].cycleCount = 1; });
            gs.isResetting = false;

            gs.isPerformingUndoRedo = true;
            fake.update(s => { s.data.routine['routine-a'].tasks[0].completed = false; });
            gs.isPerformingUndoRedo = false;

            fake.update(s => { s.appState.activeRoutineId = 'routine-b'; }, false, { external: true });

            await flushMicrotasks();
            const got = rec.events.map(e => `${e.type}:${e.source}`).join(',');
            const want = 'taskCompleted:user,cycleCompleted:reset,taskUncompleted:undo,routineSwitched:external';
            if (got !== want) throw new Error(`got ${got}`);
            await manager.disable('recorder');
        } finally {
            restoreDeps();
        }
    });

    await test('host: a throwing or rejecting plugin does not stop the others', async () => {
        const fake = createFakeAppState(createRoutineState());
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: {} });
        const originalError = console.error;
        console.error = () => {};
        try {
            class Thrower extends MiniCyclePlugin { async onLoad() {} onEvent() { throw new Error('boom'); } }
            class Rejecter extends MiniCyclePlugin { async onLoad() {} onEvent() { return Promise.reject(new Error('later boom')); } }
            const manager = new PluginManager();
            const rec = new RecordingPlugin();
            await manager.register(new Thrower('thrower'));
            await manager.register(new Rejecter('rejecter'));
            await manager.register(rec);
            await manager.enableAll();

            fake.update(s => { s.data.routine['routine-a'].tasks[1].completed = true; });
            await flushMicrotasks();
            if (rec.events.length !== 1) throw new Error(`recorder got ${rec.events.length} events`);
            const routine = fake.get().data.routine['routine-a'];
            if (routine.tasks[1].completed !== true) throw new Error('core state changed by a failing plugin');
            await manager.disableAll();
        } finally {
            console.error = originalError;
            restoreDeps();
        }
    });

    // A plugin's system notice carries a task name (Task Timer: "Time's up"),
    // so it follows the user's System Notifications switch in Reminders, like
    // reminders do. Until Dec 2026 it looked only at the permission. Web path:
    // the page timer, watched through setTimeout / clearTimeout.
    async function withNoticeWorld(on, fn) {
        const state = createRoutineState();
        state.customReminders = { browserNotifications: on };
        const fake = createFakeAppState(state);
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: {} });
        const realSet = window.setTimeout;
        const realClear = window.clearTimeout;
        const DELAY = 123456;
        const timers = { set: [], cleared: [] };
        window.setTimeout = (cb, ms, ...rest) => {
            const id = realSet(cb, ms, ...rest);
            if (Math.abs(ms - DELAY) < 2000) timers.set.push(id);
            return id;
        };
        window.clearTimeout = (id) => { if (timers.set.includes(id)) timers.cleared.push(id); return realClear(id); };
        const manager = new PluginManager();
        const plugin = new RecordingPlugin('noticer');
        try {
            await manager.register(plugin);
            await manager.enable('noticer');
            const notice = { at: Date.now() + DELAY, title: 'Time\u2019s up', body: 'One' };
            const setSwitch = async (value) => {
                fake.update(s => { s.customReminders.browserNotifications = value; });
                await flushMicrotasks();
            };
            await fn({ host: plugin.host, notice, timers, setSwitch });
        } finally {
            await plugin.host?.cancelSystemNotice();
            await manager.disable('noticer');
            window.setTimeout = realSet;
            window.clearTimeout = realClear;
            restoreDeps();
        }
    }

    await test('host: a system notice waits while System Notifications is off, and goes out when it is turned on', async () => {
        await withNoticeWorld(false, async ({ host, notice, timers, setSwitch }) => {
            if (host.areSystemNoticesOn() !== false) throw new Error('reads the switch as on');
            if (await host.scheduleSystemNotice(notice) !== false) throw new Error('handed over with the switch off');
            if (timers.set.length) throw new Error('a page timer was set with the switch off');
            await setSwitch(true);
            if (timers.set.length !== 1) throw new Error(`turning the switch on set ${timers.set.length} page timers`);
            await setSwitch(false);
            if (timers.cleared.length !== 1) throw new Error('turning the switch off left the notice due');
        });
    });

    await test('host: with System Notifications on, a system notice is handed over at once', async () => {
        await withNoticeWorld(true, async ({ host, notice, timers }) => {
            if (host.areSystemNoticesOn() !== true) throw new Error('reads the switch as off');
            if (await host.scheduleSystemNotice(notice) !== true) throw new Error('not handed over');
            if (timers.set.length !== 1) throw new Error(`${timers.set.length} page timers`);
            await host.cancelSystemNotice();
            if (timers.cleared.length !== 1) throw new Error('cancel left the notice due');
        });
    });

    await test('host: an event id is delivered once', async () => {
        const manager = new PluginManager();
        const rec = new RecordingPlugin();
        await manager.register(rec);
        await manager.enable('recorder');
        const event = { type: PLUGIN_EVENT.TASK_COMPLETED, routineId: 'r', taskId: 't', eventId: 'same-id' };
        const first = manager.dispatchEvent(event);
        const second = manager.dispatchEvent({ ...event });
        if (first !== 1 || second !== 0 || rec.events.length !== 1) {
            throw new Error(`first=${first} second=${second} received=${rec.events.length}`);
        }
        await manager.disable('recorder');
    });

    await test('host: disabled plugins receive nothing', async () => {
        const fake = createFakeAppState(createRoutineState());
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: {} });
        try {
            const manager = new PluginManager();
            const on = new RecordingPlugin('on');
            const off = new RecordingPlugin('off');
            await manager.register(on);
            await manager.register(off);
            await manager.enable('on');
            fake.update(s => { s.data.routine['routine-a'].tasks[0].completed = true; });
            await flushMicrotasks();
            if (on.events.length !== 1) throw new Error('enabled plugin missed the event');
            if (off.events.length !== 0) throw new Error('disabled plugin received an event');
            await manager.disable('on');
        } finally {
            restoreDeps();
        }
    });

    await test('host: events still queued when the last plugin is disabled are dropped', async () => {
        const fake = createFakeAppState(createRoutineState());
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: {} });
        try {
            const manager = new PluginManager();
            const rec = new RecordingPlugin();
            await manager.register(rec);
            await manager.enable('recorder');
            fake.update(s => { s.data.routine['routine-a'].tasks[0].completed = true; });
            // disable() awaits onUnload, so the flush may run first; make the
            // order deterministic by disabling synchronously through the parts.
            rec.enabled = false;
            manager._syncHost();
            await flushMicrotasks();
            if (rec.events.length !== 0) throw new Error(`received ${rec.events.length} after detach`);
        } finally {
            restoreDeps();
        }
    });

    // === CLEANUP ===
    resultsDiv.innerHTML += '<h4 class="test-section">🧹 Plugin Cleanup</h4>';

    await test('cleanup: disable() runs every disposer, newest first', async () => {
        const order = [];
        class Wired extends MiniCyclePlugin {
            async onLoad() {
                this.addDisposer(() => order.push('first'));
                this.addDisposer(() => order.push('second'));
            }
        }
        const manager = new PluginManager();
        await manager.register(new Wired('wired'));
        await manager.enable('wired');
        if (order.length !== 0) throw new Error('disposers ran on enable');
        const ok = await manager.disable('wired');
        if (!ok || order.join(',') !== 'second,first') throw new Error(`ok=${ok} order=${order}`);

        // A second enable/disable starts from a clean list.
        await manager.enable('wired');
        await manager.disable('wired');
        if (order.join(',') !== 'second,first,second,first') throw new Error(`order=${order}`);
    });

    await test('cleanup: a failed onLoad runs the disposers it registered and stays disabled', async () => {
        let cleaned = false;
        const originalError = console.error;
        console.error = () => {};
        try {
            class Half extends MiniCyclePlugin {
                async onLoad() {
                    this.addDisposer(() => { cleaned = true; });
                    throw new Error('setup failed halfway');
                }
            }
            const manager = new PluginManager();
            await manager.register(new Half('half'));
            const ok = await manager.enable('half');
            if (ok !== false) throw new Error('enable should report failure');
            if (!cleaned) throw new Error('disposer from the failed onLoad did not run');
            if (manager.plugins.get('half').enabled || manager.hasEnabledPlugins()) throw new Error('left enabled');
        } finally {
            console.error = originalError;
        }
    });

    await test('cleanup: a throwing onUnload still disables, removes hooks and runs disposers', async () => {
        let cleaned = false;
        const originalError = console.error;
        console.error = () => {};
        try {
            class BadUnload extends MiniCyclePlugin {
                async onLoad() { this.addDisposer(() => { cleaned = true; }); }
                async onUnload() { throw new Error('unload failed'); }
            }
            const manager = new PluginManager();
            await manager.register(new BadUnload('bad'));
            await manager.enable('bad');
            const ok = await manager.disable('bad');
            if (ok !== false) throw new Error('disable should report the failed teardown');
            if (manager.plugins.get('bad').enabled) throw new Error('still enabled');
            if (!cleaned) throw new Error('disposer did not run');
            const leftover = [...manager.hooks.values()].some(list => list.some(h => h.plugin === 'bad'));
            if (leftover) throw new Error('hooks left registered');
        } finally {
            console.error = originalError;
        }
    });

    await test('cleanup: a test plugin enabled and disabled leaves routine data untouched', async () => {
        const start = createRoutineState();
        const fake = createFakeAppState(start);
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: {} });
        try {
            const manager = new PluginManager();
            await manager.register(new RecordingPlugin());
            await manager.enable('recorder');
            fake.update(s => { s.data.routine['routine-b'].tasks[0].completed = true; });
            await flushMicrotasks();
            await manager.disable('recorder');
            const expected = structuredClone(start);
            expected.data.routine['routine-b'].tasks[0].completed = true;
            if (JSON.stringify(fake.get()) !== JSON.stringify(expected)) throw new Error('routine data changed');
        } finally {
            restoreDeps();
        }
    });

    await test('init: initBasicPluginSystem wires deps and returns the shared manager', () => {
        const fake = createFakeAppState(createRoutineState());
        try {
            const returned = initBasicPluginSystem({ AppState: fake });
            if (returned !== pluginManager) throw new Error('did not return the singleton');
            if (pluginManager.isHostAttached()) throw new Error('init alone must not attach the host');
        } finally {
            restoreDeps();
        }
    });

    await test('destroy: detaches the host from the AppState it subscribed to', async () => {
        const fake = createFakeAppState(createRoutineState());
        setBasicPluginSystemDependencies({ AppState: fake, AppGlobalState: {} });
        try {
            const manager = new PluginManager();
            await manager.register(new RecordingPlugin());
            await manager.enable('recorder');
            manager.destroy();
            if (fake.listenerCount('pluginHost') !== 0 || manager.isHostAttached()) throw new Error('still subscribed');
        } finally {
            restoreDeps();
        }
    });

    // === SUMMARY ===
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += '<div class="result fail">⚠️ Some tests failed</div>';
    }

    restoreOriginalData();

    return { passed: passed.count, total: total.count };
}
