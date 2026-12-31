/**
 * RecurringActivation Tests
 * Tests for activating/deactivating recurring state on tasks and templates
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runRecurringActivationTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/recurring/recurringActivation.js?v=${cacheBuster}`);
    const {
        setRecurringActivationDependencies, activateTaskRecurringState,
        deactivateTaskRecurringState, removeRecurringTasksFromCycle,
        handleRecurringTaskActivation
    } = mod;
    const { normalizeRecurringSettings } = await import(`../modules/recurring/recurringSettings.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>RecurringActivation Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('setRecurringActivationDependencies is exported', () => {
        if (typeof setRecurringActivationDependencies !== 'function') throw new Error('Missing');
    });

    await test('activateTaskRecurringState is exported', () => {
        if (typeof activateTaskRecurringState !== 'function') throw new Error('Missing');
    });

    await test('deactivateTaskRecurringState is exported', () => {
        if (typeof deactivateTaskRecurringState !== 'function') throw new Error('Missing');
    });

    await test('removeRecurringTasksFromCycle is exported', () => {
        if (typeof removeRecurringTasksFromCycle !== 'function') throw new Error('Missing');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔁 activateTaskRecurringState</h4>';

    await test('activateTaskRecurringState flips a matching task recurring and creates its template', () => {
        const cycle = {
            tasks: [{ id: 'task-1', text: 'Water plants', priority: 'high' }],
            recurringTemplates: {}
        };
        const settings = { frequency: 'daily', indefinitely: true, time: null };
        // Sentinel calcFn so we can prove the template's nextScheduledOccurrence came from it.
        activateTaskRecurringState(cycle, 'task-1', settings, () => 424242);

        const task = cycle.tasks[0];
        if (task.recurring !== true) throw new Error('task.recurring should be set true');
        if (task.recurringSettings.frequency !== 'daily') throw new Error('settings should be cloned onto task');
        if (task.recurringSettings === settings) throw new Error('settings should be a clone, not the same ref');
        if (!task.autoClear || task.autoClear.cycle !== true || task.autoClear.todo !== true) throw new Error('recurring tasks should get the recurring autoClear map');

        const tmpl = cycle.recurringTemplates['task-1'];
        if (!tmpl) throw new Error('template should be created keyed by taskId');
        if (tmpl.recurring !== true) throw new Error('template.recurring should be true');
        if (tmpl.text !== 'Water plants') throw new Error('template should carry the task text');
        if (tmpl.position !== 0) throw new Error(`template.position should be the task's index (0), got ${tmpl.position}`);
        if (tmpl.priority !== 'high') throw new Error('template should copy the priority level');
        if (tmpl.occurrenceCount !== 0) throw new Error('new template should start at occurrenceCount 0');
        if (tmpl.nextScheduledOccurrence !== 424242) throw new Error('template should use calcFn output for nextScheduledOccurrence');
    });

    await test('activateTaskRecurringState creates a template even when the task is absent', () => {
        // Source: the template is written unconditionally (falls back to untitled text),
        // so the "no matching task" path is not a no-op — it still registers a template.
        const cycle = { tasks: [], recurringTemplates: {} };
        activateTaskRecurringState(cycle, 'ghost', { frequency: 'weekly' }, () => 5);
        const tmpl = cycle.recurringTemplates['ghost'];
        if (!tmpl) throw new Error('template should be created for absent task');
        if (tmpl.recurring !== true) throw new Error('template.recurring should be true');
        if (tmpl.priority !== null) throw new Error('absent-task template should default priority=null');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">↩️ deactivateTaskRecurringState</h4>';

    await test('deactivateTaskRecurringState clears recurring and deletes the template', () => {
        const cycle = {
            tasks: [{ id: 'task-1', text: 'X', recurring: true, recurringSettings: { frequency: 'daily' } }],
            recurringTemplates: { 'task-1': { id: 'task-1', recurring: true } }
        };
        deactivateTaskRecurringState(cycle, 'task-1', 'cycle');

        const task = cycle.tasks[0];
        if (task.recurring !== false) throw new Error('task.recurring should be false after deactivate');
        // Settings are preserved so re-activation remembers config.
        if (!task.recurringSettings) throw new Error('recurringSettings should be preserved for re-activation');
        if (cycle.recurringTemplates['task-1']) throw new Error('template should be removed');
    });

    await test('deactivateTaskRecurringState is a safe no-op when task/template absent', () => {
        const cycle = { tasks: [], recurringTemplates: {} };
        deactivateTaskRecurringState(cycle, 'task-1', 'cycle');
        if (Object.keys(cycle.recurringTemplates).length !== 0) throw new Error('nothing should be added');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🧹 removeRecurringTasksFromCycle</h4>';

    await test('removeRecurringTasksFromCycle PLANS removal (DOM removed, state untouched, plan returned)', () => {
        const el = document.createElement('div');
        el.className = 'recurring';           // DOM_CLASSES.RECURRING
        el.dataset.taskId = 'task-1';
        el.innerHTML = '<input type="checkbox" checked>';
        document.body.appendChild(el);

        // One-door contract (v2.361): DOM effects happen here, but the tasks
        // array is READ ONLY — the caller applies the returned plan inside its
        // reset producer. The old direct-splice contract mutated live AppState.
        const cycle = {
            tasks: [{ id: 'task-1' }, { id: 'task-2' }],
            recurringTemplates: {}
        };
        const plan = removeRecurringTasksFromCycle([el], cycle);

        if (!cycle.tasks.find(t => t.id === 'task-1')) throw new Error('state must NOT be mutated here — the producer applies the plan');
        if (!plan || !plan.removedIds.includes('task-1')) throw new Error('plan.removedIds should contain the recurring task');
        if (plan.removedIds.includes('task-2')) throw new Error('non-recurring task must not be planned for removal');
        if (document.body.contains(el)) throw new Error('recurring task element should be removed from DOM');
    });

    await test('removeRecurringTasksFromCycle plans the template position from the task\'s index in state', () => {
        // Recurring tasks came back at the BOTTOM after every reset: the removal
        // forgot where the task sat, and the watcher appended. The plan now carries
        // the index so the producer stores it on the template.
        const el = document.createElement('div');
        el.className = 'recurring';
        el.dataset.taskId = 'task-1';
        el.innerHTML = '<input type="checkbox" checked>';
        document.body.appendChild(el);

        const cycle = {
            tasks: [{ id: 'task-0' }, { id: 'task-1' }, { id: 'task-2' }],
            recurringTemplates: { 'task-1': { id: 'task-1', recurringSettings: { frequency: 'daily' } } }
        };
        setRecurringActivationDependencies({ calculateNextOccurrence: () => 424242 });
        const plan = removeRecurringTasksFromCycle([el], cycle);

        if (plan.templateUpdates['task-1']?.position !== 1) {
            throw new Error(`plan should carry position 1 (second in the list), got ${JSON.stringify(plan.templateUpdates['task-1'])}`);
        }
    });

    await test('removeRecurringTasksFromCycle plans a KEEP for autoClear.cycle=false (checkbox unchecked, state untouched)', () => {
        const el = document.createElement('div');
        el.className = 'recurring';
        el.dataset.taskId = 'task-1';
        el.innerHTML = '<input type="checkbox" checked>';
        document.body.appendChild(el);

        const cycle = {
            tasks: [{ id: 'task-1', completed: true, autoClear: { cycle: false, todo: false } }],
            recurringTemplates: {}
        };
        const plan = removeRecurringTasksFromCycle([el], cycle);

        const task = cycle.tasks.find(t => t.id === 'task-1');
        if (!task) throw new Error('kept task should remain in the array');
        if (task.completed !== true) throw new Error('state must NOT be mutated here — the producer un-completes kept tasks');
        if (!plan.keptIds.includes('task-1')) throw new Error('plan.keptIds should contain the kept task');
        const cb = el.querySelector('input[type="checkbox"]');
        if (cb.checked !== false) throw new Error('kept task checkbox should be unchecked (DOM effect stays here)');
        el.remove();
    });

    await test('REGRESSION: a pinned recurring task kept on reset stops announcing "Completed"', async () => {
        // Review, Dec 2026: after an Auto Cycle reset, a recurring task with
        // Clear on Reset off stayed on the list, unchecked, but its row's
        // accessible name still said "Completed" — the box was unchecked and
        // the name, a written attribute, was not.
        const { getLabel } = await import('../modules/labels/labelResolver.js');
        const name = 'Restock test labels';
        const el = document.createElement('li');
        el.className = 'task recurring';
        el.dataset.taskId = 'task-1';
        el.innerHTML = `<input type="checkbox" checked><span class="task-text">${name}</span>`;
        const completedName = getLabel('action.taskItemRecurring', { vars: { name, status: getLabel('nav.completed') } });
        el.setAttribute('aria-label', completedName);
        document.body.appendChild(el);
        try {
            const cycle = {
                tasks: [{ id: 'task-1', text: name, recurring: true, completed: true, autoClear: { cycle: false, todo: false } }],
                recurringTemplates: {}
            };
            const plan = removeRecurringTasksFromCycle([el], cycle);
            if (!plan.keptIds.includes('task-1')) throw new Error('fixture: the task should be kept');
            const expected = getLabel('action.taskItemRecurring', { vars: { name, status: getLabel('nav.notCompleted') } });
            if (el.getAttribute('aria-label') !== expected) {
                throw new Error(`row name should be "${expected}", got "${el.getAttribute('aria-label')}"`);
            }
        } finally {
            el.remove();
        }
    });

    await test('removeRecurringTasksFromCycle ignores non-recurring elements', () => {
        const el = document.createElement('div');
        el.dataset.taskId = 'task-1';    // no 'recurring' class
        const cycle = { tasks: [{ id: 'task-1' }], recurringTemplates: {} };
        removeRecurringTasksFromCycle([el], cycle);
        if (cycle.tasks.length !== 1) throw new Error('non-recurring task should be untouched');
    });

    await test('REGRESSION: a biweekly task made from saved defaults starts its weeks now', async () => {
        // Defaults saved by older versions still carry the date they were saved on as
        // the biweekly Week 1 start; a task made from them must not inherit it.
        const SAVED = '2026-01-05T12:00:00.000Z';
        const state = {
            appState: { activeRoutineId: 'c1' },
            data: { routine: { c1: { tasks: [{ id: 't1', text: 'Water plants' }], recurringTemplates: {} } } },
            settings: {}
        };
        setRecurringActivationDependencies({
            querySelector: () => null,
            normalizeRecurringSettings,
            calculateNextOccurrence: () => 1,
            updateAppState: async (producer) => { producer(state); },
            showNotification: () => {},
            notifications: null,
            showNotificationWithTip: null,
            restartRecurringWatcher: null,
            updatePanelButtonVisibility: null
        });
        const before = Date.now();
        await handleRecurringTaskActivation(state.data.routine.c1.tasks[0], {
            assignedTaskId: 't1',
            currentCycle: state.data.routine.c1,
            settings: { defaultRecurringSettings: { frequency: 'biweekly', indefinitely: true, biweekly: { useSpecificDays: true, week1: ['Mon'], week2: ['Thu'], referenceDate: SAVED } } }
        });

        const start = state.data.routine.c1.recurringTemplates.t1?.recurringSettings?.biweekly?.referenceDate;
        if (!start) throw new Error('template was not created with a Week 1 start');
        if (!(Date.parse(start) >= before - 1000)) throw new Error(`expected Week 1 to start now, got ${start} (the defaults' date)`);
    });

    // Uncheck when due (Dec 2026): the saved default carries the switch, a
    // first activation by someone new records that they owe no news, and a
    // returning user's next one opens the notice's note with it, once.
    const activationRig = (settings) => {
        const state = {
            appState: { activeRoutineId: 'c1' },
            data: { routine: { c1: { tasks: [{ id: 't1', text: 'Water plants' }], recurringTemplates: {} } } },
            settings
        };
        const seen = [];
        setRecurringActivationDependencies({
            AppState: { get: () => state, isReady: () => true },
            querySelector: () => null,
            normalizeRecurringSettings,
            calculateNextOccurrence: () => 1,
            updateAppState: async (producer) => { producer(state); },
            showNotification: () => {},
            notifications: { createRecurringNotificationWithTip: (id, f, p, text, options) => { seen.push(options || {}); return ''; } },
            showNotificationWithTip: () => null,
            restartRecurringWatcher: null,
            updatePanelButtonVisibility: null
        });
        return { state, seen };
    };
    const activate = (state, defaults) => handleRecurringTaskActivation(state.data.routine.c1.tasks[0], {
        assignedTaskId: 't1', currentCycle: state.data.routine.c1, settings: { defaultRecurringSettings: defaults }
    });

    await test('a saved default with Uncheck when due off gives new recurring tasks it off', async () => {
        const { state } = activationRig({});
        await activate(state, { frequency: 'daily', indefinitely: true, uncheckWhenDue: false });
        if (state.data.routine.c1.recurringTemplates.t1?.recurringSettings?.uncheckWhenDue !== false) throw new Error('the default\'s choice was not kept');
    });

    await test('someone new making a recurring task owes no news; a returning user hears it once, in the notice', async () => {
        const fresh = activationRig({});
        await activate(fresh.state, null);
        const record = fresh.state.settings.recurringUncheckIntro;
        if (!record || record.introOwed !== false || record.pinOwed !== false) throw new Error(`new: ${JSON.stringify(record)}`);
        if (fresh.seen[0]?.uncheckIntro) throw new Error('a new user should not be told it is new');
        const back = activationRig({ recurringUncheckIntro: { introOwed: true, pinOwed: false } });
        await activate(back.state, null);
        if (back.seen[0]?.uncheckIntro !== true) throw new Error('a returning user should hear it here');
        if (back.state.settings.recurringUncheckIntro.introOwed !== false) throw new Error('marked said');
    });

    await test('REGRESSION: the task ROW is marked recurring, not the Focus View card showing the same task', async () => {
        // The Focus View task card carries the task's data-task-id and comes
        // before the list in the document. Until Dec 2026 the lookup matched it
        // first: the task the card showed stayed unmarked until a reload.
        const box = document.createElement('div');
        box.innerHTML = '<div class="focus-task-card" data-task-id="t1"></div>'
            + '<ul><li class="task" data-task-id="t1" aria-label="Water plants"><span class="task-text">Water plants</span></li></ul>';
        document.body.appendChild(box);
        const state = {
            appState: { activeRoutineId: 'c1' },
            data: { routine: { c1: { tasks: [{ id: 't1', text: 'Water plants' }], recurringTemplates: {} } } },
            settings: {}
        };
        try {
            setRecurringActivationDependencies({
                querySelector: (sel) => box.querySelector(sel),
                normalizeRecurringSettings,
                calculateNextOccurrence: () => 1,
                updateAppState: async (producer) => { producer(state); },
                showNotification: () => {},
                notifications: null,
                showNotificationWithTip: null,
                restartRecurringWatcher: null,
                updatePanelButtonVisibility: null
            });
            await handleRecurringTaskActivation(state.data.routine.c1.tasks[0], {
                assignedTaskId: 't1', currentCycle: state.data.routine.c1, settings: {}
            });
            if (!box.querySelector('li.task').classList.contains('recurring')) throw new Error('the row was not marked recurring');
            if (box.querySelector('.focus-task-card').classList.contains('recurring')) throw new Error('the Focus View card was marked instead');
        } finally {
            box.remove();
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
