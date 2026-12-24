/**
 * StatsPanel Module Tests (Schema 2.5)
 * Tests for the stats panel manager and view switching functionality
 *
 * Updated for Playwright compatibility - uses DI to inject mock appInit
 */

// Module-level variables for dynamic imports
let StatsPanelManager, setStatsPanelDependencies;
let AchievementsManager, setAchievementsManagerDependencies;

// Helper to create complete AppState mock (outside function scope)
function createMockAppState(mockData) {
    return {
        isReady: () => true,
        get: () => mockData,
        update: (updateFn, immediate) => {
            updateFn(mockData);
            if (immediate) {
                localStorage.setItem('miniCycleData', JSON.stringify(mockData));
            }
        }
    };
}

// Mock appInit that resolves immediately (no hanging in Playwright)
function createMockAppInit() {
    return {
        waitForCore: () => Promise.resolve(),
        isCoreReady: () => true,
        markCoreSystemsReady: () => Promise.resolve()
    };
}

export async function runStatsPanelTests(resultsDiv) {
    // Dynamic import with cache busting
    const cacheBuster = window.testCacheBuster || Date.now();
    const module = await import(`../modules/features/statsPanel.js?v=${cacheBuster}`);
    StatsPanelManager = module.StatsPanelManager;
    setStatsPanelDependencies = module.setStatsPanelDependencies;

    // Import achievementsManager for badge tests (badge UI was moved there)
    const achievementsModule = await import(`../modules/features/achievementsManager.js?v=${cacheBuster}`);
    AchievementsManager = achievementsModule.AchievementsManager;
    setAchievementsManagerDependencies = achievementsModule.setAchievementsManagerDependencies;

    // Initialize achievementsManager to load MILESTONES from constants.js (needed for badge theme classes)
    // Wire the required deps FIRST. init() reaches AppState (initBadgeTooltips
    // reads settings.badgeHintShown), and a module is never constructed unwired
    // in the app — featureBoot wires before calling init. The real deps are
    // injected again further down with the badge fixture data.
    if (achievementsModule.initAchievementsManager) {
        setAchievementsManagerDependencies({
            AppState: { get: () => null, update: () => {} },
            appInit: { waitForCore: async () => {} },
            showNotification: () => {}
        });
        await achievementsModule.initAchievementsManager();
    }

    resultsDiv.innerHTML = '<h2>📊 StatsPanel Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };

    // ✅ Inject mock appInit via DI to avoid hanging in Playwright
    setStatsPanelDependencies({
        appInit: createMockAppInit(),
        getModal: () => document.createElement('div')
    });
    console.log('✅ Test environment: Mock appInit injected via DI');

    async function test(name, testFn) {
        total.count++;

        // 🔒 SAVE REAL APP DATA before test runs
        const savedRealData = {};
        const protectedKeys = ['miniCycleData', 'miniCycleForceFullVersion'];
        protectedKeys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) {
                savedRealData[key] = value;
            }
        });

        try {
            // Create fresh mock Schema 2.5 data for each test
            const mockSchemaData = {
                metadata: {
                    version: "2.5",
                    lastModified: Date.now()
                },
                settings: {
                    darkMode: false,
                    theme: 'default',
                    unlockedThemes: ['default'],
                    unlockedFeatures: []
                },
                data: { routine: {
                        'cycle1': {
                            id: 'cycle1',
                            title: 'Test Cycle',
                            tasks: [
                                { id: 'task1', text: 'Task 1', completed: false },
                                { id: 'task2', text: 'Task 2', completed: true }
                            ],
                            cycleCount: 10
                        }
                    }
                },
                appState: {
                    activeRoutineId: 'cycle1'
                },
                userProgress: {
                    rewardMilestones: []
                }
            };
            localStorage.setItem('miniCycleData', JSON.stringify(mockSchemaData));

            // Mock AppState globally for all tests to prevent errors
            window.AppState = createMockAppState(mockSchemaData);

            // Create minimal DOM structure for tests
            createTestDOM();

            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        } finally {
            // Cleanup test environment
            delete window.AppState;
            cleanupTestDOM();

            // 🔒 RESTORE REAL APP DATA after test completes (even if it failed)
            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
        }
    }

    // === INITIALIZATION TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Initialization</h4>';

    await test('creates instance successfully', () => {
        const statsPanel = new StatsPanelManager();

        if (!statsPanel || typeof statsPanel.updateStatsPanel !== 'function') {
            throw new Error('StatsPanelManager not properly initialized');
        }
    });

    await test('accepts dependency injection', () => {
        const mockDeps = {
            showNotification: (msg) => msg,
            updateThemeColor: () => {}
        };

        const statsPanel = new StatsPanelManager(mockDeps);

        if (!statsPanel || !statsPanel.dependencies.showNotification) {
            throw new Error('Dependency injection failed');
        }
    });

    await test('caches DOM elements to the real nodes', () => {
        const statsPanel = new StatsPanelManager();
        const el = statsPanel.elements;

        // The old check only proved `elements` was an object — it would pass even if
        // cacheElements() resolved nothing. Assert the cache actually holds the live DOM
        // nodes it is supposed to drive (unique IDs → identity comparison is exact).
        if (el.statsPanel !== document.getElementById('stats-panel')) throw new Error('statsPanel node not cached');
        if (el.taskView !== document.getElementById('task-view')) throw new Error('taskView node not cached');
        if (el.taskList !== document.getElementById('taskList')) throw new Error('taskList node not cached');
        if (el.totalTasks !== document.getElementById('total-tasks')) throw new Error('totalTasks node not cached');
        if (el.completionRate !== document.getElementById('completion-rate')) throw new Error('completionRate node not cached');
        // dots is a live NodeList captured from the panel markup.
        if (!el.dots || el.dots.length < 2) throw new Error(`expected the nav dots cached, got length ${el.dots?.length}`);
    });

    await test('initializes with correct state', () => {
        const statsPanel = new StatsPanelManager();
        const state = statsPanel.getState();

        if (state.isStatsVisible !== false) {
            throw new Error('Initial state should have stats hidden');
        }

        // Gesture bookkeeping (isSwiping, mouseStartX, wheelDeltaX, …) is NOT
        // here — gesturePanelManager owns it. Asserting it back would re-bless
        // the duplicate this manager used to carry.
        if ('isSwiping' in state) {
            throw new Error('Gesture state belongs to gesturePanelManager, not the stats manager');
        }
    });

    // === VIEW SWITCHING TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">👁️ View Switching</h4>';

    await test('shows task view correctly', async () => {
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;  // D-03: view methods live in the gestures sub-module
        statsPanel.showTaskView();

        const taskView = document.getElementById('task-view');
        const statsView = document.getElementById('stats-panel');

        if (!taskView.classList.contains('show')) {
            throw new Error('Task view should be visible');
        }

        if (statsView.classList.contains('show')) {
            throw new Error('Stats panel should be hidden');
        }

        if (statsPanel.isStatsVisible()) {
            throw new Error('State should show stats as not visible');
        }
    });

    await test('shows stats panel correctly', async () => {
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;
        statsPanel.showStatsPanel();

        const taskView = document.getElementById('task-view');
        const statsView = document.getElementById('stats-panel');

        if (taskView.classList.contains('show')) {
            throw new Error('Task view should be hidden');
        }

        if (!statsView.classList.contains('show')) {
            throw new Error('Stats panel should be visible');
        }

        if (!statsPanel.isStatsVisible()) {
            throw new Error('State should show stats as visible');
        }
    });

    await test('toggles between views', async () => {
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;

        statsPanel.showStatsPanel();
        if (!statsPanel.isStatsVisible()) {
            throw new Error('Stats should be visible after showing');
        }

        statsPanel.showTaskView();
        if (statsPanel.isStatsVisible()) {
            throw new Error('Stats should not be visible after hiding');
        }
    });

    // === STATS CALCULATION TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">📈 Stats Calculation</h4>';

    // These previously-removed tests are restored by injecting AppState into the module
    // deps. Without it, updateStatsPanel() early-returns at `if (!AppState)` and never
    // writes the counters — which is why the old "handles zero tasks" test passed
    // trivially (the DOM kept its initial 0 / 0% regardless of the math).

    // Task counts must come from STATE, not the DOM (features-review finding:
    // the old DOM-count path saw only rendered tasks and its TTL cache was
    // never invalidated externally). State says 4 tasks / 3 completed while
    // the DOM is left EMPTY — if the numbers land, they came from state.
    const statsMockState = (tasks) => ({
        data: { routine: { c1: { tasks, cycleCount: 0, deleteCheckedTasks: false } } },
        appState: { activeRoutineId: 'c1' },
        userProgress: { cyclesCompleted: 0, totalTasksCompleted: 0 },
        settings: {}
    });
    const statsMockAppState = (tasks) => ({
        isReady: () => true,
        get: () => statsMockState(tasks),
        update: () => {}
    });

    await test('counts tasks and computes completion rate from STATE (DOM empty)', async () => {
        setStatsPanelDependencies({ AppState: statsMockAppState([
            { id: 't1', text: 'a', completed: true },
            { id: 't2', text: 'b', completed: true },
            { id: 't3', text: 'c', completed: true },
            { id: 't4', text: 'd', completed: false }
        ]) });
        try {
            const taskList = document.getElementById('taskList');
            taskList.innerHTML = ''; // deliberately empty — DOM must be ignored

            const statsPanel = new StatsPanelManager();  // caches deps incl. injected AppState
            await statsPanel.updateStatsPanel();

            const total = document.getElementById('total-tasks').textContent;
            const completed = document.getElementById('completed-tasks').textContent;
            const rate = document.getElementById('completion-rate').textContent;

            if (total !== '4') throw new Error(`total-tasks should be 4 (from state), got "${total}"`);
            if (completed !== '3') throw new Error(`completed-tasks should be 3 (from state), got "${completed}"`);
            // Source: ((completed/total)*100).toFixed(1) + "%" → 75.0%
            if (rate !== '75.0%') throw new Error(`completion-rate should be 75.0%, got "${rate}"`);
        } finally {
            setStatsPanelDependencies({ AppState: null });  // don't leak into later tests
        }
    });

    await test('To-Do mode: "6 of 10 tasks completed" and the routine\'s cleared count, no cycle wording; no count shown at 0', async () => {
        // Dec 2026: the card read "6 of 10 tasks this cycle" and "0 cycles
        // completed" in To-Do mode, which has no cycles (tasks are cleared).
        const { getLabel } = await import('../modules/labels/labelResolver.js');
        const panel = document.getElementById('stats-panel');
        const extra = document.createElement('div');
        extra.innerHTML = `<p id="current-cycle-progress-text"></p>
            <p id="current-routine-cycle-count"><span id="per-cycle-count"></span></p>
            <p id="current-routine-cleared-count"><span id="per-routine-cleared"></span></p>`;
        panel.appendChild(extra);
        const tasks = Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, text: `t${i}`, completed: i < 6 }));
        const run = async (todo, cleared, cycles = 2) => {
            const state = statsMockState(tasks);
            state.data.routine.c1.deleteCheckedTasks = todo;
            state.data.routine.c1.cycleCount = cycles;
            state.data.routine.c1.clearedTasks = { entries: [], totalCleared: cleared, autoPruneEnabled: true };
            setStatsPanelDependencies({ AppState: { isReady: () => true, get: () => state, update: () => {} } });
            const statsPanel = new StatsPanelManager();
            await statsPanel.updateStatsPanel();
            const cycleLine = document.getElementById('current-routine-cycle-count');
            const clearedLine = document.getElementById('current-routine-cleared-count');
            return {
                progress: document.getElementById('current-cycle-progress-text').textContent.replace(/\s+/g, ' ').trim(),
                cycleHidden: cycleLine.classList.contains('hidden'),
                clearedShown: clearedLine.classList.contains('visible'),
                cleared: document.getElementById('per-routine-cleared').textContent
            };
        };
        try {
            const taskWord = getLabel('noun.task', { count: 10 });
            const todo = await run(true, 4);
            if (todo.progress !== getLabel('stats.completionTodo', { vars: { completed: 6, total: 10, taskWord } })) throw new Error(`To-Do progress reads "${todo.progress}"`);
            if (/cycle/i.test(todo.progress)) throw new Error('To-Do progress mentions a cycle');
            if (!todo.cycleHidden) throw new Error('"cycles completed" still shown in To-Do mode');
            if (!todo.clearedShown || todo.cleared !== getLabel('stats.clearedTasks', { vars: { count: 4, taskWord: getLabel('noun.task', { count: 4 }) } })) throw new Error(`cleared line: shown ${todo.clearedShown}, "${todo.cleared}"`);
            // A count shows from 1, never as "0 …".
            const fresh = await run(true, 0);
            if (fresh.clearedShown) throw new Error('"0 tasks cleared" shown on a new To-Do routine');
            const cycle = await run(false, 0);
            if (!cycle.progress.includes(getLabel('stats.completionRound', { vars: { cycleWord: getLabel('noun.cycle', { count: 1 }) } }))) throw new Error(`cycle mode lost "this cycle": "${cycle.progress}"`);
            if (cycle.cycleHidden) throw new Error('cycle mode with 2 cycles hid "cycles completed"');
            if (cycle.clearedShown) throw new Error('cycle mode with nothing cleared should not show the cleared line');
            const none = await run(false, 0, 0);
            if (!none.cycleHidden) throw new Error('"0 cycles completed" shown on a routine with no cycle yet');
        } finally {
            extra.remove();
            setStatsPanelDependencies({ AppState: null });
        }
    });

    await test('the All Routines cleared figure says it counts toward badges', async () => {
        // It is the badge counter (To-Do clears since v2.626); each routine's own
        // "Cleared tasks" counts every mode. "Cleared tasks" here read as the same
        // number and looked contradictory (Oct 2026).
        const mock = statsMockAppState([{ id: 't1', text: 'a', completed: false }]);
        const base = mock.get();
        base.userProgress = { cyclesCompleted: 3, totalTasksCompleted: 12 };
        mock.get = () => base;
        setStatsPanelDependencies({ AppState: mock });
        try {
            const statsPanel = new StatsPanelManager();
            await statsPanel.updateStatsPanel();
            const text = document.getElementById('mini-cycle-count').textContent;
            if (!/12 cleared toward badges/.test(text)) throw new Error(`expected "12 cleared toward badges", got "${text}"`);
        } finally {
            setStatsPanelDependencies({ AppState: null });
        }
    });

    // Nov 2026: the Badges / Milestones tabs replaced the dropdowns.
    await test('the rewards tabs switch panels, move by arrow key and save the choice', async () => {
        const host = document.createElement('div');
        host.innerHTML = `<div class="stats-tabs">
            <button class="stats-tab" role="tab" id="t-b" data-tab="badges" aria-controls="p-b"></button>
            <button class="stats-tab" role="tab" id="t-m" data-tab="milestones" aria-controls="p-m"></button>
        </div><div id="p-b"></div><div id="p-m"></div>`;
        document.body.appendChild(host);
        const saved = [];
        const statsPanel = new StatsPanelManager();
        statsPanel.saveStatsPanelPreference = (k, v) => saved.push([k, v]);
        try {
            statsPanel.setupStatsTabs();
            const [b, m] = [document.getElementById('t-b'), document.getElementById('t-m')];
            const [pb, pm] = [document.getElementById('p-b'), document.getElementById('p-m')];
            if (b.getAttribute('aria-selected') !== 'true' || !pm.hasAttribute('data-inactive')) throw new Error('Badges should start selected');
            if (m.tabIndex !== -1 || b.tabIndex !== 0) throw new Error('only the selected tab is in the tab order');
            m.click();
            if (m.getAttribute('aria-selected') !== 'true' || !pb.hasAttribute('data-inactive') || pm.hasAttribute('data-inactive')) throw new Error('click did not switch');
            if (saved[0]?.[1] !== 'milestones') throw new Error('choice not saved');
            m.focus();
            m.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
            if (b.getAttribute('aria-selected') !== 'true' || document.activeElement !== b) throw new Error('ArrowRight should wrap to Badges and move focus');
        } finally {
            statsPanel._statsTabsCleanup?.();
            host.remove();
        }
    });

    await test('the ⓘ after All Routines toggles its note and reports expanded', async () => {
        const panel = document.getElementById('stats-panel');
        const line = document.createElement('p');
        line.id = 'all-routines-count';
        panel.appendChild(line);
        // Wired as the app wires it: the panel attaches listeners through the injected helper.
        setStatsPanelDependencies({ safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn) });
        const statsPanel = new StatsPanelManager();
        statsPanel.injectFeatureButtons();
        const btn = document.getElementById('all-routines-info-btn');
        const note = document.getElementById('all-routines-info');
        if (!btn || !note) throw new Error('the info button and its note should be built');
        if (!note.hidden || btn.getAttribute('aria-expanded') !== 'false') throw new Error('the note starts closed');
        if (!/To-Do/.test(note.textContent)) throw new Error(`the note should explain the To-Do rule, got "${note.textContent}"`);
        btn.click();
        if (note.hidden || btn.getAttribute('aria-expanded') !== 'true') throw new Error('a click should open the note');
        btn.click();
        if (!note.hidden || btn.getAttribute('aria-expanded') !== 'false') throw new Error('a second click should close it');
        statsPanel.injectFeatureButtons();
        if (document.querySelectorAll('#all-routines-info-btn').length !== 1) throw new Error('building twice must not duplicate the button');
        statsPanel.destroy();
        setStatsPanelDependencies({ safeAddEventListener: null });
    });

    await test('handles zero tasks gracefully (real 0% branch)', async () => {
        setStatsPanelDependencies({ AppState: statsMockAppState([]) });
        try {
            const taskList = document.getElementById('taskList');
            taskList.innerHTML = '';

            const statsPanel = new StatsPanelManager();
            await statsPanel.updateStatsPanel();

            const totalTasks = document.getElementById('total-tasks');
            const completedTasks = document.getElementById('completed-tasks');
            const completionRate = document.getElementById('completion-rate');

            // With AppState present, updateStatsPanel actually writes these — the totalTasks>0
            // ternary must resolve to "0%", not divide-by-zero.
            if (totalTasks.textContent !== '0') throw new Error(`Should show 0 total tasks, got "${totalTasks.textContent}"`);
            if (completedTasks.textContent !== '0') throw new Error(`Should show 0 completed, got "${completedTasks.textContent}"`);
            if (completionRate.textContent !== '0%') throw new Error(`Should show 0% completion rate, got "${completionRate.textContent}"`);
        } finally {
            setStatsPanelDependencies({ AppState: null });
        }
    });

    // === BADGE TESTS ===
    // Note: Badge UI was moved from statsPanel to achievementsManager
    resultsDiv.innerHTML += '<h4 class="test-section">🏆 Badge Updates (via AchievementsManager)</h4>';

    // Create mock data for achievementsManager tests
    const badgeTestMockData = {
        schemaVersion: 2.5,
        settings: { theme: 'light', darkMode: false },
        data: { routine: {} },
        appState: { activeRoutineId: 'test-cycle' },
        userProgress: { cyclesCompleted: 0, totalTasksCompleted: 0, rewardMilestones: [] },
        achievements: { unlocked: [], seen: {} }
    };

    // Inject mock dependencies for achievementsManager
    setAchievementsManagerDependencies({
        AppState: createMockAppState(badgeTestMockData),
        appInit: createMockAppInit(),
        showNotification: () => {}
    });

    await test('updates badges based on cycle count', () => {
        const achievementsManager = new AchievementsManager();
        achievementsManager.updateBadges(10);

        const badge5 = document.querySelector('[data-milestone="5"]');
        const badge50 = document.querySelector('[data-milestone="50"]');

        if (!badge5.classList.contains('unlocked')) {
            throw new Error('Badge for 5 cycles should be unlocked');
        }

        if (badge50.classList.contains('unlocked')) {
            throw new Error('Badge for 50 cycles should not be unlocked yet');
        }
    });

    await test('applies theme classes to unlocked badges', () => {
        const achievementsManager = new AchievementsManager();
        achievementsManager.updateBadges(100);

        const badge5 = document.querySelector('[data-milestone="5"]');
        const badge100 = document.querySelector('[data-milestone="100"]');

        if (!badge5.classList.contains('unlocked')) {
            throw new Error('Badge 5 should be unlocked at 100 cycles');
        }

        if (!badge100.classList.contains('game-unlocked')) {
            throw new Error('Badge 100 should have game-unlocked class');
        }
    });

    // === THEME UNLOCK TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🎨 Theme Unlock</h4>';

    await test('displays correct theme unlock messages', async () => {
        // Inject vocabThemeManager via module-level DI (constructor doesn't merge deps)
        const mockVtm = {
            getUnlockedThemeIds: () => ['classic'],
            getNextLockedTheme: (cycles) => cycles < 5 ? { id: 'habit-tracker', name: 'Habit Tracker', unlockAt: { cycles: 5 }, icons: { celebrate: '🔥' } } : null,
            getThemeDefinition: (id) => id === 'classic' ? { id: 'classic', name: 'Classic', icons: {} } : null
        };
        setStatsPanelDependencies({ vocabThemeManager: mockVtm });
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;  // D-03: rewards sub-module loads async
        const milestoneUnlocks = { taskOrderGame: false };

        statsPanel._rewards.updateThemeMessages(3, milestoneUnlocks);

        const goldenMessage = document.getElementById('golden-unlock-message');
        if (!goldenMessage.textContent.includes('2') || !goldenMessage.textContent.includes('Habit Tracker')) {
            throw new Error('Should show correct cycles remaining for next vocab theme');
        }
        // Clean up: remove vtm from module deps
        setStatsPanelDependencies({ vocabThemeManager: null });
    });

    await test('shows unlocked message for completed milestones', async () => {
        // Inject vtm with Habit Tracker unlocked (5 cycles met)
        const mockVtm = {
            getUnlockedThemeIds: () => ['classic', 'habit-tracker'],
            getNextLockedTheme: (cycles) => cycles < 25 ? { id: 'fitness', name: 'Fitness', unlockAt: { cycles: 25 }, icons: { celebrate: '💪' } } : null,
            getThemeDefinition: (id) => {
                const defs = {
                    'habit-tracker': { id: 'habit-tracker', name: 'Habit Tracker', icons: { celebrate: '🔥' } }
                };
                return defs[id] || null;
            }
        };
        setStatsPanelDependencies({ vocabThemeManager: mockVtm });
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;
        const milestoneUnlocks = { taskOrderGame: false };

        statsPanel._rewards.updateThemeMessages(10, milestoneUnlocks);

        const themeMessage = document.getElementById('theme-unlock-message');
        if (!themeMessage.textContent.includes('Habit Tracker')) {
            throw new Error('Should show unlocked theme name');
        }

        if (!themeMessage.classList.contains('unlocked-message')) {
            throw new Error('Should have unlocked-message class');
        }
        setStatsPanelDependencies({ vocabThemeManager: null });
    });

    await test('shows next vocab theme when some are unlocked', async () => {
        // Inject vtm — Habit Tracker unlocked, Fitness is next
        const mockVtm = {
            getUnlockedThemeIds: () => ['classic', 'habit-tracker'],
            getNextLockedTheme: (cycles) => ({ id: 'fitness', name: 'Fitness', unlockAt: { cycles: 25 }, icons: { celebrate: '💪' } }),
            getThemeDefinition: (id) => id === 'habit-tracker' ? { id: 'habit-tracker', name: 'Habit Tracker', icons: { celebrate: '🔥' } } : null
        };
        setStatsPanelDependencies({ vocabThemeManager: mockVtm });
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;
        const milestoneUnlocks = { taskOrderGame: false };

        statsPanel._rewards.updateThemeMessages(10, milestoneUnlocks);

        const goldenMessage = document.getElementById('golden-unlock-message');
        if (!goldenMessage.textContent.includes('Fitness')) {
            throw new Error('Should show next vocab theme name');
        }
        setStatsPanelDependencies({ vocabThemeManager: null });
    });

    // === NAVIGATION TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🎯 Navigation</h4>';

    await test('updates navigation dots correctly', async () => {
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;

        statsPanel.showTaskView();
        statsPanel._gestures.updateNavDots();

        const dots = document.querySelectorAll('.dot');
        if (!dots[0].classList.contains('active')) {
            throw new Error('First dot should be active on task view');
        }

        if (dots[1].classList.contains('active')) {
            throw new Error('Second dot should not be active on task view');
        }
    });

    await test('handles dot clicks', async () => {
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;

        statsPanel._gestures.handleDotClick(1);
        if (!statsPanel.isStatsVisible()) {
            throw new Error('Clicking second dot should show stats');
        }

        statsPanel._gestures.handleDotClick(0);
        if (statsPanel.isStatsVisible()) {
            throw new Error('Clicking first dot should show tasks');
        }
    });

    // === FALLBACK TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🛡️ Fallback Methods</h4>';

    await test('uses fallback notification when dependency missing', () => {
        const statsPanel = new StatsPanelManager({});

        // Should not throw error
        statsPanel.dependencies.showNotification('Test message', 'info');
    });

    await test('uses fallback overlay check when dependency missing', () => {
        const statsPanel = new StatsPanelManager({});

        // Should not throw error
        const isActive = statsPanel.dependencies.isOverlayActive();

        if (typeof isActive !== 'boolean') {
            throw new Error('Should return boolean');
        }
    });

    // === STATE MANAGEMENT TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">🗂️ State Management</h4>';

    await test('getState returns current state', () => {
        const statsPanel = new StatsPanelManager();
        const state = statsPanel.getState();

        if (!state || typeof state !== 'object') {
            throw new Error('Should return state object');
        }

        if (!state.hasOwnProperty('isStatsVisible')) {
            throw new Error('State should have isStatsVisible property');
        }
    });

    await test('isStatsVisible returns correct value', async () => {
        const statsPanel = new StatsPanelManager();
        await statsPanel.initPromise;

        if (statsPanel.isStatsVisible() !== false) {
            throw new Error('Should initially return false');
        }

        statsPanel.showStatsPanel();
        if (statsPanel.isStatsVisible() !== true) {
            throw new Error('Should return true after showing stats');
        }
    });

    await test('getModuleInfo returns module information', () => {
        const statsPanel = new StatsPanelManager();
        const info = statsPanel.getModuleInfo();

        if (info.name !== 'StatsPanelManager') {
            throw new Error('Should return correct module name');
        }

        if (!info.version) {
            throw new Error('Should include version');
        }

        if (!info.state) {
            throw new Error('Should include state');
        }
    });

    // === ERROR HANDLING TESTS ===
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('handles missing DOM elements gracefully', () => {
        // Remove critical elements
        document.getElementById('stats-panel')?.remove();
        document.getElementById('task-view')?.remove();

        const statsPanel = new StatsPanelManager();

        // Should not throw error
        statsPanel.showTaskView();
        statsPanel.showStatsPanel();
    });

    await test('handles updateStatsPanel without AppState', async () => {
        delete window.AppState;

        const statsPanel = new StatsPanelManager({});

        // ⏳ Wait for async init() to complete (constructor calls this.init() without awaiting)
        await new Promise(resolve => setTimeout(resolve, 200));

        // Should not throw error
        await statsPanel.updateStatsPanel();
    });

    await test('handles updateStatsPanel with missing data', async () => {
        localStorage.removeItem('miniCycleData');

        const statsPanel = new StatsPanelManager({
            AppState: { isReady: () => false, get: () => null }
        });

        // ⏳ Wait for async init() to complete (constructor calls this.init() without awaiting)
        await new Promise(resolve => setTimeout(resolve, 200));

        // Should not throw error
        await statsPanel.updateStatsPanel();
    });

    // === CAROUSEL NAVIGATION DELEGATE ===
    // moduleLoader wires gesturePanelManager's onNavigate to
    // statsPanelManager.navigatePanels(). gesturePanelManager reads an
    // `undefined` result as "carousel not available" and falls back to its
    // legacy BINARY task<->stats path — so a missing delegate here does not
    // throw, it silently reverts every gesture to two-panel behavior. That is
    // exactly what shipped: the focus task panel could not be reached by
    // swipe, and swiping out of it skipped the task view and landed on stats.

    await test('exposes navigatePanels (moduleLoader wires onNavigate to it)', () => {
        const statsPanel = new StatsPanelManager();
        if (typeof statsPanel.navigatePanels !== 'function') {
            throw new Error(
                'navigatePanels is declared in this module\'s manifest `provides` and consumed by ' +
                'moduleLoader; without the delegate gestures fall back to the legacy binary path'
            );
        }
    });

    await test('navigatePanels forwards direction and returns the carousel result', async () => {
        const statsPanel = new StatsPanelManager();
        await new Promise(resolve => setTimeout(resolve, 200));

        const seen = [];
        const landed = { id: 'focus-task-panel', index: 0 };
        statsPanel._gestures = { navigatePanels: (d) => { seen.push(d); return landed; } };

        const result = statsPanel.navigatePanels(-1);
        if (seen.length !== 1 || seen[0] !== -1) {
            throw new Error(`Expected direction -1 forwarded once, got ${JSON.stringify(seen)}`);
        }
        // Must return the result, NOT undefined — undefined is the signal that
        // makes gesturePanelManager abandon the carousel.
        if (result !== landed) {
            throw new Error(`Expected the carousel result to be returned, got ${JSON.stringify(result)}`);
        }
    });

    await test('navigatePanels returns undefined when the sub-module is absent', async () => {
        // Deliberate: no sub-module means no carousel, so gesturePanelManager
        // SHOULD fall back to its legacy path rather than treat it as a clamp.
        const statsPanel = new StatsPanelManager();
        await new Promise(resolve => setTimeout(resolve, 200));
        statsPanel._gestures = null;
        if (statsPanel.navigatePanels(1) !== undefined) {
            throw new Error('Expected undefined (fall back), not null (clamped)');
        }
    });

    // === PANEL-SWITCH DELEGATES ===
    // showTaskView and showStatsPanel moved to statsPanelGestures in the D-03
    // split exactly like navigatePanels did, and their consumers degrade just
    // as quietly if a delegate goes missing:
    //   focusMode.js  — `this.deps.showTaskView?.()` when leaving focus view
    //                   with the Task panel active. A no-op strands the user on
    //                   the wrong panel; nothing throws.
    //   quickActionsManager.js — the showStatsPanel action console-warns via
    //                   _warnMissingDep and breaks. The console notices; the
    //                   user just sees a Quick Action that does nothing.
    // navigatePanels got these guards only after it shipped broken. These two
    // sit on the same seam, so they get them before.

    // ── Badge tiers unlock on an OR, so progress must honour BOTH axes ─────
    // achievementsManager.updateBadges() earns a tier on `cyclesMet || tasksMet`.
    // The progress readout used to scan only the ACTIVE mode's axis, so a tier
    // already earned on the other axis was still advertised as the next target.
    resultsDiv.innerHTML += '<h4 class="test-section">🏅 Badge tier resolution</h4>';

    const TIERS = [
        { id: 'milestone-5',   cycles: 5,   tasks: 5 },
        { id: 'milestone-25',  cycles: 25,  tasks: 125 },
        { id: 'milestone-50',  cycles: 50,  tasks: 250 },
        { id: 'milestone-75',  cycles: 75,  tasks: 375 },
        { id: 'milestone-100', cycles: 100, tasks: 500 }
    ];

    await test('a tier earned by CLEARING is not re-advertised in cycle mode', () => {
        // The reported case: 5 tasks cleared in To-Do mode earns milestone-5.
        // Switch to cycle mode with 0 cycles — the next badge is milestone-25
        // (25 cycles), NOT milestone-5 again.
        const r = module.resolveNextBadgeTier({ cycles: 0, cleared: 5, isToDoMode: false, tiers: TIERS });
        if (r.nextMilestone !== 25) {
            throw new Error(`expected the next badge to be 25 cycles, got ${r.nextMilestone} — ` +
                'milestone-5 is already earned via cleared tasks');
        }
        if (r.allUnlocked) throw new Error('should not report all unlocked');
    });

    await test('a tier earned by CYCLING is not re-advertised in to-do mode', () => {
        // The mirror image: 5 cycles earns milestone-5; in To-Do mode with 0
        // cleared, the next badge is milestone-25 at 125 tasks, not 5.
        const r = module.resolveNextBadgeTier({ cycles: 5, cleared: 0, isToDoMode: true, tiers: TIERS });
        if (r.nextMilestone !== 125) {
            throw new Error(`expected the next badge to be 125 cleared tasks, got ${r.nextMilestone}`);
        }
    });

    await test('progress never goes negative when the axes disagree', () => {
        // 5 cleared / 0 cycles: the earned baseline on the CYCLES axis is 5,
        // but the user has 0 cycles. Unclamped that is (0-5)/(25-5) = -25%.
        const r = module.resolveNextBadgeTier({ cycles: 0, cleared: 5, isToDoMode: false, tiers: TIERS });
        if (r.milestoneProgress < 0 || r.milestoneProgress > 100) {
            throw new Error(`progress out of range: ${r.milestoneProgress}`);
        }
    });

    await test('ordinary same-axis progress still measures correctly', () => {
        // No cross-axis involvement: 10 cycles, nothing cleared. Next is 25,
        // baseline 5, so 10 sits (10-5)/(25-5) = 25% of the way.
        const r = module.resolveNextBadgeTier({ cycles: 10, cleared: 0, isToDoMode: false, tiers: TIERS });
        if (r.nextMilestone !== 25) throw new Error(`next should be 25, got ${r.nextMilestone}`);
        if (r.previousMilestone !== 5) throw new Error(`previous should be 5, got ${r.previousMilestone}`);
        if (Math.round(r.milestoneProgress) !== 25) {
            throw new Error(`progress should be 25%, got ${r.milestoneProgress}`);
        }
    });

    await test('a fresh user targets the first tier on the active axis', () => {
        const cycleMode = module.resolveNextBadgeTier({ cycles: 0, cleared: 0, isToDoMode: false, tiers: TIERS });
        if (cycleMode.nextMilestone !== 5) throw new Error(`cycle mode should target 5, got ${cycleMode.nextMilestone}`);
        const todoMode = module.resolveNextBadgeTier({ cycles: 0, cleared: 0, isToDoMode: true, tiers: TIERS });
        if (todoMode.nextMilestone !== 5) throw new Error(`to-do mode should target 5, got ${todoMode.nextMilestone}`);
    });

    await test('every tier earned across BOTH axes reports allUnlocked', () => {
        // 100 cycles clears every cycles threshold, so all five are earned even
        // with zero cleared tasks — the OR again.
        const r = module.resolveNextBadgeTier({ cycles: 100, cleared: 0, isToDoMode: true, tiers: TIERS });
        if (!r.allUnlocked) throw new Error('all five tiers are earned via cycles; expected allUnlocked');
        if (r.milestoneProgress !== 100) throw new Error(`expected 100%, got ${r.milestoneProgress}`);
    });

    // Dec 2026 review: the Badges card named one path; the bar's accessible
    // name counted from zero ("5 of 25 cycles") while the bar fills from the
    // last badge (0%). The card's line and the bar's name are now one text.
    const { getLabel: label } = await import('../modules/labels/labelResolver.js');
    const cyclesWord = (n) => label('noun.cycle', { count: n });
    const tasksWord = (n) => label('noun.task', { count: n });

    await test('next badge: only the path in use, while the other has no progress', () => {
        const cycleMode = module.describeNextBadge({ cycles: 6, cleared: 0, isToDoMode: false, tiers: TIERS });
        const expected = label('stats.cyclesToMilestone', { vars: { remaining: 19, cycleWord: cyclesWord(19) } });
        if (cycleMode.text !== expected) throw new Error(`cycle mode: "${cycleMode.text}", expected "${expected}"`);
        const todo = module.describeNextBadge({ cycles: 0, cleared: 5, isToDoMode: true, tiers: TIERS });
        const expectedTodo = label('stats.clearedToMilestone', { vars: { remaining: 120, taskWord: tasksWord(120) } });
        if (todo.text !== expectedTodo) throw new Error(`To-Do: "${todo.text}", expected "${expectedTodo}"`);
    });

    await test('next badge: both paths joined by "or" once both have progress, the one in use first', () => {
        // The review's account: 6 cycles and 5 cleared, Fitness (25 cycles / 125 cleared) next.
        const cycleMode = module.describeNextBadge({ cycles: 6, cleared: 5, isToDoMode: false, tiers: TIERS });
        const expected = label('stats.cyclesOrClearedToMilestone', { vars: { remaining: 19, cycleWord: cyclesWord(19), other: 120, taskWord: tasksWord(120) } });
        if (cycleMode.text !== expected) throw new Error(`cycle mode: "${cycleMode.text}", expected "${expected}"`);
        const todo = module.describeNextBadge({ cycles: 6, cleared: 5, isToDoMode: true, tiers: TIERS });
        const expectedTodo = label('stats.clearedOrCyclesToMilestone', { vars: { remaining: 120, taskWord: tasksWord(120), other: 19, cycleWord: cyclesWord(19) } });
        if (todo.text !== expectedTodo) throw new Error(`To-Do: "${todo.text}", expected "${expectedTodo}"`);
        if (!/ or /.test(cycleMode.text)) throw new Error('no "or" between the paths');
    });

    await test('next badge: all earned says so, and a tier earned the other way is not advertised', () => {
        const all = module.describeNextBadge({ cycles: 100, cleared: 3, isToDoMode: false, tiers: TIERS });
        if (!all.allUnlocked || all.text !== label('stats.allBadgesUnlocked')) throw new Error(JSON.stringify(all));
        // 5 cleared earned milestone-5; in cycle mode with 0 cycles the next is 25 cycles or 120 cleared.
        const cross = module.describeNextBadge({ cycles: 0, cleared: 5, isToDoMode: false, tiers: TIERS });
        if (!cross.text.includes('25') || !cross.text.includes('120')) throw new Error(`"${cross.text}"`);
    });

    // Dec 2026 review: "0 of 0 tasks completed" beside "2 tasks cleared".
    await test('an empty list reads "No tasks remaining" after a clear and "No tasks yet" before one', () => {
        const panel = new StatsPanelManager();
        const line = document.createElement('div');
        panel.elements = { ...(panel.elements || {}), currentCycleProgressText: line };
        const taskWord = label('noun.task', { count: 2 });
        panel._renderProgressLine({ completedTasks: 0, totalTasks: 0, isToDoMode: true, cleared: 2 });
        if (line.textContent !== label('stats.noTasksRemaining', { vars: { taskWord } })) throw new Error(`after a clear: "${line.textContent}"`);
        panel._renderProgressLine({ completedTasks: 0, totalTasks: 0, isToDoMode: false, cleared: 0 });
        if (line.textContent !== label('stats.noTasksYet', { vars: { taskWord } })) throw new Error(`never cleared: "${line.textContent}"`);
        panel._renderProgressLine({ completedTasks: 3, totalTasks: 5, isToDoMode: true, cleared: 2 });
        if (!line.textContent.includes('3') || !line.textContent.includes('5')) throw new Error(`a list with tasks: "${line.textContent}"`);
        if (/\b0 of 0\b/.test(line.textContent)) throw new Error('0 of 0');
    });

    await test('exposes showTaskView and showStatsPanel (panel-switch delegates)', () => {
        const statsPanel = new StatsPanelManager();
        for (const name of ['showTaskView', 'showStatsPanel']) {
            if (typeof statsPanel[name] !== 'function') {
                throw new Error(
                    `${name} is declared in this module's manifest \`provides\` and consumed by ` +
                    'focusMode / quickActionsManager; without the delegate those callers no-op silently'
                );
            }
        }
    });

    await test('panel-switch delegates forward to the gestures sub-module', async () => {
        const statsPanel = new StatsPanelManager();
        await new Promise(resolve => setTimeout(resolve, 200));

        const calls = [];
        statsPanel._gestures = {
            showTaskView: () => { calls.push('showTaskView'); return 'task'; },
            showStatsPanel: () => { calls.push('showStatsPanel'); return 'stats'; }
        };

        const taskResult = statsPanel.showTaskView();
        const statsResult = statsPanel.showStatsPanel();

        if (calls.join(',') !== 'showTaskView,showStatsPanel') {
            throw new Error(`Expected both delegates forwarded once each, got ${JSON.stringify(calls)}`);
        }
        if (taskResult !== 'task' || statsResult !== 'stats') {
            throw new Error(
                `Delegates must return the sub-module result, got ${JSON.stringify([taskResult, statsResult])}`
            );
        }
    });

    await test('panel-switch delegates do not throw when the sub-module is absent', async () => {
        // The facade may be constructed before init() imports the sub-module.
        // Callers guard with `?.`, so the delegate must return undefined rather
        // than throw on a half-built facade.
        const statsPanel = new StatsPanelManager();
        await new Promise(resolve => setTimeout(resolve, 200));
        statsPanel._gestures = null;
        if (statsPanel.showTaskView() !== undefined || statsPanel.showStatsPanel() !== undefined) {
            throw new Error('Expected undefined from both delegates when _gestures is absent');
        }
    });

    // === RESULTS SUMMARY ===
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">🎉 All tests passed!</div>';
    }

    return { passed: passed.count, total: total.count };
}

