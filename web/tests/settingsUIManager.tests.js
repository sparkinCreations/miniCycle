/**
 * SettingsUIManager Tests
 * Tests for modules/ui/settingsUIManager.js
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runSettingsUIManagerTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/ui/settingsUIManager.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>SettingsUIManager Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('setSettingsUIManagerDependencies is exported as a function', () => {
        if (typeof mod.setSettingsUIManagerDependencies !== 'function') throw new Error('Missing export');
    });

    await test('setupSettingsMenu is exported as a function', () => {
        if (typeof mod.setupSettingsMenu !== 'function') throw new Error('Missing export');
    });

    await test('initAllToggles is exported as a function', () => {
        if (typeof mod.initAllToggles !== 'function') throw new Error('Missing export');
    });

    await test('setupDarkModeToggle is exported as a function', () => {
        if (typeof mod.setupDarkModeToggle !== 'function') throw new Error('Missing export');
    });

    // ============================================
    // 🎚️ Toggle setup behavior (AppState-driven initial state)
    // These read saved settings and reflect them onto the DOM. Each clears the
    // module idempotency guards via _resetForTesting() and cleans up the classes/
    // CSS vars it applied so tests stay isolated.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🎚️ Toggle Setup Behavior</h4>';

    // AppState reaches the module as a callable (a Proxy in production), so the
    // mock is a factory.
    const appStateWith = (state) => () => ({ isReady: () => true, get: () => state, update: async (fn) => fn(state) });
    const wire = (settings) => mod.setSettingsUIManagerDependencies({
        AppState: appStateWith({ settings }),
        safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
        showNotification: () => {}
    });

    await test('setupReducedMotionToggle reflects saved state onto toggle + root classes', () => {
        mod._resetForTesting();
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.id = 'toggle-reduced-motion';
        document.body.appendChild(toggle);
        try {
            wire({ reducedMotion: true });
            mod.setupReducedMotionToggle();
            if (toggle.checked !== true) throw new Error('toggle should be checked when reducedMotion is saved true');
            if (!document.body.classList.contains('reduced-motion')) throw new Error('body should get reduced-motion class');
            if (!document.documentElement.classList.contains('reduced-motion')) throw new Error('root should get reduced-motion class');
        } finally {
            toggle.remove();
            document.body.classList.remove('reduced-motion');
            document.documentElement.classList.remove('reduced-motion');
        }
    });

    await test('setupHighContrastToggle reflects saved state onto toggle + body class', () => {
        mod._resetForTesting();
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.id = 'toggle-high-contrast';
        document.body.appendChild(toggle);
        try {
            wire({ highContrast: true });
            mod.setupHighContrastToggle();
            if (toggle.checked !== true) throw new Error('toggle should be checked when highContrast is saved true');
            if (!document.body.classList.contains('high-contrast')) throw new Error('body should get high-contrast class');
        } finally {
            toggle.remove();
            document.body.classList.remove('high-contrast');
        }
    });

    await test('setupFontSizeSelect applies the saved size to the select + --font-size-base', () => {
        mod._resetForTesting();
        const select = document.createElement('select');
        select.id = 'font-size-select';
        [16, 20].forEach(v => { const o = document.createElement('option'); o.value = String(v); select.appendChild(o); });
        document.body.appendChild(select);
        try {
            wire({ fontSize: '20' });
            mod.setupFontSizeSelect();
            if (select.value !== '20') throw new Error(`select should show saved size, got "${select.value}"`);
            // Source: non-default sizes set the root CSS var to `${size}px`.
            if (document.documentElement.style.getPropertyValue('--font-size-base') !== '20px') {
                throw new Error(`--font-size-base should be 20px, got "${document.documentElement.style.getPropertyValue('--font-size-base')}"`);
            }
        } finally {
            select.remove();
            document.documentElement.style.removeProperty('--font-size-base');
        }
    });

    await test('applyPriorityColor sets the global var and leaves per-task colours to the renderers', () => {
        // No idempotency guard / no listener — purely AppState-driven.
        // Per-task colours are the task's LEVEL under the active theme, painted by
        // taskDOM / taskDOMPatch. This pass used to write the raw stored hex over
        // them on startup, undoing the theme mapping for the whole list.
        mod.setSettingsUIManagerDependencies({
            AppState: appStateWith({
                settings: { defaultPriority: 'high' },
                appState: { activeRoutineId: 'c1' },
                data: { routine: { c1: { tasks: [{ id: 't1', priority: 'low' }] } } }
            })
        });
        const el = document.createElement('div');
        el.setAttribute('data-task-id', 't1');
        document.body.appendChild(el);
        try {
            mod.applyPriorityColor();
            if (document.documentElement.style.getPropertyValue('--priority-color') !== '#dc3545') {
                throw new Error('global --priority-color should be the default level\'s swatch');
            }
            if (el.style.getPropertyValue('--task-priority-color') !== '') {
                throw new Error('applyPriorityColor must not write the stored per-task hex over the renderer\'s colour');
            }
        } finally {
            el.remove();
            document.documentElement.style.removeProperty('--priority-color');
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">💾 syncCurrentSettingsToStorage</h4>';

    await test('syncCurrentSettingsToStorage writes toggle states into the active cycle', async () => {
        const autoReset = document.createElement('input');
        autoReset.type = 'checkbox'; autoReset.id = 'toggleAutoReset'; autoReset.checked = true;
        const delChecked = document.createElement('input');
        delChecked.type = 'checkbox'; delChecked.id = 'deleteCheckedTasks'; delChecked.checked = false;
        document.body.appendChild(autoReset);
        document.body.appendChild(delChecked);

        // AppState is resolved as a FACTORY here (_deps.AppState?.()), and update() mutates
        // state.data.routine[activeCycle]. Capture that state so we can assert the writes.
        const captured = { data: { routine: { c1: {} } }, appState: { activeRoutineId: 'c1' } };
        mod.setSettingsUIManagerDependencies({
            AppState: () => ({ isReady: () => true, get: () => captured, update: async (fn) => fn(captured) })
        });

        try {
            await mod.syncCurrentSettingsToStorage();
            if (captured.data.routine.c1.autoReset !== true) throw new Error('autoReset should mirror the checked toggle');
            if (captured.data.routine.c1.deleteCheckedTasks !== false) throw new Error('deleteCheckedTasks should mirror the unchecked toggle');
        } finally {
            autoReset.remove();
            delChecked.remove();
        }
    });

    await test('REGRESSION: the menu-open resync writes nothing when the toggles agree, and is never an undo step', async () => {
        // Dec 2026 review: it runs on every menu open, and after a reload its
        // write became an undo step that cleared Redo.
        const autoReset = document.createElement('input');
        autoReset.type = 'checkbox'; autoReset.id = 'toggleAutoReset'; autoReset.checked = true;
        const delChecked = document.createElement('input');
        delChecked.type = 'checkbox'; delChecked.id = 'deleteCheckedTasks'; delChecked.checked = false;
        document.body.appendChild(autoReset);
        document.body.appendChild(delChecked);
        const captured = { data: { routine: { c1: { autoReset: true, deleteCheckedTasks: false } } }, appState: { activeRoutineId: 'c1' } };
        const calls = [];
        mod.setSettingsUIManagerDependencies({
            AppState: () => ({ isReady: () => true, get: () => captured, update: async (fn, immediate, options) => { calls.push(options); fn(captured); } })
        });
        try {
            await mod.syncCurrentSettingsToStorage();
            if (calls.length !== 0) throw new Error(`nothing differed, yet it wrote ${calls.length} time(s)`);
            delChecked.checked = true;
            await mod.syncCurrentSettingsToStorage();
            if (calls.length !== 1) throw new Error(`a real difference should write once, wrote ${calls.length}`);
            if (calls[0]?.system !== true) throw new Error(`the resync is a user step: options ${JSON.stringify(calls[0])}`);
            if (captured.data.routine.c1.deleteCheckedTasks !== true) throw new Error('the difference was not written');
        } finally {
            autoReset.remove();
            delChecked.remove();
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ DI Setup</h4>';

    await test('injected dependencies actually take effect (not just no-throw)', () => {
        // Prove the injected AppState is the one applyPriorityColor reads.
        let read = false;
        mod.setSettingsUIManagerDependencies({
            AppState: () => ({ isReady: () => true, get: () => { read = true; return { settings: {} }; } })
        });
        mod.applyPriorityColor();
        if (!read) throw new Error('applyPriorityColor should read the injected AppState');
    });

    await test('setSettingsUIManagerDependencies(null) preserves previously injected deps', () => {
        let read = false;
        mod.setSettingsUIManagerDependencies({ AppState: () => ({ isReady: () => true, get: () => { read = true; return { settings: {} }; } }) });
        mod.setSettingsUIManagerDependencies(null); // no-op in diBase — must not wipe deps
        mod.applyPriorityColor();
        if (!read) throw new Error('a null DI call should not clear the previously injected AppState');
    });

    // ============================================
    // 🚨 Irreversible operations must use the high-friction confirmation
    //
    // `destructive: true` does two things in notifications.js: red confirm
    // button, AND it skips arming the Enter-anywhere handler. Without it, a
    // stray Enter while the settings panel is open confirms the dialog.
    //
    // Both operations below are permanently irreversible — neither
    // userProgress/achievements nor the undo stores are recoverable once
    // cleared — so a one-line omission here has no undo path. It regresses
    // silently, hence these tests.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🚨 Destructive Confirmations</h4>';

    /** Wire deps, click the button, and return the options showConfirmationModal got. */
    const captureConfirmOptions = (buttonId, setupFn) => {
        mod._resetForTesting();
        const btn = document.createElement('button');
        btn.id = buttonId;
        document.body.appendChild(btn);
        let captured = null;
        try {
            mod.setSettingsUIManagerDependencies({
                AppState: appStateWith({ settings: {} }),
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
                showNotification: () => {},
                // Capture and never invoke the callback — we are asserting on how
                // the dialog is CONFIGURED, not on what confirming would do.
                showConfirmationModal: (options) => { captured = options; }
            });
            setupFn();
            btn.click();
        } finally {
            btn.remove();
        }
        return captured;
    };

    await test('Reset Achievement Progress opens a destructive confirmation', () => {
        const options = captureConfirmOptions('reset-achievement-progress', mod.setupResetAchievementProgressButton);
        if (!options) throw new Error('showConfirmationModal was never called');
        if (options.destructive !== true) {
            throw new Error(
                'Resetting achievements is irreversible (userProgress/achievements are not restorable ' +
                `from an undo snapshot) but destructive was ${options.destructive} — Enter anywhere would confirm it`
            );
        }
    });

    await test('Clear Undo History opens a destructive confirmation', () => {
        const options = captureConfirmOptions('clear-undo-history', mod.setupClearUndoHistoryButton);
        if (!options) throw new Error('showConfirmationModal was never called');
        if (options.destructive !== true) {
            throw new Error(
                'Clearing undo history destroys the mechanism that would reverse it, but destructive ' +
                `was ${options.destructive} — Enter anywhere would confirm it`
            );
        }
    });

    // ============================================
    // 🔁 Setup must survive being called before state is ready
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔁 Re-wirable after a state-not-ready call</h4>';

    // `core-ready does not mean state-ready`: on a first run AppState.init()
    // deliberately returns with data = null, so the settings UI can initialise
    // while currentSettings() is still empty. A setup function that latches its
    // idempotency flag BEFORE that guard converts the transient miss into a
    // permanent one — it can never be retried, so the change handler is never
    // attached and the control is dead for the session.
    //
    // This is the sequence that exposes it, and the ONLY one that does:
    //   setup() with state missing  →  state becomes ready  →  setup() again
    // A test that boots with state already ready passes either way.
    //
    // Measured Oct 2026 before the fix: the checkbox flipped to checked:true,
    // settings.showThreeDots stayed false, the body class never applied, and zero
    // three-dots buttons were built. So the assertion reads the STORED value, never
    // `toggle.checked` — the browser sets `checked` on click whether or not a
    // handler exists, which is exactly why this looked like it worked.
    await test('setupThreeDotsToggle still wires up when the first call happened before state was ready', async () => {
        mod._resetForTesting();
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.id = 'toggle-three-dots';   // DOM_IDS.TOGGLE_THREE_DOTS
        document.body.appendChild(toggle);
        try {
            // 1. First run: element present, state NOT ready.
            mod.setSettingsUIManagerDependencies({
                AppState: () => ({ isReady: () => false, get: () => null, update: async () => {} }),
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
                showNotification: () => {}
            });
            mod.setupThreeDotsToggle();

            // 2. State becomes ready (the first-run choice screen persisted a routine).
            const live = { settings: { showThreeDots: false } };
            mod.setSettingsUIManagerDependencies({
                AppState: () => ({ isReady: () => true, get: () => live, update: async (fn) => fn(live) }),
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
                showNotification: () => {}
            });

            // 3. Re-run, exactly as initAllToggles() would on the next pass.
            mod.setupThreeDotsToggle();

            // 4. The handler must now exist AND persist. Assert the stored value.
            toggle.checked = true;
            toggle.dispatchEvent(new Event('change', { bubbles: true }));
            await new Promise(r => setTimeout(r, 60));

            if (live.settings.showThreeDots !== true) {
                throw new Error('the toggle did not persist showThreeDots after a state-not-ready first call — '
                    + 'the idempotency flag latched before the state guard, so the change handler was never attached '
                    + 'and the control is dead for the session');
            }
            if (!document.body.classList.contains('show-three-dots-enabled')) {
                throw new Error('showThreeDots persisted but the body class was not applied, so nothing re-renders');
            }
        } finally {
            toggle.remove();
            document.body.classList.remove('show-three-dots-enabled');
        }
    });

    await test('setupThreeDotsToggle is still idempotent once it HAS wired successfully', () => {
        mod._resetForTesting();
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.id = 'toggle-three-dots';
        document.body.appendChild(toggle);
        let attachCount = 0;
        try {
            // Latching late must not mean latching never — a second call after a
            // SUCCESSFUL wire has to be a no-op, or every re-init stacks a handler.
            mod.setSettingsUIManagerDependencies({
                AppState: () => ({ isReady: () => true, get: () => ({ settings: { showThreeDots: false } }), update: async () => {} }),
                safeAddEventListener: (el, ev, fn) => { attachCount++; el.addEventListener(ev, fn); },
                showNotification: () => {}
            });
            mod.setupThreeDotsToggle();
            mod.setupThreeDotsToggle();
            mod.setupThreeDotsToggle();
            if (attachCount !== 1) {
                throw new Error(`expected exactly one listener attach across three calls, got ${attachCount} — `
                    + 'the idempotency guard is not holding after a successful wire');
            }
        } finally {
            toggle.remove();
            document.body.classList.remove('show-three-dots-enabled');
        }
    });


    // ============================================
    // 🔁 One save per flip, however many times Settings has opened
    // initAllToggles() runs on every Settings open. These three built a fresh
    // handler each call, which safeAddEventListener (production's removes only
    // the SAME function) never dropped: N opens → N saves per flip.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔁 One Save Per Flip</h4>';

    const TOGGLES_WIRED_ON_EVERY_OPEN = [
        ['setupOneSectionAtATimeToggle', 'settings-toggle-one-section', 'oneMenuSectionAtATime'],
        ['setupScrollToNewTaskToggle', 'toggle-scroll-to-new-task', 'scrollToNewTask'],
        ['setupScrollOnLoadToggle', 'toggle-scroll-on-load', 'scrollOnLoad']
    ];
    for (const [setupName, id, settingKey] of TOGGLES_WIRED_ON_EVERY_OPEN) {
        await test(`${setupName}: Settings opened three times, one flip saves once (and still re-syncs)`, async () => {
            mod._resetForTesting();
            const toggle = document.createElement('input');
            toggle.type = 'checkbox';
            toggle.id = id;
            document.body.appendChild(toggle);
            const state = { settings: { [settingKey]: false } };
            let updates = 0;
            mod.setSettingsUIManagerDependencies({
                AppState: () => ({ isReady: () => true, get: () => state, update: async (fn) => { updates++; fn(state); } }),
                // As production's GlobalUtils.safeAddEventListener: drop the same function, then add.
                safeAddEventListener: (el, ev, fn) => { el.removeEventListener(ev, fn); el.addEventListener(ev, fn); },
                showNotification: () => {}
            });
            try {
                mod[setupName]();
                mod[setupName]();
                mod[setupName]();
                toggle.checked = !toggle.checked;
                toggle.dispatchEvent(new Event('change'));
                await new Promise(r => setTimeout(r, 0));
                if (updates !== 1) throw new Error(`one flip saved ${updates} times`);
                if (state.settings[settingKey] !== toggle.checked) throw new Error('the flip was not saved');
                // The guard skips the wiring only: a later open still shows the stored value.
                state.settings[settingKey] = !toggle.checked;
                mod[setupName]();
                if (toggle.checked !== state.settings[settingKey]) throw new Error('a later open did not re-sync the toggle');
            } finally {
                toggle.remove();
            }
        });
    }

    // ============================================
    // 🕐 Display → Time Format
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🕐 Time Format</h4>';

    await test('Time Format: the dropdown shows and stores the choice (Automatic stores nothing), applies it, and follows a change made elsewhere', async () => {
        const host = document.createElement('div');
        host.innerHTML = `<select id="time-format-select">${['auto', '12h', '24h'].map(v => `<option value="${v}">${v}</option>`).join('')}</select>`;
        document.body.appendChild(host);
        const select = host.querySelector('select');
        const choose = async (v) => { select.value = v; select.dispatchEvent(new Event('change')); await new Promise(resolve => setTimeout(resolve, 0)); };
        const root = document.documentElement;
        const before = root.dataset.timeFormat;
        const listeners = [];
        let strayUnsubscribes = 0;   // the real unsubscribe() warns when nothing is there to remove
        const state = { settings: { timeFormat: '24h' } };
        const AppState = Object.assign(() => AppState, {
            isReady: () => true,
            get: () => state,
            update: async (fn) => { const old = structuredClone(state); fn(state); listeners.forEach(cb => cb(state, old)); },
            subscribe: (key, cb) => listeners.push(cb),
            unsubscribe: (key, cb) => { const i = listeners.indexOf(cb); if (i >= 0) listeners.splice(i, 1); else strayUnsubscribes++; }
        });
        let refreshed = 0;
        try {
            mod._resetForTesting();
            mod.setSettingsUIManagerDependencies({
                AppState, showNotification: () => {}, refreshTaskListUI: () => { refreshed++; },
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn)
            });
            delete root.dataset.timeFormat;
            mod.setupTimeFormatSelect();
            if (select.value !== '24h') throw new Error('the stored choice is not shown');
            if (root.dataset.timeFormat !== '24h') throw new Error('the stored choice is not applied');

            await choose('12h');
            if (state.settings.timeFormat !== '12h' || root.dataset.timeFormat !== '12h') throw new Error(`12h: stored ${state.settings.timeFormat}, applied ${root.dataset.timeFormat}`);
            if (refreshed < 1) throw new Error('the task list was not redrawn');

            await choose('auto');
            if ('timeFormat' in state.settings) throw new Error('Automatic stored a value');
            if (root.dataset.timeFormat !== 'auto') throw new Error('Automatic not applied');

            // A restore / import / another tab writes it: the page follows.
            await AppState.update(next => { next.settings.timeFormat = '24h'; });
            if (root.dataset.timeFormat !== '24h') throw new Error('a change made elsewhere was not applied');

            mod.setupTimeFormatSelect();   // a second Settings open adds no second watch
            if (select.value !== '24h') throw new Error('a second open shows a stale choice');
            if (listeners.length !== 1) throw new Error(`${listeners.length} watches`);

            // A reset brings the setup back with the same AppState: still one watch.
            mod._resetForTesting();
            mod.setSettingsUIManagerDependencies({
                AppState, showNotification: () => {}, refreshTaskListUI: () => { refreshed++; },
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn)
            });
            mod.setupTimeFormatSelect();
            if (listeners.length !== 1) throw new Error(`${listeners.length} watches after a reset`);
            // Jan 2027: the setup unsubscribed before it had ever subscribed, and AppState warned on every boot.
            if (strayUnsubscribes !== 0) throw new Error(`unsubscribed ${strayUnsubscribes} time(s) with nothing to remove`);
        } finally {
            host.remove();
            if (before === undefined) delete root.dataset.timeFormat; else root.dataset.timeFormat = before;
            mod._resetForTesting();
        }
    });

    // ============================================
    // 🔌 Settings → Plugins: an added plugin's switches (PLUGIN_SETTING_PLACES.SETTINGS), a section of its own
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔌 The Plugins section</h4>';

    /** The parts of the Settings modal the open path touches: Behavior, and the Plugins section after it (hidden until a plugin is added). */
    function buildSettingsFixture() {
        const host = document.createElement('div');
        host.innerHTML = `
            <button id="open-settings" type="button">Settings</button>
            <dialog class="settings-modal"><div class="settings-modal-content">
                <div class="settings-section collapsible collapsed" data-section="behavior">
                    <div class="settings-section-header" role="button" tabindex="0" aria-expanded="false">Behavior</div>
                    <div class="settings-section-content"></div>
                </div>
                <div class="settings-section collapsible collapsed" data-section="plugins" id="settings-plugin-group" hidden>
                    <div class="settings-section-header" role="button" tabindex="0" aria-expanded="false">Plugins</div>
                    <div class="settings-section-content"><div id="settings-plugin-settings"></div></div>
                </div>
                <button id="close-settings" type="button">Close</button>
            </div></dialog>`;
        document.body.appendChild(host);
        return host;
    }

    await test('Settings → Plugins: the section shows only with a plugin added; its switch is drawn on open, saved when flipped, put back when it cannot be', async () => {
        const { PLUGIN_SETTING_PLACES, PLUGIN_RESULT } = await import(`../modules/other/pluginCatalog.js?v=${cacheBuster}`);
        const { getLabel } = await import(`../modules/labels/labelResolver.js?v=${cacheBuster}`);
        const host = buildSettingsFixture();
        const dialog = host.querySelector('dialog');
        const calls = [];
        const notices = [];
        let added = false;
        let answer = PLUGIN_RESULT.OK;
        const setting = (id, place, value) => ({ id, place, value, defaultValue: false, labelKey: 'plugin.taskTimerStartNext', descriptionKey: 'plugin.taskTimerStartNextDescription' });
        const controller = {
            listPlugins: () => [{ id: 'taskTimer', added, settings: [setting('showStrip', PLUGIN_SETTING_PLACES.LAYOUT, false), setting('startNextTask', PLUGIN_SETTING_PLACES.SETTINGS, false)] }],
            setSetting: async (...args) => { calls.push(args.join(':')); return answer; }
        };
        try {
            mod._resetForTesting();
            mod.setSettingsUIManagerDependencies({
                // Callable AND an object, as the production Proxy is: the open
                // path reads it both ways (AppState() and AppState.get()).
                AppState: Object.assign(appStateWith({ settings: {}, appState: { activeRoutineId: 'r1' } }),
                    appStateWith({ settings: {}, appState: { activeRoutineId: 'r1' } })()),
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
                showNotification: (message, type) => notices.push(`${type}:${message}`),
                pluginController: () => controller
            });
            mod.setupSettingsMenu();
            const group = () => document.getElementById('settings-plugin-group');
            const inputs = () => [...document.querySelectorAll('#settings-plugin-settings input[data-plugin-setting]')];

            document.getElementById('open-settings').click();
            if (!group().hidden) throw new Error('the Plugins group shows with no plugin added');
            dialog.close();

            added = true;
            if (mod.openSettingsModal({ section: 'plugins' }) !== true) throw new Error('openSettingsModal did not open');
            if (!dialog.open) throw new Error('the modal is not open');
            const section = host.querySelector('[data-section="plugins"]');
            if (section.hidden) throw new Error('the Plugins section is hidden with a plugin added');
            if (section.classList.contains('collapsed')) throw new Error('Plugins was not expanded');
            if (document.activeElement !== section.querySelector('.settings-section-header')) throw new Error('focus is not on the Plugins header');
            if (group().hidden) throw new Error('the Plugins group is hidden with a plugin added');
            if (inputs().length !== 1 || inputs()[0].dataset.pluginSetting !== 'startNextTask') throw new Error(`switches: ${inputs().map(i => i.dataset.pluginSetting)} — only the Settings-place one belongs here`);
            const row = inputs()[0].closest('label');
            if (!row.textContent.includes(getLabel('plugin.taskTimerStartNext'))) throw new Error('the switch is not named');
            const desc = document.getElementById(inputs()[0].getAttribute('aria-describedby'));
            if (!desc || desc.textContent !== getLabel('plugin.taskTimerStartNextDescription')) throw new Error('the switch is not described');

            inputs()[0].click();
            await new Promise(resolve => setTimeout(resolve, 0));
            if (calls.join() !== 'taskTimer:startNextTask:true') throw new Error(`setSetting calls: ${calls.join()}`);
            if (inputs()[0].checked !== true) throw new Error('a saved switch went back');

            answer = PLUGIN_RESULT.NOT_SAVED;
            inputs()[0].click();
            await new Promise(resolve => setTimeout(resolve, 0));
            if (inputs()[0].checked !== true) throw new Error('a switch that could not be saved stayed flipped');
            if (notices.length !== 1 || !notices[0].startsWith('error:')) throw new Error(`notices: ${notices.join()}`);
        } finally {
            if (dialog.open) dialog.close();
            host.remove();
            mod._resetForTesting();
        }
    });

    await test('Settings → Plugins: settings of one part sit under that part\'s heading (Timer, Stopwatch and Timer)', async () => {
        const { PLUGIN_SETTING_PLACES } = await import(`../modules/other/pluginCatalog.js?v=${cacheBuster}`);
        const { getLabel } = await import(`../modules/labels/labelResolver.js?v=${cacheBuster}`);
        const host = buildSettingsFixture();
        const dialog = host.querySelector('dialog');
        const setting = (id, groupKey, groupIcon = null) => ({ id, place: PLUGIN_SETTING_PLACES.SETTINGS, value: false, defaultValue: false,
            labelKey: 'plugin.taskTimerStartNext', descriptionKey: 'plugin.taskTimerStartNextDescription', groupKey, groupIcon });
        const controller = {
            listPlugins: () => [{ id: 'taskTimer', added: true, settings: [
                setting('a', 'plugin.taskTimerGroupTimer', 'hourglass'), setting('b', 'plugin.taskTimerGroupTimer', 'hourglass'),
                setting('c', 'plugin.taskTimerGroupBoth')] }],
            setSetting: async () => 'ok'
        };
        try {
            mod._resetForTesting();
            mod.setSettingsUIManagerDependencies({
                AppState: Object.assign(appStateWith({ settings: {}, appState: { activeRoutineId: 'r1' } }),
                    appStateWith({ settings: {}, appState: { activeRoutineId: 'r1' } })()),
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
                showNotification: () => {},
                pluginController: () => controller
            });
            mod.setupSettingsMenu();
            mod.openSettingsModal({ section: 'plugins' });
            const parts = [...document.getElementById('settings-plugin-settings').children].map(node =>
                (node.tagName === 'H4' ? `#${node.textContent}${node.querySelector('svg') ? '+icon' : ''}` : node.querySelector('input').dataset.pluginSetting));
            const want = [`#${getLabel('plugin.taskTimerGroupTimer')}+icon`, 'a', 'b', `#${getLabel('plugin.taskTimerGroupBoth')}`, 'c'];
            if (parts.join('|') !== want.join('|')) throw new Error(`drawn: ${parts.join('|')}`);
        } finally {
            if (dialog.open) dialog.close();
            host.remove();
            mod._resetForTesting();
        }
    });

    await test('Settings → Plugins: a length setting is a button showing the length; it opens Edit timer and stores the length chosen', async () => {
        const { PLUGIN_SETTING_PLACES, PLUGIN_RESULT } = await import(`../modules/other/pluginCatalog.js?v=${cacheBuster}`);
        const { getLabel } = await import(`../modules/labels/labelResolver.js?v=${cacheBuster}`);
        const host = buildSettingsFixture();
        const dialog = host.querySelector('dialog');
        const calls = [];
        let value = 300;
        const controller = {
            listPlugins: () => [{ id: 'taskTimer', added: true, settings: [{
                id: 'countdownDefault', type: 'length', place: PLUGIN_SETTING_PLACES.SETTINGS, value, defaultValue: 300, min: 1, max: 86399,
                hintKey: 'plugin.taskTimerDefaultLengthHint', labelKey: 'plugin.taskTimerDefaultLength', descriptionKey: 'plugin.taskTimerDefaultLengthDescription'
            }] }],
            setSetting: async (...args) => { calls.push(args.join(':')); value = args[2]; return PLUGIN_RESULT.OK; }
        };
        try {
            mod._resetForTesting();
            mod.setSettingsUIManagerDependencies({
                AppState: Object.assign(appStateWith({ settings: {}, appState: { activeRoutineId: 'r1' } }),
                    appStateWith({ settings: {}, appState: { activeRoutineId: 'r1' } })()),
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
                showNotification: () => {},
                pluginController: () => controller
            });
            mod.setupSettingsMenu();
            mod.openSettingsModal({ section: 'plugins' });
            const button = () => document.querySelector('#settings-plugin-settings button[data-plugin-setting-length]');
            if (!button()) throw new Error('no length button');
            if (button().textContent !== '5:00') throw new Error(`shows "${button().textContent}"`);
            if (button().getAttribute('aria-label') !== `${getLabel('plugin.taskTimerDefaultLength')}: 5:00. Change`) throw new Error(`named "${button().getAttribute('aria-label')}"`);
            if (!button().closest('.settings-option').textContent.includes(getLabel('plugin.taskTimerDefaultLengthDescription'))) throw new Error('not described');
            if (document.querySelector('#settings-plugin-settings input[data-plugin-setting]')) throw new Error('a length drawn as a switch');
            button().click();
            await new Promise(resolve => setTimeout(resolve, 0));
            const setTimer = document.querySelector('dialog.countdown-dialog[open]');
            if (!setTimer) throw new Error('Edit timer did not open');
            if (!setTimer.textContent.includes(getLabel('plugin.taskTimerDefaultLengthHint'))) throw new Error('the window does not say what the length is for');
            setTimer.querySelector('[data-countdown-preset="900"]').click();
            setTimer.querySelector('.btn-primary:not([data-countdown-preset])').click();
            await new Promise(resolve => setTimeout(resolve, 20));
            if (calls.join() !== 'taskTimer:countdownDefault:900') throw new Error(`setSetting calls: ${calls.join()}`);
            if (button().textContent !== '15:00') throw new Error(`redrawn as "${button().textContent}"`);
            if (document.activeElement !== button()) throw new Error('focus did not come back to the button');
        } finally {
            document.querySelectorAll('dialog.countdown-dialog').forEach(d => { if (d.open) d.close(); d.remove(); });
            if (dialog.open) dialog.close();
            host.remove();
            mod._resetForTesting();
        }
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
