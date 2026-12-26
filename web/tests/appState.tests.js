/**
 * AppState Tests
 * Tests for modules/core/appState.js
 *
 * Tests state management functionality:
 * - Module exports
 * - MiniCycleState class
 * - Initialization with race condition prevention
 * - State updates with rollback
 * - Subscribe/unsubscribe system
 * - Save with debounce
 * - Schema 2.5 validation
 * - Helper methods
 */

import {
    setupTestEnvironment,
    createMockData
} from './testHelpers.js';

// Module references - populated by dynamic import
let setAppStateDependencies, createStateManager, resetStateManager, getStateManager;

export async function runAppStateTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>AppState Tests</h2><h3>Loading module...</h3>';

    // Dynamic import with cache busting to avoid stale CDN cache
    const cacheBuster = window.testCacheBuster || Date.now();
    const module = await import(`../modules/core/appState.js?v=${cacheBuster}`);
    setAppStateDependencies = module.setAppStateDependencies;
    createStateManager = module.createStateManager;
    resetStateManager = module.resetStateManager;
    getStateManager = module.getStateManager;

    resultsDiv.innerHTML = '<h2>AppState Tests</h2><h3>Setting up mocks...</h3>';

    const env = await setupTestEnvironment();

    resultsDiv.innerHTML = '<h2>AppState Tests</h2><h3>Running tests...</h3>';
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

    // Helper to create Schema 2.5 compliant mock data
    // appState.validateStateStructure requires schemaVersion at root level
    function createSchema25MockData() {
        const baseData = createMockData();
        return {
            schemaVersion: "2.6",
            ...baseData
        };
    }

    async function test(name, testFn) {
        total.count++;
        try {
            // Reset state manager before each test
            resetStateManager();
            localStorage.clear();

            const mockSchemaData = createSchema25MockData();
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

    await test('setAppStateDependencies is a function', () => {
        if (typeof setAppStateDependencies !== 'function') {
            throw new Error('setAppStateDependencies should be a function');
        }
    });

    await test('createStateManager is a function', () => {
        if (typeof createStateManager !== 'function') {
            throw new Error('createStateManager should be a function');
        }
    });

    await test('resetStateManager is a function', () => {
        if (typeof resetStateManager !== 'function') {
            throw new Error('resetStateManager should be a function');
        }
    });

    await test('getStateManager is a function', () => {
        if (typeof getStateManager !== 'function') {
            throw new Error('getStateManager should be a function');
        }
    });

    await test('createStateManager returns state manager instance', () => {
        const stateManager = createStateManager();
        if (!stateManager) {
            throw new Error('createStateManager should return instance');
        }
    });

    await test('createStateManager returns singleton', () => {
        const first = createStateManager();
        const second = createStateManager();
        if (first !== second) {
            throw new Error('createStateManager should return same instance');
        }
    });

    await test('resetStateManager clears singleton', () => {
        const first = createStateManager();
        resetStateManager();
        const second = createStateManager();
        if (first === second) {
            throw new Error('resetStateManager should clear singleton');
        }
    });

    // === STATE MANAGER PROPERTIES ===
    resultsDiv.innerHTML += '<h4 class="test-section">🏗️ State Manager Properties</h4>';

    await test('state manager has data property', () => {
        const stateManager = createStateManager();
        if (!('data' in stateManager)) {
            throw new Error('stateManager should have data property');
        }
    });

    await test('state manager has isDirty property', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.isDirty !== 'boolean') {
            throw new Error('stateManager.isDirty should be boolean');
        }
    });

    await test('state manager has listeners Map', () => {
        const stateManager = createStateManager();
        if (!(stateManager.listeners instanceof Map)) {
            throw new Error('stateManager.listeners should be a Map');
        }
    });

    await test('state manager has SAVE_DELAY', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.SAVE_DELAY !== 'number') {
            throw new Error('stateManager.SAVE_DELAY should be a number');
        }
    });

    await test('state manager has isInitialized flag', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.isInitialized !== 'boolean') {
            throw new Error('stateManager.isInitialized should be boolean');
        }
    });

    // === INITIALIZATION ===
    resultsDiv.innerHTML += '<h4 class="test-section">🚀 Initialization</h4>';

    await test('init method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.init !== 'function') {
            throw new Error('init should be a function');
        }
    });

    await test('init returns Promise', () => {
        const stateManager = createStateManager();
        const result = stateManager.init();
        if (!(result instanceof Promise)) {
            throw new Error('init should return Promise');
        }
    });

    // ── Forward compatibility: data written by a NEWER build ─────────────────
    // Reproduced Sep 2026 before these guards: init treated a 2.6 document as
    // invalid (first-run screen over intact data), and a tab with 2.5 in memory
    // SAVED over the newer document. Every guard here refuses to touch it.
    const newerDoc = () => ({
        schemaVersion: '2.7',
        metadata: { createdAt: 1, lastModified: 5, schemaVersion: '2.7', totalRoutinesCreated: 1 },
        settings: { theme: 'default' },
        data: { routine: { future: { id: 'future', title: 'Future', tasks: [], cycleCount: 42, autoReset: true, deleteCheckedTasks: false, recurringTemplates: {} } } },
        appState: { activeRoutineId: 'future' }, userProgress: { cyclesCompleted: 42 }
    });

    await test('init refuses to adopt newer-version data and leaves storage byte-identical', async () => {
        const raw = JSON.stringify(newerDoc());
        localStorage.setItem('miniCycleData', raw);
        const warnings = [];
        const sm = createStateManager({ showNotification: (msg, type) => warnings.push(`${type}: ${msg}`) });
        const result = await sm.init();
        if (result !== null || sm.get() !== null) throw new Error('newer data must not be adopted');
        if (sm.isReady()) throw new Error('state must not report ready');
        if (!sm.isBlockedByNewerData() || sm.isBlockedByNewerData().version !== '2.7') {
            throw new Error(`block flag should carry the version, got ${JSON.stringify(sm.isBlockedByNewerData())}`);
        }
        if (localStorage.getItem('miniCycleData') !== raw) throw new Error('storage was modified by init (recovery must not run on newer data)');
        if (warnings.length !== 1 || !/newer version/i.test(warnings[0])) throw new Error(`expected one newer-version warning, got ${JSON.stringify(warnings)}`);
    });

    await test('REGRESSION: the deferred start-up save cannot write over a newer build\'s data', async () => {
        // init() fills missing task fields and saves them at the next idle moment.
        // That save was a bare setItem — none of save()'s checks — so a newer
        // build's document written in between was replaced with this older one.
        const doc = createMockData();
        const rid = doc.appState.activeRoutineId;
        if (!rid || !doc.data.routine[rid]) throw new Error('fixture: mock data has no active routine');
        doc.data.routine[rid].tasks = [{ id: 't1', text: 'needs its fields filled', completed: false }];
        localStorage.setItem('miniCycleData', JSON.stringify(doc));
        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        if (!sm.isReady()) throw new Error('fixture: data should load');

        // A newer build (another tab) saves before the idle moment arrives.
        const raw = JSON.stringify(newerDoc());
        localStorage.setItem('miniCycleData', raw);
        await new Promise(r => setTimeout(r, 2500)); // past DEBOUNCE.STATE_SAVE_IDLE_TIMEOUT
        if (localStorage.getItem('miniCycleData') !== raw) throw new Error('the start-up save wrote over the newer build\'s data');
    });

    await test('REGRESSION: damaged data + full storage: the original is never written over until it is saved as a file', async () => {
        // Recovery copies the damaged text aside before repairing. When that copy
        // failed (storage full — a common cause of a damaged save), the repair
        // was written over the ONLY copy. Now saving is held until the user saves
        // the original as a file. Fake storage: the copy-aside key is refused.
        const damaged = '{"schemaVersion":"2.6","data":{"routine":{"r1":{"title":"My routine","tasks":[{"text":"Buy mi';
        localStorage.setItem('miniCycleData', damaged);
        const fullStorage = {
            getItem: (k) => localStorage.getItem(k),
            removeItem: (k) => localStorage.removeItem(k),
            key: (i) => localStorage.key(i),
            get length() { return localStorage.length; },
            setItem: (k, v) => {
                if (k.includes('_corrupted_')) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
                localStorage.setItem(k, v);
            }
        };
        const notes = [];
        let savedText = null;   // the "file" — no real download from a test
        const sm = createStateManager({
            storage: fullStorage,
            showNotification: (msg, type, _d, opts) => notes.push({ msg, type, action: opts?.actionButton }),
            saveFile: async ({ text }) => { savedText = text; return true; }
        });
        await sm.init();
        if (!sm.isReady()) throw new Error('the app should still run on a repaired copy in memory');
        if (localStorage.getItem('miniCycleData') !== damaged) throw new Error('start-up wrote over the only copy of the damaged data');

        await sm.update(state => { state.settings.theme = 'edited-while-held'; }, true);
        if (localStorage.getItem('miniCycleData') !== damaged) throw new Error('a save wrote over the only copy of the damaged data');
        const warning = notes.find(n => n.type === 'warning' && n.action);
        if (!warning) throw new Error(`no warning with a save-a-copy button: ${JSON.stringify(notes.map(n => n.msg))}`);

        // The user saves the copy: the hold lifts and the held edit is saved.
        const lifted = await sm.saveHeldDamagedOriginal();
        if (!lifted) throw new Error('saving the copy did not lift the hold');
        if (savedText !== damaged) throw new Error('the file saved was not the damaged original');
        const stored = JSON.parse(localStorage.getItem('miniCycleData'));
        if (stored?.settings?.theme !== 'edited-while-held') throw new Error('the edit made while held was not saved once the hold lifted');
    });

    // ── 2.6 routine-key repair at boot (Nov 2026) ────────────────────────────
    const PRE_PREFIX = 'miniCycleData_pre-migration_';
    const clearPreCopies = () => Object.keys(localStorage).filter(k => k.startsWith(PRE_PREFIX)).forEach(k => localStorage.removeItem(k));

    await test('boot re-keys a title-keyed routine by its id, keeps a copy first, and persists at once', async () => {
        clearPreCopies();
        const doc = createMockData();
        const routine = doc.data.routine['cycle-main'];
        delete doc.data.routine['cycle-main'];
        doc.data.routine['Main Cycle'] = { ...routine, id: 'cycle_123', title: 'Main Cycle' };
        doc.appState.activeRoutineId = 'Main Cycle';
        const raw = JSON.stringify(doc);
        localStorage.setItem('miniCycleData', raw);

        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        if (!sm.isReady()) throw new Error('a title-keyed 2.6 document should still load');
        const live = sm.get();
        if (Object.keys(live.data.routine).includes('Main Cycle')) throw new Error('still keyed by its title');
        if (live.appState.activeRoutineId !== 'cycle_123') throw new Error(`active id ${live.appState.activeRoutineId}, expected the routine's own id`);
        if (live.data.routine.cycle_123?.title !== 'Main Cycle') throw new Error('title lost');
        if (live.data.routine.cycle_123.tasks.length !== routine.tasks.length) throw new Error('tasks lost');

        const stored = JSON.parse(localStorage.getItem('miniCycleData'));
        if (!stored.data.routine.cycle_123) throw new Error('the repair was not written back at once');
        const copies = Object.keys(localStorage).filter(k => k.startsWith(PRE_PREFIX));
        if (copies.length !== 1) throw new Error(`expected one pre-repair copy, got ${copies.length}`);
        if (localStorage.getItem(copies[0]) !== raw) throw new Error('the copy is not the raw stored document');

        if (JSON.stringify(sm.repairedRoutineKeysThisBoot) !== JSON.stringify([['Main Cycle', 'cycle_123']])) {
            throw new Error(`repair flag ${JSON.stringify(sm.repairedRoutineKeysThisBoot)}`);
        }
        if (sm.migratedThisBoot) throw new Error('a key repair is not a migration (that flag clears ALL undo history)');
        clearPreCopies();
    });

    await test('a 2.6 document already keyed by id is adopted untouched (no copy, no flag)', async () => {
        clearPreCopies();
        const raw = JSON.stringify(createMockData());
        localStorage.setItem('miniCycleData', raw);
        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        if (!sm.isReady()) throw new Error('fixture should load');
        if (sm.repairedRoutineKeysThisBoot) throw new Error('a clean document was repaired');
        if (Object.keys(localStorage).some(k => k.startsWith(PRE_PREFIX))) throw new Error('a copy was kept for a clean document');
        if (!sm.get().data.routine['cycle-main']) throw new Error('an id-keyed routine moved');
    });

    // Each copy is a full copy of the data in the same quota; Settings shows only the newest.
    const titleKeyedRaw = () => {
        const doc = createMockData();
        const routine = doc.data.routine['cycle-main'];
        delete doc.data.routine['cycle-main'];
        doc.data.routine['Main Cycle'] = { ...routine, id: 'cycle_123', title: 'Main Cycle' };
        doc.appState.activeRoutineId = 'Main Cycle';
        return JSON.stringify(doc);
    };

    await test('a new pre-migration copy replaces the older ones (only the newest is kept)', async () => {
        clearPreCopies();
        localStorage.setItem(`${PRE_PREFIX}1000`, '{"old":"september"}');
        localStorage.setItem(`${PRE_PREFIX}2000`, '{"old":"october"}');
        const raw = titleKeyedRaw();
        localStorage.setItem('miniCycleData', raw);
        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        if (!sm.repairedRoutineKeysThisBoot) throw new Error('fixture should need the key repair');
        const copies = Object.keys(localStorage).filter(k => k.startsWith(PRE_PREFIX));
        if (copies.length !== 1) throw new Error(`expected only the newest copy, got ${JSON.stringify(copies)}`);
        if (localStorage.getItem(copies[0]) !== raw) throw new Error('the copy kept is not the one just written');
        clearPreCopies();
    });

    await test('when the new copy cannot be written, the older copy is kept', async () => {
        clearPreCopies();
        localStorage.setItem(`${PRE_PREFIX}1000`, '{"old":"september"}');
        localStorage.setItem('miniCycleData', titleKeyedRaw());
        const fullStorage = {
            getItem: (k) => localStorage.getItem(k),
            removeItem: (k) => localStorage.removeItem(k),
            key: (i) => localStorage.key(i),
            get length() { return localStorage.length; },
            setItem: (k, v) => {
                if (k.startsWith(PRE_PREFIX)) { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
                localStorage.setItem(k, v);
            }
        };
        const sm = createStateManager({ storage: fullStorage, showNotification: () => {} });
        await sm.init();
        if (!sm.isReady()) throw new Error('the repair should still run without a new copy');
        if (localStorage.getItem(`${PRE_PREFIX}1000`) !== '{"old":"september"}') throw new Error('the only copy was removed although no new one was written');
        clearPreCopies();
    });

    // ── retiring the legacy colour themes at boot (Nov 2026) ─────────────────
    await test('boot retires a legacy colour theme to its preset; one copy covers both repairs', async () => {
        clearPreCopies();
        const doc = createMockData();
        const routine = doc.data.routine['cycle-main'];
        delete doc.data.routine['cycle-main'];
        doc.data.routine['Main Cycle'] = { ...routine, id: 'cycle_123', title: 'Main Cycle' };
        doc.appState.activeRoutineId = 'Main Cycle';
        doc.settings = { ...doc.settings, theme: 'golden-glow' };
        const raw = JSON.stringify(doc);
        localStorage.setItem('miniCycleData', raw);

        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        if (!sm.isReady()) throw new Error('should load');
        const settings = sm.get().settings;
        if (settings.theme !== 'default') throw new Error(`theme ${settings.theme}`);
        if (settings.customColors?.preset !== 'goldenGlow' || !settings.customColors.appBg) throw new Error(`customColors ${JSON.stringify(settings.customColors)}`);
        if (sm.retiredLegacyThemeThisBoot?.preset !== 'goldenGlow') throw new Error(`flag ${JSON.stringify(sm.retiredLegacyThemeThisBoot)}`);
        if (!sm.repairedRoutineKeysThisBoot) throw new Error('the routine-key repair did not run alongside');

        const stored = JSON.parse(localStorage.getItem('miniCycleData'));
        if (stored.settings.theme !== 'default' || stored.settings.customColors?.preset !== 'goldenGlow') throw new Error('the retirement was not written back at once');
        const copies = Object.keys(localStorage).filter(k => k.startsWith(PRE_PREFIX));
        if (copies.length !== 1) throw new Error(`expected one copy for both repairs, got ${copies.length}`);
        if (localStorage.getItem(copies[0]) !== raw) throw new Error('the copy is not the raw stored document');
        if (sm.migratedThisBoot) throw new Error('a theme retirement is not a migration');
        clearPreCopies();
    });

    await test('boot keeps a user\'s own colours when it retires their legacy theme', async () => {
        clearPreCopies();
        const doc = createMockData();
        doc.settings = { ...doc.settings, theme: 'dark-ocean', customColors: { appBg: '#123456' } };
        localStorage.setItem('miniCycleData', JSON.stringify(doc));
        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        const settings = sm.get().settings;
        if (settings.theme !== 'default') throw new Error(`theme ${settings.theme}`);
        if (JSON.stringify(settings.customColors) !== JSON.stringify({ appBg: '#123456' })) throw new Error(`customColors ${JSON.stringify(settings.customColors)}`);
        if (!sm.retiredLegacyThemeThisBoot?.keptCustomColors) throw new Error(`flag ${JSON.stringify(sm.retiredLegacyThemeThisBoot)}`);
        if (sm.repairedRoutineKeysThisBoot) throw new Error('an id-keyed document had its keys repaired');
        clearPreCopies();
    });

    await test('save() refuses to write over newer-version data written by another tab', async () => {
        localStorage.setItem('miniCycleData', JSON.stringify({ ...createMockData(), schemaVersion: '2.6' }));
        const warnings = [];
        const sm = createStateManager({ showNotification: (msg, type) => warnings.push(`${type}: ${msg}`) });
        await sm.init();
        if (!sm.isReady()) throw new Error('fixture: 2.5 data should load');

        // Another tab (a newer build) replaces storage.
        const raw = JSON.stringify(newerDoc());
        localStorage.setItem('miniCycleData', raw);

        // This stale tab has a dirty edit and tries to save it.
        sm.data.settings.theme = 'stale-edit';
        sm.isDirty = true;
        sm.save();

        if (localStorage.getItem('miniCycleData') !== raw) throw new Error('save() overwrote the newer document');
        if (!sm.isDirty) throw new Error('the unsaved edit must stay dirty — it was not written');
        if (!sm.isBlockedByNewerData()) throw new Error('save() should latch the block');
        sm.isDirty = true;
        sm.save(); // a second save must not warn again
        if (warnings.filter(w => /newer version/i.test(w)).length !== 1) throw new Error(`expected exactly one warning, got ${JSON.stringify(warnings)}`);
    });

    await test('a cross-tab write of newer-version data is not adopted', async () => {
        localStorage.setItem('miniCycleData', JSON.stringify({ ...createMockData(), schemaVersion: '2.6' }));
        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        if (!sm.isReady()) throw new Error('fixture: 2.5 data should load');
        const before = JSON.stringify(sm.get());
        window.dispatchEvent(new StorageEvent('storage', { key: 'miniCycleData', newValue: JSON.stringify(newerDoc()) }));
        await new Promise(r => setTimeout(r, 50));
        if (JSON.stringify(sm.get()) !== before) throw new Error('in-memory state changed on a newer-version cross-tab write');
        if (!sm.isBlockedByNewerData()) throw new Error('the cross-tab write should latch the block so later saves refuse');
    });

    await test('init loads existing Schema 2.5 data', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        if (!stateManager.data) {
            throw new Error('init should load data');
        }
        if (stateManager.data.schemaVersion !== '2.6') {
            throw new Error('Should load Schema 2.6 data');
        }
    });

    await test('init sets isInitialized to true', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        if (stateManager.isInitialized !== true) {
            throw new Error('init should set isInitialized to true');
        }
    });

    await test('init prevents race conditions with multiple calls', async () => {
        const stateManager = createStateManager();

        // Call init multiple times simultaneously
        const [result1, result2, result3] = await Promise.all([
            stateManager.init(),
            stateManager.init(),
            stateManager.init()
        ]);

        // All should return the same data
        if (result1 !== result2 || result2 !== result3) {
            throw new Error('Multiple init calls should return same data');
        }
    });

    await test('isReady method works correctly', async () => {
        const stateManager = createStateManager();

        if (stateManager.isReady()) {
            throw new Error('isReady should be false before init');
        }

        await stateManager.init();

        if (!stateManager.isReady()) {
            throw new Error('isReady should be true after init');
        }
    });

    await test('get method returns data', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        const data = stateManager.get();
        if (!data) {
            throw new Error('get should return data');
        }
        if (data !== stateManager.data) {
            throw new Error('get should return same reference as data property');
        }
    });

    // === SCHEMA VALIDATION ===
    resultsDiv.innerHTML += '<h4 class="test-section">📋 Schema Validation</h4>';

    await test('validateStateStructure method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.validateStateStructure !== 'function') {
            throw new Error('validateStateStructure should be a function');
        }
    });

    await test('validateStateStructure validates correct data', () => {
        const stateManager = createStateManager();
        const validData = createSchema25MockData();

        const result = stateManager.validateStateStructure(validData);
        if (result !== true) {
            throw new Error('Should validate correct Schema 2.5 data');
        }
    });

    await test('validateStateStructure rejects invalid schemaVersion', () => {
        const stateManager = createStateManager();
        const invalidData = createSchema25MockData();
        invalidData.schemaVersion = '1.0';

        const result = stateManager.validateStateStructure(invalidData);
        if (result !== false) {
            throw new Error('Should reject wrong schema version');
        }
    });

    await test('validateStateStructure rejects missing data property', () => {
        const stateManager = createStateManager();
        const invalidData = { schemaVersion: '2.6', appState: {} };

        const result = stateManager.validateStateStructure(invalidData);
        if (result) {
            throw new Error('Should reject missing data property');
        }
    });

    await test('validateStateStructure rejects missing appState', () => {
        const stateManager = createStateManager();
        const invalidData = { schemaVersion: '2.6', data: { routine: {} } };

        const result = stateManager.validateStateStructure(invalidData);
        if (result) {
            throw new Error('Should reject missing appState');
        }
    });

    await test('validateStateStructure rejects null', () => {
        const stateManager = createStateManager();
        const result = stateManager.validateStateStructure(null);
        if (result) {
            throw new Error('Should reject null');
        }
    });

    // === STATE UPDATES ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔄 State Updates</h4>';

    await test('update method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.update !== 'function') {
            throw new Error('update should be a function');
        }
    });

    await test('update modifies state', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        const originalTheme = stateManager.data.settings.theme;
        await stateManager.update(state => {
            state.settings.theme = 'dark';
        });

        if (stateManager.data.settings.theme !== 'dark') {
            throw new Error('update should modify state');
        }
    });

    await test('update sets isDirty flag', async () => {
        const stateManager = createStateManager();
        await stateManager.init();
        stateManager.isDirty = false;

        await stateManager.update(state => {
            state.settings.theme = 'modified';
        });

        if (!stateManager.isDirty) {
            throw new Error('update should set isDirty to true');
        }
    });

    await test('update updates lastModified timestamp', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        const originalTimestamp = stateManager.data.metadata.lastModified;
        await new Promise(r => setTimeout(r, 10)); // Small delay

        await stateManager.update(state => {
            state.settings.theme = 'changed';
        });

        if (stateManager.data.metadata.lastModified <= originalTimestamp) {
            throw new Error('update should update lastModified');
        }
    });

    await test('update rollback on error', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        const originalTheme = stateManager.data.settings.theme;

        try {
            await stateManager.update(state => {
                state.settings.theme = 'will-fail';
                throw new Error('Intentional error');
            });
        } catch (e) {
            // Expected
        }

        if (stateManager.data.settings.theme !== originalTheme) {
            throw new Error('update should rollback on error');
        }
    });

    await test('update rollback notifies subscribers with the restored state', async () => {
        // A producer can half-mutate the live tree before it throws; the rollback
        // restores the clone. Subscribers must hear about it, or the screen keeps
        // showing a change that no longer exists (STATE_TRUTH_MIGRATION #7).
        const stateManager = createStateManager();
        await stateManager.init();
        const originalTheme = stateManager.data.settings.theme;
        const seen = [];
        stateManager.subscribe('rollback-redraw', (newData, oldData) => seen.push({ newTheme: newData.settings.theme, oldTheme: oldData.settings.theme }));

        try {
            await stateManager.update(state => {
                state.settings.theme = 'will-fail';
                throw new Error('Intentional error');
            });
        } catch (e) { /* expected */ }

        if (seen.length !== 1) throw new Error(`subscribers should be notified exactly once on rollback, got ${seen.length}`);
        if (seen[0].newTheme !== originalTheme) throw new Error(`newData should be the RESTORED state (${originalTheme}), got ${seen[0].newTheme}`);
        if (seen[0].oldTheme !== 'will-fail') throw new Error('oldData should be the abandoned half-mutation');
    });

    await test('setAppStateDependencies keeps getter-style deps live', () => {
        // The old spread read the getter at SET time — here, while it was still
        // null — so the instance fell back to a no-op notifier. defineProperties
        // keeps the getter, and the instance sees whatever it returns when built.
        let notifier = null;
        setAppStateDependencies({ get showNotification() { return notifier; } });
        notifier = () => 'late-bound';
        try {
            resetStateManager();
            const sm = createStateManager();
            if (sm.deps.showNotification() !== 'late-bound') {
                throw new Error('a getter dep set before its value existed should still bind late');
            }
        } finally {
            setAppStateDependencies({ showNotification: () => {} });
            resetStateManager();
        }
    });

    await test('update returns result from updateFn', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        const result = await stateManager.update(state => {
            return 'custom-result';
        });

        if (result !== 'custom-result') {
            throw new Error('update should return updateFn result');
        }
    });

    // === SAVE FUNCTIONALITY ===
    resultsDiv.innerHTML += '<h4 class="test-section">💾 Save Functionality</h4>';

    await test('save method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.save !== 'function') {
            throw new Error('save should be a function');
        }
    });

    await test('forceSave method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.forceSave !== 'function') {
            throw new Error('forceSave should be a function');
        }
    });

    await test('scheduleSave method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.scheduleSave !== 'function') {
            throw new Error('scheduleSave should be a function');
        }
    });

    await test('save skips when not dirty', async () => {
        const stateManager = createStateManager();
        await stateManager.init();
        stateManager.isDirty = false;

        const beforeSave = localStorage.getItem('miniCycleData');
        stateManager.save();
        const afterSave = localStorage.getItem('miniCycleData');

        // Should not have changed
        if (beforeSave !== afterSave) {
            throw new Error('save should skip when not dirty');
        }
    });

    await test('save persists when dirty', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        // Modify data and mark dirty
        stateManager.data.settings.theme = 'test-save-theme';
        stateManager.isDirty = true;
        stateManager.save();

        const stored = JSON.parse(localStorage.getItem('miniCycleData'));
        if (stored.settings.theme !== 'test-save-theme') {
            throw new Error('save should persist dirty changes');
        }
    });

    // Review F-001: a full store used to stack a new PERSISTENT warning on
    // every debounced save. Quota now notifies once per episode, keeps isDirty
    // set (the data truly wasn't written), and re-arms after a successful save.
    await test('quota exhaustion notifies once per episode and re-arms on recovery (review F-001)', async () => {
        resetStateManager();
        const warnings = [];
        let failWrites = false;
        const quotaStorage = {
            getItem: (k) => localStorage.getItem(k),
            setItem: (k, v) => {
                if (failWrites) {
                    const e = new Error('quota');
                    e.name = 'QuotaExceededError';
                    throw e;
                }
                localStorage.setItem(k, v);
            },
            removeItem: (k) => localStorage.removeItem(k)
        };
        const sm = createStateManager({
            storage: quotaStorage,
            showNotification: (msg, type) => { if (type === 'warning') warnings.push(msg); }
        });
        await sm.init();

        failWrites = true;
        sm.data.settings.theme = 'quota-test';
        sm.isDirty = true;
        sm.save();
        sm.isDirty = true;
        sm.save(); // second failing save in the SAME episode
        if (warnings.length !== 1) throw new Error(`expected 1 quota warning across the episode, got ${warnings.length}`);
        if (!sm.isDirty) throw new Error('isDirty must stay set — the data was not written');

        failWrites = false;
        sm.isDirty = true;
        sm.save(); // store recovered — episode over, notifier re-armed

        failWrites = true;
        sm.isDirty = true;
        sm.save(); // NEW episode must notify again
        if (warnings.length !== 2) throw new Error(`a later quota episode must notify again, got ${warnings.length}`);

        resetStateManager(); // don't leak the throwing storage into later tests
    });

    await test('save clears isDirty flag', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        stateManager.data.settings.theme = 'test';
        stateManager.isDirty = true;
        stateManager.save();

        if (stateManager.isDirty !== false) {
            throw new Error('save should clear isDirty flag');
        }
    });

    await test('save conflict path notifies subscribers + warns user (no silent state swap)', async () => {
        // Regression guard (drift-review v2 §1.1): when another context saves newer
        // data while we hold unsaved changes, save() adopts the stored data to avoid
        // clobbering it. It used to do so WITHOUT notifyListeners() or a user warning —
        // the UI kept rendering the just-discarded edits until an unrelated redraw
        // dropped them silently. Must mirror the storage-event handler: warn + notify.
        const stateManager = createStateManager();
        await stateManager.init();

        // Our in-memory timestamp.
        const ourTs = 1000000;
        if (!stateManager.data.metadata) stateManager.data.metadata = {};
        stateManager.data.metadata.lastModified = ourTs;

        // Newer data appears in storage from "another tab" — diff well over the 1s
        // CONCURRENT_MOD_CONFLICT threshold, with a marker to detect adoption.
        const storedTs = ourTs + 5000;
        // Must be structurally valid Schema 2.5 — save() now refuses to adopt
        // malformed stored data (a real tab write always carries schemaVersion).
        localStorage.setItem('miniCycleData', JSON.stringify({
            schemaVersion: "2.6",
            metadata: { lastModified: storedTs },
            settings: { theme: 'from-other-tab' },
            data: { routine: {} },
            appState: { activeRoutineId: null }
        }));

        let notified = false;
        const listener = () => { notified = true; };
        stateManager.subscribe('conflict-test', listener);
        let warned = false;
        stateManager.deps.showNotification = () => { warned = true; };

        // Reset in case subscribe invoked the listener once on registration.
        notified = false;

        stateManager.isDirty = true;
        stateManager.save();

        if (stateManager.data.settings.theme !== 'from-other-tab') {
            throw new Error('conflict path should adopt the newer stored data');
        }
        if (stateManager.isDirty !== false) {
            throw new Error('conflict path should clear isDirty');
        }
        if (!notified) {
            throw new Error('conflict path MUST notify subscribers so the UI redraws (this was the bug)');
        }
        if (!warned) {
            throw new Error('conflict path should warn the user their unsaved changes were superseded');
        }

        stateManager.unsubscribe('conflict-test', listener);
    });

    await test('save conflict path never adopts malformed stored data (overwrites it instead)', async () => {
        // Companion to the adoption test above: a newer-timestamped but structurally
        // invalid write in storage (corrupt tab, partial write) must NOT replace valid
        // in-memory state — save() proceeds and overwrites the bad data.
        const stateManager = createStateManager();
        await stateManager.init();

        const ourTs = 1000000;
        if (!stateManager.data.metadata) stateManager.data.metadata = {};
        stateManager.data.metadata.lastModified = ourTs;
        stateManager.data.settings.theme = 'ours-and-valid';

        // Newer but missing schemaVersion → fails validateStateStructure.
        localStorage.setItem('miniCycleData', JSON.stringify({
            metadata: { lastModified: ourTs + 5000 },
            settings: { theme: 'corrupt-newer' },
            data: { routine: {} },
            appState: { activeRoutineId: null }
        }));

        stateManager.isDirty = true;
        stateManager.save();

        if (stateManager.data.settings.theme !== 'ours-and-valid') {
            throw new Error('malformed stored data must never be adopted');
        }
        const persisted = JSON.parse(localStorage.getItem('miniCycleData'));
        if (persisted.settings.theme !== 'ours-and-valid') {
            throw new Error('save should proceed and overwrite the malformed stored data');
        }
    });

    // ── Two tabs saving at the same moment (Dec 2026 review) ──────────────
    // Each tab keeps its own copy of localStorage and hears of another tab's
    // write a moment later, and lastModified is the EDIT time; so two tabs
    // saving at once were ordered wrong, the later edit wrote over the earlier
    // save, and the other tab's task vanished without a word. Writes are now
    // named (metadata.saveId, basedOn) and judged by identity.
    const namedDoc = (saveId, basedOn, theme, lastModified) => {
        const d = createMockData();
        d.metadata = { ...(d.metadata || {}), lastModified, lastModifiedBy: 'tab-other', saveId, basedOn };
        d.settings.theme = theme;
        return d;
    };

    await test('a save never writes over a named write this tab has not seen, even one with an older edit time', async () => {
        localStorage.setItem('miniCycleData', JSON.stringify(createMockData()));
        const warnings = [];
        const sm = createStateManager({ showNotification: (msg, type) => warnings.push(`${type}: ${msg}`) });
        await sm.init();
        sm.update(d => { d.settings.theme = 'ours'; });
        // Another tab's save lands first; its edit time is OLDER than ours.
        const theirs = namedDoc('other-1', null, 'theirs', sm.get().metadata.lastModified - 1);
        localStorage.setItem('miniCycleData', JSON.stringify(theirs));
        sm.save();
        const stored = JSON.parse(localStorage.getItem('miniCycleData'));
        if (stored.metadata.saveId !== 'other-1') throw new Error('the other tab\'s write was saved over');
        if (sm.get().settings.theme !== 'theirs') throw new Error('this tab did not adopt the stored document');
        if (!warnings.some(w => /another tab/i.test(w))) throw new Error(`expected the other-tab warning, got ${JSON.stringify(warnings)}`);
    });

    await test('a later write not based on this tab\'s save is adopted and announced; one based on it is adopted quietly', async () => {
        localStorage.setItem('miniCycleData', JSON.stringify(createMockData()));
        const warnings = [];
        const sm = createStateManager({ showNotification: (msg, type) => warnings.push(`${type}: ${msg}`) });
        await sm.init();
        sm.update(d => { d.settings.theme = 'mine'; });
        sm.save();
        const mine = JSON.parse(localStorage.getItem('miniCycleData')).metadata.saveId;
        if (!mine) throw new Error('save() did not name its write');

        // Based on our save: the other tab saw it, nothing of ours is lost.
        const followUp = namedDoc('other-2', mine, 'built-on-mine', Date.now() + 10);
        localStorage.setItem('miniCycleData', JSON.stringify(followUp));
        sm._storageHandler({ key: 'miniCycleData', newValue: JSON.stringify(followUp) });
        if (sm.get().settings.theme !== 'built-on-mine') throw new Error('a later write was not adopted');
        if (warnings.length) throw new Error(`a write that included ours warned: ${JSON.stringify(warnings)}`);

        // Our next save, then a write made WITHOUT seeing it (same base as ours).
        sm.update(d => { d.settings.theme = 'mine-again'; });
        sm.save();
        const mine2 = JSON.parse(localStorage.getItem('miniCycleData')).metadata.saveId;
        const clobber = namedDoc('other-3', 'other-2', 'clobbered', Date.now() - 50);
        localStorage.setItem('miniCycleData', JSON.stringify(clobber));
        sm._storageHandler({ key: 'miniCycleData', newValue: JSON.stringify(clobber) });
        if (sm.get().settings.theme !== 'clobbered') throw new Error('the stored document was not adopted: the tabs now disagree');
        if (!warnings.some(w => /same moment/i.test(w))) throw new Error(`overwritten save not announced: ${JSON.stringify(warnings)} (ours was ${mine2})`);
    });

    await test('an event for an earlier write does not undo this tab\'s later one still in storage', async () => {
        localStorage.setItem('miniCycleData', JSON.stringify(createMockData()));
        const sm = createStateManager({ showNotification: () => {} });
        await sm.init();
        sm.update(d => { d.settings.theme = 'final'; });
        sm.save();   // this tab's write is the one in storage
        const earlier = namedDoc('other-early', null, 'early', Date.now() - 100);
        sm._storageHandler({ key: 'miniCycleData', newValue: JSON.stringify(earlier) });
        if (sm.get().settings.theme !== 'final') throw new Error('adopted the earlier write over the stored one');
    });

    await test('cross-tab storage adoption passes adopted state to subscribers (not undefined)', async () => {
        // Regression guard (Aug 2026 external review, Finding 1): the storage-event
        // handler adopted newer data from another tab and then called
        // notifyListeners() with NO arguments — every subscriber received
        // (undefined, undefined). undoRedoManager guards on newState?.data?.routine
        // and silently skipped its snapshot; dailyResetManager compared
        // newActive !== oldActive on two undefineds and skipped its resync. The
        // other two adoption sites already passed (oldData, newData); this third
        // site had missed the same fix. Browser tests can't dispatch a real
        // cross-tab StorageEvent (same-tab writes don't fire it), so we invoke
        // the captured handler directly with a synthetic event — exactly the
        // seam the handler exposes for this purpose.
        const stateManager = createStateManager();
        await stateManager.init();

        const ourTs = 1000000;
        if (!stateManager.data.metadata) stateManager.data.metadata = {};
        stateManager.data.metadata.lastModified = ourTs;
        stateManager.data.settings.theme = 'pre-adoption';

        if (typeof stateManager._storageHandler !== 'function') {
            throw new Error('expected init() to capture _storageHandler for the storage event');
        }

        const externalData = {
            schemaVersion: "2.6",
            metadata: { lastModified: ourTs + 5000 },
            settings: { theme: 'adopted-from-other-tab' },
            data: { routine: {} },
            appState: { activeRoutineId: null }
        };

        let receivedNew, receivedOld, callCount = 0;
        const listener = (newState, oldState) => {
            callCount++;
            receivedNew = newState;
            receivedOld = oldState;
        };
        stateManager.subscribe('cross-tab-args-test', listener);
        callCount = 0; // ignore any registration-time invocation

        stateManager._storageHandler({
            key: 'miniCycleData',
            newValue: JSON.stringify(externalData)
        });

        if (stateManager.data.settings.theme !== 'adopted-from-other-tab') {
            throw new Error('handler should adopt the newer external data');
        }
        if (callCount === 0) {
            throw new Error('adoption must notify subscribers');
        }
        if (!receivedNew || receivedNew.settings?.theme !== 'adopted-from-other-tab') {
            throw new Error(`subscriber must receive the ADOPTED state as newState, got: ${JSON.stringify(receivedNew)?.slice(0, 60)} (this was the bug — bare notifyListeners() delivered undefined)`);
        }
        if (!receivedOld || receivedOld.settings?.theme !== 'pre-adoption') {
            throw new Error('subscriber must receive the pre-adoption state as oldState');
        }

        stateManager.unsubscribe('cross-tab-args-test', listener);
    });

    await test('another tab\'s save reaches subscribers marked external; a change made here does not', async () => {
        // Undo drops its stale steps on the external mark — see undoRedoManager.
        const stateManager = createStateManager();
        await stateManager.init();
        if (!stateManager.data.metadata) stateManager.data.metadata = {};
        stateManager.data.metadata.lastModified = 1000000;
        const metas = [];
        const listener = (_n, _o, meta) => metas.push(meta);
        stateManager.subscribe('external-mark-test', listener);
        metas.length = 0;
        try {
            await stateManager.update(state => { state.settings.theme = 'made-here'; });
            stateManager._storageHandler({
                key: 'miniCycleData',
                newValue: JSON.stringify({
                    schemaVersion: "2.6",
                    metadata: { lastModified: Date.now() + 60000 },
                    settings: { theme: 'from-other-tab' },
                    data: { routine: {} },
                    appState: { activeRoutineId: null }
                })
            });
        } finally {
            stateManager.unsubscribe('external-mark-test', listener);
        }
        if (metas.length < 2) throw new Error(`expected two notifications, got ${metas.length}`);
        if (metas[0]?.external) throw new Error('a change made in this tab was marked external');
        if (metas[metas.length - 1]?.external !== true) throw new Error(`the adoption was not marked external: ${JSON.stringify(metas)}`);
    });

    await test('adoptNewerStoredData takes another tab\'s newer save before its storage event arrives', async () => {
        // The recurring watcher calls this once it holds the cross-tab lock: the
        // other tab's write is already in storage, its event may not be here yet.
        const stateManager = createStateManager();
        await stateManager.init();
        if (!stateManager.data.metadata) stateManager.data.metadata = {};
        stateManager.data.metadata.lastModified = 1000000;
        stateManager.data.settings.theme = 'ours';
        const metas = [];
        const listener = (_n, _o, meta) => metas.push(meta);
        stateManager.subscribe('adopt-newer-test', listener);
        metas.length = 0;
        const doc = (lastModified, theme) => JSON.stringify({
            schemaVersion: "2.6",
            metadata: { lastModified, lastModifiedBy: 'tab-other' },
            settings: { theme },
            data: { routine: {} },
            appState: { activeRoutineId: null }
        });
        try {
            localStorage.setItem('miniCycleData', doc(900000, 'older-elsewhere'));
            if (stateManager.adoptNewerStoredData() !== false) throw new Error('an OLDER stored save must not be adopted');
            if (stateManager.data.settings.theme !== 'ours') throw new Error('state changed on an older save');

            localStorage.setItem('miniCycleData', doc(2000000, 'newer-elsewhere'));
            if (stateManager.adoptNewerStoredData() !== true) throw new Error('a newer stored save must be adopted');
            if (stateManager.data.settings.theme !== 'newer-elsewhere') throw new Error('the newer save was not adopted');
            if (metas[metas.length - 1]?.external !== true) throw new Error('the adoption must reach subscribers marked external');

            // Its storage event arriving afterwards finds nothing newer.
            if (stateManager.adoptNewerStoredData() !== false) throw new Error('the same save must not be adopted twice');

            // An empty store never drops in-memory state from a read.
            localStorage.removeItem('miniCycleData');
            if (stateManager.adoptNewerStoredData() !== false || !stateManager.data) throw new Error('an empty store must leave the state alone');
        } finally {
            stateManager.unsubscribe('adopt-newer-test', listener);
        }
    });

    await test('flushes a pending save on pagehide and visibilitychange→hidden (iOS unload safety)', async () => {
        // beforeunload is unreliable on iOS (not fired on background/swipe-away), so
        // the debounced save must also flush on pagehide and when the tab is hidden.
        // (drift-review v2 §1.2)
        const stateManager = createStateManager();
        await stateManager.init();

        // Dirty change with a PENDING (not-yet-fired) debounced save the handler must flush.
        const makeDirtyPending = (marker) => {
            stateManager.data.settings.theme = marker;
            stateManager.isDirty = true;
            stateManager.saveTimeout = setTimeout(() => {}, 10000);
        };
        const persistedTheme = () => JSON.parse(localStorage.getItem('miniCycleData')).settings.theme;

        // 1) pagehide flushes.
        makeDirtyPending('flushed-on-pagehide');
        window.dispatchEvent(new Event('pagehide'));
        if (stateManager.isDirty !== false) throw new Error('pagehide should flush the pending save');
        if (persistedTheme() !== 'flushed-on-pagehide') throw new Error('pagehide flush should persist the change');
        if (stateManager.saveTimeout !== null) throw new Error('pagehide flush should clear the pending save timer');

        // 2) visibilitychange flushes only on the hidden edge (visible must NOT).
        const origViz = Object.getOwnPropertyDescriptor(document, 'visibilityState');
        try {
            makeDirtyPending('flushed-on-hidden');
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
            document.dispatchEvent(new Event('visibilitychange'));
            if (stateManager.isDirty !== true) throw new Error('visibilitychange while VISIBLE must not flush');

            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
            document.dispatchEvent(new Event('visibilitychange'));
            if (stateManager.isDirty !== false) throw new Error('visibilitychange→hidden should flush the pending save');
            if (persistedTheme() !== 'flushed-on-hidden') throw new Error('hidden flush should persist the change');
        } finally {
            if (origViz) Object.defineProperty(document, 'visibilityState', origViz);
            else delete document.visibilityState;
        }

        stateManager.destroy();
    });

    await test('data-repaired notice is quantified (recovered routine count, no leftover placeholders)', async () => {
        // §2.3: replaces the vague "some recent changes may be missing" with a count.
        const stateManager = createStateManager();
        await stateManager.init();
        let shown = null;
        stateManager.deps.showNotification = (msg) => { shown = msg; };

        stateManager._notifyDataRepaired({
            data: { data: { routine: { a: {}, b: {} } } },
            backupKey: 'miniCycleData_corrupted_1'
        });

        if (!shown) throw new Error('should show a notification');
        if (/\{count\}|\{routines\}/.test(shown)) throw new Error('placeholders must be interpolated, not literal: ' + shown);
        if (!/\b2\b/.test(shown)) throw new Error('should report the recovered routine count (2): ' + shown);
        if (!/routines/.test(shown)) throw new Error('should pluralize the noun (routines): ' + shown);

        stateManager.destroy();
    });

    // === SUBSCRIPTION SYSTEM ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔔 Subscription System</h4>';

    await test('subscribe method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.subscribe !== 'function') {
            throw new Error('subscribe should be a function');
        }
    });

    await test('unsubscribe method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.unsubscribe !== 'function') {
            throw new Error('unsubscribe should be a function');
        }
    });

    await test('safeSubscribe method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.safeSubscribe !== 'function') {
            throw new Error('safeSubscribe should be a function');
        }
    });

    await test('subscribe adds callback', () => {
        const stateManager = createStateManager();
        const callback = () => {};

        const initialCount = stateManager.getListenerCount('test-key');
        stateManager.subscribe('test-key', callback);

        if (stateManager.getListenerCount('test-key') !== initialCount + 1) {
            throw new Error('subscribe should add callback');
        }
    });

    await test('unsubscribe removes callback', () => {
        const stateManager = createStateManager();
        const callback = () => {};

        stateManager.subscribe('test-key', callback);
        const beforeCount = stateManager.getListenerCount('test-key');

        stateManager.unsubscribe('test-key', callback);

        if (stateManager.getListenerCount('test-key') !== beforeCount - 1) {
            throw new Error('unsubscribe should remove callback');
        }
    });

    await test('unsubscribe returns false for unknown key', () => {
        const stateManager = createStateManager();
        const result = stateManager.unsubscribe('nonexistent-key', () => {});

        if (result !== false) {
            throw new Error('unsubscribe should return false for unknown key');
        }
    });

    await test('unsubscribe returns false for unknown callback', () => {
        const stateManager = createStateManager();
        stateManager.subscribe('test-key', () => {});

        const result = stateManager.unsubscribe('test-key', () => {});
        if (result !== false) {
            throw new Error('unsubscribe should return false for unknown callback');
        }
    });

    await test('safeSubscribe prevents duplicates', () => {
        const stateManager = createStateManager();
        const callback = () => {};

        stateManager.safeSubscribe('test-key', callback);
        stateManager.safeSubscribe('test-key', callback);
        stateManager.safeSubscribe('test-key', callback);

        if (stateManager.getListenerCount('test-key') !== 1) {
            throw new Error('safeSubscribe should prevent duplicates');
        }
    });

    await test('unsubscribeAll removes all callbacks for key', () => {
        const stateManager = createStateManager();

        stateManager.subscribe('test-key', () => {});
        stateManager.subscribe('test-key', () => {});
        stateManager.subscribe('test-key', () => {});

        const count = stateManager.unsubscribeAll('test-key');

        if (count !== 3) {
            throw new Error('unsubscribeAll should return correct count');
        }
        if (stateManager.getListenerCount('test-key') !== 0) {
            throw new Error('unsubscribeAll should remove all callbacks');
        }
    });

    await test('getListenerCount returns correct count', () => {
        const stateManager = createStateManager();

        stateManager.subscribe('key1', () => {});
        stateManager.subscribe('key1', () => {});
        stateManager.subscribe('key2', () => {});

        if (stateManager.getListenerCount('key1') !== 2) {
            throw new Error('getListenerCount should return 2 for key1');
        }
        if (stateManager.getListenerCount('key2') !== 1) {
            throw new Error('getListenerCount should return 1 for key2');
        }
        if (stateManager.getListenerCount() !== 3) {
            throw new Error('getListenerCount should return 3 total');
        }
    });

    await test('notifyListeners calls callbacks on update', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        let callbackCalled = false;
        stateManager.subscribe('test', () => {
            callbackCalled = true;
        });

        await stateManager.update(state => {
            state.settings.theme = 'notify-test';
        });

        if (!callbackCalled) {
            throw new Error('notifyListeners should call callbacks');
        }
    });

    await test('notifyListeners passes old and new data', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        let receivedOldData = null;
        let receivedNewData = null;

        stateManager.subscribe('test', (newData, oldData) => {
            receivedOldData = oldData;
            receivedNewData = newData;
        });

        stateManager.data.settings.theme = 'old-theme';
        await stateManager.update(state => {
            state.settings.theme = 'new-theme';
        });

        if (!receivedOldData || !receivedNewData) {
            throw new Error('Callback should receive old and new data');
        }
        if (receivedNewData.settings.theme !== 'new-theme') {
            throw new Error('newData should have updated value');
        }
    });

    // === HELPER METHODS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Helper Methods</h4>';

    await test('getActiveCycle method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.getActiveCycle !== 'function') {
            throw new Error('getActiveCycle should be a function');
        }
    });

    await test('getActiveCycle returns active cycle', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        const activeCycle = stateManager.getActiveCycle();

        if (!activeCycle) {
            throw new Error('getActiveCycle should return cycle');
        }
        if (!activeCycle.name) {
            throw new Error('Active cycle should have name');
        }
    });

    await test('getActiveCycle returns null when no data', () => {
        const stateManager = createStateManager();
        stateManager.data = null;

        const result = stateManager.getActiveCycle();
        if (result !== null) {
            throw new Error('getActiveCycle should return null when no data');
        }
    });

    await test('getTasks method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.getTasks !== 'function') {
            throw new Error('getTasks should be a function');
        }
    });

    await test('getTasks returns tasks array', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        const tasks = stateManager.getTasks();

        if (!Array.isArray(tasks)) {
            throw new Error('getTasks should return array');
        }
    });

    await test('setActiveCycle method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.setActiveCycle !== 'function') {
            throw new Error('setActiveCycle should be a function');
        }
    });

    await test('setActiveCycle updates activeRoutineId', async () => {
        const stateManager = createStateManager();
        await stateManager.init();

        // Add a second cycle
        stateManager.data.data.routine['new-cycle'] = {
            id: 'new-cycle',
            name: 'New Cycle',
            tasks: []
        };

        await stateManager.setActiveCycle('new-cycle');

        if (stateManager.data.appState.activeRoutineId !== 'new-cycle') {
            throw new Error('setActiveCycle should update activeRoutineId');
        }
    });

    // Two tests here exercised a local initial-state factory on the state manager.
    // It was unreachable — nothing called it, and the dep slot its fallback fed is
    // never invoked — so it drifted out of sync with the real factory while these
    // kept passing. Method and tests removed; the equivalent shape assertions now
    // run against migrationManager's factory in state.tests.js, which is the one a
    // new user actually gets.

    await test('createMinimalFallbackState method exists', () => {
        const stateManager = createStateManager();
        if (typeof stateManager.createMinimalFallbackState !== 'function') {
            throw new Error('createMinimalFallbackState should be a function');
        }
    });

    await test('createMinimalFallbackState returns valid minimal structure', () => {
        const stateManager = createStateManager();
        const minimal = stateManager.createMinimalFallbackState();

        if (minimal.schemaVersion !== '2.6') {
            throw new Error('Should have schemaVersion 2.6');
        }
        if (!minimal.data || typeof minimal.data.routine !== 'object') {
            throw new Error('Should have data.routine object');
        }
        if (!minimal.appState) {
            throw new Error('Should have appState');
        }
    });

    await test('recovered state seeds totalRoutinesCreated, so a bare ++ cannot yield NaN', () => {
        // The bug: metadata built by the recovery paths omitted this field, and
        // six call sites did `metadata.totalRoutinesCreated++`. `undefined++` is
        // NaN, which JSON.stringify persists as null — schema-invalid for a
        // field types.js declares as a number.
        //
        // This asserts the PRODUCTION object, not a replicated expression: one
        // caller assigns createMinimalFallbackState()'s result straight to
        // this.data and returns without passing it through _ensureMetadata, so
        // the seed has to live here too.
        const stateManager = createStateManager();
        const recovered = stateManager.createMinimalFallbackState();

        if (!Number.isFinite(recovered.metadata.totalRoutinesCreated)) {
            throw new Error(`fallback metadata must seed a real number, got ${JSON.stringify(recovered.metadata.totalRoutinesCreated)}`);
        }

        // Even the unguarded form the six sites used must now stay finite.
        recovered.metadata.totalRoutinesCreated++;
        if (recovered.metadata.totalRoutinesCreated !== 1) {
            throw new Error(`expected 1, got ${recovered.metadata.totalRoutinesCreated}`);
        }
        // And survive a persist round-trip as a number, not null.
        const roundTripped = JSON.parse(JSON.stringify(recovered));
        if (roundTripped.metadata.totalRoutinesCreated !== 1) {
            throw new Error(`persisted as ${JSON.stringify(roundTripped.metadata.totalRoutinesCreated)}`);
        }
    });

    await test('_ensureMetadata repairs a profile that already stored null', () => {
        // Backfill must REPAIR existing damage, not merely prevent new damage —
        // profiles that already went through `undefined++` carry null on disk.
        // Number.isFinite, not typeof: `typeof NaN === 'number'`.
        const stateManager = createStateManager();
        for (const broken of [null, undefined, NaN, 'seven', {}]) {
            const data = stateManager.createMinimalFallbackState();
            data.metadata.totalRoutinesCreated = broken;
            const fixed = stateManager._ensureMetadata(data);
            if (fixed.metadata.totalRoutinesCreated !== 0) {
                throw new Error(`${JSON.stringify(broken)} should normalize to 0, got ${JSON.stringify(fixed.metadata.totalRoutinesCreated)}`);
            }
        }
        // A real count must be left alone.
        const healthy = stateManager.createMinimalFallbackState();
        healthy.metadata.totalRoutinesCreated = 12;
        if (stateManager._ensureMetadata(healthy).metadata.totalRoutinesCreated !== 12) {
            throw new Error('an existing count must not be reset');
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
