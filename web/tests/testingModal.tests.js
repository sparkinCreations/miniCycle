/**
 * Testing Modal Tests
 *
 * Tests for the REAL testing-modal module functions in modules/testing/*:
 * - Core: escapeHtml, appendToTestResults / clearTestResults
 * - Diagnostics: checkDataIntegrity, validateSchema, showAppInfo, showStorageInfo
 * - Debug: getServiceWorkerInfo
 *
 * History: this suite previously re-implemented the integrity/repair/debug-report
 * logic INLINE inside each test and asserted its own copy (and asserted a mock
 * BackupManager returned what the mock defined) — it never loaded modules/testing/*,
 * so it proved nothing about the product. It now drives the real functions and asserts
 * their real output, so a regression in the testing modal would actually fail here.
 */

export async function runTestingModalTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>Testing Modal Tests</h2><h3>Loading real modules...</h3>';
    let passed = { count: 0 }, total = { count: 0 };

    // --- Load the REAL testing-modal modules under test -------------------------
    // NOTE: import WITHOUT a ?v= cache-buster. The diagnostics/debug sub-modules import
    // testing-modal-core.js unversioned (`from './testing-modal-core.js'`), so a
    // cache-busted core here would be a DIFFERENT instance than the one they read —
    // our setTestingModalCoreDependencies() would wire deps the sub-modules never see.
    let core, diagnostics, debug, analysis;
    try {
        core = await import('../modules/testing/testing-modal-core.js');
        diagnostics = await import('../modules/testing/testing-modal-diagnostics.js');
        debug = await import('../modules/testing/testing-modal-debug.js');
        analysis = await import('../modules/testing/testing-modal-analysis.js');
    } catch (e) {
        resultsDiv.innerHTML = `<h2>Testing Modal Tests</h2><div class="result fail">Failed to import modules/testing/*: ${e.message}</div>`;
        return { passed: 0, total: 1 };
    }

    const { escapeHtml, appendToTestResults, clearTestResults, setTestingModalCoreDependencies } = core;
    const { checkDataIntegrity, validateSchema, showAppInfo, showStorageInfo, dryRunSchema26Migration } = diagnostics;
    const { getServiceWorkerInfo } = debug;

    // DOM_IDS.TESTING_OUTPUT === 'testing-output' — the element the modules write into.
    const OUTPUT_ID = 'testing-output';

    // Configurable mock AppState — tests swap `mockState` to exercise integrity branches.
    // Shaped like PRODUCTION data, deliberately. This fixture used to carry
    // `metadata.version` and a per-cycle `schemaVersion` — neither of which the
    // app ever writes. Tests asserted on those invented fields and so passed
    // while the real code was broken: validateSchema's cycle check could never
    // fire on real data, and showAppInfo silently fell through to the schema
    // version. Keep this honest to what createInitialSchemaData produces.
    function cleanState() {
        return {
            schemaVersion: '2.6',
            metadata: { schemaVersion: '2.6', lastModified: Date.now() },
            data: { routine: {
                    'test-cycle': {
                        id: 'test-cycle',   // a routine's key is its id (repairRoutineKeys)
                        title: 'Test Routine',
                        tasks: [
                            { id: 't1', text: 'Task one', completed: false, schemaVersion: 2 },
                            { id: 't2', text: 'Task two', completed: true, schemaVersion: 2 }
                        ]
                    }
                }
            },
            appState: { activeRoutineId: 'test-cycle' },
            settings: {}
        };
    }
    // A 2.5 document — the migration's INPUT — for the dry-run tests.
    function legacyState() {
        return {
            schemaVersion: '2.5',
            metadata: { schemaVersion: '2.5', lastModified: Date.now() },
            data: {
                cycles: {
                    'test-cycle': {
                        title: 'Test Routine',
                        tasks: [
                            { id: 't1', text: 'Task one', completed: false, schemaVersion: 2 },
                            { id: 't2', text: 'Task two', completed: true, schemaVersion: 2 }
                        ]
                    }
                }
            },
            appState: { activeCycleId: 'test-cycle' },
            settings: {}
        };
    }
    let mockState = cleanState();
    const mockAppState = {
        isReady: () => true,
        wasClearedElsewhere: () => false,
        get: () => mockState,
        update: (fn) => fn(mockState)
    };

    // Wire the real core deps once (sub-modules read AppState via getDeps()).
    setTestingModalCoreDependencies({
        AppState: mockAppState,
        showNotification: () => {},
        notifications: null
    });

    // Ensure the output element exists; track whether we created it so cleanup is exact.
    let createdOutput = false;
    function ensureOutput() {
        let el = document.getElementById(OUTPUT_ID);
        if (!el) {
            el = document.createElement('div');
            el.id = OUTPUT_ID;
            document.body.appendChild(el);
            createdOutput = true;
        }
        el.textContent = '';
        return el;
    }
    function outputText() {
        return document.getElementById(OUTPUT_ID)?.textContent || '';
    }

    async function test(name, testFn) {
        total.count++;
        try {
            mockState = cleanState();  // reset per test
            ensureOutput();
            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        }
    }

    resultsDiv.innerHTML = '<h2>Testing Modal Tests</h2><h3>Running tests...</h3>';

    // =====================================================
    // Core: escapeHtml (pure)
    // =====================================================
    resultsDiv.innerHTML += '<h4>🔒 escapeHtml (XSS-safe)</h4>';

    await test('escapeHtml neutralizes angle brackets', () => {
        if (escapeHtml('<script>alert(1)</script>') !== '&lt;script&gt;alert(1)&lt;&#x2F;script&gt;') {
            throw new Error(`got "${escapeHtml('<script>alert(1)</script>')}"`);
        }
    });

    await test('escapeHtml escapes ampersand, quotes, apostrophe and slash', () => {
        if (escapeHtml('a & b') !== 'a &amp; b') throw new Error('& not escaped');
        if (escapeHtml('say "hi"') !== 'say &quot;hi&quot;') throw new Error('double quote not escaped');
        if (escapeHtml("it's") !== 'it&#x27;s') throw new Error('apostrophe not escaped');
        if (escapeHtml('a/b') !== 'a&#x2F;b') throw new Error('slash not escaped');
    });

    await test('escapeHtml returns non-strings unchanged', () => {
        if (escapeHtml(42) !== 42) throw new Error('number should pass through');
        if (escapeHtml(null) !== null) throw new Error('null should pass through');
    });

    // =====================================================
    // Core: appendToTestResults / clearTestResults (DOM contract)
    // =====================================================
    resultsDiv.innerHTML += '<h4>📝 Results Output</h4>';

    await test('appendToTestResults concatenates into the output element', () => {
        appendToTestResults('line-a\n');
        appendToTestResults('line-b\n');
        const text = outputText();
        if (!text.includes('line-a') || !text.includes('line-b')) throw new Error(`missing appended text: "${text}"`);
        if (text.indexOf('line-a') > text.indexOf('line-b')) throw new Error('append order should be preserved');
    });

    await test('clearTestResults empties the output element', () => {
        appendToTestResults('something\n');
        if (outputText() === '') throw new Error('precondition: output should be non-empty');
        clearTestResults();
        if (outputText() !== '') throw new Error('clearTestResults should empty the output');
    });

    // =====================================================
    // Diagnostics: the checks (diagnosticChecks.js) and the buttons that draw them
    // (Dec 2026: the Full Diagnostic said "healthy" while this tab was cut off
    // from its data and three other tabs rewrote it several times a second)
    // =====================================================
    resultsDiv.innerHTML += '<h4>🩺 Diagnostic checks</h4>';
    const checks = await import('../modules/testing/diagnosticChecks.js');
    const { getLabel } = await import('../modules/labels/labelResolver.js');
    const keysOf = (findings) => findings.map(f => f.key);
    const has = (findings, key, level) => findings.some(f => f.key === key && (!level || f.level === level));

    await test('tab connection: a tab with saved data but none loaded is a problem, with "refresh"', () => {
        const cut = checks.checkTabConnection({ ready: false, storedRaw: '{"schemaVersion":"2.6"}' });
        if (!has(cut, 'diagnostic.tabNotConnected', 'problem') || cut[0].fix !== 'diagnostic.fixRefreshTab') throw new Error(JSON.stringify(cut));
        if (!has(checks.checkTabConnection({ ready: true, storedRaw: '{}' }), 'diagnostic.tabConnected', 'ok')) throw new Error('a ready tab is connected');
        if (!has(checks.checkTabConnection({ ready: false, storedRaw: null }), 'diagnostic.tabNoData', 'ok')) throw new Error('a first launch is not a problem');
        // Cleared in another tab, then read again: ready, but the screen is stale.
        if (!has(checks.checkTabConnection({ ready: true, storedRaw: '{}', clearedElsewhere: true }), 'diagnostic.tabClearedElsewhere', 'problem')) throw new Error('a clear elsewhere not reported');
    });

    await test('other tabs: counts only the data key, names the tabs, and calls a burst a loop', async () => {
        const target = new EventTarget();
        const watching = checks.watchOtherTabWrites(target, 60);
        const save = (tab) => { const e = new Event('storage'); e.key = 'miniCycleData'; e.newValue = JSON.stringify({ metadata: { lastModifiedBy: tab } }); target.dispatchEvent(e); };
        ['a', 'b', 'a', 'c', 'b', 'a'].forEach(save);
        const other = new Event('storage'); other.key = 'somethingElse'; target.dispatchEvent(other);
        const removed = new Event('storage'); removed.key = 'miniCycleData'; removed.newValue = null; target.dispatchEvent(removed);
        const watched = await watching;
        if (watched.writes !== 7 || watched.tabs !== 3) throw new Error(`watched ${JSON.stringify(watched)}, expected 7 writes by 3 tabs`);
        if (!has(checks.checkOtherTabs(watched, 3), 'diagnostic.otherTabsLoop', 'problem')) throw new Error('7 saves in one watch is a loop');
        if (!has(checks.checkOtherTabs({ writes: 2, tabs: 1 }, 3), 'diagnostic.otherTabsSome', 'ok')) throw new Error('two saves are another tab in use');
        if (!has(checks.checkOtherTabs({ writes: 0, tabs: 0 }, 3), 'diagnostic.otherTabsQuiet', 'ok')) throw new Error('no saves is quiet');
    });

    await test('integrity: a sound document says so; no open routine and a missing one are problems', () => {
        if (!has(checks.checkIntegrity(cleanState()), 'diagnostic.dataSound', 'ok')) throw new Error(JSON.stringify(checks.checkIntegrity(cleanState())));
        const none = cleanState(); none.appState.activeRoutineId = null;
        if (!has(checks.checkIntegrity(none), 'diagnostic.noOpenRoutine', 'problem')) throw new Error('no open routine not flagged');
        const gone = cleanState(); gone.appState.activeRoutineId = 'routine-gone';
        if (!has(checks.checkIntegrity(gone), 'diagnostic.openRoutineMissing', 'problem')) throw new Error('missing open routine not flagged');
        const empty = cleanState(); empty.data.routine = {}; empty.appState.activeRoutineId = null;
        if (!has(checks.checkIntegrity(empty), 'diagnostic.noRoutines', 'ok')) throw new Error('an empty document is not a problem by itself');
    });

    await test('integrity: duplicate ids, missing ids and names, unnamed templates, bad priority and clearing, key ≠ id', () => {
        const st = cleanState();
        const r = st.data.routine['test-cycle'];
        r.tasks.push({ id: 't1', text: 'Same id', schemaVersion: 2 }, { text: 'No id', schemaVersion: 2 }, { id: 't9', text: ' ', priority: 'urgent', autoClear: 'yes', schemaVersion: 2 });
        r.recurringTemplates = { t1: { text: 'Fine' }, gone: { text: '' } };
        st.data.routine['Titled Key'] = { id: 'routine-x', title: 'Mis-keyed', tasks: [] };
        const found = checks.checkIntegrity(st);
        for (const key of ['diagnostic.taskDuplicateIds', 'diagnostic.taskNoId', 'diagnostic.taskNoText', 'diagnostic.templateNoName', 'diagnostic.taskBadPriority', 'diagnostic.taskBadClearing', 'diagnostic.routineKeyMismatch']) {
            if (!keysOf(found).includes(key)) throw new Error(`${key} not reported: ${keysOf(found).join(', ')}`);
        }
        // A template whose task is not in the list is normal: it returns on schedule.
        const cleared = cleanState(); cleared.data.routine['test-cycle'].recurringTemplates = { 'cleared-task': { text: 'Water plants' } };
        if (!has(checks.checkIntegrity(cleared), 'diagnostic.dataSound', 'ok')) throw new Error('a cleared recurring task was flagged');
    });

    await test('format and storage: an old document or old tasks, and storage near full, are flagged', () => {
        if (!has(checks.checkSchema(cleanState()), 'diagnostic.schemaCurrent', 'ok')) throw new Error('current format not ok');
        const old = cleanState(); old.schemaVersion = '2.5';
        if (!has(checks.checkSchema(old), 'diagnostic.schemaOld', 'warning')) throw new Error('old format not flagged');
        const oldTasks = cleanState(); delete oldTasks.data.routine['test-cycle'].tasks[0].schemaVersion;
        const t = checks.checkSchema(oldTasks).find(f => f.key === 'diagnostic.tasksOldFormat');
        if (!t || t.vars.count !== 1) throw new Error('an older-format task not counted');
        if (!has(checks.checkStorage(90, 100), 'diagnostic.storageTight', 'warning') || !has(checks.checkStorage(10, 100), 'diagnostic.storageOk', 'ok')) throw new Error('storage thresholds');
    });

    await test('Full Diagnostic: a cut-off tab is a problem with what to do, never "healthy"', async () => {
        const realState = localStorage.getItem('miniCycleData');
        localStorage.setItem('miniCycleData', JSON.stringify(cleanState()));
        setTestingModalCoreDependencies({ AppState: { isReady: () => false, wasClearedElsewhere: () => false, get: () => null, update: async () => {} } });
        try {
            const findings = await diagnostics.runHealthCheck();
            const text = outputText();
            if (!has(findings, 'diagnostic.tabNotConnected', 'problem')) throw new Error(`not reported: ${keysOf(findings).join(', ')}`);
            if (text.includes(getLabel('diagnostic.verdictHealthy'))) throw new Error('said healthy');
            if (!text.includes(getLabel('diagnostic.fixRefreshTab'))) throw new Error('no "what to do"');
            if (!diagnostics.getLastDiagnosticReport()?.includes(getLabel('diagnostic.tabNotConnected'))) throw new Error('report not kept for the debug package');
        } finally {
            setTestingModalCoreDependencies({ AppState: mockAppState });
            if (realState === null) localStorage.removeItem('miniCycleData'); else localStorage.setItem('miniCycleData', realState);
        }
    });

    await test('Check Data Integrity and Validate Schema draw the same checks, at once', () => {
        diagnostics.checkDataIntegrity();
        if (!outputText().includes(getLabel('diagnostic.dataSound', { count: 1, vars: { count: 1 } }))) throw new Error(`integrity: "${outputText()}"`);
        ensureOutput();
        mockState.data.routine['test-cycle'].tasks[1].schemaVersion = 1;
        diagnostics.validateSchema();
        if (!outputText().includes(getLabel('diagnostic.tasksOldFormat', { count: 1, vars: { count: 1 } }))) throw new Error(`schema: "${outputText()}"`);
    });

    // =====================================================
    // Repair Corrupted Data: never "healthy" without having looked
    // =====================================================
    resultsDiv.innerHTML += '<h4>🔧 Repair Corrupted Data</h4>';

    await test('REGRESSION: in a tab cut off from its data, the repair says so and changes nothing', async () => {
        const realState = localStorage.getItem('miniCycleData');
        const stored = JSON.stringify(cleanState());
        localStorage.setItem('miniCycleData', stored);
        let updates = 0;
        setTestingModalCoreDependencies({ AppState: { isReady: () => false, wasClearedElsewhere: () => false, get: () => null, update: async () => { updates++; } } });
        try {
            analysis.repairData();
            await new Promise(r => setTimeout(r, 50));
            const text = outputText();
            if (!text.includes(getLabel('diagnostic.repairNotConnected'))) throw new Error(`got: "${text}"`);
            if (/healthy/i.test(text) || text.includes(getLabel('notify.analysisNoRepairs'))) throw new Error('reported a result without having looked');
            if (updates !== 0 || localStorage.getItem('miniCycleData') !== stored) throw new Error('something was written');
        } finally {
            setTestingModalCoreDependencies({ AppState: mockAppState });
            if (realState === null) localStorage.removeItem('miniCycleData'); else localStorage.setItem('miniCycleData', realState);
        }
    });

    await test('repair: opens a routine when none is open, gives a duplicate its own id, and adds no `mode`', async () => {
        // Not keyed 'test-cycle': the repair offers to remove that key as leftover test data.
        const routine0 = mockState.data.routine['test-cycle'];
        mockState.data.routine = { 'routine-a': { ...routine0, id: 'routine-a' } };
        mockState.appState.activeRoutineId = null;
        mockState.data.routine['routine-a'].tasks.push({ id: 't1', text: 'Twin', completed: false, schemaVersion: 2 });
        setTestingModalCoreDependencies({ AppState: { isReady: () => true, wasClearedElsewhere: () => false, get: () => mockState, update: async (fn) => fn(mockState) }, backupManager: { createManualBackup: async () => ({}) } });
        try {
            analysis.repairData();
            await new Promise(r => setTimeout(r, 100));
            const routine = mockState.data.routine['routine-a'];
            if (mockState.appState.activeRoutineId !== 'routine-a') throw new Error(`no routine opened: ${outputText()}`);
            const ids = routine.tasks.map(t => t.id);
            if (new Set(ids).size !== ids.length || ids[0] !== 't1') throw new Error(`ids ${ids.join(',')}: the first keeps t1, the twin gets its own`);
            if ('mode' in routine) throw new Error('wrote the retired `mode` field');
            if ('settings' in mockState.data) throw new Error('wrote settings under data (they live at the top)');
            if (/settings object/i.test(outputText())) throw new Error('reported a settings repair that is not one');
        } finally {
            setTestingModalCoreDependencies({ AppState: mockAppState, backupManager: null });
        }
    });

    // =====================================================
    // Diagnostics: dryRunSchema26Migration (real, sync, never writes)
    // =====================================================
    resultsDiv.innerHTML += '<h4>Migration dry run</h4>';

    await test('dry run reports the routines, tasks and levels it would migrate and passes its own checks', () => {
        mockState = legacyState();
        mockState.data.cycles['test-cycle'].tasks[0].highPriority = true;
        mockState.data.cycles['test-cycle'].tasks[0].priorityColor = '#facc15';
        const before = JSON.stringify(mockState);
        const report = dryRunSchema26Migration();
        const text = outputText();
        if (!report || report.migrated !== true) throw new Error(`expected a migrated report, got ${JSON.stringify(report)}`);
        if (!text.includes('Routines: 1 re-keyed')) throw new Error(`routine line missing: "${text}"`);
        if (!text.includes('Tasks: 2,')) throw new Error(`task line missing: "${text}"`);
        if (!text.includes('medium 1')) throw new Error(`level count missing: "${text}"`);
        if (!text.includes('PASS')) throw new Error(`checks did not pass: "${text}"`);
        if (report.problems.length !== 0) throw new Error(`problems: ${report.problems.join('; ')}`);
        if (JSON.stringify(mockState) !== before) throw new Error('the live state was modified by a DRY run');
    });

    await test('dry run says there is nothing to migrate for a 2.6 document', () => {
        mockState.schemaVersion = '2.6';
        mockState.metadata.schemaVersion = '2.6';
        const report = dryRunSchema26Migration();
        if (!report || report.migrated !== false || report.kind !== 'current') throw new Error(JSON.stringify(report));
        if (!outputText().includes('nothing to migrate')) throw new Error(outputText());
    });

    await test('dry run reports a migration failure instead of throwing', () => {
        // metadata says 2.5 but the document itself carries no version: the
        // migration refuses it, and the diagnostic must say so, not crash.
        mockState = legacyState();
        delete mockState.schemaVersion;
        const report = dryRunSchema26Migration();
        if (!report || report.migrated !== false || !report.error) throw new Error(JSON.stringify(report));
        if (!outputText().includes('FAILED')) throw new Error(outputText());
    });

    await test('dry run ignores option ids in taskOptionButtons but still catches a task-level key', () => {
        // Real data, Sep 2026: every routine with a customised option bar carries
        // taskOptionButtons.highPriority / .deleteWhenComplete — option IDS, not
        // task fields. They must not count; a task field of the same name must.
        mockState = legacyState();
        mockState.data.cycles['test-cycle'].taskOptionButtons = { highPriority: true, deleteWhenComplete: false, dueDate: true };
        const clean = dryRunSchema26Migration();
        if (!clean || clean.problems.length !== 0) throw new Error(`option ids counted as stale: ${JSON.stringify(clean?.problems)}`);
        if (!outputText().includes('PASS')) throw new Error(outputText());
        ensureOutput();
        mockState.data.cycles['test-cycle'].leftovers = [{ deleteWhenComplete: true }];
        const dirty = dryRunSchema26Migration();
        if (!dirty || !dirty.problems.some(p => p.includes('leftovers[0].deleteWhenComplete'))) throw new Error(JSON.stringify(dirty?.problems));
    });

    await test('dry run flags a stale 2.5 key the migration leaves behind', () => {
        // A container the migration does not walk (a made-up one) keeps its 2.5
        // field, and the deep scan must report it. This is what proves the scan
        // is real rather than a constant PASS.
        mockState = legacyState();
        mockState.data.cycles['test-cycle'].somethingNew = [{ highPriority: true }];
        const report = dryRunSchema26Migration();
        if (!report || !report.problems.some(p => p.includes('stale 2.5 key'))) throw new Error(JSON.stringify(report));
        if (!outputText().includes('PROBLEM')) throw new Error(outputText());
    });

    // =====================================================
    // Diagnostics: showAppInfo / showStorageInfo (real, sync)
    // =====================================================
    resultsDiv.innerHTML += '<h4>ℹ️ Info Displays</h4>';

    await test('showAppInfo reports the REAL app version, not the schema version', () => {
        // It used to print `metadata.version || metadata.schemaVersion`, and
        // metadata has no `version` — so it showed "Version: 2.5" beside
        // "Schema Version: 2.5" and the actual app version appeared nowhere.
        // Anyone filing a bug from this panel reported the wrong number.
        showAppInfo();
        const text = outputText();
        const appVersion = globalThis.APP_VERSION;
        if (!appVersion) throw new Error('precondition: APP_VERSION not loaded in this environment');
        if (!text.includes(`App Version: ${appVersion}`)) {
            throw new Error(`expected the real app version ${appVersion}, got: "${text}"`);
        }
        if (!text.includes('Schema Version: 2.6')) throw new Error('expected schema version line');
        // Compare the LINE, not a substring. `text.includes('App Version: 2.5')`
        // is true for "App Version: 2.500" — so this guard fired spuriously for
        // every release in the 2.5xx range the moment the counter reached it
        // (found at v2.501; latent since the test was written).
        const appVersionLine = text.split('\n').map(l => l.trim())
            .find(l => l.startsWith('App Version:'));
        if (appVersionLine === `App Version: ${mockState.metadata.schemaVersion}`) {
            throw new Error('app version must not fall back to the schema version');
        }
        if (!text.includes('miniCycle')) throw new Error('expected app name');
    });

    await test('showStorageInfo prints key count and usage', () => {
        showStorageInfo();
        const text = outputText();
        if (!text.includes('Keys Stored:')) throw new Error('expected key count line');
        if (!text.includes('Storage Used:')) throw new Error('expected storage used line');
        if (!/Usage: [\d.]+%/.test(text)) throw new Error(`expected a usage percentage, got: "${text}"`);
        // Limit must come from the app's quota logic, not a hardcoded 5MB.
        if (!/Estimated Limit: [\d.]+ MB/.test(text)) throw new Error('expected an estimated limit line');
    });

    // One storage meter. The same data used to read 37 KB in the switcher's bar,
    // 36.6 KB here, 22 KB in the debug report and 18.2 KB summed in the storage
    // viewer (Oct 2026): every report now reads storageUtils.
    const storageUtils = await import('../modules/utils/storageUtils.js');
    const meter = () => storageUtils.formatBytes(storageUtils.getLocalStorageUsedBytes());

    await test('showStorageInfo reports the same storage figure as the switcher bar', () => {
        showStorageInfo();
        const text = outputText();
        if (!text.includes(`Storage Used: ${meter()}`)) throw new Error(`expected "Storage Used: ${meter()}", got: "${text}"`);
    });

    // =====================================================
    // Debug: generateDebugReport (real, sync)
    // =====================================================
    resultsDiv.innerHTML += '<h4>🐞 generateDebugReport</h4>';

    const readReport = () => {
        const text = outputText();
        const start = text.indexOf('=== DEBUG REPORT ===');
        const end = text.indexOf('====================', start + 20);
        if (start < 0 || end < 0) return null;
        return JSON.parse(text.slice(start + '=== DEBUG REPORT ==='.length, end));
    };

    await test('generateDebugReport is written at once (no 2-second wait)', () => {
        clearTestResults();
        debug.generateDebugReport();
        if (!readReport()) throw new Error(`no report in the output right after the call: "${outputText().slice(0, 200)}"`);
    });

    await test('generateDebugReport names the real app version, not "unknown"', () => {
        // It read metadata.version, a field the app never writes (the same bug
        // showAppInfo had, fixed above, in a copy that was missed).
        clearTestResults();
        debug.generateDebugReport();
        const report = readReport();
        const appVersion = globalThis.APP_VERSION;
        if (!appVersion) throw new Error('precondition: APP_VERSION not loaded in this environment');
        if (report.appInfo.version !== appVersion) throw new Error(`version ${JSON.stringify(report.appInfo.version)}, expected ${appVersion}`);
    });

    await test('generateDebugReport names the active routine', () => {
        // It read data.activeCycle, a 2.5 field; JSON.stringify dropped the undefined key.
        clearTestResults();
        debug.generateDebugReport();
        const { dataInfo } = readReport();
        if (dataInfo.activeRoutineId !== 'test-cycle') throw new Error(`activeRoutineId ${JSON.stringify(dataInfo.activeRoutineId)}`);
        if (dataInfo.activeRoutine !== 'Test Routine') throw new Error(`activeRoutine ${JSON.stringify(dataInfo.activeRoutine)}`);
    });

    await test('generateDebugReport reports the same storage figure as the switcher bar', () => {
        clearTestResults();
        debug.generateDebugReport();
        const { dataInfo } = readReport();
        if (dataInfo.storageUsed !== meter()) throw new Error(`storageUsed ${dataInfo.storageUsed}, switcher bar meter ${meter()}`);
    });

    // =====================================================
    // Debug: getServiceWorkerInfo (real, async — returns a promise)
    // =====================================================
    resultsDiv.innerHTML += '<h4>⚙️ getServiceWorkerInfo</h4>';

    await test('getServiceWorkerInfo resolves the documented info shape', async () => {
        const info = await getServiceWorkerInfo();
        if (!info || typeof info !== 'object') throw new Error('should resolve an object');
        if (typeof info.supported !== 'boolean') throw new Error('supported should be a boolean');
        if (typeof info.registered !== 'boolean') throw new Error('registered should be a boolean');
        // These keys are always present in the returned shape (null when unknown).
        for (const key of ['state', 'scope', 'version', 'scriptURL', 'updateAvailable', 'error']) {
            if (!(key in info)) throw new Error(`missing key: ${key}`);
        }
    });

    // --- Repair: test-data detection --------------------------------------------
    // "Repair Corrupted Data" ships in the Diagnostics modal behind a plain
    // Settings button, and deletes what this scan returns. Detection used to
    // include TITLE matching against 'Main Cycle' / 'Test Cycle' / 'Test Routine',
    // so a user who named a routine "Main Cycle" — plausible in an app built on
    // cycles — had it deleted with no confirmation and no backup (Aug 2026).
    await test('scanTestDataCycles never flags a user routine by its NAME', () => {
        const found = analysis.scanTestDataCycles({
            routine: {
                'id-1786-abc': { id: 'id-1786-abc', title: 'Main Cycle', name: 'Main Cycle', tasks: [] },
                'id-1786-def': { id: 'id-1786-def', title: 'Test Cycle', tasks: [] },
                'id-1786-ghi': { id: 'id-1786-ghi', title: 'Test Routine', tasks: [] },
                'id-1786-jkl': { id: 'id-1786-jkl', title: 'main cycle', tasks: [] }
            }
        });
        if (found.length !== 0) {
            throw new Error(`user routines flagged as test data: ${found.map(f => f.label).join(', ')}`);
        }
    });

    await test('scanTestDataCycles still detects the real fixture by id', () => {
        // tests/testHelpers.js seeds 'cycle-main' — ids are app-derived, never
        // user-typed, so matching on them cannot hit a real routine.
        const found = analysis.scanTestDataCycles({
            routine: {
                'cycle-main': { id: 'cycle-main', title: 'Main Cycle', name: 'Main Cycle', tasks: [] },
                'test-cycle': { id: 'test-cycle', title: 'Whatever', tasks: [] },
                'test_cycle': { id: 'test_cycle', title: 'Whatever', tasks: [] },
                'id-1786-keep': { id: 'id-1786-keep', title: 'My Real Routine', tasks: [] }
            }
        });
        const ids = found.map(f => f.id).sort();
        if (ids.join(',') !== 'cycle-main,test-cycle,test_cycle') {
            throw new Error(`expected the 3 fixture ids, got: ${ids.join(',') || '(none)'}`);
        }
        if (found.some(f => f.id === 'id-1786-keep')) throw new Error('a real routine was flagged');
    });

    await test('a repaired task id survives BOTH consumers that filter on id', () => {
        // The repair used to build ids arithmetically (Date.now() + rand + index),
        // producing a NUMBER. undoRedoManager's snapshot sanitizer keeps only
        // tasks with a string id, and the .mcyc importer requires a string
        // matching its safe-id regex — so a "repaired" task was silently dropped
        // from undo history and from exports. Both contracts are asserted here.
        const SAFE_IMPORTED_TASK_ID = /^[A-Za-z0-9._:-]{1,64}$/;   // cycleImportManager.js
        for (let i = 0; i < 5; i++) {
            const id = analysis.generateRepairedTaskId(i);
            if (typeof id !== 'string') {
                throw new Error(`id must be a string (undo sanitizer drops non-strings), got ${typeof id}`);
            }
            if (!SAFE_IMPORTED_TASK_ID.test(id)) {
                throw new Error(`id must satisfy the importer's safe-id regex, got "${id}"`);
            }
        }
        // Unique within a single repair pass (same millisecond, different index).
        const ids = new Set([0, 1, 2, 3, 4].map(i => analysis.generateRepairedTaskId(i)));
        if (ids.size !== 5) throw new Error('generated ids collided within one pass');
    });

    await test('scanTestDataCycles does not mutate the data it scans', () => {
        // The confirmation names what will be deleted, so the scan must be pure.
        const data = { routine: { 'cycle-main': { id: 'cycle-main', title: 'Main Cycle', tasks: [] } } };
        analysis.scanTestDataCycles(data);
        if (Object.keys(data.routine).length !== 1) throw new Error('scan deleted a cycle');
    });

    // --- Cleanup ---------------------------------------------------------------
    if (createdOutput) document.getElementById(OUTPUT_ID)?.remove();

    // === RESULTS ===
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">🎉 All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }
    return { passed: passed.count, total: total.count };
}
