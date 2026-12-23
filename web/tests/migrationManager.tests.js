/**
 * Migration Manager Tests
 * Tests for the boot entry and fresh-install factory. The pre-2.5 migration these
 * tests used to cover was retired Sep 2026 (docs/archive/SCHEMA_2_6_PLAN.md).
 */

// Module-level variable for dynamic import
let MigrationManager;

export async function runMigrationManagerTests(resultsDiv, isPartOfSuite = false) {
    // Dynamic import with cache busting
    const cacheBuster = window.testCacheBuster || Date.now();
    MigrationManager = await import(`../modules/routine/migrationManager.js?v=${cacheBuster}`);
    resultsDiv.innerHTML = '<h2>🔄 Migration Manager Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };

    // 🔒 SAVE REAL APP DATA ONCE before all tests run (only when running individually)
    let savedRealData = {};
    if (!isPartOfSuite) {
        const protectedKeys = ['miniCycleData', 'miniCycleStorage', 'lastUsedMiniCycle', 'miniCycleReminders'];
        protectedKeys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) {
                savedRealData[key] = value;
            }
        });
        console.log('🔒 Saved original storage for individual migration test');
    }

    // Helper to restore original data after all tests (only when running individually)
    function restoreOriginalData() {
        if (!isPartOfSuite) {
            localStorage.clear();
            sessionStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
            console.log('✅ Individual migration test completed - original storage restored');
        }
    }

    async function test(name, testFn) {
        total.count++;

        try {
            // Clear all storage before each test
            localStorage.clear();
            sessionStorage.clear();

            // ✅ AWAIT async tests
            await testFn();

            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        }
    }

    // Wrap all tests in try-finally to handle restoration properly
    try {

    // === DEPENDENCY INJECTION TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Dependency Injection</h4>';

    await test('sets dependencies correctly', () => {
        const mockDeps = {
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: (msg, type, duration) => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        };

        MigrationManager.setMigrationManagerDependencies(mockDeps);
        // If no error thrown, dependencies were set
    });

    await test('throws error when dependency missing', () => {
        // Reset dependencies
        MigrationManager.setMigrationManagerDependencies({
            storage: null,
            sessionStorage: null,
            showNotification: null,
            initialSetup: null,
            now: null,
            document: null
        });

        let thrown = false;
        try {
            MigrationManager.createInitialSchemaData();
        } catch (error) {
            if (error.message.includes('missing required dependency')) {
                thrown = true;
            }
        }

        if (!thrown) {
            throw new Error('Should have thrown error for missing dependency');
        }
    });

    await test('validates all required dependencies', () => {
        const incompleteDeps = {
            storage: localStorage,
            sessionStorage: sessionStorage,
            // Missing other dependencies
        };

        MigrationManager.setMigrationManagerDependencies(incompleteDeps);

        let thrown = false;
        try {
            MigrationManager.createInitialSchemaData();
        } catch (error) {
            if (error.message.includes('missing required dependency')) {
                thrown = true;
            }
        }

        if (!thrown) {
            throw new Error('Should validate all dependencies');
        }
    });

    // === INITIAL DATA CREATION TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🆕 Initial Data Creation</h4>';

    await test('creates valid Schema 2.5 structure', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = JSON.parse(localStorage.getItem('miniCycleData'));

        if (data.schemaVersion !== "2.6") {
            throw new Error('Invalid schema version');
        }
    });

    await test('a new document records how three dots started, so Default can return to it', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });
        localStorage.removeItem('miniCycleData');
        MigrationManager.createInitialSchemaData();
        const settings = JSON.parse(localStorage.getItem('miniCycleData')).settings;
        if (typeof settings.threeDotsAtStart !== 'boolean') throw new Error(`threeDotsAtStart should be recorded, got ${settings.threeDotsAtStart}`);
        if (settings.threeDotsAtStart !== settings.showThreeDots) throw new Error('it should be the value three dots started with');
    });

    await test('includes all required top-level keys', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = JSON.parse(localStorage.getItem('miniCycleData'));
        const requiredKeys = ['metadata', 'settings', 'data', 'appState', 'userProgress', 'customReminders'];

        requiredKeys.forEach(key => {
            if (!(key in data)) {
                throw new Error(`Missing required key: ${key}`);
            }
        });
    });

    await test('new data asks before completing a cycle with unchecked tasks', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = JSON.parse(localStorage.getItem('miniCycleData'));
        if (data.settings.confirmUncheckedCycle !== true) {
            throw new Error(`confirmUncheckedCycle is ${data.settings.confirmUncheckedCycle}, expected true for a new user`);
        }
        // Sound effects: on for new users only (existing data has no value = off).
        if (data.settings.soundEffects !== true) {
            throw new Error(`soundEffects is ${data.settings.soundEffects}, expected true for a new user`);
        }
    });

    await test('includes metadata with timestamps', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = JSON.parse(localStorage.getItem('miniCycleData'));

        if (!data.metadata.createdAt) {
            throw new Error('Missing createdAt timestamp');
        }
        if (!data.metadata.lastModified) {
            throw new Error('Missing lastModified timestamp');
        }
    });

    await test('includes empty cycles object', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = JSON.parse(localStorage.getItem('miniCycleData'));

        if (!data.data.routine || typeof data.data.routine !== 'object') {
            throw new Error('Missing or invalid cycles object');
        }
    });

    await test('includes default settings', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = JSON.parse(localStorage.getItem('miniCycleData'));

        if (data.settings.theme !== 'default') {
            throw new Error('Invalid default theme');
        }
        if (data.settings.darkMode !== false) {
            throw new Error('Invalid default darkMode');
        }
    });

    await test('saves to localStorage', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = localStorage.getItem('miniCycleData');

        if (!data) {
            throw new Error('Data not saved to localStorage');
        }
    });

    await test('includes overdueTaskStates in appState', () => {
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            sessionStorage: sessionStorage,
            showNotification: () => {},
            initialSetup: () => {},
            now: () => Date.now(),
            document: document
        });

        MigrationManager.createInitialSchemaData();

        const data = JSON.parse(localStorage.getItem('miniCycleData'));

        if (!('overdueTaskStates' in data.appState)) {
            throw new Error('Missing overdueTaskStates in appState');
        }
    });

    await test('a new phone user browses routines in Grid; a tablet or mouse user keeps Cards', () => {
        const realMatchMedia = window.matchMedia;
        const run = (device) => {
            // Each run is a fresh install: empty storage (it never writes over a document).
            localStorage.removeItem('miniCycleData');
            // Answer the two device questions createInitialSchemaData asks.
            window.matchMedia = (query) => ({
                matches: /max-width/.test(query) ? device.coarse && device.phone : /pointer: coarse/.test(query) ? device.coarse : false,
                media: query, addEventListener() {}, removeEventListener() {}
            });
            MigrationManager.setMigrationManagerDependencies({
                storage: localStorage, sessionStorage, showNotification: () => {},
                initialSetup: () => {}, now: () => Date.now(), document
            });
            MigrationManager.createInitialSchemaData();
            return JSON.parse(localStorage.getItem('miniCycleData')).settings;
        };
        try {
            const phone = run({ coarse: true, phone: true });
            if (phone.routineOpenView !== 'browse' || phone.routineBrowserLayout !== 'grid') {
                throw new Error(`phone: ${JSON.stringify({ view: phone.routineOpenView, layout: phone.routineBrowserLayout })}`);
            }
            const tablet = run({ coarse: true, phone: false });
            if (tablet.routineOpenView !== 'browse' || 'routineBrowserLayout' in tablet) {
                throw new Error(`tablet should browse in Cards (no stored layout): ${JSON.stringify(tablet.routineBrowserLayout)}`);
            }
            const mouse = run({ coarse: false, phone: true });
            if (mouse.routineOpenView !== 'list' || 'routineBrowserLayout' in mouse) {
                throw new Error(`mouse: ${JSON.stringify({ view: mouse.routineOpenView, layout: mouse.routineBrowserLayout })}`);
            }
        } finally {
            window.matchMedia = realMatchMedia;
        }
    });

    await test('REGRESSION: never writes over a document already in storage (another tab\'s routine)', () => {
        // Dec 2026: with the app open in four tabs, a factory reset in one left
        // the others not ready, and each tab's redraw called this — writing the
        // empty fresh-install shape over the routine the user had just created.
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage, sessionStorage, showNotification: () => {},
            initialSetup: () => {}, now: () => Date.now(), document
        });
        const theirs = JSON.stringify({ schemaVersion: '2.6', data: { routine: { r1: { id: 'r1', title: 'Made in another tab', tasks: [] } } } });
        localStorage.setItem('miniCycleData', theirs);
        const wrote = MigrationManager.createInitialSchemaData();
        if (wrote !== false) throw new Error(`returned ${wrote}, expected false`);
        if (localStorage.getItem('miniCycleData') !== theirs) throw new Error('the existing document was overwritten');
        localStorage.removeItem('miniCycleData');
        if (MigrationManager.createInitialSchemaData() !== true) throw new Error('empty storage: should write and return true');
        if (!localStorage.getItem('miniCycleData')) throw new Error('nothing written into empty storage');
    });

    // === BOOT ENTRY TESTS ===
    // The boot entry now only runs setup. It must never read, convert or delete the
    // legacy keys a pre-launch browser may still hold (retired Sep 2026).
    resultsDiv.innerHTML += '<h4 class="test-section">🚀 Boot Entry</h4>';

    await test('initAppWithAutoMigration runs initialSetup, then onInitialSetupComplete', async () => {
        const calls = [];
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            now: () => Date.now(),
            initialSetup: async () => { await Promise.resolve(); calls.push('setup'); },
            onInitialSetupComplete: () => calls.push('ready')
        });
        await MigrationManager.initAppWithAutoMigration();
        if (calls.join(',') !== 'setup,ready') throw new Error(`expected setup,ready — got ${calls.join(',')}`);
    });

    await test('initAppWithAutoMigration leaves pre-2.5 keys untouched and converts nothing', async () => {
        const legacy = {
            miniCycleStorage: JSON.stringify({ 'Morning Routine': { title: 'Morning Routine', tasks: [{ id: 't1', text: 'Wake up' }], cycleCount: 5 } }),
            lastUsedMiniCycle: 'Morning Routine',
            miniCycleReminders: JSON.stringify({ enabled: true })
        };
        Object.entries(legacy).forEach(([k, v]) => localStorage.setItem(k, v));
        MigrationManager.setMigrationManagerDependencies({
            storage: localStorage,
            now: () => Date.now(),
            initialSetup: () => {},
            onInitialSetupComplete: () => {}
        });
        await MigrationManager.initAppWithAutoMigration();
        for (const [k, v] of Object.entries(legacy)) {
            if (localStorage.getItem(k) !== v) throw new Error(`${k} was changed or deleted`);
        }
        if (localStorage.getItem('miniCycleData') !== null) throw new Error('legacy data was converted into miniCycleData');
        const backups = Object.keys(localStorage).filter(k => k.includes('migration_backup_'));
        if (backups.length > 0) throw new Error(`migration backups were written: ${backups.join(', ')}`);
    });

    await test('initAppWithAutoMigration fails fast when initialSetup is not injected', async () => {
        MigrationManager.setMigrationManagerDependencies({ initialSetup: null });
        let thrown = false;
        try {
            await MigrationManager.initAppWithAutoMigration();
        } catch (error) {
            thrown = error.message.includes('missing required dependency');
        }
        if (!thrown) throw new Error('should throw without initialSetup');
    });

    // === RESULTS SUMMARY ===
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">🎉 All tests passed!</div>';
    }

    } catch (error) {
        console.error('Error running migration manager tests:', error);
        resultsDiv.innerHTML += `<div class="result fail">❌ Fatal error: ${error.message}</div>`;
    } finally {
        if (!isPartOfSuite) {
            // 🔒 RESTORE REAL APP DATA after individual test complete
            restoreOriginalData();
        }
    }

    return { passed: passed.count, total: total.count };
}
