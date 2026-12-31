/**
 * FocusMode Tests
 * Tests for modules/ui/focusMode.js
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runFocusModeTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/ui/focusMode.js?v=${cacheBuster}`);
    const { UI_TIMEOUTS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);

    // These label assertions must name the KEY, never the default vocabulary's
    // English word. focusMode.{cycle,clear}ActionLabel are vocab-themable, and
    // getLabel() resolves through whatever lens is wired at the time:
    //
    //   themes.js calls setLabelResolverDependencies() at MODULE LOAD TIME and
    //   imports labelResolver.js UNVERSIONED, so the first test anywhere in the
    //   run that imports themes.js wires the ONE shared resolver to live
    //   AppState — permanently, for every test after it.
    //
    // That is why "data-label contains 'cycle'" held under `npm test` (per-module
    // isolation, themes.js never loaded, raw defaults) and failed in the in-app
    // "Run All" (one page, shared registry, live routine themed `fitness` →
    // "Complete\nWorkout", which contains no "cycle"). Measured Oct 2026; the
    // classic fallback happens to yield "Cycle", which is why this hid for so long.
    //
    // The contract worth testing is the mode→key MAPPING, not the wording, so
    // resolve the same keys the module does and compare. Importing labelResolver
    // unversioned is deliberate: it must be the instance focusMode.js itself uses.
    const { getLabel } = await import('../modules/labels/labelResolver.js');
    const cycleLabel = () => getLabel('focusMode.cycleActionLabel');
    const clearLabel = () => getLabel('focusMode.clearActionLabel');

    resultsDiv.innerHTML = '<h2>FocusMode Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('setFocusModeDependencies is exported as a function', () => {
        if (typeof mod.setFocusModeDependencies !== 'function') throw new Error('Missing export');
    });

    await test('FocusMode class is exported', () => {
        if (typeof mod.FocusMode !== 'function') throw new Error('Missing class export');
    });

    await test('initFocusMode is exported as a function', () => {
        if (typeof mod.initFocusMode !== 'function') throw new Error('Missing export');
    });

    await test('getFocusMode is exported as a function', () => {
        if (typeof mod.getFocusMode !== 'function') throw new Error('Missing export');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ DI Setup</h4>';

    await test('setFocusModeDependencies accepts an object without throwing', () => {
        mod.setFocusModeDependencies({});
    });

    await test('setFocusModeDependencies accepts mock dependencies', () => {
        mod.setFocusModeDependencies({
            AppState: { get: () => ({ settings: {} }), update: () => {} },
            getElementById: (id) => document.getElementById(id),
            getBody: () => document.body,
            safeAddEventListener: () => {}
        });
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🏗️ Class Instantiation</h4>';

    await test('FocusMode can be instantiated', () => {
        const instance = new mod.FocusMode();
        if (!instance) throw new Error('Failed to create instance');
    });

    await test('Instance has init method', () => {
        const instance = new mod.FocusMode();
        if (typeof instance.init !== 'function') throw new Error('Missing init method');
    });

    await test('Instance has activate method', () => {
        const instance = new mod.FocusMode();
        if (typeof instance.activate !== 'function') throw new Error('Missing activate method');
    });

    await test('Instance has deactivate method', () => {
        const instance = new mod.FocusMode();
        if (typeof instance.deactivate !== 'function') throw new Error('Missing deactivate method');
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🔄 Action button follows the mode</h4>';

    // The shortcut and undo change the mode without telling Focus View; the
    // button's caption must follow the body's mode class like its icon does.
    await test('a mode-class change from anywhere refreshes the action button (and nothing else does)', async () => {
        const instance = new mod.FocusMode();
        let refreshes = 0;
        instance._updateActionButtonAria = () => { refreshes++; };
        const host = document.createElement('div');
        host.className = 'manual-cycle-mode';
        instance._watchModeClass(host);
        const tick = () => new Promise(r => setTimeout(r, 0));
        host.classList.add('some-other-class'); await tick();
        if (refreshes !== 0) throw new Error('an unrelated class change must not refresh');
        host.classList.replace('manual-cycle-mode', 'todo-mode-mode'); await tick();
        if (refreshes !== 1) throw new Error(`manual → to-do should refresh once, got ${refreshes}`);
        instance.destroy?.();
        host.classList.replace('todo-mode-mode', 'auto-cycle-mode'); await tick();
        if (refreshes !== 1) throw new Error('destroy() must stop the watch');
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🔀 Switch Mode wording</h4>';

    // The descriptions are bound labels since Dec 2026 (labels/labelBinding.js):
    // drawn onto an element, which a theme switch re-resolves.
    const describe = (fm, descKey, buttonKey) => {
        const el = document.createElement('div');
        fm._bindModeDescription(el, descKey, buttonKey);
        return el.textContent;
    };

    // Focus View has no "Complete Cycle" / "Clear Completed" button — the
    // dialog must name the round action button by the label it shows.
    await test('Manual Cycle description names Focus View\'s own button', () => {
        const text = describe(new mod.FocusMode(), 'focusMode.modeManualDesc', 'focusMode.cycleActionLabel');
        const button = cycleLabel().replace(/\s*\n\s*/g, ' ');
        if (!text.includes(`the ${button} button`)) throw new Error(`expected "the ${button} button", got: ${text}`);
        if (/Complete Cycle|\{button\}/.test(text)) throw new Error(`names a button Focus View does not have: ${text}`);
    });

    await test('To-Do description joins the two-line Clear label into one line', () => {
        const text = describe(new mod.FocusMode(), 'focusMode.modeTodoDesc', 'focusMode.clearActionLabel');
        const button = clearLabel().replace(/\s*\n\s*/g, ' ');
        if (!text.includes(`the ${button} button`) || text.includes('\n')) throw new Error(`got: ${JSON.stringify(text)}`);
        if (/Clear Completed/.test(text)) throw new Error(`names Home View's button: ${text}`);
    });

    // The descriptions carry the active theme's words (labels/themeWords.js):
    // every placeholder filled, the task noun capitalised to open a sentence.
    await test('Switch Mode descriptions fill every theme placeholder', () => {
        const fm = new mod.FocusMode();
        const texts = [
            describe(fm, 'help.modeAutoShort'),
            describe(fm, 'focusMode.modeManualDesc', 'focusMode.cycleActionLabel'),
            describe(fm, 'focusMode.modeTodoDesc', 'focusMode.clearActionLabel')
        ];
        for (const text of texts) {
            if (/\{[a-zA-Z]+\}/.test(text)) throw new Error(`unfilled placeholder: ${text}`);
        }
        if (!/^[A-Z]/.test(texts[0])) throw new Error(`should open with the capitalised task noun: ${texts[0]}`);
    });

    await test('Instance has toggle method', () => {
        const instance = new mod.FocusMode();
        if (typeof instance.toggle !== 'function') throw new Error('Missing toggle method');
    });

    await test('Instance has initialized property defaulting to false', () => {
        const instance = new mod.FocusMode();
        if (instance.initialized !== false) throw new Error('initialized should default to false');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('Constructor does not throw with no arguments', () => {
        try {
            new mod.FocusMode();
        } catch (e) {
            throw new Error('Constructor should not throw: ' + e.message);
        }
    });

    await test('setFocusModeDependencies handles null gracefully', () => {
        try {
            mod.setFocusModeDependencies(null);
        } catch (e) {
            // Acceptable to throw on null — should not crash the module
        }
    });

    await test('the eye / × control follows the active carousel panel into the slot beneath it', () => {
        setupDOMScaffold();
        const stats = document.createElement('section'); stats.id = 'stats-panel';
        document.body.appendChild(stats);
        const taskPanel = document.createElement('section'); taskPanel.id = 'focus-task-panel';
        const card = document.createElement('div'); card.className = 'focus-task-card';
        taskPanel.appendChild(card); document.body.appendChild(taskPanel);
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            getBody: () => document.body,
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn)
        });
        const fm = new mod.FocusMode();
        try {
            fm.init();
            const eye = document.getElementById('focus-mode-btn');
            const exit = document.getElementById('focus-mode-exit-btn');
            if (!eye?.closest('.progress-focus-row') || !exit?.closest('.progress-focus-row')) throw new Error('both controls start in the routine card\'s progress row');

            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: { id: 'stats-panel', changed: true } }));
            const statsSlot = stats.lastElementChild;
            if (!statsSlot?.classList.contains('panel-action-slot')) throw new Error('the Stats panel gets a .panel-action-slot as its last row');
            if (!statsSlot.contains(eye) || !statsSlot.contains(exit)) throw new Error('both controls move into the Stats panel\'s slot');

            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: { id: 'focus-task-panel', changed: true } }));
            const taskSlot = taskPanel.lastElementChild;
            if (!taskSlot?.classList.contains('panel-action-slot') || !taskSlot.contains(exit)) throw new Error('the Task panel\'s slot hangs off the panel itself (beneath its card), as its last child');
            if (card.querySelector('.panel-action-slot')) throw new Error('the slot must not be INSIDE the card');
            if (statsSlot.childElementCount !== 0) throw new Error('the Stats slot is left empty (it collapses via CSS)');

            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: { id: 'task-view', changed: true } }));
            if (!eye.closest('.progress-focus-row') || !exit.closest('.progress-focus-row')) throw new Error('back on the routine panel both controls return to the progress row');
            if (stats.querySelectorAll('.panel-action-slot').length !== 1) throw new Error('a panel gets ONE slot, reused across visits');

            // The Complete Cycle / Clear button is its OWN element under <body>
            // (never inside a transformed panel), so following the carousel
            // can't move it — and the eye follows in Focus View too.
            const action = document.getElementById('focus-action-btn');
            if (!action || action.parentNode !== document.body) throw new Error('#focus-action-btn must be a direct child of <body>');
            fm._active = true;
            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: { id: 'stats-panel', changed: true } }));
            if (!statsSlot.contains(exit) || !statsSlot.contains(eye)) throw new Error('in Focus View both the × and the (hidden) eye follow the carousel');
            if (action.parentNode !== document.body) throw new Error('the action button must not move with the carousel');
            fm._updateActionButtonAria('todo-mode');
            if (!action.getAttribute('data-label') || !/clear/i.test(action.getAttribute('aria-label') || '')) throw new Error('the action button carries the mode caption / aria, not the eye: ' + action.getAttribute('aria-label'));
            if (eye.hasAttribute('data-label') || !/focus/i.test(eye.getAttribute('aria-label') || '')) throw new Error('the eye keeps its enter-Focus-View aria and no caption');
            fm._active = false;
            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: { id: 'task-view', changed: true } }));
        } finally {
            fm.destroy();
            stats.remove(); taskPanel.remove();
            teardownDOMScaffold();
        }
    });

    await test('the action button clicks Complete All in manual / to-do mode and does nothing in Auto Cycle', () => {
        setupDOMScaffold();
        const completeAll = document.createElement('button'); completeAll.id = 'completeAll';
        let clicks = 0; completeAll.addEventListener('click', () => { clicks++; });
        document.body.appendChild(completeAll);
        const mk = (autoReset, deleteCheckedTasks) => ({ isReady: () => true, get: () => ({ appState: { activeRoutineId: 'c1' }, data: { routine: { c1: { autoReset, deleteCheckedTasks } } }, settings: { focusModeActive: false } }), update: () => {} });
        const run = (AppState) => {
            mod.setFocusModeDependencies({ AppState, getElementById: (id) => document.getElementById(id), getBody: () => document.body, safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn) });
            const fm = new mod.FocusMode();
            try { fm.init(); document.getElementById('focus-action-btn').click(); } finally { fm.destroy(); }
        };
        try {
            run(mk(false, false)); if (clicks !== 1) throw new Error('manual cycle: expected one Complete All click, got ' + clicks);
            run(mk(false, true));  if (clicks !== 2) throw new Error('to-do: expected a Clear (Complete All) click');
            run(mk(true, false));  if (clicks !== 2) throw new Error('auto cycle: the action button must do nothing');
        } finally {
            completeAll.remove();
            teardownDOMScaffold();
        }
    });

    // ============================================
    // Helpers for the menu / mode tests below
    // ============================================
    function createMockAppState(overrides = {}) {
        const state = {
            appState: { activeRoutineId: 'cycle-1' },
            data: { routine: { 'cycle-1': { autoReset: false, deleteCheckedTasks: false } } },
            settings: { focusModeActive: false },
            ...overrides
        };
        return {
            isReady: () => true,
            get: () => state,
            update: (producer) => producer(state)
        };
    }

    /**
     * Build a minimal DOM scaffold so init() can run successfully.
     * Returns the elements in case a test wants to assert on them.
     */
    function setupDOMScaffold() {
        // Clean any leftovers from earlier runs
        for (const id of [
            'task-view', 'taskList', 'mode-selector',
            'empty-state', 'undo-redo-buttons', 'nav-dots',
            'focus-mode-btn', 'focus-action-btn', 'focus-mode-menu-btn', 'focus-mode-menu',
            'focus-mode-mode-modal', 'focus-mode-mode-done-btn'
        ]) {
            document.getElementById(id)?.remove();
        }

        const taskView = document.createElement('div');
        taskView.id = 'task-view';

        const progressContainer = document.createElement('div');
        progressContainer.className = 'progress-container';
        taskView.appendChild(progressContainer);

        const taskList = document.createElement('div');
        taskList.id = 'taskList';
        taskView.appendChild(taskList);

        const emptyState = document.createElement('div');
        emptyState.id = 'empty-state';
        emptyState.innerHTML = '<div class="empty-state-hint">Press the + button</div>';
        taskView.appendChild(emptyState);

        document.body.appendChild(taskView);

        const modeSelector = document.createElement('select');
        modeSelector.id = 'mode-selector';
        for (const v of ['auto-cycle', 'manual-cycle', 'todo-mode']) {
            const opt = document.createElement('option');
            opt.value = v;
            modeSelector.appendChild(opt);
        }
        document.body.appendChild(modeSelector);

        const undoRedo = document.createElement('div');
        undoRedo.id = 'undo-redo-buttons';
        document.body.appendChild(undoRedo);

        const navDots = document.createElement('nav');
        navDots.id = 'nav-dots';
        document.body.appendChild(navDots);

        return { taskView, taskList, emptyState, modeSelector, undoRedo, navDots };
    }

    function teardownDOMScaffold() {
        for (const id of [
            'task-view', 'mode-selector', 'undo-redo-buttons', 'nav-dots',
            'focus-mode-mode-modal',
            'focus-mode-menu', 'focus-mode-menu-btn'
        ]) {
            document.getElementById(id)?.remove();
        }
    }

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🎯 _getCurrentMode</h4>';

    await test('_getCurrentMode returns "todo-mode" when deleteCheckedTasks is true', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState({
                data: { routine: { 'cycle-1': { autoReset: true, deleteCheckedTasks: true } } }
            })
        });
        const instance = new mod.FocusMode();
        const result = instance._getCurrentMode();
        teardownDOMScaffold();
        if (result !== 'todo-mode') throw new Error(`Expected todo-mode, got: ${result}`);
    });

    await test('_getCurrentMode returns "auto-cycle" when autoReset true and deleteCheckedTasks false', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState({
                data: { routine: { 'cycle-1': { autoReset: true, deleteCheckedTasks: false } } }
            })
        });
        const instance = new mod.FocusMode();
        const result = instance._getCurrentMode();
        teardownDOMScaffold();
        if (result !== 'auto-cycle') throw new Error(`Expected auto-cycle, got: ${result}`);
    });

    await test('_getCurrentMode returns "manual-cycle" when both flags false', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState({
                data: { routine: { 'cycle-1': { autoReset: false, deleteCheckedTasks: false } } }
            })
        });
        const instance = new mod.FocusMode();
        const result = instance._getCurrentMode();
        teardownDOMScaffold();
        if (result !== 'manual-cycle') throw new Error(`Expected manual-cycle, got: ${result}`);
    });

    await test('_getCurrentMode defaults to "manual-cycle" when state is unavailable', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: { isReady: () => false, get: () => null, update: () => {} }
        });
        const instance = new mod.FocusMode();
        const result = instance._getCurrentMode();
        teardownDOMScaffold();
        if (result !== 'manual-cycle') throw new Error(`Expected manual-cycle fallback, got: ${result}`);
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📋 Menu Structure</h4>';

    await test('init() creates menu with the expected action items in order', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();

        const menuItems = document.querySelectorAll('.focus-mode-menu-item');
        const actions = Array.from(menuItems).map(el => el.dataset.action);
        const expected = [
            // welcome-screen is FIRST and in a group of its own — leaving for the
            // Welcome Screen is a different kind of action from the routine/view/
            // bulk items, and the lone group is what renders the divider after it.
            'welcome-screen',
            'switch-mode', 'switch-routines', 'create-routine',
            'toggle-input-bar', 'toggle-dark-mode', 'themes', 'uncheck-all', 'delete-all',
            'keyboard-shortcuts', 'settings', 'exit'
        ];
        instance.destroy();
        teardownDOMScaffold();

        if (actions.length !== expected.length) {
            throw new Error(`Expected ${expected.length} items, got ${actions.length}: ${actions.join(', ')}`);
        }
        for (let i = 0; i < expected.length; i++) {
            if (actions[i] !== expected[i]) {
                throw new Error(`Item ${i}: expected "${expected[i]}", got "${actions[i]}"`);
            }
        }
    });

    await test('init() inserts a separator between each group (5 separators total)', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();

        const separators = document.querySelectorAll('.focus-mode-menu-separator');
        instance.destroy();
        teardownDOMScaffold();

        // Groups: welcome | routine | view | bulk | leave | exit → 5 separators.
        // The count is derived from the group list, so adding an item to an
        // EXISTING group must not change it — only a new group may.
        if (separators.length !== 5) {
            throw new Error(`Expected 5 separators, got ${separators.length}`);
        }
    });

    await test('separators have role="separator" for ARIA', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();

        const seps = document.querySelectorAll('.focus-mode-menu-separator');
        const allHaveRole = Array.from(seps).every(s => s.getAttribute('role') === 'separator');
        instance.destroy();
        teardownDOMScaffold();

        if (!allHaveRole) throw new Error('All separators must have role="separator"');
    });

    await test('Delete all item carries the destructive modifier class', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();

        const deleteItem = document.querySelector('[data-action="delete-all"]');
        const hasClass = deleteItem?.classList.contains('focus-mode-menu-item--destructive');
        instance.destroy();
        teardownDOMScaffold();

        if (!hasClass) throw new Error('Delete all should have focus-mode-menu-item--destructive class');
    });

    await test('Non-destructive items do NOT carry the destructive modifier class', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();

        const otherItems = document.querySelectorAll(
            '.focus-mode-menu-item:not([data-action="delete-all"])'
        );
        const anyHasDestructive = Array.from(otherItems).some(el =>
            el.classList.contains('focus-mode-menu-item--destructive')
        );
        instance.destroy();
        teardownDOMScaffold();

        if (anyHasDestructive) throw new Error('Only delete-all should have the destructive class');
    });

    await test('Mode item exists with the FOCUS_MODE_MODE_ITEM id', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();

        const modeItem = document.getElementById('focus-mode-mode-item');
        instance.destroy();
        teardownDOMScaffold();

        if (!modeItem) throw new Error('Mode item should be findable by id "focus-mode-mode-item"');
        if (modeItem.dataset.action !== 'switch-mode') {
            throw new Error('Mode item should have data-action="switch-mode"');
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🎬 _handleMenuAction Dispatch</h4>';

    await test('switch-routines action calls switchMiniCycle dep', () => {
        let called = false;
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            switchMiniCycle: () => { called = true; }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance._handleMenuAction('switch-routines');
        instance.destroy();
        teardownDOMScaffold();
        if (!called) throw new Error('switchMiniCycle dep should have been called');
    });

    await test('create-routine action calls createNewMiniCycle dep', () => {
        let called = false;
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            createNewMiniCycle: () => { called = true; }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance._handleMenuAction('create-routine');
        instance.destroy();
        teardownDOMScaffold();
        if (!called) throw new Error('createNewMiniCycle dep should have been called');
    });

    await test('uncheck-all action calls clearAllTasks dep', () => {
        let called = false;
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            clearAllTasks: () => { called = true; }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance._handleMenuAction('uncheck-all');
        instance.destroy();
        teardownDOMScaffold();
        if (!called) throw new Error('clearAllTasks dep should have been called');
    });

    await test('delete-all action calls deleteAllTasks dep (delegates confirmation)', () => {
        let called = false;
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            deleteAllTasks: () => { called = true; }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance._handleMenuAction('delete-all');
        instance.destroy();
        teardownDOMScaffold();
        if (!called) throw new Error('deleteAllTasks dep should have been called');
    });

    await test('the input bar menu item names what it will do', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        document.body.classList.remove('input-bar-visible');
        instance.init();
        const item = () => document.querySelector('[data-action="toggle-input-bar"]');
        try {
            if (item().textContent !== 'Add Tasks') throw new Error(`hidden bar: got "${item().textContent}"`);
            document.body.classList.add('input-bar-visible');
            instance._refreshInputBarItemLabel();
            if (item().textContent !== 'Hide Add Task Bar') throw new Error(`shown bar: got "${item().textContent}"`);
        } finally {
            document.body.classList.remove('input-bar-visible');
            instance.destroy();
            teardownDOMScaffold();
        }
    });

    await test('toggle-input-bar action clicks the existing toggle button', () => {
        let clicked = false;
        setupDOMScaffold();
        const toggleBtn = document.createElement('button');
        toggleBtn.id = 'toggle-task-input-btn';
        toggleBtn.addEventListener('click', () => { clicked = true; });
        document.body.appendChild(toggleBtn);

        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance._handleMenuAction('toggle-input-bar');
        instance.destroy();
        toggleBtn.remove();
        teardownDOMScaffold();

        if (!clicked) throw new Error('Existing toggle-task-input-btn should have been clicked');
    });

    // Focus View makes the ⋯ menu the ONLY menu — focus-mode.css gives the main
    // ☰ button `pointer-events: none` and stacks this trigger over it. Settings
    // was the one ☰ entry with no counterpart here, so a routine run in Focus
    // View had to be abandoned to reach it.
    await test('settings action clicks the existing open-settings button', () => {
        let clicked = false;
        setupDOMScaffold();
        const settingsBtn = document.createElement('button');
        settingsBtn.id = 'open-settings';
        settingsBtn.addEventListener('click', () => { clicked = true; });
        document.body.appendChild(settingsBtn);

        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance._handleMenuAction('settings');
        instance.destroy();
        settingsBtn.remove();
        teardownDOMScaffold();

        if (!clicked) throw new Error('Existing open-settings button should have been clicked');
    });

    // Dec 2026: Themes joins the menu once a theme beyond Classic is unlocked.
    const themesWorld = (unlocked) => {
        setupDOMScaffold();
        const vtm = { ids: unlocked, getUnlockedThemeIds() { return this.ids; } };
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            vocabThemeManager: vtm,
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        const item = () => document.querySelector('.focus-mode-menu-item[data-action="themes"]');
        const done = () => { instance.destroy(); teardownDOMScaffold(); };
        return { instance, vtm, item, done };
    };

    await test('Themes is left out of the menu while only Classic is unlocked', () => {
        const { item, done } = themesWorld(['classic']);
        try {
            if (!item()) throw new Error('no Themes item built');
            if (item().hidden !== true) throw new Error('Themes should be hidden with Classic only');
            if (item().textContent !== getLabel('focusMode.themes')) throw new Error(`named "${item().textContent}"`);
        } finally { done(); }
    });

    await test('Themes shows once a theme is unlocked, checked each time the menu opens', () => {
        const { instance, vtm, item, done } = themesWorld(['classic']);
        try {
            vtm.ids = ['classic', 'habit-tracker'];
            instance._openMenu();
            if (item().hidden !== false) throw new Error('an unlocked theme should show the Themes item on the next open');
            instance._closeMenu();
        } finally { done(); }
    });

    await test('Themes is left out when the theme manager is not wired', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            vocabThemeManager: null,   // the setter merges: clear the one the tests above wired
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        const hidden = document.querySelector('.focus-mode-menu-item[data-action="themes"]')?.hidden;
        instance.destroy();
        teardownDOMScaffold();
        if (hidden !== true) throw new Error('without the theme manager there is nothing to show');
    });

    await test('themes action clicks the existing open-themes-panel button', () => {
        let clicked = false;
        const { instance, done } = themesWorld(['classic', 'fitness']);
        const themesBtn = document.createElement('button');
        themesBtn.id = 'open-themes-panel';
        themesBtn.addEventListener('click', () => { clicked = true; });
        document.body.appendChild(themesBtn);
        try {
            instance._handleMenuAction('themes');
        } finally { themesBtn.remove(); done(); }
        if (!clicked) throw new Error('Existing open-themes-panel button should have been clicked');
    });

    await test('settings sits in its own group (with Keyboard Shortcuts), separated from bulk ops and exit', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();

        const menu = document.getElementById('focus-mode-menu');
        const kids = Array.from(menu.children);
        const idx = kids.findIndex(el => el.dataset && el.dataset.action === 'settings');
        // The group settings belongs to: back to the nearest separator. Since
        // Oct 2026 it is the two "open a window" items, Keyboard Shortcuts and
        // Settings — still never the bulk ops or exit.
        let start = idx;
        while (start > 0 && kids[start - 1].getAttribute('role') !== 'separator') start--;
        const group = kids.slice(start, idx + 1).map(el => el.dataset && el.dataset.action);
        const prevIsSeparator = start > 0 && kids[start - 1].getAttribute('role') === 'separator'
            && group.every(a => a === 'keyboard-shortcuts' || a === 'settings');
        const nextIsSeparator = idx >= 0 && idx + 1 < kids.length &&
            kids[idx + 1].getAttribute('role') === 'separator';
        instance.destroy();
        teardownDOMScaffold();

        if (idx < 0) throw new Error('settings item not found in the menu');
        // A group of one: separators on both sides. Grouping it with the bulk
        // ops would file "open a settings panel" next to "delete all tasks".
        if (!prevIsSeparator) throw new Error('settings should be separated from the bulk group above it');
        if (!nextIsSeparator) throw new Error('settings should be separated from exit below it');
    });

    await test('REGRESSION: teardown (boot retry) leaves the saved Focus View setting alone', () => {
        // destroy() runs on every boot retry. It used to save focusModeActive =
        // false, so the rebuilt app — which reads that setting to decide whether
        // to open Focus View — came back in Home View after any retry.
        setupDOMScaffold();
        const appState = createMockAppState({ settings: { focusModeActive: true } });
        mod.setFocusModeDependencies({
            AppState: appState,
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance.destroy();
        teardownDOMScaffold();
        if (appState.get().settings.focusModeActive !== true) throw new Error('destroy() switched the saved Focus View setting off');
    });

    await test('exit action calls deactivate', () => {
        let deactivated = false;
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState({ settings: { focusModeActive: true } }),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        // Spy on deactivate
        const original = instance.deactivate.bind(instance);
        instance.deactivate = () => { deactivated = true; original(); };
        instance._handleMenuAction('exit');
        instance.destroy();
        teardownDOMScaffold();
        if (!deactivated) throw new Error('exit action should call deactivate');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📍 "The × moved" one-time notice</h4>';

    // Resting the pointer on the exit button asks the Help window for its tip
    // after a dwell; a sweep that leaves before the dwell asks for nothing.
    // Timers are captured rather than waited out (same trick as the help
    // window tests' runAutoHide).
    await test('exit button hover asks for the help tip after the dwell, not on a pass-through', () => {
        setupDOMScaffold();
        const tipCalls = [];
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showFocusExitTip: (trigger) => { tipCalls.push(trigger); }
        });
        const instance = new mod.FocusMode();
        instance.init();
        const exit = document.getElementById('focus-mode-exit-btn');
        if (!exit) throw new Error('exit button was not created on init');

        const realSetTimeout = window.setTimeout;
        const realClearTimeout = window.clearTimeout;
        const scheduled = [];
        const cleared = [];
        let nextId = 100;
        window.setTimeout = (cb, delay) => { const id = nextId++; scheduled.push({ id, cb, delay }); return id; };
        window.clearTimeout = (id) => { cleared.push(id); };
        try {
            // Pass-through: enter then leave before the dwell elapses.
            exit.dispatchEvent(new Event('mouseenter'));
            const sweep = scheduled[scheduled.length - 1];
            if (!sweep || sweep.delay !== UI_TIMEOUTS.HOVER_TIP_DWELL) throw new Error(`hover did not arm a ${UI_TIMEOUTS.HOVER_TIP_DWELL}ms dwell timer`);
            exit.dispatchEvent(new Event('mouseleave'));
            if (!cleared.includes(sweep.id)) throw new Error('leaving before the dwell did not cancel the timer');
            if (tipCalls.length !== 0) throw new Error('a pass-through asked for the tip');

            // Dwell: enter and let the timer fire.
            exit.dispatchEvent(new Event('mouseenter'));
            const dwell = scheduled[scheduled.length - 1];
            if (dwell === sweep) throw new Error('re-entering did not arm a fresh timer');
            dwell.cb();
            if (tipCalls.length !== 1 || tipCalls[0] !== 'hover') throw new Error(`expected one 'hover' tip request, got ${JSON.stringify(tipCalls)}`);
        } finally {
            window.setTimeout = realSetTimeout;
            window.clearTimeout = realClearTimeout;
            instance.destroy();
            teardownDOMScaffold();
        }
    });

    // Keyboard focus rides the same dwell: a focus that matches :focus-visible
    // arms it, blur cancels it, and a pointer-originated focus (no match) is
    // left to the hover path. matches() is stubbed because programmatic
    // focus() does not reliably count as focus-visible in a test page.
    await test('exit button keyboard focus arms the help-tip dwell; pointer focus and blur do not', () => {
        setupDOMScaffold();
        const tipCalls = [];
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showFocusExitTip: (trigger) => { tipCalls.push(trigger); }
        });
        const instance = new mod.FocusMode();
        instance.init();
        const exit = document.getElementById('focus-mode-exit-btn');
        if (!exit) throw new Error('exit button was not created on init');

        const realSetTimeout = window.setTimeout;
        const realClearTimeout = window.clearTimeout;
        const scheduled = [];
        const cleared = [];
        let nextId = 500;
        window.setTimeout = (cb, delay) => { const id = nextId++; scheduled.push({ id, cb, delay }); return id; };
        window.clearTimeout = (id) => { cleared.push(id); };
        let keyboard = false;
        const realMatches = exit.matches.bind(exit);
        exit.matches = (sel) => sel === ':focus-visible' ? keyboard : realMatches(sel);
        try {
            // Pointer-originated focus: nothing armed.
            keyboard = false;
            exit.dispatchEvent(new Event('focus'));
            if (scheduled.length !== 0) throw new Error('a non-keyboard focus armed the dwell');

            // Keyboard focus then blur before the dwell: armed, then cancelled.
            keyboard = true;
            exit.dispatchEvent(new Event('focus'));
            const armed = scheduled[scheduled.length - 1];
            if (!armed || armed.delay !== UI_TIMEOUTS.HOVER_TIP_DWELL) throw new Error('keyboard focus did not arm the dwell timer');
            exit.dispatchEvent(new Event('blur'));
            if (!cleared.includes(armed.id)) throw new Error('blur did not cancel the dwell timer');
            if (tipCalls.length !== 0) throw new Error('a Tab passing through asked for the tip');

            // Keyboard focus that rests: fires once.
            exit.dispatchEvent(new Event('focus'));
            scheduled[scheduled.length - 1].cb();
            if (tipCalls.length !== 1 || tipCalls[0] !== 'hover') throw new Error(`expected one tip request, got ${JSON.stringify(tipCalls)}`);
        } finally {
            window.setTimeout = realSetTimeout;
            window.clearTimeout = realClearTimeout;
            instance.destroy();
            teardownDOMScaffold();
        }
    });

    // The × to leave Focus View moved from the top-left corner to under the
    // routine list in v2.594 (2026-10-10). A user whose data predates that knew
    // the old spot and is told once; new data never is; and once told, never again.
    const BEFORE_MOVE = Date.UTC(2026, 8, 1);   // 1 Sep 2026
    const AFTER_MOVE = Date.UTC(2026, 10, 1);   // 1 Nov 2026
    function enterFocusWith({ createdAt, seen }) {
        setupDOMScaffold();
        const notificationCalls = [];
        const AppState = createMockAppState({ metadata: { createdAt }, settings: { focusModeActive: false, onboardingCompleted: true, ...(seen ? { focusExitMovedNoticeSeen: true } : {}) } });
        mod.setFocusModeDependencies({
            AppState,
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showNotification: (msg, type, duration) => { notificationCalls.push({ msg, type, duration }); }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance.activate(true);
        const moved = notificationCalls.filter(n => /has moved/i.test(n.msg));
        const flag = AppState.get().settings.focusExitMovedNoticeSeen;
        instance.deactivate();
        instance.destroy();
        teardownDOMScaffold();
        return { moved, flag };
    }
    await test('a user whose data predates the move is told once, and the flag is saved', () => {
        const r = enterFocusWith({ createdAt: BEFORE_MOVE });
        if (r.moved.length !== 1) throw new Error(`expected one notice, got ${r.moved.length}`);
        if (r.flag !== true) throw new Error('the seen flag was not saved');
    });
    await test('a user whose data postdates the move is never told, but the flag is still set so it cannot fire later', () => {
        const r = enterFocusWith({ createdAt: AFTER_MOVE });
        if (r.moved.length !== 0) throw new Error('a new user has nothing to relearn');
        if (r.flag !== true) throw new Error('the flag should be set silently');
    });
    await test('once seen, it never comes back', () => {
        const r = enterFocusWith({ createdAt: BEFORE_MOVE, seen: true });
        if (r.moved.length !== 0) throw new Error('the notice repeated');
    });
    await test('the notice is shown on a restored (silent) entry too — that is the first entry after updating', () => {
        const r = enterFocusWith({ createdAt: BEFORE_MOVE });
        if (r.moved.length !== 1) throw new Error('silent activation (session restore) must still show it once');
    });

    resultsDiv.innerHTML += '<h4 class="test-section">⎋ Two presses of Escape leave Focus View</h4>';

    // The first Escape arms and says "press again"; the second leaves. A press
    // that closes a notification can never be the one that leaves, but it arms:
    // until Dec 2026 it disarmed, so with a notice showing (a new user's "You're
    // in Focus View" stays until closed) leaving took three presses (test report).
    function enterFocusForEscape() {
        setupDOMScaffold();
        const hints = [];
        mod.setFocusModeDependencies({
            AppState: createMockAppState({ settings: { focusModeActive: false, onboardingCompleted: true, focusExitMovedNoticeSeen: true } }),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showNotification: (msg) => { if (msg === getLabel('focusMode.escapeAgainToExit')) hints.push(msg); }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance.activate(true);
        const notice = () => {
            const el = document.createElement('div');
            el.className = 'notification';
            document.body.appendChild(el);
            return el;
        };
        // modalManager's Escape closes every notification later in the same dispatch.
        const escape = async (closing = []) => {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            closing.forEach(el => el.remove());
            await new Promise(resolve => setTimeout(resolve, 0));
        };
        const done = () => { instance.destroy(); teardownDOMScaffold(); };
        return { instance, hints, notice, escape, done };
    }

    await test('with nothing else open, the first Escape warns and the second leaves', async () => {
        const f = enterFocusForEscape();
        try {
            await f.escape();
            if (!f.instance.isActive()) throw new Error('one press left Focus View');
            if (f.hints.length !== 1) throw new Error('the first press did not say to press again');
            await f.escape();
            if (f.instance.isActive()) throw new Error('the second press did not leave');
        } finally { f.done(); }
    });

    await test('REGRESSION: with a notice showing, the press that closes it warns, and the next leaves', async () => {
        const f = enterFocusForEscape();
        try {
            const n = f.notice();
            await f.escape([n]);
            if (!f.instance.isActive()) throw new Error('the press that closed a notice left Focus View');
            if (f.hints.length !== 1) throw new Error('closing the notice did not say to press again');
            await f.escape();
            if (f.instance.isActive()) throw new Error('two presses did not leave: the app asks for two');
        } finally { f.done(); }
    });

    await test('a press that closes a notice never leaves, even when armed', async () => {
        const f = enterFocusForEscape();
        try {
            await f.escape();                 // armed
            const n = f.notice();             // something else pops up
            await f.escape([n]);
            if (!f.instance.isActive()) throw new Error('an Escape that closed a notice left the view unwarned');
            await f.escape();
            if (f.instance.isActive()) throw new Error('the press after the warning did not leave');
        } finally { f.done(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🔕 Deactivate Notification Gating</h4>';

    /**
     * On first focus-view exit, onboardingManager shows its own "Welcome to
     * Home View" notification with a CTA — focusMode's own "Back to Home View"
     * toast would be redundant noise. Gate is `state.settings.onboardingCompleted`:
     *   • false → suppress the toast (first exit)
     *   • true  → show the toast (every subsequent exit)
     */
    await test('deactivate suppresses notification on first exit (onboardingCompleted=false)', () => {
        setupDOMScaffold();
        const notificationCalls = [];
        mod.setFocusModeDependencies({
            AppState: createMockAppState({
                settings: { focusModeActive: true, onboardingCompleted: false }
            }),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showNotification: (msg, type, duration) => {
                notificationCalls.push({ msg, type, duration });
            }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance.activate(true);  // silent — don't pollute the call log
        notificationCalls.length = 0;  // clear any stragglers
        instance.deactivate();
        instance.destroy();
        teardownDOMScaffold();

        if (notificationCalls.length !== 0) {
            throw new Error(
                `Expected zero notifications on first exit, got ${notificationCalls.length}: ` +
                JSON.stringify(notificationCalls)
            );
        }
    });

    await test('deactivate shows notification on subsequent exits (onboardingCompleted=true)', () => {
        setupDOMScaffold();
        const notificationCalls = [];
        mod.setFocusModeDependencies({
            AppState: createMockAppState({
                settings: { focusModeActive: true, onboardingCompleted: true }
            }),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showNotification: (msg, type, duration) => {
                notificationCalls.push({ msg, type, duration });
            }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance.activate(true);
        notificationCalls.length = 0;
        instance.deactivate();
        instance.destroy();
        teardownDOMScaffold();

        if (notificationCalls.length !== 1) {
            throw new Error(
                `Expected exactly one notification on subsequent exit, got ${notificationCalls.length}: ` +
                JSON.stringify(notificationCalls)
            );
        }
    });

    /**
     * create/sample first-run landings mark onboardingCompleted=true upfront, so
     * onboardingCompleted alone can't detect their first (graduation) exit.
     * startFocusViewForNewRoutine sets firstRunFocusExitPending for exactly that —
     * deactivate must treat it as a first exit and suppress the toast.
     */
    await test('deactivate suppresses notification on create/sample first exit (firstRunFocusExitPending=true)', () => {
        setupDOMScaffold();
        const notificationCalls = [];
        mod.setFocusModeDependencies({
            AppState: createMockAppState({
                settings: { focusModeActive: true, onboardingCompleted: true, firstRunFocusExitPending: true }
            }),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showNotification: (msg, type, duration) => {
                notificationCalls.push({ msg, type, duration });
            }
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance.activate(true);
        notificationCalls.length = 0;
        instance.deactivate();
        instance.destroy();
        teardownDOMScaffold();

        if (notificationCalls.length !== 0) {
            throw new Error(
                `Expected zero notifications on create/sample first exit, got ${notificationCalls.length}: ` +
                JSON.stringify(notificationCalls)
            );
        }
    });

    await test('deactivate consumes firstRunFocusExitPending so the next exit toasts', () => {
        setupDOMScaffold();
        const notificationCalls = [];
        const appState = createMockAppState({
            settings: { focusModeActive: true, onboardingCompleted: true, firstRunFocusExitPending: true }
        });
        mod.setFocusModeDependencies({
            AppState: appState,
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn),
            showNotification: (msg, type, duration) => {
                notificationCalls.push({ msg, type, duration });
            }
        });
        const instance = new mod.FocusMode();
        instance.init();

        // First exit — suppressed AND the one-shot flag consumed.
        instance.activate(true);
        notificationCalls.length = 0;
        instance.deactivate();
        if (appState.get().settings.firstRunFocusExitPending !== false) {
            throw new Error('firstRunFocusExitPending should be cleared after the first exit');
        }
        if (notificationCalls.length !== 0) {
            throw new Error(`First exit should be silent, got ${notificationCalls.length}`);
        }

        // Second exit — flag gone, onboardingCompleted still true → toast shows.
        instance.activate(true);
        notificationCalls.length = 0;
        instance.deactivate();
        instance.destroy();
        teardownDOMScaffold();

        if (notificationCalls.length !== 1) {
            throw new Error(`Expected one notification on the second (normal) exit, got ${notificationCalls.length}`);
        }
    });

    await test('switch-mode action opens the mode-switch modal', () => {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            getActiveElement: () => document.activeElement,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        instance._handleMenuAction('switch-mode');
        const modal = document.getElementById('focus-mode-mode-modal');
        const wasOpened = !!modal?.open;
        instance._closeModeModal();
        instance.destroy();
        teardownDOMScaffold();
        if (!wasOpened) throw new Error('switch-mode should open the mode modal');
    });

    /** A FocusMode wired for the Switch Mode dialog tests. */
    function createModeModalInstance() {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            getActiveElement: () => document.activeElement,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        return instance;
    }

    await test('Switch Mode is a modal <dialog> on the house modal frame', () => {
        const instance = createModeModalInstance();
        instance._openModeModal();
        const modal = document.getElementById('focus-mode-mode-modal');
        const box = modal?.firstElementChild;
        const facts = {
            tag: modal?.tagName,
            modal: (() => { try { return modal.matches(':modal'); } catch { return true; } })(),
            box: box?.className || '',
            title: box?.querySelector('h2')?.id === modal?.getAttribute('aria-labelledby'),
            radios: modal?.querySelectorAll('input[type="radio"]').length,
            closeBar: modal?.querySelector('#focus-mode-mode-done-btn')?.className || '',
            backdrop: !!document.getElementById('focus-mode-mode-modal-backdrop')
        };
        instance.destroy();
        teardownDOMScaffold();
        if (facts.tag !== 'DIALOG' || !facts.modal) throw new Error(`should be a modal <dialog>: ${JSON.stringify(facts)}`);
        for (const c of ['modal-content', 'has-corner-logo']) {
            if (!facts.box.split(' ').includes(c)) throw new Error(`box should carry .${c}: "${facts.box}"`);
        }
        if (!facts.title) throw new Error('the dialog should be labelled by its <h2>');
        if (facts.radios !== 3) throw new Error(`expected 3 mode radios, got ${facts.radios}`);
        if (!/\bclose-bar\b/.test(facts.closeBar) || !/\bmodal-close-bar\b/.test(facts.closeBar)) {
            throw new Error(`Close should be the house Close bar: "${facts.closeBar}"`);
        }
        if (facts.backdrop) throw new Error('the old hand-made backdrop should be gone (::backdrop does it)');
    });

    // The title carries the routine's mode icon, as the mode pill does. It was
    // the sliders icon until Dec 2026, which heads settings sections, not modes.
    await test('Switch Mode: the title shows the icon of the routine\'s current mode', async () => {
        const { createIconElement } = await import('../modules/utils/icons.js');
        const routine = { id: 'r1', tasks: [], autoReset: true, deleteCheckedTasks: false };
        const state = { appState: { activeRoutineId: 'r1' }, data: { routine: { r1: routine } }, settings: {} };
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: { get: () => state, isReady: () => true, update: () => {} },
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            getActiveElement: () => document.activeElement,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        const iconOf = () => document.querySelector('#focus-mode-mode-modal h2 .icon')?.innerHTML;
        const expected = (name) => createIconElement(name).innerHTML;
        const seen = {};
        try {
            instance._openModeModal();
            seen.auto = iconOf() === expected('mode-auto');
            instance._closeModeModal?.();
            instance._modeModalOpen = false;
            routine.autoReset = false; routine.deleteCheckedTasks = true;
            instance._openModeModal();
            seen.todo = iconOf() === expected('mode-todo');
            seen.notSliders = iconOf() !== expected('sliders-h');
        } finally {
            instance.destroy();
            teardownDOMScaffold();
        }
        if (!seen.auto) throw new Error('an Auto Cycle routine should show the Auto icon');
        if (!seen.todo) throw new Error('reopened on a To-Do routine, the title should show the To-Do icon');
        if (!seen.notSliders) throw new Error('the title still shows the sliders (settings) icon');
    });

    await test('Switch Mode: picking a radio applies the mode at once and keeps the dialog open', () => {
        const instance = createModeModalInstance();
        const selector = document.getElementById('mode-selector');
        selector.value = 'auto-cycle';
        let changed = null;
        selector.addEventListener('change', () => { changed = selector.value; });
        instance._openModeModal();
        const todo = document.querySelector('#focus-mode-mode-modal input[value="todo-mode"]');
        todo.click();
        const stillOpen = document.getElementById('focus-mode-mode-modal').open;
        instance.destroy();
        teardownDOMScaffold();
        if (changed !== 'todo-mode') throw new Error(`mode-selector should change to todo-mode, got ${changed}`);
        if (!stillOpen) throw new Error('the dialog should stay open after a pick');
    });

    await test('Switch Mode: closing by any route clears the open flag and returns focus', async () => {
        const instance = createModeModalInstance();
        const opener = document.createElement('button');
        document.body.appendChild(opener);
        opener.focus();
        instance._openModeModal();
        // Another module closing every open dialog bypasses _closeModeModal.
        // The dialog's 'close' event is a queued task, not part of close():
        // a setTimeout(0) can run before it, and did on a CI runner (v2.707).
        // Wait for the event itself; the timer only stops a missed event
        // from hanging the suite (it then fails on the flag below).
        const dialog = document.getElementById('focus-mode-mode-modal');
        const closed = new Promise(r => {
            dialog.addEventListener('close', () => setTimeout(r, 0), { once: true });
            setTimeout(r, 1000);
        });
        dialog.close();
        await closed;
        const flagCleared = instance._modeModalOpen === false;
        const focusBack = document.activeElement === opener;
        // And it opens again afterwards.
        instance._openModeModal();
        const reopened = document.getElementById('focus-mode-mode-modal').open;
        instance.destroy();
        opener.remove();
        teardownDOMScaffold();
        if (!flagCleared) throw new Error('an external close should clear _modeModalOpen');
        if (!focusBack) throw new Error('focus should return to what had it before opening');
        if (!reopened) throw new Error('the dialog should open again after an external close');
    });

    await test('Switch Mode: the Close bar closes it, and destroy() leaves no dialog behind', async () => {
        const instance = createModeModalInstance();
        instance._openModeModal();
        document.getElementById('focus-mode-mode-done-btn').click();
        await new Promise(r => setTimeout(r, 400));
        const closed = !document.getElementById('focus-mode-mode-modal').open;
        instance._openModeModal();
        instance.destroy();
        const leftover = document.getElementById('focus-mode-mode-modal');
        teardownDOMScaffold();
        if (!closed) throw new Error('the Close bar should close the dialog');
        if (leftover) throw new Error('destroy() should remove the dialog');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🏷️ _updateActionButtonAria</h4>';

    /**
     * Build a fresh FocusMode instance ready to exercise the action-button
     * methods. Caller decides _active. Returns { instance, cleanup }.
     */
    function createReadyInstance() {
        setupDOMScaffold();
        mod.setFocusModeDependencies({
            AppState: createMockAppState(),
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, evt, fn) => el.addEventListener(evt, fn)
        });
        const instance = new mod.FocusMode();
        instance.init();
        return {
            instance,
            cleanup: () => {
                document.body.classList.remove('todo-mode-mode', 'auto-cycle-mode', 'manual-cycle-mode');
                instance.destroy();
                teardownDOMScaffold();
            }
        };
    }

    await test('the eye never carries the mode caption; its aria is always enter-Focus-View', () => {
        const { instance, cleanup } = createReadyInstance();
        instance._active = true;
        instance._updateActionButtonAria('manual-cycle');
        const eyeHasCaption = instance._button.hasAttribute('data-label');
        const eyeAria = instance._button.getAttribute('aria-label') || '';
        const actionCaption = instance._actionBtn.getAttribute('data-label') || '';
        cleanup();
        if (eyeHasCaption) throw new Error('the caption belongs to #focus-action-btn, not the eye');
        if (!eyeAria.toLowerCase().includes('focus')) throw new Error('the eye keeps the enter-focus aria, got: ' + eyeAria);
        if (!actionCaption) throw new Error('the action button should carry the caption');
    });

    await test('todo-mode override sets clear labels and themed data-label', () => {
        const { instance, cleanup } = createReadyInstance();
        instance._active = true;
        instance._updateActionButtonAria('todo-mode');
        const dataLabel = instance._actionBtn.getAttribute('data-label') || '';
        const ariaLabel = instance._actionBtn.getAttribute('aria-label') || '';
        cleanup();
        if (dataLabel !== clearLabel()) {
            throw new Error(`todo mode should use the clear label key; expected ${JSON.stringify(clearLabel())}, got ${JSON.stringify(dataLabel)}`);
        }
        if (dataLabel === cycleLabel()) {
            throw new Error('todo mode used the CYCLE label — the mode→key mapping is wrong');
        }
        if (!ariaLabel) throw new Error('aria-label should be set for the clear action');
    });

    await test('manual-cycle override sets cycle labels and themed data-label', () => {
        const { instance, cleanup } = createReadyInstance();
        instance._active = true;
        instance._updateActionButtonAria('manual-cycle');
        const dataLabel = instance._actionBtn.getAttribute('data-label') || '';
        const ariaLabel = instance._actionBtn.getAttribute('aria-label') || '';
        cleanup();
        if (dataLabel !== cycleLabel()) {
            throw new Error(`manual-cycle should use the cycle label key; expected ${JSON.stringify(cycleLabel())}, got ${JSON.stringify(dataLabel)}`);
        }
        if (dataLabel === clearLabel()) {
            throw new Error('manual-cycle used the CLEAR label — the mode→key mapping is wrong');
        }
        if (!ariaLabel) throw new Error('aria-label should be set for the cycle action');
    });

    await test('reads mode from body class when no override given', () => {
        const { instance, cleanup } = createReadyInstance();
        instance._active = true;
        document.body.classList.add('todo-mode-mode');
        instance._updateActionButtonAria();
        const dataLabel = instance._actionBtn.getAttribute('data-label') || '';
        cleanup();
        if (dataLabel !== clearLabel()) {
            throw new Error(`should read todo-mode from the body class; expected ${JSON.stringify(clearLabel())}, got ${JSON.stringify(dataLabel)}`);
        }
    });

    await test('explicit override takes precedence over body class', () => {
        const { instance, cleanup } = createReadyInstance();
        instance._active = true;
        // Body says todo, override says manual-cycle — override wins.
        document.body.classList.add('todo-mode-mode');
        instance._updateActionButtonAria('manual-cycle');
        const dataLabel = instance._actionBtn.getAttribute('data-label') || '';
        cleanup();
        if (dataLabel !== cycleLabel() || dataLabel === clearLabel()) {
            throw new Error(`override should win over the body class; expected ${JSON.stringify(cycleLabel())}, got ${JSON.stringify(dataLabel)}`);
        }
    });

    await test('auto-cycle is a no-op (button hidden by CSS, labels stay intact)', () => {
        const { instance, cleanup } = createReadyInstance();
        instance._active = true;
        instance._updateActionButtonAria('manual-cycle');
        const before = instance._button.getAttribute('data-label');
        instance._updateActionButtonAria('auto-cycle');
        const after = instance._button.getAttribute('data-label');
        cleanup();
        if (before !== after) {
            throw new Error(`auto-cycle should not change labels; before="${before}" after="${after}"`);
        }
    });

    await test('refreshActionButton() delegates to _updateActionButtonAria', () => {
        const { instance, cleanup } = createReadyInstance();
        instance._active = true;
        let called = 0;
        const original = instance._updateActionButtonAria.bind(instance);
        instance._updateActionButtonAria = function (...args) {
            called++;
            return original(...args);
        };
        instance.refreshActionButton();
        cleanup();
        if (called !== 1) {
            throw new Error(`refreshActionButton should call _updateActionButtonAria once, got ${called}`);
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🎨 Branding stays visible in focus view</h4>';

    // The header BRANDING is deliberately exempt from the chrome focus view hides.
    // It can only be exempt if the header's chrome CHILDREN are hidden rather than
    // .fixed-header-container itself: a descendant can override an ancestor's
    // `visibility`, but never its `opacity`, and `inert` on an ancestor cannot be
    // cancelled from within. Re-adding the container to the list silently re-hides
    // the logo.
    //
    // These build their own fixture on purpose. The harness page has no app header,
    // so an earlier version of these guards querySelector'd null and skipped every
    // assertion — they passed even with the container put back, which is a test that
    // cannot fail. Injecting deps that resolve against the fixture makes them real.

    const withHeaderFixture = (fn) => {
        const host = document.createElement('div');
        host.innerHTML =
            '<div class="fixed-header-container">' +
              '<header class="mini-cycle-header-row">' +
                '<div class="header-branding"><img class="header-logo" alt="miniCycle"></div>' +
                '<button class="menu-button">☰</button>' +
              '</header>' +
              '<div class="mode-selector-wrapper"></div>' +
              '<div id="saving-indicator"></div>' +
            '</div>';
        document.body.appendChild(host);
        const deps = {
            querySelector: (sel) => host.querySelector(sel),
            getElementById: (id) => host.querySelector(`#${id}`),
            getBody: () => document.body,
            AppState: { get: () => ({ settings: {} }), update: () => {} },
            safeAddEventListener: () => {}
        };
        try {
            mod.setFocusModeDependencies(deps);
            const focusMode = new mod.FocusMode();
            return fn(focusMode, host);
        } finally {
            host.remove();
        }
    };

    await test('the header container itself is never made inert', () => {
        withHeaderFixture((focusMode, host) => {
            const els = focusMode._getInertChromeElements();
            const container = host.querySelector('.fixed-header-container');
            if (!container) throw new Error('fixture broken — no container to assert against');
            if (els.includes(container)) {
                throw new Error(
                    'fixed-header-container is back in the inert list — inertness inherits and cannot ' +
                    'be cancelled by .header-branding, so the logo is hidden from assistive tech again'
                );
            }
        });
    });

    await test('branding is not inside anything focus view hides', () => {
        withHeaderFixture((focusMode, host) => {
            const branding = host.querySelector('.header-branding');
            if (!branding) throw new Error('fixture broken — no branding to assert against');
            for (const hidden of focusMode._getInertChromeElements()) {
                if (hidden.contains(branding)) {
                    throw new Error(
                        'the logo sits inside an element focus view hides — opacity and inert both ' +
                        'inherit, so it cannot be exempted from within'
                    );
                }
            }
        });
    });

    await test('the header chrome children are still hidden', () => {
        withHeaderFixture((focusMode, host) => {
            const els = focusMode._getInertChromeElements();
            for (const sel of ['.menu-button', '.mode-selector-wrapper']) {
                const el = host.querySelector(sel);
                if (!el) throw new Error(`fixture broken — ${sel} missing`);
                if (!els.includes(el)) {
                    throw new Error(`${sel} dropped from the inert list — focus view would leave it tabbable`);
                }
            }
        });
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