// Helper functions for test setup
function createTestDOM() {
    // Create container for test elements (don't modify body.innerHTML to avoid detaching resultsDiv)
    const container = document.createElement('div');
    container.id = 'test-container';
    container.innerHTML = `
        <div id="stats-panel" class="hide">
            <div id="total-tasks">0</div>
            <div id="completed-tasks">0</div>
            <div id="completion-rate">0%</div>
            <div id="mini-cycle-count">0</div>
            <div id="stats-progress-bar" style="width: 0%"></div>
            <div id="theme-unlock-message"></div>
            <div id="golden-unlock-message"></div>
            <div id="game-unlock-message"></div>
            <div id="theme-unlock-status"></div>
        </div>
        <div id="task-view" class="show">
            <div id="taskList"></div>
            <button id="addTask">Add Task</button>
        </div>
        <div id="live-region"></div>
        <button id="slide-left">←</button>
        <button id="slide-right">→</button>
        <!-- dots carry aria-controls like the real markup — the carousel
             matches dots to panels by aria-controls, not array position -->
        <div class="dot" aria-controls="task-view"></div>
        <div class="dot" aria-controls="stats-panel"></div>
        <div class="badge" data-milestone="5"></div>
        <div class="badge" data-milestone="50"></div>
        <div class="badge" data-milestone="100"></div>
        <div id="themes-modal" style="display: none;"></div>
        <button id="open-themes-panel"></button>
        <button id="close-themes-btn"></button>
        <button id="quick-dark-toggle"></button>
    `;
    document.body.appendChild(container);
}

function cleanupTestDOM() {
    // Remove the test container (much cleaner than removing individual elements)
    document.getElementById('test-container')?.remove();
}
