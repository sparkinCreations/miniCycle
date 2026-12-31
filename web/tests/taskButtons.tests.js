/**
 * TaskButtons Tests
 * Tests for modules/task/taskButtons.js
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runTaskButtonsTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/task/taskButtons.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>TaskButtons Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('setTaskButtonsDependencies is exported as a function', () => {
        if (typeof mod.setTaskButtonsDependencies !== 'function') throw new Error('Missing export');
    });

    await test('TaskButtons class is exported', () => {
        if (typeof mod.TaskButtons !== 'function') throw new Error('Missing class export');
    });

    await test('initTaskButtons is exported as a function', () => {
        if (typeof mod.initTaskButtons !== 'function') throw new Error('Missing export');
    });

    await test('getTaskButtons is exported as a function', () => {
        if (typeof mod.getTaskButtons !== 'function') throw new Error('Missing export');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ DI Setup</h4>';

    await test('setTaskButtonsDependencies accepts an object without throwing', () => {
        mod.setTaskButtonsDependencies({});
    });

    await test('setTaskButtonsDependencies accepts mock dependencies', () => {
        mod.setTaskButtonsDependencies({
            AppState: { get: () => ({ settings: {}, appState: {} }) },
            showNotification: () => {},
            safeAddEventListener: () => {}
        });
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🏗️ Class Instantiation</h4>';

    await test('TaskButtons can be instantiated', () => {
        mod.setTaskButtonsDependencies({
            AppState: { get: () => ({ settings: {}, appState: {} }) },
            showNotification: () => {},
            safeAddEventListener: () => {}
        });
        const instance = new mod.TaskButtons();
        if (!instance) throw new Error('Failed to create instance');
    });

    await test('Instance has createTaskButtonContainer method', () => {
        const instance = new mod.TaskButtons();
        if (typeof instance.createTaskButtonContainer !== 'function') throw new Error('Missing createTaskButtonContainer method');
    });

    await test('Instance has createCustomizeButton method', () => {
        const instance = new mod.TaskButtons();
        if (typeof instance.createCustomizeButton !== 'function') throw new Error('Missing createCustomizeButton method');
    });

    await test('Instance has createTaskButton method', () => {
        const instance = new mod.TaskButtons();
        if (typeof instance.createTaskButton !== 'function') throw new Error('Missing createTaskButton method');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('Constructor does not throw with no arguments', () => {
        try {
            new mod.TaskButtons();
        } catch (e) {
            throw new Error('Constructor should not throw: ' + e.message);
        }
    });

    await test('setTaskButtonsDependencies handles null gracefully', () => {
        try {
            mod.setTaskButtonsDependencies(null);
        } catch (e) {
            // Acceptable to throw on null — should not crash the module
        }
    });


    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">👆 Long-press reveals each icon-only option’s name</h4>';

    // Task options are icon-only and `title` never surfaces on touch, so a phone
    // user has no way to learn what any of them does. attachLongPressHint answers
    // that on a 500 ms hold AND swallows the click touchend would otherwise fire —
    // without the suppression, asking ".delete-btn" its name would delete the task.
    //
    // Asserted per button rather than once: the customize button is built by
    // createCustomizeButton() and never passes through setupButtonAccessibility(),
    // so it needs its own wiring and is exactly the one that would be missed (it
    // is also the least legible glyph in the row, "+/-").
    function buildOptionRow() {
        mod.setTaskButtonsDependencies({
            AppState: { get: () => ({
                appState: { activeRoutineId: 'c1' },
                settings: { showThreeDots: false },
                data: { routine: { c1: { id: 'c1', title: 'T', tasks: [], deleteCheckedTasks: false, taskOptionButtons: {
                    highPriority: true, rename: true, delete: true, dueDate: true,
                    reminders: true, recurring: true, deleteWhenComplete: true
                } } } }
            }) },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            DEFAULT_TASK_OPTION_BUTTONS: {}
        });
        const instance = new mod.TaskButtons();
        const state = instance.deps.AppState.get();
        return instance.createTaskButtonContainer({
            autoResetEnabled: true, deleteCheckedEnabled: false,
            settings: { showThreeDots: false },
            remindersEnabled: false, remindersEnabledGlobal: false,
            assignedTaskId: 't1', currentCycle: state.data.routine.c1,
            recurring: false, hasPriority: false
        });
    }

    await test('every task option button gets a long-press hint, including the customize button', () => {
        const row = buildOptionRow();
        const buttons = [...row.querySelectorAll('button')];
        if (buttons.length < 5) throw new Error(`expected a full option row, got ${buttons.length} button(s)`);
        const missing = buttons
            .filter(b => typeof b._longPressHintDetach !== 'function')
            .map(b => [...b.classList].join('.'));
        if (missing.length) {
            throw new Error(`${missing.length}/${buttons.length} option button(s) have no long-press hint, so a touch `
                + `user cannot learn their names: ${missing.join(', ')}`);
        }
        if (!buttons.some(b => b.classList.contains('customize-btn'))) {
            throw new Error('fixture did not include the customize button, so this proves nothing about it');
        }
    });

    await test('the hint text is the button’s own accessible name', () => {
        const row = buildOptionRow();
        const del = row.querySelector('.delete-btn');
        if (!del) throw new Error('fixture has no .delete-btn');
        const aria = del.getAttribute('aria-label');
        if (!aria) throw new Error('.delete-btn has no aria-label to compare the hint against');
        // The hint resolves its text at press time from the same label key the
        // aria-label came from, so the two must agree — a hint that says something
        // different from the announced name is worse than no hint.
        if (del.getAttribute('title') !== aria) {
            throw new Error(`title "${del.getAttribute('title')}" and aria-label "${aria}" disagree, so the hint `
                + 'and the screen-reader name would too');
        }
    });

    await test('the customize button uses the SHARED accessibility setup, not a hand-rolled copy', () => {
        const row = buildOptionRow();
        const customize = row.querySelector('.customize-btn');
        if (!customize) throw new Error('fixture has no .customize-btn');
        // _accessibilityKeydownHandler is installed only by setupButtonAccessibility().
        // Hand-rolling this button left it the one option in the row with no
        // Escape-to-close and no arrow-key movement — a keyboard user who landed on
        // "+/-" could neither leave the row nor dismiss it.
        if (typeof customize._accessibilityKeydownHandler !== 'function') {
            throw new Error('the customize button has no shared keydown handler, so it has no Escape '
                + 'and no arrow-key navigation');
        }
        const aria = customize.getAttribute('aria-label');
        const title = customize.getAttribute('title');
        if (!aria || aria !== title) {
            throw new Error(`customize aria-label "${aria}" and title "${title}" must be the same string — `
                + 'the long-press bubble reads the same key');
        }
        if (/which task option buttons are visible/.test(aria)) {
            throw new Error('customize is using the long customizeAria description as its NAME; the concise '
                + 'taskOption.customize key is the accessible name (and fits the hint bubble)');
        }
    });

    await test('the options row carries the id the three-dots trigger points aria-controls at', () => {
        const row = buildOptionRow();
        // taskDOM sets aria-controls="task-options-<taskId>" on the trigger; this is
        // the other half of that pair. If the id scheme changes in one place only,
        // aria-controls dangles and names nothing.
        if (row.id !== 'task-options-t1') {
            throw new Error(`expected the options row id "task-options-t1", got ${JSON.stringify(row.id)} — `
                + "the trigger's aria-controls would point at nothing");
        }
    });

    await test('the hint detacher is re-entrant (a rebuilt button does not stack listeners)', () => {
        const row = buildOptionRow();
        const btn = row.querySelector('.delete-btn');
        const first = btn._longPressHintDetach;
        if (typeof first !== 'function') throw new Error('no detacher to re-attach over');
        let threw = null;
        try { first(); first(); } catch (e) { threw = e; }
        if (threw) throw new Error('calling the detacher twice threw: ' + threw.message);
    });
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⏸️ Clear on Reset on a recurring task</h4>';

    const { getLabel } = await import('../modules/labels/labelResolver.js');
    const { clearOptionName } = await import('../modules/labels/themeWords.js');

    /** Press the Clear on Reset button of one task, in a routine of the given mode; the notices it gave. */
    // uncheckWhenDue: the task's recurring setting (Dec 2026). Off, a pin still
    // pauses (the old notices); on — the default — it is unchecked on schedule.
    async function toggleClearOnReset({ recurring, todo, startOn, uncheckWhenDue = false }) {
        const task = { id: 'task-1', text: 'Water plants', completed: false, recurring, autoClear: { cycle: startOn, todo: startOn } };
        if (recurring) task.recurringSettings = { frequency: 'daily', uncheckWhenDue };
        const state = {
            settings: {},
            appState: { activeRoutineId: 'r1' },
            data: { routine: { r1: { id: 'r1', title: 'Home', tasks: [task], autoReset: !todo, deleteCheckedTasks: todo } } }
        };
        const notices = [];
        mod.setTaskButtonsDependencies({
            AppState: { get: () => state, isReady: () => true, update: async (producer) => { producer(state); } },
            showNotification: (message, type, duration, options) => notices.push({ message, type, duration, icon: options?.icon }),
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn)
        });
        const li = document.createElement('li');
        li.className = 'task' + (recurring ? ' recurring' : '');
        const button = document.createElement('button');
        button.className = 'delete-when-complete-btn' + (startOn ? ' delete-when-complete-active' : '');
        li.appendChild(button);
        document.body.appendChild(li);
        try {
            new mod.TaskButtons().setupDeleteWhenCompleteButtonHandler(button, { assignedTaskId: 'task-1' });
            button.click();
            await new Promise(resolve => setTimeout(resolve, 0));
            return { notices, task: state.data.routine.r1.tasks[0], routine: state.data.routine.r1 };
        } finally { li.remove(); }
    }

    await test('switched off on a recurring task: ONE notice, saying paused and how to resume', async () => {
        const { notices, task } = await toggleClearOnReset({ recurring: true, todo: false, startOn: true });
        if (task.autoClear.cycle !== false) throw new Error('the option was not switched off');
        if (notices.length !== 1) throw new Error(`${notices.length} notices: ${JSON.stringify(notices.map(n => n.message))}`);
        const expected = getLabel('notify.recurringPausedPinned', { vars: { clearOption: clearOptionName('cycle') } });
        if (notices[0].message !== expected) throw new Error(`"${notices[0].message}"`);
        if (notices[0].icon !== 'pause') throw new Error(`icon ${notices[0].icon}`);
        if (!notices[0].message.includes(clearOptionName('cycle'))) throw new Error('does not name the option to turn back on');
    });

    await test('switched back on: says it resumed (cycle modes clear on reset; To-Do clears on Clear)', async () => {
        const cycle = await toggleClearOnReset({ recurring: true, todo: false, startOn: false });
        if (cycle.notices.length !== 1 || cycle.notices[0].message !== getLabel('notify.recurringResumedUnpinned') || cycle.notices[0].icon !== 'play') {
            throw new Error(`cycle mode: ${JSON.stringify(cycle.notices)}`);
        }
        const todo = await toggleClearOnReset({ recurring: true, todo: true, startOn: false });
        if (todo.notices.length !== 1 || todo.notices[0].message !== getLabel('notify.recurringResumedUnpinnedTodo')) {
            throw new Error(`To-Do mode: ${JSON.stringify(todo.notices)}`);
        }
        const todoOff = await toggleClearOnReset({ recurring: true, todo: true, startOn: true });
        const expected = getLabel('notify.recurringPausedPinned', { vars: { clearOption: clearOptionName('todo') } });
        if (todoOff.notices.length !== 1 || todoOff.notices[0].message !== expected) throw new Error(`To-Do off: ${JSON.stringify(todoOff.notices)}`);
    });

    await test('with Uncheck when due on, pinning says it stays and is unchecked when due; unpinning, that it clears', async () => {
        const off = await toggleClearOnReset({ recurring: true, todo: false, startOn: true, uncheckWhenDue: true });
        if (off.notices.length !== 1 || off.notices[0].message !== getLabel('notify.recurringPinnedUnchecks')) throw new Error(`pinned: ${JSON.stringify(off.notices)}`);
        if (/paus/i.test(off.notices[0].message)) throw new Error('a pin no longer pauses');
        const on = await toggleClearOnReset({ recurring: true, todo: false, startOn: false, uncheckWhenDue: true });
        if (on.notices.length !== 1 || on.notices[0].message !== getLabel('notify.recurringUnpinned')) throw new Error(`unpinned: ${JSON.stringify(on.notices)}`);
        const todo = await toggleClearOnReset({ recurring: true, todo: true, startOn: false, uncheckWhenDue: true });
        if (todo.notices.length !== 1 || todo.notices[0].message !== getLabel('notify.recurringUnpinnedTodo')) throw new Error(`To-Do: ${JSON.stringify(todo.notices)}`);
    });

    await test('a task that does not recur keeps the plain notices', async () => {
        const off = await toggleClearOnReset({ recurring: false, todo: false, startOn: true });
        if (off.notices.length !== 1 || off.notices[0].message !== getLabel('notify.taskRemainOnReset')) throw new Error(JSON.stringify(off.notices));
        const on = await toggleClearOnReset({ recurring: false, todo: false, startOn: false });
        if (on.notices.length !== 1 || on.notices[0].message !== getLabel('notify.taskRemovedOnReset')) throw new Error(JSON.stringify(on.notices));
        const kept = await toggleClearOnReset({ recurring: false, todo: true, startOn: true });
        if (kept.notices.length !== 1 || kept.notices[0].message !== getLabel('notify.taskKeptOnComplete') || kept.notices[0].icon !== 'lock') throw new Error(JSON.stringify(kept.notices));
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
