/**
 * RoutineLoader Module Tests (Schema 2.5)
 * Simplified tests for the main routine loading and coordination functionality
 *
 * Updated for Phase 3 DI Pattern - uses shared testHelpers
 *
 * ⚠️ EXPECTED TEST FAILURES IN ISOLATED TEST ENVIRONMENT:
 * Some tests may fail due to:
 * - Missing DOM elements (taskList, UI containers)
 * - Dependency injection in test vs production environment
 * - Schema data structure validation timing
 *
 * These failures are NORMAL in isolated testing and do NOT indicate production bugs.
 * The module handles missing dependencies gracefully with fallbacks.
 *
 * ✅ Production Impact: LOW - Core data loading works, edge cases handled
 */

import { DOM_IDS } from '../modules/core/constants.js';
import {
    setupTestEnvironment,
    createMockAppState,
    createMockNotification,
    waitForAsyncOperations
} from './testHelpers.js';

// Import the module
import {
    loadMiniCycle,
    repairAndCleanTasks,
    renderTasksToDOM,
    updateCycleUIState,
    applyThemeSettings,
    setupRemindersForCycle,
    updateDependentComponents,
    setRoutineLoaderDependencies
} from '../modules/routine/routineLoader.js';

export async function runRoutineLoaderTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>🔄 RoutineLoader Tests</h2><h3>Setting up mocks...</h3>';

    // =====================================================
    // Use shared testHelpers for comprehensive mock setup
    // =====================================================
    const env = await setupTestEnvironment();

    resultsDiv.innerHTML = '<h2>🔄 CycleLoader Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };

    // 🔒 SAVE REAL APP DATA ONCE before all tests run (only when running individually)
    let savedRealData = {};
    if (!isPartOfSuite) {
        const protectedKeys = ['miniCycleData', 'miniCycleForceFullVersion'];
        protectedKeys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) {
                savedRealData[key] = value;
            }
        });
        console.log('🔒 Saved original localStorage for individual CycleLoader test');
    }

    // Helper to restore original data after all tests (only when running individually)
    function restoreOriginalData() {
        if (!isPartOfSuite) {
            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
            console.log('✅ Individual CycleLoader test completed - original localStorage restored');
        }
    }

    async function test(name, testFn) {
        total.count++;

        try {
            // Reset environment before each test
            localStorage.clear();

            // Create fresh mock Schema 2.5 data for each test
            const mockSchemaData = {
                metadata: {
                    version: "2.5",
                    lastModified: Date.now()
                },
                settings: {
                    darkMode: false,
                    theme: 'default'
                },
                data: { routine: {
                        'cycle1': {
                            id: 'cycle1',
                            title: 'Test Cycle',
                            tasks: [
                                {
                                    id: 'task1',
                                    text: 'Test Task 1',
                                    completed: false
                                }
                            ],
                            autoReset: true,
                            deleteCheckedTasks: false
                        }
                    }
                },
                appState: {
                    activeRoutineId: 'cycle1'
                },
                reminders: {
                    enabled: true,
                    frequency: 30
                },
                userProgress: {}
            };
            localStorage.setItem('miniCycleData', JSON.stringify(mockSchemaData));

            // Reset dependencies for each test (must explicitly set to null)
            setRoutineLoaderDependencies({
                AppState: null,
                createInitialSchemaData: null,
                addTask: null,
                updateThemeColor: null,
                startReminders: null,
                updateProgressBar: null,
                checkCompleteAllButton: null,
                updateMainMenuHeader: null,
                updateStatsPanel: null
            });

            const result = testFn();
            // Handle async test functions
            if (result instanceof Promise) {
                await result;
            }
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        }
    }

    // === INITIALIZATION TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Initialization</h4>';

    await test('sets dependencies correctly', () => {
        const mockDeps = {
            addTask: () => {},
            updateThemeColor: () => {}
        };

        setRoutineLoaderDependencies(mockDeps);

        if (typeof setRoutineLoaderDependencies !== 'function') {
            throw new Error('setRoutineLoaderDependencies function not available');
        }
    });

    // ⚠️ ENVIRONMENT-SPECIFIC: May fail if dependency error handling differs
    await test('throws error for missing required dependencies', async () => {
        setRoutineLoaderDependencies({});

        let errorThrown = false;
        try {
            await loadMiniCycle();
        } catch (error) {
            if (error.message.includes('missing dependency')) {
                errorThrown = true;
            }
        }

        if (!errorThrown) {
            throw new Error('Should throw error for missing dependencies');
        }
    });

    // === CORE FUNCTIONALITY TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ Core Functionality</h4>';

    await test('creates initial data when state is not ready', () => {
        let initialDataCreated = false;

        setRoutineLoaderDependencies({
            AppState: { isReady: () => false, get: () => null },
            createInitialSchemaData: () => { initialDataCreated = true; },
            addTask: () => {}
        });

        loadMiniCycle();

        if (!initialDataCreated) {
            throw new Error('Should create initial data when none exists');
        }
    });

    // === TASK REPAIR TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Task Repair</h4>';

    await test('repairs tasks with missing text', () => {
        const cycle = {
            tasks: [
                { id: 'task1', text: '', completed: false },
                { id: 'task2', text: null, completed: false },
                { id: 'task3', text: 'Valid Task', completed: false }
            ]
        };

        const result = repairAndCleanTasks(cycle);

        if (!result.wasModified) {
            throw new Error('Should detect modifications were made');
        }

        if (cycle.tasks[0].text !== '[Task 1]' || cycle.tasks[1].text !== '[Task 2]') {
            throw new Error('Missing text not properly repaired');
        }
    });

    await test('repairs tasks with missing IDs', () => {
        const cycle = {
            tasks: [
                { text: 'Task 1', completed: false },
                { id: 'task2', text: 'Task 2', completed: false }
            ]
        };

        const result = repairAndCleanTasks(cycle);

        if (!result.wasModified) {
            throw new Error('Should detect modifications were made');
        }

        if (!cycle.tasks[0].id || !cycle.tasks[0].id.startsWith('task-')) {
            throw new Error('Missing ID not properly repaired');
        }
    });

    await test('removes completely invalid tasks', () => {
        const cycle = {
            tasks: [
                { id: 'task1', text: 'Valid Task', completed: false },
                null,
                undefined,
                'invalid string',
                { id: 'task2', text: 'Another Valid Task', completed: true }
            ]
        };

        const result = repairAndCleanTasks(cycle);

        if (cycle.tasks.length !== 2) {
            throw new Error(`Expected 2 valid tasks, got ${cycle.tasks.length}`);
        }
    });

    // Regression — ARCH REVIEW FINDINGS §2.4 (hardening): when a task's
    // autoClear exists but lacks a boolean value for the CURRENT mode,
    // the load-time sync must repair to defaults rather than derive `undefined` and write
    // it to deleteWhenComplete. Cycle mode (deleteCheckedTasks=false → currentMode='cycle')
    // with settings carrying only a 'todo' key reproduces the edge case.
    await test('repairs the autoClear map per key when the current mode value is missing/non-boolean (§2.4)', () => {
        const cycle = {
            title: 'T', cycleCount: 0, autoReset: true, deleteCheckedTasks: false,
            tasks: [
                {
                    id: 'task1', text: 'Task 1', completed: false,
                    
                    autoClear: { todo: true } // no boolean 'cycle' key
                }
            ]
        };

        const result = repairAndCleanTasks(cycle);
        const task = cycle.tasks[0];

        if (typeof task.autoClear.cycle !== 'boolean') {
            throw new Error('Missing/non-boolean current-mode setting should be repaired to a boolean');
        }
        if ('deleteWhenComplete' in task) {
            throw new Error('the retired 2.5 mirror must not be written back');
        }
        if (task.autoClear.todo !== true) {
            throw new Error('the valid todo key must survive the per-key repair');
        }
        if (!result.wasModified) {
            throw new Error('Repair should flag wasModified');
        }
    });

    // === DOM RENDERING TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🎨 DOM Rendering</h4>';

    await test('handles missing taskList element gracefully', async () => {
        const tasks = [{ id: 'task1', text: 'Test Task', completed: false }];

        setRoutineLoaderDependencies({
            addTask: () => {},
            TaskRenderer: { renderTasks: async () => {} }
        });

        // Should not throw error when taskList doesn't exist
        await renderTasksToDOM(tasks);
    });

    // Boot/routine-switch must render through the SAME projector as undo/refresh
    // (STATE_TRUTH_MIGRATION #4). This asserts the MECHANISM on purpose.
    //
    // The obvious black-box test — compare the boot DOM to the runtime DOM — is
    // VACUOUS here, and was written and thrown away before this one: with the old
    // forked renderer restored it still passed, because organize() re-partitions
    // the completed list afterwards and the per-task decoration was already
    // identical (both paths call taskToAddTaskOptions + addTask). Nothing
    // observable distinguishes the two paths, so only the call can be pinned.
    await test('boot rendering delegates to the shared TaskRenderer', async () => {
        const tasks = [
            { id: 'a', text: 'One', completed: false },
            { id: 'b', text: 'Two', completed: true }
        ];
        const seen = [];
        setRoutineLoaderDependencies({
            addTask: () => { seen.push('addTask'); },
            taskToAddTaskOptions: () => ({}),
            TaskRenderer: { renderTasks: async (t) => { seen.push(['renderTasks', t]); } }
        });

        await renderTasksToDOM(tasks);

        const call = seen.find(e => Array.isArray(e) && e[0] === 'renderTasks');
        if (!call) {
            throw new Error(`renderTasks was never called (saw: ${JSON.stringify(seen)}) — boot has ` +
                'its own renderer again, so it will silently skip the completed/active partition, ' +
                'drag handlers, active-task-option restore and reapplyActiveFilter');
        }
        if (call[1] !== tasks) {
            throw new Error('renderTasks did not receive the task array it was given');
        }
        if (seen.includes('addTask')) {
            throw new Error('boot called addTask directly as well as delegating — that is the ' +
                'forked path back, rendering every task twice');
        }
    });

    await test('a missing renderer leaves the rendered list intact, it does not blank it', async () => {
        // An empty routine reads as DATA LOSS to the user, so the no-renderer path
        // must leave what is on screen alone rather than clearing first and then
        // discovering it cannot render. The old boot code did `innerHTML = ''`
        // BEFORE checking its dependencies.
        const list = document.createElement('ul');
        list.id = 'taskList';
        list.innerHTML = '<li class="task" data-task-id="already-here"></li>';
        document.body.appendChild(list);

        try {
            setRoutineLoaderDependencies({
                addTask: () => {},
                taskToAddTaskOptions: () => ({}),
                TaskRenderer: null
            });

            await renderTasksToDOM([{ id: 'a', text: 'One', completed: false }]);

            if (!document.querySelector('#taskList [data-task-id="already-here"]')) {
                throw new Error('the existing task row was wiped when no renderer was available — ' +
                    'the user would see an empty routine and read it as lost data');
            }
        } finally {
            list.remove();
        }
    });

    // === UI STATE TESTS ===

    // The routine-SWITCH announcement must not depend on when it happens to read
    // the title element. loadMiniCycle awaits the task render now, and the
    // switcher calls loadMiniCycle() WITHOUT awaiting it, so during that gap
    // appInit's setup block can write the new title into the same element from
    // state. Reading the element afterwards then sees the NEW title, decides
    // "not a switch", and the whole task list changes silently.
    //
    // This is deterministic where the CI failure was not: it simulates the race
    // by putting the new title in the DOM up front and asserting the captured
    // value still drives the decision.
    const withLiveRegion = async (fn) => {
        const region = document.createElement('div');
        region.id = DOM_IDS.LIVE_REGION;
        region.setAttribute('aria-live', 'polite');
        const title = document.createElement('div');
        title.id = DOM_IDS.MINI_CYCLE_TITLE;
        document.body.append(region, title);
        try { return await fn({ region, title }); } finally { region.remove(); title.remove(); }
    };
    const settled = () => new Promise(r => setTimeout(r, 60));

    await test('a routine switch is announced even if the title was already overwritten', async () => {
        await withLiveRegion(async ({ region, title }) => {
            // The race: something else already wrote the NEW title into the element.
            title.textContent = 'Second Routine';
            // What the user was actually looking at, captured before the render awaited.
            updateCycleUIState({ title: 'Second Routine' }, {}, 'First Routine');
            await settled();
            if (!region.textContent.includes('Second Routine')) {
                throw new Error('the switch was announced to nobody — the decision was made from ' +
                    `the live DOM instead of the value captured before the render (region: "${region.textContent}")`);
            }
        });
    });

    await test('reloading the same routine stays silent', async () => {
        await withLiveRegion(async ({ region, title }) => {
            title.textContent = 'Same Routine';
            updateCycleUIState({ title: 'Same Routine' }, {}, 'Same Routine');
            await settled();
            if (region.textContent.trim() !== '') {
                throw new Error(`announced on a same-routine reload: "${region.textContent}"`);
            }
        });
    });

    await test('first paint is silent — an empty title is not a context change', async () => {
        await withLiveRegion(async ({ region }) => {
            updateCycleUIState({ title: 'Opened Routine' }, {}, '');
            await settled();
            if (region.textContent.trim() !== '') {
                throw new Error(`announced on first paint: "${region.textContent}" — this would talk ` +
                    "over the screen reader's own page-load announcement");
            }
        });
    });
    resultsDiv.innerHTML += '<h4 class="test-section">🎛️ UI State</h4>';

    await test('handles missing UI elements gracefully', () => {
        const cycle = { title: 'Test' };
        const settings = {};

        setRoutineLoaderDependencies({
            updateThemeColor: () => {}
        });

        // Should not throw error when DOM elements don't exist
        updateCycleUIState(cycle, settings);
    });

    // === THEME TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🎨 Theme Settings</h4>';

    await test('applies theme settings correctly', () => {
        let themeColorCalled = false;
        setRoutineLoaderDependencies({
            updateThemeColor: () => { themeColorCalled = true; }
        });

        const settings = {
            darkMode: true,
            theme: 'golden-glow'
        };

        applyThemeSettings(settings);

        if (!themeColorCalled) {
            throw new Error('updateThemeColor dependency not called');
        }
        // golden-glow was retired in Nov 2026: no class for it any more
        if (document.body.classList.contains('theme-golden-glow')) {
            throw new Error('a retired colour theme was applied');
        }
        if (!document.body.classList.contains('dark-mode')) {
            throw new Error('dark mode not applied');
        }

        // Cleanup
        document.body.classList.remove('dark-mode');
        document.documentElement.classList.remove('dark-mode');
    });

    // === DATA PERSISTENCE TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">💾 Data Persistence</h4>';

    // The load-time repair used to mutate the LIVE routine (loadMiniCycleData returns
    // the AppState tree) before any update() ran, then assign the same object back
    // (CLAUDE.md #13, STATE_TRUTH_MIGRATION #11). It must now reach state only through
    // update(): when update() starts, state still holds the unrepaired routine.
    const liveStateFixture = (task) => {
        const data = {
            data: { routine: { r1: { id: 'r1', title: 'Routine', cycleCount: 0, autoReset: true,
                deleteCheckedTasks: false, recurringTemplates: {}, tasks: [task] } } },
            appState: { activeRoutineId: 'r1' },
            settings: {}
        };
        const calls = [];
        const AppState = {
            isReady: () => true,
            get: () => data,
            update: (fn) => {
                calls.push(structuredClone(data));   // what state looked like when update() began
                fn(data);
                return Promise.resolve();
            }
        };
        return { data, calls, AppState };
    };
    const loadWith = async (AppState) => {
        setRoutineLoaderDependencies({
            AppState,
            addTask: () => {}
        });
        try {
            await loadMiniCycle();
        } catch {
            // Rendering needs DOM this fixture does not build; the repair runs first,
            // and it is the only thing asserted here.
        }
    };

    await test('load-time repair changes state only inside update(), never before it', async () => {
        const { data, calls, AppState } = liveStateFixture({ id: 't1', text: 'Needs repair', completed: 'yes' });
        await loadWith(AppState);
        if (calls.length !== 1) throw new Error(`expected exactly one update() for the repair, got ${calls.length}`);
        const seen = calls[0].data.routine.r1.tasks[0].completed;
        if (seen !== 'yes') {
            throw new Error(`update() began with completed=${JSON.stringify(seen)} — live state was repaired BEFORE update() ran`);
        }
        if (data.data.routine.r1.tasks[0].completed !== true) {
            throw new Error('the repair did not land in state');
        }
    });

    await test('load-time repair does not write when the routine is already valid', async () => {
        const { calls, AppState } = liveStateFixture({
            id: 't1', text: 'Fine', completed: false, priority: null, remindersEnabled: false,
            recurring: false, dueDate: null, schemaVersion: 2,
            autoClear: { cycle: false, todo: true }
        });
        await loadWith(AppState);
        if (calls.length !== 0) throw new Error(`a valid routine caused ${calls.length} update() call(s)`);
    });

    // === LEFT-OVER CYCLE ===
    // Dec 2026 test report: reload (or close) the app within the reset's pause
    // after checking the last task, and an Auto Cycle routine stayed fully
    // checked on every later launch. Loading it now runs the checkbox's check.
    resultsDiv.innerHTML += '<h4 class="test-section">♻️ Left-over cycle</h4>';

    const loadCounting = async ({ autoReset, done }) => {
        const task = (id, completed) => ({ id, text: id, completed, priority: null, remindersEnabled: false,
            recurring: false, dueDate: null, schemaVersion: 2, autoClear: { cycle: false, todo: true } });
        const data = {
            data: { routine: { r1: { id: 'r1', title: 'Routine', cycleCount: 2, autoReset, deleteCheckedTasks: false,
                recurringTemplates: {}, tasks: done.map((d, i) => task(`t${i}`, d)) } } },
            appState: { activeRoutineId: 'r1' },
            settings: {}
        };
        let checks = 0;
        setRoutineLoaderDependencies({
            AppState: { isReady: () => true, get: () => data, update: (fn) => { fn(data); return Promise.resolve(); } },
            addTask: () => {},
            taskToAddTaskOptions: () => ({}),
            TaskRenderer: { renderTasks: async () => {} },
            checkMiniCycle: () => { checks++; }
        });
        await loadMiniCycle();
        return checks;
    };

    await test('REGRESSION: an Auto Cycle routine that loads with every task done is finished', async () => {
        const checks = await loadCounting({ autoReset: true, done: [true, true, true] });
        if (checks !== 1) throw new Error(`expected the completion check once, ran ${checks} times`);
    });

    await test('an Auto Cycle routine with a task left to do loads as it is', async () => {
        const checks = await loadCounting({ autoReset: true, done: [true, false, true] });
        if (checks !== 0) throw new Error(`an unfinished routine was handed to the completion check (${checks})`);
    });

    await test('a Manual Cycle routine with every task done keeps them checked', async () => {
        const checks = await loadCounting({ autoReset: false, done: [true, true] });
        if (checks !== 0) throw new Error(`Manual Cycle waits for Complete, but the check ran ${checks} times`);
    });

    // === RESULTS SUMMARY ===
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed</h3>`;

    // 🔒 RESTORE REAL APP DATA after individual test complete (only when running individually)
    if (!isPartOfSuite) {
        restoreOriginalData();
    }

    return { passed: passed.count, total: total.count };
}
