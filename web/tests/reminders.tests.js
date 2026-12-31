/**
 * Reminders Module Tests
 * Comprehensive tests for the miniCycle Reminders module (Schema 2.5)
 *
 * Updated for Phase 3 DI Pattern - direct module imports
 * @version 1.331
 */

import {
    setupTestEnvironment,
    createMockAppState,
    createMockNotification,
    waitForAsyncOperations,
    installFakeExtension
} from './testHelpers.js';
import { LIMITS, SYSTEM_NOTIFICATIONS } from '../modules/core/constants.js';
import { getLabel } from '../modules/labels/labelResolver.js';

// Module-level variable for dynamic import
let MiniCycleReminders;

export async function runRemindersTests(resultsDiv, isPartOfSuite = false) {
    // Dynamic import with cache busting
    const cacheBuster = window.testCacheBuster || Date.now();
    const module = await import(`../modules/features/reminders.js?v=${cacheBuster}`);
    MiniCycleReminders = module.MiniCycleReminders;
    resultsDiv.innerHTML = '<h2>Reminders Module Tests</h2><h3>Setting up mocks...</h3>';

    // =====================================================
    // Use shared testHelpers for comprehensive mock setup
    // =====================================================
    const env = await setupTestEnvironment();

    resultsDiv.innerHTML = '<h2>Reminders Module Tests</h2>';
    let passed = { count: 0 }, total = { count: 0 };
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
        console.log('🔒 Saved original localStorage for individual reminders test');
    }

    // Helper to restore original data after all tests (only when running individually)
    function restoreOriginalData() {
        if (!isPartOfSuite) {
            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
            console.log('✅ Individual reminders test completed - original localStorage restored');
        }
    }


    try {

        // Check if class is available
        if (!MiniCycleReminders) {
            resultsDiv.innerHTML += '<div class="result fail">❌ MiniCycleReminders class not found. Make sure the module is properly loaded.</div>';
            resultsDiv.innerHTML += '<h3>Results: 0/1 tests passed (0%)</h3>';
            return { passed: 0, total: 1 };
        }

        // Create test container for DOM elements (persists across tests)
        let testContainer = document.getElementById('reminders-test-container');
        if (!testContainer) {
            testContainer = document.createElement('div');
            testContainer.id = 'reminders-test-container';
            testContainer.style.cssText = 'display: none; position: absolute; left: -9999px;';
            document.body.appendChild(testContainer);
        }

        async function test(name, testFn) {
            total.count++;
            try {
                // Reset environment before each test
                localStorage.clear();

                // Mock Schema 2.5 data
                // NOTE: reminders.js reads from 'reminders' but writes to 'customReminders'
                const mockSchemaData = {
                    metadata: {
                        version: "2.5",
                        lastModified: Date.now()
                    },
                    appState: {
                        activeRoutineId: 'test-cycle'
                    },
                    data: { routine: {
                            'test-cycle': {
                                name: 'Test Cycle',
                                tasks: [
                                    {
                                        id: 'task-1',
                                        text: 'Test Task 1',
                                        completed: false,
                                        remindersEnabled: false
                                    },
                                    {
                                        id: 'task-2',
                                        text: 'Test Task 2',
                                        completed: false,
                                        remindersEnabled: true
                                    }
                                ],
                                taskOptionButtons: {
                                    reminders: false
                                }
                            }
                        }
                    },
                    // NOTE: Code reads from 'reminders' property
                    reminders: {
                        enabled: false,
                        indefinite: true,
                        dueDatesReminders: false,
                        repeatCount: 0,
                        frequencyValue: 1,
                        frequencyUnit: 'hours'
                    },
                    // But saves to 'customReminders' property
                    customReminders: {
                        enabled: false,
                        indefinite: true,
                        dueDatesReminders: false,
                        repeatCount: 0,
                        frequencyValue: 1,
                        frequencyUnit: 'hours'
                    },
                    settings: {}
                };
                localStorage.setItem('miniCycleData', JSON.stringify(mockSchemaData));

                // Clear test container
                testContainer.innerHTML = '';

                // Mock AppState for tests that need it
                window.AppState = {
                    isReady: () => true,
                    get: () => mockSchemaData,
                    update: (fn) => {
                        fn(mockSchemaData);
                        localStorage.setItem('miniCycleData', JSON.stringify(mockSchemaData));
                    }
                };

                // Clear reminder manager instance
                delete window.reminderManager;

                // Ensure AppGlobalState exists and is reset
                if (!window.AppGlobalState) {
                    window.AppGlobalState = {};
                }
                window.AppGlobalState.reminderIntervalId = null;
                window.AppGlobalState.timesReminded = 0;
                window.AppGlobalState.lastReminderTime = null;

                await testFn();
                resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
                passed.count++;
            } catch (error) {
                resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            }
        }

        // The module is DI-pure (module-level DI); window.AppState/AppGlobalState set above
        // never reach it. Behavior tests MUST wire deps via setRemindersDependencies, and
        // crucially inject AppGlobalState — without it `instance.state` is a black hole
        // (getters return null, setters no-op), which is exactly why the old stopReminders
        // tests passed while asserting nothing. Construct the instance AFTER wiring so its
        // deps cache resolves the freshly-set module deps.
        const { setRemindersDependencies } = module;
        // `state` is the Schema 2.5 state object the module reads through AppState
        // (reminder settings under customReminders); null means "not ready yet", the
        // case the retired loadMiniCycleData wrapper covered by returning null.
        function wireReminders({ AppGlobalState = {}, state = null, AppState = null, appInit = null } = {}) {
            const notifications = [];
            if (!AppState) {
                AppState = { isReady: () => state !== null, get: () => state, update: async (fn) => fn(state) };
            }
            setRemindersDependencies({
                AppGlobalState,
                AppState,
                appInit,
                showNotification: (msg, type) => { notifications.push({ msg, type }); },
            });
            const instance = new MiniCycleReminders();
            return { instance, notifications, AppGlobalState };
        }

        // === INITIALIZATION TESTS ===
        resultsDiv.innerHTML += '<h4>🔧 Initialization Tests</h4>';

        await test('creates instance successfully', async () => {
            const instance = new MiniCycleReminders();
            if (!instance || typeof instance.startReminders !== 'function') {
                throw new Error('MiniCycleReminders not properly initialized');
            }
        });

        await test('accepts dependency injection', async () => {
            const mockShowNotification = (msg) => console.log(msg);
            const mockAppState = { isReady: () => true, get: () => ({ customReminders: { enabled: false } }) };

            const instance = new MiniCycleReminders({
                showNotification: mockShowNotification,
                AppState: mockAppState
            });

            if (!instance || !instance.deps.showNotification) {
                throw new Error('Dependency injection failed');
            }
        });



        // === CORE FUNCTIONALITY TESTS ===
        resultsDiv.innerHTML += '<h4>⚡ Core Functionality</h4>';



        await test('stopReminders clears the stored timeout id', async () => {
            const { instance, AppGlobalState } = wireReminders();   // AppGlobalState injected → state persists
            const realId = setTimeout(() => {}, 100000);
            instance.state.reminderTimeoutId = realId;
            // Precondition: the id is actually stored (proves the injected AppGlobalState is wired,
            // unlike the old test where this was a silent no-op).
            if (AppGlobalState.reminderTimeoutId !== realId) throw new Error('state should store the id via AppGlobalState');
            instance.stopReminders();
            if (instance.state.reminderTimeoutId !== null) throw new Error('stopReminders should clear the stored id');
            clearTimeout(realId);
        });

        // === ERROR HANDLING TESTS ===
        resultsDiv.innerHTML += '<h4>⚠️ Error Handling</h4>';


        await test('stopReminders handles a null interval gracefully', async () => {
            const { instance } = wireReminders();
            instance.state.reminderTimeoutId = null;
            instance.stopReminders();   // should not throw
            if (instance.state.reminderTimeoutId !== null) throw new Error('id should remain null');
        });

        await test('sendReminderNotificationIfNeeded returns (not throws) when schema data is missing', async () => {
            // Regression guard (Aug 2026 external review #3b): this runs inside a
            // timer callback, where the old `throw new Error('Schema 2.5 data not
            // found')` became an unhandled rejection. Must mirror
            // scheduleNextReminder: log + return.
            const { instance } = wireReminders({ state: null });
            await instance.sendReminderNotificationIfNeeded(); // throws = test fails
        });

        await test('sendReminderNotificationIfNeeded reads task state from AppState, not the DOM', async () => {
            // Regression guard (Aug 2026 external review #3a): reminder decisions
            // used querySelectorAll(TASK) + .reminder-active + .checked — so an
            // incomplete reminder task that exists in STATE but is not currently
            // rendered (mid-switch, filtered view, focus mode) read as "nothing
            // to remind", and the empty branch called stopReminders(), killing
            // the timer AND the native series. State is the source of truth.
            // Settings and tasks come from ONE state object now (the wrapper that used
            // to hand over `reminders` separately is gone — STATE_TRUTH_MIGRATION #25).
            const sendState = {
                customReminders: { enabled: true, indefinite: true, frequencyValue: 30, frequencyUnit: 'minutes', browserNotifications: false },
                appState: { activeRoutineId: 'c1' },
                data: { routine: { c1: { tasks: [
                    { id: 't1', text: 'unrendered but real', remindersEnabled: true, completed: false },
                    { id: 't2', text: 'done one', remindersEnabled: true, completed: true }
                ] } } }
            };
            // A complete AppState: the old mock had no isReady(), so the send path's
            // timesReminded write was silently skipped rather than exercised.
            const mockAppState = { isReady: () => true, get: () => sendState, update: async (fn) => fn(sendState) };
            const { instance, notifications } = wireReminders({ AppState: mockAppState });
            // No task DOM exists in the harness — the old DOM-derived code sees
            // zero tasks here and stops the reminder system.
            let stopped = false;
            const realStop = instance.stopReminders.bind(instance);
            instance.stopReminders = () => { stopped = true; realStop(); };

            await instance.sendReminderNotificationIfNeeded();
            const stoppedDuringSend = stopped;
            instance.stopReminders(); // cleanup the timer scheduleNextReminder armed

            if (stoppedDuringSend) {
                throw new Error('send must NOT stop reminders while an incomplete reminder task exists in state (old DOM read saw zero tasks and killed the timer)');
            }
            const remindedForRealTask = notifications.some(n => n.msg?.includes('unrendered but real'));
            if (!remindedForRealTask) {
                throw new Error('reminder must fire for the incomplete task that exists in state');
            }
            const remindedForDone = notifications.some(n => n.msg?.includes('done one'));
            if (remindedForDone) throw new Error('completed tasks must not be included in the reminder');
        });

        // === START / SCHEDULE REMINDERS ===
        resultsDiv.innerHTML += '<h4>⏰ startReminders / scheduleNextReminder</h4>';

        await test('startReminders schedules a timeout when enabled with a future next time', async () => {
            const { instance, AppGlobalState } = wireReminders({
                state: { customReminders: { enabled: true, indefinite: true, frequencyValue: 30, frequencyUnit: 'minutes', nextReminderTime: Date.now() + 3600000 } }
            });
            try {
                await instance.startReminders();
                if (!AppGlobalState.reminderTimeoutId) throw new Error('an enabled reminder with a future time should schedule a timeout');
            } finally {
                if (AppGlobalState.reminderTimeoutId) clearTimeout(AppGlobalState.reminderTimeoutId);
            }
        });

        await test('startReminders does nothing when reminders are disabled', async () => {
            const { instance, AppGlobalState } = wireReminders({ state: { customReminders: { enabled: false } } });
            await instance.startReminders();
            if (AppGlobalState.reminderTimeoutId) { clearTimeout(AppGlobalState.reminderTimeoutId); throw new Error('disabled reminders must not schedule a timeout'); }
        });

        await test('startReminders stops once the repeat count is reached (non-indefinite)', async () => {
            const { instance, AppGlobalState } = wireReminders({
                state: { customReminders: { enabled: true, indefinite: false, repeatCount: 3, timesReminded: 3, nextReminderTime: Date.now() + 3600000 } }
            });
            await instance.startReminders();
            if (AppGlobalState.reminderTimeoutId) { clearTimeout(AppGlobalState.reminderTimeoutId); throw new Error('should not schedule once repeatCount is reached'); }
        });

        await test('startReminders exits gracefully with no schema data', async () => {
            const { instance, AppGlobalState } = wireReminders({ state: null });
            await instance.startReminders();   // must not throw
            if (AppGlobalState.reminderTimeoutId) throw new Error('no schema data → no timer scheduled');
        });

        await test('REGRESSION: on the phone apps, every way out with reminders off clears the scheduled series', async () => {
            // The app hands the phone up to 24 upcoming reminders ahead of time,
            // and the phone keeps them through a factory reset, a restore or an
            // import. startReminders() is what runs after each of those, and it
            // used to return before anything cancelled them — so the phone went
            // on showing reminders the app no longer had.
            const cancelled = [];
            const stub = {
                isNativePlatform: () => true,
                isPluginAvailable: () => true,
                registerPlugin: () => ({ cancel: async ({ notifications }) => { cancelled.push(notifications.map(n => n.id)); } })
            };
            const had = Object.prototype.hasOwnProperty.call(globalThis, 'Capacitor');
            const orig = globalThis.Capacitor;
            globalThis.Capacitor = stub;
            try {
                for (const [why, state] of [
                    ['no data (just after a factory reset)', null],
                    ['reminders off', { customReminders: { enabled: false } }],
                    ['repeat limit reached', { customReminders: { enabled: true, indefinite: false, repeatCount: 3, timesReminded: 3 } }]
                ]) {
                    cancelled.length = 0;
                    const { instance } = wireReminders({ state });
                    await instance.startReminders();
                    const ids = cancelled[0] || [];
                    if (ids.length !== LIMITS.NATIVE_REMINDER_SCHEDULE_MAX) {
                        throw new Error(`${why}: expected the ${LIMITS.NATIVE_REMINDER_SCHEDULE_MAX}-slot series cancelled, got ${JSON.stringify(cancelled)}`);
                    }
                }
            } finally {
                if (had) globalThis.Capacitor = orig; else delete globalThis.Capacitor;
            }
        });

        await test('scheduleNextReminder recomputes the interval from frequency when overdue', async () => {
            const { instance, AppGlobalState } = wireReminders({
                state: { customReminders: { enabled: true, frequencyValue: 2, frequencyUnit: 'hours', nextReminderTime: Date.now() - 1000 } }
            });
            const origSetTimeout = window.setTimeout;
            let capturedDelay = null;
            window.setTimeout = (fn, delay) => { capturedDelay = delay; return 987654; };
            try {
                await instance.scheduleNextReminder();
                // Overdue (timeUntilNext <= 0) → recompute: 2 * FREQUENCY_MS.hours = 7,200,000 ms.
                if (capturedDelay !== 7200000) throw new Error(`expected recomputed delay 7200000, got ${capturedDelay}`);
                if (AppGlobalState.reminderTimeoutId !== 987654) throw new Error('the scheduled timeout id should be stored in state');
            } finally {
                window.setTimeout = origSetTimeout;
            }
        });

        await test('scheduleNextReminder clamps long intervals below the 32-bit setTimeout ceiling', async () => {
            // setTimeout stores its delay as a signed 32-bit int: >2,147,483,647 ms
            // (~24.8 days) overflows and fires IMMEDIATELY. The frequency input
            // offers Days with no max, so "every 30 days" overflowed — and since
            // the handler reschedules, each immediate fire armed another: a
            // notification loop, unbounded when `indefinite` is set.
            const MAX_TIMEOUT_MS = 2147483647;
            const { instance } = wireReminders({
                state: { customReminders: { enabled: true, indefinite: true, frequencyValue: 30, frequencyUnit: 'days', nextReminderTime: Date.now() - 1000 } }
            });
            const origSetTimeout = window.setTimeout;
            let capturedDelay = null;
            let handler = null;
            window.setTimeout = (fn, delay) => { capturedDelay = delay; handler = fn; return 424242; };
            try {
                await instance.scheduleNextReminder();
                // 30 days = 2,592,000,000 ms — above the ceiling, so it must be clamped.
                if (capturedDelay > MAX_TIMEOUT_MS) {
                    throw new Error(`delay ${capturedDelay} exceeds the 32-bit ceiling and would fire immediately`);
                }
                if (capturedDelay !== MAX_TIMEOUT_MS) {
                    throw new Error(`expected the clamp value ${MAX_TIMEOUT_MS}, got ${capturedDelay}`);
                }
                // And when that clamped timer expires early, the handler must
                // re-arm rather than notify — the target time has not arrived.
                let sent = 0;
                instance.sendReminderNotificationIfNeeded = async () => { sent++; };
                await handler();
                if (sent !== 0) throw new Error('clamped timer must re-arm, not send a notification early');
            } finally {
                window.setTimeout = origSetTimeout;
            }
        });

        await test('scheduleNextReminder leaves sub-ceiling intervals exact', async () => {
            // 7 days = 604,800,000 ms — comfortably under the ceiling, must pass through.
            const { instance } = wireReminders({
                state: { customReminders: { enabled: true, frequencyValue: 7, frequencyUnit: 'days', nextReminderTime: Date.now() - 1000 } }
            });
            const origSetTimeout = window.setTimeout;
            let capturedDelay = null;
            window.setTimeout = (fn, delay) => { capturedDelay = delay; return 1; };
            try {
                await instance.scheduleNextReminder();
                if (capturedDelay !== 604800000) throw new Error(`expected exact 604800000, got ${capturedDelay}`);
            } finally {
                window.setTimeout = origSetTimeout;
            }
        });

        // === TOGGLE / PER-TASK STATE ===
        resultsDiv.innerHTML += '<h4>🔔 Toggle & Per-Task State</h4>';

        await test('setupReminderToggle reflects the saved enabled state onto the checkbox + frequency section', () => {
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox'; checkbox.id = 'enableReminders';
            const freqSection = document.createElement('div');
            freqSection.id = 'frequency-section';
            testContainer.appendChild(checkbox);
            testContainer.appendChild(freqSection);
            try {
                // Enabled → checkbox checked, frequency section visible (no 'hidden' class).
                let { instance } = wireReminders({ state: { customReminders: { enabled: true } } });
                instance.setupReminderToggle();
                if (checkbox.checked !== true) throw new Error('checkbox should reflect saved enabled=true');
                if (freqSection.classList.contains('hidden')) throw new Error('frequency section should be visible when enabled');

                // Disabled → checkbox unchecked, frequency section hidden.
                ({ instance } = wireReminders({ state: { customReminders: { enabled: false } } }));
                instance.setupReminderToggle();
                if (checkbox.checked !== false) throw new Error('checkbox should reflect saved enabled=false');
                if (!freqSection.classList.contains('hidden')) throw new Error('frequency section should be hidden when disabled');
            } finally {
                checkbox.remove(); freqSection.remove();
            }
        });

        await test('saveTaskReminderState writes remindersEnabled onto the matching task', async () => {
            const cycle = { tasks: [{ id: 'task-1', remindersEnabled: false }] };
            const state = { data: { routine: { c1: cycle } }, appState: { activeRoutineId: 'c1' } };
            const AppState = { isReady: () => true, get: () => state, update: async (fn) => fn(state) };
            const { instance } = wireReminders({ AppState });

            await instance.saveTaskReminderState('task-1', true);
            if (state.data.routine.c1.tasks[0].remindersEnabled !== true) throw new Error('the task remindersEnabled flag should be set true');

            // Unknown task id → no-op (no throw, no new task).
            await instance.saveTaskReminderState('does-not-exist', true);
            if (state.data.routine.c1.tasks.length !== 1) throw new Error('an unknown task id should be a no-op');
        });

        // === SETTINGS PERSISTENCE (v2.481 regression guards) ===
        resultsDiv.innerHTML += '<h4>\ud83d\udcbe Settings Persistence</h4>';

        // Build the reminder form at its HTML DEFAULTS — i.e. exactly the state it is
        // in before loadRemindersSettings() hydrates it. Every field here is
        // deliberately WRONG relative to the stored settings, so any handler that
        // rebuilds the whole object from the DOM will visibly clobber them.
        function buildUnhydratedReminderForm() {
            const mk = (tag, id, props = {}) => {
                const el = document.createElement(tag);
                el.id = id;
                Object.assign(el, props);
                testContainer.appendChild(el);
                return el;
            };
            return {
                enable: mk('input', 'enableReminders', { type: 'checkbox', checked: false }),
                indefinite: mk('input', 'indefiniteCheckbox', { type: 'checkbox', checked: false }),
                dueDates: mk('input', 'dueDatesReminders', { type: 'checkbox', checked: false }),
                browser: mk('input', 'browserNotifications', { type: 'checkbox', checked: false }),
                privacy: mk('details', 'privacyNoticeDetails', { open: false }),
                repeat: mk('input', 'repeatCount', { type: 'number', value: '1' }),
                freqValue: mk('input', 'frequencyValue', { type: 'number', value: '1' }),
                freqUnit: mk('select', 'frequencyUnit', {}),
                remove() { Object.values(this).forEach(el => el?.remove?.()); }
            };
        }

        const CONFIGURED = Object.freeze({
            enabled: true, indefinite: false, dueDatesReminders: true,
            browserNotifications: false, privacyNoticeOpen: false,
            repeatCount: 5, frequencyValue: 45, frequencyUnit: 'minutes'
        });

        await test('updateReminderSettings patches one field and leaves every other untouched', async () => {
            const state = { customReminders: { ...CONFIGURED } };
            const AppState = { isReady: () => true, get: () => state, update: async (fn) => fn(state) };
            const { instance } = wireReminders({ AppState });

            const ok = await instance.updateReminderSettings({ privacyNoticeOpen: true });
            if (ok !== true) throw new Error('a ready AppState should report a successful save');

            const after = state.customReminders;
            if (after.privacyNoticeOpen !== true) throw new Error('the patched field should be written');
            for (const key of ['dueDatesReminders', 'repeatCount', 'frequencyValue', 'frequencyUnit', 'enabled', 'indefinite']) {
                if (after[key] !== CONFIGURED[key]) {
                    throw new Error(`patching privacyNoticeOpen must not change ${key} (${CONFIGURED[key]} -> ${after[key]})`);
                }
            }
        });

        // Dec 2026: Enable Due Date Notifications puts the due-date button on the
        // tasks (dates are set with it), the way Enable Reminders puts the bell;
        // turning it off leaves the button and the dates. Each notice says what
        // changed and that the other feature is not needed.
        function routineState(taskOptionButtons) {
            return {
                appState: { activeRoutineId: 'r1' },
                data: { routine: { r1: { id: 'r1', title: 'R', tasks: [], ...(taskOptionButtons ? { taskOptionButtons } : {}) } } },
                customReminders: { ...CONFIGURED, dueDatesReminders: false }
            };
        }

        await test('due-date notices on: the due-date button joins the tasks, and the notice says so (no reminder needed)', async () => {
            const state = routineState(null);   // a routine that never customised its buttons
            const { instance, notifications } = wireReminders({ state });
            await instance.handleDueDateNoticesToggle(true);
            const buttons = state.data.routine.r1.taskOptionButtons;
            if (state.customReminders.dueDatesReminders !== true) throw new Error('the setting was not saved');
            if (!buttons || buttons.dueDate !== true) throw new Error(`dueDate button: ${JSON.stringify(buttons)}`);
            // Seeded from the defaults: the customizer reads the object whole.
            if (buttons.rename !== true || buttons.delete !== true || buttons.highPriority !== true) {
                throw new Error(`the other buttons were not kept at their defaults: ${JSON.stringify(buttons)}`);
            }
            const last = notifications[notifications.length - 1];
            if (!last || last.msg !== getLabel('notify.dueDateNoticesOnButtonAdded')) throw new Error(`notice: ${last && last.msg}`);

            // Already showing: the plain notice, nothing rewritten.
            await instance.handleDueDateNoticesToggle(false);
            await instance.handleDueDateNoticesToggle(true);
            const again = notifications[notifications.length - 1];
            if (again.msg !== getLabel('notify.dueDateNoticesOn')) throw new Error(`second notice: ${again.msg}`);
        });

        await test('due-date notices off: the due-date button and the dates stay, and the notice says so', async () => {
            const state = routineState({ dueDate: true, rename: true, delete: true, highPriority: true });
            state.customReminders.dueDatesReminders = true;
            const { instance, notifications } = wireReminders({ state });
            await instance.handleDueDateNoticesToggle(false);
            if (state.customReminders.dueDatesReminders !== false) throw new Error('the setting was not saved');
            if (state.data.routine.r1.taskOptionButtons.dueDate !== true) throw new Error('turning notices off hid the due-date button');
            const last = notifications[notifications.length - 1];
            if (last.msg !== getLabel('notify.dueDateNoticesOff') || last.type === 'error') throw new Error(`notice: ${last.msg} (${last.type})`);
        });

        await test('the customizer, if open, shows the due-date button switched on', async () => {
            const state = routineState({ dueDate: false });
            const modal = document.createElement('div');
            modal.id = 'task-options-customizer-modal';
            modal.innerHTML = '<input type="checkbox" data-option="dueDate">';
            testContainer.appendChild(modal);
            try {
                const { instance } = wireReminders({ state });
                await instance.handleDueDateNoticesToggle(true);
                if (!modal.querySelector('[data-option="dueDate"]').checked) throw new Error('the customizer checkbox was left off');
            } finally { modal.remove(); }
        });

        await test('the bell button writer keeps the other buttons when a routine had none customised', async () => {
            const state = routineState(null);
            const { instance } = wireReminders({ state });
            const changed = await instance.setTaskOptionButton('reminders', true);
            const buttons = state.data.routine.r1.taskOptionButtons;
            if (!changed || buttons.reminders !== true || buttons.rename !== true || buttons.dueDate !== false) {
                throw new Error(`buttons: ${JSON.stringify(buttons)}`);
            }
            if (await instance.setTaskOptionButton('reminders', true)) throw new Error('an unchanged button reported a change');
        });

        await test('the two notices tell reminders and due dates apart, with no emoji in the text', async () => {
            const on = getLabel('notify.reminderEnabled');
            const dueOn = getLabel('notify.dueDateNoticesOnButtonAdded');
            if (!/bell/i.test(on)) throw new Error(`the reminders notice does not name the bell: "${on}"`);
            if (!/no reminder needed/i.test(dueOn) || !/due-date button/i.test(dueOn)) throw new Error(`the due-date notice: "${dueOn}"`);
            if (!/due dates/i.test(getLabel('notify.reminderDisabled'))) throw new Error('turning reminders off should say due dates are unaffected');
            for (const key of ['reminderEnabled', 'reminderDisabled', 'dueDateNoticesOn', 'dueDateNoticesOnButtonAdded', 'dueDateNoticesOff']) {
                if (/\p{Extended_Pictographic}/u.test(getLabel(`notify.${key}`))) throw new Error(`notify.${key} carries an emoji`);
            }
        });

        await test('updateReminderSettings persists when customReminders is absent entirely', async () => {
            // The old due-date handler was `if (state.customReminders) { ... }` — on a
            // migrated or recovered profile missing the key it silently did nothing, so
            // the toggle looked like it worked and never survived a reload.
            const state = {};
            const AppState = { isReady: () => true, get: () => state, update: async (fn) => fn(state) };
            const { instance } = wireReminders({ AppState });

            await instance.updateReminderSettings({ dueDatesReminders: true });
            if (!state.customReminders) throw new Error('customReminders should be created, not skipped');
            if (state.customReminders.dueDatesReminders !== true) throw new Error('the patched field should persist');
            // and the rest should come from the SAME defaults the reader substitutes
            if (typeof state.customReminders.frequencyUnit !== 'string') {
                throw new Error('missing keys should be seeded from DEFAULT_REMINDERS');
            }
        });

        await test('updateReminderSettings reports failure (not a throw) when AppState is not ready', async () => {
            const AppState = { isReady: () => false, update: async () => { throw new Error('must not be called'); } };
            const { instance } = wireReminders({ AppState });
            const ok = await instance.updateReminderSettings({ dueDatesReminders: true });
            if (ok !== false) throw new Error('an unready AppState should report false');
        });

        await test('the privacy-notice toggle does not clobber unrelated settings on an un-hydrated form', async () => {
            // THE reported bug: opening Reminders via Quick Actions skipped
            // loadRemindersSettings(), so the form sat at its HTML defaults and the very
            // next save rebuilt the whole object from it — erasing dueDatesReminders,
            // repeatCount and frequencyValue in one write.
            const form = buildUnhydratedReminderForm();
            try {
                const state = { customReminders: { ...CONFIGURED } };
                const AppState = { isReady: () => true, get: () => state, update: async (fn) => fn(state) };
                const { instance } = wireReminders({ AppState });
                instance.setupReminderInputListeners();

                form.privacy.open = true;
                form.privacy.dispatchEvent(new Event('toggle'));
                await waitForAsyncOperations();

                const after = state.customReminders;
                if (after.privacyNoticeOpen !== true) throw new Error('the privacy notice state should be saved');
                if (after.dueDatesReminders !== true) throw new Error('dueDatesReminders was clobbered by the un-hydrated form');
                if (after.repeatCount !== 5) throw new Error(`repeatCount was clobbered (5 -> ${after.repeatCount})`);
                if (after.frequencyValue !== 45) throw new Error(`frequencyValue was clobbered (45 -> ${after.frequencyValue})`);
            } finally {
                form.remove();
            }
        });

        await test('the due-dates toggle writes only its own field', async () => {
            const form = buildUnhydratedReminderForm();
            try {
                const state = { customReminders: { ...CONFIGURED } };
                const AppState = { isReady: () => true, get: () => state, update: async (fn) => fn(state) };
                const { instance } = wireReminders({ AppState });
                instance.setupReminderInputListeners();

                form.dueDates.checked = false;
                form.dueDates.dispatchEvent(new Event('change'));
                await waitForAsyncOperations();

                const after = state.customReminders;
                if (after.dueDatesReminders !== false) throw new Error('the due-dates field should follow the checkbox');
                if (after.repeatCount !== 5 || after.frequencyValue !== 45) {
                    throw new Error('the due-dates toggle must not touch the frequency fields');
                }
            } finally {
                form.remove();
            }
        });

        await test('a throw during hydration does not strand the guard and deafen the handlers', async () => {
            // _hydratingSettings suppresses handler writes while the form is filled
            // from state. If it is set outside try/finally, a throw mid-hydration
            // leaves it true forever and every later due-date / privacy interaction
            // silently no-ops — a failure shaped exactly like the bug the guard
            // exists to prevent.
            const form = buildUnhydratedReminderForm();
            try {
                // Full shape: loadRemindersSettings() ends in updateReminderButtons(),
                // which reads the active routine.
                const state = { customReminders: { ...CONFIGURED }, data: { routine: { c1: { tasks: [] } } }, appState: { activeRoutineId: 'c1' } };
                const AppState = { isReady: () => true, get: () => state, update: async (fn) => fn(state) };
                let explode = false;
                const realGet = (id) => document.getElementById(id);
                const { instance } = wireReminders({
                    AppState,
                    appInit: { waitForCore: async () => {} }
                });
                // Swap in a lookup that blows up partway through hydration.
                Object.defineProperty(instance.deps, 'getElementById', {
                    configurable: true,
                    get: () => (id) => {
                        if (explode && id === 'privacyNoticeDetails') throw new Error('boom during hydration');
                        return realGet(id);
                    }
                });
                instance.setupReminderInputListeners();

                explode = true;
                let threw = false;
                try { await instance.loadRemindersSettings(); } catch { threw = true; }
                if (!threw) throw new Error('the probe should have made hydration throw');
                explode = false;

                // The guard must have been released anyway.
                await waitForAsyncOperations();
                form.dueDates.checked = false;
                form.dueDates.dispatchEvent(new Event('change'));
                await waitForAsyncOperations();

                if (state.customReminders.dueDatesReminders !== false) {
                    throw new Error('the due-dates handler was still deafened after a failed hydration');
                }
            } finally {
                form.remove();
            }
        });

        await test('settings survive a full save -> reconstruct -> reopen round trip', async () => {
            // The round trip the old tests never made: persist, throw the in-memory
            // state away, rebuild from what was stored, and reopen the panel.
            const form = buildUnhydratedReminderForm();
            try {
                // Full shape, not just customReminders: loadRemindersSettings() ends in
                // updateReminderButtons(), which reads the active routine.
                let state = { customReminders: { ...CONFIGURED }, data: { routine: { c1: { tasks: [] } } }, appState: { activeRoutineId: 'c1' } };
                const AppState = { isReady: () => true, get: () => state, update: async (fn) => fn(state) };
                const { instance } = wireReminders({
                    AppState,
                    appInit: { waitForCore: async () => {} }
                });
                instance.setupReminderInputListeners();

                form.privacy.open = true;
                form.privacy.dispatchEvent(new Event('toggle'));
                await waitForAsyncOperations();

                // Reconstruct: serialise out and back, then drop every DOM control to
                // its HTML default, as a fresh page load would.
                state = JSON.parse(JSON.stringify(state));
                form.dueDates.checked = false;
                form.repeat.value = '1';
                form.freqValue.value = '1';

                await instance.loadRemindersSettings();

                if (form.dueDates.checked !== true) throw new Error('reopening should re-check due dates from state');
                if (parseInt(form.repeat.value, 10) !== 5) throw new Error('reopening should restore repeatCount');
                if (parseInt(form.freqValue.value, 10) !== 45) throw new Error('reopening should restore frequencyValue');
                if (state.customReminders.dueDatesReminders !== true) throw new Error('stored due-dates should have survived the round trip');
            } finally {
                form.remove();
            }
        });

        // === NEXT-REMINDER SUMMARY (reminders modal) ===
        resultsDiv.innerHTML += '<h4>🗓️ Next-reminder summary line</h4>';

        // The <p> under "Enable Reminders" that says when the next reminder
        // fires. It reads STATE, never the form, so these build state directly.
        function wireSummary({ customReminders, tasks }) {
            const summary = document.createElement('p');
            summary.id = 'reminders-next-summary';
            summary.hidden = true;
            testContainer.appendChild(summary);
            const state = {
                customReminders,
                appState: { activeRoutineId: 'r1' },
                data: { routine: { r1: { id: 'r1', title: 'R', tasks } } },
                settings: {}
            };
            const { instance } = wireReminders({ state, appInit: { waitForCore: async () => {} } });
            return { instance, summary, state, remove: () => summary.remove() };
        }
        const FLAGGED = [{ id: 't1', text: 'a', remindersEnabled: true, completed: false }];

        await test('summary: hidden and empty while reminders are off', async () => {
            const w = wireSummary({ customReminders: { enabled: false, frequencyValue: 30, frequencyUnit: 'minutes' }, tasks: FLAGGED });
            try {
                w.instance.renderNextReminderSummary();
                if (w.summary.hidden !== true) throw new Error('summary should be hidden while reminders are off');
                if (w.summary.textContent !== '') throw new Error('summary should be empty while reminders are off');
            } finally { w.remove(); }
        });

        await test('summary: names the stored next time, the flagged count and the sent count', async () => {
            const w = wireSummary({
                customReminders: { enabled: true, indefinite: false, repeatCount: 5, timesReminded: 2, frequencyValue: 45, frequencyUnit: 'minutes', nextReminderTime: Date.now() + 44 * 60000 + 30000 },
                tasks: [...FLAGGED, { id: 't2', text: 'b', remindersEnabled: true, completed: true }, { id: 't3', text: 'c', remindersEnabled: false, completed: false }]
            });
            try {
                w.instance.renderNextReminderSummary();
                if (w.summary.hidden) throw new Error('summary should be visible while reminders are on');
                const t = w.summary.textContent;
                if (!/Next reminder in 44 minutes/.test(t)) throw new Error(`expected "Next reminder in 44 minutes", got "${t}"`);
                if (!/1 task flagged/.test(t)) throw new Error(`a completed task and an unflagged task must not count: "${t}"`);
                if (!/2 of 5 sent/.test(t)) throw new Error(`a capped round shows its progress: "${t}"`);
            } finally { w.remove(); }
        });

        await test('summary: an indefinite round shows no sent count', async () => {
            const w = wireSummary({ customReminders: { enabled: true, indefinite: true, repeatCount: 1, timesReminded: 9, frequencyValue: 2, frequencyUnit: 'hours', nextReminderTime: Date.now() + 2 * 3600000 + 1000 }, tasks: FLAGGED });
            try {
                w.instance.renderNextReminderSummary();
                const t = w.summary.textContent;
                if (!/Next reminder in 2 hours/.test(t)) throw new Error(`expected hours, got "${t}"`);
                if (/of .* sent/.test(t)) throw new Error(`indefinite reminders have no round to count: "${t}"`);
            } finally { w.remove(); }
        });

        await test('summary: with no stored next time it shows one interval from now, as scheduleNextReminder will arm', async () => {
            const w = wireSummary({ customReminders: { enabled: true, indefinite: true, frequencyValue: 30, frequencyUnit: 'minutes' }, tasks: FLAGGED });
            try {
                w.instance.renderNextReminderSummary();
                const t = w.summary.textContent;
                if (!/Next reminder in (29|30) minutes/.test(t)) throw new Error(`expected ~30 minutes, got "${t}"`);
            } finally { w.remove(); }
        });

        await test('summary: says so when no task carries the 🔔, instead of promising a time', async () => {
            const w = wireSummary({ customReminders: { enabled: true, indefinite: true, frequencyValue: 30, frequencyUnit: 'minutes', nextReminderTime: Date.now() + 60000 }, tasks: [{ id: 't1', text: 'a', remindersEnabled: false, completed: false }] });
            try {
                w.instance.renderNextReminderSummary();
                const t = w.summary.textContent;
                if (w.summary.hidden) throw new Error('the no-task case is shown, not hidden');
                if (/Next reminder in/.test(t)) throw new Error(`nothing will fire, so no time may be promised: "${t}"`);
                if (!/No tasks/.test(t)) throw new Error(`expected the no-task explanation, got "${t}"`);
            } finally { w.remove(); }
        });

        await test('summary: a finished capped round says so and offers the way to restart', async () => {
            const w = wireSummary({ customReminders: { enabled: true, indefinite: false, repeatCount: 3, timesReminded: 3, frequencyValue: 30, frequencyUnit: 'minutes', nextReminderTime: Date.now() + 60000 }, tasks: FLAGGED });
            try {
                w.instance.renderNextReminderSummary();
                const t = w.summary.textContent;
                if (!/All 3 reminders have been sent/.test(t)) throw new Error(`expected the all-sent line, got "${t}"`);
            } finally { w.remove(); }
        });

        await test('summary: re-rendered after a reminder fires (sent count and next time move on)', async () => {
            const w = wireSummary({ customReminders: { enabled: true, indefinite: false, repeatCount: 5, timesReminded: 0, frequencyValue: 10, frequencyUnit: 'minutes', nextReminderTime: Date.now() - 1000, browserNotifications: false }, tasks: FLAGGED });
            try {
                w.instance.renderNextReminderSummary();
                await w.instance.sendReminderNotificationIfNeeded();
                w.instance.stopReminders();
                const t = w.summary.textContent;
                if (!/1 of 5 sent/.test(t)) throw new Error(`the fired reminder should be counted: "${t}"`);
                if (!/Next reminder in (9|10) minutes/.test(t)) throw new Error(`the next time should be one interval on: "${t}"`);
            } finally { w.remove(); }
        });

        await test('summary: the modal refresh tick is cleared on close', async () => {
            const dialog = document.createElement('dialog');
            dialog.id = 'reminders-modal';
            testContainer.appendChild(dialog);
            const w = wireSummary({ customReminders: { enabled: true, indefinite: true, frequencyValue: 30, frequencyUnit: 'minutes' }, tasks: FLAGGED });
            try {
                w.instance._startSummaryRefresh();
                if (!w.instance._summaryRefreshId) throw new Error('opening should arm the refresh tick');
                w.instance._stopSummaryRefresh();
                if (w.instance._summaryRefreshId) throw new Error('closing should clear the refresh tick');
            } finally { w.remove(); dialog.remove(); }
        });

        // === SYSTEM NOTIFICATIONS SWITCH ON THE DESKTOP SHELL ===
        resultsDiv.innerHTML += '<h4>🖥️ System notifications switch (desktop shell)</h4>';

        // Electron pre-grants the permission, so the web path's "already granted"
        // shortcut used to tick the box with no consent shown and nothing posted —
        // and macOS only asks the user to allow the app when a notification is
        // actually posted. The desktop branch must confirm, then post a test.
        function wireDesktopSwitch({ confirm }) {
            const form = buildUnhydratedReminderForm();
            const state = { customReminders: { enabled: true, browserNotifications: false }, data: { routine: { c1: { tasks: [] } } }, appState: { activeRoutineId: 'c1' } };
            const notifications = [];
            const confirmations = [];
            setRemindersDependencies({
                AppGlobalState: {},
                AppState: { isReady: () => true, get: () => state, update: async (fn) => fn(state) },
                appInit: { waitForCore: async () => {} },
                showNotification: (msg, type) => { notifications.push({ msg: String(msg), type }); return null; },
                showConfirmationModal: (opts) => { confirmations.push(opts); opts.callback(confirm); },
                updateUndoRedoButtons: () => {}
            });
            const instance = new MiniCycleReminders();
            instance.setupReminderInputListeners();
            const posted = [];
            const RealNotification = window.Notification;
            window.Notification = class { static get permission() { return 'granted'; } constructor(title, options) { posted.push({ title, options }); } close() {} };
            globalThis.miniCycleDesktop = { platform: 'darwin' };
            const restore = () => { window.Notification = RealNotification; delete globalThis.miniCycleDesktop; form.remove(); };
            return { form, state, notifications, confirmations, posted, restore };
        }

        await test('desktop: enabling shows the privacy confirmation, posts a test notification, and names where to look', async () => {
            const w = wireDesktopSwitch({ confirm: true });
            try {
                w.form.browser.checked = true;
                w.form.browser.dispatchEvent(new Event('change'));
                await waitForAsyncOperations();
                if (w.confirmations.length !== 1) throw new Error(`the privacy confirmation was shown ${w.confirmations.length} times (the pre-granted shortcut skipped it)`);
                if (w.posted.length !== 1) throw new Error(`${w.posted.length} test notification(s) posted — macOS only prompts when one is actually posted`);
                if (!w.posted[0].options || w.posted[0].options.silent !== true) throw new Error('the test notification should be silent');
                if (w.form.browser.checked !== true) throw new Error('the box should end up checked');
                if (w.state.customReminders.browserNotifications !== true) throw new Error('the setting should be saved');
                if (!w.notifications.some(n => /notification settings/i.test(n.msg))) throw new Error(`the toast must say where to look if nothing appeared: ${JSON.stringify(w.notifications)}`);
            } finally { w.restore(); }
        });

        await test('desktop: declining the confirmation posts nothing and leaves the switch off', async () => {
            const w = wireDesktopSwitch({ confirm: false });
            try {
                w.form.browser.checked = true;
                w.form.browser.dispatchEvent(new Event('change'));
                await waitForAsyncOperations();
                if (w.posted.length !== 0) throw new Error('nothing may be posted after a declined confirmation');
                if (w.form.browser.checked !== false) throw new Error('the box must stay unchecked');
                if (w.state.customReminders.browserNotifications !== false) throw new Error('the setting must not be saved');
            } finally { w.restore(); }
        });

        // === SYSTEM NOTIFICATIONS SWITCH (CHROME EXTENSION) ===
        resultsDiv.innerHTML += '<h4>🧩 System notifications switch (Chrome extension)</h4>';

        // An extension page is not a website: Notification.requestPermission()
        // has nothing to ask there (measured Dec 2026: it never answers), and
        // what decides it is the extension's own optional "notifications"
        // permission, asked for through chrome.permissions.
        function wireExtensionSwitch({ answer }) {
            const form = buildUnhydratedReminderForm();
            const state = { customReminders: { enabled: true, browserNotifications: false }, data: { routine: { c1: { tasks: [] } } }, appState: { activeRoutineId: 'c1' } };
            const notifications = [];
            setRemindersDependencies({
                AppGlobalState: {},
                AppState: { isReady: () => true, get: () => state, update: async (fn) => fn(state) },
                appInit: { waitForCore: async () => {} },
                showNotification: (msg, type) => { notifications.push({ msg: String(msg), type }); return null; },
                showConfirmationModal: (opts) => { opts.callback(true); },
                updateUndoRedoButtons: () => {}
            });
            const instance = new MiniCycleReminders();
            instance.setupReminderInputListeners();
            const posted = [];
            const asked = { extension: [], web: 0 };
            let granted = false;
            const RealNotification = window.Notification;
            window.Notification = class {
                static get permission() { return granted ? 'granted' : 'default'; }
                static async requestPermission() { asked.web++; return 'default'; }
                constructor(title, options) { posted.push({ title, options }); }
                close() {}
            };
            const realChrome = globalThis.chrome;
            globalThis.chrome = {
                runtime: { id: 'test-extension-id' },
                permissions: {
                    contains: async () => granted,
                    request: async (what) => {
                        asked.extension.push(what);
                        if (answer instanceof Error) throw answer;
                        granted = answer === true;
                        return answer;
                    }
                }
            };
            const restore = () => {
                window.Notification = RealNotification;
                if (realChrome === undefined) delete globalThis.chrome; else globalThis.chrome = realChrome;
                form.remove();
            };
            return { form, state, notifications, posted, asked, restore };
        }
        const turnOn = async (w) => {
            w.form.browser.checked = true;
            w.form.browser.dispatchEvent(new Event('change'));
            await waitForAsyncOperations();
        };

        await test('extension: enabling asks Chrome for the extension\'s notifications permission, not the web one', async () => {
            const w = wireExtensionSwitch({ answer: true });
            try {
                await turnOn(w);
                if (w.asked.web !== 0) throw new Error('the web request never answers on an extension page and must not be used');
                if (w.asked.extension.length !== 1 || w.asked.extension[0].permissions.join() !== 'notifications') throw new Error(`asked: ${JSON.stringify(w.asked.extension)}`);
                if (w.posted.length !== 1) throw new Error(`${w.posted.length} test notification(s) posted`);
                if (w.form.browser.checked !== true) throw new Error('the box should end up checked');
                if (w.state.customReminders.browserNotifications !== true) throw new Error('the setting should be saved');
            } finally { w.restore(); }
        });

        await test('extension: saying no in Chrome\'s dialog leaves the switch off and says why', async () => {
            const w = wireExtensionSwitch({ answer: false });
            try {
                await turnOn(w);
                if (w.posted.length !== 0) throw new Error('nothing may be posted without the permission');
                if (w.form.browser.checked !== false) throw new Error('the box must stay unchecked');
                if (w.state.customReminders.browserNotifications !== false) throw new Error('the setting must not be saved');
                if (!w.notifications.some(n => /not allowed/i.test(n.msg) && /turn Browser Notifications on again/i.test(n.msg))) throw new Error(`should say it was not allowed and how to be asked again: ${JSON.stringify(w.notifications)}`);
                if (w.notifications.some(n => /browser settings/i.test(n.msg))) throw new Error('there is no browser setting for an extension\'s own permission');
            } finally { w.restore(); }
        });

        await test('extension: a build that cannot ask (no optional permission) says notifications are unavailable', async () => {
            const w = wireExtensionSwitch({ answer: new Error('Only permissions specified in the manifest may be requested.') });
            try {
                await turnOn(w);
                if (w.form.browser.checked !== false || w.state.customReminders.browserNotifications !== false) throw new Error('the switch must stay off');
                if (!w.notifications.some(n => n.type === 'warning' && /not supported|not available/i.test(n.msg))) throw new Error(`should say it is unavailable: ${JSON.stringify(w.notifications)}`);
            } finally { w.restore(); }
        });

        await test('extensionBridge: off the extension it answers "not an extension" and asks nothing', async () => {
            const bridge = await import(`../modules/platform/extensionBridge.js?v=${window.testCacheBuster || Date.now()}`);
            if (bridge.isExtensionApp() !== false) throw new Error('a web page is not the extension');
            if (await bridge.hasExtensionNotificationPermission() !== false) throw new Error('no extension, no permission');
            if (await bridge.requestExtensionNotificationPermission() !== 'unsupported') throw new Error('no extension, nothing to ask');
            const w = wireExtensionSwitch({ answer: true });
            try {
                if (bridge.isExtensionApp() !== true) throw new Error('chrome.runtime.id marks the extension');
                if (await bridge.hasExtensionNotificationPermission() !== false) throw new Error('not granted yet');
                if (await bridge.requestExtensionNotificationPermission() !== 'granted') throw new Error('granted when Chrome says yes');
                if (await bridge.hasExtensionNotificationPermission() !== true) throw new Error('granted now');
            } finally { w.restore(); }
        });

        // === SCHEDULED WITH CHROME (CHROME EXTENSION) ===
        resultsDiv.innerHTML += '<h4>🧩 Reminders scheduled with Chrome (extension, side panel closed)</h4>';

        // The side panel's page (and its timers) is gone once the panel closes,
        // so in the extension the upcoming moments are handed to Chrome:
        // one alarm each, with what to say kept in chrome.storage.local, for
        // the background worker to post. `npm run test:extension` drives real
        // Chrome; these pin the page's half of that contract.
        const REMINDER_KEY = 'minicycleNotify:reminder';
        const DUE_KEY = 'minicycleNotify:dueDate';
        const loadBridge = () => import(`../modules/platform/extensionBridge.js?v=${window.testCacheBuster || Date.now()}`);
        const names = (ext) => Array.from(ext.alarms.keys()).sort();
        // An alarm is named for its moment; the worker finds its words by it.
        const reminderAlarm = (at) => `minicycle:reminder:${at}`;
        const moments = (ext, prefix = 'minicycle:reminder:') => Array.from(ext.alarms.keys()).filter(n => n.startsWith(prefix)).map(n => Number(n.slice(prefix.length))).sort((a, b) => a - b);

        await test('extensionBridge: off the extension nothing can be scheduled or cancelled', async () => {
            const bridge = await loadBridge();
            if (bridge.canScheduleExtensionNotifications() !== false) throw new Error('a web page cannot schedule with Chrome');
            const kind = bridge.EXTENSION_NOTIFICATION_KINDS.REMINDER;
            if (await bridge.scheduleExtensionNotifications({ kind, items: [{ at: Date.now() + 60000, title: 'a', body: 'b' }], maxCount: 5 }) !== false) throw new Error('schedule should answer false');
            if (await bridge.cancelExtensionNotifications(kind) !== false) throw new Error('cancel should answer false');
        });

        await test('extensionBridge: one alarm per coming moment, earliest first, with the words stored for the worker', async () => {
            const bridge = await loadBridge();
            const ext = installFakeExtension();
            try {
                const now = Date.now();
                const ok = await bridge.scheduleExtensionNotifications({
                    kind: bridge.EXTENSION_NOTIFICATION_KINDS.REMINDER,
                    items: [
                        { at: now + 3 * 60000, title: 'third', body: 'c' },
                        { at: now - 60000, title: 'already past', body: 'x' },
                        { at: now + 60000, title: 'first', body: 'a' },
                        { at: now + 2 * 60000, title: 'second', body: 'b' },
                        { at: now + 4 * 60000, title: 'over the cap', body: 'd' }
                    ],
                    maxCount: 3,
                    tag: 'tag-1'
                });
                if (ok !== true) throw new Error('schedule should answer true');
                if (ext.alarms.size !== 3) throw new Error(`alarms: ${names(ext)}`);
                const kept = ext.store[REMINDER_KEY];
                if (!kept || kept.tag !== 'tag-1') throw new Error(`stored: ${JSON.stringify(kept)}`);
                if (kept.items.map(i => i.title).join() !== 'first,second,third') throw new Error(`order/cap/past: ${JSON.stringify(kept.items)}`);
                // The worker finds an alarm's words by the moment in its name.
                kept.items.forEach((item) => {
                    if (ext.alarms.get(reminderAlarm(item.at)) !== item.at) throw new Error(`no alarm named and timed for ${item.title}`);
                });
            } finally { ext.restore(); }
        });

        await test('extensionBridge: a new set replaces the old one, and the two kinds do not touch each other', async () => {
            const bridge = await loadBridge();
            const ext = installFakeExtension();
            try {
                const { REMINDER, DUE_DATE } = bridge.EXTENSION_NOTIFICATION_KINDS;
                const at = (n) => Date.now() + n * 60000;
                await bridge.scheduleExtensionNotifications({ kind: REMINDER, items: [1, 2, 3].map(n => ({ at: at(n), title: 'r', body: '' })), maxCount: 10 });
                await bridge.scheduleExtensionNotifications({ kind: DUE_DATE, items: [{ at: at(9), title: 'd', body: '' }], maxCount: 10 });
                await bridge.scheduleExtensionNotifications({ kind: REMINDER, items: [{ at: at(5), title: 'r2', body: '' }], maxCount: 10 });
                if (moments(ext).length !== 1 || moments(ext, 'minicycle:dueDate:').length !== 1) throw new Error(`after replacing: ${names(ext)}`);
                if (ext.store[REMINDER_KEY].items.length !== 1 || ext.store[REMINDER_KEY].items[0].title !== 'r2') throw new Error('the old reminder words should be gone');
                if (await bridge.cancelExtensionNotifications(REMINDER) !== true) throw new Error('cancel should answer true');
                if (moments(ext).length !== 0 || moments(ext, 'minicycle:dueDate:').length !== 1 || REMINDER_KEY in ext.store) throw new Error(`after cancel: ${names(ext)} / ${Object.keys(ext.store)}`);
                if (!ext.store[DUE_KEY]) throw new Error('cancelling reminders must leave the due-date set alone');
            } finally { ext.restore(); }
        });

        await test('extensionBridge: without the notifications permission nothing is scheduled, and an old set is dropped', async () => {
            const bridge = await loadBridge();
            const ext = installFakeExtension();
            try {
                const kind = bridge.EXTENSION_NOTIFICATION_KINDS.REMINDER;
                const items = [{ at: Date.now() + 60000, title: 'r', body: '' }];
                await bridge.scheduleExtensionNotifications({ kind, items, maxCount: 5 });
                if (ext.alarms.size !== 1) throw new Error('fixture: one alarm expected');
                ext.setGranted(false);   // the user took the permission back in Chrome
                if (await bridge.scheduleExtensionNotifications({ kind, items, maxCount: 5 }) !== false) throw new Error('should answer false without the permission');
                if (ext.alarms.size !== 0 || REMINDER_KEY in ext.store) throw new Error('an alarm with no permission behind it would wake the worker for nothing');
            } finally { ext.restore(); }
        });

        await test('extensionBridge: a cancel made right after a schedule wins (changes run in turn)', async () => {
            const bridge = await loadBridge();
            const ext = installFakeExtension();
            try {
                const kind = bridge.EXTENSION_NOTIFICATION_KINDS.REMINDER;
                const scheduling = bridge.scheduleExtensionNotifications({ kind, items: [{ at: Date.now() + 60000, title: 'r', body: '' }], maxCount: 5 });
                const cancelling = bridge.cancelExtensionNotifications(kind);   // not awaited in between, as stopReminders() does
                await Promise.all([scheduling, cancelling]);
                if (ext.alarms.size !== 0 || REMINDER_KEY in ext.store) throw new Error(`left behind: ${names(ext)} / ${Object.keys(ext.store)}`);
            } finally { ext.restore(); }
        });

        await test('REGRESSION: a re-plan at the moment a reminder comes due keeps that reminder for Chrome to post', async () => {
            // The page's reminder timer and Chrome's alarm are set for the same
            // moment, and the page re-plans the series when its timer fires.
            // Replacing everything then wiped the words (and the alarm) for the
            // reminder that was due right now, so the worker Chrome woke a few
            // milliseconds later had nothing to post: with the side panel open,
            // whether the reminder reached the system at all was a race.
            const bridge = await loadBridge();
            const ext = installFakeExtension();
            try {
                const kind = bridge.EXTENSION_NOTIFICATION_KINDS.REMINDER;
                const dueAt = Date.now() + 40;
                await bridge.scheduleExtensionNotifications({ kind, items: [{ at: dueAt, title: 'due now', body: '' }, { at: dueAt + 60000, title: 'old next', body: '' }], maxCount: 5 });
                await waitForAsyncOperations(60);   // the moment arrives; the fake fires nothing, as if the worker were still waking
                await bridge.scheduleExtensionNotifications({ kind, items: [{ at: dueAt + 120000, title: 'new next', body: '' }], maxCount: 5 });
                const titles = ext.store[REMINDER_KEY].items.map(i => i.title).join();
                if (titles !== 'due now,new next') throw new Error(`stored after the re-plan: ${titles}`);
                if (moments(ext).join() !== [dueAt, dueAt + 120000].join()) throw new Error(`alarms after the re-plan: ${names(ext)}`);

                // Chrome fires the alarm and removes it; the words stay while the worker reads them…
                ext.alarms.delete(reminderAlarm(dueAt));
                await bridge.scheduleExtensionNotifications({ kind, items: [{ at: dueAt + 120000, title: 'new next', body: '' }], maxCount: 5 });
                if (!ext.store[REMINDER_KEY].items.some(i => i.title === 'due now')) throw new Error('the words must outlive the alarm for a moment');
                // …and it is never scheduled again, which would post it twice.
                if (ext.alarms.has(reminderAlarm(dueAt))) throw new Error('a due moment must not get a new alarm');

                // Turning notifications off still clears everything, due or not.
                await bridge.cancelExtensionNotifications(kind);
                if (ext.alarms.size !== 0 || REMINDER_KEY in ext.store) throw new Error('cancel must leave nothing');
            } finally { ext.restore(); }
        });

        await test('extensionBridge: two items at one moment become one alarm, and a bad moment is ignored', async () => {
            const bridge = await loadBridge();
            const ext = installFakeExtension();
            try {
                const at = Date.now() + 60000;
                await bridge.scheduleExtensionNotifications({
                    kind: bridge.EXTENSION_NOTIFICATION_KINDS.REMINDER,
                    items: [{ at, title: 'one', body: '' }, { at, title: 'two', body: '' }, { at: NaN, title: 'no time', body: '' }, { title: 'missing', body: '' }],
                    maxCount: 5
                });
                if (ext.alarms.size !== 1 || ext.store[REMINDER_KEY].items.length !== 1) throw new Error(`alarms: ${names(ext)}; stored: ${JSON.stringify(ext.store[REMINDER_KEY].items)}`);
            } finally { ext.restore(); }
        });

        const extensionReminderState = (customReminders) => ({
            customReminders: { enabled: true, browserNotifications: true, indefinite: true, frequencyValue: 30, frequencyUnit: 'minutes', ...customReminders },
            appState: { activeRoutineId: 'c1' },
            data: { routine: { c1: { tasks: [{ id: 't1', text: 'Water plants', remindersEnabled: true, completed: false }] } } }
        });

        await test('extension: the reminder series is handed to Chrome — every interval, up to the cap', async () => {
            const ext = installFakeExtension();
            try {
                const next = Date.now() + 10 * 60000;
                const { instance } = wireReminders({ state: extensionReminderState({ nextReminderTime: next }) });
                await instance.syncNativeReminderSeries();
                if (ext.alarms.size !== LIMITS.NATIVE_REMINDER_SCHEDULE_MAX) throw new Error(`${ext.alarms.size} alarms, expected ${LIMITS.NATIVE_REMINDER_SCHEDULE_MAX}`);
                const when = moments(ext);
                if (when[0] !== next) throw new Error('the first alarm should be the next reminder time');
                if (when[1] - next !== 30 * 60000) throw new Error('alarms should be one interval apart');
                const kept = ext.store[REMINDER_KEY];
                if (kept.tag !== SYSTEM_NOTIFICATIONS.TAG_REMINDER) throw new Error(`tag: ${kept.tag}`);
                if (!kept.items[0].title || !kept.items[0].body) throw new Error(`the worker needs words to post: ${JSON.stringify(kept.items[0])}`);
            } finally { ext.restore(); }
        });

        await test('extension: a capped round schedules only the reminders still owed', async () => {
            const ext = installFakeExtension();
            try {
                const { instance } = wireReminders({ state: extensionReminderState({ indefinite: false, repeatCount: 5, timesReminded: 3 }) });
                await instance.syncNativeReminderSeries();
                if (ext.alarms.size !== 2) throw new Error(`${ext.alarms.size} alarms, expected the 2 still owed`);
            } finally { ext.restore(); }
        });

        await test('extension: turning reminders or system notifications off clears what Chrome holds', async () => {
            const ext = installFakeExtension();
            try {
                for (const [why, off] of [['reminders off', { enabled: false }], ['system notifications off', { browserNotifications: false }]]) {
                    const state = extensionReminderState({});
                    const { instance } = wireReminders({ state });
                    await instance.syncNativeReminderSeries();
                    if (ext.alarms.size === 0) throw new Error(`${why}: fixture should have scheduled first`);
                    Object.assign(state.customReminders, off);
                    await instance.syncNativeReminderSeries();
                    if (ext.alarms.size !== 0 || REMINDER_KEY in ext.store) throw new Error(`${why}: ${ext.alarms.size} alarm(s) left`);
                }
            } finally { ext.restore(); }
        });

        await test('extension: stopReminders() clears the series Chrome holds', async () => {
            const ext = installFakeExtension();
            try {
                const { instance } = wireReminders({ state: extensionReminderState({}) });
                await instance.syncNativeReminderSeries();
                if (ext.alarms.size === 0) throw new Error('fixture should have scheduled first');
                instance.stopReminders();
                await waitForAsyncOperations();
                if (ext.alarms.size !== 0) throw new Error(`${ext.alarms.size} alarm(s) survived stopReminders()`);
            } finally { ext.restore(); }
        });

        await test('extension: a reminder that comes due is posted by Chrome\'s alarm only — the page does not post it again', async () => {
            // On the web the page posts the system notification itself. In the
            // extension the alarm for this same moment posts it, so a second
            // one from the page would show every reminder twice while the side
            // panel is open. Run the same send both ways to prove the check can
            // see a post at all.
            const posted = [];
            const RealNotification = window.Notification;
            window.Notification = class {
                static get permission() { return 'granted'; }
                constructor(title) { posted.push(title); }
                close() {}
            };
            const container = navigator.serviceWorker;
            if (container) container.getRegistration = async () => ({ showNotification: async (title) => { posted.push(title); } });
            const send = async () => {
                const { instance } = wireReminders({ state: extensionReminderState({ nextReminderTime: Date.now() - 1000 }) });
                await instance.sendReminderNotificationIfNeeded();
                await waitForAsyncOperations();
                return instance;
            };
            let ext = null;
            try {
                (await send()).stopReminders();
                if (posted.length !== 1) throw new Error(`control: on the web the page should post once, posted ${posted.length}`);
                posted.length = 0;
                ext = installFakeExtension();
                const instance = await send();
                if (posted.length !== 0) throw new Error(`the page posted ${posted.length} notification(s) in the extension`);
                if (ext.alarms.size === 0) throw new Error('the next reminders should be scheduled with Chrome after a send');
                instance.stopReminders();
                await waitForAsyncOperations();
            } finally {
                if (ext) ext.restore();
                if (container) delete container.getRegistration;
                window.Notification = RealNotification;
            }
        });

        // === POSTING A SYSTEM NOTIFICATION FROM THE PAGE (WEB, DESKTOP) ===
        resultsDiv.innerHTML += '<h4>🔔 A system notification posted from the page must alert every time</h4>';

        // Posting over a notification with the same tag only swaps its text:
        // no banner, no sound. Reminders use one tag, so every reminder after
        // the first arrived silently while the first sat in the notification
        // centre (measured on macOS, Dec 2026).
        async function withFakeNotifications({ showing = [], registration = true }, run) {
            const { postSystemNotification } = await import(`../modules/utils/systemNotifications.js?v=${window.testCacheBuster || Date.now()}`);
            const log = { shown: [], closed: [], constructed: [] };
            const open = showing.map((n) => ({ ...n, close() { log.closed.push(n.title); } }));
            const container = navigator.serviceWorker;
            const RealNotification = window.Notification;
            window.Notification = class {
                static get permission() { return 'granted'; }
                constructor(title, options) { this.title = title; log.constructed.push({ title, options }); }
                close() { log.closed.push(this.title); }
            };
            if (container) {
                container.getRegistration = async () => (registration ? {
                    getNotifications: async ({ tag }) => open.filter((n) => n.tag === tag),
                    showNotification: async (title, options) => { log.shown.push({ title, options }); }
                } : undefined);
            }
            try { await run(postSystemNotification, log); }
            finally {
                if (container) delete container.getRegistration;
                window.Notification = RealNotification;
            }
        }

        await test('REGRESSION: a notice of the same kind still showing is cleared first, so the new one alerts', async () => {
            const old = { title: 'earlier reminder', tag: 'minicycle-reminder', timestamp: Date.now() - 30 * 60000 };
            const other = { title: 'a due-date notice', tag: 'minicycle-due-date', timestamp: Date.now() - 60000 };
            await withFakeNotifications({ showing: [old, other] }, async (post, log) => {
                const posted = await post({ title: 'miniCycle Reminder', body: '~ Water plants', tag: 'minicycle-reminder' });
                if (posted !== true) throw new Error('should report that it posted');
                if (log.closed.join() !== 'earlier reminder') throw new Error(`closed: ${JSON.stringify(log.closed)} (only the earlier reminder should go)`);
                const sent = log.shown[0];
                if (!sent || sent.title !== 'miniCycle Reminder' || sent.options.body !== '~ Water plants') throw new Error(`shown: ${JSON.stringify(log.shown)}`);
                if (sent.options.tag !== 'minicycle-reminder' || sent.options.renotify !== true || !sent.options.icon) throw new Error(`options: ${JSON.stringify(sent.options)}`);
            });
        });

        await test('two tabs open: the tab that comes second leaves the first tab\'s notice alone (one alert, not two)', async () => {
            const justPosted = { title: 'from the other tab', tag: 'minicycle-reminder', timestamp: Date.now() - 200 };
            await withFakeNotifications({ showing: [justPosted] }, async (post, log) => {
                const posted = await post({ title: 'miniCycle Reminder', body: '', tag: 'minicycle-reminder' });
                if (posted !== false) throw new Error('should report that another tab had just posted');
                if (log.shown.length !== 0 || log.closed.length !== 0) throw new Error(`shown ${log.shown.length}, closed ${log.closed.length}`);
            });
        });

        await test('with no service worker the page posts it itself, closing the one it posted before', async () => {
            await withFakeNotifications({ registration: false }, async (post, log) => {
                await post({ title: 'first', body: 'a', tag: 'test-fallback-tag' });
                await post({ title: 'second', body: 'b', tag: 'test-fallback-tag' });
                if (log.constructed.length !== 2) throw new Error(`${log.constructed.length} constructed`);
                if (log.closed.join() !== 'first') throw new Error(`closed: ${JSON.stringify(log.closed)}`);
                if (log.constructed[1].options.tag !== 'test-fallback-tag' || log.constructed[1].options.renotify !== true) throw new Error(`options: ${JSON.stringify(log.constructed[1].options)}`);
            });
        });

        // === PER-TASK REMINDER NOTIFICATION HONESTY ===
        resultsDiv.innerHTML += '<h4>🔔 Per-task reminder: the notification must match what will happen</h4>';

        // The 🔔 task button is reachable while the GLOBAL "Enable Reminders"
        // switch is off, because updateReminderButtons() deliberately stopped
        // gating its visibility on the global setting (it is controlled by
        // taskOptionButtons customization). startReminders() then returns
        // immediately on `!customReminders.enabled`, so nothing fires.
        //
        // Before Oct 2026 the handler said "Reminder enabled: Every 1 hours"
        // regardless — interpolating the stored frequency out of the very object
        // whose enabled:false made it inert, i.e. promising a specific schedule
        // that could never arrive. Reported by a user, not caught by a test.
        //
        // Since Oct 2026 turning a bell ON switches the global setting on
        // instead (like a first due date switches due-date notices on), so the
        // message names a schedule that is really running.
        function wireTaskReminder({ globalEnabled, freq = 1, unit = 'hours', extra = {} }) {
            const state = {
                customReminders: { enabled: globalEnabled, frequencyValue: freq, frequencyUnit: unit, ...extra },
                appState: { activeRoutineId: 'r1' },
                data: { routine: { r1: { id: 'r1', title: 'R', tasks: [{ id: 't1', text: 'task', remindersEnabled: false }] } } },
                settings: {}
            };
            const notifications = [];
            setRemindersDependencies({
                AppGlobalState: {},
                AppState: { isReady: () => true, get: () => state, update: async (fn) => fn(state) },
                appInit: null,
                showNotification: (msg, type) => { notifications.push({ msg: String(msg), type }); return null; },
                updateUndoRedoButtons: () => {}
            });
            // safeAddEventListener is a CONSTRUCTOR dep (_constructorDeps), not a
            // module-level DI dep — passing it to setRemindersDependencies leaves
            // this.deps.safeAddEventListener undefined and the handler never binds.
            const instance = new MiniCycleReminders({
                safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn)
            });
            const button = document.createElement('button');
            instance.setupReminderButtonHandler(button, { assignedTaskId: 't1' });
            return { instance, button, notifications, state };
        }

        await test('global reminders OFF: turning a bell on switches reminders on, with a live schedule', async () => {
            const before = Date.now();
            const { button, notifications, state } = wireTaskReminder({ globalEnabled: false, freq: 1, unit: 'hours' });
            await button._reminderClickHandler();
            const r = state.customReminders;
            if (r.enabled !== true) throw new Error('the global switch should now be on');
            if (r.frequencyValue !== 1 || r.frequencyUnit !== 'hours') {
                throw new Error(`the saved schedule must be kept: ${JSON.stringify(r)}`);
            }
            if (!(r.nextReminderTime >= before + 60 * 60 * 1000 - 1000) || r.timesReminded !== 0) {
                throw new Error(`the timer should start like the main switch starts it: ${JSON.stringify(r)}`);
            }
            const n = notifications[notifications.length - 1];
            if (!n) throw new Error('no notification was shown at all');
            if (!/reminders turned on/i.test(n.msg) || !/1/.test(n.msg)) {
                throw new Error(`should say reminders were turned on and name the schedule: ${JSON.stringify(n.msg)}`);
            }
            if (n.type !== 'success') throw new Error(`expected success, got ${n.type}`);
        });

        await test('global reminders OFF: a schedule that could never fire is repaired, a real cap is kept', async () => {
            // New data is created with indefinite:false + repeatCount:0, which the
            // reminder loop reads as "already sent all 0" and stops at once.
            const fresh = wireTaskReminder({ globalEnabled: false, freq: 0, unit: 'minutes', extra: { indefinite: false, repeatCount: 0 } });
            await fresh.button._reminderClickHandler();
            const a = fresh.state.customReminders;
            if (a.indefinite !== true) throw new Error(`"repeat 0 times" should become indefinite: ${JSON.stringify(a)}`);
            if (!(a.frequencyValue > 0)) throw new Error(`a 0 frequency should take the default: ${JSON.stringify(a)}`);

            const capped = wireTaskReminder({ globalEnabled: false, freq: 2, unit: 'hours', extra: { indefinite: false, repeatCount: 3 } });
            await capped.button._reminderClickHandler();
            const b = capped.state.customReminders;
            if (b.indefinite !== false || b.repeatCount !== 3) throw new Error(`a user's repeat cap must be kept: ${JSON.stringify(b)}`);
        });

        // REGRESSION (Dec 2026): the stored unit key (always plural) was written
        // as is, so a 1-minute schedule read "Every 1 minutes".
        await test('the bell\'s notice words the unit for its number: 1 minute, 2 hours, 1 day', async () => {
            for (const [freq, unit, word] of [[1, 'minutes', /Every 1 minute(?!s)/], [2, 'hours', /Every 2 hours/], [1, 'days', /Every 1 day(?!s)/]]) {
                const { button, notifications } = wireTaskReminder({ globalEnabled: true, freq, unit });
                await button._reminderClickHandler();
                const n = notifications[notifications.length - 1];
                if (!n || !word.test(n.msg)) throw new Error(`${freq} ${unit}: expected ${word}, got ${JSON.stringify(n && n.msg)}`);
            }
        });

        await test('turning a bell OFF leaves the global switch alone', async () => {
            const { button, state } = wireTaskReminder({ globalEnabled: true });
            state.data.routine.r1.tasks[0].remindersEnabled = true;
            await button._reminderClickHandler();
            if (state.data.routine.r1.tasks[0].remindersEnabled !== false) throw new Error('fixture: the bell should be off now');
            if (state.customReminders.enabled !== true) throw new Error('other tasks may still have their bell on; the global switch must stay on');
        });

        await test('global reminders OFF: the task flag is still saved, so it works once the switch is on', async () => {
            const { button, state } = wireTaskReminder({ globalEnabled: false });
            await button._reminderClickHandler();
            const task = state.data.routine.r1.tasks[0];
            if (task.remindersEnabled !== true) {
                throw new Error('the per-task intent must still persist — turning the global switch on later should just work');
            }
        });

        await test('global reminders ON: still reports the real schedule', async () => {
            const { button, notifications } = wireTaskReminder({ globalEnabled: true, freq: 2, unit: 'hours' });
            await button._reminderClickHandler();
            const n = notifications[notifications.length - 1];
            if (!n) throw new Error('no notification was shown');
            if (!/reminder enabled/i.test(n.msg)) {
                throw new Error(`should confirm the reminder is enabled, got: ${JSON.stringify(n.msg)}`);
            }
            if (!/2/.test(n.msg)) {
                throw new Error(`should name the configured frequency, got: ${JSON.stringify(n.msg)}`);
            }
            if (n.type !== 'success') {
                throw new Error(`expected a success notification, got type=${n.type}`);
            }
        });

        // === THE NOTIFICATIONS SWITCH NAMES WHAT ELSE IT COVERS ===
        // A plugin that posts system notifications (Task Timer's Timer at 0:00)
        // follows this switch, so while it is added the window says so.
        resultsDiv.innerHTML += '<h4>🔔 The notifications switch and the Task Timer</h4>';

        await test('the line under the notifications switch shows while Task Timer is added, and only then', async () => {
            const note = document.createElement('p');
            note.id = 'reminders-timer-note';
            note.hidden = true;
            document.body.appendChild(note);
            let added = false;
            const controller = {
                listPlugins: () => [
                    { id: 'taskTimer', added, systemNoticeNoteKey: 'reminders.timerNote' },
                    { id: 'other', added: true, systemNoticeNoteKey: null }
                ]
            };
            try {
                const state = { appState: { activeRoutineId: 'r1' }, data: { routine: {} }, customReminders: {} };
                setRemindersDependencies({
                    AppState: { isReady: () => true, get: () => state },
                    showNotification: () => {},
                    pluginController: () => controller
                });
                const instance = new MiniCycleReminders();
                instance.syncPluginNoticeNote();
                if (!note.hidden) throw new Error('shown with Task Timer not added');
                added = true;
                instance.syncPluginNoticeNote();
                if (note.hidden) throw new Error('hidden with Task Timer added');
                if (note.textContent !== getLabel('reminders.timerNote')) throw new Error(`reads "${note.textContent}"`);
            } finally {
                note.remove();
            }
        });

        // Dec 2026: "Enable Due Date Notifications" read as a notification
        // setting only; the button it adds was said only in the folded note.
        await test('the line under the due-date switch says it adds the due-date button, in the theme\'s word', async () => {
            const note = document.createElement('p');
            note.id = 'due-dates-button-note';
            document.body.appendChild(note);
            try {
                const state = { appState: { activeRoutineId: 'r1' }, data: { routine: {} }, customReminders: {} };
                setRemindersDependencies({
                    AppState: { isReady: () => true, get: () => state },
                    showNotification: () => {}
                });
                new MiniCycleReminders().syncDueDatesButtonNote();
                const expected = getLabel('reminders.dueDatesButtonNote');
                if (!expected || /\{/.test(expected)) throw new Error(`label did not resolve: "${expected}"`);
                if (note.textContent !== expected) throw new Error(`reads "${note.textContent}"`);
                if (!/due-date button/.test(note.textContent)) throw new Error('should name the due-date button');
                if (/due-date button/.test(getLabel('reminders.dueDatesNote'))) throw new Error('the folded note should not say it a second time');
            } finally {
                note.remove();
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

        return { passed: passed.count, total: total.count };

    } catch (error) {
        console.error('❌ Test suite error:', error);
        resultsDiv.innerHTML += `<div class="result fail">❌ Test suite error: ${error.message}</div>`;
        resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (test suite error)</h3>`;
        
    // 🔓 RESTORE original localStorage data (only when running individually)
    restoreOriginalData();

return { passed: passed.count, total: total.count };
    }
}
