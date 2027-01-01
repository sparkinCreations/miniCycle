/**
 * PluginController Tests — Milestone C of the Task Timer plan.
 *
 * Covers the path from a user's choice to a button on a task, with the real
 * pieces wired together (only AppState and the module loader are stand-ins):
 * - the catalog (modules/other/pluginCatalog.js)
 * - the task option registry (modules/task/taskOptionRegistry.js)
 * - the host a plugin is given (PluginManager.definePlugin / host)
 * - the controller (modules/other/pluginController.js)
 * - plugin buttons in the task row (modules/task/taskButtons.js)
 * - the Plugins section (modules/ui/taskOptionsCustomizer.js)
 * - the Plugins window (modules/ui/pluginsWindow.js), from the main menu
 * - the announcement to returning users (modules/ui/pluginAnnouncement.js)
 *
 * The plugin under test is the real dev-only sample (sampleButtonPlugin.js).
 *
 * These modules are imported WITHOUT a cache-busting query on purpose: the
 * registry and the catalog are shared by static import, so the tests must
 * reach the same instances the modules under test do.
 */

import { FIRST_PARTY_PLUGINS, PLUGIN_RESULT, PLUGIN_SETTING_PLACES, getCatalogEntry, isDevHost, listAvailablePlugins } from '../modules/other/pluginCatalog.js';
import { PluginController, setPluginControllerDependencies } from '../modules/other/pluginController.js';
import { PluginManager, setBasicPluginSystemDependencies } from '../modules/other/basicPluginSystem.js';
import { initSampleButtonPlugin } from '../modules/other/sampleButtonPlugin.js';
import {
    registerTaskOption, getTaskOption, getTaskOptionsForRoutine,
    applyTaskOptionState, refreshTaskOption, clearTaskOptions
} from '../modules/task/taskOptionRegistry.js';
import { TaskButtons } from '../modules/task/taskButtons.js';
import { TaskOptionsCustomizer, setTaskOptionsCustomizerDependencies } from '../modules/ui/taskOptionsCustomizer.js';
import { MODULE_MANIFESTS } from '../modules/boot/moduleManifests.js';
import { getPluginNamespace } from '../modules/utils/pluginData.js';
import { getHelpLine, clearHelpLines } from '../modules/ui/helpLineRegistry.js';
import { renderTaskNotes, clearTaskNotes } from '../modules/task/taskNoteRegistry.js';
import { getLabel } from '../modules/labels/labelResolver.js';
import { registerPluginIntro, getPluginIntro } from '../modules/ui/pluginIntroRegistry.js';
import { pluginIntroDialog } from '../modules/ui/pluginIntroDialog.js';
import { getIcon } from '../modules/utils/icons.js';
import { UI_TIMEOUTS, DOM_IDS, PREFERENCES_SECTIONS, SETTINGS_SECTIONS, LIMITS } from '../modules/core/constants.js';
import { PluginsWindow, setPluginsWindowDependencies } from '../modules/ui/pluginsWindow.js';
import { PluginAnnouncement, setPluginAnnouncementDependencies, findPluginToAnnounce } from '../modules/ui/pluginAnnouncement.js';
import { taskTimerPlugin } from '../modules/other/taskTimerPlugin.js';

const SAMPLE = 'sampleButton';
const SAMPLE_OPTION = 'sampleButton.star';

/**
 * A stand-in AppState with the real notification contract (appState.js):
 * subscribers run synchronously inside update() as (newState, oldState, meta).
 */
function createFakeAppState(initial) {
    const data = structuredClone(initial);
    const listeners = new Map();
    return {
        get: () => data,
        isReady: () => true,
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
        listenerCount: (key) => (listeners.get(key) || []).length,
        async update(fn, _immediate, meta = {}) {
            const old = structuredClone(data);
            fn(data);
            listeners.forEach(list => list.forEach(cb => cb(data, old, meta)));
        }
    };
}

