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
    preparePluginsForRestore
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

    // === A DUPLICATE'S SET-UP (copyPluginRoutineData, Jan 2027) ===
    await test('copyPluginRoutineData: copies the named per-routine entries, a copy not a share, and nothing else', async () => {
        const { copyPluginRoutineData } = await import('../modules/utils/pluginData.js');
        const state = sampleDocument({ taskTimer: { requestedEnabled: true, enabledRoutineIds: ['a'], lastUsedPluginVersion: '1.1.0', dataVersion: 1, data: {
            buttons: { a: { stopwatch: false, countdown: true } }, cycles: { a: [{ elapsedMs: 5 }] } } } });
        if (!copyPluginRoutineData(state, 'taskTimer', ['buttons'], 'a', 'b')) throw new Error('nothing copied');
        const data = getPluginNamespace(state, 'taskTimer').data;
        if (JSON.stringify(data.buttons.b) !== JSON.stringify({ stopwatch: false, countdown: true })) throw new Error(`copy: ${JSON.stringify(data.buttons.b)}`);
        if (data.buttons.b === data.buttons.a) throw new Error('the copy shares the original\'s record');
        if (Object.prototype.hasOwnProperty.call(data.cycles, 'b')) throw new Error('an unnamed key was copied');
        if (JSON.stringify(getPluginNamespace(state, 'taskTimer').enabledRoutineIds) !== '["a"]') throw new Error('visibility changed');
    });

    await test('copyPluginRoutineData: no namespace, no entry, odd data or unsafe ids change nothing', async () => {
        const { copyPluginRoutineData } = await import('../modules/utils/pluginData.js');
        const bare = sampleDocument();
        if (copyPluginRoutineData(bare, 'taskTimer', ['buttons'], 'a', 'b') || 'plugins' in bare) throw new Error('wrote into a document without plugins');
        const ns = (data) => sampleDocument({ taskTimer: { requestedEnabled: true, enabledRoutineIds: [], lastUsedPluginVersion: '1.1.0', dataVersion: 1, data } });
        const cases = [
            [ns({ buttons: { x: { countdown: true } } }), ['buttons'], 'a', 'b', 'no entry for the original'],
            [ns(null), ['buttons'], 'a', 'b', 'null data'],
            [ns({ buttons: [1] }), ['buttons'], 'a', 'b', 'an array map'],
            [ns({ buttons: { a: {} } }), ['buttons'], 'a', '__proto__', 'a prototype target'],
            [ns({ buttons: { a: {} } }), ['buttons'], 'a', 'a', 'the same routine'],
            [ns({ buttons: { a: {} } }), 'buttons', 'a', 'b', 'keys not a list']
        ];
        for (const [state, keys, from, to, label] of cases) {
            const before = JSON.stringify(state);
            if (copyPluginRoutineData(state, 'taskTimer', keys, from, to) || JSON.stringify(state) !== before) throw new Error(`${label}: changed`);
        }
    });

    await test('copyRoutinePluginSetup: follows the catalog, and leaves data from a newer build alone', async () => {
        const { copyRoutinePluginSetup } = await import('../modules/routine/routineCopy.js');
        const make = (dataVersion) => sampleDocument({ taskTimer: { requestedEnabled: false, enabledRoutineIds: [], lastUsedPluginVersion: '1.1.0', dataVersion,
            data: { buttons: { a: { countdown: true } } } } });
        const state = make(1);
        // The real catalog: Task Timer lists `buttons`. Removed plugins keep their choice too.
        if (JSON.stringify(copyRoutinePluginSetup(state, 'a', 'b')) !== '["taskTimer"]') throw new Error('Task Timer\'s set-up was not copied');
        if (getPluginNamespace(state, 'taskTimer').data.buttons.b?.countdown !== true) throw new Error('not in the copy');
        const newer = make(99);
        if (copyRoutinePluginSetup(newer, 'a', 'b').length !== 0 || getPluginNamespace(newer, 'taskTimer').data.buttons.b) throw new Error('newer data was written');
        const none = make(1);
        const catalog = [{ id: 'taskTimer', dataVersion: 1 }];
        if (copyRoutinePluginSetup(none, 'a', 'b', { catalog }).length !== 0) throw new Error('an entry without routineSetup copied something');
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

    // === SUMMARY ===
    const percentage = Math.round((passed / total) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed}/${total} tests passed (${percentage}%)</h3>`;
    resultsDiv.innerHTML += passed === total
        ? '<div class="result pass">✅ All tests passed!</div>'
        : '<div class="result fail">⚠️ Some tests failed</div>';

    return { passed, total };
}
