/**
 * dailyResetManager Tests
 *
 * Covers the catch-up + idempotency logic for the per-routine
 * "Auto-uncheck Daily" feature. The fire path must be:
 *   - Atomic (single AppState.update producer)
 *   - Idempotent within a calendar day (lastResetDate guard)
 *   - Local-timezone correct (YYYY-MM-DD vs UTC)
 *   - Multi-routine (iterates ALL cycles, not just active)
 *   - Silent in state for inactive cycles (pendingNotification deferred)
 *   - Immediate notification + DOM uncheck for the active cycle
 */

import {
    setupTestEnvironment,
    createProtectedTest
} from './testHelpers.js';

const cacheBuster = `?v=${Date.now()}`;

export async function runDailyResetManagerTests(resultsDiv) {
    resultsDiv.innerHTML = '<h2>dailyResetManager Tests</h2><h3>Setting up mocks...</h3>';

    await setupTestEnvironment();

    const {
        DailyResetManager,
        setDailyResetManagerDependencies,
        __test__
    } = await import(`../modules/task/dailyResetManager.js${cacheBuster}`);

    const { todayLocal, localTimeToday, formatDisplayTime, formatTimeInput, readSettings } = __test__;

    const { getLabel } = await import(`../modules/labels/labelResolver.js${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>dailyResetManager Tests</h2><h3>Running tests...</h3>';

    const passed = { count: 0 };
    const total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // =========================================================
    // Helper to build a fresh manager with a controllable mock state
    // =========================================================
    function makeMockState({ activeRoutineId = 'morning', cycles = {} } = {}) {
        return {
            data: { routine: cycles },
            appState: { activeRoutineId },
            settings: {},
            metadata: { version: '2.5' }
        };
    }

    /**
     * Run `fn` with the clock frozen at a fixed LOCAL time on a fixed date.
     *
     * The manager reads real wall-clock time (no injectable clock), so the
     * "trigger time is in the future" and "has already passed" cases were
     * whichever the current hour happened to make them. The future-time test
     * papered over it by RETURNING early between 23:58 and midnight — which
     * counts as a pass while asserting nothing, and test:meta cannot see a
     * conditional early return.
     *
     * Freezing at midday makes 23:59 unambiguously future and 00:00
     * unambiguously past, in every timezone and at every hour of the day.
     */
    async function withFrozenClock(hour, minute, fn) {
        const RealDate = Date;
        const frozen = new RealDate(2026, 5, 15, hour, minute, 0, 0);   // 15 Jun 2026, local
        globalThis.Date = class extends RealDate {
            constructor(...args) {
                if (args.length === 0) super(frozen.getTime());
                else super(...args);
            }
            static now() { return frozen.getTime(); }
        };
        globalThis.Date.parse = RealDate.parse;
        globalThis.Date.UTC = RealDate.UTC;
        try { return await fn(); } finally { globalThis.Date = RealDate; }
    }

    function makeManager({ state, onUpdate = null, onNotify = null, onGetById = null } = {}) {
        let internalState = state || makeMockState();
        const updates = [];
        const notifications = [];

        setDailyResetManagerDependencies({
            AppState: {
                get: () => internalState,
                update: (fn, immediate) => {
                    fn(internalState);
                    updates.push({ immediate });
                    onUpdate?.(internalState);
                },
                subscribe: () => {},
                unsubscribe: () => {}
            },
            showNotification: (msg, type, dur, opts) => {
                notifications.push({ msg, type, dur, opts });
                onNotify?.({ msg, type });
            },
            getElementById: onGetById || (() => null),
            getBody: () => document.body
        });

        const m = new DailyResetManager();
        return { manager: m, getState: () => internalState, updates, notifications };
    }

    // =========================================================
    // ⏱️ ADAPTIVE TICK RATE
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">⏱️ Adaptive Tick Rate</h4>';

    // Mirrors recurringWatcher's active/idle switch. The point is NOT correctness —
    // init() and the visibilitychange handler both run the same idempotent
    // catch-up check, so the tick can never be the thing that makes or breaks a
    // reset. The point is not waking every 30s forever for a feature nobody has
    // turned on. These tests therefore assert the RATE, and separately assert that
    // the slow rate never costs a reset.
    const INTERVALS_MOD = await import(`../modules/core/constants.js${cacheBuster}`);
    const { INTERVALS } = INTERVALS_MOD;

    /** Run fn with setInterval captured, returning every (delay) it was given. */
    function withCapturedIntervals(fn) {
        const realSet = globalThis.setInterval;
        const realClear = globalThis.clearInterval;
        const delays = [];
        let nextId = 1;
        globalThis.setInterval = (_cb, delay) => { delays.push(delay); return nextId++; };
        globalThis.clearInterval = () => {};
        try { return { result: fn(), delays }; }
        finally { globalThis.setInterval = realSet; globalThis.clearInterval = realClear; }
    }

    const enabledCycle = (over = {}) => ({
        title: 'Morning', tasks: [],
        autoUncheckDaily: { enabled: true, hour: 6, minute: 0, lastResetDate: null, pendingNotification: false, ...over }
    });
    const disabledCycle = () => ({
        title: 'Evening', tasks: [],
        autoUncheckDaily: { enabled: false, hour: 6, minute: 0, lastResetDate: null, pendingNotification: false }
    });

    await test('ticks at the ACTIVE rate when a routine has it enabled', () => {
        const state = makeMockState({ cycles: { morning: enabledCycle() } });
        const { manager } = makeManager({ state });
        const { delays } = withCapturedIntervals(() => manager._startTicker());
        if (delays[0] !== INTERVALS.DAILY_RESET_TICK) {
            throw new Error(`expected ${INTERVALS.DAILY_RESET_TICK}, got ${delays[0]}`);
        }
        manager.destroy();
    });

    await test('ticks at the IDLE rate when NO routine has it enabled', () => {
        const state = makeMockState({ cycles: { evening: disabledCycle() } });
        const { manager } = makeManager({ state });
        const { delays } = withCapturedIntervals(() => manager._startTicker());
        if (delays[0] !== INTERVALS.DAILY_RESET_TICK_IDLE) {
            throw new Error(`expected the idle rate ${INTERVALS.DAILY_RESET_TICK_IDLE}, got ${delays[0]}`);
        }
        manager.destroy();
    });

    await test('one enabled routine among many is enough for the active rate', () => {
        const state = makeMockState({ cycles: { evening: disabledCycle(), morning: enabledCycle() } });
        const { manager } = makeManager({ state });
        const { delays } = withCapturedIntervals(() => manager._startTicker());
        if (delays[0] !== INTERVALS.DAILY_RESET_TICK) {
            throw new Error('any enabled routine must pull the whole watcher to the active rate');
        }
        manager.destroy();
    });

    await test('switching is idempotent — no churn when the target has not changed', () => {
        const state = makeMockState({ cycles: { morning: enabledCycle() } });
        const { manager } = makeManager({ state });
        const { delays } = withCapturedIntervals(() => {
            manager._startTicker();
            manager._switchInterval();
            manager._switchInterval();
        });
        if (delays.length !== 1) {
            throw new Error(`the interval should be created once, not ${delays.length} times`);
        }
        manager.destroy();
    });

    await test('enabling a routine returns an idle watcher to the active rate immediately', () => {
        // Without this, turning the feature on could wait up to the IDLE interval
        // (2h) before the first tick at the active rate.
        const state = makeMockState({ cycles: { morning: disabledCycle() } });
        const { manager } = makeManager({ state });
        const { delays } = withCapturedIntervals(() => {
            manager._startTicker();                    // idle
            manager.setEnabled('morning', true);       // must switch now
        });
        if (delays[0] !== INTERVALS.DAILY_RESET_TICK_IDLE) throw new Error('should have started idle');
        if (delays[1] !== INTERVALS.DAILY_RESET_TICK) {
            throw new Error(`enabling must switch to the active rate, got ${delays[1]}`);
        }
        manager.destroy();
    });

    await test('the idle rate never costs a reset — the check is still run on wake', async () => {
        // The load-bearing guarantee. A routine whose trigger passed while the
        // watcher sat idle must still reset the moment the check runs, because
        // checkAllRoutines() asks "have we passed today's trigger?", not "is it
        // exactly now?".
        await withFrozenClock(12, 0, async () => {
            const state = makeMockState({
                cycles: { morning: enabledCycle({ hour: 6, minute: 0, lastResetDate: null }) }
            });
            state.data.routine.morning.tasks = [{ id: 't1', completed: true }];
            const { manager } = makeManager({ state });
            await manager.checkAllRoutines();
            if (state.data.routine.morning.tasks[0].completed !== false) {
                throw new Error('a trigger passed hours ago must still fire on the next check');
            }
            manager.destroy();
        });
    });

    // =========================================================
    // 🧮 PURE HELPERS
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">🧮 Pure Helpers</h4>';

    await test('todayLocal returns YYYY-MM-DD', () => {
        const result = todayLocal(new Date(2026, 3, 24, 14, 30)); // April 24
        if (result !== '2026-04-24') throw new Error(`Got ${result}`);
    });

    await test('todayLocal pads single-digit month/day', () => {
        const result = todayLocal(new Date(2026, 0, 5));
        if (result !== '2026-01-05') throw new Error(`Got ${result}`);
    });

    await test('localTimeToday returns timestamp for HH:MM today', () => {
        const now = new Date(2026, 3, 24, 14, 30);
        const ts = localTimeToday(0, 0, now);
        const midnight = new Date(2026, 3, 24, 0, 0, 0, 0).getTime();
        if (ts !== midnight) throw new Error(`Expected ${midnight}, got ${ts}`);
    });

    // Time Format is read from <html data-time-format> (utils/timeFormat.js):
    // set it for one test, put the page back after.
    const withTimeFormat = (format, fn) => {
        const root = document.documentElement;
        const before = root.dataset.timeFormat;
        root.dataset.timeFormat = format;
        try { return fn(); } finally {
            if (before === undefined) delete root.dataset.timeFormat; else root.dataset.timeFormat = before;
        }
    };
    // Intl joins the time and AM/PM with a (narrow) no-break space.
    const plain = (text) => String(text).replace(/[\u00a0\u202f]/g, ' ');

    await test('formatDisplayTime, 12-hour: midnight 12:00 AM, noon 12:00 PM, 6:30 PM', () => withTimeFormat('12h', () => {
        for (const [h, m, want] of [[0, 0, '12:00 AM'], [12, 0, '12:00 PM'], [18, 30, '6:30 PM']]) {
            if (plain(formatDisplayTime(h, m)) !== want) throw new Error(`${h}:${m} → ${formatDisplayTime(h, m)}`);
        }
    }));

    await test('formatDisplayTime, 24-hour (Time Format): 00:00, 12:00, 18:30 — it always said AM/PM until Dec 2026', () => withTimeFormat('24h', () => {
        for (const [h, m, want] of [[0, 0, '00:00'], [12, 0, '12:00'], [18, 30, '18:30']]) {
            if (formatDisplayTime(h, m) !== want) throw new Error(`${h}:${m} → ${formatDisplayTime(h, m)}`);
        }
    }));

    await test('formatTimeInput pads to HH:MM', () => {
        if (formatTimeInput(6, 5) !== '06:05') throw new Error(formatTimeInput(6, 5));
        if (formatTimeInput(0, 0) !== '00:00') throw new Error(formatTimeInput(0, 0));
    });

    await test('readSettings returns safe defaults for missing field', () => {
        const s = readSettings({});
        if (s.enabled !== false || s.hour !== 0 || s.minute !== 0 || s.lastResetDate !== null || s.pendingNotification !== false) {
            throw new Error(`Defaults wrong: ${JSON.stringify(s)}`);
        }
    });

    await test('readSettings preserves valid settings', () => {
        const s = readSettings({ autoUncheckDaily: { enabled: true, hour: 6, minute: 30, lastResetDate: '2026-04-24', pendingNotification: true } });
        if (s.hour !== 6 || s.minute !== 30 || !s.enabled || s.lastResetDate !== '2026-04-24' || !s.pendingNotification) {
            throw new Error(JSON.stringify(s));
        }
    });

    // =========================================================
    // 🔁 CHECK / FIRE LOGIC
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔁 checkAllRoutines</h4>';

    await test('Disabled routine never fires', async () => {
        const cycles = {
            a: { tasks: [{ completed: true }, { completed: true }], autoUncheckDaily: { enabled: false, hour: 0, minute: 0 } }
        };
        const { manager, getState, updates } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        await manager.checkAllRoutines();
        if (updates.length !== 0) throw new Error('Should not have updated state');
        if (!getState().data.routine.a.tasks[0].completed) throw new Error('Task should remain checked');
    });

    await test('Enabled routine with future trigger time does not fire', async () => {
        const cycles = {
            a: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 23, minute: 59 } }
        };
        // Frozen at midday, so 23:59 is future no matter when this actually runs.
        await withFrozenClock(12, 0, async () => {
            const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
            await manager.checkAllRoutines();
            if (!getState().data.routine.a.tasks[0].completed) throw new Error('Should not have unchecked future-time routine');
        });
    });

    await test('Enabled routine fires when trigger time has passed today', async () => {
        const cycles = {
            a: { tasks: [{ completed: true }, { completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } }
        };
        // Frozen at midday so 00:00 has unambiguously passed — at exactly
        // midnight the trigger time is EQUAL to now, not past.
        await withFrozenClock(12, 0, async () => {
            const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
            await manager.checkAllRoutines();
            const cycle = getState().data.routine.a;
            if (cycle.tasks.some(t => t.completed)) throw new Error('All tasks should be unchecked');
            if (cycle.autoUncheckDaily.lastResetDate !== todayLocal()) throw new Error('lastResetDate not set');
        });
    });

    await test('Active cycle fire clears pendingNotification immediately', async () => {
        const cycles = { a: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } } };
        const { manager, getState, notifications } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        await manager.checkAllRoutines();
        if (getState().data.routine.a.autoUncheckDaily.pendingNotification !== false) {
            throw new Error('pendingNotification should be false for active cycle');
        }
        if (notifications.length !== 1) throw new Error('Should have shown one notification');
    });

    // Dec 2026 review: the scheduled uncheck left no History entry, so a
    // missed notice left no trace of what happened.
    await test('a scheduled uncheck is logged in each routine\'s own History, open or not, only when it unchecked something', async () => {
        const cycles = {
            a: { title: 'Morning', tasks: [{ completed: true }, { completed: true }, { completed: false }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } },
            b: { title: 'Evening', tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } },
            c: { title: 'Empty day', tasks: [{ completed: false }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } }
        };
        await withFrozenClock(12, 0, async () => {
            const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
            await manager.checkAllRoutines();
            const events = (id) => getState().data.routine[id].history?.events || [];
            const [a] = events('a');
            if (!a || a.type !== 'tasks_auto_unchecked' || a.details.uncheckedCount !== 2) throw new Error(`open routine: ${JSON.stringify(events('a'))}`);
            if (a.details.time !== __test__.formatDisplayTime(0, 0)) throw new Error(`time: ${a.details.time}`);
            if (a.details._eventLabel !== getLabel('history.tasksAutoUnchecked')) throw new Error('no title snapshotted');
            const [b] = events('b');
            if (!b || b.details.uncheckedCount !== 1) throw new Error(`a routine that is not open got no entry: ${JSON.stringify(events('b'))}`);
            if (events('c').length !== 0) throw new Error('logged a day on which nothing was unchecked');
        });
    });

    await test('the scheduled uncheck and its History entry are one system write (no Undo step)', async () => {
        const state = makeMockState({ cycles: { a: { title: 'Morning', tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } } }, activeRoutineId: 'a' });
        const writes = [];
        setDailyResetManagerDependencies({
            AppState: {
                get: () => state,
                update: (fn, immediate, options) => { fn(state); writes.push(options); },
                subscribe: () => {},
                unsubscribe: () => {}
            },
            showNotification: () => {},
            getElementById: () => null,
            getBody: () => document.body
        });
        await withFrozenClock(12, 0, async () => {
            await new DailyResetManager().checkAllRoutines();
        });
        if (writes.length !== 1) throw new Error(`${writes.length} writes`);
        if (writes[0]?.system !== true) throw new Error('not a system write');
        if ((state.data.routine.a.history?.events || []).length !== 1) throw new Error('no entry in the same write');
    });

    await test('an untitled routine is named "Untitled Routine" in the notice, never by its id', async () => {
        const cycles = { 'routine-17abc': { tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } } };
        await withFrozenClock(12, 0, async () => {
            const { manager, notifications } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'routine-17abc' }) });
            await manager.checkAllRoutines();
            const msg = notifications[0]?.msg || '';
            if (msg.includes('routine-17abc')) throw new Error(`"${msg}"`);
            if (!msg.includes(getLabel('routine.untitled'))) throw new Error(`"${msg}"`);
        });
    });

    await test('Inactive cycle fire defers pendingNotification', async () => {
        const cycles = {
            a: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } },
            b: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } }
        };
        const { manager, getState, notifications } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'b' }) });
        await manager.checkAllRoutines();
        // a is inactive — pending should be true; b is active — pending should be false
        if (getState().data.routine.a.autoUncheckDaily.pendingNotification !== true) {
            throw new Error('Inactive cycle pendingNotification should be true');
        }
        if (getState().data.routine.b.autoUncheckDaily.pendingNotification !== false) {
            throw new Error('Active cycle pendingNotification should be false');
        }
        // Only one notification (for active cycle b)
        if (notifications.length !== 1) throw new Error(`Expected 1 notification, got ${notifications.length}`);
    });

    await test('Same-day re-check does not fire again (idempotent)', async () => {
        const cycles = {
            a: { tasks: [{ completed: false }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0, lastResetDate: todayLocal() } }
        };
        const { manager, updates } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        await manager.checkAllRoutines();
        if (updates.length !== 0) throw new Error('Should not fire if already fired today');
    });

    await test('Multi-routine: only due routines fire', async () => {
        const today = todayLocal();
        const cycles = {
            a: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } },
            b: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: true, hour: 0, minute: 0, lastResetDate: today } },
            c: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: false, hour: 0, minute: 0 } }
        };
        const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        await manager.checkAllRoutines();
        if (getState().data.routine.a.tasks[0].completed) throw new Error('a should fire');
        if (!getState().data.routine.b.tasks[0].completed) throw new Error('b already fired today, should be unchanged');
        if (!getState().data.routine.c.tasks[0].completed) throw new Error('c is disabled, should be unchanged');
    });

    // =========================================================
    // 👀 VIEW-TIME NOTIFICATION
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">👀 showPendingNotificationIfAny</h4>';

    await test('Shows toast and clears flag when pending', () => {
        const cycles = {
            a: { tasks: [], autoUncheckDaily: { enabled: true, hour: 6, minute: 0, pendingNotification: true } }
        };
        const { manager, getState, notifications } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.showPendingNotificationIfAny('a');
        if (notifications.length !== 1) throw new Error('Expected one notification');
        if (getState().data.routine.a.autoUncheckDaily.pendingNotification !== false) throw new Error('Flag not cleared');
    });

    await test('Silent when no pending notification', () => {
        const cycles = {
            a: { tasks: [], autoUncheckDaily: { enabled: true, hour: 6, minute: 0, pendingNotification: false } }
        };
        const { manager, notifications } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.showPendingNotificationIfAny('a');
        if (notifications.length !== 0) throw new Error('Should not notify');
    });

    // =========================================================
    // 🎛️ USER ACTIONS
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">🎛️ setEnabled / setTime</h4>';

    await test('setEnabled(true) sets state and shows enabled notification', () => {
        const cycles = { a: { tasks: [], autoUncheckDaily: undefined } };
        const { manager, getState, notifications } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.setEnabled('a', true);
        if (!getState().data.routine.a.autoUncheckDaily.enabled) throw new Error('enabled should be true');
        if (notifications.length !== 1) throw new Error(`Expected exactly one (enabled) notification, got ${notifications.length}`);
    });

    await test('setEnabled(true) with already-passed trigger does NOT uncheck tasks (first fire waits for next occurrence)', async () => {
        // Fresh list, default 12:00 AM trigger — always in the past at enable time.
        const cycles = { a: { tasks: [{ completed: true }, { completed: false }], autoUncheckDaily: undefined } };
        const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.setEnabled('a', true);
        const s = getState().data.routine.a;
        if (!s.tasks[0].completed) throw new Error('Completed task was unchecked immediately on enable');
        if (s.autoUncheckDaily.lastResetDate !== todayLocal()) {
            throw new Error('lastResetDate should be stamped today so the first fire is tomorrow');
        }
        // And a follow-up check must not fire either (idempotency guard holds)
        await manager.checkAllRoutines();
        if (!getState().data.routine.a.tasks[0].completed) throw new Error('Follow-up check unchecked tasks same-day');
    });

    await test('setEnabled(true) with still-upcoming trigger leaves lastResetDate null (fires later today)', () => {
        // Skip in the last minute of the day where 23:59 is no longer "upcoming"
        const now = new Date();
        if (now.getHours() === 23 && now.getMinutes() >= 59) return;
        const cycles = { a: { tasks: [{ completed: true }], autoUncheckDaily: { enabled: false, hour: 23, minute: 59, lastResetDate: null, pendingNotification: false } } };
        const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.setEnabled('a', true);
        const s = getState().data.routine.a.autoUncheckDaily;
        if (s.lastResetDate !== null) throw new Error('lastResetDate should stay null so today\'s upcoming trigger still fires');
        if (!getState().data.routine.a.tasks[0].completed) throw new Error('Tasks should not be unchecked before the trigger time');
    });

    await test('setEnabled(false) shows disabled notification and stops firing', () => {
        const cycles = { a: { tasks: [], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } } };
        const { manager, getState, notifications } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.setEnabled('a', false);
        if (getState().data.routine.a.autoUncheckDaily.enabled !== false) throw new Error('enabled should be false');
        if (notifications.length !== 1) throw new Error('Expected one notification');
    });

    await test('setTime clamps invalid input', () => {
        const cycles = { a: { tasks: [], autoUncheckDaily: { enabled: true, hour: 0, minute: 0 } } };
        const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.setTime('a', 99, -5);
        const s = getState().data.routine.a.autoUncheckDaily;
        if (s.hour !== 23 || s.minute !== 0) throw new Error(`Got hour=${s.hour}, min=${s.minute}`);
    });

    await test('setTime to future time clears lastResetDate', () => {
        // Set lastResetDate to today, then change time to 23:59 (future)
        const cycles = {
            a: {
                tasks: [],
                autoUncheckDaily: { enabled: true, hour: 0, minute: 0, lastResetDate: todayLocal() }
            }
        };
        const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        manager.setTime('a', 23, 59);
        // Skip if it's already past 23:59
        const now = new Date();
        if (now.getHours() === 23 && now.getMinutes() >= 59) return;
        if (getState().data.routine.a.autoUncheckDaily.lastResetDate !== null) {
            throw new Error('lastResetDate should be cleared when new time is in the future');
        }
    });

    // =========================================================
    // 🛡️ DEFENSIVE
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">🛡️ Defensive</h4>';

    await test('checkAllRoutines tolerates empty state', async () => {
        const { manager } = makeManager({ state: { data: null, appState: {}, settings: {}, metadata: {} } });
        // Should not throw
        await manager.checkAllRoutines();
    });

    await test('Routine without autoUncheckDaily field is ignored', async () => {
        const cycles = { a: { tasks: [{ completed: true }] } };
        const { manager, getState } = makeManager({ state: makeMockState({ cycles, activeRoutineId: 'a' }) });
        await manager.checkAllRoutines();
        if (!getState().data.routine.a.tasks[0].completed) throw new Error('Should not have unchecked');
    });

    // =========================================================
    // ♿ DOM FALLBACK — accessible name must track the checkbox
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">♿ DOM Fallback</h4>';

    /**
     * Build a task list holding one completed, overdue row and return the pieces.
     * The row carries a deliberately STALE aria-label saying "Completed" so a
     * fallback that only flips `checked` leaves an announcement contradicting
     * the control it describes.
     */
    function makeStaleTaskList({ recurring = false } = {}) {
        const list = document.createElement('ul');
        list.id = 'taskList-a11y-probe';
        const row = document.createElement('li');
        row.className = recurring ? 'task overdue-task recurring' : 'task overdue-task';
        row.setAttribute('aria-label', 'Water the plants, Completed');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = true;
        const text = document.createElement('span');
        text.className = 'task-text';
        text.textContent = 'Water the plants';
        row.append(checkbox, text);
        list.appendChild(row);
        return { list, row, checkbox };
    }

    await test('DOM fallback rewrites aria-label, not just the checkbox', async () => {
        const { list, row, checkbox } = makeStaleTaskList();
        // No loadMiniCycle dep -> the fallback branch is the one under test.
        const { manager } = makeManager({
            state: makeMockState(),
            onGetById: (id) => (id === 'taskList' ? list : null)
        });

        manager._refreshActiveCycleUI();

        if (checkbox.checked) throw new Error('Checkbox should have been unchecked');
        if (row.classList.contains('overdue-task')) throw new Error('Overdue class should have been cleared');

        const label = row.getAttribute('aria-label');
        if (label === 'Water the plants, Completed') {
            throw new Error('aria-label still announces "Completed" on an unchecked row');
        }
        const expected = getLabel('action.taskItemLabel', {
            vars: { name: 'Water the plants', status: getLabel('nav.notCompleted') }
        });
        if (label !== expected) throw new Error(`Got "${label}", expected "${expected}"`);
    });

    await test('DOM fallback keeps the recurring variant of the label', async () => {
        const { list, row } = makeStaleTaskList({ recurring: true });
        const { manager } = makeManager({
            state: makeMockState(),
            onGetById: (id) => (id === 'taskList' ? list : null)
        });

        manager._refreshActiveCycleUI();

        const expected = getLabel('action.taskItemRecurring', {
            vars: { name: 'Water the plants', status: getLabel('nav.notCompleted') }
        });
        const label = row.getAttribute('aria-label');
        if (label !== expected) throw new Error(`Got "${label}", expected "${expected}"`);
    });

    // =========================================================
    // TIME PICKER: the field's accessible name
    // =========================================================
    // The title is 'Auto-uncheck time for "{name}"'. Written into the markup as
    // aria-label="…", its first quotation mark ended the attribute: the field
    // was announced as "Auto-uncheck time for" and each word of the routine's
    // name became an attribute of its own (Jan 2027).
    await test('Time picker names its field with the whole title, quotes and all', async () => {
        const title = 'Clear on Reset "QA" <test> & more';
        const { manager } = makeManager({
            state: makeMockState({ cycles: { morning: { id: 'morning', title, tasks: [] } } })
        });
        manager.openTimePickerModal('morning');
        const dialog = document.querySelector('dialog.miniCycle-prompt-dialog[open]');
        try {
            if (!dialog) throw new Error('time picker did not open');
            const input = dialog.querySelector('.auto-uncheck-time-input');
            const expected = getLabel('modal.autoUncheckTimeTitle', { vars: { name: title } });
            if (input.getAttribute('aria-label') !== expected) {
                throw new Error(`field is named "${input.getAttribute('aria-label')}", expected "${expected}"`);
            }
            const stray = [...input.attributes].map(a => a.name)
                .filter(n => !['type', 'class', 'value', 'aria-label', 'id', 'hidden', 'tabindex', 'aria-hidden', 'style'].includes(n));
            if (stray.length) throw new Error(`stray attributes on the field: ${stray.join(', ')}`);
            const heading = dialog.querySelector('.miniCycle-prompt-title').textContent.trim();
            if (heading !== expected) throw new Error(`heading reads "${heading}", expected "${expected}"`);
        } finally {
            dialog?.querySelector('.miniCycle-btn-cancel')?.click();
        }
        if (document.querySelector('dialog.miniCycle-prompt-dialog')) throw new Error('time picker was not removed on Cancel');
    });

    // =========================================================
    // RESULTS
    // =========================================================
    const percentage = total.count ? Math.round((passed.count / total.count) * 100) : 0;
    const summary = `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    resultsDiv.innerHTML = resultsDiv.innerHTML.replace(/<h3>Running tests\.\.\.<\/h3>/, summary);
    return { passed: passed.count, total: total.count };
}