/** A two-routine 2.6 document keyed by generated ids, routine-a open. */
function createDocument() {
    return {
        schemaVersion: '2.6',
        appState: { activeRoutineId: 'routine-a' },
        settings: { showThreeDots: false },
        ui: { moveArrowsVisible: false },
        data: {
            routine: {
                'routine-a': {
                    id: 'routine-a', title: 'Morning', cycleCount: 0,
                    tasks: [{ id: 'task-1', text: 'One', completed: false }, { id: 'task-2', text: 'Two', completed: false }]
                },
                'routine-b': {
                    id: 'routine-b', title: 'Evening', cycleCount: 3,
                    tasks: [{ id: 'task-9', text: 'Nine', completed: false }]
                }
            }
        }
    };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

async function waitFor(condition, what) {
    for (let i = 0; i < 100; i++) {
        if (condition()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`timed out waiting for ${what}`);
}

export async function runPluginControllerTests(resultsDiv) {
    resultsDiv.innerHTML = '<h2>PluginController Tests</h2><h3>Running tests...</h3>';
    let passed = 0, total = 0;

    async function test(name, testFn) {
        total++;
        clearTaskOptions();
        try {
            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        } finally {
            clearTaskOptions();
            clearHelpLines();
            clearTaskNotes();
            document.querySelectorAll('.plugin-controller-test-rows').forEach(el => el.remove());
            setBasicPluginSystemDependencies({ AppState: null, AppGlobalState: null, showNotification: null, appInit: null, showChoiceModal: null });
            setTaskOptionsCustomizerDependencies({ pluginController: null });
            setPluginsWindowDependencies({ pluginController: null, preferencesManager: null, openSettingsModal: null });
            setPluginAnnouncementDependencies({ pluginController: null, appInit: null, isModalOpen: null });
            pluginIntroDialog.close();
            document.querySelectorAll('#task-options-customizer-modal, #plugins-modal, .plugins-window-test-menu, .plugin-announcement-test-dialog').forEach(el => el.remove());
        }
    }

    /**
     * A controller wired to a real PluginManager and the real sample plugin,
     * through a loader stand-in that records what was asked for.
     */
    function createWorld({ document: doc = createDocument(), failPluginModule = false } = {}) {
        const appState = createFakeAppState(doc);
        const manager = new PluginManager();
        const loaded = [];
        let redraws = 0;
        const ensureModuleLoaded = async (name) => {
            loaded.push(name);
            if (name === 'basicPluginSystem') return manager;
            if (name === 'sampleButtonPlugin') return failPluginModule ? null : initSampleButtonPlugin();
            return null;
        };
        setBasicPluginSystemDependencies({ AppState: appState, AppGlobalState: {}, showNotification: () => {}, appInit: null });
        setPluginControllerDependencies({
            AppState: appState,
            ensureModuleLoaded,
            appInit: null,
            renderTaskList: async () => { redraws++; }
        });
        const controller = new PluginController();
        return { appState, manager, loaded, controller, redraws: () => redraws, ns: () => getPluginNamespace(appState.get(), SAMPLE) };
    }

    /** One task's option row, built the way taskDOM builds it. */
    function buildRow(appState, taskId = 'task-1') {
        const state = appState.get();
        const routine = state.data.routine[state.appState.activeRoutineId];
        const buttons = new TaskButtons({ AppState: appState, DEFAULT_TASK_OPTION_BUTTONS: {} });
        return buttons.createTaskButtonContainer({
            autoResetEnabled: true, deleteCheckedEnabled: false,
            settings: { showThreeDots: false },
            remindersEnabled: false, remindersEnabledGlobal: false,
            assignedTaskId: taskId, currentCycle: routine,
            recurring: false, hasPriority: false
        });
    }

    /** Open Customize Task Buttons for routine-a with (or without) a controller. */
    async function openCustomizer(world, { withController = true } = {}) {
        const notices = [];
        setTaskOptionsCustomizerDependencies({
            AppState: world.appState,
            appInit: null,
            showNotification: (message, type) => notices.push({ message, type }),
            renderTaskList: async () => {},
            safeAddEventListener: (el, type, fn, opts) => el.addEventListener(type, fn, opts),
            showTaskOptionsTourNotification: null,
            pluginController: withController ? () => world.controller : null
        });
        const customizer = new TaskOptionsCustomizer();
        await customizer.showCustomizationModal('routine-a');
        const modal = document.getElementById('task-options-customizer-modal');
        if (!modal) throw new Error('the customizer did not open');
        // The modal focuses its first control shortly after opening; let that
        // happen before a test presses anything, so focus assertions see only
        // what the plugin rows did.
        await new Promise(resolve => setTimeout(resolve, UI_TIMEOUTS.FOCUS_DELAY + 30));
        return { customizer, modal, notices, host: modal.querySelector('#task-options-plugins') };
    }

    // === CATALOG ===
    resultsDiv.innerHTML += '<h4 class="test-section">📇 Catalog</h4>';

    await test('isDevHost: only plain http on localhost or a LAN address', () => {
        const yes = [{ protocol: 'http:', hostname: 'localhost' }, { protocol: 'http:', hostname: '127.0.0.1' }, { protocol: 'http:', hostname: '192.168.1.20' }];
        const no = [
            { protocol: 'https:', hostname: 'minicycle.app' },
            { protocol: 'https:', hostname: 'localhost' },        // the Android app
            { protocol: 'capacitor:', hostname: 'localhost' },    // the iOS app
            { protocol: 'app:', hostname: 'minicycle' },          // the desktop app
            { protocol: 'chrome-extension:', hostname: 'abcdefgh' },
            { protocol: 'http:', hostname: 'example.com' },
            null
        ];
        yes.forEach(loc => { if (!isDevHost(loc)) throw new Error(`should be dev: ${JSON.stringify(loc)}`); });
        no.forEach(loc => { if (isDevHost(loc)) throw new Error(`should not be dev: ${JSON.stringify(loc)}`); });
    });

    await test('a released build offers no dev-only plugin, by list or by id', () => {
        const released = listAvailablePlugins({ devHost: false });
        if (released.some(entry => entry.devOnly)) throw new Error('a dev-only plugin is listed on a released build');
        if (getCatalogEntry(SAMPLE, { devHost: false }) !== null) throw new Error('the sample resolves on a released build');
        if (!getCatalogEntry(SAMPLE, { devHost: true })) throw new Error('the sample is missing on the dev server');
    });

    await test('every catalog entry names a deferred manifest module, a real icon and real labels', () => {
        if (FIRST_PARTY_PLUGINS.length === 0) throw new Error('catalog is empty, so this proves nothing');
        for (const entry of FIRST_PARTY_PLUGINS) {
            const manifest = MODULE_MANIFESTS[entry.moduleName];
            if (!manifest) throw new Error(`${entry.id}: module '${entry.moduleName}' is not in the manifest`);
            if (manifest.deferred !== true) throw new Error(`${entry.id}: its module must be deferred (never loaded at boot)`);
            if (!getIcon(entry.icon)) throw new Error(`${entry.id}: unknown icon '${entry.icon}'`);
            for (const key of [entry.nameKey, entry.descriptionKey]) {
                if (getLabel(key) === key) throw new Error(`${entry.id}: label '${key}' does not resolve`);
            }
            if (!Number.isInteger(entry.dataVersion) || entry.dataVersion < 1) throw new Error(`${entry.id}: bad dataVersion`);
        }
    });

    await test('the plugin controller itself is not deferred, and the plugin system still is', () => {
        if (MODULE_MANIFESTS.pluginController.deferred) throw new Error('the controller must load at boot to read stored choices');
        if (MODULE_MANIFESTS.basicPluginSystem.deferred !== true) throw new Error('the plugin system must stay deferred');
    });

    await test('the boot container has the plugins bucket the controller registers into', async () => {
        // The loader writes a module's instance into deps[<api bucket>] only if
        // that bucket exists, and skips it silently otherwise. The bucket list
        // is a literal in the boot orchestrator; without `plugins` the
        // controller boots fine and Customize Task Buttons never shows a plugin.
        if (MODULE_MANIFESTS.pluginController.api !== 'plugins') throw new Error('fixture: the controller moved to another bucket');
        const source = await (await fetch(new URL('../modules/boot/orchestrator.js', import.meta.url))).text();
        const container = /deps = \{[^;]*?\};/.exec(source);
        if (!container) throw new Error('could not find the deps container in the orchestrator');
        if (!/\bplugins: \{\}/.test(container[0])) throw new Error('the orchestrator creates no `plugins` bucket');
    });

    // === TASK OPTION REGISTRY ===
    resultsDiv.innerHTML += '<h4 class="test-section">🧩 Task Option Registry</h4>';

    const goodOption = (over = {}) => ({ id: 'demo.one', pluginId: 'demo', icon: 'star', labelKey: 'plugin.sampleButtonStar', onClick: () => {}, ...over });
    const withDemo = (routines, requested = true) => ({
        ...createDocument(),
        plugins: { demo: { requestedEnabled: requested, enabledRoutineIds: routines, lastUsedPluginVersion: null, dataVersion: 1, data: null } }
    });

    await test('registry: rejects an unusable definition and a duplicate id', () => {
        const bad = [null, {}, goodOption({ id: 'has space' }), goodOption({ pluginId: '__proto__' }), goodOption({ icon: 5 }),
            goodOption({ labelKey: null }), goodOption({ onClick: 'nope' }), goodOption({ isPressed: true }),
            goodOption({ noteId: 7 }), goodOption({ noteId: 'has space' })];
        bad.forEach((def, i) => {
            let threw = false;
            try { registerTaskOption(def); } catch { threw = true; }
            if (!threw) throw new Error(`definition #${i} was accepted`);
        });
        registerTaskOption(goodOption());
        let threw = false;
        try { registerTaskOption(goodOption()); } catch { threw = true; }
        if (!threw) throw new Error('a duplicate id was accepted');
    });

    await test('registry: an option is offered only in routines its plugin is shown in', () => {
        const off = registerTaskOption(goodOption());
        const count = (doc, routineId) => getTaskOptionsForRoutine(doc, routineId).length;
        if (count(withDemo(['routine-a']), 'routine-a') !== 1) throw new Error('not offered in the enabled routine');
        if (count(withDemo(['routine-a']), 'routine-b') !== 0) throw new Error('offered in a routine it is not shown in');
        if (count(withDemo(['routine-a'], false), 'routine-a') !== 0) throw new Error('offered while the plugin is removed');
        if (count(createDocument(), 'routine-a') !== 0) throw new Error('offered with no stored choice at all');
        if (count(withDemo(['routine-a']), null) !== 0) throw new Error('offered with no routine');
        off();
        if (count(withDemo(['routine-a']), 'routine-a') !== 0 || getTaskOption('demo.one')) throw new Error('still offered after unregister');
    });

    await test('registry: applyTaskOptionState draws icon, name and pressed state from the callbacks', () => {
        let pressed = false;
        const def = goodOption({
            icon: () => pressed ? 'pause' : 'play',
            labelKey: () => pressed ? 'plugin.sampleButtonUnstar' : 'plugin.sampleButtonStar',
            isPressed: () => pressed
        });
        const button = document.createElement('button');
        const ctx = { taskId: 'task-1', routineId: 'routine-a' };
        applyTaskOptionState(button, def, ctx);
        if (button.getAttribute('aria-pressed') !== 'false') throw new Error('aria-pressed should start false');
        if (button.getAttribute('aria-label') !== getLabel('plugin.sampleButtonStar')) throw new Error('wrong name');
        if (button.dataset.pluginIcon !== 'play' || !button.querySelector('svg')) throw new Error('icon not drawn');
        pressed = true;
        applyTaskOptionState(button, def, ctx);
        if (button.getAttribute('aria-pressed') !== 'true' || !button.classList.contains('active')) throw new Error('pressed state not applied');
        if (button.getAttribute('title') !== getLabel('plugin.sampleButtonUnstar')) throw new Error('name did not follow the state');
        if (button.dataset.pluginIcon !== 'pause') throw new Error('icon did not follow the state');
    });

    await test('registry: a markIcon draws two icons in a wider tab — the standard kept for two-icon buttons, though none uses it now', () => {
        const def = goodOption({ icon: 'play', markIcon: 'hourglass' });
        const button = document.createElement('button');
        button.className = 'task-btn';
        applyTaskOptionState(button, def, { taskId: 'task-1', routineId: 'routine-a' });
        if (!button.classList.contains('plugin-task-btn--marked')) throw new Error('not marked');
        if (button.querySelectorAll('svg').length !== 2 || !button.querySelector('.plugin-task-btn-mark svg')) throw new Error('not two icons, the mark first');
        if (button.dataset.pluginIcon !== 'hourglass+play') throw new Error(`drawn as ${button.dataset.pluginIcon}`);
        const plain = document.createElement('button');
        applyTaskOptionState(plain, goodOption({ icon: 'play' }), { taskId: 'task-1', routineId: 'routine-a' });
        if (plain.classList.contains('plugin-task-btn--marked') || plain.querySelectorAll('svg').length !== 1) throw new Error('a button without a mark drew two icons');
    });

    await test('registry: a throwing plugin callback cannot break the task row', () => {
        const def = goodOption({ icon: () => { throw new Error('boom'); }, labelKey: () => { throw new Error('boom'); }, isPressed: () => { throw new Error('boom'); } });
        const button = document.createElement('button');
        applyTaskOptionState(button, def, { taskId: 'task-1', routineId: 'routine-a' });
        if (button.getAttribute('aria-pressed') !== 'false') throw new Error('should fall back to not pressed');
        if (!button.getAttribute('aria-label')) throw new Error('the button was left without a name');
    });

    await test('registry: refreshTaskOption updates the named task only', () => {
        const starred = new Set();
        registerTaskOption(goodOption({ isPressed: (ctx) => starred.has(ctx.taskId) }));
        const holder = document.createElement('div');
        document.body.appendChild(holder);
        try {
            const make = (taskId) => {
                const b = document.createElement('button');
                b.className = 'task-btn';
                b.dataset.pluginOption = 'demo.one';
                b._pluginOptionContext = { taskId, routineId: 'routine-a' };
                holder.appendChild(b);
                return b;
            };
            const one = make('task-1');
            const two = make('task-2');
            starred.add('task-1');
            starred.add('task-2');
            if (refreshTaskOption('demo.one', 'task-1') !== 1) throw new Error('expected exactly one button refreshed');
            if (one.getAttribute('aria-pressed') !== 'true') throw new Error('the named task was not refreshed');
            if (two.hasAttribute('aria-pressed')) throw new Error('another task was refreshed too');
            if (refreshTaskOption('demo.one') !== 2) throw new Error('without a task id every button refreshes');
            if (refreshTaskOption('no.such') !== 0) throw new Error('an unknown option refreshed something');
        } finally {
            holder.remove();
        }
    });

    // === PLUGIN HOST ===
    resultsDiv.innerHTML += '<h4 class="test-section">🤝 Plugin Host</h4>';

    await test('definePlugin: rejects an unusable definition', () => {
        const manager = new PluginManager();
        const bad = [null, 'x', {}, { id: '__proto__' }, { id: 'ok', onLoad: 'no' }, { id: 'ok', onEvent: 5 }];
        bad.forEach((def, i) => {
            let threw = false;
            try { manager.definePlugin(def); } catch { threw = true; }
            if (!threw) throw new Error(`definition #${i} was accepted`);
        });
    });

    await test('definePlugin: the definition receives its host on load, on events and on unload', async () => {
        const world = createWorld();
        const seen = [];
        const plugin = world.manager.definePlugin({
            id: 'demo',
            version: '2.0.0',
            onLoad: (host) => seen.push(['load', host.pluginId]),
            onEvent: (event, host) => seen.push([event.type, host.pluginId]),
            onUnload: (host) => seen.push(['unload', host.pluginId])
        });
        if (plugin.version !== '2.0.0' || plugin.name !== 'demo') throw new Error('id or version not carried');
        await world.manager.register(plugin);
        await world.manager.enable('demo');
        await world.appState.update(state => { state.data.routine['routine-a'].tasks[0].completed = true; });
        await tick();
        await world.manager.disable('demo');
        const got = JSON.stringify(seen);
        const want = JSON.stringify([['load', 'demo'], ['taskCompleted', 'demo'], ['unload', 'demo']]);
        if (got !== want) throw new Error(`got ${got}`);
    });

    await test('host.updateData: writes only its own namespace and stamps the plugin version', async () => {
        const world = createWorld({ document: { ...withDemo(['routine-a']), } });
        const plugin = world.manager.definePlugin({ id: 'demo', version: '2.1.0' });
        await world.manager.register(plugin);
        const before = JSON.stringify(world.appState.get().data);
        const ok = await plugin.host.updateData(data => { data.count = 1; });
        if (!ok) throw new Error('the write was refused');
        const ns = getPluginNamespace(world.appState.get(), 'demo');
        if (ns.data.count !== 1) throw new Error('data not written');
        if (ns.lastUsedPluginVersion !== '2.1.0') throw new Error('version not stamped');
        if (ns.requestedEnabled !== true || ns.enabledRoutineIds[0] !== 'routine-a') throw new Error('the choices were disturbed');
        if (JSON.stringify(world.appState.get().data) !== before) throw new Error('routine data changed');
        if (plugin.host.getData().count !== 1) throw new Error('getData does not read it back');
    });

    await test('host.updateData: refuses when the plugin was never added, the producer throws, or the result is not JSON', async () => {
        const fresh = createWorld();
        const stranger = fresh.manager.definePlugin({ id: 'stranger' });
        await fresh.manager.register(stranger);
        if (await stranger.host.updateData(data => { data.x = 1; })) throw new Error('wrote without a namespace');
        if (fresh.appState.get().plugins) throw new Error('a plugins section appeared');

        const world = createWorld({ document: withDemo(['routine-a']) });
        const plugin = world.manager.definePlugin({ id: 'demo' });
        await world.manager.register(plugin);
        await plugin.host.updateData(data => { data.keep = 'me'; });
        if (await plugin.host.updateData(data => { data.keep = 'gone'; throw new Error('boom'); })) throw new Error('a throwing producer wrote');
        if (await plugin.host.updateData(() => ({ fn: () => {} }))) throw new Error('a function was stored');
        if (plugin.host.getData().keep !== 'me') throw new Error('data was left half-changed');
    });

    await test('host.registerTaskOption: the button goes away when the plugin is disabled', async () => {
        const world = createWorld({ document: withDemo(['routine-a']) });
        const plugin = world.manager.definePlugin({
            id: 'demo',
            onLoad: (host) => host.registerTaskOption({ id: 'demo.one', icon: 'star', labelKey: 'plugin.sampleButtonStar', onClick: () => {} })
        });
        await world.manager.register(plugin);
        await world.manager.enable('demo');
        if (getTaskOptionsForRoutine(world.appState.get(), 'routine-a').length !== 1) throw new Error('not registered on load');
        if (getTaskOption('demo.one').pluginId !== 'demo') throw new Error('pluginId was not filled in by the host');
        await world.manager.disable('demo');
        if (getTaskOption('demo.one')) throw new Error('still registered after disable');
    });

    await test('host: a Help window line and a task note are the plugin\'s own, and go when it is disabled', async () => {
        const world = createWorld({ document: withDemo(['routine-a']) });
        const list = document.createElement('ul');
        list.className = 'plugin-controller-test-rows';
        list.innerHTML = '<li class="task" data-task-id="task-1"><div class="task-content"><span class="task-text">One</span></div></li>';
        document.body.appendChild(list);
        const line = document.createElement('p');
        let host = null;
        const plugin = world.manager.definePlugin({
            id: 'demo',
            onLoad: (given) => {
                host = given;
                given.registerHelpLine({ id: 'demo.line', render: () => line });
                given.registerTaskNote({ id: 'demo.note', render: (_ctx, existing) => existing || document.createElement('span') });
            }
        });
        await world.manager.register(plugin);
        await world.manager.enable('demo');

        const found = getHelpLine(world.appState.get(), 'routine-a');
        if (!found || found.element !== line || found.def.pluginId !== 'demo') throw new Error('the line is not offered, or pluginId was not filled in');
        if (host.refreshTaskNote('demo.note') !== 1 || !list.querySelector('.task-note')) throw new Error('the note was not drawn on the row');
        if (host.isHelpWindowOn() !== true) throw new Error('the Help window reads as off');
        await world.appState.update(state => { state.settings.customColors = { showHelpWindow: false }; });
        if (host.isHelpWindowOn() !== false) throw new Error('the Help window reads as on after it was switched off');

        if (host.getSetting('anything') !== false || host.getSetting('anything', true) !== true) throw new Error('an unset setting did not read as its default');
        await world.appState.update(state => { state.plugins.demo.settings = { anything: true }; });
        if (host.getSetting('anything') !== true) throw new Error('the stored setting was not read');

        if (await host.choose({ choices: [] }) !== null) throw new Error('choose answered with no dialog available');
        setBasicPluginSystemDependencies({ showChoiceModal: (options) => options.callback('second') });
        if (await host.choose({ choices: [] }) !== 'second') throw new Error('choose did not return the answer');
        setBasicPluginSystemDependencies({ showChoiceModal: (options) => options.callback(null) });
        if (await host.choose({ choices: [] }) !== null) throw new Error('a question put off should resolve null');

        await world.manager.disable('demo');
        if (getHelpLine(world.appState.get(), 'routine-a')) throw new Error('the line outlived the plugin');
        if (list.querySelector('.task-note')) throw new Error('the note outlived the plugin');
        if (renderTaskNotes(world.appState.get()) !== 0) throw new Error('the note is still registered');
    });

    // === CONTROLLER ===
    resultsDiv.innerHTML += '<h4 class="test-section">🎛️ Controller</h4>';

    await test('controller: with nothing requested, boot loads no plugin code at all', async () => {
        const world = createWorld();
        const running = await world.controller.syncWithState();
        if (running.length !== 0) throw new Error('something is running');
        if (world.loaded.length !== 0) throw new Error(`loaded ${world.loaded.join(', ')} for a user with no plugin`);
        if (world.redraws() !== 0) throw new Error('redrew the task list for nothing');
        if (world.appState.get().plugins) throw new Error('wrote a plugins section');
        const row = world.controller.listPlugins('routine-a').find(p => p.id === SAMPLE);
        if (!row || row.added || row.shownInRoutine) throw new Error('the sample should be listed as not added');
    });

    await test('controller: addPlugin stores both choices, starts the plugin and redraws', async () => {
        const world = createWorld();
        const result = await world.controller.addPlugin(SAMPLE, 'routine-a');
        if (result !== PLUGIN_RESULT.OK) throw new Error(`result ${result}`);
        const ns = world.ns();
        if (!ns || ns.requestedEnabled !== true) throw new Error('not stored as added');
        if (JSON.stringify(ns.enabledRoutineIds) !== '["routine-a"]') throw new Error('not shown in the routine it was added from');
        if (ns.dataVersion !== 1 || ns.lastUsedPluginVersion !== '1.0.0') throw new Error('versions not stamped');
        if (!world.controller.isActive(SAMPLE) || !world.manager.plugins.get(SAMPLE).enabled) throw new Error('not running');
        if (!world.manager.isHostAttached()) throw new Error('the host is not listening');
        if (world.redraws() !== 1) throw new Error(`expected one redraw, got ${world.redraws()}`);
        const row = world.controller.listPlugins('routine-b').find(p => p.id === SAMPLE);
        if (!row.added || row.shownInRoutine) throw new Error('added on the device, but routine-b did not opt in');
    });

    await test('controller: an id outside the catalog is refused before anything is loaded or stored', async () => {
        const world = createWorld();
        const result = await world.controller.addPlugin('evilPlugin', 'routine-a');
        if (result !== PLUGIN_RESULT.UNKNOWN) throw new Error(`result ${result}`);
        if (world.loaded.length !== 0) throw new Error('loaded code for an unknown id');
        if (world.appState.get().plugins) throw new Error('stored a choice for an unknown id');
    });

    await test('controller: a plugin that cannot start is not left marked as added', async () => {
        const world = createWorld({ failPluginModule: true });
        const result = await world.controller.addPlugin(SAMPLE, 'routine-a');
        if (result !== PLUGIN_RESULT.LOAD_FAILED) throw new Error(`result ${result}`);
        if (world.ns().requestedEnabled !== false) throw new Error('still marked as added');
        if (world.controller.isActive(SAMPLE)) throw new Error('reported as running');
        if (getTaskOptionsForRoutine(world.appState.get(), 'routine-a').length !== 0) throw new Error('a button is offered');
    });

    await test('controller: data from a newer plugin version is left alone and the plugin is not started', async () => {
        const doc = createDocument();
        doc.plugins = { [SAMPLE]: { requestedEnabled: true, enabledRoutineIds: ['routine-a'], lastUsedPluginVersion: '9.0.0', dataVersion: 9, data: { future: true } } };
        const world = createWorld({ document: doc });
        const before = JSON.stringify(world.ns());
        if ((await world.controller.syncWithState()).length !== 0) throw new Error('started on newer data');
        if (await world.controller.addPlugin(SAMPLE, 'routine-b') !== PLUGIN_RESULT.NEWER_DATA) throw new Error('add was not refused');
        if (JSON.stringify(world.ns()) !== before) throw new Error('the newer data was touched');
        if (!world.controller.listPlugins('routine-a').find(p => p.id === SAMPLE).newerData) throw new Error('not reported as newer data');
        if (world.loaded.length !== 0) throw new Error('loaded code it must not run');
    });

    await test('controller: setShownInRoutine changes one routine and needs the plugin to be added', async () => {
        const world = createWorld();
        if (await world.controller.setShownInRoutine(SAMPLE, 'routine-a', true) !== PLUGIN_RESULT.NOT_ADDED) throw new Error('worked without adding');
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        await world.controller.setShownInRoutine(SAMPLE, 'routine-b', true);
        if (JSON.stringify(world.ns().enabledRoutineIds) !== '["routine-a","routine-b"]') throw new Error('routine-b not added');
        await world.controller.setShownInRoutine(SAMPLE, 'routine-a', false);
        if (JSON.stringify(world.ns().enabledRoutineIds) !== '["routine-b"]') throw new Error('routine-a not removed');
        if (world.ns().requestedEnabled !== true) throw new Error('hiding it in one routine removed the plugin');
    });

    await test('controller: removePlugin stops the plugin and keeps its data and its routines', async () => {
        const world = createWorld();
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        await getTaskOption(SAMPLE_OPTION).onClick({ taskId: 'task-1', routineId: 'routine-a' });
        if (world.ns().data.starred['routine-a'][0] !== 'task-1') throw new Error('fixture: the sample did not store its star');

        const result = await world.controller.removePlugin(SAMPLE);
        if (result !== PLUGIN_RESULT.OK) throw new Error(`result ${result}`);
        const ns = world.ns();
        if (ns.requestedEnabled !== false) throw new Error('still marked as added');
        if (ns.data.starred['routine-a'][0] !== 'task-1') throw new Error('its data was deleted');
        if (ns.enabledRoutineIds[0] !== 'routine-a') throw new Error('its routines were forgotten');
        if (world.controller.isActive(SAMPLE) || world.manager.plugins.get(SAMPLE).enabled) throw new Error('still running');
        if (getTaskOption(SAMPLE_OPTION)) throw new Error('its button is still registered');
        if (world.manager.isHostAttached() || world.appState.listenerCount('pluginHost') !== 0) throw new Error('the host is still listening');
    });

    await test('controller: adding again brings back the routines it was shown in, and its data', async () => {
        const world = createWorld();
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        await getTaskOption(SAMPLE_OPTION).onClick({ taskId: 'task-2', routineId: 'routine-a' });
        await world.controller.removePlugin(SAMPLE);
        await world.controller.addPlugin(SAMPLE, 'routine-b');
        const ns = world.ns();
        if (JSON.stringify(ns.enabledRoutineIds) !== '["routine-a","routine-b"]') throw new Error(`routines: ${JSON.stringify(ns.enabledRoutineIds)}`);
        if (ns.data.starred['routine-a'][0] !== 'task-2') throw new Error('data lost across remove and add');
        if (world.manager.plugins.size !== 1) throw new Error('registered twice');
    });

    await test('controller: two adds at once share one start', async () => {
        const world = createWorld();
        const [a, b] = await Promise.all([world.controller.addPlugin(SAMPLE, 'routine-a'), world.controller.addPlugin(SAMPLE, 'routine-b')]);
        if (a !== PLUGIN_RESULT.OK || b !== PLUGIN_RESULT.OK) throw new Error(`results ${a}, ${b}`);
        if (world.loaded.filter(name => name === 'sampleButtonPlugin').length !== 1) throw new Error('the plugin module was fetched twice');
        if (world.manager.plugins.size !== 1) throw new Error('registered twice');
    });

    await test('controller: syncWithState follows the document — starts what it asks for, stops what it no longer does', async () => {
        const doc = createDocument();
        doc.plugins = { [SAMPLE]: { requestedEnabled: true, enabledRoutineIds: ['routine-a'], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } };
        const world = createWorld({ document: doc });
        let running = await world.controller.syncWithState();
        if (running[0] !== SAMPLE) throw new Error('did not start the requested plugin');
        if (world.redraws() !== 1) throw new Error('did not redraw for a plugin the open routine shows');
        if (getTaskOptionsForRoutine(world.appState.get(), 'routine-a').length !== 1) throw new Error('no button offered');

        // A restore brings a document that no longer asks for it.
        await world.appState.update(state => { state.plugins[SAMPLE].requestedEnabled = false; });
        running = await world.controller.syncWithState();
        if (running.length !== 0 || getTaskOption(SAMPLE_OPTION)) throw new Error('did not stop it');
        if (world.redraws() !== 2) throw new Error('did not redraw after stopping');
    });

    await test('controller: a plugin shown only in another routine starts without redrawing this one', async () => {
        const doc = createDocument();
        doc.plugins = { [SAMPLE]: { requestedEnabled: true, enabledRoutineIds: ['routine-b'], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } };
        const world = createWorld({ document: doc });
        await world.controller.syncWithState();
        if (!world.controller.isActive(SAMPLE)) throw new Error('not started');
        if (world.redraws() !== 0) throw new Error('redrew a routine that shows no plugin');
    });

    // === TASK ROW ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔘 Task Row</h4>';

    await test('task row: unchanged until a plugin is added, and unchanged in routines that did not opt in', async () => {
        const world = createWorld();
        const baseline = buildRow(world.appState).querySelectorAll('button').length;
        await world.controller.addPlugin(SAMPLE, 'routine-b');
        const row = buildRow(world.appState);
        if (row.querySelector('.plugin-task-btn')) throw new Error('routine-a shows a plugin button it did not opt into');
        if (row.querySelectorAll('button').length !== baseline) throw new Error('the row changed for a routine without the plugin');
    });

    await test('task row: the plugin button is named, keyboard-ready and toggles from the plugin\'s own data', async () => {
        const world = createWorld();
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        const row = buildRow(world.appState, 'task-1');
        const other = buildRow(world.appState, 'task-2');
        document.body.appendChild(row);
        document.body.appendChild(other);
        try {
            const button = row.querySelector('.plugin-task-btn');
            if (!button) throw new Error('no plugin button in the enabled routine');
            if (button.dataset.pluginOption !== SAMPLE_OPTION) throw new Error('missing option id');
            if (button.getAttribute('aria-label') !== getLabel('plugin.sampleButtonStar')) throw new Error('wrong accessible name');
            if (button.getAttribute('aria-pressed') !== 'false') throw new Error('should start not pressed');
            if (button.getAttribute('tabindex') !== '-1') throw new Error('not in the row\'s roving tab order');
            if (typeof button._longPressHintDetach !== 'function') throw new Error('no long-press hint for touch users');

            button.click();
            await waitFor(() => button.getAttribute('aria-pressed') === 'true', 'the button to show pressed');
            if (button.getAttribute('aria-label') !== getLabel('plugin.sampleButtonUnstar')) throw new Error('name did not follow the state');
            if (world.ns().data.starred['routine-a'][0] !== 'task-1') throw new Error('the press was not stored');
            if (other.querySelector('.plugin-task-btn').getAttribute('aria-pressed') !== 'false') throw new Error('another task changed too');

            // A fresh row (a re-render) draws the stored state, not a default.
            if (buildRow(world.appState, 'task-1').querySelector('.plugin-task-btn').getAttribute('aria-pressed') !== 'true') {
                throw new Error('a re-rendered row lost the pressed state');
            }
        } finally {
            row.remove();
            other.remove();
        }
    });

    await test('task row: removing the plugin takes its button away again', async () => {
        const world = createWorld();
        const baseline = buildRow(world.appState).querySelectorAll('button').length;
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        if (buildRow(world.appState).querySelectorAll('button').length !== baseline + 1) throw new Error('expected one extra button');
        await world.controller.removePlugin(SAMPLE);
        const row = buildRow(world.appState);
        if (row.querySelector('.plugin-task-btn') || row.querySelectorAll('button').length !== baseline) throw new Error('the row did not return to its previous form');
    });

    // === CUSTOMIZER ===
    resultsDiv.innerHTML += '<h4 class="test-section">🧰 Customize Task Buttons</h4>';

    await test('customizer: no plugins section when there is no controller or nothing is offered', async () => {
        const world = createWorld();
        let ui = await openCustomizer(world, { withController: false });
        if (ui.host.children.length !== 0 || ui.modal.querySelector('.plugins-section')) throw new Error('a section was drawn without a controller');
        ui.customizer.closeModal(ui.modal);
        ui.modal.remove();

        world.controller._catalogOptions = { catalog: [], devHost: true };
        ui = await openCustomizer(world);
        if (ui.host.children.length !== 0) throw new Error('a section was drawn for an empty catalog');
        ui.customizer.closeModal(ui.modal);
    });

    await test('customizer: Add turns the row into a per-routine checkbox with Remove, and says so', async () => {
        const world = createWorld();
        const ui = await openCustomizer(world);
        const addBtn = ui.host.querySelector(`[data-plugin-add="${SAMPLE}"]`);
        if (!addBtn) throw new Error('no Add button for the sample plugin');
        if (addBtn.getAttribute('aria-label') !== getLabel('taskOptions.pluginAddAria', { vars: { name: getLabel('plugin.sampleButtonName') } })) throw new Error('Add is not named after the plugin');
        if (ui.host.querySelector('input[type="checkbox"]')) throw new Error('a checkbox is shown before the plugin is added');

        addBtn.click();
        await waitFor(() => ui.host.querySelector(`[data-plugin-toggle="${SAMPLE}"]`), 'the row to redraw');
        const checkbox = ui.host.querySelector(`[data-plugin-toggle="${SAMPLE}"]`);
        if (!checkbox.checked) throw new Error('not shown in the routine it was added from');
        if (!ui.host.querySelector(`[data-plugin-remove="${SAMPLE}"]`)) throw new Error('no Remove button');
        if (ui.host.querySelector(`[data-plugin-add="${SAMPLE}"]`)) throw new Error('Add is still there');
        // Other plugins in the catalog keep their own Add button.
        if (ui.host.querySelectorAll('[data-plugin-add]').length !== listAvailablePlugins().length - 1) throw new Error('another plugin\'s row changed too');
        if (document.activeElement !== checkbox) throw new Error('focus was dropped when the pressed button went away');
        if (world.ns().requestedEnabled !== true) throw new Error('nothing was stored');
        const said = ui.notices.map(n => n.message);
        if (!said.includes(getLabel('notify.pluginAdded', { vars: { name: getLabel('plugin.sampleButtonName') } }))) throw new Error(`no confirmation: ${JSON.stringify(said)}`);
        ui.customizer.closeModal(ui.modal);
    });

    await test('customizer: the plugin checkbox is per routine and never leaks into the routine\'s own button settings', async () => {
        const world = createWorld();
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        const ui = await openCustomizer(world);
        const checkbox = ui.host.querySelector(`[data-plugin-toggle="${SAMPLE}"]`);
        checkbox.click();
        await waitFor(() => world.ns().enabledRoutineIds.length === 0, 'the routine to be removed');
        if (world.ns().requestedEnabled !== true) throw new Error('unchecking removed the plugin from the device');
        if (ui.host.querySelector(`[data-plugin-toggle="${SAMPLE}"]`).checked) throw new Error('the redrawn checkbox is still checked');

        // A built-in option saved afterwards must not carry a plugin key.
        const builtIn = ui.modal.querySelector('input[type="checkbox"][data-option="recurring"]');
        builtIn.click();
        await waitFor(() => world.appState.get().data.routine['routine-a'].taskOptionButtons, 'the built-in option to save');
        const saved = world.appState.get().data.routine['routine-a'].taskOptionButtons;
        const stray = Object.keys(saved).filter(key => key === 'undefined' || key.includes('plugin') || key === SAMPLE);
        if (stray.length) throw new Error(`plugin state leaked into taskOptionButtons: ${stray.join(', ')}`);
        if (saved.recurring !== true) throw new Error('the built-in option was not saved');
        ui.customizer.closeModal(ui.modal);
    });

    await test('customizer: Remove returns the row to Add and keeps the data', async () => {
        const world = createWorld();
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        await getTaskOption(SAMPLE_OPTION).onClick({ taskId: 'task-1', routineId: 'routine-a' });
        const ui = await openCustomizer(world);
        ui.host.querySelector(`[data-plugin-remove="${SAMPLE}"]`).click();
        await waitFor(() => ui.host.querySelector(`[data-plugin-add="${SAMPLE}"]`), 'the Add button to come back');
        if (ui.host.querySelector('input[type="checkbox"]')) throw new Error('the checkbox is still shown');
        if (world.ns().data.starred['routine-a'][0] !== 'task-1') throw new Error('the data was deleted');
        if (!ui.notices.some(n => n.message === getLabel('notify.pluginRemoved', { vars: { name: getLabel('plugin.sampleButtonName') } }))) throw new Error('no confirmation that the data was kept');
        ui.customizer.closeModal(ui.modal);
    });

    await test('customizer: a failed start is reported and the row stays on Add', async () => {
        const world = createWorld({ failPluginModule: true });
        const ui = await openCustomizer(world);
        await ui.customizer.changePlugin(ui.modal, 'routine-a', SAMPLE, 'add');
        if (!ui.host.querySelector(`[data-plugin-add="${SAMPLE}"]`)) throw new Error('the row claims the plugin was added');
        const error = ui.notices.find(n => n.type === 'error');
        if (!error || error.message !== getLabel('notify.pluginStartFailed', { vars: { name: getLabel('plugin.sampleButtonName') } })) throw new Error('the failure was not reported');
        ui.customizer.closeModal(ui.modal);
    });

    /** The sample plugin with one on/off setting, as Task Timer has (the real catalog's sample has none). */
    function offerSetting(world) {
        const entry = { ...getCatalogEntry(SAMPLE, { devHost: true }), settings: [{ id: 'demoSwitch', labelKey: 'plugin.taskTimerShowStrip', descriptionKey: 'plugin.taskTimerShowStripDescription', default: false }] };
        world.controller._catalogOptions = { catalog: [entry], devHost: true };
    }

    await test('controller: setSetting stores an offered on/off setting in the plugin\'s own section and redraws', async () => {
        const world = createWorld();
        offerSetting(world);
        const listed = () => world.controller.listPlugins('routine-a')[0].settings;
        if (listed().length !== 1 || listed()[0].value !== false) throw new Error(`expected one setting, off: ${JSON.stringify(listed())}`);
        if (await world.controller.setSetting(SAMPLE, 'demoSwitch', true) !== PLUGIN_RESULT.NOT_ADDED) throw new Error('a setting was stored for a plugin that is not added');

        await world.controller.addPlugin(SAMPLE, 'routine-a');
        if ('settings' in world.ns()) throw new Error('settings were stored before any was changed');
        const before = world.redraws();
        if (await world.controller.setSetting(SAMPLE, 'demoSwitch', true) !== PLUGIN_RESULT.OK) throw new Error('the setting was refused');
        if (world.ns().settings.demoSwitch !== true || listed()[0].value !== true) throw new Error('not stored');
        if (world.redraws() !== before + 1) throw new Error('the task list was not redrawn');
        if (world.ns().requestedEnabled !== true || world.ns().enabledRoutineIds.join() !== 'routine-a') throw new Error('the plugin\'s other choices changed');

        if (await world.controller.setSetting(SAMPLE, 'somethingElse', true) !== PLUGIN_RESULT.UNKNOWN) throw new Error('a setting the catalog does not list was accepted');
        if (await world.controller.setSetting(SAMPLE, 'demoSwitch', 'on') !== PLUGIN_RESULT.UNKNOWN) throw new Error('a value that is not on or off was accepted');
        if (Object.keys(world.ns().settings).join() !== 'demoSwitch') throw new Error('something else was stored');

        // The setting survives the per-routine checkbox, and Remove then Add.
        await world.controller.setShownInRoutine(SAMPLE, 'routine-a', false);
        await world.controller.removePlugin(SAMPLE);
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        if (world.ns().settings.demoSwitch !== true) throw new Error('the setting was lost');
    });

    await test('controller: a length setting is listed with its range and stored only as whole seconds in it', async () => {
        const world = createWorld();
        const entry = { ...getCatalogEntry(SAMPLE, { devHost: true }), settings: [
            { id: 'demoSwitch', labelKey: 'plugin.taskTimerShowStrip', descriptionKey: 'plugin.taskTimerShowStripDescription', default: false },
            { id: 'demoLength', type: 'length', labelKey: 'plugin.taskTimerDefaultLength', descriptionKey: 'plugin.taskTimerDefaultLengthDescription', default: 300, min: 1, max: 86399, hintKey: 'plugin.taskTimerDefaultLengthHint' }
        ] };
        world.controller._catalogOptions = { catalog: [entry], devHost: true };
        const listed = () => world.controller.listPlugins('routine-a')[0].settings.find(s => s.id === 'demoLength');
        const first = listed();
        if (first.type !== 'length' || first.value !== 300 || first.defaultValue !== 300 || first.min !== 1 || first.max !== 86399 || first.hintKey !== 'plugin.taskTimerDefaultLengthHint') {
            throw new Error(`listed as ${JSON.stringify(first)}`);
        }
        if (world.controller.listPlugins('routine-a')[0].settings.find(s => s.id === 'demoSwitch').type !== 'toggle') throw new Error('a switch is not listed as one');
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        if (await world.controller.setSetting(SAMPLE, 'demoLength', 900) !== PLUGIN_RESULT.OK) throw new Error('15:00 was refused');
        if (world.ns().settings.demoLength !== 900 || listed().value !== 900) throw new Error('not stored');
        for (const bad of [0, 1.5, 86400, -60, true, '600']) {
            if (await world.controller.setSetting(SAMPLE, 'demoLength', bad) !== PLUGIN_RESULT.UNKNOWN) throw new Error(`${JSON.stringify(bad)} was accepted`);
        }
        if (await world.controller.setSetting(SAMPLE, 'demoSwitch', 600) !== PLUGIN_RESULT.UNKNOWN) throw new Error('a number was accepted for a switch');
        if (world.ns().settings.demoLength !== 900) throw new Error('a refused value changed the stored one');
    });

    await test('customizer: a plugin\'s own settings are not offered in Customize Task Buttons', async () => {
        // That window chooses which buttons a task has; a plugin setting is
        // offered where its catalog `place` says (Personalization → Layout for
        // Show timer strip, preferencesManager.tests.js). Until Dec 2026 it was a
        // checkbox under the plugin's row here.
        const world = createWorld();
        offerSetting(world);
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        const ui = await openCustomizer(world);
        if (ui.host.querySelector('[data-plugin-setting]')) throw new Error('a plugin setting is offered in Customize Task Buttons');
        const rows = [...ui.host.querySelectorAll('.plugin-option-item')];
        if (rows.length !== 1) throw new Error(`expected the plugin's own row only, got ${rows.length}`);
        if (ui.modal.querySelector('.plugins-section .section-header')?.textContent.trim() !== getLabel('taskOptions.plugins')) throw new Error('the section is not headed by its label');
        if (getLabel('taskOptions.plugins') !== 'Plugins') throw new Error(`the section reads "${getLabel('taskOptions.plugins')}"`);
        ui.customizer.closeModal(ui.modal);
    });

    await test('catalog: every plugin setting names a place it is offered, and listPlugins passes it on with its default', async () => {
        const places = Object.values(PLUGIN_SETTING_PLACES);
        for (const entry of FIRST_PARTY_PLUGINS) {
            for (const setting of entry.settings || []) {
                if (!places.includes(setting.place)) throw new Error(`${entry.id}.${setting.id}: place "${setting.place}" is not one of ${places.join(', ')}`);
            }
        }
        const strip = getCatalogEntry('taskTimer').settings.find(setting => setting.id === 'showStrip');
        if (strip.place !== PLUGIN_SETTING_PLACES.LAYOUT) throw new Error('Show timer strip is not offered in Layout');
        const world = createWorld();
        world.controller._catalogOptions = { catalog: [getCatalogEntry('taskTimer')], devHost: true };
        const listed = world.controller.listPlugins('routine-a')[0].settings[0];
        if (listed.place !== PLUGIN_SETTING_PLACES.LAYOUT || listed.defaultValue !== false || listed.value !== false) throw new Error(`listed as ${JSON.stringify(listed)}`);
    });

    // === INTRODUCTION ===
    /** An introduction for the sample plugin, as Task Timer registers its own. */
    function sampleIntro(drawn = []) {
        return registerPluginIntro({
            pluginId: SAMPLE,
            slides: [
                { titleKey: 'plugin.taskTimerIntroTimeTitle', bodyKey: () => 'plugin.taskTimerIntroTimeBodyHover', render: () => { drawn.push(1); return document.createElement('div'); } },
                { titleKey: 'plugin.taskTimerIntroCycleTitle', bodyKey: 'plugin.taskTimerIntroCycleBody' },
                { titleKey: 'plugin.taskTimerIntroTimesTitle', bodyKey: 'plugin.taskTimerIntroTimesBody', render: () => { throw new Error('broken diagram'); } }
            ]
        });
    }

    await test('intro registry: one introduction per plugin, checked, and removable', () => {
        const unregister = sampleIntro();
        try {
            if (getPluginIntro(SAMPLE).slides.length !== 3) throw new Error('not registered');
            let threw = false;
            try { sampleIntro(); } catch { threw = true; }
            if (!threw) throw new Error('a second introduction for the same plugin was accepted');
            for (const bad of [null, { pluginId: SAMPLE }, { pluginId: SAMPLE, slides: [] }, { pluginId: SAMPLE, slides: [{ titleKey: 'x' }] }, { pluginId: SAMPLE, slides: [{ titleKey: 'x', bodyKey: 3 }] },
                { pluginId: SAMPLE, slides: [{ titleKey: 'x', bodyKey: 'y', render: 'no' }] }, { pluginId: 'bad id', slides: [{ titleKey: 'x', bodyKey: 'y' }] }]) {
                let rejected = false;
                try { registerPluginIntro(bad); } catch { rejected = true; }
                if (!rejected) throw new Error(`accepted ${JSON.stringify(bad)}`);
            }
        } finally { unregister(); }
        if (getPluginIntro(SAMPLE) !== null) throw new Error('still registered after unregister');
    });

    await test('intro dialog: Next / Back / arrow keys walk the slides, Got it closes, focus goes back, every listener goes', async () => {
        const drawn = [];
        const unregister = sampleIntro(drawn);
        const opener = document.createElement('button');
        document.body.appendChild(opener);
        opener.focus();
        try {
            const closed = pluginIntroDialog.open(getPluginIntro(SAMPLE), { nameKey: 'plugin.sampleButtonName', icon: 'star' });
            const dialog = document.getElementById('plugin-intro-modal');
            if (!dialog || !dialog.open) throw new Error('not open');
            if (dialog.getAttribute('aria-labelledby') !== 'plugin-intro-title' || !dialog.querySelector('#plugin-intro-title').textContent.includes(getLabel('plugin.sampleButtonName'))) throw new Error('not named by its plugin');
            const slide = () => dialog.querySelector('.plugin-intro-slide-title').textContent;
            const [back, next] = dialog.querySelectorAll('.plugin-intro-actions .btn');
            if (slide() !== getLabel('plugin.taskTimerIntroTimeTitle') || drawn.length !== 1) throw new Error('first slide not shown with its diagram');
            if (!back.classList.contains('hidden') || document.activeElement !== next) throw new Error('first slide: no Back, focus on Next');
            if (dialog.querySelector('.plugin-intro-diagram').getAttribute('aria-hidden') !== 'true') throw new Error('the diagram should be hidden from screen readers');
            dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
            if (slide() !== getLabel('plugin.taskTimerIntroCycleTitle')) throw new Error('ArrowRight did not move on');
            if (!dialog.querySelector('.plugin-intro-diagram').classList.contains('hidden')) throw new Error('a slide without a diagram should not show an empty box');
            next.click();
            if (slide() !== getLabel('plugin.taskTimerIntroTimesTitle')) throw new Error('Next did not move on');
            if (next.textContent !== getLabel('button.gotIt')) throw new Error('the last slide should end in Got it');
            if (dialog.querySelector('.plugin-intro-slide-body').textContent !== getLabel('plugin.taskTimerIntroTimesBody')) throw new Error('a broken diagram took the words with it');
            back.click();
            if (slide() !== getLabel('plugin.taskTimerIntroCycleTitle')) throw new Error('Back did not go back');
            next.click();
            next.click();   // Got it
            await closed;
            if (document.getElementById('plugin-intro-modal')) throw new Error('not removed');
            if (document.activeElement !== opener) throw new Error('focus did not go back to what opened it');
            if (pluginIntroDialog._handlers.length !== 0) throw new Error('listeners left behind');
        } finally { pluginIntroDialog.close(); opener.remove(); unregister(); }
    });

    await test('customizer: adding shows the introduction once; How it works shows it again; Escape closes only it', async () => {
        const world = createWorld();
        const unregister = sampleIntro();
        try {
            const ui = await openCustomizer(world);
            if (ui.host.querySelector('[data-plugin-intro]')) throw new Error('How it works offered before the plugin is added');
            ui.host.querySelector(`[data-plugin-add="${SAMPLE}"]`).click();
            await waitFor(() => document.getElementById('plugin-intro-modal'), 'the introduction after Add');
            if (world.appState.get().settings.pluginIntrosSeen?.[SAMPLE] !== true) throw new Error('not remembered as shown');
            const intro = document.getElementById('plugin-intro-modal');
            intro.dispatchEvent(new Event('cancel', { cancelable: true }));
            if (document.getElementById('plugin-intro-modal')) throw new Error('Escape did not close the introduction');
            if (!ui.modal.open) throw new Error('Escape closed the customizer too');

            // Remove, then Add again: already introduced, so not shown.
            await world.controller.removePlugin(SAMPLE);
            const again = await world.controller.addPlugin(SAMPLE, 'routine-a');
            if (again !== PLUGIN_RESULT.OK) throw new Error('could not add again');
            await ui.customizer.showPluginIntro('routine-a', SAMPLE, { firstTimeOnly: true });
            if (document.getElementById('plugin-intro-modal')) throw new Error('shown a second time');

            // How it works: any time.
            ui.host.innerHTML = ui.customizer.buildPluginsSection('routine-a');
            const how = ui.host.querySelector(`[data-plugin-intro="${SAMPLE}"]`);
            if (!how || how.getAttribute('aria-label') !== getLabel('taskOptions.pluginIntroAria', { vars: { name: getLabel('plugin.sampleButtonName') } })) throw new Error('no named How it works button');
            how.click();
            await waitFor(() => document.getElementById('plugin-intro-modal'), 'How it works to open it');
            ui.customizer.closeModal(ui.modal);
            if (document.getElementById('plugin-intro-modal')) throw new Error('closing the customizer left the introduction open');
        } finally { pluginIntroDialog.close(); unregister(); }
    });

    await test('customizer: no How it works for a plugin without an introduction', async () => {
        const world = createWorld();
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        const ui = await openCustomizer(world);
        if (ui.host.querySelector('[data-plugin-intro]')) throw new Error('offered with nothing to show');
        ui.customizer.closeModal(ui.modal);
    });

    await test('customizer: closing the modal removes the plugin section\'s listeners', async () => {
        const world = createWorld();
        const ui = await openCustomizer(world);
        if (typeof ui.host._clickHandler !== 'function') throw new Error('fixture: listeners were not attached');
        ui.customizer.closeModal(ui.modal);
        const left = ['_clickHandler', '_changeHandler', '_keydownHandler', '_mouseoverHandler', '_mouseoutHandler', '_focusinHandler'].filter(key => ui.host[key]);
        if (left.length) throw new Error(`still attached: ${left.join(', ')}`);
        ui.host.querySelector(`[data-plugin-add="${SAMPLE}"]`).click();
        await tick();
        if (world.appState.get().plugins) throw new Error('a click after close still added the plugin');
    });


    // === THE PLUGINS WINDOW (main menu → Rewards & Extras → Plugins) ===
    resultsDiv.innerHTML += '<h4 class="test-section">🧩 Plugins window</h4>';

    /** The window behind a stand-in menu item, wired to the world's controller. */
    function openWindow(world, { withController = true, preferences = null } = {}) {
        const notices = [];
        const menuButton = document.createElement('button');
        menuButton.id = DOM_IDS.OPEN_PLUGINS_WINDOW;
        menuButton.className = 'plugins-window-test-menu';
        menuButton.hidden = true;
        document.body.appendChild(menuButton);
        setPluginsWindowDependencies({
            AppState: world.appState,
            showNotification: (message, type) => notices.push({ message, type }),
            safeAddEventListener: (el, type, fn, opts) => { el.removeEventListener(type, fn, opts); el.addEventListener(type, fn, opts); },
            pluginController: withController ? () => world.controller : null,
            preferencesManager: preferences ? () => preferences : null,
            hideMainMenu: null
        });
        const win = new PluginsWindow();
        win.init();
        return { win, menuButton, notices, dialog: () => document.getElementById(DOM_IDS.PLUGINS_MODAL),
            card: (id = SAMPLE) => document.querySelector(`#${DOM_IDS.PLUGINS_MODAL} [data-plugin-id="${id}"]`) };
    }

    await test('plugins window: the menu item shows only when a plugin is offered and the controller is there', async () => {
        const world = createWorld();
        const without = openWindow(world, { withController: false });
        if (!without.menuButton.hidden) throw new Error('shown with no controller');
        without.win.destroy();
        without.menuButton.remove();
        const ui = openWindow(world);
        if (ui.menuButton.hidden !== !listAvailablePlugins().length) throw new Error('menu item visibility does not follow the catalog');
        ui.menuButton.click();
        if (!ui.dialog() || !ui.dialog().open) throw new Error('the menu item did not open the window');
        if (ui.dialog().getAttribute('aria-labelledby') !== DOM_IDS.PLUGINS_MODAL_TITLE) throw new Error('the window is not named by its title');
        ui.win.destroy();
        if (ui.dialog()) throw new Error('destroy left the window open');
        ui.menuButton.click();
        if (ui.dialog()) throw new Error('the menu item still opens it after destroy');
    });

    await test('plugins window: Add, Show in this routine and Remove are the same choices the customizer makes', async () => {
        const world = createWorld();
        const ui = openWindow(world);
        ui.win.open();
        const status = () => ui.card().querySelector('.plugins-window-status').textContent;
        if (status() !== getLabel('taskOptions.pluginNotAdded')) throw new Error(`status: ${status()}`);
        if (ui.card().querySelector('[data-plugin-toggle]')) throw new Error('a routine switch before it is added');

        ui.card().querySelector('[data-plugin-action="add"]').click();
        await waitFor(() => world.ns()?.requestedEnabled === true && ui.card()?.querySelector('[data-plugin-toggle]'), 'the plugin to be added');
        if (status() !== getLabel('taskOptions.pluginAdded')) throw new Error('not shown as added');
        if (!world.ns().enabledRoutineIds.includes('routine-a')) throw new Error('not shown in the open routine');
        if (!ui.notices.some(n => n.message === getLabel('notify.pluginAdded', { vars: { name: getLabel('plugin.sampleButtonName') } }))) throw new Error('no added notice');

        // The customizer, opened now, agrees.
        const custom = await openCustomizer(world);
        if (!custom.host.querySelector(`[data-plugin-toggle="${SAMPLE}"]`)?.checked) throw new Error('the customizer does not show it added and shown');
        custom.customizer.closeModal(custom.modal);

        const toggle = ui.card().querySelector('[data-plugin-toggle]');
        if (!toggle.checked) throw new Error('switch off');
        toggle.click();
        await waitFor(() => !world.ns().enabledRoutineIds.includes('routine-a') && !ui.win._busy, 'hidden in the routine');
        if (ui.card().querySelector('[data-plugin-toggle]').checked) throw new Error('redrawn still on');
        if (document.activeElement !== ui.card().querySelector('[data-plugin-toggle]')) throw new Error('focus left the switch');

        ui.card().querySelector('[data-plugin-action="remove"]').click();
        await waitFor(() => world.ns()?.requestedEnabled === false && ui.card()?.querySelector('[data-plugin-action="add"]'), 'removed, and the card back to Add');
        ui.win.close();
        if (ui.dialog()) throw new Error('close left the window');
    });

    await test('plugins window: How it works, the first-time introduction, and Settings / Layout opening the window each switch is in', async () => {
        const world = createWorld();
        const unregister = sampleIntro();
        const opened = [];
        const preferences = { openModal: (options) => { opened.push({ window: 'preferences', ...options }); } };
        try {
            const ui = openWindow(world, { preferences });
            ui.win.open();
            ui.card().querySelector('[data-plugin-action="add"]').click();
            await waitFor(() => document.getElementById('plugin-intro-modal'), 'the introduction after Add');
            pluginIntroDialog.close();
            const how = ui.card().querySelector('[data-plugin-action="intro"]');
            if (!how || how.getAttribute('aria-label') !== getLabel('taskOptions.pluginIntroAria', { vars: { name: getLabel('plugin.sampleButtonName') } })) throw new Error('no named How it works');
            how.click();
            await waitFor(() => document.getElementById('plugin-intro-modal'), 'How it works to open it');
            ui.win.close();
            if (document.getElementById('plugin-intro-modal')) throw new Error('closing the window left the introduction open');

            // A button per place the plugin has a switch in: Settings (what it
            // does) and Layout (what shows), each opening its window on that
            // section. The sample has none; give it one of each.
            setPluginsWindowDependencies({ openSettingsModal: (options) => { opened.push({ window: 'settings', ...options }); } });
            ui.win.open();
            if (ui.card().querySelector('[data-plugin-action="settings"]')) throw new Error('Settings offered for a plugin with no settings');
            ui.win.close();
            const real = world.controller;
            const withSetting = Object.create(real);
            const setting = (id, place) => ({ id, labelKey: 'plugin.taskTimerShowStrip', descriptionKey: 'plugin.taskTimerShowStripDescription', place, defaultValue: false, value: false });
            withSetting.listPlugins = (routineId) => real.listPlugins(routineId).map(plugin => (plugin.id === SAMPLE
                ? { ...plugin, settings: [setting('x', PLUGIN_SETTING_PLACES.LAYOUT), setting('y', PLUGIN_SETTING_PLACES.SETTINGS)] }
                : plugin));
            setPluginsWindowDependencies({ pluginController: () => withSetting });
            const name = getLabel('plugin.sampleButtonName');
            const buttons = () => [...ui.card().querySelectorAll('[data-plugin-action="settings"]')];
            ui.win.open();
            const labels = buttons().map(b => `${b.textContent}|${b.getAttribute('aria-label')}`).join();
            const expected = [
                `${getLabel('taskOptions.pluginSettings')}|${getLabel('taskOptions.pluginSettingsAria', { vars: { name } })}`,
                `${getLabel('taskOptions.pluginLayout')}|${getLabel('taskOptions.pluginLayoutAria', { vars: { name } })}`
            ].join();
            if (labels !== expected) throw new Error(`buttons: ${labels}`);
            buttons()[0].click();
            if (ui.dialog()) throw new Error('the window stayed open under Settings');
            ui.win.open();
            buttons()[1].click();
            if (ui.dialog()) throw new Error('the window stayed open under Personalization');
            const got = opened.map(o => `${o.window}:${o.section}`).join();
            if (got !== `settings:${SETTINGS_SECTIONS.PLUGINS},preferences:${PREFERENCES_SECTIONS.LAYOUT}`) throw new Error(`opened: ${got}`);

            // A window that is not here: its button is left off.
            setPluginsWindowDependencies({ openSettingsModal: null });
            ui.win.open();
            if (buttons().map(b => b.textContent).join() !== getLabel('taskOptions.pluginLayout')) throw new Error('a Settings button with no Settings window to open');
            ui.win.destroy();
        } finally { pluginIntroDialog.close(); unregister(); }
    });

    // === ANNOUNCEMENT TO RETURNING USERS ===
    resultsDiv.innerHTML += '<h4 class="test-section">📣 Announcement</h4>';

    const DAY = 24 * 60 * 60 * 1000;
    /** A time the sample plugin is announced from; documents older than it are "returning". */
    const SINCE = Date.UTC(2026, 0, 1);
    const sampleEntry = FIRST_PARTY_PLUGINS.find(entry => entry.id === SAMPLE);
    const announcedCatalog = Object.freeze([Object.freeze({ ...sampleEntry, announce: Object.freeze({ since: SINCE }) })]);

    /** A returning user's document: created before SINCE, past onboarding, the sample plugin never added. */
    function returningDocument(change = () => {}) {
        const doc = createDocument();
        doc.metadata = { createdAt: SINCE - 30 * DAY, lastModified: SINCE, schemaVersion: '2.6' };
        doc.settings.onboardingCompleted = true;
        change(doc);
        return doc;
    }

    /**
     * The announcement wired to a real controller and plugin manager. The
     * sample plugin's module is given a describeIntro, as Task Timer has.
     */
    function createAnnounceWorld({ document: doc = returningDocument(), describes = true } = {}) {
        const appState = createFakeAppState(doc);
        const manager = new PluginManager();
        const notices = [];
        const slides = [
            { titleKey: 'plugin.taskTimerIntroTimeTitle', bodyKey: 'plugin.taskTimerIntroTimeBodyHover', render: () => document.createElement('div') },
            { titleKey: 'plugin.taskTimerIntroCycleTitle', bodyKey: 'plugin.taskTimerIntroCycleBody' }
        ];
        const loaded = [];
        const ensureModuleLoaded = async (name) => {
            loaded.push(name);
            if (name === 'basicPluginSystem') return manager;
            if (name !== 'sampleButtonPlugin') return null;
            return describes ? { ...initSampleButtonPlugin(), describeIntro: () => ({ slides }) } : initSampleButtonPlugin();
        };
        setBasicPluginSystemDependencies({ AppState: appState, AppGlobalState: {}, showNotification: () => {}, appInit: null });
        setPluginControllerDependencies({ AppState: appState, ensureModuleLoaded, appInit: null, renderTaskList: async () => {} });
        const controller = new PluginController({ catalog: announcedCatalog });
        setPluginAnnouncementDependencies({
            AppState: appState,
            showNotification: (message, type) => notices.push({ message, type }),
            appInit: null,
            pluginController: () => controller,
            isModalOpen: null
        });
        const announcement = new PluginAnnouncement({ catalog: announcedCatalog });
        const dialog = () => document.getElementById('plugin-intro-modal');
        const button = (label) => [...dialog().querySelectorAll('button')].find(b => b.textContent === label);
        return {
            appState, manager, controller, announcement, notices, loaded, dialog, button,
            seen: () => appState.get().settings.pluginAnnouncementsSeen,
            ns: () => getPluginNamespace(appState.get(), SAMPLE)
        };
    }

    const addLabel = () => getLabel('taskOptions.pluginAnnounceAdd', { vars: { name: getLabel('plugin.sampleButtonName') } });
    const notNowLabel = () => getLabel('taskOptions.pluginAnnounceDismiss');

    // === DEFAULT TASK BUTTON (Dec 2026: the timer, once added, is a default) ===

    const defaultCatalog = (defaultButton) => ({ catalog: [{ ...getCatalogEntry(SAMPLE, { devHost: true }), defaultButton }], devHost: true });

    await test('catalog: Task Timer is one of the default task buttons once added', () => {
        if (getCatalogEntry('taskTimer')?.defaultButton !== true) throw new Error('Task Timer should be a default button');
        if (getCatalogEntry(SAMPLE, { devHost: true })?.defaultButton === true) throw new Error('the sample plugin should not be one');
    });

    await test('Default shows an added default-button plugin in the routine again, once', async () => {
        const world = createWorld();
        world.controller._catalogOptions = defaultCatalog(true);
        if (await world.controller.addPlugin(SAMPLE, 'routine-a') !== PLUGIN_RESULT.OK) throw new Error('add failed');
        await world.controller.setShownInRoutine(SAMPLE, 'routine-a', false);
        if (world.ns().enabledRoutineIds.includes('routine-a')) throw new Error('precondition: hidden');
        if (world.controller.listPlugins('routine-a')[0].defaultButton !== true) throw new Error('listPlugins should say it is a default button');
        if (await world.controller.applyDefaultButtons('routine-a') !== true) throw new Error('Default should report a change');
        if (!world.ns().enabledRoutineIds.includes('routine-a')) throw new Error('Default should show it in the routine');
        if (await world.controller.applyDefaultButtons('routine-a') !== false) throw new Error('a second Default changes nothing');
    });

    await test('Default hides an added plugin that is not a default button', async () => {
        const world = createWorld();
        world.controller._catalogOptions = defaultCatalog(false);
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        if (!world.ns().enabledRoutineIds.includes('routine-a')) throw new Error('precondition: shown');
        await world.controller.applyDefaultButtons('routine-a');
        if (world.ns().enabledRoutineIds.includes('routine-a')) throw new Error('not a default button: Default hides it');
    });

    await test('after Remove, a plugin is no longer a default: Default leaves it out', async () => {
        const world = createWorld();
        world.controller._catalogOptions = defaultCatalog(true);
        await world.controller.addPlugin(SAMPLE, 'routine-b');
        await world.controller.removePlugin(SAMPLE);
        if (await world.controller.applyDefaultButtons('routine-a') !== false) throw new Error('a removed plugin should not change');
        const ns = world.ns();
        if (ns.requestedEnabled !== false || ns.enabledRoutineIds.includes('routine-a')) throw new Error(`a removed plugin came back: ${JSON.stringify(ns)}`);
    });

    await test('a routine made after the plugin is added shows it; a restored one and another tab\'s do not', async () => {
        const world = createWorld();
        world.controller._catalogOptions = defaultCatalog(true);
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        world.controller.watchNewRoutines();
        const addRoutine = (id, createdAt, meta) => world.appState.update(state => {
            state.data.routine[id] = { id, title: id, cycleCount: 0, createdAt, tasks: [] };
        }, true, meta);
        await addRoutine('routine-new', Date.now());
        await waitFor(() => world.ns().enabledRoutineIds.includes('routine-new'), 'the new routine to show the plugin');
        await addRoutine('routine-restored', Date.now() - 10 * LIMITS.NEW_ROUTINE_MAX_AGE_MS);
        await addRoutine('routine-other-tab', Date.now(), { external: true });
        await tick(); await tick();
        const shown = world.ns().enabledRoutineIds;
        if (shown.includes('routine-restored')) throw new Error('a restored routine (old createdAt) should not change where the plugin shows');
        if (shown.includes('routine-other-tab')) throw new Error('another tab\'s routine is that tab\'s to decide');
        world.controller.destroy();
        if (world.appState.listenerCount('pluginController.newRoutines') !== 0) throw new Error('destroy() should unsubscribe');
    });

    await test('after Remove, a new routine does not get the plugin', async () => {
        const world = createWorld();
        world.controller._catalogOptions = defaultCatalog(true);
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        await world.controller.removePlugin(SAMPLE);
        world.controller.watchNewRoutines();
        await world.appState.update(state => {
            state.data.routine['routine-late'] = { id: 'routine-late', title: 'Late', cycleCount: 0, createdAt: Date.now(), tasks: [] };
        }, true);
        await tick(); await tick();
        if (world.ns().enabledRoutineIds.includes('routine-late')) throw new Error('a removed plugin is no longer a default');
        world.controller.destroy();
    });

    await test('Customize Task Buttons: Default turns the default-button plugin back on', async () => {
        const world = createWorld();
        world.controller._catalogOptions = defaultCatalog(true);
        await world.controller.addPlugin(SAMPLE, 'routine-a');
        await world.controller.setShownInRoutine(SAMPLE, 'routine-a', false);
        const { modal } = await openCustomizer(world);
        const toggle = () => modal.querySelector(`[data-plugin-toggle="${SAMPLE}"]`);
        if (!toggle() || toggle().checked) throw new Error('precondition: the row shows it hidden');
        modal.querySelector(`#${DOM_IDS.RESET_TASK_OPTIONS_BTN}`).click();
        await waitFor(() => toggle()?.checked === true, 'the plugin row to come back on');
        if (!world.ns().enabledRoutineIds.includes('routine-a')) throw new Error('stored: shown in the routine');
    });

    await test('catalog: Task Timer is announced from a day that has already come', () => {
        const timer = FIRST_PARTY_PLUGINS.find(entry => entry.id === 'taskTimer');
        const since = timer.announce && timer.announce.since;
        if (typeof since !== 'number' || !Number.isFinite(since)) throw new Error(`announce.since: ${since}`);
        // A day still to come would make every document "older": a brand-new user would be told the timer is new.
        if (since > Date.now()) throw new Error('announce.since is in the future');
    });

    await test('announcement rule: a returning user who never added the plugin, once', () => {
        const due = (doc) => findPluginToAnnounce(doc, announcedCatalog);
        if (due(returningDocument())?.id !== SAMPLE) throw new Error('a returning user was not offered it');
        if (due(null) !== null) throw new Error('first run: there is no document yet');
        if (due(returningDocument(doc => { doc.metadata.createdAt = SINCE + DAY; })) !== null) throw new Error('someone who started after it shipped was told it is new');
        if (due(returningDocument(doc => { doc.metadata.createdAt = SINCE; })) !== null) throw new Error('someone who started the day it shipped was told it is new');
        if (due(returningDocument(doc => { delete doc.metadata.createdAt; }))?.id !== SAMPLE) throw new Error('a document too old to carry a creation time is a returning one');
        if (due(returningDocument(doc => { doc.settings.onboardingCompleted = false; })) !== null) throw new Error('shown during the first run');
        if (due(returningDocument(doc => { doc.settings.onboardingCompleted = false; doc.settings.firstRunWelcomeDismissed = true; }))?.id !== SAMPLE) throw new Error('the welcome being dismissed also ends the first run');
        if (due(returningDocument(doc => { doc.appState.activeRoutineId = null; })) !== null) throw new Error('offered with no routine to add it to');
        if (due(returningDocument(doc => { doc.settings.pluginAnnouncementsSeen = { [SAMPLE]: true }; })) !== null) throw new Error('offered twice');
        if (due(returningDocument(doc => { doc.settings.pluginAnnouncementsSeen = { constructor: true }; }))?.id !== SAMPLE) throw new Error('another key in the seen map hid it');
        // Added once and removed: the namespace is kept, and they know the plugin.
        const removed = returningDocument(doc => { doc.plugins = { [SAMPLE]: { requestedEnabled: false, enabledRoutineIds: [], dataVersion: 1, lastUsedPluginVersion: '1.0.0', data: null } }; });
        if (due(removed) !== null) throw new Error('offered to someone who added it before');
        // Its data arrived in an imported routine file (utils/pluginData.js
        // replaceRoutinePluginData): stored, never added, so still news to them.
        const imported = returningDocument(doc => { doc.plugins = { [SAMPLE]: { requestedEnabled: false, enabledRoutineIds: [], dataVersion: 1, lastUsedPluginVersion: null, data: { cycles: { r: [{ elapsedMs: 5 }] } } } }; });
        if (due(imported)?.id !== SAMPLE) throw new Error('data from an imported file hid the announcement');
        if (findPluginToAnnounce(returningDocument(), [sampleEntry]) !== null) throw new Error('a plugin without `announce` was offered');
        // Several due: the newest one.
        const older = { ...sampleEntry, id: 'olderOne', announce: { since: SINCE - DAY } };
        const many = findPluginToAnnounce(returningDocument(doc => { doc.metadata.createdAt = SINCE - 60 * DAY; }), [older, announcedCatalog[0]]);
        if (many?.id !== SAMPLE) throw new Error(`newest first, got ${many?.id}`);
    });

    await test('controller.previewIntro: the slides of a plugin that is not added, with nothing started or stored', async () => {
        const world = createAnnounceWorld();
        const intro = await world.controller.previewIntro(SAMPLE);
        if (!intro || intro.pluginId !== SAMPLE || intro.slides.length !== 2) throw new Error(`got ${JSON.stringify(intro)}`);
        if (world.loaded.includes('basicPluginSystem')) throw new Error('the plugin system was loaded for a preview');
        if (world.controller.isActive(SAMPLE) || world.ns() || getPluginIntro(SAMPLE)) throw new Error('a preview started, stored or registered something');
        if (await world.controller.previewIntro('notInTheCatalog') !== null) throw new Error('an unknown plugin has no preview');
        const plain = createAnnounceWorld({ describes: false });
        if (await plain.controller.previewIntro(SAMPLE) !== null) throw new Error('a plugin without describeIntro has no preview');
    });

    await test('Task Timer describes its introduction before it is added, in the open routine\'s mode', () => {
        const doc = createDocument();
        const intro = taskTimerPlugin.describeIntro(() => doc);
        if (!intro || intro.slides.length !== 4) throw new Error('four slides expected');
        for (const slide of intro.slides) {
            if (!(slide.render() instanceof HTMLElement)) throw new Error('a slide did not draw');
        }
        const title = () => intro.slides[2].titleKey();
        if (title() !== 'plugin.taskTimerIntroCycleTitle') throw new Error(`cycle mode: ${title()}`);
        doc.data.routine['routine-a'].deleteCheckedTasks = true;
        if (title() !== 'plugin.taskTimerIntroTodoTitle') throw new Error(`To-Do mode: ${title()}`);
    });

    await test('intro dialog as an offer: Add on every slide, Not now, no Got it, and a click outside does not answer', async () => {
        const world = createAnnounceWorld();
        const intro = await world.controller.previewIntro(SAMPLE);
        const offer = { kickerKey: 'taskOptions.pluginAnnounceKicker', acceptKey: 'taskOptions.pluginAnnounceAdd', dismissKey: 'taskOptions.pluginAnnounceDismiss' };
        const open = () => pluginIntroDialog.open(intro, { nameKey: 'plugin.sampleButtonName', icon: 'star' }, { offer });

        let closed = open();
        const dialog = world.dialog();
        if (dialog.querySelector('.plugin-intro-kicker').textContent !== getLabel('taskOptions.pluginAnnounceKicker')) throw new Error('kicker');
        const [back, next] = dialog.querySelectorAll('.plugin-intro-actions .btn');
        const add = world.button(addLabel());
        if (!add || !add.classList.contains('btn-primary')) throw new Error('Add should be the primary button');
        if (next.classList.contains('btn-primary')) throw new Error('two primary buttons');
        if (!world.button(notNowLabel())?.classList.contains('close-bar')) throw new Error('the Close bar should read Not now');
        if (document.activeElement !== next) throw new Error('focus should start on Next, so Enter does not add');
        dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        if (!world.dialog()) throw new Error('a click outside closed an offer');
        next.focus();
        next.click();
        if (!next.classList.contains('hidden') || back.classList.contains('hidden')) throw new Error('last slide: Back, and no Got it');
        if (document.activeElement !== add) throw new Error('focus left the dialog when Next went away');
        add.click();
        if (await closed !== true) throw new Error('Add should resolve true');
        if (pluginIntroDialog._handlers.length !== 0) throw new Error('listeners left behind');

        closed = open();
        world.button(notNowLabel()).click();
        if (await closed !== false) throw new Error('Not now should resolve false');
        closed = open();
        world.dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
        if (await closed !== false) throw new Error('Escape should resolve false');

        // Without an offer it is the introduction it always was.
        closed = pluginIntroDialog.open(intro, { nameKey: 'plugin.sampleButtonName', icon: 'star' });
        if (world.button(addLabel()) || !world.button(getLabel('button.close'))) throw new Error('offer parts leaked into the plain introduction');
        world.dialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
        if (await closed !== false || world.dialog()) throw new Error('a click outside should still close the plain introduction');
    });

    await test('announcement: Add turns the plugin on in the open routine and is never offered again', async () => {
        const world = createAnnounceWorld();
        const shown = world.announcement.announce();
        await waitFor(() => world.dialog(), 'the announcement');
        if (world.seen()?.[SAMPLE] !== true) throw new Error('not remembered before it opened');
        world.button(addLabel()).click();
        if (await shown !== true) throw new Error('announce() should report it showed');
        const ns = world.ns();
        if (!ns || ns.requestedEnabled !== true || !ns.enabledRoutineIds.includes('routine-a')) throw new Error(`not added: ${JSON.stringify(ns)}`);
        if (!world.controller.isActive(SAMPLE)) throw new Error('not running');
        if (world.appState.get().settings.pluginIntrosSeen?.[SAMPLE] !== true) throw new Error('the introduction they just read would show again');
        if (!world.notices.some(n => n.message === getLabel('notify.pluginAdded', { vars: { name: getLabel('plugin.sampleButtonName') } }))) throw new Error('no "added" notification');
        if (await world.announcement.announce() !== false || world.dialog()) throw new Error('offered a second time');
    });

    await test('announcement: Not now adds nothing, says where to find it, and is never offered again', async () => {
        const world = createAnnounceWorld();
        const shown = world.announcement.announce();
        await waitFor(() => world.dialog(), 'the announcement');
        world.button(notNowLabel()).click();
        await shown;
        if (world.ns()) throw new Error('Not now added the plugin');
        const later = getLabel('notify.pluginAnnounceLater', { vars: { name: getLabel('plugin.sampleButtonName') } });
        if (world.notices.length !== 1 || world.notices[0].message !== later) throw new Error(`notices: ${JSON.stringify(world.notices)}`);
        if (world.appState.get().settings.pluginIntrosSeen) throw new Error('the introduction should still show if they add it later');
        if (await world.announcement.announce() !== false || world.dialog()) throw new Error('offered a second time');
    });

    await test('announcement: waits for another launch when something else is open, or nothing can be shown', async () => {
        const world = createAnnounceWorld();
        const other = document.createElement('dialog');
        other.className = 'plugin-announcement-test-dialog';
        document.body.appendChild(other);
        other.showModal();
        if (await world.announcement.announce() !== false || world.dialog()) throw new Error('opened on top of another dialog');
        if (world.seen()) throw new Error('used up without being shown');
        other.close();
        other.remove();

        // One of the app's own modals (modalManager.isModalOpen), not a <dialog>.
        setPluginAnnouncementDependencies({ isModalOpen: () => true });
        if (await world.announcement.announce() !== false || world.seen()) throw new Error('opened over one of the app\'s modals');
        setPluginAnnouncementDependencies({ isModalOpen: null });

        // Nothing was used up: with the way clear it is shown.
        const shown = world.announcement.announce();
        await waitFor(() => world.dialog(), 'the announcement once the way is clear');
        world.button(notNowLabel()).click();
        if (await shown !== true) throw new Error('not shown once nothing was in the way');

        // A plugin that cannot describe itself: nothing to show, nothing used up.
        const plain = createAnnounceWorld({ describes: false });
        if (await plain.announcement.announce() !== false || plain.dialog() || plain.seen()) throw new Error('a plugin with no introduction was announced');

        // A new user: nothing is even loaded.
        const fresh = createAnnounceWorld({ document: returningDocument(doc => { doc.metadata.createdAt = SINCE + DAY; }) });
        if (await fresh.announcement.announce() !== false || fresh.loaded.length !== 0) throw new Error('a new user was offered it');
    });

    await test('announcement: looks a moment after the app is ready, and destroy() cancels the wait and closes it', async () => {
        const world = createAnnounceWorld();
        const hooks = [];
        setPluginAnnouncementDependencies({ appInit: { addHook: (name, fn) => hooks.push({ name, fn }), isAppReady: () => false } });
        world.announcement.init();
        if (hooks.length !== 1 || hooks[0].name !== 'afterApp') throw new Error(`hooks: ${JSON.stringify(hooks.map(h => h.name))}`);
        if (world.announcement._timer !== null) throw new Error('scheduled before the app was ready');
        hooks[0].fn();
        if (world.announcement._timer === null) throw new Error('afterApp did not schedule the look');
        world.announcement.destroy();
        if (world.announcement._timer !== null) throw new Error('destroy() left the wait running');
        await new Promise(resolve => setTimeout(resolve, 30));
        if (world.dialog() || world.seen()) throw new Error('it was shown after destroy()');

        const shown = world.announcement.announce();
        await waitFor(() => world.dialog(), 'the announcement');
        world.announcement.destroy();
        await shown;
        if (world.dialog()) throw new Error('destroy() left the announcement open');
    });

    await test('manifest: the announcement is loaded with the app and declares what it reads', () => {
        const manifest = MODULE_MANIFESTS.pluginAnnouncement;
        if (!manifest || manifest.deferred === true) throw new Error('it has to be loaded at boot to look at launch');
        if (manifest.optional !== true) throw new Error('a failure here must not cost the boot');
        if (!manifest.after.includes('pluginController')) throw new Error('needs the controller first');
        for (const dep of ['appInit', 'pluginController', 'isModalOpen']) {
            if (!manifest.optionalDeps.includes(dep)) throw new Error(`undeclared: ${dep}`);
        }
    });

    // === SUMMARY ===
    const percentage = Math.round((passed / total) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed}/${total} tests passed (${percentage}%)</h3>`;
    resultsDiv.innerHTML += passed === total
        ? '<div class="result pass">✅ All tests passed!</div>'
        : '<div class="result fail">⚠️ Some tests failed</div>';

    // Leave the shared registry as other suites expect to find it.
    clearTaskOptions();

    return { passed, total };
}
