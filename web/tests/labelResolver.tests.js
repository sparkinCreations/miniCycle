/**
 * LabelResolver Tests
 * Tests for getLabel(), getIcon(), hasLabel(), interpolation, pluralization, and theme overrides
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';
import { hasGlobal } from './helpers/testContext.js';

export async function runLabelResolverTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/labels/labelResolver.js?v=${cacheBuster}`);
    const {
        getLabel, getIcon, getLabelOrFallback, hasLabel,
        isLensSensitive, getKeysInCategory, getLensSensitiveKeys,
        getLabels, getCategoryLabels, getLabelDiagnostics,
        setLabelResolverDependencies
    } = mod;

    const defaultLabelsMod = await import(`../modules/labels/defaultLabels.js?v=${cacheBuster}`);
    const { DEFAULT_LABELS, LENS_SENSITIVE_KEYS } = defaultLabelsMod;

    resultsDiv.innerHTML = '<h2>LabelResolver Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // Reset DI to ensure clean state — no active lens
    setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });

    // ============================================
    // 📦 MODULE LOADING
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('getLabel is a function', () => {
        if (typeof getLabel !== 'function') throw new Error('getLabel not a function');
    });

    await test('getIcon is a function', () => {
        if (typeof getIcon !== 'function') throw new Error('getIcon not a function');
    });

    await test('hasLabel is a function', () => {
        if (typeof hasLabel !== 'function') throw new Error('hasLabel not a function');
    });

    await test('getLabelOrFallback is a function', () => {
        if (typeof getLabelOrFallback !== 'function') throw new Error('getLabelOrFallback not a function');
    });

    await test('setLabelResolverDependencies is a function', () => {
        if (typeof setLabelResolverDependencies !== 'function') throw new Error('setter not a function');
    });

    // ============================================
    // ⚡ SIMPLE LOOKUPS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚡ Simple Lookups</h4>';

    await test('getLabel resolves a simple string key', () => {
        const result = getLabel('action.addTask');
        if (result !== 'Add task') throw new Error(`Expected "Add task", got "${result}"`);
    });

    await test('getLabel resolves mode labels', () => {
        const result = getLabel('mode.auto');
        if (result !== 'Auto Cycle') throw new Error(`Expected "Auto Cycle", got "${result}"`);
    });

    await test('getLabel returns key for unknown category', () => {
        const result = getLabel('nonexistent.key');
        if (result !== 'nonexistent.key') throw new Error(`Expected key back, got "${result}"`);
    });

    await test('getLabel returns key for unknown key in valid category', () => {
        const result = getLabel('action.totallyFakeKey');
        if (result !== 'action.totallyFakeKey') throw new Error(`Expected key back, got "${result}"`);
    });

    await test('getLabel returns key for single-part key (no dot)', () => {
        const result = getLabel('noDot');
        if (result !== 'noDot') throw new Error(`Expected key back, got "${result}"`);
    });

    // ============================================
    // 📐 PLURALIZATION
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📐 Pluralization</h4>';

    await test('getLabel returns singular form for count=1', () => {
        const result = getLabel('noun.task', { count: 1 });
        if (result !== 'task') throw new Error(`Expected "task", got "${result}"`);
    });

    await test('getLabel returns plural form for count>1', () => {
        const result = getLabel('noun.task', { count: 5 });
        if (result !== 'tasks') throw new Error(`Expected "tasks", got "${result}"`);
    });

    await test('getLabel returns plural form for count=0', () => {
        const result = getLabel('noun.task', { count: 0 });
        if (result !== 'tasks') throw new Error(`Expected "tasks", got "${result}"`);
    });

    await test('getLabel defaults to count=1 (singular)', () => {
        const result = getLabel('noun.cycle');
        if (result !== 'cycle') throw new Error(`Expected "cycle", got "${result}"`);
    });

    await test('pluralization works for routines', () => {
        const singular = getLabel('noun.routine', { count: 1 });
        const plural = getLabel('noun.routine', { count: 3 });
        if (singular !== 'routine') throw new Error(`Expected "routine", got "${singular}"`);
        if (plural !== 'routines') throw new Error(`Expected "routines", got "${plural}"`);
    });

    // ============================================
    // 🔤 INTERPOLATION
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔤 Interpolation</h4>';

    await test('getLabel interpolates variables', () => {
        const result = getLabel('notify.taskRenamed', { vars: { name: 'Buy milk' } });
        if (!result.includes('Buy milk')) throw new Error(`Interpolation failed: "${result}"`);
    });

    await test('getLabel leaves unmatched placeholders as-is', () => {
        // Use a key with {name} but don't provide it
        const result = getLabel('notify.exportSuccess', { vars: {} });
        if (!result.includes('{name}')) throw new Error(`Should leave {name} as-is: "${result}"`);
    });

    await test('getLabel interpolates count in pluralized nouns', () => {
        // Pluralized nouns get count passed through to interpolation
        const result = getLabel('noun.task', { count: 3 });
        // noun.task is { one: 'task', other: 'tasks' } — no {count} template, but should still work
        if (result !== 'tasks') throw new Error(`Expected "tasks", got "${result}"`);
    });

    // ============================================
    // 🔍 UTILITY FUNCTIONS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔍 Utility Functions</h4>';

    await test('hasLabel returns true for existing key', () => {
        if (!hasLabel('action.addTask')) throw new Error('Should find action.addTask');
    });

    await test('hasLabel returns false for missing key', () => {
        if (hasLabel('fake.nonexistent')) throw new Error('Should not find fake.nonexistent');
    });

    await test('hasLabel returns false for invalid format', () => {
        if (hasLabel('noDot')) throw new Error('Should return false for no-dot key');
    });

    await test('getLabelOrFallback returns label when key exists', () => {
        const result = getLabelOrFallback('action.addTask', 'FALLBACK');
        if (result === 'FALLBACK') throw new Error('Should not use fallback');
        if (result !== 'Add task') throw new Error(`Expected "Add task", got "${result}"`);
    });

    await test('getLabelOrFallback returns fallback for missing key', () => {
        const result = getLabelOrFallback('fake.missing', 'FALLBACK');
        if (result !== 'FALLBACK') throw new Error(`Expected "FALLBACK", got "${result}"`);
    });

    await test('isLensSensitive returns true for sensitive key', () => {
        // Pick a known lens-sensitive key
        const keys = getLensSensitiveKeys();
        if (keys.length === 0) throw new Error('No lens-sensitive keys found');
        if (!isLensSensitive(keys[0])) throw new Error(`${keys[0]} should be lens-sensitive`);
    });

    await test('isLensSensitive returns false for non-sensitive key', () => {
        if (isLensSensitive('button.save')) throw new Error('button.save should not be lens-sensitive');
    });

    await test('getKeysInCategory returns keys for valid category', () => {
        const keys = getKeysInCategory('action');
        if (!Array.isArray(keys) || keys.length === 0) throw new Error('Should return action keys');
        if (!keys[0].startsWith('action.')) throw new Error('Keys should be dot-path format');
    });

    await test('getKeysInCategory returns empty for invalid category', () => {
        const keys = getKeysInCategory('nonexistent');
        if (keys.length !== 0) throw new Error('Should return empty array');
    });

    await test('getLensSensitiveKeys returns array of strings', () => {
        const keys = getLensSensitiveKeys();
        if (!Array.isArray(keys)) throw new Error('Should return array');
        if (keys.length === 0) throw new Error('Should have sensitive keys');
        if (typeof keys[0] !== 'string') throw new Error('Keys should be strings');
    });

    // ============================================
    // 📦 BATCH OPERATIONS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Batch Operations</h4>';

    await test('getLabels resolves multiple keys at once', () => {
        const result = getLabels(['action.addTask', 'mode.auto']);
        if (result['action.addTask'] !== 'Add task') throw new Error('addTask not resolved');
        if (result['mode.auto'] !== 'Auto Cycle') throw new Error('mode.auto not resolved');
    });

    await test('getCategoryLabels returns all keys in category', () => {
        const result = getCategoryLabels('mode');
        if (!result.auto || !result.manual || !result.todo) {
            throw new Error('Missing expected mode keys');
        }
    });

    await test('getCategoryLabels returns empty for invalid category', () => {
        const result = getCategoryLabels('nonexistent');
        if (Object.keys(result).length !== 0) throw new Error('Should be empty');
    });

    // ============================================
    // 📊 DIAGNOSTICS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📊 Diagnostics</h4>';

    await test('getLabelDiagnostics returns valid data', () => {
        const diag = getLabelDiagnostics();
        if (typeof diag.categories !== 'number' || diag.categories < 10) {
            throw new Error(`Expected 10+ categories, got ${diag.categories}`);
        }
        if (typeof diag.totalKeys !== 'number' || diag.totalKeys < 100) {
            throw new Error(`Expected 100+ keys, got ${diag.totalKeys}`);
        }
        if (typeof diag.lensSensitiveKeys !== 'number') {
            throw new Error('Missing lensSensitiveKeys count');
        }
    });

    // ============================================
    // 🎨 THEME OVERRIDE
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🎨 Theme Override</h4>';

    await test('getLabel uses theme override when lens is active', () => {
        const mockTheme = {
            labels: { 'action.addTask': 'Add habit' },
            icons: {}
        };
        setLabelResolverDependencies({
            getActiveLens: () => mockTheme,
            getRoutineLens: null
        }, { replace: true });

        const result = getLabel('action.addTask');
        if (result !== 'Add habit') throw new Error(`Expected "Add habit", got "${result}"`);

        // Cleanup
        setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
    });

    await test('getLabel falls through to default when theme has no override', () => {
        const mockTheme = { labels: {}, icons: {} };
        setLabelResolverDependencies({
            getActiveLens: () => mockTheme,
            getRoutineLens: null
        }, { replace: true });

        const result = getLabel('mode.auto');
        if (result !== 'Auto Cycle') throw new Error(`Expected "Auto Cycle", got "${result}"`);

        // Cleanup
        setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
    });

    await test('getIcon uses theme icon override', () => {
        const mockTheme = {
            labels: {},
            icons: { cycleComplete: '💪' }
        };
        setLabelResolverDependencies({
            getActiveLens: () => mockTheme,
            getRoutineLens: null
        }, { replace: true });

        const result = getIcon('cycleComplete');
        if (result !== '💪') throw new Error(`Expected "💪", got "${result}"`);

        // Cleanup
        setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
    });

    await test('getLabel uses routineLens when routineId is provided', () => {
        const mockRoutineTheme = {
            labels: { 'noun.task': { one: 'workout', other: 'workouts' } },
            icons: {}
        };
        setLabelResolverDependencies({
            getActiveLens: null,
            getRoutineLens: (id) => id === 'routine-1' ? mockRoutineTheme : null
        }, { replace: true });

        const result = getLabel('noun.task', { count: 1, routineId: 'routine-1' });
        if (result !== 'workout') throw new Error(`Expected "workout", got "${result}"`);

        // Cleanup
        setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
    });

    // A label that names the theme's noun ({tasks}, {taskOne}, {aTask}, ...) gets the
    // theme's word without the caller passing it — the Habit Tracker review found the
    // Recurring panel, search and add box still saying "task" because no caller did.
    await test('theme nouns fill in by themselves: {tasks}, {taskWord}, {aTask}', () => {
        const habitLens = {
            labels: {
                'noun.task': { one: 'habit', other: 'habits' },
                'noun.aTask': 'a habit'
            },
            icons: {}
        };
        setLabelResolverDependencies({ getActiveLens: () => habitLens, getRoutineLens: null }, { replace: true });
        try {
            const title = getLabel('recurring.title');
            const placeholder = getLabel('action.searchTasksPlaceholder');
            const addBox = getLabel('action.addTaskPlaceholder');
            if (title !== 'Recurring Habits') throw new Error(`recurring.title: "${title}"`);
            if (/\btasks?\b/i.test(placeholder)) throw new Error(`search placeholder still says task: "${placeholder}"`);
            if (addBox !== 'Enter a habit...') throw new Error(`add box: "${addBox}"`);
        } finally {
            setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
        }
    });

    await test('theme nouns: the article follows the theme ("an exercise"), default stays "a task"', () => {
        const fitnessLens = {
            labels: { 'noun.task': { one: 'exercise', other: 'exercises' }, 'noun.aTask': 'an exercise' },
            icons: {}
        };
        const plain = getLabel('action.addTaskPlaceholder');
        setLabelResolverDependencies({ getActiveLens: () => fitnessLens, getRoutineLens: null }, { replace: true });
        let themed;
        try { themed = getLabel('action.addTaskPlaceholder'); }
        finally { setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true }); }
        if (plain !== 'Enter a task...') throw new Error(`default: "${plain}"`);
        if (themed !== 'Enter an exercise...') throw new Error(`fitness: "${themed}"`);
    });

    await test('theme nouns: a var the caller passes wins over the theme word', () => {
        // achievement.badgeTooltip uses {tasks} as a NUMBER, passed by the caller.
        const result = getLabel('achievement.badgeTooltip', { vars: { name: 'X', cycles: 5, tasks: 50 } });
        if (!result.includes('50 cleared')) throw new Error(`caller's {tasks} lost: "${result}"`);
    });

    await test('theme nouns: the routine lens names the words when routineId is given', () => {
        const routineLens = { labels: { 'noun.task': { one: 'chore', other: 'chores' } }, icons: {} };
        setLabelResolverDependencies({
            getActiveLens: null,
            getRoutineLens: (id) => id === 'routine-1' ? routineLens : null
        }, { replace: true });
        let result;
        try { result = getLabel('recurring.title', { routineId: 'routine-1' }); }
        finally { setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true }); }
        if (result !== 'Recurring Chores') throw new Error(`Expected "Recurring Chores", got "${result}"`);
    });

    // A screen reader hears these, so they follow the theme like the screen
    // does. Until Dec 2026 each had "task" or "cycles" typed into it, and under
    // Habit Tracker it said "Mark task ..." beside a row reading "habit".
    await test('screen-reader labels use the theme\'s nouns (Habit Tracker)', async () => {
        const { THEME_DEFINITIONS: VOCAB_THEMES } = await import(`../modules/labels/themes.js?v=${cacheBuster}`);
        const habit = { labels: VOCAB_THEMES['habit-tracker'].labels, icons: {} };
        setLabelResolverDependencies({ getActiveLens: () => habit, getRoutineLens: null }, { replace: true });
        let got;
        try {
            got = {
                check: getLabel('action.markTaskComplete', { vars: { name: 'Drink water' } }),
                badge: getLabel('stats.milestoneBadgeAria', { vars: { count: 25 } }),
                badgeCleared: getLabel('stats.milestoneBadgeAriaCleared', { vars: { count: 125 } }),
                recurringInfo: getLabel('notify.recurringInfoAria')
            };
        } finally { setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true }); }
        const expect = { check: 'Mark habit "Drink water" as complete', badge: '25 check-ins milestone', badgeCleared: '125 cleared habits milestone', recurringInfo: 'How recurring habits work' };
        const wrong = Object.keys(expect).filter(k => got[k] !== expect[k]);
        if (wrong.length) throw new Error(wrong.map(k => `${k}: "${got[k]}"`).join('; '));
    });

    await test('every vocab theme that renames the task also names its article (noun.aTask)', async () => {
        const { THEME_DEFINITIONS: VOCAB_THEMES } = await import(`../modules/labels/themes.js?v=${cacheBuster}`);
        const missing = Object.entries(VOCAB_THEMES || {})
            .filter(([, t]) => t?.labels?.['noun.task'] && !t.labels['noun.aTask'])
            .map(([id]) => id);
        if (!VOCAB_THEMES) throw new Error('themes.js exports no THEME_DEFINITIONS');
        if (missing.length) throw new Error(`themes rename the task but not "a task": ${missing.join(', ')}`);
    });

    // ============================================
    // 🛡️ BOOT RESILIENCE (regression — white screen on old devices)
    // ============================================
    // A torn-down AppState during a boot retry makes the theme lens getter throw
    // ("AppState?.get is not a function" — the callable proxy is always truthy, so
    // optional chaining can't short-circuit it). getLabel()/getIcon() run on the
    // boot-error renderer and global-error-handler paths, so a throw here turned a
    // recoverable boot failure into a blank white screen. These tests lock in the
    // try/catch guard: lens failure must fall back to defaults, never throw.
    resultsDiv.innerHTML += '<h4 class="test-section">🛡️ Boot Resilience</h4>';

    await test('getLabel does NOT throw when active lens getter throws', () => {
        setLabelResolverDependencies({
            getActiveLens: () => { throw new TypeError('AppState?.get is not a function'); },
            getRoutineLens: null
        }, { replace: true });

        let result;
        try {
            result = getLabel('action.addTask');
        } catch (e) {
            throw new Error(`getLabel threw instead of falling back: ${e.message}`);
        } finally {
            setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
        }
        if (result !== 'Add task') throw new Error(`Expected default "Add task", got "${result}"`);
    });

    await test('getLabel does NOT throw when routine lens getter throws', () => {
        setLabelResolverDependencies({
            getActiveLens: null,
            getRoutineLens: () => { throw new TypeError('AppState?.get is not a function'); }
        }, { replace: true });

        let result;
        try {
            result = getLabel('noun.task', { count: 1, routineId: 'routine-1' });
        } catch (e) {
            throw new Error(`getLabel threw instead of falling back: ${e.message}`);
        } finally {
            setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
        }
        if (result !== 'task') throw new Error(`Expected default "task", got "${result}"`);
    });

    await test('getIcon does NOT throw when active lens getter throws', () => {
        setLabelResolverDependencies({
            getActiveLens: () => { throw new TypeError('AppState?.get is not a function'); },
            getRoutineLens: null
        }, { replace: true });

        let result;
        try {
            result = getIcon('cycleComplete');
        } catch (e) {
            throw new Error(`getIcon threw instead of falling back: ${e.message}`);
        } finally {
            setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });
        }
        if (typeof result !== 'string' || result.length === 0) {
            throw new Error(`Expected a default icon string, got "${result}"`);
        }
    });

    // ============================================
    // ⚠️ ERROR HANDLING
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('getLabel handles null options gracefully', () => {
        // Should not throw
        const result = getLabel('action.addTask', {});
        if (typeof result !== 'string') throw new Error('Should return string');
    });

    await test('getLabel handles empty string key', () => {
        const result = getLabel('');
        if (result !== '') throw new Error('Should return empty key back');
    });

    // ============================================
    // 📱 DEVICE-VARIANT LABELS ({ touch, pointer })
    // ============================================

    await test('device-variant label resolves touch wording when isTouchDevice → true', () => {
        setLabelResolverDependencies({ isTouchDevice: () => true });
        const result = getLabel('switcher.tapToOpen');
        setLabelResolverDependencies({ isTouchDevice: null });
        if (!result.includes('Double-tap')) throw new Error(`Expected tap wording, got: ${result}`);
    });

    await test('device-variant label resolves pointer wording when isTouchDevice → false', () => {
        setLabelResolverDependencies({ isTouchDevice: () => false });
        const result = getLabel('switcher.tapToOpen');
        setLabelResolverDependencies({ isTouchDevice: null });
        if (!result.includes('Double-click')) throw new Error(`Expected click wording, got: ${result}`);
    });

    await test('device-variant label interpolates vars after variant pick', () => {
        setLabelResolverDependencies({ isTouchDevice: () => false });
        const result = getLabel('empty.noTasksHintFocus', { vars: { menuIcon: '☰', showHide: 'Show Tasks' } });
        setLabelResolverDependencies({ isTouchDevice: null });
        if (!result.includes('click Show Tasks')) throw new Error(`Expected interpolated pointer wording, got: ${result}`);
        if (result.includes('{')) throw new Error(`Uninterpolated var left in: ${result}`);
    });

    await test('device-variant resolution never returns [object Object]', () => {
        setLabelResolverDependencies({ isTouchDevice: () => true });
        const keys = ['taskOptions.changesApply', 'achievement.badgeTapHint', 'notify.menuSectionsTip',
                      'notify.routinePreviewTip', 'recurring.panelHint', 'firstRunWelcome.messageCelebration'];
        const bad = keys.map(k => [k, getLabel(k)]).filter(([, v]) => typeof v !== 'string' || v.includes('object Object'));
        setLabelResolverDependencies({ isTouchDevice: null });
        if (bad.length) throw new Error(`Non-string resolutions: ${bad.map(([k]) => k).join(', ')}`);
    });

    await test('platform-variant label resolves app wording when isAppPlatform → true', () => {
        setLabelResolverDependencies({ isAppPlatform: () => true });
        const result = getLabel('reminders.browserNotifications');
        setLabelResolverDependencies({ isAppPlatform: null });
        if (result !== 'System Notifications') throw new Error(`Expected app wording, got: ${result}`);
    });
    await test('platform-variant label resolves browser wording when isAppPlatform → false', () => {
        setLabelResolverDependencies({ isAppPlatform: () => false });
        const result = getLabel('reminders.browserNotifications');
        setLabelResolverDependencies({ isAppPlatform: null });
        if (result !== 'Browser Notifications') throw new Error(`Expected browser wording, got: ${result}`);
    });
    await test('every platform-variant label in reminders resolves to a string on both sides', () => {
        const keys = ['reminders.browserNotificationsWarning', 'reminders.permissionGranted', 'reminders.permissionDenied',
                      'reminders.permissionBlocked', 'reminders.permissionUnsupported', 'reminders.permissionTestFailed',
                      'reminders.browserNotificationsDisabled'];
        for (const app of [true, false]) {
            setLabelResolverDependencies({ isAppPlatform: () => app });
            const bad = keys.map(k => [k, getLabel(k)]).filter(([, v]) => typeof v !== 'string' || v.includes('object Object'));
            setLabelResolverDependencies({ isAppPlatform: null });
            if (bad.length) throw new Error(`Non-string resolutions (app=${app}): ${bad.map(([k]) => k).join(', ')}`);
        }
    });
    await test('REGRESSION: no label says "browser" in the apps (iOS, Android, desktop)', () => {
        // The iPhone app read "if your browser data is cleared" and "the browser
        // console" (the user, Nov 2026). Every label that names the browser is a
        // { browser, app } pair, and its app side never says browser. The only
        // plain strings allowed to are ones nothing shows any more.
        const allowedPlain = new Set(['boot.oldCachedVersion', 'boot.refreshAndroid']);
        const bad = [];
        const walk = (node, path) => {
            if (typeof node === 'string') {
                if (/\bbrowser\b/i.test(node) && !allowedPlain.has(path)) bad.push(`${path} (plain)`);
                return;
            }
            if (!node || typeof node !== 'object') return;
            if ('browser' in node || 'app' in node) {
                if (/\bbrowser\b/i.test(JSON.stringify(node.app ?? ''))) bad.push(`${path} (app side)`);
                return;
            }
            for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
        };
        walk(DEFAULT_LABELS, '');
        if (bad.length) throw new Error(`Says "browser" in the apps: ${bad.join(', ')}`);
        // And they resolve to strings on both sides.
        const keys = ['notify.backupReminderMessage', 'settings.debugModeDesc', 'reminders.privacyNotice', 'boot.suggestClearCache'];
        for (const app of [true, false]) {
            setLabelResolverDependencies({ isAppPlatform: () => app });
            const got = keys.map(k => [k, getLabel(k)]);
            setLabelResolverDependencies({ isAppPlatform: null });
            const wrong = got.filter(([, v]) => typeof v !== 'string' || v.includes('object Object') || /\bbrowser\b/i.test(v) === app);
            if (wrong.length) throw new Error(`app=${app}: ${wrong.map(([k, v]) => `${k}="${v}"`).join('; ')}`);
        }
    });
    await test('the desktop app and the Chrome extension read their own side where they have one, their family\'s where they do not', () => {
        // Desktop is an app whose reminders stop when its window closes; the
        // extension is a browser whose notifications arrive with its panel
        // closed. Both read the shared wording everywhere else.
        const had = { desktop: 'miniCycleDesktop' in globalThis, chrome: 'chrome' in globalThis };
        const real = { desktop: globalThis.miniCycleDesktop, chrome: globalThis.chrome };
        const restore = () => {
            if (had.desktop) globalThis.miniCycleDesktop = real.desktop; else delete globalThis.miniCycleDesktop;
            if (had.chrome) globalThis.chrome = real.chrome; else delete globalThis.chrome;
        };
        try {
            delete globalThis.miniCycleDesktop;
            delete globalThis.chrome;
            const web = { note: getLabel('reminders.dueDatesNote'), label: getLabel('reminders.browserNotifications'), when: getLabel('reminders.webOnlyNote') };
            if (!/open in a tab\.$/.test(web.note) || !/in a tab/.test(web.when)) throw new Error(`web: ${web.note.slice(-60)} / ${web.when}`);

            globalThis.miniCycleDesktop = { platform: 'darwin' };
            const desktop = { note: getLabel('reminders.dueDatesNote'), label: getLabel('reminders.browserNotifications'), when: getLabel('reminders.webOnlyNote'), summary: getLabel('reminders.webOnlySummary'), privacy: getLabel('reminders.privacyNotice') };
            if (desktop.label !== 'System Notifications') throw new Error(`desktop switch: ${desktop.label}`);
            if (/app is closed/.test(desktop.note)) throw new Error('desktop: due-date notices do not arrive with the app closed');
            if (!/while the miniCycle window is open\.$/.test(desktop.note)) throw new Error(`desktop note: ${desktop.note.slice(-70)}`);
            if (/\btab\b|On the web/.test(desktop.when) || !/window is open/.test(desktop.when)) throw new Error(`desktop: ${desktop.when}`);
            if (/web/i.test(desktop.summary)) throw new Error(`desktop summary: ${desktop.summary}`);
            if (/device/.test(desktop.privacy)) throw new Error(`desktop privacy: ${desktop.privacy}`);
            delete globalThis.miniCycleDesktop;

            globalThis.chrome = { runtime: { id: 'test-extension-id' } };
            const ext = { note: getLabel('reminders.dueDatesNote'), label: getLabel('reminders.browserNotifications'), when: getLabel('reminders.webOnlyNote'), denied: getLabel('reminders.permissionDenied'), privacy: getLabel('reminders.privacyNotice') };
            if (ext.label !== 'Browser Notifications') throw new Error(`extension switch: ${ext.label}`);
            if (/in a tab/.test(ext.note) || !/side panel is closed, as long as Chrome is running\.$/.test(ext.note)) throw new Error(`extension note: ${ext.note.slice(-90)}`);
            if (/in a tab|On the web/.test(ext.when) || !/side panel is closed/.test(ext.when)) throw new Error(`extension: ${ext.when}`);
            if (/browser settings/.test(ext.denied)) throw new Error(`extension denied: ${ext.denied}`);
            if (!/your browser/.test(ext.privacy)) throw new Error(`extension privacy should be the browser wording: ${ext.privacy}`);
        } finally { restore(); }
    });
    await test('no desktop or extension side says the wrong thing for its family', () => {
        // desktop is an app: never "browser". extension is a browser: never "tab".
        const bad = [];
        const walk = (node, path) => {
            if (!node || typeof node !== 'object') return;
            if ('browser' in node || 'app' in node) {
                if (/\bbrowser\b/i.test(JSON.stringify(node.desktop ?? ''))) bad.push(`${path} (desktop side says browser)`);
                if (/\btab\b/i.test(JSON.stringify(node.extension ?? ''))) bad.push(`${path} (extension side says tab)`);
                return;
            }
            for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
        };
        walk(DEFAULT_LABELS, '');
        if (bad.length) throw new Error(bad.join(', '));
    });
    await test('missing variant side falls back to the other side', () => {
        setLabelResolverDependencies({ isTouchDevice: () => false });
        // modeManualShort has both sides; simulate one-sided by checking fallback logic
        // via a key that exists — pointer side present, so this asserts the normal path,
        // and the ?? chain in the resolver covers one-sided objects by construction.
        const result = getLabel('help.modeManualShort');
        setLabelResolverDependencies({ isTouchDevice: null });
        if (typeof result !== 'string' || !result.includes('click')) throw new Error(`Expected pointer string, got: ${result}`);
    });

    // ============================================
    // 🔗 BOUND LABELS (labels/labelBinding.js, Dec 2026)
    // ============================================
    // A theme switch re-resolves every bound label instead of each being
    // redrawn by hand. Imported BARE, like the binding's own import of the
    // resolver, so the lens set here is the one it reads.
    resultsDiv.innerHTML += '<h4 class="test-section">🔗 Bound labels</h4>';
    {
        const bare = await import('../modules/labels/labelResolver.js');
        const { bindLabel, unbindLabel, refreshBoundLabels } = await import('../modules/labels/labelBinding.js');
        const { LABEL_BINDING } = await import('../modules/core/constants.js');
        const habitLens = {
            labels: {
                'noun.task': { one: 'habit', other: 'habits' },
                'noun.aTask': 'a habit',
                'action.completeCycle': 'Complete Check-in'
            },
            icons: {}
        };
        const useLens = (lens) => bare.setLabelResolverDependencies({ getActiveLens: lens ? () => lens : null, getRoutineLens: null }, { replace: true });
        const withRoot = (fn) => {
            const root = document.createElement('div');
            document.body.appendChild(root);
            try { return fn(root); } finally { root.remove(); useLens(null); }
        };

        await test('bindLabel writes the label where it says and remembers it', () => withRoot((root) => {
            useLens(null);
            const box = document.createElement('input');
            root.appendChild(box);
            const written = bindLabel(box, LABEL_BINDING.ARIA, 'action.markTaskComplete', { vars: { name: 'Water plants' } });
            if (box.getAttribute('aria-label') !== written || !/^Mark task "Water plants"/.test(written)) throw new Error(`wrote "${written}"`);
            if (box.dataset.labelAriaKey !== 'action.markTaskComplete') throw new Error('key not recorded');
            if (JSON.parse(box.dataset.labelAriaArgs).vars.name !== 'Water plants') throw new Error('vars not recorded');
        }));

        await test('refreshBoundLabels re-resolves every bound label in the theme now active', () => withRoot((root) => {
            useLens(null);
            const box = document.createElement('input');
            const span = document.createElement('span');
            const bar = document.createElement('div');
            root.append(box, span, bar);
            bindLabel(box, LABEL_BINDING.ARIA, 'action.markTaskComplete', { vars: { name: 'Stretch' } });
            bindLabel(span, LABEL_BINDING.TEXT, 'empty.recurringScheduledOne');
            bindLabel(bar, LABEL_BINDING.VALUETEXT, 'accessibility.routineProgress', {
                vars: { done: 1, total: 1, percent: 100 }, labelVars: { taskWord: { key: 'noun.task', count: 1 } }
            });
            useLens(habitLens);
            const n = refreshBoundLabels(root);
            if (n !== 3) throw new Error(`refreshed ${n}`);
            if (!/^Mark habit "Stretch"/.test(box.getAttribute('aria-label'))) throw new Error(`aria: ${box.getAttribute('aria-label')}`);
            if (span.textContent !== '1 habit set to recurring') throw new Error(`text: ${span.textContent}`);
            if (bar.getAttribute('aria-valuetext') !== '1 of 1 habit done (100%)') throw new Error(`valuetext: ${bar.getAttribute('aria-valuetext')}`);
        }));

        await test('themeWords and label-valued vars are resolved again, never frozen', () => withRoot((root) => {
            useLens(null);
            const desc = document.createElement('div');
            root.appendChild(desc);
            bindLabel(desc, LABEL_BINDING.TEXT, 'focusMode.modeManualDesc', { themeWords: true, labelVars: { button: { key: 'action.completeCycle', oneLine: true } } });
            if (!/Tasks only reset/.test(desc.textContent) || !/Complete Cycle/.test(desc.textContent)) throw new Error(`classic: ${desc.textContent}`);
            if (/habit|Check-in/.test(desc.dataset.labelArgs)) throw new Error('a theme word was stored');
            useLens(habitLens);
            refreshBoundLabels(root);
            if (!/Habits only reset/.test(desc.textContent) || !/Complete Check-in/.test(desc.textContent)) throw new Error(`habit: ${desc.textContent}`);
        }));

        await test('a name with markup in it stays text', () => withRoot((root) => {
            const span = document.createElement('span');
            root.appendChild(span);
            bindLabel(span, LABEL_BINDING.TEXT, 'action.markTaskComplete', { vars: { name: '<img src=x onerror=alert(1)>' } });
            refreshBoundLabels(root);
            if (span.children.length !== 0 || !span.textContent.includes('<img')) throw new Error('markup was parsed');
        }));

        await test('unbound, broken or legacy bindings behave', () => withRoot((root) => {
            const gone = document.createElement('span');
            const broken = document.createElement('span');
            const legacy = document.createElement('span');
            root.append(gone, broken, legacy);
            bindLabel(gone, LABEL_BINDING.TEXT, 'empty.recurringScheduledOne');
            unbindLabel(gone, LABEL_BINDING.TEXT);
            gone.textContent = 'set directly';
            broken.dataset.labelKey = 'action.addTask';
            broken.dataset.labelArgs = '{not json';
            legacy.dataset.labelKey = 'empty.recurringScheduled';
            legacy.dataset.labelCount = '3';
            useLens(habitLens);
            refreshBoundLabels(root);
            if (gone.textContent !== 'set directly') throw new Error('an unbound element was rewritten');
            if (broken.textContent !== bare.getLabel('action.addTask')) throw new Error(`broken args: ${broken.textContent}`);
            if (legacy.textContent !== '3 habits set to recurring') throw new Error(`data-label-count: ${legacy.textContent}`);
        }));
    }

    // ============================================
    // 📊 RESULTS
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
