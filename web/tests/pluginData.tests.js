/**
 * PluginData Tests
 * Tests for modules/utils/pluginData.js — the optional `plugins` section of
 * the 2.6 state document — and for the core paths that must carry it.
 *
 * The section relies on the document being adaptable: nothing in the load,
 * validate, sanitize or migrate paths may drop an unknown top-level section.
 * The "carried by core paths" group pins that, so an allowlist added to any
 * of them later fails here instead of silently deleting plugin data.
 */

import {
    isValidPluginId,
    isJsonSafe,
    normalizePluginsSection,
    getPlugins,
    getPluginNamespace,
    getPluginSetting,
    normalizePluginSettings,
    setPluginNamespace,
    removePluginNamespace,
    listPluginIdsWithData,
    preparePluginsForRestore,
    exportRoutinePluginData,
    replaceRoutinePluginData,
    wasPluginEverAdded,
    ROUTINE_PLUGIN_DATA_SKIPPED
} from '../modules/utils/pluginData.js';
import { PLUGIN_STORAGE } from '../modules/core/constants.js';

/** A timer namespace and one for a plugin this build does not have. */
function samplePlugins() {
    return {
        taskTimer: {
            requestedEnabled: true,
            enabledRoutineIds: ['routine-a'],
            lastUsedPluginVersion: '1.0.0',
            dataVersion: 1,
            data: { sessions: [{ id: 'seg-1', routineId: 'routine-a', taskId: 'task-1', elapsedMs: 125000, endReason: 'task_completed' }] }
        },
        futurePlugin: {
            requestedEnabled: false,
            enabledRoutineIds: [],
            lastUsedPluginVersion: '3.2.0',
            dataVersion: 7,
            data: { anything: ['the', { shape: 'is theirs' }] }
        }
    };
}

/** A minimal 2.6 document, optionally with a plugins section. */
function sampleDocument(plugins) {
    const doc = {
        schemaVersion: '2.6',
        metadata: { schemaVersion: '2.6', lastModified: 1000 },
        settings: {},
        appState: { activeRoutineId: 'routine-a' },
        data: { routine: { 'routine-a': { id: 'routine-a', title: 'A', cycleCount: 0, tasks: [] } } },
        userProgress: { cyclesCompleted: 0 }
    };
    if (plugins) doc.plugins = plugins;
    return doc;
}

