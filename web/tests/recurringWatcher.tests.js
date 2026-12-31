/**
 * RecurringWatcher Tests
 * Tests for modules/recurring/recurringWatcher.js
 *
 * The watcher periodically spawns recurring tasks from templates that are due,
 * catches up on missed occurrences, enforces a per-cycle task limit, and tracks
 * finite repeat counts (occurrenceCount vs settings.count). All external effects
 * are injected (AppState, updateAppState, now, calculateNextOccurrence,
 * shouldRecreateRecurringTask, setInterval/clearInterval, isEnabled), so these
 * tests drive real behavior without the live app or timers.
 *
 * Isolation: resetWatcherState() is called before each test that touches the
 * setup/interval singleton state.
 */
import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runRecurringWatcherTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/recurring/recurringWatcher.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>RecurringWatcher Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    const eq = (a, b, label) => { if (a !== b) throw new Error(`${label}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

    const NOW = 1_000_000_000; // fixed clock for determinism

    // In-memory AppState
    function makeAppState(initial) {
        let state = initial;
        return {
            get: () => state,
            update: async (producer) => { producer(state); return state; },
            isReady: () => true
        };
    }

    // Build deps; override per test. updateAppState routes to AppState.update.
    function makeDeps(over = {}) {
        const deps = {
            appInit: { waitForCore: async () => {} },
            isEnabled: () => true,
            now: () => NOW,
            calculateNextOccurrence: () => NOW + 60000, // 1 min later
            shouldRecreateRecurringTask: () => true,    // pattern always matches (slow path)
            showNotification: () => {},
            refreshUIFromState: null,
            setInterval: (fn, ms) => ({ fn, ms, _id: Symbol('iv') }),
            clearInterval: () => {},
            AppState: over.AppState || makeAppState(null)
        };
        deps.updateAppState = async (producer) => deps.AppState.update(producer, true);
        Object.assign(deps, over);
        return deps;
    }

    function cycleState(templates = {}, tasks = []) {
        return makeAppState({
            appState: { activeRoutineId: 'c1' },
            data: { routine: { c1: { tasks, recurringTemplates: templates } } }
        });
    }

    // A due template (nextScheduledOccurrence in the past relative to NOW).
    function dueTemplate(id, extra = {}) {
        return {
            id,
            text: 'T-' + id,
            nextScheduledOccurrence: NOW - 1000,
            occurrenceCount: 0,
            recurringSettings: { frequency: 'daily', indefinitely: true },
            ...extra
        };
    }

    // ── Module loading (kept) ─────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('Module loads without error', () => { if (!mod) throw new Error('Module is falsy'); });

    await test('exports the expected functions', () => {
        ['setRecurringWatcherDependencies', 'restartRecurringWatcher', 'catchUpMissedRecurringTasks',
         'watchRecurringTasks', 'setupRecurringWatcher', 'isWatcherInitialized', 'resetWatcherState']
            .forEach(fn => { if (typeof mod[fn] !== 'function') throw new Error('missing ' + fn); });
    });

    await test('isWatcherInitialized returns a boolean', () => {
        mod.resetWatcherState();
        if (typeof mod.isWatcherInitialized() !== 'boolean') throw new Error('not boolean');
    });

    // ── Feature-flag / guard paths ────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">🛑 Guards</h4>';

    await test('catchUp returns zeros when feature disabled', async () => {
        mod.setRecurringWatcherDependencies(makeDeps({ isEnabled: () => false }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'added'); eq(r.updated, 0, 'updated');
    });

    await test('catchUp returns zeros when AppState.get is unavailable', async () => {
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: { /* no get */ } }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'added');
    });

    await test('catchUp returns zeros when no active cycle', async () => {
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: makeAppState({ appState: {}, data: { routine: {} } }) }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'added');
    });

    await test('catchUp returns zeros when no templates exist', async () => {
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: cycleState({}, []) }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'added'); eq(r.updated, 0, 'updated');
    });

    await test('watchRecurringTasks is a no-op (no throw) when feature disabled', async () => {
        mod.setRecurringWatcherDependencies(makeDeps({ isEnabled: () => false }));
        await mod.watchRecurringTasks(); // must not throw
    });

    // ── Catch-up spawning ─────────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">⏰ Catch-up Spawning</h4>';

    await test('catchUp adds a task for a due template and increments occurrenceCount', async () => {
        const as = cycleState({ t1: dueTemplate('t1') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 1, 'added one');
        const cyc = as.get().data.routine.c1;
        eq(cyc.tasks.length, 1, 'task pushed');
        eq(cyc.tasks[0].id, 't1', 'task id');
        eq(cyc.tasks[0].autoClear.cycle, true, 'recreated instance clears on reset (recurring default map)');
        eq(cyc.recurringTemplates.t1.occurrenceCount, 1, 'occurrenceCount incremented');
        eq(cyc.recurringTemplates.t1.nextScheduledOccurrence, NOW + 60000, 'next occurrence advanced');
    });

    // Dec 2026 review: History logged a recurring task leaving and never its
    // return.
    await test('a return is logged in the routine\'s History, in the same write: names and count', async () => {
        const as = cycleState({ t1: dueTemplate('t1'), t2: dueTemplate('t2') }, []);
        let writes = 0;
        const deps = makeDeps({ AppState: as });
        deps.updateAppState = async (producer, immediate, options) => { writes++; if (options?.system !== true) throw new Error('not a system write'); return as.update(producer); };
        mod.setRecurringWatcherDependencies(deps);
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 2, 'added two');
        eq(writes, 1, 'one write for the tasks and their entry');
        const events = as.get().data.routine.c1.history?.events || [];
        eq(events.length, 1, 'one entry for the batch');
        eq(events[0].type, 'recurring_tasks_returned', 'type');
        eq(events[0].details.count, 2, 'count');
        eq(events[0].details.taskNames.join(','), 'T-t1,T-t2', 'names');
    });

    await test('nothing due: nothing logged', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { nextScheduledOccurrence: NOW + 999999 }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        await mod.catchUpMissedRecurringTasks();
        eq((as.get().data.routine.c1.history?.events || []).length, 0, 'no entry');
    });

    await test('a recreated instance comes back with the plugins\' per-task values (Task Timer\'s countdown length)', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { plugins: { taskTimer: { countdownSeconds: 1500 } } }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        await mod.catchUpMissedRecurringTasks();
        eq(JSON.stringify(as.get().data.routine.c1.tasks[0].plugins), JSON.stringify({ taskTimer: { countdownSeconds: 1500 } }), 'carried');
        const bare = cycleState({ t2: dueTemplate('t2') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: bare }));
        await mod.catchUpMissedRecurringTasks();
        eq('plugins' in bare.get().data.routine.c1.tasks[0], false, 'a template without them adds no empty key');
    });

    await test('a recreated instance clears in EVERY mode, whatever the template map says', async () => {
        // A recurring pin is one choice for all modes, so a single false key
        // would spawn the task already pinned — and paused (Oct 2026).
        const as = cycleState({ t1: dueTemplate('t1', { autoClear: { cycle: false, todo: false } }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        await mod.catchUpMissedRecurringTasks();
        const ac = as.get().data.routine.c1.tasks[0].autoClear;
        eq(ac.cycle, true, 'clears in the cycle modes');
        eq(ac.todo, true, 'clears in To-Do');
    });

    await test('catchUp recreates a task at its template position, not at the bottom', async () => {
        // The reported bug: recurring tasks always came back last. A template that
        // remembers its position gets its instance spliced back there.
        const as = cycleState({ t1: dueTemplate('t1', { position: 1 }) }, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 1, 'added one');
        eq(as.get().data.routine.c1.tasks.map(t => t.id).join(','), 'a,t1,b,c', 'inserted at index 1');
    });

    await test('catchUp keeps recreated tasks in position order when several are due', async () => {
        // Inserted ascending, so the earlier insert shifts the later target correctly.
        const as = cycleState({
            t2: dueTemplate('t2', { position: 3 }),
            t0: dueTemplate('t0', { position: 0 })
        }, [{ id: 'a' }, { id: 'b' }]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 2, 'added two');
        eq(as.get().data.routine.c1.tasks.map(t => t.id).join(','), 't0,a,b,t2', 'each at its own index');
    });

    await test('catchUp appends when the position is unknown or past the end', async () => {
        // Templates written before the field existed have no position; a routine
        // that shrank can leave a position past the end. Both append — the old behaviour.
        const as = cycleState({
            tNull: dueTemplate('tNull'),
            tFar: dueTemplate('tFar', { position: 99 })
        }, [{ id: 'a' }]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 2, 'added two');
        const ids = as.get().data.routine.c1.tasks.map(t => t.id);
        eq(ids[0], 'a', 'existing task stays first');
        eq(ids.length, 3, 'both appended after it');
    });

    await test('catchUp keeps template.position across the recreation update', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { position: 0 }) }, [{ id: 'a' }]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        await mod.catchUpMissedRecurringTasks();
        eq(as.get().data.routine.c1.recurringTemplates.t1.position, 0, 'position survives buildTemplateUpdate');
    });

    await test('catchUp skips template when matching task already exists', async () => {
        const as = cycleState({ t1: dueTemplate('t1') }, [{ id: 't1', text: 'existing' }]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'nothing added');
        eq(as.get().data.routine.c1.tasks.length, 1, 'task count unchanged');
    });

    await test('catchUp skips template with null nextScheduledOccurrence', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { nextScheduledOccurrence: null }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'nothing added for finished template');
    });

    await test('catchUp skips a paused template even when it is due', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { paused: true }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'a paused template must not spawn');
        eq(as.get().data.routine.c1.recurringTemplates.t1.nextScheduledOccurrence, NOW - 1000, 'and its schedule is left untouched for resume');
    });

    // ── Uncheck when due (Dec 2026, the owner's call) ─────────────────────────
    // A recurring task still in the list when its next time comes is unchecked
    // (recurringSettings.uncheckWhenDue; missing = on), and either way its
    // occurrence is taken, so a task left unchecked is not unchecked later.
    resultsDiv.innerHTML += '<h4 class="test-section">☑️ Uncheck when due</h4>';
    const inList = (id, completed, extra = {}) => ({ id, text: 'T-' + id, completed, recurring: true, autoClear: { cycle: true, todo: true }, ...extra });

    await test('a checked task still in the list is unchecked when due, counted, and logged', async () => {
        const messages = [];
        const as = cycleState({ t1: dueTemplate('t1') }, [inList('t1', true)]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, showNotification: (msg) => messages.push(msg) }));
        const r = await mod.catchUpMissedRecurringTasks();
        const cyc = as.get().data.routine.c1;
        eq(r.added, 0, 'nothing added');
        eq(r.unchecked, 1, 'one unchecked');
        eq(cyc.tasks.length, 1, 'no copy');
        eq(cyc.tasks[0].completed, false, 'unchecked');
        eq(cyc.recurringTemplates.t1.occurrenceCount, 1, 'counted as an occurrence');
        eq(cyc.recurringTemplates.t1.nextScheduledOccurrence, NOW + 60000, 'next one scheduled');
        const events = cyc.history?.events || [];
        eq(events.length, 1, 'one History entry');
        eq(events[0].type, 'recurring_tasks_unchecked', 'logged as unchecked, not returned');
        if (!messages.some(m => m.includes('T-t1') && /unchecked/i.test(m))) throw new Error(`notice should name it: ${JSON.stringify(messages)}`);
    });

    await test('with Uncheck when due off, a task in the list holds its schedule as before', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { recurringSettings: { frequency: 'daily', indefinitely: true, uncheckWhenDue: false } }) }, [inList('t1', true)]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        const cyc = as.get().data.routine.c1;
        eq(r.unchecked, 0, 'not unchecked');
        eq(cyc.tasks[0].completed, true, 'still checked');
        eq(cyc.recurringTemplates.t1.nextScheduledOccurrence, NOW - 1000, 'schedule untouched');
    });

    await test('an unchecked task in the list keeps waiting; its occurrence is taken, so checking it later does not uncheck it', async () => {
        const messages = [];
        const as = cycleState({ t1: dueTemplate('t1') }, [inList('t1', false)]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, showNotification: (msg) => messages.push(msg) }));
        const r = await mod.catchUpMissedRecurringTasks();
        const cyc = as.get().data.routine.c1;
        eq(r.unchecked, 0, 'nothing to uncheck');
        eq(cyc.recurringTemplates.t1.nextScheduledOccurrence, NOW + 60000, 'occurrence taken: next one scheduled');
        eq(messages.length, 0, 'no notice');
        cyc.tasks[0].completed = true;          // checked off now
        const again = await mod.catchUpMissedRecurringTasks();
        eq(again.unchecked, 0, 'not unchecked before its next time');
        eq(cyc.tasks[0].completed, true, 'stays checked');
    });

    await test('a paused template leaves its checked task alone', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { paused: true }) }, [inList('t1', true)]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.unchecked, 0, 'paused: not unchecked');
        eq(as.get().data.routine.c1.tasks[0].completed, true, 'still checked');
    });

    await test('a pinned task is unchecked too: a pin no longer pauses', async () => {
        const as = cycleState({ t1: dueTemplate('t1') }, [inList('t1', true, { autoClear: { cycle: false, todo: false } })]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.unchecked, 1, 'pinned and due: unchecked');
        eq(as.get().data.routine.c1.tasks[0].completed, false, 'unchecked');
    });

    await test('catch-up names both groups in one notice: brought back, and unchecked', async () => {
        const messages = [];
        const as = cycleState({ t1: dueTemplate('t1', { text: 'Stretch' }), t2: dueTemplate('t2', { text: 'Water plants' }) },
            [inList('t2', true, { text: 'Water plants' })]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, showNotification: (msg) => messages.push(msg) }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 1, 'one back');
        eq(r.unchecked, 1, 'one unchecked');
        eq(messages.length, 1, 'one notice');
        if (!/Stretch/.test(messages[0]) || !/Water plants/.test(messages[0]) || !/unchecked/i.test(messages[0])) throw new Error(messages[0]);
        // The owner's wording (Dec 2026): "unchecked" after the noun, and why.
        if (!messages[0].includes('Recurring task unchecked as scheduled: Water plants')) throw new Error(`unchecked part: ${messages[0]}`);
    });

    await test('the live watch unchecks on the pattern, asked about the list without the task, and says so', async () => {
        const messages = [];
        const asked = [];
        const as = cycleState({ t1: dueTemplate('t1') }, [inList('t1', true)]);
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: as,
            showNotification: (msg) => messages.push(msg),
            shouldRecreateRecurringTask: (template, tasks) => { asked.push(tasks.map(t => t.id)); return true; }
        }));
        await mod.watchRecurringTasks();
        eq(as.get().data.routine.c1.tasks[0].completed, false, 'unchecked');
        if (asked.some(ids => ids.includes('t1'))) throw new Error('the pattern check must be asked without the task in the list');
        if (!messages.some(m => /unchecked/i.test(m))) throw new Error(`the watch should say it: ${JSON.stringify(messages)}`);
    });

    await test('a returning user hears once, under the first such notice, that it is new — and about pins if they had one', async () => {
        const calls = [];
        const as = cycleState({ t1: dueTemplate('t1') }, [inList('t1', true, { autoClear: { cycle: false, todo: false } })]);
        as.get().settings = { recurringUncheckIntro: { introOwed: true, pinOwed: true } };
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, showNotification: (msg, type, duration, options) => calls.push({ msg, duration, options }) }));
        await mod.catchUpMissedRecurringTasks();
        eq(calls.length, 1, 'one notice');
        const hints = (calls[0].options?.hint || []).map(h => h.message);
        eq(hints.length, 2, 'two lines under it');
        if (!hints[0].includes('More options') || /\{moreOptions\}|Advanced/.test(hints[0])) throw new Error(`the intro should name More options: ${hints[0]}`);
        eq(as.get().settings.recurringUncheckIntro.introOwed, false, 'intro marked said');
        eq(as.get().settings.recurringUncheckIntro.pinOwed, false, 'pin note marked said');
        as.get().data.routine.c1.tasks[0].completed = true;
        as.get().data.routine.c1.recurringTemplates.t1.nextScheduledOccurrence = NOW - 1;
        calls.length = 0;
        await mod.catchUpMissedRecurringTasks();
        eq((calls[0]?.options?.hint || []).length, 0, 'only once');
    });

    await test('setup works out once who is owed the news: a returning user yes, a new one no', async () => {
        mod.resetWatcherState();
        const returning = cycleState({ t1: dueTemplate('t1', { nextScheduledOccurrence: NOW + 999999 }) }, [inList('t1', false, { autoClear: { cycle: false, todo: false } })]);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: returning }));
        await mod.setupRecurringWatcher();
        const r = returning.get().settings?.recurringUncheckIntro;
        eq(r?.introOwed, true, 'had recurring tasks: owed the news');
        eq(r?.pinOwed, true, 'had one pinned: owed the pin note');
        mod.resetWatcherState();
        const fresh = cycleState({}, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: fresh }));
        await mod.setupRecurringWatcher();
        const f = fresh.get().settings?.recurringUncheckIntro;
        eq(f?.introOwed, false, 'new: nothing owed');
        eq(f?.pinOwed, false, 'new: no pin note');
        mod.resetWatcherState();
    });

    await test('catchUp skips template not yet due (future occurrence)', async () => {
        const as = cycleState({ t1: dueTemplate('t1', { nextScheduledOccurrence: NOW + 999999 }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'future template not spawned');
    });

    await test('catchUp adds only ONE task even if many occurrences were missed', async () => {
        // way-overdue template; watcher policy = one task per template regardless of misses
        const as = cycleState({ t1: dueTemplate('t1', { nextScheduledOccurrence: NOW - 999_999_999 }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 1, 'exactly one task for many misses');
    });

    // Regression — ARCH REVIEW FINDINGS §1.2 + review F-005: the watcher must commit
    // recreations as a SYSTEM mutation so they never land in undo history. The intent
    // travels WITH the call as { system: true } (the undo wrapper skips its snapshot
    // for that call), replacing the shared isSystemMutation flag — which guarded an
    // await window and could mis-tag an interleaving user update.
    await test('catchUp passes system:true through its commit (review 1.2 / F-005)', async () => {
        let updateCalled = false;
        let optionsSeen = null;
        const as = cycleState({ t1: dueTemplate('t1') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: as,
            updateAppState: async (producer, immediate, options) => {
                updateCalled = true;
                optionsSeen = options;
                return as.update(producer, true);
            }
        }));

        const r = await mod.catchUpMissedRecurringTasks();

        eq(r.added, 1, 'a recreation occurred');
        if (!updateCalled) throw new Error('expected the watcher to commit via updateAppState');
        if (optionsSeen?.system !== true) throw new Error('commit must carry { system: true } so the undo wrapper skips its snapshot');
    });

    // ── Count enforcement ─────────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">🔢 Count Enforcement</h4>';

    await test('finite count: occurrenceCount at limit is skipped (exhausted)', async () => {
        const tmpl = dueTemplate('t1', {
            occurrenceCount: 3,
            recurringSettings: { frequency: 'daily', indefinitely: false, count: 3 }
        });
        const as = cycleState({ t1: tmpl }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'exhausted template not spawned');
    });

    await test('finite count: final spawn nullifies nextScheduledOccurrence', async () => {
        // count=2, occurrenceCount=1 → this spawn makes it 2 → exhausted → next = null
        const tmpl = dueTemplate('t1', {
            occurrenceCount: 1,
            recurringSettings: { frequency: 'daily', indefinitely: false, count: 2 }
        });
        const as = cycleState({ t1: tmpl }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 1, 'final occurrence spawned');
        eq(as.get().data.routine.c1.recurringTemplates.t1.occurrenceCount, 2, 'count reached');
        eq(as.get().data.routine.c1.recurringTemplates.t1.nextScheduledOccurrence, null, 'no further occurrences');
    });

    await test('finite count: non-final spawn keeps a next occurrence', async () => {
        const tmpl = dueTemplate('t1', {
            occurrenceCount: 0,
            recurringSettings: { frequency: 'daily', indefinitely: false, count: 5 }
        });
        const as = cycleState({ t1: tmpl }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        await mod.catchUpMissedRecurringTasks();
        eq(as.get().data.routine.c1.recurringTemplates.t1.nextScheduledOccurrence, NOW + 60000, 'next occurrence kept');
    });

    // ── watchRecurringTasks (slow-path matcher) ───────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">👁️ watchRecurringTasks</h4>';

    await test('watch spawns when shouldRecreateRecurringTask returns true', async () => {
        const as = cycleState({ t1: dueTemplate('t1') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, shouldRecreateRecurringTask: () => true }));
        await mod.watchRecurringTasks();
        eq(as.get().data.routine.c1.tasks.length, 1, 'watch spawned task');
    });

    await test('watch does NOT spawn when shouldRecreateRecurringTask returns false', async () => {
        const as = cycleState({ t1: dueTemplate('t1') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, shouldRecreateRecurringTask: () => false }));
        await mod.watchRecurringTasks();
        eq(as.get().data.routine.c1.tasks.length, 0, 'pattern mismatch blocks spawn');
    });

    // Nov 2026: the task list stopped being a live region (a refresh handed a
    // screen reader the WHOLE list), so a respawn is now spoken by name — and
    // nothing else said which task came back.
    const spokenAfterFrame = async () => {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        return document.getElementById('live-region')?.textContent || '';
    };
    const withLiveRegion = async (fn) => {
        let region = document.getElementById('live-region');
        const made = !region;
        if (made) { region = document.createElement('div'); region.id = 'live-region'; document.body.appendChild(region); }
        const before = region.textContent;
        try { return await fn(region); } finally { if (made) region.remove(); else region.textContent = before; }
    };

    await test('watch announces a respawned task by name', async () => {
        await withLiveRegion(async () => {
            const as = cycleState({ t1: dueTemplate('t1', { text: 'Water the plants' }) }, []);
            mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
            await mod.watchRecurringTasks();
            const spoken = await spokenAfterFrame();
            if (!spoken.includes('Water the plants')) throw new Error(`expected the task name to be announced, got "${spoken}"`);
        });
    });

    await test('watch counts instead of naming when more than RECURRING_NAMED_MAX come back', async () => {
        const { LIMITS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        await withLiveRegion(async () => {
            const n = LIMITS.RECURRING_NAMED_MAX + 1;
            const templates = {};
            for (let i = 0; i < n; i++) templates['t' + i] = dueTemplate('t' + i, { text: 'Many-' + i });
            const as = cycleState(templates, []);
            mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
            await mod.watchRecurringTasks();
            const spoken = await spokenAfterFrame();
            if (!spoken.includes(String(n)) || spoken.includes('Many-0')) throw new Error(`expected a count of ${n} and no names, got "${spoken}"`);
        });
    });

    await test('watch announces nothing when nothing respawned', async () => {
        await withLiveRegion(async (region) => {
            region.textContent = '';
            const as = cycleState({ t1: dueTemplate('t1') }, []);
            mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, shouldRecreateRecurringTask: () => false }));
            await mod.watchRecurringTasks();
            eq(await spokenAfterFrame(), '', 'silent when no task came back');
        });
    });

    await test('catch-up notification names the missed tasks when few', async () => {
        const messages = [];
        const as = cycleState({ t1: dueTemplate('t1', { text: 'Stretch' }) }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, showNotification: (msg) => messages.push(msg) }));
        await mod.catchUpMissedRecurringTasks();
        if (!messages.some(m => m.includes('Stretch'))) throw new Error(`expected the task name in the catch-up notification, got ${JSON.stringify(messages)}`);
    });

    // ── Task limit enforcement ────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">🚧 Task Limit</h4>';

    await test('catchUp blocks spawn when cycle already at task limit — WITHOUT consuming the occurrence', async () => {
        // Boot-review tally correction: a blocked spawn used to advance the
        // template anyway (occurrenceCount++, nextScheduledOccurrence moved
        // on) — the user silently lost the occurrence, and finite-count
        // templates burned toward exhaustion on tasks that never existed.
        const { LIMITS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const limit = LIMITS.TASKS_PER_CYCLE;
        // Fill cycle to the limit with unrelated tasks
        const fullTasks = Array.from({ length: limit }, (_, i) => ({ id: 'x' + i, text: 'x' }));
        const as = cycleState({ t1: dueTemplate('t1') }, fullTasks);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 0, 'no task added at limit');
        eq(r.blocked, 1, 'one task reported blocked');
        const t = as.get().data.routine.c1.recurringTemplates.t1;
        eq(t.occurrenceCount, 0, 'blocked spawn must NOT consume an occurrence');
        eq(t.nextScheduledOccurrence, NOW - 1000, 'blocked occurrence stays due for retry');
        eq(r.updated, 0, 'no template update committed for a blocked spawn');
    });

    await test('blocked occurrence is delivered once space frees up', async () => {
        const { LIMITS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const limit = LIMITS.TASKS_PER_CYCLE;
        const fullTasks = Array.from({ length: limit }, (_, i) => ({ id: 'x' + i, text: 'x' }));
        const as = cycleState({ t1: dueTemplate('t1') }, fullTasks);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as }));

        await mod.catchUpMissedRecurringTasks();          // blocked
        as.get().data.routine.c1.tasks.pop();              // user deletes a task
        const r2 = await mod.catchUpMissedRecurringTasks();
        eq(r2.added, 1, 'previously blocked occurrence delivered');
        eq(as.get().data.routine.c1.recurringTemplates.t1.occurrenceCount, 1, 'occurrence consumed on actual delivery');
    });

    await test('task-limit notification fires once per blocked era, resets on successful spawn', async () => {
        const { LIMITS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const limit = LIMITS.TASKS_PER_CYCLE;
        const fullTasks = Array.from({ length: limit }, (_, i) => ({ id: 'x' + i, text: 'x' }));
        const as = cycleState({ t1: dueTemplate('t1') }, fullTasks);
        const limitMessages = [];
        mod.resetWatcherState();
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: as,
            showNotification: (msg, type) => { if (type === 'warning') limitMessages.push(msg); }
        }));

        await mod.catchUpMissedRecurringTasks();  // blocked → notifies
        await mod.catchUpMissedRecurringTasks();  // still blocked → once-per-era guard mutes
        eq(limitMessages.length, 1, 'repeat block in the same era must not re-notify');

        as.get().data.routine.c1.tasks.pop();      // space frees
        await mod.catchUpMissedRecurringTasks();  // delivered → era resets
        // Simulate the next occurrence coming due after the user completed the
        // spawned task (instance auto-deletes) and the cycle refilled to the
        // limit — a NEW block must notify again.
        const cyc = as.get().data.routine.c1;
        cyc.tasks = cyc.tasks.filter(t => t.id !== 't1');
        cyc.tasks.push({ id: 'y', text: 'y' });
        cyc.recurringTemplates.t1.nextScheduledOccurrence = NOW - 500;
        await mod.catchUpMissedRecurringTasks();
        eq(limitMessages.length, 2, 'new blocked era after a successful spawn notifies again');
        mod.resetWatcherState();
    });

    // ── Interval / setup state ────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">🔁 Setup & Intervals</h4>';

    await test('setupRecurringWatcher marks initialized and is idempotent', async () => {
        mod.resetWatcherState();
        let setIntervalCalls = 0;
        const deps = makeDeps({
            AppState: cycleState({ t1: dueTemplate('t1') }, []),
            setInterval: (fn, ms) => { setIntervalCalls++; return { fn, ms }; }
        });
        mod.setRecurringWatcherDependencies(deps);
        await mod.setupRecurringWatcher();
        eq(mod.isWatcherInitialized(), true, 'initialized after setup');
        const after = setIntervalCalls;
        await mod.setupRecurringWatcher(); // second call should early-return
        eq(setIntervalCalls, after, 'idempotent: no extra setInterval on re-setup');
        mod.resetWatcherState();
    });

    await test('setup does not initialize when feature disabled', async () => {
        mod.resetWatcherState();
        mod.setRecurringWatcherDependencies(makeDeps({ isEnabled: () => false }));
        await mod.setupRecurringWatcher();
        eq(mod.isWatcherInitialized(), false, 'not initialized when disabled');
    });

    await test('resetWatcherState clears initialized flag and clears interval', async () => {
        mod.resetWatcherState();
        let cleared = false;
        const deps = makeDeps({
            AppState: cycleState({ t1: dueTemplate('t1') }, []),
            setInterval: (fn, ms) => ({ fn, ms }),
            clearInterval: () => { cleared = true; }
        });
        mod.setRecurringWatcherDependencies(deps);
        await mod.setupRecurringWatcher();
        eq(mod.isWatcherInitialized(), true, 'initialized');
        mod.resetWatcherState();
        eq(mod.isWatcherInitialized(), false, 'reset clears flag');
        if (!cleared) throw new Error('resetWatcherState did not clear the interval');
    });

    await test('restartRecurringWatcher is a no-op when not initialized', async () => {
        mod.resetWatcherState();
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: cycleState({ t1: dueTemplate('t1') }, []) }));
        // Should not throw and should not spawn (watcher not set up)
        mod.restartRecurringWatcher();
        // not initialized → restart returns before running a check
        eq(mod.isWatcherInitialized(), false, 'still uninitialized');
    });

    // ── End-date semantics (recurring review Findings A & B) ─────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">🧟 End-date resurrection loop (Finding A)</h4>';

    // Wire the REAL calculator so the test exercises the actual
    // catch-up → spawn → recalculate loop, not a mock's answer.
    const calcMod = await import(`../modules/recurring/recurringCalculators.js?v=${cacheBuster}`);
    const dateUtils = await import(`../modules/recurring/recurringDateUtils.js?v=${cacheBuster}`);
    calcMod.setDateUtils(dateUtils);
    calcMod.setNormalizer((s) => s);

    await test('catchUp delivers the final owed pre-end occurrence, then STOPS (no zombie)', async () => {
        // Routine ended Aug 9; the Aug 9 occurrence came due but the user never
        // opened the app. Opening on Aug 10: that one is still owed and must
        // spawn — but the template must then be finished, not rescheduled past
        // the end date.
        const now = new Date(2026, 7, 10, 12, 0, 0).getTime();       // Aug 10, noon
        const owed = new Date(2026, 7, 9, 9, 0, 0).getTime();        // Aug 9, 9:00 — pre-end
        const template = {
            id: 't1', text: 'T-t1',
            nextScheduledOccurrence: owed,
            occurrenceCount: 3,
            recurringSettings: { frequency: 'daily', indefinitely: false, untilDate: '2026-08-09' }
        };
        const as = cycleState({ t1: template }, []);
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: as,
            now: () => now,
            calculateNextOccurrence: calcMod.calculateNextOccurrence
        }));

        // Session 1: the owed final occurrence spawns — correct.
        const r1 = await mod.catchUpMissedRecurringTasks();
        eq(r1.added, 1, 'final owed occurrence delivered');
        const t = as.get().data.routine.c1.recurringTemplates.t1;
        eq(t.nextScheduledOccurrence, null, 'template finished — nothing scheduled past the end date');

        // User completes the task (recreated instances auto-delete on completion).
        as.get().data.routine.c1.tasks.length = 0;

        // Session 2: nothing is owed anymore — the routine ended.
        const r2 = await mod.catchUpMissedRecurringTasks();
        eq(r2.added, 0, 'no zombie respawn after the routine ended');
    });

    resultsDiv.innerHTML += '<h4 class="test-section">😴 Oversleep gap (Finding B)</h4>';

    await test('watch delivers a spawn missed during device sleep despite pattern mismatch', async () => {
        // Lid closed at 8:58, scheduled for 9:00, wake at 9:20: polls resume but
        // the exact-minute pattern check answers "no" until tomorrow, and a
        // visible→visible sleep fires no visibilitychange to trigger catch-up.
        // An oversleeping watcher must fall back to trusting the timestamp.
        let clock = NOW;
        const template = dueTemplate('t1', { nextScheduledOccurrence: NOW + 120_000 }); // due at +2min
        const as = cycleState({ t1: template }, []);
        mod.resetWatcherState();
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: as,
            now: () => clock,
            shouldRecreateRecurringTask: () => false // "is it 9:00 right now?" → no
        }));

        await mod.watchRecurringTasks();             // normal tick — nothing due yet
        eq(as.get().data.routine.c1.tasks.length, 0, 'nothing due at first tick');

        clock = NOW + 20 * 60_000;                   // wake 20 minutes later
        await mod.watchRecurringTasks();             // overslept tick
        eq(as.get().data.routine.c1.tasks.length, 1, 'missed occurrence delivered on wake');
    });

    // ── UI refresh timing (boot vs ready) ────────────────────────────────────
    // A template already due at launch spawns DURING BOOT (the watcher's first
    // pass runs inside phase 4). A next-tick refresh then rendered before the
    // phase-6 providers existed, so TaskRenderer's progress-bar and menu-header
    // calls silently did nothing. During boot the refresh must wait for app-ready.
    resultsDiv.innerHTML += '<h4 class="test-section">🖼️ UI Refresh Timing</h4>';

    const tick = () => new Promise(r => setTimeout(r, 20));
    // An appInit whose app-ready the test releases by hand.
    function makeBootingAppInit() {
        let release;
        const ready = new Promise(r => { release = r; });
        const appInit = {
            appReady: false,
            waitForCore: async () => {},
            isAppReady: () => appInit.appReady,
            waitForApp: () => ready.then(() => true),
            markReady: () => { appInit.appReady = true; release(); }
        };
        return appInit;
    }

    await test('a spawn during boot refreshes the UI only after app-ready', async () => {
        mod.resetWatcherState();
        // Drain next-tick refreshes queued by EARLIER tests: Deps resolves at call
        // time, so a stale timer would hit this test's counter.
        await tick();
        const appInit = makeBootingAppInit();
        let refreshes = 0;
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: cycleState({ t1: dueTemplate('t1') }, []),
            appInit,
            refreshUIFromState: () => { refreshes++; }
        }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 1, 'the due template still spawns during boot');
        await tick();
        eq(refreshes, 0, 'no refresh before app-ready (its providers do not exist yet)');
        appInit.markReady();
        await tick();
        eq(refreshes, 1, 'one refresh once app-ready resolves');
    });

    await test('several spawns during boot share ONE refresh', async () => {
        mod.resetWatcherState();
        // Drain next-tick refreshes queued by EARLIER tests: Deps resolves at call
        // time, so a stale timer would hit this test's counter.
        await tick();
        const appInit = makeBootingAppInit();
        let refreshes = 0;
        const as = cycleState({ t1: dueTemplate('t1') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState: as, appInit, refreshUIFromState: () => { refreshes++; } }));
        await mod.catchUpMissedRecurringTasks();
        as.get().data.routine.c1.recurringTemplates.t2 = dueTemplate('t2');
        await mod.watchRecurringTasks();
        eq(as.get().data.routine.c1.tasks.length, 2, 'both templates spawned');
        appInit.markReady();
        await tick();
        eq(refreshes, 1, 'one refresh renders both');
    });

    await test('once the app is ready a spawn refreshes on the next tick', async () => {
        mod.resetWatcherState();
        // Drain next-tick refreshes queued by EARLIER tests: Deps resolves at call
        // time, so a stale timer would hit this test's counter.
        await tick();
        let refreshes = 0;
        let waited = false;
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: cycleState({ t1: dueTemplate('t1') }, []),
            appInit: {
                waitForCore: async () => {},
                isAppReady: () => true,
                waitForApp: async () => { waited = true; return true; }
            },
            refreshUIFromState: () => { refreshes++; }
        }));
        await mod.catchUpMissedRecurringTasks();
        await tick();
        eq(refreshes, 1, 'refreshed');
        eq(waited, false, 'did not wait on app-ready when already ready');
    });

    await test('a throwing boot-time refresh does not block the next one', async () => {
        mod.resetWatcherState();
        // Drain next-tick refreshes queued by EARLIER tests: Deps resolves at call
        // time, so a stale timer would hit this test's counter.
        await tick();
        const appInit = makeBootingAppInit();
        let refreshes = 0;
        const as = cycleState({ t1: dueTemplate('t1') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({
            AppState: as,
            appInit,
            refreshUIFromState: () => { refreshes++; if (refreshes === 1) throw new Error('render failed'); }
        }));
        // The throw lands in the .finally() chain; keep it from reporting as unhandled.
        const swallow = (e) => { if (e.reason?.message === 'render failed') e.preventDefault(); };
        window.addEventListener('unhandledrejection', swallow);
        try {
            await mod.catchUpMissedRecurringTasks();
            appInit.markReady();
            await tick();
            eq(refreshes, 1, 'first refresh ran (and threw)');
            // Still mid-boot as far as this instance knows: queue another.
            appInit.appReady = false;
            as.get().data.routine.c1.recurringTemplates.t2 = dueTemplate('t2');
            await mod.watchRecurringTasks();
            await tick();
            eq(refreshes, 2, 'the latch was released, so the next boot-time refresh still ran');
        } finally {
            window.removeEventListener('unhandledrejection', swallow);
        }
    });

    // cleanup global singleton state
    mod.resetWatcherState();

    // ── results ──────────────────────────────────────────────────────────────
    // ── Cross-tab lock ───────────────────────────────────────────────────────
    // Two tabs used to wake together and both spawn the same task (one copy
    // thanks to the shared id, but the second save threw its own away and
    // warned "changed in another tab"). The spawn now runs under a Web Lock and
    // re-reads after adopting the other tab's newer save.
    resultsDiv.innerHTML += '<h4 class="test-section">🔒 Cross-tab lock</h4>';

    const { LOCK_NAMES } = await import('../modules/core/constants.js');
    const withLocks = async (locks, fn) => {
        const orig = Object.getOwnPropertyDescriptor(navigator, 'locks');
        Object.defineProperty(navigator, 'locks', { configurable: true, get: () => locks });
        try { return await fn(); } finally {
            if (orig) Object.defineProperty(navigator, 'locks', orig);
            else delete navigator.locks;
        }
    };

    await test('the spawn runs inside the shared recurring lock', async () => {
        const requested = [];
        let insideLock = false;
        let spawnedInsideLock = null;
        const AppState = cycleState({ r1: dueTemplate('r1') }, []);
        const update = AppState.update;
        AppState.update = async (producer) => { spawnedInsideLock = insideLock; return update(producer); };
        const locks = {
            request: async (name, cb) => {
                requested.push(name);
                insideLock = true;
                try { return await cb(); } finally { insideLock = false; }
            }
        };
        await withLocks(locks, async () => {
            mod.setRecurringWatcherDependencies(makeDeps({ AppState }));
            const r = await mod.catchUpMissedRecurringTasks();
            eq(r.added, 1, 'added');
        });
        eq(JSON.stringify(requested), JSON.stringify([LOCK_NAMES.RECURRING_SPAWN]), 'lock requests');
        eq(spawnedInsideLock, true, 'the save happened while the lock was held');
    });

    await test('inside the lock it adopts the other tab\'s save and skips a task that tab already spawned', async () => {
        // This tab read the template as due; the other tab spawned it and
        // advanced the template, and its storage event has not arrived yet.
        const template = dueTemplate('r1');
        const AppState = cycleState({ r1: template }, []);
        let adopted = 0;
        AppState.adoptNewerStoredData = () => {
            adopted++;
            const s = AppState.get().data.routine.c1;
            s.tasks.push({ id: 'r1', text: template.text, completed: false });
            s.recurringTemplates.r1 = { ...template, occurrenceCount: 1, nextScheduledOccurrence: NOW + 60000 };
            return true;
        };
        let updates = 0;
        const update = AppState.update;
        AppState.update = async (producer) => { updates++; return update(producer); };
        mod.setRecurringWatcherDependencies(makeDeps({ AppState }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(adopted, 1, 'adoptNewerStoredData calls');
        eq(r.added, 0, 'added');
        eq(updates, 0, 'saves');
        eq(AppState.get().data.routine.c1.tasks.length, 1, 'copies of the task');
    });

    await test('a spawned task has the full stored shape, so the loader\'s repair pass saves nothing', async () => {
        // A missing dueDate / schemaVersion was "repaired" and saved by the next
        // render; with two tabs open the other tab's redraw wrote the document back.
        const { repairAndCleanTasks } = await import('../modules/routine/routineLoader.js');
        const AppState = cycleState({ r1: dueTemplate('r1') }, []); // the template has no dueDate
        mod.setRecurringWatcherDependencies(makeDeps({ AppState }));
        const r = await mod.catchUpMissedRecurringTasks();
        eq(r.added, 1, 'added');
        const routine = structuredClone(AppState.get().data.routine.c1);
        routine.title = 'Routine'; routine.cycleCount = 0; routine.autoReset = true; routine.deleteCheckedTasks = false;
        const task = routine.tasks[0];
        eq(task.dueDate, null, 'dueDate');
        eq(task.schemaVersion, 2, 'schemaVersion');
        eq(typeof task.remindersEnabled, 'boolean', 'remindersEnabled type');
        const repair = repairAndCleanTasks(routine, 'c1', { quiet: true });
        eq(repair.wasModified, false, 'repair pass changed the spawned task');
    });

    await test('without Web Locks (Safari before 15.4) it still spawns, after adopting', async () => {
        const AppState = cycleState({ r1: dueTemplate('r1') }, []);
        let adopted = 0;
        AppState.adoptNewerStoredData = () => { adopted++; return false; };
        await withLocks(undefined, async () => {
            mod.setRecurringWatcherDependencies(makeDeps({ AppState }));
            const r = await mod.catchUpMissedRecurringTasks();
            eq(r.added, 1, 'added');
        });
        eq(adopted, 1, 'adoptNewerStoredData calls');
    });

    await test('an overslept watch hands over to catch-up without waiting on its own lock', async () => {
        // The watch calls catch-up when it overslept; a Web Lock is not
        // re-entrant, so taking it in both entry points would hang here.
        mod.resetWatcherState?.();
        let clock = NOW;
        const AppState = cycleState({ r1: dueTemplate('r1') }, []);
        mod.setRecurringWatcherDependencies(makeDeps({ AppState, now: () => clock }));
        await mod.watchRecurringTasks();               // first tick records the time
        AppState.get().data.routine.c1.tasks = [];      // nothing spawned yet for this check
        clock += 60 * 60 * 1000;                        // an hour later: overslept
        const done = await Promise.race([
            mod.watchRecurringTasks().then(() => 'done'),
            new Promise(r => setTimeout(() => r('hung'), 2000))
        ]);
        eq(done, 'done', 'overslept watch');
    });

    const percentage = total.count ? Math.round((passed.count / total.count) * 100) : 0;
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }
    return { passed: passed.count, total: total.count };
}
