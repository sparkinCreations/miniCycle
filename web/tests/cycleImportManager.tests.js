/**
 * CycleImportManager Tests
 * Tests for modules/ui/cycleImportManager.js
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

import { getLabel } from '../modules/labels/labelResolver.js';

export async function runCycleImportManagerTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/ui/cycleImportManager.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>CycleImportManager Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('setCycleImportManagerDependencies is exported as a function', () => {
        if (typeof mod.setCycleImportManagerDependencies !== 'function') throw new Error('Missing export');
    });

    await test('setupImportButtons is exported as a function', () => {
        if (typeof mod.setupImportButtons !== 'function') throw new Error('Missing export');
    });

    await test('setupDragDropImport is exported as a function', () => {
        if (typeof mod.setupDragDropImport !== 'function') throw new Error('Missing export');
    });

    await test('processImportedData is exported as a function', () => {
        if (typeof mod.processImportedData !== 'function') throw new Error('Missing export');
    });

    await test('initCycleImportManager is exported as a function', () => {
        if (typeof mod.initCycleImportManager !== 'function') throw new Error('Missing export');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ DI Setup</h4>';

    await test('setCycleImportManagerDependencies accepts an object without throwing', () => {
        mod.setCycleImportManagerDependencies({});
    });

    await test('setCycleImportManagerDependencies accepts mock dependencies', () => {
        mod.setCycleImportManagerDependencies({
            AppState: { get: () => ({ settings: {}, data: { routine: {} } }), update: () => {} },
            showNotification: () => {},
            safeAddEventListener: () => {}
        });
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('setCycleImportManagerDependencies handles null gracefully', () => {
        try {
            mod.setCycleImportManagerDependencies(null);
        } catch (e) {
            // Acceptable to throw on null — should not crash the module
        }
    });

    await test('processImportedData rejects invalid JSON with an error notification', async () => {
        let notified = null;
        mod.setCycleImportManagerDependencies({
            AppState: { get: () => ({ settings: {}, data: { routine: {} } }), update: () => {} },
            showNotification: (msg, type) => { notified = { msg, type }; },
            safeAddEventListener: () => {}
        });

        await mod.processImportedData('not valid json {{{');

        // Invalid JSON is rejected by surfacing an error notification and returning — it
        // must NOT be silently swallowed. The old test accepted BOTH throw and no-throw,
        // so it asserted nothing about the actual rejection behavior.
        if (!notified) {
            throw new Error('invalid JSON should surface a notification, not be swallowed');
        }
        if (notified.type !== 'error') {
            throw new Error(`invalid JSON should notify with type "error", got "${notified.type}"`);
        }
    });

    // Dec 2026: one plain message for any file that is not a routine, and a
    // pointer to Restore when the file is a whole backup (the likeliest mix-up).
    for (const [label, body, expected] of [
        ['a file that is not JSON', 'not valid json {{{', "isn't a miniCycle routine file"],
        ['unrelated JSON', JSON.stringify({ hello: 'world' }), "isn't a miniCycle routine file"],
        ['JSON null (used to throw reading .name)', 'null', "isn't a miniCycle routine file"],
        ['a Settings backup', JSON.stringify({ schemaVersion: '2.6', miniCycleData: '{}' }), 'Restore All Routines'],
        ['a rescue-screen backup', JSON.stringify({ type: 'miniCycle-backup', keys: { miniCycleData: '{}' } }), 'Restore All Routines']
    ]) {
        await test(`processImportedData refuses ${label} with a plain error`, async () => {
            const notes = [];
            let wrote = false;
            mod.setCycleImportManagerDependencies({
                AppState: { get: () => ({ settings: {}, data: { routine: {} } }), update: () => { wrote = true; } },
                showNotification: (msg, type) => { notes.push({ msg: String(msg), type }); },
                safeAddEventListener: () => {}
            });
            await mod.processImportedData(body);
            if (notes.length !== 1) throw new Error(`expected one notification, got ${JSON.stringify(notes)}`);
            if (!notes[0].msg.includes(expected)) throw new Error(`expected "${expected}", got "${notes[0].msg}"`);
            if (notes[0].type !== 'error') throw new Error(`expected type "error", got "${notes[0].type}"`);
            if (wrote) throw new Error('state was written for a refused file');
        });
    }

    await test('isBackupFile tells a backup from a single routine', () => {
        const yes = [{ schemaVersion: '2.6', miniCycleData: '{}' }, { type: 'miniCycle-backup', keys: {} }];
        const no = [null, 'x', 5, [], { name: 'Morning', title: 'Morning', tasks: [] }, { miniCycleData: {} }];
        yes.forEach((d) => { if (!mod.isBackupFile(d)) throw new Error(`should be a backup: ${JSON.stringify(d)}`); });
        no.forEach((d) => { if (mod.isBackupFile(d)) throw new Error(`should not be a backup: ${JSON.stringify(d)}`); });
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🧪 Behavioral: end-to-end import</h4>';

    // The import path resolves getUniqueCycleName + storage utils via the
    // facade-style dynamic import in initCycleImportManager() — required
    // before processImportedData can complete an import.
    await mod.initCycleImportManager();

    // Drive processImportedData with a real file payload against an in-memory
    // AppState and return the resulting state + notifications. loadMiniCycle
    // MUST be mocked — without it the import falls back to location.reload().
    // mode: 'progress' preserves completed/dueDate; omitting showChoiceModal
    // defaults to 'template' (which resets them by design).
    async function runImport(fileObj, { mode = 'progress', seedCycles = {}, sameName = null, confirm = true, backup = () => true } = {}) {
        const state = {
            schemaVersion: '2.6',
            metadata: { createdAt: 1, lastModified: 1, totalRoutinesCreated: 0 },
            settings: {},
            data: { routine: seedCycles },
            appState: { activeRoutineId: null },
            userProgress: {}
        };
        const notifications = [];
        const backups = [];
        const confirms = [];
        const choicesSeen = [];
        mod.setCycleImportManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); },
                reload: () => {}
            },
            showNotification: (msg, type) => notifications.push({ msg, type }),
            safeAddEventListener: () => {},
            loadMiniCycle: () => {},
            showLoader: () => {},
            hideLoader: () => {},
            // Always pass a choice-modal mock: DI setters MERGE, so omitting it
            // would leave a previous test's mock (and its mode) active.
            // The import-mode question, then (for a name the user already has)
            // keep-both-or-replace: `sameName` answers that one; null keeps the
            // old tests' behaviour (the mode value is not 'replace': keep both).
            showChoiceModal: ({ choices, callback }) => {
                const isNameQuestion = choices.some(c => c.value === 'replace');
                if (isNameQuestion) { choicesSeen.push(choices); callback(sameName === null ? 'keep' : sameName === 'cancel' ? null : sameName); }
                else callback(mode);
            },
            showConfirmationModal: ({ destructive, callback }) => { confirms.push({ destructive }); callback(confirm); },
            BackupManager: () => ({ createManualBackup: async (name) => { backups.push(name); const r = backup(); if (r instanceof Error) throw r; return r; } })
        });
        await mod.processImportedData(JSON.stringify(fileObj));
        return { state, notifications, backups, confirms, choicesSeen };
    }

    function importedCycle(state) {
        const key = state.appState.activeRoutineId;
        if (!key || !state.data.routine[key]) throw new Error('import did not create/activate a cycle');
        return state.data.routine[key];
    }

    await test('round-trip: text, completed, dueDate, priority survive a progress-mode import', async () => {
        const { state } = await runImport({
            name: 'RT Routine',
            tasks: [{ id: 't1', text: 'Task A', completed: true, dueDate: '2026-01-15', priority: 'high' }]
        });
        const cycle = importedCycle(state);
        const t = cycle.tasks[0];
        if (t.text !== 'Task A') throw new Error(`text lost: ${t.text}`);
        if (t.completed !== true) throw new Error('completed flag lost');
        if (t.dueDate !== '2026-01-15') throw new Error(`dueDate lost: ${t.dueDate}`);
        if (t.priority !== 'high') throw new Error(`priority lost: ${t.priority}`);
        if (t.id !== 't1') throw new Error('valid id should round-trip');
    });

    await test('REGRESSION: an older file listing each recurring task twice imports each once, named', async () => {
        // The shape of a Baked Ziti file from Aug 2026 (Dec 2026 report): each
        // recurring task is on the task itself AND in recurringTemplates under an
        // id of its own, named in `taskText`. Both copies came in; the second
        // showed as "Untitled Task".
        const weekly = (hour) => ({ frequency: 'weekly', indefinitely: true, repeatCount: 0, weekdays: ['Sat'],
            time: { hour, minute: 0, meridiem: 'AM' }, weekly: { days: ['Sat'] } });
        const pantry = '🧺 Check pantry for ziti, sauce, ricotta, mozzarella, Parmesan, and seasonings';
        const buy = '🛒 Buy any missing baked-ziti ingredients';
        const { state } = await runImport({
            name: 'Baked_Ziti', title: 'Baked Ziti',
            tasks: [
                { id: 'task-19b2fc2f945c', text: pantry, completed: false, recurring: true, recurringSettings: weekly(10) },
                { id: 'task-f079d01a20a7', text: buy, completed: false, recurring: true, recurringSettings: weekly(11) },
                { id: 'task-de7f88915c17', text: '🔥 Preheat oven to 375°F', completed: false, recurring: false, recurringSettings: {} }
            ],
            recurringTemplates: {
                'template-e27e92f19fc7': { taskText: pantry, recurringSettings: weekly(10) },
                'template-0061b08008ea': { taskText: buy, recurringSettings: weekly(11) }
            }
        }, { mode: 'template' });
        const templates = Object.values(importedCycle(state).recurringTemplates);
        const names = templates.map(t => t.text).sort();
        if (templates.length !== 2) throw new Error(`expected 2 recurring tasks, got ${templates.length}: ${JSON.stringify(names)}`);
        if (names.some(n => n === getLabel('noun.untitledTask'))) throw new Error('an "Untitled Task" copy came in');
        if (names.join('|') !== [buy, pantry].sort().join('|')) throw new Error(`names: ${JSON.stringify(names)}`);
    });

    await test('a template whose task is not in the file still comes in, named from taskText', async () => {
        const { state } = await runImport({
            name: 'Orphan names', tasks: [{ id: 'a', text: 'Plain', completed: false }],
            recurringTemplates: { 'template-x': { taskText: 'Water the plants', recurringSettings: { frequency: 'daily', indefinitely: true } } }
        }, { mode: 'template' });
        const templates = Object.values(importedCycle(state).recurringTemplates);
        if (templates.length !== 1 || templates[0].text !== 'Water the plants') throw new Error(JSON.stringify(templates.map(t => t.text)));
    });

    // ── Same name: keep both, or replace (Dec 2026) ─────────────────────────
    const seedMorning = () => ({
        'routine-old': { id: 'routine-old', title: 'Morning', tasks: [{ id: 'old-1', text: 'Old step', completed: false }], cycleCount: 7, createdAt: 100, history: { events: [{ id: 'e1' }], maxEvents: 100 } },
        'routine-other': { id: 'routine-other', title: 'Evening', tasks: [], cycleCount: 2, createdAt: 200 }
    });
    const morningFile = { name: 'Morning', title: 'Morning', tasks: [{ id: 'new-1', text: 'New step', completed: false }], cycleCount: 3 };

    await test('same name: Replace writes over that routine in place, after a backup, and keeps the others', async () => {
        const { state, notifications, backups, confirms } = await runImport(morningFile, { seedCycles: seedMorning(), sameName: 'replace' });
        const routines = state.data.routine;
        if (Object.keys(routines).join(',') !== 'routine-old,routine-other') throw new Error(`routines: ${Object.keys(routines)} — the replace should keep its key and place`);
        const replaced = routines['routine-old'];
        if (replaced.id !== 'routine-old' || replaced.title !== 'Morning') throw new Error(`identity: ${replaced.id} / ${replaced.title}`);
        if (replaced.tasks.map(t => t.text).join() !== 'New step') throw new Error(`tasks: ${replaced.tasks.map(t => t.text)}`);
        if (replaced.cycleCount !== 3) throw new Error(`progress should be the file's: ${replaced.cycleCount}`);
        if (state.appState.activeRoutineId !== 'routine-old') throw new Error('the replaced routine should be open');
        if (routines['routine-other'].cycleCount !== 2) throw new Error('another routine changed');
        if (state.metadata.totalRoutinesCreated !== 0) throw new Error('a replace is not a new routine');
        if (confirms.length !== 1 || confirms[0].destructive !== true) throw new Error('should confirm, as a destructive action');
        if (backups.length !== 1 || !backups[0].includes('Morning')) throw new Error(`backup first: ${JSON.stringify(backups)}`);
        // The notice follows the in-place redraw (a short delay in processImportedData).
        await new Promise(resolve => setTimeout(resolve, 600));
        if (!notifications.some(n => /replaced/i.test(n.msg))) throw new Error(`notice: ${JSON.stringify(notifications)}`);
    });

    // ── Task Timer's times in a routine file (Jan 2027) ──────────────────────
    // A file that carries history carries what plugins recorded for the routine
    // (utils/mcycPayload.js); the import files it under the routine's new id, in
    // the same write as the routine (utils/pluginData.js replaceRoutinePluginData).
    // Built with the real model and the real file builder, so the test fails if
    // either side stops agreeing on the shape.
    async function timedRoutineFile() {
        const { buildMcycPayload } = await import('../modules/utils/mcycPayload.js');
        const model = await import('../modules/other/taskTimerModel.js');
        const data = model.ensureTimerData({});
        model.startTask(data, { routineId: 'routine-src', taskId: 't1', text: 'Stretch', now: 1000 });
        model.finishCycle(data, { routineId: 'routine-src', now: 61000, reason: model.END_REASON.CYCLE_COMPLETED, cycleNumber: 1 });
        model.startTask(data, { routineId: 'routine-src', taskId: 't1', text: 'Stretch', now: 100000 });
        model.pauseTask(data, { now: 130000 });
        model.stopRoutine(data, { now: 130000 });
        const source = {
            data: { routine: { 'routine-src': { id: 'routine-src', title: 'Timed', cycleCount: 1, tasks: [{ id: 't1', text: 'Stretch', completed: false }], history: { events: [], maxEvents: 100 } } } },
            plugins: { taskTimer: { requestedEnabled: true, enabledRoutineIds: ['routine-src'], lastUsedPluginVersion: '1.1.0', dataVersion: 1, data } }
        };
        const file = buildMcycPayload('routine-src', source.data.routine['routine-src'], { includeHistory: true, state: source });
        return { file: JSON.parse(JSON.stringify(file)), model };
    }

    await test('times: a downloaded routine imported with progress brings its times, under its new id', async () => {
        const { file, model } = await timedRoutineFile();
        if (!file.plugins) throw new Error('the download carries no plugin data');
        const { state } = await runImport(file);
        const id = state.appState.activeRoutineId;
        if (id === 'routine-src') throw new Error('an import generates a fresh id');
        const ns = state.plugins && state.plugins.taskTimer;
        if (!ns) throw new Error('no timer data was filed');
        if (ns.requestedEnabled !== false) throw new Error('an import must not add the plugin');
        const cycles = model.listCycles(ns.data, id);
        if (cycles.length !== 1 || cycles[0].elapsedMs !== 60000 || cycles[0].cycleNumber !== 1) throw new Error(`finished cycles: ${JSON.stringify(cycles)}`);
        if (model.getCycleElapsed(ns.data, id, 999999) !== 30000) throw new Error(`cycle in progress: ${model.getCycleElapsed(ns.data, id, 999999)}`);
        if (model.getTaskElapsed(ns.data, id, 't1', 999999) !== 30000) throw new Error('the task\'s time did not follow its id');
        if (JSON.stringify(ns.data).includes('routine-src')) throw new Error('the old routine id is still in the data');
        if (ns.data.running !== null && ns.data.running !== undefined) throw new Error('a file must never start a timer');
    });

    await test('times: an import as a template brings none, and a file without them imports as before', async () => {
        const { file } = await timedRoutineFile();
        const asTemplate = await runImport(file, { mode: 'template' });
        if ('plugins' in asTemplate.state) throw new Error('a template import filed times');
        delete file.plugins;
        const plain = await runImport(file);
        if ('plugins' in plain.state) throw new Error('a file without plugin data created a section');
        await new Promise(resolve => setTimeout(resolve, 600));
        if (plain.notifications.some(n => n.type === 'warning')) throw new Error(`a warning for nothing: ${JSON.stringify(plain.notifications)}`);
    });

    await test('times: a Replace drops the old routine\'s times and files the file\'s in their place', async () => {
        const { file, model } = await timedRoutineFile();
        file.name = 'Morning';
        file.title = 'Morning';
        const old = model.ensureTimerData({});
        model.startTask(old, { routineId: 'routine-old', taskId: 'old-1', text: 'Old', now: 5000 });
        model.finishCycle(old, { routineId: 'routine-old', now: 905000, reason: model.END_REASON.CYCLE_COMPLETED, cycleNumber: 7 });
        model.startTask(old, { routineId: 'routine-other', taskId: 'o-1', text: 'Other', now: 5000 });
        model.stopRoutine(old, { now: 15000 });
        // runImport builds its own state, so the timer data rides in on the seed:
        // a getter on the routines map would be wrong; patch the state after boot.
        const seeded = seedMorning();
        const realUpdate = [];
        const { state } = await (async () => {
            const result = await runImport(file, { seedCycles: seeded, sameName: 'cancel' });   // builds the state, changes nothing
            result.state.plugins = { taskTimer: { requestedEnabled: true, enabledRoutineIds: ['routine-old'], lastUsedPluginVersion: '1.1.0', dataVersion: 1, data: old } };
            realUpdate.push(result.state);
            return result;
        })();
        // Same state object, now with plugin data, through the Replace path.
        mod.setCycleImportManagerDependencies({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); }, reload: () => {} },
            showChoiceModal: ({ choices, callback }) => callback(choices.some(c => c.value === 'replace') ? 'replace' : 'progress')
        });
        await mod.processImportedData(JSON.stringify(file));
        const data = state.plugins.taskTimer.data;
        const cycles = model.listCycles(data, 'routine-old');
        if (cycles.length !== 1 || cycles[0].cycleNumber !== 1 || cycles[0].elapsedMs !== 60000) throw new Error(`the replaced routine's cycles: ${JSON.stringify(cycles)}`);
        if (!model.hasOpenTiming(data, 'routine-other')) throw new Error('another routine\'s times went');
        if (state.plugins.taskTimer.requestedEnabled !== true) throw new Error('the plugin was turned off');
    });

    await test('times: a file whose plugin data cannot be taken still imports the routine, and says so', async () => {
        const { file } = await timedRoutineFile();
        file.plugins.taskTimer.dataVersion = 99;
        const { state, notifications } = await runImport(file);
        if (importedCycle(state).tasks.length !== 1) throw new Error('the routine did not import');
        if ('plugins' in state) throw new Error('data from a newer version was filed');
        await new Promise(resolve => setTimeout(resolve, 600));
        const warned = notifications.filter(n => n.type === 'warning');
        if (warned.length !== 1 || !/left out/i.test(warned[0].msg)) throw new Error(`notice: ${JSON.stringify(notifications)}`);
    });

    await test('same name: Keep both imports a numbered copy, as before, and offers the numbered name', async () => {
        const { state, choicesSeen, backups } = await runImport(morningFile, { seedCycles: seedMorning(), sameName: 'keep' });
        const titles = Object.values(state.data.routine).map(r => r.title).sort();
        if (titles.join('|') !== 'Evening|Morning|Morning (2)') throw new Error(`titles: ${titles}`);
        if (state.data.routine['routine-old'].tasks[0].text !== 'Old step') throw new Error('the existing routine changed');
        if (!choicesSeen[0].find(c => c.value === 'keep').description.includes('Morning (2)')) throw new Error('Keep both should say the name it will get');
        if (backups.length !== 0) throw new Error('no backup is needed to keep both');
    });

    for (const [why, opts] of [
        ['cancelled at the name question', { sameName: 'cancel' }],
        ['the replace not confirmed', { sameName: 'replace', confirm: false }],
        ['the backup failing', { sameName: 'replace', backup: () => new Error('quota') }]
    ]) {
        await test(`same name: nothing changes with ${why}`, async () => {
            const seed = seedMorning();
            const before = JSON.stringify(seed);
            const { state, notifications } = await runImport(morningFile, { seedCycles: seed, ...opts });
            if (JSON.stringify(state.data.routine) !== before) throw new Error('the routines changed');
            if (why.startsWith('the backup') && !notifications.some(n => n.type === 'error')) throw new Error('the failed backup should be reported');
        });
    }

    await test('no routine of that name: no extra question', async () => {
        const { choicesSeen, state } = await runImport({ name: 'Brand new', tasks: [{ id: 'x', text: 'X' }] }, { seedCycles: seedMorning(), sameName: 'replace' });
        if (choicesSeen.length !== 0) throw new Error('asked about a name nobody has');
        if (Object.keys(state.data.routine).length !== 3) throw new Error('should import alongside');
    });

    await test('template mode (default) resets completed and dueDate', async () => {
        const { state } = await runImport({
            name: 'Tmpl Routine',
            tasks: [{ id: 't1', text: 'Task A', completed: true, dueDate: '2026-01-15' }]
        }, { mode: 'template' });
        const t = importedCycle(state).tasks[0];
        if (t.completed !== false) throw new Error('template mode must reset completed');
        if (t.dueDate !== null) throw new Error('template mode must reset dueDate');
    });

    await test('hostile task id is regenerated; selector for it does not throw', async () => {
        const { state } = await runImport({
            name: 'Hostile Ids',
            tasks: [{ id: 'ok_id-1.a', text: 'keep' }, { id: 'bad"id]\'', text: 'regen' }]
        });
        const [keep, regen] = importedCycle(state).tasks;
        if (keep.id !== 'ok_id-1.a') throw new Error('safe id should be kept');
        if (regen.id.includes('"') || regen.id.includes(']')) throw new Error('hostile id not regenerated');
        if (!/^task-\d+-1$/.test(regen.id)) throw new Error(`unexpected regenerated id: ${regen.id}`);
        // The original failure mode: a quoted id threw DOMException in querySelector
        document.querySelector(`.task[data-task-id="${CSS.escape(regen.id)}"]`);
    });

    // ── Booby-trapped files: prototype pollution ────────────────────────────
    // Each payload is built from a JSON STRING, as a real file is read: there
    // "__proto__" is an ordinary own key. (An object literal `{ __proto__: x }`
    // would set the prototype instead and test nothing.) Assigning such a key
    // into a plain object (`map[key] = v`) sets that object's prototype — the
    // write reads back fine, serialises to {}, and vanishes on reload — and a
    // recursive merge of it can reach Object.prototype itself.
    const hostile = (json) => JSON.parse(json);
    const notPolluted = () => {
        const probe = {};
        if (probe.polluted !== undefined || probe.isAdmin !== undefined) {
            delete Object.prototype.polluted; delete Object.prototype.isAdmin;
            throw new Error('Object.prototype was polluted by the import');
        }
    };
    const survivesReload = (routine) => JSON.parse(JSON.stringify(routine));

    await test('SECURITY: recurring tasks with ids "__proto__" / "constructor" keep real templates that survive a reload', async () => {
        const { state } = await runImport(hostile(`{
            "name": "Proto Ids",
            "tasks": [
                {"id": "__proto__", "text": "A", "recurring": true, "recurringSettings": {"frequency": "daily"}},
                {"id": "constructor", "text": "B", "recurring": true, "recurringSettings": {"frequency": "daily"}}
            ]
        }`));
        notPolluted();
        const routine = importedCycle(state);
        const ids = routine.tasks.map(t => t.id);
        if (ids.includes('__proto__') || ids.includes('constructor')) throw new Error(`unsafe ids kept: ${ids}`);
        const reloaded = survivesReload(routine);
        for (const id of ids) {
            if (!Object.prototype.hasOwnProperty.call(reloaded.recurringTemplates, id)) {
                throw new Error(`template for ${id} did not survive a save and reload: ${JSON.stringify(Object.keys(reloaded.recurringTemplates))}`);
            }
        }
    });

    await test('SECURITY: "__proto__" keys anywhere in a file cannot pollute Object.prototype or reach the routine', async () => {
        const { state } = await runImport(hostile(`{
            "name": "Proto Everywhere",
            "__proto__": {"polluted": true},
            "tasks": [{"id": "t1", "text": "A", "__proto__": {"isAdmin": true}}],
            "recurringTemplates": {
                "__proto__": {"id": "__proto__", "text": "X", "recurringSettings": {"frequency": "daily"}, "polluted": true},
                "constructor": {"prototype": {"polluted": true}, "recurringSettings": {"frequency": "daily"}}
            },
            "taskOptionButtons": {"__proto__": {"polluted": true}, "rename": true},
            "reminders": {"__proto__": {"polluted": true}, "enabled": true},
            "history": {"events": [{"type": "cycle_completed", "timestamp": 1, "details": {"__proto__": {"polluted": true}, "taskName": "x"}}]}
        }`));
        notPolluted();
        const reloaded = survivesReload(importedCycle(state));
        const text = JSON.stringify(reloaded);
        if (/polluted|isAdmin/.test(text)) throw new Error(`hostile fields reached the stored routine: ${text.slice(0, 300)}`);
        for (const key of Object.keys(reloaded.recurringTemplates || {})) {
            if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new Error(`template stored under unsafe key "${key}"`);
        }
        if (reloaded.tasks[0].text !== 'A') throw new Error('the ordinary task was lost');
    });

    await test('SECURITY: a routine named "__proto__" is stored under a real key that survives a reload', async () => {
        const { state } = await runImport(hostile(`{"name": "__proto__", "tasks": [{"id": "t1", "text": "A"}]}`));
        notPolluted();
        const key = state.appState.activeRoutineId;
        if (!key || key === '__proto__') throw new Error(`stored under ${JSON.stringify(key)}`);
        const reloaded = JSON.parse(JSON.stringify(state.data.routine));
        if (!Object.prototype.hasOwnProperty.call(reloaded, key)) throw new Error('the routine vanished on a save and reload');
    });

    await test('a dueDate with a time keeps the task and its date', async () => {
        const { state } = await runImport({
            name: 'Timestamped Due',
            tasks: [
                { id: 'd1', text: 'timestamped', dueDate: '2025-11-15T17:00:00Z' },
                { id: 'd2', text: 'plain', dueDate: '2025-11-16' }
            ]
        });
        const tasks = importedCycle(state).tasks;
        if (tasks.length !== 2) throw new Error(`task dropped: ${tasks.length} of 2 imported`);
        if (tasks[0].dueDate !== '2025-11-15') throw new Error(`expected the date part, got ${tasks[0].dueDate}`);
    });

    await test('invalid dueDate values are nulled (bad format AND fake calendar date)', async () => {
        const { state } = await runImport({
            name: 'Bad Dates',
            tasks: [
                { id: 'd1', text: 'a', dueDate: 'not-a-date' },
                { id: 'd2', text: 'b', dueDate: '2026-13-45' },
                { id: 'd3', text: 'c', dueDate: '2026-06-15' }
            ]
        });
        const [d1, d2, d3] = importedCycle(state).tasks;
        if (d1.dueDate !== null) throw new Error('malformed dueDate must null');
        if (d2.dueDate !== null) throw new Error('impossible calendar date must null');
        if (d3.dueDate !== '2026-06-15') throw new Error('valid dueDate must survive');
    });

    await test('truthy non-boolean flags coerce to real booleans', async () => {
        const { state } = await runImport({
            name: 'Junk Flags',
            tasks: [{ id: 'j1', text: 'x', completed: 'yes', highPriority: 1, remindersEnabled: 'no', recurring: 'true' }]
        });
        const t = importedCycle(state).tasks[0];
        for (const f of ['completed', 'remindersEnabled', 'recurring']) {
            if (typeof t[f] !== 'boolean') throw new Error(`${f} must be a boolean, got ${typeof t[f]}`);
            if (t[f] !== false) throw new Error(`${f} truthy-junk must coerce to false (strict === true)`);
        }
        if (t.priority !== null) throw new Error(`highPriority: 1 is not a flag — expected no priority, got ${t.priority}`);
        if ('highPriority' in t) throw new Error('the 2.5 flag must not be stored');
    });

    await test('garbage priorityColor on a 2.5 high-priority task reads as High and is not stored', async () => {
        const { state } = await runImport({
            name: 'Bad Color',
            tasks: [{ id: 'c1', text: 'x', highPriority: true, priorityColor: 'javascript:alert(1)' }]
        });
        const t = importedCycle(state).tasks[0];
        if (t.priority !== 'high') throw new Error(`flagged with an unusable colour should be High, got ${t.priority}`);
        if ('priorityColor' in t) throw new Error('no colour may be stored, least of all a garbage one');
    });

    await test('recurring task gets a rebuilt template keyed by its id', async () => {
        const { state } = await runImport({
            name: 'Recurring',
            tasks: [{ id: 'r1', text: 'Water plants', recurring: true, recurringSettings: { frequency: 'daily', daily: { time: '09:00' } } }]
        });
        const cycle = importedCycle(state);
        const tpl = cycle.recurringTemplates?.['r1'];
        if (!tpl) throw new Error('recurringTemplates must contain an entry keyed by the task id');
        if (tpl.id !== 'r1' || tpl.recurring !== true) throw new Error('template id/recurring wrong');
        if (tpl.text !== 'Water plants') throw new Error('template text must come from the sanitized task');
    });

    await test('imported recurringSettings are normalized; garbage specificDates filtered', async () => {
        const { state } = await runImport({
            name: 'Norm Recurring',
            tasks: [{
                id: 'nr1', text: 'Water plants', recurring: true,
                recurringSettings: {
                    frequency: 'daily',
                    __unknownKey: 'must be dropped',
                    defaultRecurTime: 'vestigial — no reader consumes this',
                    specificDates: { enabled: true, dates: ['2026-06-15', 'garbage-date', '2026-99-99'] }
                }
            }]
        });
        const t = importedCycle(state).tasks[0];
        const rs = t.recurringSettings;
        if ('__unknownKey' in rs || 'defaultRecurTime' in rs) throw new Error('unknown keys must be dropped by normalization');
        if (!('weekly' in rs) || !('monthly' in rs)) throw new Error('normalized shape must be fully enumerated');
        const dates = rs.specificDates.dates;
        if (dates.length !== 1 || dates[0] !== '2026-06-15') throw new Error(`garbage dates must be filtered, got ${JSON.stringify(dates)}`);
        // The rebuilt template must carry the same normalized settings
        const tpl = importedCycle(state).recurringTemplates['nr1'];
        if (!tpl || 'defaultRecurTime' in tpl.recurringSettings) throw new Error('template must be built from normalized settings');
    });

    // ── recurring names from the published .mcyc schema (Nov 2026) ─────────
    // From Aug to Nov 2026 the schema and the format page named fields the app
    // never read; a file written from them imported without an error and lost
    // its repeat limit, daily time and monthly pattern (a monthly task fell back
    // to the import day). These are written exactly as the pinned 2.6 schema
    // documents them.
    await test('a file written from the published schema keeps its repeat limit, time and monthly patterns', async () => {
        const { state } = await runImport({
            name: 'Schema Recurring',
            tasks: [
                { id: 's1', text: 'Daily 3 times', recurring: true, recurringSettings: { frequency: 'daily', indefinitely: false, repeatCount: 3 } },
                { id: 's2', text: 'Daily at 19:05', recurring: true, recurringSettings: { frequency: 'daily', daily: { time: '19:05' } } },
                { id: 's3', text: 'Monthly on the 15th', recurring: true, recurringSettings: { frequency: 'monthly', monthly: { dayOfMonth: 15 } } },
                { id: 's4', text: 'Monthly 2nd Tuesday', recurring: true, recurringSettings: { frequency: 'monthly', monthly: { nthWeekday: 2, weekday: 'Tue' } } },
                { id: 's5', text: 'Monthly last Friday', recurring: true, recurringSettings: { frequency: 'monthly', monthly: { nthWeekday: -1, weekday: 'Fri' } } }
            ]
        });
        const cycle = importedCycle(state);
        const rs = Object.fromEntries(cycle.tasks.map(t => [t.id, t.recurringSettings]));
        if (rs.s1.count !== 3 || rs.s1.indefinitely !== false) throw new Error(`repeat limit lost: ${JSON.stringify({ count: rs.s1.count, indefinitely: rs.s1.indefinitely })}`);
        const t2 = rs.s2.time;
        if (!t2 || t2.hour !== 7 || t2.minute !== 5 || t2.meridiem !== 'PM' || rs.s2.useSpecificTime !== true) throw new Error(`daily time lost: ${JSON.stringify({ time: t2, useSpecificTime: rs.s2.useSpecificTime })}`);
        if (!rs.s3.monthly.useSpecificDays || JSON.stringify(rs.s3.monthly.days) !== '[15]') throw new Error(`day of month lost: ${JSON.stringify(rs.s3.monthly)}`);
        const w4 = rs.s4.monthly;
        if (!w4.useWeekOfMonth || w4.weekOfMonth?.ordinal !== '2' || w4.weekOfMonth?.day !== 'Tue') throw new Error(`2nd Tuesday lost: ${JSON.stringify(w4)}`);
        if (rs.s5.monthly.weekOfMonth?.ordinal !== 'last' || rs.s5.monthly.weekOfMonth?.day !== 'Fri') throw new Error(`last Friday lost: ${JSON.stringify(rs.s5.monthly)}`);
        // The templates the watcher schedules from carry the same settings
        if (cycle.recurringTemplates.s3.recurringSettings.monthly.days[0] !== 15) throw new Error('template lost the day of month');
    });

    await test('an orphan recurring template written with the schema names keeps them too', async () => {
        const { state } = await runImport({
            name: 'Schema Orphan',
            tasks: [],
            recurringTemplates: {
                o1: { id: 'o1', text: 'Between occurrences', recurring: true, recurringSettings: { frequency: 'monthly', indefinitely: false, repeatCount: 2, monthly: { dayOfMonth: 1 } } }
            }
        });
        const rs = importedCycle(state).recurringTemplates.o1?.recurringSettings;
        if (!rs || rs.count !== 2 || JSON.stringify(rs.monthly.days) !== '[1]') throw new Error(`orphan template lost its settings: ${JSON.stringify(rs)}`);
    });

    await test('the app\'s own recurring names win over the schema\'s old ones', async () => {
        const { state } = await runImport({
            name: 'Both Names',
            tasks: [{
                id: 'b1', text: 'Both', recurring: true,
                recurringSettings: {
                    frequency: 'monthly', indefinitely: false, count: 4, repeatCount: 9,
                    time: { hour: 6, minute: 0, meridiem: 'AM' }, daily: { time: '20:00' },
                    monthly: { useSpecificDays: true, days: [3], dayOfMonth: 15 }
                }
            }]
        });
        const rs = importedCycle(state).tasks[0].recurringSettings;
        if (rs.count !== 4) throw new Error(`count should stay 4, got ${rs.count}`);
        if (rs.time.hour !== 6 || rs.time.meridiem !== 'AM') throw new Error(`time should stay 6:00 AM, got ${JSON.stringify(rs.time)}`);
        if (JSON.stringify(rs.monthly.days) !== '[3]') throw new Error(`days should stay [3], got ${JSON.stringify(rs.monthly.days)}`);
    });

    await test('reminders every N days import as days, not hours', async () => {
        const { state } = await runImport({
            name: 'Reminder Days',
            tasks: [{ id: 'd1', text: 'x' }],
            reminders: { enabled: true, frequencyValue: 2, frequencyUnit: 'days' }
        });
        const r = importedCycle(state).reminders;
        if (r?.frequencyUnit !== 'days' || r.frequencyValue !== 2) throw new Error(`expected every 2 days, got ${JSON.stringify(r && { value: r.frequencyValue, unit: r.frequencyUnit })}`);
    });

    // ── delete-when-complete: the canonical per-mode map ───────────────────
    // Two fields describe one behaviour. `autoClear {cycle,
    // todo}` is the durable truth; `deleteWhenComplete` is a flat mirror that
    // cycleMode.js calls a "legacy/transitional mirror" and the public .mcyc
    // schema marks "DERIVED, so do not author this".
    //
    // MEASURED (Aug 2026): a shared file omitting both — the shape the schema
    // tells authors to write — imports with the mirror at `true` and
    // settings.cycle at `false`, i.e. they DISAGREE on arrival. That is not a
    // bug, because boot re-derives the mirror from the map and writes the
    // corrected value back before the user can act on it; the journey test
    // "an imported task's keep-on-reset setting is honoured" pins that
    // reconciliation and the survival that depends on it.
    // So what is worth asserting HERE is the field that is actually durable:
    // the per-mode map must be right, because every reconciliation reads it.
    await test('import derives per-mode delete settings for a plain task', async () => {
        const { state } = await runImport({
            name: 'Delete Settings',
            tasks: [{ id: 't1', text: 'Keep me on reset' }]   // omits BOTH delete fields
        });
        const cycle = importedCycle(state);
        const t = cycle.tasks[0];

        if (cycle.deleteCheckedTasks === true) {
            throw new Error('precondition: import produced a to-do-mode routine, so settings.cycle no longer governs');
        }
        const st = t.autoClear;
        if (!st || typeof st.cycle !== 'boolean' || typeof st.todo !== 'boolean') {
            throw new Error(`import must always produce a complete per-mode map, got ${JSON.stringify(st)}`);
        }
        // Non-recurring default: keep on a cycle reset, clear in to-do mode.
        if (st.cycle !== false || st.todo !== true) {
            throw new Error(`non-recurring default should be {cycle:false, todo:true}, got ${JSON.stringify(st)}`);
        }
    });

    await test('import derives per-mode delete settings for a recurring task', async () => {
        // Recurring tasks default the other way — always delete — because the
        // template re-creates them. A regression here silently changes whether
        // shared recurring routines accumulate duplicates.
        const { state } = await runImport({
            name: 'Recurring Delete Settings',
            tasks: [{ id: 't1', text: 'Daily', recurring: true }]
        });
        const st = importedCycle(state).tasks[0].autoClear;
        if (!st || st.cycle !== true || st.todo !== true) {
            throw new Error(`recurring default should be {cycle:true, todo:true}, got ${JSON.stringify(st)}`);
        }
    });

    // ── 2.6 file fields (read ahead of the format bump; SCHEMA_2_6_PLAN.md ".mcyc") ──
    // One test per alias, so a future cleanup that drops one fails loudly.
    resultsDiv.innerHTML += '<h4 class="test-section">🔜 2.6 file aliases</h4>';
    const { DEFAULT_PRIORITY_SWATCHES } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
    const defaultSwatch = (level) => DEFAULT_PRIORITY_SWATCHES.find(s => s.level === level).hex;

    await test('a task\'s `autoClear` map imports as stored, and wins over the 2.5 map', async () => {
        const { state } = await runImport({
            name: 'autoClear alias',
            tasks: [
                { id: 't1', text: 'Only 2.6', autoClear: { cycle: true, todo: false } },
                { id: 't2', text: 'Both', autoClear: { cycle: true, todo: false }, deleteWhenCompleteSettings: { cycle: false, todo: true } }
            ]
        });
        const [t1, t2] = importedCycle(state).tasks;
        if (t1.autoClear.cycle !== true || t1.autoClear.todo !== false) {
            throw new Error(`autoClear not read: ${JSON.stringify(t1.autoClear)}`);
        }
        if (t2.autoClear.cycle !== true || t2.autoClear.todo !== false) {
            throw new Error(`2.6 map should win: ${JSON.stringify(t2.autoClear)}`);
        }
        if ('deleteWhenCompleteSettings' in t1 || 'deleteWhenComplete' in t1) throw new Error('the 2.5 pair must not be stored');
    });

    await test('a task\'s `priority` level imports as stored, and wins over the 2.5 pair', async () => {
        const { state } = await runImport({
            name: 'priority alias',
            tasks: [
                { id: 't1', text: 'Medium', priority: 'medium' },
                { id: 't2', text: 'Off wins', priority: null, highPriority: true, priorityColor: '#ff0000' },
                { id: 't3', text: 'Unknown level falls to 2.5', priority: 'urgent', highPriority: true, priorityColor: '#00ff00' },
                { id: 't4', text: '2.5 only', highPriority: true, priorityColor: '#facc15' }
            ]
        });
        const [t1, t2, t3, t4] = importedCycle(state).tasks;
        if (t1.priority !== 'medium') throw new Error(`medium → ${t1.priority}`);
        if (t2.priority !== null) throw new Error(`priority:null should turn it off, got ${JSON.stringify(t2)}`);
        if (t3.priority !== 'low') throw new Error(`unknown level should fall back to the 2.5 pair (green → low), got ${t3.priority}`);
        if (t4.priority !== 'medium') throw new Error(`a 2.5 colour names its level, got ${t4.priority}`);
        if ('highPriority' in t1 || 'priorityColor' in t1) throw new Error('the 2.5 pair must not be stored');
    });

    await test('an orphan recurring template\'s `priority` level imports as stored', async () => {
        const { state } = await runImport({
            name: 'orphan priority alias',
            tasks: [],
            recurringTemplates: {
                'tpl-1': { id: 'tpl-1', text: 'Weekly', priority: 'low', recurringSettings: { frequency: 'weekly' } }
            }
        });
        const tpl = Object.values(importedCycle(state).recurringTemplates || {})[0];
        if (!tpl) throw new Error('orphan template was not imported');
        if (tpl.priority !== 'low') throw new Error(`low → ${tpl.priority}`);
    });

    await test('a cleared entry\'s `priority` and `autoClear` import as stored; a 2.5 entry\'s flag maps to a level', async () => {
        const { state } = await runImport({
            name: 'cleared entry aliases',
            tasks: [],
            clearedTasks: { entries: [
                { taskText: 'Gone', clearedAt: 5, priority: 'high', autoClear: { cycle: false, todo: false } },
                { taskText: 'Gone too', clearedAt: 6, priority: null, wasHighPriority: true, priorityColor: '#ff0000' },
                { taskText: 'Old', clearedAt: 7, wasHighPriority: true, priorityColor: '#facc15' }
            ] }
        });
        const entries = importedCycle(state).clearedTasks?.entries || [];
        if (entries.length !== 3) throw new Error(`expected 3 entries, got ${entries.length}`);
        const [a, b, c] = entries;
        if (a.priority !== 'high') throw new Error(`high → ${a.priority}`);
        if (c.priority !== 'medium') throw new Error(`a 2.5 entry's colour names its level, got ${c.priority}`);
        if ('wasHighPriority' in a || 'priorityColor' in c) throw new Error('the 2.5 entry fields must not be stored');
        if (!a.autoClear || a.autoClear.cycle !== false || a.autoClear.todo !== false) {
            throw new Error(`autoClear not read: ${JSON.stringify(a.autoClear)}`);
        }
        if (b.priority !== null) throw new Error(`priority:null should win over the 2.5 pair, got ${JSON.stringify(b)}`);
    });

    await test('a history event\'s `priority` level imports as stored; a 2.5 colour maps to its level', async () => {
        const { state } = await runImport({
            name: 'history priority alias',
            tasks: [],
            history: { events: [
                { type: 'task_priority_set', timestamp: 1, details: { taskName: 'x', priority: 'medium' } },
                { type: 'task_priority_set', timestamp: 2, details: { taskName: 'y', priorityColor: '#28a745' } }
            ] }
        });
        const events = importedCycle(state).history?.events || [];
        if (events.length !== 2) throw new Error('history events were not imported');
        if (events[0].details.priority !== 'medium') throw new Error(`got ${JSON.stringify(events[0].details)}`);
        if (events[1].details.priority !== 'low' || 'priorityColor' in events[1].details) throw new Error(`2.5 colour → ${JSON.stringify(events[1].details)}`);
    });

    await test('an explicit per-mode map in the file is preserved, not overwritten by defaults', async () => {
        const { state } = await runImport({
            name: 'Explicit Delete Settings',
            tasks: [{ id: 't1', text: 'Task', autoClear: { cycle: true, todo: false } }]
        });
        const st = importedCycle(state).tasks[0].autoClear;
        if (st.cycle !== true || st.todo !== false) {
            throw new Error(`author's explicit settings lost: ${JSON.stringify(st)}`);
        }
    });

    await test('importing over an existing routine name creates a unique title, not an overwrite', async () => {
        const seeded = { 'My Routine': { id: 'x', title: 'My Routine', tasks: [], recurringTemplates: {} } };
        const { state } = await runImport(
            { name: 'My Routine', tasks: [{ id: 'n1', text: 'new' }] },
            { seedCycles: seeded }
        );
        const key = state.appState.activeRoutineId;
        if (key === 'My Routine') throw new Error('collision must not overwrite the existing cycle');
        if (!state.data.routine['My Routine']) throw new Error('original cycle must survive');
        if (!state.data.routine[key]) throw new Error('imported cycle missing');
        if (state.data.routine[key].title !== 'My Routine (2)') throw new Error(`imported title ${state.data.routine[key].title}, expected "My Routine (2)"`);
    });

    await test('an imported routine is keyed by its own generated id, never by its title', async () => {
        const { state } = await runImport({ name: 'Fresh Import', tasks: [{ id: 'n1', text: 'one' }] });
        const key = state.appState.activeRoutineId;
        const routine = state.data.routine[key];
        if (!routine) throw new Error('imported routine is not the active one');
        if (key === 'Fresh Import') throw new Error('the import is keyed by its title');
        if (routine.id !== key) throw new Error(`key ${key} is not the routine's id ${routine.id}`);
        if (!/^routine-/.test(key)) throw new Error(`key ${key} is not a generated routine id`);
        if (routine.title !== 'Fresh Import') throw new Error(`title ${routine.title}`);
    });

    // ============================================
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }
    return { passed: passed.count, total: total.count };
}
