/**
 * StatsPanelRewards Tests
 * Tests for modules/features/statsPanelRewards.js
 *
 * Facade sub-module of statsPanel.js (D-03 split) — imported directly with a
 * cache-buster and driven with a mock manager, matching the sub-module test
 * convention (see preferencesBgImage.tests.js).
 */

export async function runStatsPanelRewardsTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/features/statsPanelRewards.js?v=${cacheBuster}`);
    const { StatsPanelRewards, nextThemeTierByCleared } = mod;
    const { DOM_CLASSES, MILESTONES } = await import(`../modules/core/constants.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>🏆 StatsPanelRewards Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };

    async function test(name, testFn) {
        total.count++;
        try {
            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
        }
    }

    // ── mocks ───────────────────────────────────────────────────────────────
    const makeAppState = (state) => ({
        isReady: () => true,
        get: () => state,
        update: async (fn) => { fn(state); }
    });

    // vtm with Habit Tracker unlocked and Fitness next at 25 cycles.
    const makeVtm = () => ({
        getUnlockedThemeIds: () => ['classic', 'habit-tracker'],
        getNextLockedTheme: (cycles) => cycles < 25
            ? { id: 'fitness', name: 'Fitness', unlockAt: { cycles: 25 }, icons: { badge: '💪' } }
            : null,
        getThemeDefinition: (id) => id === 'habit-tracker'
            ? { id: 'habit-tracker', name: 'Habit Tracker', icons: { badge: '🔥' } }
            : null
    });

    // Mirrors the slice of StatsPanelManager the rewards module touches.
    const makeManager = (overrides = {}) => {
        const themeUnlockMessage = document.createElement('div');
        const goldenUnlockMessage = document.createElement('div');
        const gameUnlockMessage = document.createElement('div');
        return {
            elements: { themeUnlockMessage, goldenUnlockMessage, gameUnlockMessage, themeUnlockStatus: null, themesModal: null },
            dependencies: {
                AppState: makeAppState({ userProgress: { totalTasksCompleted: 0 }, appState: {}, data: { routine: {} }, settings: {} }),
                vocabThemeManager: makeVtm(),
                hideMainMenu: () => {}
            },
            rawDeps: { getActiveElement: () => document.activeElement },
            MILESTONES: { TASK_ORDER_GAME: 100 },
            ...overrides
        };
    };

    await test('lists unlocked themes with badge icons', () => {
        const m = makeManager();
        const r = new StatsPanelRewards(m);
        r.updateThemeMessages(10, { taskOrderGame: false });

        const text = m.elements.themeUnlockMessage.textContent;
        if (!text.includes('🔥 Habit Tracker')) {
            throw new Error('Unlocked list should show badge icon + theme name');
        }
        if (!m.elements.themeUnlockMessage.classList.contains(DOM_CLASSES.UNLOCKED_MESSAGE)) {
            throw new Error('Unlocked list should carry the unlocked-message class');
        }
    });

    await test('shows countdown to the next locked theme', () => {
        const m = makeManager();
        const r = new StatsPanelRewards(m);
        r.updateThemeMessages(10, { taskOrderGame: false });

        const text = m.elements.goldenUnlockMessage.textContent;
        if (!text.includes('Fitness') || !text.includes('15')) {
            throw new Error(`Should show "Fitness" and 15 cycles remaining, got: "${text}"`);
        }
    });

    await test('hides game message while vocab themes remain locked', () => {
        const m = makeManager();
        const r = new StatsPanelRewards(m);
        r.updateThemeMessages(10, { taskOrderGame: false });

        if (m.elements.gameUnlockMessage.textContent !== '') {
            throw new Error('Game message should stay hidden until all vocab themes unlock');
        }
    });

    await test('shows game unlocked message once earned', () => {
        const m = makeManager();
        // All vocab themes unlocked (no next locked theme)
        m.dependencies.vocabThemeManager.getNextLockedTheme = () => null;
        const r = new StatsPanelRewards(m);
        r.updateThemeMessages(120, { taskOrderGame: true });

        const el = m.elements.gameUnlockMessage;
        if (!el.classList.contains(DOM_CLASSES.UNLOCKED_MESSAGE)) {
            throw new Error('Earned game should carry the unlocked-message class');
        }
        if (el.textContent.trim().endsWith('🔒')) {
            throw new Error('Unlocked message must not end with a padlock (drift-review B-02)');
        }
    });

    await test('shows cycle countdown to game when all themes unlocked but game locked', () => {
        const m = makeManager();
        m.dependencies.vocabThemeManager.getNextLockedTheme = () => null;
        const r = new StatsPanelRewards(m);
        r.updateThemeMessages(60, { taskOrderGame: false });

        const text = m.elements.gameUnlockMessage.textContent;
        if (!text.includes('40')) {
            throw new Error(`Should show 40 cycles remaining to the game, got: "${text}"`);
        }
    });

    await test('clears messages when vocabThemeManager is unavailable', () => {
        const m = makeManager();
        m.dependencies.vocabThemeManager = null;
        const r = new StatsPanelRewards(m);
        m.elements.themeUnlockMessage.textContent = 'stale';
        r.updateThemeMessages(10, { taskOrderGame: false });

        if (m.elements.themeUnlockMessage.textContent !== '') {
            throw new Error('Theme list should clear without a vocab theme manager');
        }
        if (m.elements.goldenUnlockMessage.textContent !== '') {
            throw new Error('Next-theme message should clear without a vocab theme manager');
        }
    });

    await test('unlockThemesIfEligible awards the game at the milestone', async () => {
        const state = { settings: {}, userProgress: {} };
        const m = makeManager();
        m.dependencies.AppState = makeAppState(state);
        const r = new StatsPanelRewards(m);

        await r.unlockThemesIfEligible(100, { taskOrderGame: false });
        if (!state.settings.unlockedFeatures.includes('task-order-game')) {
            throw new Error('100 global cycles should unlock the task order game');
        }
        if (!state.userProgress.rewardMilestones.includes('task-order-game-100')) {
            throw new Error('Unlock should record the reward milestone');
        }
    });

    await test('unlockThemesIfEligible does nothing below the milestone', async () => {
        const state = { settings: {}, userProgress: {} };
        const m = makeManager();
        m.dependencies.AppState = makeAppState(state);
        const r = new StatsPanelRewards(m);

        await r.unlockThemesIfEligible(99, { taskOrderGame: false });
        if ((state.settings.unlockedFeatures || []).includes('task-order-game')) {
            throw new Error('99 cycles must not unlock the game');
        }
    });

    await test('the rewards module does NOT own the themes-panel buttons', () => {
        // Regression guard for the Aug 2026 seam audit. This module used to bind a
        // second click handler to #open-themes-panel / #close-themes-btn, which
        // themeManager already owns. Two owners made the modal's hydration
        // (renderVocabThemes, called only inside themeManager's `if (!open)` branch)
        // and its focus-restore target depend on listener registration order.
        // If someone re-adds these, this fails before it can ship.
        const r = new StatsPanelRewards(makeManager());
        for (const name of ['openThemesPanel', 'closeThemesPanel']) {
            if (typeof r[name] === 'function') {
                throw new Error(name + '() is back — themeManager owns the themes buttons; two owners is the bug');
            }
        }
    });

    // ── To-Do mode: themes are earned by CLEARING tasks (Dec 2026) ──────────
    // Themes unlock on cycles OR cleared tasks, but the Milestones tab used to
    // count only cycles, which To-Do mode never completes.
    const THEME_DEFS = {
        'habit-tracker': { id: 'habit-tracker', name: 'Habit Tracker', icons: { badge: '🔥' } },
        fitness:  { id: 'fitness',  name: 'Fitness',  unlockAt: { cycles: 25 }, icons: { badge: '💪' } },
        scholar:  { id: 'scholar',  name: 'Scholar',  unlockAt: { cycles: 50 }, icons: { badge: '📚' } },
        cleaning: { id: 'cleaning', name: 'Cleaning', unlockAt: { cycles: 75 }, icons: { badge: '🧹' } }
    };
    const makeModeManager = ({ todo, cleared, unlocked = ['classic', 'habit-tracker'] }) => {
        const m = makeManager({ MILESTONES: { TASK_ORDER_GAME: 100, TIERS: MILESTONES.TIERS } });
        m.dependencies.AppState = makeAppState({
            userProgress: { totalTasksCompleted: cleared },
            appState: { activeRoutineId: 'r1' },
            data: { routine: { r1: { id: 'r1', title: 'R', tasks: [], deleteCheckedTasks: todo } } },
            settings: {}
        });
        m.dependencies.vocabThemeManager = {
            getUnlockedThemeIds: () => unlocked,
            getNextLockedTheme: (cycles) => Object.values(THEME_DEFS)
                .find(t => t.unlockAt && !unlocked.includes(t.id) && cycles < t.unlockAt.cycles) || null,
            getThemeDefinition: (id) => THEME_DEFS[id] || null
        };
        return m;
    };

    await test('To-Do mode: next theme counts cleared tasks, not cycles', () => {
        const m = makeModeManager({ todo: true, cleared: 40 });
        new StatsPanelRewards(m).updateThemeMessages(10, { taskOrderGame: false });
        const text = m.elements.goldenUnlockMessage.textContent;
        const fitness = MILESTONES.TIERS.find(t => t.reward === 'fitness');
        const remaining = fitness.tasks - 40;
        if (!text.includes('Fitness') || !text.includes(String(remaining)) || !/cleared/.test(text)) {
            throw new Error(`Expected "Fitness — ${remaining} more cleared tasks", got: "${text}"`);
        }
        if (/cycle/i.test(text)) throw new Error(`To-Do mode must not count cycles, got: "${text}"`);
    });

    await test('cycle modes keep counting cycles with the tiers loaded', () => {
        const m = makeModeManager({ todo: false, cleared: 40 });
        new StatsPanelRewards(m).updateThemeMessages(10, { taskOrderGame: false });
        const text = m.elements.goldenUnlockMessage.textContent;
        if (!text.includes('Fitness') || !text.includes('15') || /cleared/.test(text)) {
            throw new Error(`Expected "Fitness — 15 more cycles", got: "${text}"`);
        }
    });

    await test('To-Do mode: game countdown reads the game tier\'s cleared-task threshold', () => {
        const m = makeModeManager({
            todo: true, cleared: 460,
            unlocked: ['classic', 'habit-tracker', 'fitness', 'scholar', 'cleaning']
        });
        new StatsPanelRewards(m).updateThemeMessages(10, { taskOrderGame: false });
        const game = MILESTONES.TIERS.find(t => t.rewardType === 'game');
        const text = m.elements.gameUnlockMessage.textContent;
        if (!text.includes(String(game.tasks - 460)) || !/cleared/.test(text)) {
            throw new Error(`Expected ${game.tasks - 460} more cleared tasks to the game, got: "${text}"`);
        }
    });

    await test('nextThemeTierByCleared skips unlocked themes and passed thresholds', () => {
        const tiers = MILESTONES.TIERS;
        const t1 = nextThemeTierByCleared(tiers, ['classic', 'habit-tracker'], 0);
        if (t1?.reward !== 'fitness') throw new Error(`expected fitness, got ${t1?.reward}`);
        const all = nextThemeTierByCleared(tiers, ['habit-tracker', 'fitness', 'scholar', 'cleaning'], 0);
        if (all !== null) throw new Error('every theme unlocked should give null (the game tier is not a theme)');
    });

    await test('badge names follow the mode (cycles vs cleared tasks)', () => {
        const container = document.createElement('div');
        container.className = 'badges';
        for (const tier of MILESTONES.TIERS) {
            const b = document.createElement('div');
            b.className = 'badge';
            b.dataset.milestone = String(tier.cycles);
            b.dataset.labelAriaKey = 'stats.milestoneBadgeAria';
            b.dataset.labelCount = String(tier.cycles);
            container.appendChild(b);
        }
        const m = makeManager({ MILESTONES: { TIERS: MILESTONES.TIERS } });
        m.rawDeps.querySelectorAll = (sel) => container.querySelectorAll(sel);
        const r = new StatsPanelRewards(m);
        const tier25 = MILESTONES.TIERS.find(t => t.cycles === 25);
        const badge25 = container.querySelector('[data-milestone="25"]');

        r.updateBadgeLabels(true);
        const todoName = badge25.getAttribute('aria-label') || '';
        if (!todoName.includes(String(tier25.tasks)) || !/cleared/.test(todoName)) {
            throw new Error(`To-Do badge should name ${tier25.tasks} cleared tasks, got "${todoName}"`);
        }
        if (badge25.dataset.labelCount !== String(tier25.tasks)) {
            throw new Error('data-label-count must follow, or the theme label sweep puts the cycle count back');
        }

        r.updateBadgeLabels(false);
        const cycleName = badge25.getAttribute('aria-label') || '';
        if (!cycleName.includes('25') || !/cycle/.test(cycleName)) {
            throw new Error(`Cycle-mode badge should name 25 cycles, got "${cycleName}"`);
        }
    });

    // Final summary
    const allPassed = passed.count === total.count;
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed</h3>`;
    if (allPassed) {
        resultsDiv.innerHTML += '<div class="result pass">🎉 All StatsPanelRewards tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }

    // REQUIRED by module-test-suite.html's "Run All": it scores each suite from this
    // return value (`result?.passed || 0`), NOT from the summary line above. Omitting it
    // reports the suite as 0/0 — which is exactly what these two did from the v2.347
    // statsPanel split until v2.505. npm test parses the DOM instead, so it read 12/12
    // and 10/10 the whole time and the two runners silently disagreed.
    return { passed: passed.count, total: total.count };
}