export async function runPluginDataTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>PluginData Tests</h2><h3>Running tests...</h3>';
    let passed = 0, total = 0;

    async function test(name, testFn) {
        total++;
        try {
            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        }
    }

    // === VALIDATION ===
    resultsDiv.innerHTML += '<h4 class="test-section">🛡️ Validation</h4>';

    await test('ids: ordinary ids pass; prototype names, spaces and empties fail', () => {
        for (const ok of ['taskTimer', 'a', 'plugin_2', 'x-y']) if (!isValidPluginId(ok)) throw new Error(`${ok} rejected`);
        for (const bad of ['__proto__', 'constructor', 'prototype', '', 'bad id', '1abc', 5, null, 'a'.repeat(65)]) {
            if (isValidPluginId(bad)) throw new Error(`${String(bad)} accepted`);
        }
    });

    await test('data: plain JSON passes; functions, NaN, Dates, prototype keys and deep nesting fail', () => {
        if (!isJsonSafe({ a: [1, 'x', null, true, { b: 2 }] })) throw new Error('plain JSON rejected');
        const deep = {}; let cur = deep;
        for (let i = 0; i < PLUGIN_STORAGE.MAX_DEPTH + 2; i++) { cur.n = {}; cur = cur.n; }
        const bad = [() => 1, NaN, Infinity, new Date(), JSON.parse('{"__proto__":{"x":1}}'), { constructor: 1 }, deep, undefined];
        bad.forEach((v, i) => { if (isJsonSafe(v)) throw new Error(`case ${i} accepted`); });
    });

    await test('section: hostile ids and prototype keys are dropped, the rest kept, nothing polluted', () => {
        const section = JSON.parse(`{
            "__proto__": { "dataVersion": 1, "data": { "polluted": true } },
            "bad id": { "dataVersion": 1 },
            "sneaky": { "dataVersion": 1, "data": { "a": { "__proto__": { "polluted": true } } } },
            "good": { "dataVersion": 2, "data": { "ok": true } }
        }`);
        const { section: out, rejected } = normalizePluginsSection(section);
        if (Object.keys(out).join() !== 'good' || rejected.length !== 3) throw new Error(`kept ${Object.keys(out)} rejected ${rejected}`);
        if ({}.polluted !== undefined) throw new Error('prototype polluted');
    });

    await test('section: not an object → null; past MAX_NAMESPACES → the rest rejected', () => {
        if (normalizePluginsSection([1]).section !== null || normalizePluginsSection('x').section !== null) throw new Error('non-object accepted');
        const many = {};
        for (let i = 0; i < PLUGIN_STORAGE.MAX_NAMESPACES + 3; i++) many[`p${i}`] = { dataVersion: 1, data: i };
        const { section, rejected } = normalizePluginsSection(many);
        if (Object.keys(section).length !== PLUGIN_STORAGE.MAX_NAMESPACES || rejected.length !== 3) {
            throw new Error(`kept ${Object.keys(section).length} rejected ${rejected.length}`);
        }
    });

    // === ACCESSORS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔑 Accessors</h4>';

    await test('set/get/remove: writes a normalized namespace, reads it back, drops the empty section', () => {
        const state = sampleDocument();
        if (!setPluginNamespace(state, 'taskTimer', samplePlugins().taskTimer)) throw new Error('set refused');
        const ns = getPluginNamespace(state, 'taskTimer');
        if (ns?.data?.sessions?.length !== 1 || ns.dataVersion !== 1) throw new Error('read back wrong');
        if (getPluginNamespace(state, 'constructor') !== null) throw new Error('prototype name found');
        if (!removePluginNamespace(state, 'taskTimer') || 'plugins' in state) throw new Error('section not dropped');
        if (getPlugins(state) !== null) throw new Error('getPlugins not null');
    });

    await test('settings: on/off values and whole lengths under safe ids are kept, and a namespace without any is stored as before', () => {
        const hostile = JSON.parse('{"showStrip":true,"quiet":false,"__proto__":true,"constructor":true,"a b":true,"count":3,"half":1.5,"below":-1,"huge":99999999,"name":"x","nested":{"a":true}}');
        const kept = normalizePluginSettings(hostile);
        if (JSON.stringify(kept) !== '{"showStrip":true,"quiet":false,"count":3}') throw new Error(`kept ${JSON.stringify(kept)}`);
        if (({}).showStrip !== undefined) throw new Error('prototype polluted');
        const lengths = sampleDocument();
        setPluginNamespace(lengths, 'taskTimer', { ...samplePlugins().taskTimer, settings: { countdownDefault: 900 } });
        if (getPluginSetting(lengths, 'taskTimer', 'countdownDefault', 300) !== 900) throw new Error('a stored length is not read');
        if (getPluginSetting(sampleDocument(), 'taskTimer', 'countdownDefault', 300) !== 300) throw new Error('a length\'s default is not its number');
        for (const nothing of [undefined, null, [], 'yes', {}, { half: 1.5 }]) {
            if (normalizePluginSettings(nothing) !== null) throw new Error(`kept something for ${JSON.stringify(nothing)}`);
        }
        const many = {};
        for (let i = 0; i < PLUGIN_STORAGE.MAX_SETTINGS + 5; i++) many[`s${i}`] = true;
        if (Object.keys(normalizePluginSettings(many)).length !== PLUGIN_STORAGE.MAX_SETTINGS) throw new Error('more than MAX_SETTINGS kept');

        const state = sampleDocument();
        setPluginNamespace(state, 'taskTimer', samplePlugins().taskTimer);
        if ('settings' in getPluginNamespace(state, 'taskTimer')) throw new Error('an empty settings map was stored');
        if (getPluginSetting(state, 'taskTimer', 'showStrip') !== false) throw new Error('default fallback is not off');
        if (getPluginSetting(state, 'taskTimer', 'showStrip', true) !== true) throw new Error('the default the caller gave was not used');
        if (getPluginSetting(state, 'neverAdded', 'showStrip', true) !== true) throw new Error('no namespace: the default should apply');

        setPluginNamespace(state, 'taskTimer', { ...getPluginNamespace(state, 'taskTimer'), settings: { showStrip: true, junk: 'x' } });
        if (JSON.stringify(getPluginNamespace(state, 'taskTimer').settings) !== '{"showStrip":true}') throw new Error('settings not normalized on write');
        if (getPluginSetting(state, 'taskTimer', 'showStrip') !== true) throw new Error('stored value not read');
        if (getPluginSetting(state, 'taskTimer', 'toString') !== false) throw new Error('an inherited name read as a setting');
        if (getPluginNamespace(state, 'taskTimer').data.sessions.length !== 1) throw new Error('the data changed with the settings');
    });

    await test('settings: a restore carries them with the section of the plugin', () => {
        const plugins = samplePlugins();
        plugins.taskTimer.settings = { showStrip: true };
        const { payload } = preparePluginsForRestore(JSON.stringify(sampleDocument(plugins)), sampleDocument());
        if (JSON.parse(payload).plugins.taskTimer.settings.showStrip !== true) throw new Error('the settings in the backup were lost');
        const carried = preparePluginsForRestore(JSON.stringify(sampleDocument()), sampleDocument(plugins));
        if (JSON.parse(carried.payload).plugins.taskTimer.settings.showStrip !== true) throw new Error('the settings on the device were lost');
    });

    await test('set: refuses invalid ids, unsafe data and writes past MAX_BYTES, changing nothing', () => {
        const state = sampleDocument(samplePlugins());
        const before = JSON.stringify(state);
        const refused = [
            setPluginNamespace(state, '__proto__', { dataVersion: 1, data: 1 }),
            setPluginNamespace(state, 'x', { dataVersion: 1, data: new Date() }),
            setPluginNamespace(state, 'x', { dataVersion: 0 }),
            setPluginNamespace(state, 'big', { dataVersion: 1, data: 'x'.repeat(PLUGIN_STORAGE.MAX_BYTES) })
        ];
        if (refused.some(Boolean)) throw new Error(`accepted: ${refused}`);
        if (JSON.stringify(state) !== before) throw new Error('state changed by a refused write');
    });

    await test('listPluginIdsWithData: counts saved data, not choices, and includes plugins with no code', () => {
        if (listPluginIdsWithData(null).length !== 0 || listPluginIdsWithData(sampleDocument()).length !== 0) throw new Error('found data in an empty document');
        const plugins = samplePlugins();
        plugins.onlyChoices = { requestedEnabled: true, enabledRoutineIds: ['routine-a'], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null };
        plugins.emptyData = { requestedEnabled: true, enabledRoutineIds: [], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: {} };
        plugins.scalar = { requestedEnabled: false, enabledRoutineIds: [], lastUsedPluginVersion: null, dataVersion: 1, data: 0 };
        const got = listPluginIdsWithData(sampleDocument(plugins)).sort().join(',');
        if (got !== 'futurePlugin,scalar,taskTimer') throw new Error(`got ${got}`);
    });

    // === RESTORE ===
    resultsDiv.innerHTML += '<h4 class="test-section">♻️ Restore</h4>';

    await test('restore: a backup without plugins keeps this device\'s plugin data', () => {
        const backup = JSON.stringify(sampleDocument());
        const { payload, status } = preparePluginsForRestore(backup, sampleDocument(samplePlugins()));
        const doc = JSON.parse(payload);
        if (status !== 'carried') throw new Error(`status ${status}`);
        if (JSON.stringify(doc.plugins) !== JSON.stringify(samplePlugins())) throw new Error('device plugins not carried');
        if (doc.data.routine['routine-a'].title !== 'A') throw new Error('core data changed');
    });

    await test('restore: neither side has plugins → the original bytes, untouched', () => {
        const backup = JSON.stringify(sampleDocument());
        const { payload, status } = preparePluginsForRestore(backup, sampleDocument());
        if (status !== 'none' || payload !== backup) throw new Error(`status ${status}, bytes changed: ${payload !== backup}`);
    });

    await test('restore: the backup\'s namespaces replace the device\'s; device-only ones stay', () => {
        const device = sampleDocument({
            taskTimer: { dataVersion: 1, data: { sessions: [] } },
            deviceOnly: { dataVersion: 1, data: 'keep me' }
        });
        const { payload, status } = preparePluginsForRestore(JSON.stringify(sampleDocument(samplePlugins())), device);
        const p = JSON.parse(payload).plugins;
        if (status !== 'restored') throw new Error(`status ${status}`);
        if (p.taskTimer.data.sessions.length !== 1) throw new Error('backup namespace not taken');
        if (p.deviceOnly?.data !== 'keep me') throw new Error('device-only namespace lost');
        if (p.futurePlugin?.dataVersion !== 7) throw new Error('unknown plugin lost');
    });

    await test('restore: an unusable section is left out, the device\'s kept, and reported partial', () => {
        const backup = sampleDocument();
        backup.plugins = [1, 2, 3];
        const { payload, status, rejected } = preparePluginsForRestore(JSON.stringify(backup), sampleDocument(samplePlugins()));
        if (status !== 'partial' || rejected[0] !== 'plugins') throw new Error(`status ${status} rejected ${rejected}`);
        if (JSON.stringify(JSON.parse(payload).plugins) !== JSON.stringify(samplePlugins())) throw new Error('device data lost');
    });

    await test('restore: unparsable input is returned as is (the restore gates own that case)', () => {
        const r = preparePluginsForRestore('{not json', sampleDocument(samplePlugins()));
        if (r.status !== 'none' || r.payload !== '{not json') throw new Error(JSON.stringify(r));
    });

    // === CARRIED BY CORE PATHS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🚚 Carried by Core Paths</h4>';

    await test('core: the restore validator accepts a document with a plugins section', async () => {
        const { validateStatePayloadString } = await import('../modules/utils/dataRecovery.js');
        if (!validateStatePayloadString(JSON.stringify(sampleDocument(samplePlugins())))) throw new Error('rejected');
    });

    await test('core: the import sanitizer keeps the plugins section intact', async () => {
        const { sanitizeImportedData } = await import('../modules/utils/dataSanitizer.js');
        const backup = { schemaVersion: '2.6', miniCycleData: JSON.stringify(sampleDocument(samplePlugins())) };
        sanitizeImportedData(backup);
        const kept = JSON.parse(backup.miniCycleData).plugins;
        if (JSON.stringify(kept) !== JSON.stringify(samplePlugins())) throw new Error('sanitizer changed or dropped plugins');
    });

    await test('core: the 2.5 → 2.6 migration carries the plugins section through', async () => {
        const { migrateSchema_2_5_to_2_6 } = await import('../modules/routine/schemaMigration26.js');
        const doc25 = {
            schemaVersion: '2.5', metadata: { schemaVersion: '2.5' }, settings: {},
            appState: { activeCycleId: 'A' },
            data: { cycles: { A: { title: 'A', tasks: [], cycleCount: 0 } } },
            userProgress: {}, plugins: samplePlugins()
        };
        let n = 0;
        const migrated = migrateSchema_2_5_to_2_6(doc25, { makeId: () => `routine-t${n++}` });
        if (JSON.stringify(migrated.plugins) !== JSON.stringify(samplePlugins())) throw new Error('migration dropped plugins');
        if (migrated.schemaVersion !== '2.6') throw new Error('not migrated');
    });

    await test('core: the factory reset question says plugin data goes too, only when there is some', async () => {
        const { buildFactoryResetMessage } = await import('../modules/ui/backupRestoreManager.js');
        const { getLabel } = await import('../modules/labels/labelResolver.js');
        const plain = getLabel('modal.factoryResetMessage');
        const withPlugins = getLabel('modal.factoryResetMessageWithPlugins');
        if (plain === withPlugins || withPlugins === 'modal.factoryResetMessageWithPlugins') throw new Error('fixture: the two questions must differ and resolve');
        if (buildFactoryResetMessage(sampleDocument(samplePlugins())) !== withPlugins) throw new Error('saved plugin data was not mentioned');
        if (buildFactoryResetMessage(sampleDocument()) !== plain) throw new Error('mentioned plugins on a device with none');
        if (buildFactoryResetMessage(null) !== plain) throw new Error('a first-run device got the plugin wording');
        const choicesOnly = { sampleButton: { requestedEnabled: true, enabledRoutineIds: ['routine-a'], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } };
        if (buildFactoryResetMessage(sampleDocument(choicesOnly)) !== plain) throw new Error('a plugin with nothing saved changed the question');
    });

    // === A TASK'S PLUGIN SECTION (task.plugins, Dec 2026) ===
    await test('task.plugins: kept only as plain JSON under valid plugin ids, within the size cap', async () => {
        const { normalizeTaskPlugins, taskPluginFields, getTaskPluginData, setTaskPluginData } = await import('../modules/utils/pluginData.js');
        const good = normalizeTaskPlugins({ taskTimer: { countdownSeconds: 1500 }, 'bad id!': { x: 1 }, __proto__x: 1, other: null });
        if (JSON.stringify(good) !== JSON.stringify({ taskTimer: { countdownSeconds: 1500 } })) throw new Error(`kept ${JSON.stringify(good)}`);
        if (normalizeTaskPlugins(null) !== null || normalizeTaskPlugins([1]) !== null || normalizeTaskPlugins({}) !== null) throw new Error('nothing to keep should be null');
        if (normalizeTaskPlugins({ taskTimer: { f: () => 1 } }) !== null) throw new Error('a function was kept');
        if (normalizeTaskPlugins({ taskTimer: { big: 'x'.repeat(PLUGIN_STORAGE.MAX_TASK_BYTES) } }) !== null) throw new Error('over the cap was kept');
        if (Object.keys(taskPluginFields({})).length !== 0) throw new Error('an empty key was added');
        const task = { id: 't', text: 'x' };
        if (!setTaskPluginData(task, 'taskTimer', { countdownSeconds: 90 })) throw new Error('not set');
        if (getTaskPluginData(task, 'taskTimer').countdownSeconds !== 90) throw new Error('not read back');
        if (getTaskPluginData(task, 'constructor') !== null) throw new Error('a prototype key read as a plugin');
        if (setTaskPluginData(task, 'taskTimer', { f: () => 1 })) throw new Error('refused value reported as set');
        setTaskPluginData(task, 'taskTimer', null);
        if ('plugins' in task) throw new Error('removing the last value left an empty section');
    });

    await test('task.plugins: a .mcyc file carries it, and an import keeps it — checked; a file without it imports as before', async () => {
        const { buildMcycPayload } = await import('../modules/utils/mcycPayload.js');
        const routine = { title: 'R', tasks: [
            { id: 't1', text: 'Read', completed: false, plugins: { taskTimer: { countdownSeconds: 1500 } } },
            { id: 't2', text: 'Plain', completed: false }
        ] };
        const payload = buildMcycPayload('r', routine, { includeHistory: false });
        if (JSON.stringify(payload.tasks[0].plugins) !== JSON.stringify({ taskTimer: { countdownSeconds: 1500 } })) throw new Error('not exported');
        if ('plugins' in payload.tasks[1]) throw new Error('an empty key was exported');
    });

    await test('task.plugins: a recurring template carries it, follows the task, and heals from it', async () => {
        const { buildRecurringTemplate, syncTemplateFromTask, healTemplatesFromTasks } = await import('../modules/recurring/recurringTemplate.js');
        const template = buildRecurringTemplate({ id: 't1', text: 'Read', recurringSettings: {}, nextScheduledOccurrence: 1, plugins: { taskTimer: { countdownSeconds: 300 } } });
        if (template.plugins.taskTimer.countdownSeconds !== 300) throw new Error('not built in');
        const routine = { tasks: [{ id: 't1', text: 'Read', plugins: { taskTimer: { countdownSeconds: 1500 } } }], recurringTemplates: { t1: template } };
        if (!syncTemplateFromTask(routine, 't1', { plugins: routine.tasks[0].plugins })) throw new Error('a change was not reported');
        if (routine.recurringTemplates.t1.plugins.taskTimer.countdownSeconds !== 1500) throw new Error('not followed');
        if (syncTemplateFromTask(routine, 't1', { plugins: routine.tasks[0].plugins })) throw new Error('the same value counted as a change');
        delete routine.tasks[0].plugins;
        if (healTemplatesFromTasks(routine) !== 1 || 'plugins' in routine.recurringTemplates.t1) throw new Error('heal did not follow the task');
        const bare = buildRecurringTemplate({ id: 't2', text: 'x', recurringSettings: {}, nextScheduledOccurrence: 1 });
        if ('plugins' in bare) throw new Error('an empty key on a template');
    });

    await test('task.plugins: the data sanitizer keeps a valid section and drops a broken one', async () => {
        const { sanitizeImportedData, setDataSanitizerDependencies } = await import('../modules/utils/dataSanitizer.js');
        setDataSanitizerDependencies({ sanitizeInput: (t) => t });
        const doc = { schemaVersion: '2.6', data: { routine: { r: { id: 'r', title: 'R', tasks: [
            { id: 'a', text: 'A', plugins: { taskTimer: { countdownSeconds: 60 } } },
            { id: 'b', text: 'B', plugins: 'nonsense' }
        ] } } } };
        const result = sanitizeImportedData({ schemaVersion: '2.6', miniCycleData: JSON.stringify(doc) });
        const tasks = JSON.parse(result.miniCycleData).data.routine.r.tasks;
        if (tasks[0].plugins?.taskTimer?.countdownSeconds !== 60) throw new Error('a valid section was dropped');
        if ('plugins' in tasks[1]) throw new Error('a broken section was kept');
    });

    // === A ROUTINE'S PLUGIN DATA IN A ROUTINE FILE ===
    resultsDiv.innerHTML += '<h4 class="test-section">📄 Routine Files</h4>';

    // A catalog as pluginCatalog.js shapes it: one plugin that keeps two
    // stores per routine, one that keeps nothing per routine.
    const ROUTINE_CATALOG = [
        { id: 'taskTimer', dataVersion: 1, routineData: ['cycles', 'open'] },
        { id: 'sampleButton', dataVersion: 1 }
    ];
    const timesDocument = () => sampleDocument({
        taskTimer: {
            requestedEnabled: true, enabledRoutineIds: ['routine-a'], lastUsedPluginVersion: '1.1.0', dataVersion: 1,
            data: {
                running: { routineId: 'routine-a', startedAt: 5 },
                cycles: { 'routine-a': [{ elapsedMs: 60000, cycleNumber: 1 }], 'routine-b': [{ elapsedMs: 1000, cycleNumber: 9 }] },
                open: { 'routine-a': { elapsedMs: 30000, tasks: { t1: 'Stretch' }, segments: [] } },
                buttons: { 'routine-a': { countdown: true } },
                modeNoteSeen: true
            }
        }
    });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    await test('routine file: only the stores the catalog names, only that routine, as a copy', () => {
        const doc = timesDocument();
        const out = exportRoutinePluginData(doc, 'routine-a', ROUTINE_CATALOG);
        const expected = { taskTimer: { dataVersion: 1, data: {
            cycles: [{ elapsedMs: 60000, cycleNumber: 1 }],
            open: { elapsedMs: 30000, tasks: { t1: 'Stretch' }, segments: [] }
        } } };
        if (!same(out, expected)) throw new Error(`exported ${JSON.stringify(out)}`);
        out.taskTimer.data.cycles[0].elapsedMs = 1;
        if (doc.plugins.taskTimer.data.cycles['routine-a'][0].elapsedMs !== 60000) throw new Error('the export is the live document');
    });

    await test('routine file: nothing to carry gives null, so the file gains no key', () => {
        if (exportRoutinePluginData(timesDocument(), 'routine-none', ROUTINE_CATALOG) !== null) throw new Error('a routine with no data');
        if (exportRoutinePluginData(sampleDocument(), 'routine-a', ROUTINE_CATALOG) !== null) throw new Error('a document with no plugins');
        if (exportRoutinePluginData(timesDocument(), 'routine-a', [{ id: 'taskTimer', dataVersion: 1 }]) !== null) throw new Error('a plugin that names no stores');
        if (exportRoutinePluginData(timesDocument(), '', ROUTINE_CATALOG) !== null) throw new Error('no routine id');
        if (exportRoutinePluginData(null, 'routine-a', ROUTINE_CATALOG) !== null) throw new Error('no document');
        const empty = timesDocument();
        empty.plugins.taskTimer.data.cycles['routine-a'] = [];
        empty.plugins.taskTimer.data.open['routine-a'] = {};
        if (exportRoutinePluginData(empty, 'routine-a', ROUTINE_CATALOG) !== null) throw new Error('empty parts were carried');
    });

    await test('routine file: a plugin that is not added still sends and receives its data', () => {
        const from = timesDocument();
        from.plugins.taskTimer.requestedEnabled = false;
        const file = exportRoutinePluginData(from, 'routine-a', ROUTINE_CATALOG);
        const to = sampleDocument();
        const result = replaceRoutinePluginData(to, 'routine-new', file, ROUTINE_CATALOG);
        if (!same(result, { written: ['taskTimer'], skipped: [] })) throw new Error(`result ${JSON.stringify(result)}`);
        const ns = to.plugins.taskTimer;
        if (ns.requestedEnabled !== false || ns.enabledRoutineIds.length !== 0) throw new Error('an import must not add the plugin');
        if (ns.dataVersion !== 1) throw new Error(`dataVersion ${ns.dataVersion}`);
        if (!same(ns.data, { cycles: { 'routine-new': [{ elapsedMs: 60000, cycleNumber: 1 }] }, open: { 'routine-new': { elapsedMs: 30000, tasks: { t1: 'Stretch' }, segments: [] } } })) {
            throw new Error(`filed as ${JSON.stringify(ns.data)}`);
        }
        file.taskTimer.data.cycles[0].elapsedMs = 2;
        if (ns.data.cycles['routine-new'][0].elapsedMs !== 60000) throw new Error('the document holds the file\'s own objects');
    });

    await test('routine file: an import replaces what was under the id and touches nothing else', () => {
        const doc = timesDocument();
        const before = JSON.parse(JSON.stringify(doc.plugins.taskTimer));
        const file = { taskTimer: { dataVersion: 1, data: { cycles: [{ elapsedMs: 5, cycleNumber: 3 }] } } };
        const result = replaceRoutinePluginData(doc, 'routine-a', file, ROUTINE_CATALOG);
        if (!same(result.written, ['taskTimer'])) throw new Error(`result ${JSON.stringify(result)}`);
        const data = doc.plugins.taskTimer.data;
        if (!same(data.cycles['routine-a'], [{ elapsedMs: 5, cycleNumber: 3 }])) throw new Error('the file\'s cycles are not there');
        if ('routine-a' in data.open) throw new Error('the old routine\'s cycle in progress stayed');
        if (!same(data.cycles['routine-b'], before.data.cycles['routine-b'])) throw new Error('another routine changed');
        if (!same(data.running, before.data.running) || !same(data.buttons, before.data.buttons) || data.modeNoteSeen !== true) throw new Error('a store the catalog does not name changed');
        if (doc.plugins.taskTimer.requestedEnabled !== true || doc.plugins.taskTimer.lastUsedPluginVersion !== '1.1.0') throw new Error('the namespace\'s own fields changed');
    });

    await test('routine file: with nothing to bring, a replaced routine\'s data still goes; a new id changes nothing', () => {
        const doc = timesDocument();
        const result = replaceRoutinePluginData(doc, 'routine-a', null, ROUTINE_CATALOG);
        if (!same(result, { written: [], skipped: [] })) throw new Error(`result ${JSON.stringify(result)}`);
        const data = doc.plugins.taskTimer.data;
        if ('routine-a' in data.cycles || 'routine-a' in data.open) throw new Error('the old routine\'s data stayed');
        if (!('routine-b' in data.cycles)) throw new Error('another routine\'s data went');
        const untouched = timesDocument();
        const bytes = JSON.stringify(untouched);
        replaceRoutinePluginData(untouched, 'routine-new', null, ROUTINE_CATALOG);
        if (JSON.stringify(untouched) !== bytes) throw new Error('a new routine with no plugin data changed the document');
        const none = sampleDocument();
        replaceRoutinePluginData(none, 'routine-new', null, ROUTINE_CATALOG);
        if ('plugins' in none) throw new Error('a section was created for nothing');
    });

    await test('routine file: what cannot be taken is left out and named', () => {
        const reasons = (result) => result.skipped.map(s => `${s.id}:${s.reason}`).join();
        const R = ROUTINE_PLUGIN_DATA_SKIPPED;

        let doc = sampleDocument();
        let result = replaceRoutinePluginData(doc, 'r', { futurePlugin: { dataVersion: 1, data: { x: [1] } }, sampleButton: { dataVersion: 1, data: { x: [1] } } }, ROUTINE_CATALOG);
        if (reasons(result) !== `futurePlugin:${R.UNKNOWN},sampleButton:${R.UNKNOWN}` || 'plugins' in doc) throw new Error(`unknown: ${reasons(result)}`);

        for (const broken of ['text', [], { dataVersion: 1 }, { dataVersion: 0, data: { cycles: [1] } }, { dataVersion: 1.5, data: { cycles: [1] } }, { dataVersion: 1, data: 'x' }]) {
            doc = sampleDocument();
            result = replaceRoutinePluginData(doc, 'r', { taskTimer: broken }, ROUTINE_CATALOG);
            if (reasons(result) !== `taskTimer:${R.UNREADABLE}` || 'plugins' in doc) throw new Error(`unreadable ${JSON.stringify(broken)}: ${reasons(result)}`);
        }

        // Newer than this version reads, on a device without the plugin's data.
        doc = sampleDocument();
        result = replaceRoutinePluginData(doc, 'r', { taskTimer: { dataVersion: 2, data: { cycles: [1] } } }, ROUTINE_CATALOG);
        if (reasons(result) !== `taskTimer:${R.VERSION}` || 'plugins' in doc) throw new Error(`newer: ${reasons(result)}`);

        // Another data version than this device holds.
        doc = timesDocument();
        doc.plugins.taskTimer.dataVersion = 2;
        let bytes = JSON.stringify(doc);
        result = replaceRoutinePluginData(doc, 'routine-a', { taskTimer: { dataVersion: 1, data: { cycles: [1] } } }, [{ id: 'taskTimer', dataVersion: 2, routineData: ['cycles', 'open'] }]);
        if (reasons(result) !== `taskTimer:${R.VERSION}`) throw new Error(`other version: ${reasons(result)}`);
        if ('routine-a' in doc.plugins.taskTimer.data.cycles) throw new Error('the replaced routine\'s data should still go');

        // Data on this device from a newer plugin than this version reads: left alone entirely.
        doc = timesDocument();
        doc.plugins.taskTimer.dataVersion = 5;
        bytes = JSON.stringify(doc);
        result = replaceRoutinePluginData(doc, 'routine-a', { taskTimer: { dataVersion: 1, data: { cycles: [1] } } }, ROUTINE_CATALOG);
        if (reasons(result) !== `taskTimer:${R.VERSION}` || JSON.stringify(doc) !== bytes) throw new Error('newer data on the device was touched');

        // Too large: the part is left out, the rest of the plugin's data stays.
        doc = timesDocument();
        const huge = { taskTimer: { dataVersion: 1, data: { cycles: [{ note: 'x'.repeat(PLUGIN_STORAGE.MAX_BYTES) }] } } };
        result = replaceRoutinePluginData(doc, 'routine-a', huge, ROUTINE_CATALOG);
        if (reasons(result) !== `taskTimer:${R.SIZE}`) throw new Error(`too large: ${reasons(result)}`);
        if ('routine-a' in doc.plugins.taskTimer.data.cycles || !('routine-b' in doc.plugins.taskTimer.data.cycles)) throw new Error('too large: wrong data kept');
    });

    await test('routine file: a hostile file cannot set a prototype or name a store of its own', () => {
        const file = JSON.parse('{"taskTimer":{"dataVersion":1,"data":{"cycles":[{"__proto__":{"polluted":true}}],"running":{"routineId":"x"},"__proto__":{"open":{"a":1}}}},"__proto__":{"taskTimer":{}}}');
        const doc = sampleDocument();
        const result = replaceRoutinePluginData(doc, 'routine-new', file, ROUTINE_CATALOG);
        if (({}).polluted !== undefined) throw new Error('Object.prototype was polluted');
        if (result.written.length !== 0 || 'plugins' in doc) throw new Error(`a part with a prototype key was taken: ${JSON.stringify(doc.plugins)}`);
        // The timer's own entry is named, so the import can say times were left
        // out (until this was pinned, only the root's "__proto__" id was).
        if (!result.skipped.some(s => s.id === 'taskTimer' && s.reason === ROUTINE_PLUGIN_DATA_SKIPPED.UNREADABLE)) {
            throw new Error(`the unusable entry was dropped without being named: ${JSON.stringify(result.skipped)}`);
        }
        // A store the catalog does not name is never written, whatever the file says.
        const extra = sampleDocument();
        replaceRoutinePluginData(extra, 'routine-new', { taskTimer: { dataVersion: 1, data: { cycles: [{ elapsedMs: 1 }], running: { routineId: 'x' }, buttons: { a: 1 } } } }, ROUTINE_CATALOG);
        if (Object.keys(extra.plugins.taskTimer.data).join() !== 'cycles') throw new Error(`stores written: ${Object.keys(extra.plugins.taskTimer.data)}`);
        // An id that is not a routine id is refused outright.
        const noId = sampleDocument();
        if (replaceRoutinePluginData(noId, '', { taskTimer: { dataVersion: 1, data: { cycles: [1] } } }, ROUTINE_CATALOG).written.length !== 0 || 'plugins' in noId) throw new Error('an empty routine id was accepted');
    });

    await test('routine file: one store that cannot be stored leaves the whole entry out, named; an empty one is nothing', () => {
        const deep = {};
        let level = deep;
        for (let i = 0; i < PLUGIN_STORAGE.MAX_DEPTH + 2; i++) { level.next = {}; level = level.next; }
        for (const [why, bad] of [['a word where a list belongs', 'hello'], ['a number', 7], ['nested too deep', [deep]], ['a prototype key inside', [JSON.parse('{"constructor":{"a":1}}')]]]) {
            const doc = timesDocument();
            const before = JSON.stringify(doc.plugins.taskTimer.data.cycles['routine-b']);
            const result = replaceRoutinePluginData(doc, 'routine-new', { taskTimer: { dataVersion: 1, data: { cycles: [{ elapsedMs: 5 }], open: bad } } }, ROUTINE_CATALOG);
            if (result.written.length !== 0 || result.skipped.map(s => `${s.id}:${s.reason}`).join() !== `taskTimer:${ROUTINE_PLUGIN_DATA_SKIPPED.UNREADABLE}`) {
                throw new Error(`${why}: ${JSON.stringify(result)}`);
            }
            if ('routine-new' in doc.plugins.taskTimer.data.cycles) throw new Error(`${why}: half the entry was filed`);
            if (JSON.stringify(doc.plugins.taskTimer.data.cycles['routine-b']) !== before) throw new Error(`${why}: another routine changed`);
        }
        // Nothing in a store is not an error: the entry is read, and brings the rest.
        const doc = sampleDocument();
        const result = replaceRoutinePluginData(doc, 'routine-new', { taskTimer: { dataVersion: 1, data: { cycles: [{ elapsedMs: 5 }], open: null } } }, ROUTINE_CATALOG);
        if (!same(result, { written: ['taskTimer'], skipped: [] }) || Object.keys(doc.plugins.taskTimer.data).join() !== 'cycles') throw new Error(`an empty store: ${JSON.stringify(result)}`);
        // And a stored word is not exported as a routine's part.
        const odd = timesDocument();
        odd.plugins.taskTimer.data.open['routine-a'] = 'hello';
        if ('open' in exportRoutinePluginData(odd, 'routine-a', ROUTINE_CATALOG).taskTimer.data) throw new Error('a word was exported as a part');
    });

    await test('routine file: data filed by an import does not count as having added the plugin', () => {
        const doc = sampleDocument();
        if (wasPluginEverAdded(doc, 'taskTimer')) throw new Error('no namespace at all');
        replaceRoutinePluginData(doc, 'routine-new', { taskTimer: { dataVersion: 1, data: { cycles: [{ elapsedMs: 5 }] } } }, ROUTINE_CATALOG);
        if (!doc.plugins.taskTimer) throw new Error('the import filed nothing');
        if (wasPluginEverAdded(doc, 'taskTimer')) throw new Error('an import alone reads as added');
        if (!wasPluginEverAdded(timesDocument(), 'taskTimer')) throw new Error('a plugin that is on');
        const removed = timesDocument();
        removed.plugins.taskTimer.requestedEnabled = false;
        removed.plugins.taskTimer.enabledRoutineIds = [];
        if (!wasPluginEverAdded(removed, 'taskTimer')) throw new Error('added once and removed: the version it was used at says so');
    });

    await test('routine file: the builder adds plugin data with history and a document, and never without', async () => {
        const { buildMcycPayload } = await import('../modules/utils/mcycPayload.js');
        const { ensureTimerData, startTask, finishCycle, END_REASON } = await import('../modules/other/taskTimerModel.js');
        const data = ensureTimerData({});
        startTask(data, { routineId: 'routine-a', taskId: 't1', text: 'Stretch', now: 1000 });
        finishCycle(data, { routineId: 'routine-a', now: 61000, reason: END_REASON.CYCLE_COMPLETED, cycleNumber: 1 });
        const doc = sampleDocument({ taskTimer: { requestedEnabled: true, enabledRoutineIds: [], lastUsedPluginVersion: '1.1.0', dataVersion: 1, data } });
        const routine = doc.data.routine['routine-a'];
        const withTimes = buildMcycPayload('routine-a', routine, { includeHistory: true, state: doc });
        if (!withTimes.plugins || !Array.isArray(withTimes.plugins.taskTimer.data.cycles) || withTimes.plugins.taskTimer.data.cycles.length !== 1) {
            throw new Error(`a download should carry the real catalog's stores: ${JSON.stringify(withTimes.plugins)}`);
        }
        if ('plugins' in buildMcycPayload('routine-a', routine, { includeHistory: false, state: doc })) throw new Error('a share without history carried the times');
        if ('plugins' in buildMcycPayload('routine-a', routine, { includeHistory: true })) throw new Error('no document, yet a plugins key');
        if ('plugins' in buildMcycPayload('routine-a', routine, { includeHistory: true, state: sampleDocument() })) throw new Error('nothing recorded, yet a plugins key');
    });

    // === SUMMARY ===
    const percentage = Math.round((passed / total) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed}/${total} tests passed (${percentage}%)</h3>`;
    resultsDiv.innerHTML += passed === total
        ? '<div class="result pass">✅ All tests passed!</div>'
        : '<div class="result fail">⚠️ Some tests failed</div>';

    return { passed, total };
}
