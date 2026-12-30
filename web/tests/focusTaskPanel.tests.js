/**
 * FocusTaskPanel Tests
 * Tests for modules/ui/focusTaskPanel.js — the one-task-at-a-time card
 * (FOCUS_TASK_VIEW_PLAN Phase 1, decisions D2–D5).
 */
import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runFocusTaskPanelTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/ui/focusTaskPanel.js?v=${cacheBuster}`);
    const themesMod = await import(`../modules/labels/themes.js?v=${cacheBuster}`);
    const { FocusTaskPanel, setFocusTaskPanelDependencies } = mod;
    // The plugin registries are shared by STATIC import (never `?v=`), so the
    // test reaches the same instances the panel does by importing them plainly.
    const { registerTaskOption } = await import('../modules/task/taskOptionRegistry.js');
    const { registerTaskNote } = await import('../modules/task/taskNoteRegistry.js');
    const { registerRoutineFooter, renderRoutineFooters } = await import('../modules/ui/routineFooterRegistry.js');
    const { getLabel } = await import('../modules/labels/labelResolver.js');

    resultsDiv.innerHTML = '<h2>FocusTaskPanel Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ------------------------------------------------------------------
    // Fixtures
    // ------------------------------------------------------------------

    const buildPanelFixture = () => {
        const host = document.createElement('div');
        host.id = 'ftp-fixture';
        host.innerHTML = `
            <section id="focus-task-panel" class="focus-task-panel" inert>
                <div class="focus-task-card">
                    <div id="focus-task-position"></div>
                    <div id="focus-task-text"></div>
                    <div class="focus-task-indicators" data-task-note-slot>
                        <span id="focus-task-recurring-indicator" class="hidden">R</span>
                        <span id="focus-task-due-indicator" class="hidden"></span>
                        <span id="focus-task-reset-indicator" class="hidden" role="img"></span>
                    </div>
                    <button type="button" id="focus-task-complete-btn"></button>
                    <div class="focus-task-nav">
                        <button type="button" id="focus-task-prev-btn"></button>
                        <button type="button" id="focus-task-next-btn"></button>
                    </div>
                    <div id="focus-task-plugin-actions"></div>
                    <div id="focus-task-alldone" class="hidden">
                        <div id="focus-task-alldone-text"></div>
                        <div id="focus-task-alldone-hint"></div>
                        <button type="button" id="focus-task-alldone-action" class="btn btn-primary focus-task-alldone-action hidden"></button>
                    </div>
                    <div id="focus-task-celebration" class="hidden">
                        <div id="focus-task-celebration-mark"></div>
                        <div id="focus-task-celebration-text"></div>
                        <div id="focus-task-celebration-summary"></div>
                    </div>
                </div>
            </section>
            <ul id="ftp-task-list"></ul>
        `;
        document.body.appendChild(host);
        return host;
    };

    const addListTask = (host, id, completed = false) => {
        const li = document.createElement('li');
        li.className = 'task';
        li.dataset.taskId = id;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = completed;
        li.appendChild(cb);
        host.querySelector('#ftp-task-list').appendChild(li);
        return cb;
    };

    const makeState = (tasks, { cycleId = 'r1', autoReset = true, deleteCheckedTasks = false, cycleCount = 0 } = {}) => ({
        data: { routine: { [cycleId]: { tasks, autoReset, deleteCheckedTasks, cycleCount, title: 'Routine' } } },
        appState: { activeRoutineId: cycleId },
        settings: {}, userProgress: {}
    });

    const makeManager = async (state, extraDeps = {}) => {
        let internal = state;
        const subs = new Map();
        const AppState = {
            get: () => internal,
            update: (fn, _i) => { fn(internal); },
            subscribe: (key, cb) => subs.set(key, cb),
            unsubscribe: (key) => subs.delete(key),
            _emit: (newState, oldState) => { internal = newState; subs.get('focusTaskPanel')?.(newState, oldState); },
            _subCount: () => subs.size
        };
        // A real VocabThemeManager reading the same mock state: the card's priority
        // accent is the task's level under the routine's theme.
        themesMod.setVocabThemeManagerDependencies({ AppState });
        setFocusTaskPanelDependencies({ AppState, appInit: null, vocabThemeManager: new themesMod.VocabThemeManager(), ...extraDeps });
        const panel = new FocusTaskPanel();
        await panel.init();
        return { panel, AppState, setState: (s) => { internal = s; } };
    };

    const T = (id, completed = false, extra = {}) => ({ id, text: `Task ${id}`, completed, ...extra });

    // ------------------------------------------------------------------

    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('exports class, dependency setter, init + getter', () => {
        if (typeof FocusTaskPanel !== 'function') throw new Error('FocusTaskPanel class missing');
        if (typeof setFocusTaskPanelDependencies !== 'function') throw new Error('dep setter missing');
        if (typeof mod.initFocusTaskPanel !== 'function') throw new Error('initFocusTaskPanel missing');
        if (typeof mod.getFocusTaskPanel !== 'function') throw new Error('getFocusTaskPanel missing');
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🎯 Task selection (D2)</h4>';

    await test('renders a pre-repair task that only carries legacy taskText', async () => {
        // A task object can reach the panel before routineLoader's load-time repair
        // renames taskText → text; the panel reads through getTaskText().
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([{ id: 'legacy', taskText: 'Old name', completed: false }]));
            const shown = document.getElementById('focus-task-text').textContent;
            if (shown !== 'Old name') throw new Error(`Expected "Old name", got "${shown}"`);
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('browses the task-search sort order and re-renders when the chip changes', async () => {
        // taskSearch publishes the chip on body.dataset.taskSort and announces
        // changes; the Task tab must browse that order (Oct 2026: it browsed
        // routine order whatever the chip said).
        const host = buildPanelFixture();
        try {
            document.body.dataset.taskSort = 'az';
            const { panel } = await makeManager(makeState([T('z', false, { text: 'Zebra' }), T('a', false, { text: 'Apple' })]));
            const text = () => host.querySelector('#focus-task-text').textContent.trim();
            if (!text().includes('Apple')) throw new Error(`A–Z should show Apple first, got "${text()}"`);
            document.body.dataset.taskSortDirection = 'desc';
            document.body.dispatchEvent(new CustomEvent('app:taskSortChanged', { bubbles: true }));
            if (!text().includes('Zebra')) throw new Error(`A–Z reversed should show Zebra first, got "${text()}"`);
            document.body.dataset.taskSort = 'default';
            document.body.dataset.taskSortDirection = 'asc';
            document.body.dispatchEvent(new CustomEvent('app:taskSortChanged', { bubbles: true }));
            if (!text().includes('Zebra')) throw new Error(`Default should show Zebra first, got "${text()}"`);
            panel.destroy();
        } finally {
            delete document.body.dataset.taskSort;
            delete document.body.dataset.taskSortDirection;
            host.remove();
        }
    });

    await test('shows the first incomplete task with position indicator', async () => {
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([T('a', true), T('b'), T('c')]));
            if (document.getElementById('focus-task-text').textContent !== 'Task b') {
                throw new Error(`Expected Task b, got "${document.getElementById('focus-task-text').textContent}"`);
            }
            if (!document.getElementById('focus-task-position').textContent.includes('2') ||
                !document.getElementById('focus-task-position').textContent.includes('3')) {
                throw new Error(`Position should be 2 of 3: "${document.getElementById('focus-task-position').textContent}"`);
            }
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('reset indicator mirrors the routine list, per mode', async () => {
        const host = buildPanelFixture();
        const el = () => document.getElementById('focus-task-reset-indicator');
        const shown = () => !el().classList.contains('hidden');
        try {
            // Cycle mode, opted IN to removal -> 🧹. The list shows the same via
            // SHOW_DELETE_INDICATOR; both read getTaskResetIndicator.
            let { panel } = await makeManager(makeState(
                [T('a', false, { autoClear: { cycle: true, todo: true } })]));
            if (!shown()) throw new Error('cycle + delete-on-complete should show an indicator');
            // The full-colour broom SVG (the 🧹 emoji is an empty box on older devices).
            if (!el().querySelector('svg[data-full-color]') || el().textContent !== '') throw new Error(`expected the broom icon, got "${el().innerHTML}"`);
            if (!el().getAttribute('aria-label')) throw new Error('indicator must carry an accessible name');
            panel.destroy();

            // Cycle mode default (keep) -> nothing. Marking the unsurprising
            // case would make the indicator noise.
            ({ panel } = await makeManager(makeState(
                [T('b', false, { autoClear: { cycle: false, todo: true } })])));
            if (shown()) throw new Error('cycle + keep is the default and should show nothing');
            if (el().getAttribute('aria-label')) throw new Error('hidden indicator must not keep a stale name');
            panel.destroy();

            // Cycle mode, RECURRING + removal -> nothing: the recurring glyph
            // already implies it.
            ({ panel } = await makeManager(makeState(
                [T('c', false, { recurring: true, autoClear: { cycle: true, todo: true } })])));
            if (shown()) throw new Error('recurring already implies removal; no broom');
            panel.destroy();

            // To-Do mode, opted OUT -> 📌. Inverse of cycle: here removal is the
            // default, so only survival is worth marking.
            ({ panel } = await makeManager(makeState(
                [T('d', false, { autoClear: { cycle: false, todo: false } })],
                { deleteCheckedTasks: true })));
            if (!shown()) throw new Error('to-do + opted out should show an indicator');
            if (el().textContent !== '📌') throw new Error(`expected pin, got "${el().textContent}"`);
            panel.destroy();

            // To-Do default (delete) -> nothing.
            ({ panel } = await makeManager(makeState(
                [T('e', false, { autoClear: { cycle: false, todo: true } })],
                { deleteCheckedTasks: true })));
            if (shown()) throw new Error('to-do + delete is the default and should show nothing');
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('all-done state with mode-aware hint (manual vs todo)', async () => {
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([T('a', true)], { autoReset: false }));
            if (document.getElementById('focus-task-alldone').classList.contains('hidden')) {
                throw new Error('All-done block should be visible');
            }
            const manualHint = document.getElementById('focus-task-alldone-hint').textContent;
            panel.destroy();

            const { panel: p2 } = await makeManager(makeState([T('a', true)], { deleteCheckedTasks: true }));
            const todoHint = document.getElementById('focus-task-alldone-hint').textContent;
            if (manualHint === todoHint) throw new Error('Manual and todo hints should differ (D5)');
            p2.destroy();
        } finally { host.remove(); }
    });

    // Dec 2026 review: the card said "Use the cycle button" and the user still
    // had to find it at the bottom right. The card now carries it.
    await test('the finished card offers Complete Cycle (Manual Cycle) and Clear Completed Tasks (To-Do), with their glyphs, in place of the hint', async () => {
        const host = buildPanelFixture();
        const action = () => host.querySelector('#focus-task-alldone-action');
        const hint = () => host.querySelector('#focus-task-alldone-hint');
        try {
            const { panel } = await makeManager(makeState([T('a', true)], { autoReset: false }));
            if (action().classList.contains('hidden')) throw new Error('no button in Manual Cycle');
            if (!hint().classList.contains('hidden')) throw new Error('the hint still shows beside the button');
            if (!action().textContent.includes(getLabel('action.completeCycle'))) throw new Error(`label: "${action().textContent}"`);
            if (!action().querySelector('.action-glyph-cycle')) throw new Error('no cycle glyph');
            if (!action().classList.contains('btn') || !action().classList.contains('btn-primary')) throw new Error('not on the button system');
            panel.destroy();

            const { panel: todo } = await makeManager(makeState([T('a', true)], { autoReset: false, deleteCheckedTasks: true }));
            if (!action().textContent.includes(getLabel('action.clearCompletedTasks'))) throw new Error(`To-Do label: "${action().textContent}"`);
            if (!action().querySelector('.action-glyph-broom')) throw new Error('no broom glyph');
            todo.destroy();
        } finally { host.remove(); }
    });

    await test('no button in Auto Cycle (it resets itself) or on an empty routine; the hint stays', async () => {
        const host = buildPanelFixture();
        const action = () => host.querySelector('#focus-task-alldone-action');
        const hint = () => host.querySelector('#focus-task-alldone-hint');
        try {
            const { panel } = await makeManager(makeState([T('a', true)], { autoReset: true }));
            if (!action().classList.contains('hidden') || hint().classList.contains('hidden')) throw new Error('Auto Cycle offered a button');
            panel.destroy();
            const { panel: empty } = await makeManager(makeState([], { autoReset: false }));
            if (!action().classList.contains('hidden') || hint().classList.contains('hidden')) throw new Error('an empty routine offered a button');
            empty.destroy();
        } finally { host.remove(); }
    });

    await test('the card\'s button presses the same Complete / Clear button as everywhere else, and is let go on destroy', async () => {
        const host = buildPanelFixture();
        const completeAll = document.createElement('button');
        completeAll.id = 'completeAll';
        let pressed = 0;
        completeAll.addEventListener('click', () => { pressed++; });
        host.appendChild(completeAll);
        try {
            const { panel } = await makeManager(makeState([T('a', true)], { autoReset: false }));
            const action = host.querySelector('#focus-task-alldone-action');
            action.click();
            if (pressed !== 1) throw new Error(`#completeAll pressed ${pressed} times`);
            panel.destroy();
            action.click();
            if (pressed !== 1) throw new Error('the listener outlived destroy()');
        } finally { host.remove(); }
    });

    await test('empty routine shows the empty-state label', async () => {
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([]));
            const txt = document.getElementById('focus-task-alldone-text').textContent;
            if (!txt || txt.includes('complete')) throw new Error(`Expected empty-state text, got "${txt}"`);
            panel.destroy();
        } finally { host.remove(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">✅ Completion path (list-checkbox parity)</h4>';

    await test('complete button flips the real list checkbox, dispatches change, runs checkMiniCycle', async () => {
        const host = buildPanelFixture();
        try {
            let undoEnabled = 0, cycleChecked = null, changeFired = 0;
            const cb = addListTask(host, 'b');
            cb.addEventListener('change', () => changeFired++);
            const { panel } = await makeManager(makeState([T('b')]), {
                checkMiniCycle: (opts) => { cycleChecked = opts; },
                enableUndoSystemOnFirstInteraction: () => undoEnabled++
            });
            document.getElementById('focus-task-complete-btn').click();
            if (!cb.checked) throw new Error('List checkbox not checked');
            if (changeFired !== 1) throw new Error('change event not dispatched exactly once');
            if (undoEnabled !== 1) throw new Error('undo enable hook not called');
            if (!cycleChecked?.lastToggledElement) throw new Error('checkMiniCycle not called with lastToggledElement');
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('browsing a completed task shows uncheck label; button unchecks it', async () => {
        const host = buildPanelFixture();
        try {
            const cbA = addListTask(host, 'a', true);
            addListTask(host, 'b');
            const { panel } = await makeManager(makeState([T('a', true), T('b')]));
            // Browse back to the completed task
            document.getElementById('focus-task-prev-btn').click();
            const card = host.querySelector('.focus-task-card');
            if (!card.classList.contains('focus-task-completed')) throw new Error('Completed task should render dimmed (D4)');
            const btnLabel = document.getElementById('focus-task-complete-btn').textContent;
            document.getElementById('focus-task-complete-btn').click();
            if (cbA.checked) throw new Error('Button should UNCHECK a completed task');
            if (!btnLabel || btnLabel === '') throw new Error('Uncheck label missing');
            panel.destroy();
        } finally { host.remove(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">‹ › Browse override (D3/D4)</h4>';

    await test('next/prev step through all tasks and clamp at ends (disabled buttons)', async () => {
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([T('a'), T('b'), T('c', true)]));
            const text = () => document.getElementById('focus-task-text').textContent;
            const next = document.getElementById('focus-task-next-btn');
            const prev = document.getElementById('focus-task-prev-btn');
            if (text() !== 'Task a') throw new Error('Should start at first incomplete');
            if (!prev.disabled) throw new Error('Prev should be disabled at index 0');
            next.click();
            if (text() !== 'Task b') throw new Error('Next should show Task b');
            next.click();
            if (text() !== 'Task c') throw new Error('Next should reach completed Task c (browse all, D4)');
            if (!next.disabled) throw new Error('Next should be disabled at the end');
            panel.destroy();
        } finally { host.remove(); }
    });

    // Dec 2026, reported by the user: skip ahead with ›, complete that task,
    // and ‹ did nothing. The real AppState notifies SYNCHRONOUSLY inside the
    // change, so the card redrew while the override still named the task just
    // completed, and only then was the override dropped — the card stayed on
    // that task while _step() worked from the first incomplete one (index 0,
    // nothing before it). The list checkbox here updates state the same way.
    // Until Dec 2026 the card went back to the first incomplete task here; it
    // now goes on to the task after the one completed (the task Task Timer's
    // Start the Next Task Automatically times next, utils/routineView.js).
    // What this has always pinned: the card and the arrows agree on where they are.
    await test('REGRESSION: completing a task reached with › goes on to the task after it, and the arrows work from it', async () => {
        const host = buildPanelFixture();
        try {
            const state = makeState([T('a'), T('b'), T('c')]);
            const { panel, AppState } = await makeManager(state);
            for (const id of ['a', 'b', 'c']) {
                addListTask(host, id).addEventListener('change', (e) => {
                    const old = structuredClone(state);
                    state.data.routine.r1.tasks.find(t => t.id === id).completed = e.target.checked;
                    AppState._emit(state, old);
                });
            }
            const text = () => document.getElementById('focus-task-text').textContent;
            const prev = document.getElementById('focus-task-prev-btn');
            document.getElementById('focus-task-next-btn').click();
            if (text() !== 'Task b') throw new Error(`› should show Task b, shows "${text()}"`);
            const next = document.getElementById('focus-task-next-btn');
            document.getElementById('focus-task-complete-btn').click();
            if (text() !== 'Task c') throw new Error(`after completing Task b the card should go on to Task c, it shows "${text()}"`);
            if (!next.disabled) throw new Error('› should be disabled on the last task — the card and the arrows disagree about where they are');
            prev.click();
            if (text() !== 'Task b') throw new Error(`‹ from Task c should reach Task b, shows "${text()}"`);
            prev.click();
            if (text() !== 'Task a') throw new Error(`‹ should step back to Task a, shows "${text()}"`);
            // Completing the last one left comes back for the task skipped above.
            next.click(); next.click();
            if (text() !== 'Task c') throw new Error(`› › should reach Task c, shows "${text()}"`);
            document.getElementById('focus-task-complete-btn').click();
            if (text() !== 'Task a') throw new Error(`after completing Task c the card should come back to Task a, it shows "${text()}"`);
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('a task checked off in the list moves the card on from it, as the timer goes on from the task it timed', async () => {
        const host = buildPanelFixture();
        try {
            const state = makeState([T('a'), T('b'), T('c')]);
            const { panel, AppState } = await makeManager(state);
            const text = () => document.getElementById('focus-task-text').textContent;
            const check = (ids) => {
                const old = structuredClone(state);
                ids.forEach(id => { state.data.routine.r1.tasks.find(t => t.id === id).completed = true; });
                AppState._emit(state, old);
            };
            if (text() !== 'Task a') throw new Error(`fixture: the card should start on Task a, shows "${text()}"`);
            check(['b']);
            if (text() !== 'Task c') throw new Error(`after Task b is checked off in the list the card should go on to Task c, it shows "${text()}"`);
            check(['c']);
            if (text() !== 'Task a') throw new Error(`after Task c the card should come back for Task a, it shows "${text()}"`);
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('REGRESSION: leaving the panel (clearOverride) redraws the card on the first incomplete task', async () => {
        // Same fault line, other door: statsPanelGestures clears the override
        // when the carousel leaves this panel, and nothing redraws on return.
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([T('a'), T('b'), T('c')]));
            const text = () => document.getElementById('focus-task-text').textContent;
            document.getElementById('focus-task-next-btn').click();
            document.getElementById('focus-task-next-btn').click();
            if (text() !== 'Task c') throw new Error(`fixture: › › should show Task c, shows "${text()}"`);
            panel.clearOverride();
            if (text() !== 'Task a') throw new Error(`after clearOverride the card should show Task a, it shows "${text()}"`);
            if (!document.getElementById('focus-task-prev-btn').disabled) throw new Error('‹ should be disabled on the first task');
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('override resets on routine switch', async () => {
        const host = buildPanelFixture();
        try {
            const { panel, AppState } = await makeManager(makeState([T('a'), T('b')]));
            document.getElementById('focus-task-next-btn').click();
            if (document.getElementById('focus-task-text').textContent !== 'Task b') throw new Error('Override not applied');
            const oldState = AppState.get();
            const newState = makeState([T('x'), T('y')], { cycleId: 'r2' });
            AppState._emit(newState, oldState);
            if (document.getElementById('focus-task-text').textContent !== 'Task x') {
                throw new Error('Routine switch should clear override and show new first incomplete');
            }
            panel.destroy();
        } finally { host.remove(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🎉 Cycle reset + celebration (D5)</h4>';

    await test('cycleCount bump while visible plays celebration, then renders task 1', async () => {
        const host = buildPanelFixture();
        try {
            const { panel, AppState } = await makeManager(makeState([T('a', true), T('b', true)]));
            document.getElementById('focus-task-panel').classList.add('show'); // panel visible
            // Shorten the celebration for the test
            const origCelebrate = panel._celebrate.bind(panel);
            panel._celebrate = (summary) => origCelebrate(summary, 30);

            const oldState = AppState.get();
            const newState = makeState([T('a'), T('b')], { cycleCount: 1 });
            AppState._emit(newState, oldState);

            if (document.getElementById('focus-task-celebration').classList.contains('hidden')) {
                throw new Error('Celebration should be visible after cycleCount bump');
            }
            await new Promise(r => setTimeout(r, 80));
            if (!document.getElementById('focus-task-celebration').classList.contains('hidden')) {
                throw new Error('Celebration should end after its duration');
            }
            if (document.getElementById('focus-task-text').textContent !== 'Task a') {
                throw new Error('Should render task 1 after celebration');
            }
            panel.destroy();
        } finally { host.remove(); }
    });

    // Dec 2026: the card shows what the finished cycle did, in place of the
    // green check badge. The reset is saved BEFORE the count goes up, so the
    // summary comes from the last state in which tasks were done.
    await test('the celebration says the cycle\'s number, the tasks done and the tasks cleared, and glows', async () => {
        const host = buildPanelFixture();
        try {
            const { panel, AppState } = await makeManager(makeState([T('a'), T('b'), T('c')], { cycleCount: 4 }));
            document.getElementById('focus-task-panel').classList.add('show');
            let prev = AppState.get();
            const step = (next) => { AppState._emit(next, prev); prev = next; };
            step(makeState([T('a', true), T('b', true), T('c', true)], { cycleCount: 4 }));
            step(makeState([T('a'), T('b')], { cycleCount: 4 }));            // the reset: c cleared, a + b unchecked
            step(makeState([T('a'), T('b')], { cycleCount: 5 }));            // the count goes up
            const lines = [...document.querySelectorAll('#focus-task-celebration-summary span')].map(el => el.textContent);
            const expected = [
                getLabel('focusTask.summaryCycle', { vars: { count: 5 } }),
                getLabel('focusTask.summaryDone', { vars: { count: 3, noun: getLabel('noun.task', { count: 3 }) } }),
                getLabel('focusTask.summaryCleared', { vars: { count: 1 } })
            ];
            if (lines.join('|') !== expected.join('|')) throw new Error(`summary reads ${JSON.stringify(lines)}, expected ${JSON.stringify(expected)}`);
            const card = document.querySelector('.focus-task-card');
            if (!card.classList.contains('focus-task-card--celebrating')) throw new Error('the card does not glow');
            const markEl = document.getElementById('focus-task-celebration-mark');
            if (!markEl.textContent.includes('✔') || markEl.classList.contains('focus-task-celebration--clear')) throw new Error(`no check on the card: "${markEl.textContent}"`);
            card.click();   // a tap ends it sooner
            if (card.classList.contains('focus-task-card--celebrating') || !document.getElementById('focus-task-celebration').classList.contains('hidden')) throw new Error('a tap did not end the celebration');
            if (document.getElementById('focus-task-text').textContent !== 'Task a') throw new Error('task 1 not shown after the tap');
            panel.destroy();
        } finally { host.remove(); }
    });

    // To-Do mode's list never clears by itself: it waits for Clear, which does
    // not count a cycle. Clear tells the card (EVENTS.TASKS_CLEARED).
    await test('To-Do mode\'s Clear: the card says how many were cleared, under the broom, on a card though the routine is empty', async () => {
        const host = buildPanelFixture();
        try {
            const todo = { deleteCheckedTasks: true, autoReset: false };
            const { panel, AppState } = await makeManager(makeState([T('a', true), T('b', true)], todo));
            document.getElementById('focus-task-panel').classList.add('show');
            const prev = AppState.get();
            const cleared = makeState([], todo);
            AppState._emit(cleared, prev);            // the Clear's save
            document.dispatchEvent(new CustomEvent('tasks:cleared', { detail: { routineId: 'r1', count: 2 } }));
            const title = document.getElementById('focus-task-celebration-text').textContent;
            const expected = getLabel('focusTask.summaryClearedTodo', { vars: { count: 2, noun: getLabel('noun.task', { count: 2 }) } });
            if (title !== expected) throw new Error(`reads "${title}", expected "${expected}"`);
            const card = document.querySelector('.focus-task-card');
            if (card.classList.contains('focus-task-empty')) throw new Error('the summary has no card under it');
            const mark = document.getElementById('focus-task-celebration-mark');
            if (!mark.querySelector('svg[data-full-color]') || !mark.classList.contains('focus-task-celebration--clear')) throw new Error(`a To-Do clear should show the clear badge's broom: ${mark.outerHTML}`);
            card.click();
            if (!card.classList.contains('focus-task-empty')) throw new Error('the empty state did not come back after the summary');
            document.getElementById('focus-task-panel').classList.remove('show');
            document.dispatchEvent(new CustomEvent('tasks:cleared', { detail: { routineId: 'r1', count: 1 } }));
            if (card.classList.contains('focus-task-card--celebrating')) throw new Error('celebrated while the Task tab was not showing');
            panel.destroy();
            document.getElementById('focus-task-panel').classList.add('show');
            document.dispatchEvent(new CustomEvent('tasks:cleared', { detail: { routineId: 'r1', count: 1 } }));
            if (card.classList.contains('focus-task-card--celebrating')) throw new Error('destroy did not remove the tasks:cleared listener');
        } finally { host.remove(); }
    });

    await test('no celebration when panel is not visible — straight re-render', async () => {
        const host = buildPanelFixture();
        try {
            const { panel, AppState } = await makeManager(makeState([T('a', true)]));
            const oldState = AppState.get();
            AppState._emit(makeState([T('a')], { cycleCount: 1 }), oldState);
            if (!document.getElementById('focus-task-celebration').classList.contains('hidden')) {
                throw new Error('Hidden panel must not celebrate');
            }
            if (document.getElementById('focus-task-text').textContent !== 'Task a') {
                throw new Error('Should re-render to task 1 silently');
            }
            panel.destroy();
        } finally { host.remove(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">📱 Vertical swipe-to-skip (Phase 3)</h4>';

    await test('swipe up steps to next task; swipe down steps back', async () => {
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([T('a'), T('b'), T('c')]));
            const text = () => document.getElementById('focus-task-text').textContent;
            const el = document.getElementById('focus-task-panel');
            // Simulate through the real handlers with fake touch payloads
            panel._onPanelTouchStart({ target: el, touches: [{ clientX: 100, clientY: 400 }] });
            panel._onPanelTouchMove({ touches: [{ clientX: 102, clientY: 300 }] }); // dy=-100 → up
            if (text() !== 'Task b') throw new Error(`Swipe up should show next task, got "${text()}"`);
            panel._onPanelTouchStart({ target: el, touches: [{ clientX: 100, clientY: 300 }] });
            panel._onPanelTouchMove({ touches: [{ clientX: 98, clientY: 420 }] });  // dy=+120 → down
            if (text() !== 'Task a') throw new Error(`Swipe down should step back, got "${text()}"`);
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('diagonal and sub-threshold moves do not skip; one step per gesture', async () => {
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([T('a'), T('b'), T('c')]));
            const text = () => document.getElementById('focus-task-text').textContent;
            const el = document.getElementById('focus-task-panel');
            // Predominantly horizontal (dy 80 < dx 100 * 1.5) → no skip
            panel._onPanelTouchStart({ target: el, touches: [{ clientX: 100, clientY: 400 }] });
            panel._onPanelTouchMove({ touches: [{ clientX: 200, clientY: 320 }] });
            if (text() !== 'Task a') throw new Error('Diagonal move must not skip');
            // Sub-threshold vertical → no skip
            panel._onPanelTouchStart({ target: el, touches: [{ clientX: 100, clientY: 400 }] });
            panel._onPanelTouchMove({ touches: [{ clientX: 100, clientY: 360 }] });
            if (text() !== 'Task a') throw new Error('Sub-threshold move must not skip');
            // One step per gesture: continuing the same gesture must not double-step
            panel._onPanelTouchStart({ target: el, touches: [{ clientX: 100, clientY: 500 }] });
            panel._onPanelTouchMove({ touches: [{ clientX: 100, clientY: 400 }] });
            panel._onPanelTouchMove({ touches: [{ clientX: 100, clientY: 250 }] });
            if (text() !== 'Task b') throw new Error('A single gesture must step exactly once');
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('swipes starting on buttons are ignored', async () => {
        const host = buildPanelFixture();
        try {
            const { panel } = await makeManager(makeState([T('a'), T('b')]));
            const btn = document.getElementById('focus-task-complete-btn');
            panel._onPanelTouchStart({ target: btn, touches: [{ clientX: 100, clientY: 400 }] });
            panel._onPanelTouchMove({ touches: [{ clientX: 100, clientY: 250 }] });
            if (document.getElementById('focus-task-text').textContent !== 'Task a') {
                throw new Error('Swipe starting on a button must not skip');
            }
            panel.destroy();
        } finally { host.remove(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">📊 Usage metric (Phase 3)</h4>';

    await test('card completion increments userProgress.focusTaskCompletions; uncheck does not', async () => {
        const host = buildPanelFixture();
        try {
            addListTask(host, 'a');
            const { panel, AppState } = await makeManager(makeState([T('a'), T('b')]));
            document.getElementById('focus-task-complete-btn').click();
            if (AppState.get().userProgress?.focusTaskCompletions !== 1) {
                throw new Error('Completion through the card should count');
            }
            // Browse back to the (now checked in DOM) task and uncheck it —
            // simulate state agreement first
            AppState.get().data.routine.r1.tasks[0].completed = true;
            panel.render();
            document.getElementById('focus-task-prev-btn').click();
            document.getElementById('focus-task-complete-btn').click(); // uncheck path
            if (AppState.get().userProgress?.focusTaskCompletions !== 1) {
                throw new Error('Unchecking must not increment the completion metric');
            }
            panel.destroy();
        } finally { host.remove(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🧹 Lifecycle</h4>';

    await test('priority accent variable set for high-priority task, removed otherwise', async () => {
        const host = buildPanelFixture();
        try {
            // Stored as habit-tracker's dark red; the routine is classic, so the
            // card shows classic's High — the same colour the task row shows.
            const { panel, AppState } = await makeManager(makeState([T('a', false, { priority: 'high' })]));
            const card = host.querySelector('.focus-task-card');
            if (card.style.getPropertyValue('--focus-task-priority') !== '#dc3545') {
                throw new Error(`Priority var should be classic's High, got ${card.style.getPropertyValue('--focus-task-priority')}`);
            }
            const themed = makeState([T('a', false, { priority: 'medium' })]);
            themed.data.routine.r1.theme = 'habit-tracker';
            AppState._emit(themed, AppState.get());
            if (card.style.getPropertyValue('--focus-task-priority') !== '#7a4d00') {
                throw new Error(`Medium under habit-tracker should be #7a4d00, got ${card.style.getPropertyValue('--focus-task-priority')}`);
            }
            const oldState = AppState.get();
            AppState._emit(makeState([T('a')]), oldState);
            if (card.style.getPropertyValue('--focus-task-priority')) {
                throw new Error('Priority var should be removed for normal task');
            }
            panel.destroy();
        } finally { host.remove(); }
    });

    await test('destroy unsubscribes, removes listeners, clears timers; re-init works', async () => {
        const host = buildPanelFixture();
        try {
            const { panel, AppState } = await makeManager(makeState([T('a')]));
            if (AppState._subCount() !== 1) throw new Error('Should be subscribed after init');
            panel.destroy();
            if (AppState._subCount() !== 0) throw new Error('destroy should unsubscribe');
            if (panel.initialized) throw new Error('destroy should clear initialized');
            const before = document.getElementById('focus-task-text').textContent;
            document.getElementById('focus-task-next-btn').click();
            if (document.getElementById('focus-task-text').textContent !== before) {
                throw new Error('Listeners should be removed after destroy');
            }
            await panel.init();
            if (!panel.initialized || AppState._subCount() !== 1) throw new Error('Re-init after destroy failed');
            panel.destroy();
        } finally { host.remove(); }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🔌 Plugins on the card</h4>';

    /** A state with a plugin 'demo' shown in routine r1 (pluginData's namespace shape). */
    const withDemoPlugin = (state) => ({
        ...state,
        plugins: { demo: { requestedEnabled: true, enabledRoutineIds: ['r1'], lastUsedPluginVersion: '1.0.0', dataVersion: 1, data: null } }
    });

    await test('a plugin\'s task button is drawn LABELLED below the arrows, acts on the shown task, and keeps focus when pressed', async () => {
        const host = buildPanelFixture();
        let running = null;
        const unregister = registerTaskOption({
            id: 'demo.timer', pluginId: 'demo',
            icon: (ctx) => (running === ctx.taskId ? 'pause' : 'play'),
            labelKey: (ctx) => (running === ctx.taskId ? 'plugin.taskTimerPause' : 'plugin.taskTimerStart'),
            isPressed: (ctx) => running === ctx.taskId,
            onClick: (ctx) => { running = running === ctx.taskId ? null : ctx.taskId; }
        });
        let panel = null;
        try {
            const made = await makeManager(withDemoPlugin(makeState([T('a'), T('b')])));
            panel = made.panel;
            const { AppState } = made;
            host.querySelector('#focus-task-panel').inert = false;   // the showing panel (an inert one cannot take focus)
            const button = () => host.querySelector('#focus-task-plugin-actions [data-plugin-option="demo.timer"]');
            const complete = host.querySelector('#focus-task-complete-btn');
            if (!button()) throw new Error('no plugin button on the card');
            if (button().textContent.trim() !== getLabel('plugin.taskTimerStart')) throw new Error(`label "${button().textContent.trim()}"`);
            if (!button().classList.contains('btn') || !button().classList.contains('btn-secondary')) throw new Error('not on the button system');
            if (button().hasAttribute('aria-pressed')) throw new Error('a labelled button that renames itself should not also be a pressed toggle');
            if (complete.compareDocumentPosition(button()) !== Node.DOCUMENT_POSITION_FOLLOWING) throw new Error('not under Complete task');
            // Below the arrows, so Complete task and the arrows keep their place with or without plugins.
            if (host.querySelector('#focus-task-next-btn').compareDocumentPosition(button()) !== Node.DOCUMENT_POSITION_FOLLOWING) throw new Error('not below the arrows');
            if (button().classList.contains('btn-icon')) throw new Error('a button with no note of its own stays labelled');
            const pressed = button();
            pressed.focus();
            pressed.click();
            await new Promise(resolve => setTimeout(resolve, 0));
            if (running !== 'a') throw new Error(`acted on ${running}, expected the shown task a`);
            AppState._emit(AppState.get(), AppState.get());   // the plugin's write redraws the card
            if (button() !== pressed) throw new Error('the button was rebuilt on redraw (keyboard focus lost)');
            if (document.activeElement !== pressed) throw new Error('focus left the button');
            if (pressed.textContent.trim() !== getLabel('plugin.taskTimerPause')) throw new Error('the label did not follow the state');
            // Browsing to the next task: the button now acts on that task.
            host.querySelector('#focus-task-next-btn').click();
            if (button()._pluginOptionContext.taskId !== 'b') throw new Error('the button did not follow the shown task');
            if (button().textContent.trim() !== getLabel('plugin.taskTimerStart')) throw new Error('task b is not running, so Start');
        } finally { panel?.destroy(); unregister(); host.remove(); }
    });

    // Dec 2026: the celebration hid the card's task parts from its own copy of
    // render()'s list, which lacked the plugin buttons — "Start timer" sat on
    // the cycle-complete card.
    await test('the celebration hides the plugins\' task buttons, and the next task gets them back', async () => {
        const host = buildPanelFixture();
        const unregister = registerTaskOption({ id: 'demo.celebrate', pluginId: 'demo', icon: 'play', labelKey: 'plugin.taskTimerStart', onClick: () => {} });
        let panel = null;
        try {
            const made = await makeManager(withDemoPlugin(makeState([T('a', true), T('b', true)])));
            panel = made.panel;
            const { AppState } = made;
            host.querySelector('#focus-task-panel').classList.add('show');
            const row = host.querySelector('#focus-task-plugin-actions');
            AppState._emit(withDemoPlugin(makeState([T('a'), T('b')])), AppState.get());
            if (!row.querySelector('[data-plugin-option="demo.celebrate"]') || row.classList.contains('hidden')) throw new Error('no plugin button on a task before the celebration');
            const origCelebrate = panel._celebrate.bind(panel);
            panel._celebrate = (summary) => origCelebrate(summary, 30);
            AppState._emit(withDemoPlugin(makeState([T('a'), T('b')], { cycleCount: 1 })), AppState.get());
            if (host.querySelector('#focus-task-celebration').classList.contains('hidden')) throw new Error('no celebration');
            if (!row.classList.contains('hidden')) throw new Error('the plugin button shows on the celebration');
            await new Promise(resolve => setTimeout(resolve, 80));
            if (host.querySelector('#focus-task-text').textContent !== 'Task a') throw new Error('task 1 not shown after the celebration');
            if (row.classList.contains('hidden') || !row.querySelector('[data-plugin-option="demo.celebrate"]')) throw new Error('the plugin button did not come back with the task');
        } finally { panel?.destroy(); unregister(); host.remove(); }
    });

    // Dec 2026: the Timer Strip sat under the summary in a style of its own;
    // its part now joins the summary line, and the strip waits for the task.
    await test('the celebration summary carries a plugin\'s phrase in the same style, also when it arrives just after', async () => {
        const host = buildPanelFixture();
        let timed = null;   // the plugin records the completed cycle a moment after the card draws
        const asked = [];
        const unregister = registerRoutineFooter({
            id: 'demo.summary', pluginId: 'demo', render: () => null,
            celebrationLine: ({ cycleNumber }) => { asked.push(cycleNumber); return timed; }
        });
        let panel = null;
        try {
            const made = await makeManager(withDemoPlugin(makeState([T('a'), T('b')], { cycleCount: 1 })));
            panel = made.panel;
            const { AppState } = made;
            host.querySelector('#focus-task-panel').classList.add('show');
            let prev = AppState.get();
            const step = (next) => { AppState._emit(next, prev); prev = next; };
            step(withDemoPlugin(makeState([T('a', true), T('b', true)], { cycleCount: 1 })));
            step(withDemoPlugin(makeState([T('a'), T('b')], { cycleCount: 1 })));   // the reset
            step(withDemoPlugin(makeState([T('a'), T('b')], { cycleCount: 2 })));   // the count goes up
            const parts = () => [...host.querySelectorAll('#focus-task-celebration-summary span')].map(el => el.textContent);
            const expected = [
                getLabel('focusTask.summaryCycle', { vars: { count: 2 } }),
                getLabel('focusTask.summaryDone', { vars: { count: 2, noun: getLabel('noun.task', { count: 2 }) } })
            ];
            if (parts().join('|') !== expected.join('|')) throw new Error(`summary before the plugin had it: ${JSON.stringify(parts())}`);
            if (!asked.includes(2)) throw new Error(`the plugin was not asked about cycle 2: ${JSON.stringify(asked)}`);
            timed = '1:00 timed';
            renderRoutineFooters(AppState.get());   // the plugin's redraw after its write
            if (parts().join('|') !== [...expected, '1:00 timed'].join('|')) throw new Error(`the late phrase is not in the summary: ${JSON.stringify(parts())}`);
            const first = host.querySelector('#focus-task-celebration-summary span');
            renderRoutineFooters(AppState.get());
            if (host.querySelector('#focus-task-celebration-summary span') !== first) throw new Error('an unchanged summary was redrawn');
            host.querySelector('.focus-task-card').click();   // the celebration ends
            const before = asked.length;
            renderRoutineFooters(AppState.get());
            if (asked.length !== before) throw new Error('asked again after the celebration ended');
        } finally { panel?.destroy(); unregister(); host.remove(); }
    });

    await test('no plugin shown in the routine: no button, and the card carries no plugin markup', async () => {
        const host = buildPanelFixture();
        const unregister = registerTaskOption({ id: 'demo.idle', pluginId: 'demo', icon: 'play', labelKey: 'plugin.taskTimerStart', onClick: () => {} });
        try {
            const { panel } = await makeManager(makeState([T('a')]));   // no plugins section
            if (host.querySelector('#focus-task-plugin-actions').children.length !== 0) throw new Error('a button for a plugin not shown here');
            panel.destroy();
        } finally { unregister(); host.remove(); }
    });

    await test('the card is a note host: the shown task\'s note joins the indicators row, and goes with the task', async () => {
        const host = buildPanelFixture();
        const unregister = registerTaskNote({
            id: 'demo.note', pluginId: 'demo',
            render: ({ taskId }, existing) => {
                if (taskId !== 'a') return null;
                const note = existing || document.createElement('span');
                note.textContent = '0:42';
                return note;
            }
        });
        try {
            const { panel, AppState, setState } = await makeManager(withDemoPlugin(makeState([T('a'), T('b')])));
            const card = host.querySelector('.focus-task-card');
            if (card.dataset.taskId !== 'a') throw new Error('the card does not carry the shown task\'s id');
            const note = host.querySelector('.focus-task-indicators .task-notes .task-note');
            if (!note || note.textContent !== '0:42') throw new Error('the note is not in the indicators row');
            host.querySelector('#focus-task-next-btn').click();
            if (host.querySelector('.focus-task-card .task-note')) throw new Error('task b has no time, but a note stayed');
            // All done: no task on the card, no note, no id.
            setState(withDemoPlugin(makeState([T('a', true), T('b', true)])));
            panel.clearOverride();
            panel.render();
            if ('taskId' in card.dataset || card.querySelector('.task-notes')) throw new Error('a note or id was left with no task shown');
            panel.destroy();
        } finally { unregister(); host.remove(); }
    });

    await test('a button\'s own note (noteId) sits beside it, not under the name, and the button is an icon only while that note shows', async () => {
        const host = buildPanelFixture();
        const times = { a: 0, b: 0 };
        const unregisterNote = registerTaskNote({
            id: 'demo.time', pluginId: 'demo',
            render: ({ taskId }, existing) => {
                if (!times[taskId]) return null;   // never timed: nothing, so the button keeps "Start timer"
                const note = existing || document.createElement('span');
                note.textContent = `0:0${times[taskId]}`;
                return note;
            }
        });
        const unregisterOption = registerTaskOption({
            id: 'demo.play', pluginId: 'demo', noteId: 'demo.time',
            icon: 'play', labelKey: 'plugin.taskTimerStart',
            onClick: (ctx) => { times[ctx.taskId] = 7; }
        });
        const settle = () => new Promise(resolve => setTimeout(resolve, 0));   // the slot watch is a MutationObserver
        let panel = null;
        try {
            const made = await makeManager(withDemoPlugin(makeState([T('a'), T('b')])));
            panel = made.panel;
            const button = () => host.querySelector('#focus-task-plugin-actions [data-plugin-option="demo.play"]');
            const slot = () => host.querySelector('#focus-task-plugin-actions [data-task-note-slot-for="demo.time"]');
            if (!slot() || slot().nextElementSibling !== button()) throw new Error('no slot for the note before its button');
            await settle();
            if (button().classList.contains('btn-icon')) throw new Error('no time yet, yet the button lost its label');
            if (button().textContent.trim() !== getLabel('plugin.taskTimerStart')) throw new Error(`label "${button().textContent.trim()}"`);
            button().click();
            await settle();
            made.AppState._emit(made.AppState.get(), made.AppState.get());   // the plugin's write redraws the card
            await settle();
            if (!slot().querySelector('.task-note') || slot().textContent !== '0:07') throw new Error('the time is not beside its button');
            if (host.querySelector('.focus-task-indicators .task-note')) throw new Error('the time is also under the name');
            if (!button().classList.contains('btn-icon')) throw new Error('beside its time the button should be an icon');
            if (button().getAttribute('aria-label') !== getLabel('plugin.taskTimerStart')) throw new Error('an icon button needs its name');
            // The next task has no time: its note goes, and the label comes back.
            host.querySelector('#focus-task-next-btn').click();
            await settle();
            if (slot().childElementCount !== 0) throw new Error('task b has no time, but a note stayed beside the button');
            if (button().classList.contains('btn-icon')) throw new Error('the label did not come back for an untimed task');
        } finally { panel?.destroy(); unregisterOption(); unregisterNote(); host.remove(); }
    });

    await test('panelIconOnly / panelMarkIcon: a definition with bad values is refused', async () => {
        const base = { pluginId: 'demo', icon: 'play', labelKey: 'plugin.taskTimerStart', onClick: () => {} };
        const bad = [
            { id: 'demo.bad1', panelIconOnly: 'yes' },
            { id: 'demo.bad2', panelMarkIcon: 'clock' },                       // a mark needs panelIconOnly
            { id: 'demo.bad3', panelIconOnly: true, panelMarkIcon: 7 }
        ];
        for (const fields of bad) {
            let refused = false;
            let unregister = null;
            try { unregister = registerTaskOption({ ...base, ...fields }); } catch { refused = true; }
            if (unregister) unregister();
            if (!refused) throw new Error(`accepted ${JSON.stringify(fields)}`);
        }
        const unregister = registerTaskOption({ ...base, id: 'demo.good', panelIconOnly: true, panelMarkIcon: 'clock' });
        unregister();
    });

    await test('panelIconOnly: icons without the label, named by aria-label; a mark makes a pill that becomes a round icon beside its note; one icon is round', async () => {
        const host = buildPanelFixture();
        const times = { a: 0 };
        const unregisterNote = registerTaskNote({
            id: 'demo.time', pluginId: 'demo',
            render: ({ taskId }, existing) => {
                if (!times[taskId]) return null;
                const note = existing || document.createElement('span');
                note.textContent = '0:03';
                return note;
            }
        });
        const unregisterPlay = registerTaskOption({
            id: 'demo.play', pluginId: 'demo', noteId: 'demo.time', panelIconOnly: true, panelMarkIcon: 'clock',
            icon: 'play', labelKey: 'plugin.taskTimerStart', onClick: (ctx) => { times[ctx.taskId] = 3; }
        });
        const unregisterAdd = registerTaskOption({
            id: 'demo.add', pluginId: 'demo', panelIconOnly: true,
            icon: 'hourglass', labelKey: 'plugin.taskTimerAddTimer', onClick: () => {}
        });
        const settle = () => new Promise(resolve => setTimeout(resolve, 0));
        let panel = null;
        try {
            const made = await makeManager(withDemoPlugin(makeState([T('a')])));
            panel = made.panel;
            await settle();
            const play = () => host.querySelector('#focus-task-plugin-actions [data-plugin-option="demo.play"]');
            const add = host.querySelector('#focus-task-plugin-actions [data-plugin-option="demo.add"]');
            if (play().textContent.trim() !== '') throw new Error('the label is drawn');
            if (play().getAttribute('aria-label') !== getLabel('plugin.taskTimerStart') || play().title !== getLabel('plugin.taskTimerStart')) throw new Error('not named');
            if (play().querySelectorAll('.icon').length !== 2 || !play().querySelector('.plugin-task-btn-mark')) throw new Error('the clock mark and the play are not both drawn');
            if (play().classList.contains('btn-icon')) throw new Error('with a mark, before its note, it is a pill, not round');
            if (!add.classList.contains('btn-icon') || add.getAttribute('aria-label') !== getLabel('plugin.taskTimerAddTimer')) throw new Error('one icon alone: round and named');
            play().click();
            await settle();
            made.AppState._emit(made.AppState.get(), made.AppState.get());
            await settle();
            if (!play().classList.contains('btn-icon')) throw new Error('beside its time it is the round icon');
            // The mark's hiding is the panel's CSS: load it for this check.
            const css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = '../styles/components/focus-task-panel.css';
            await new Promise((resolve, reject) => { css.onload = resolve; css.onerror = reject; document.head.appendChild(css); });
            try {
                if (getComputedStyle(play().querySelector('.plugin-task-btn-mark')).display !== 'none') throw new Error('the mark shows beside the time');
            } finally { css.remove(); }
        } finally { panel?.destroy(); unregisterAdd(); unregisterPlay(); unregisterNote(); host.remove(); }
    });

    await test('a note drawn before its button\'s slot existed moves beside the button once the slot is made (reload into the Task panel)', async () => {
        const host = buildPanelFixture();
        const unregisterNote = registerTaskNote({
            id: 'demo.time', pluginId: 'demo',
            render: (ctx, existing) => {
                const note = existing || document.createElement('span');
                note.textContent = '0:07';
                return note;
            }
        });
        let unregisterOption = () => {};
        const settle = () => new Promise(resolve => setTimeout(resolve, 0));
        let panel = null;
        try {
            // The card is drawn while the plugin's note is known but its button is not yet:
            // the note has nowhere but the line under the name.
            const made = await makeManager(withDemoPlugin(makeState([T('a')])));
            panel = made.panel;
            if (!host.querySelector('.focus-task-indicators .task-note')) throw new Error('setup: the note was not drawn under the name first');
            unregisterOption = registerTaskOption({
                id: 'demo.play', pluginId: 'demo', noteId: 'demo.time',
                icon: 'play', labelKey: 'plugin.taskTimerStart', onClick: () => {}
            });
            made.AppState._emit(made.AppState.get(), made.AppState.get());   // the next redraw makes the slot
            await settle();
            const slot = host.querySelector('#focus-task-plugin-actions [data-task-note-slot-for="demo.time"]');
            if (!slot || slot.textContent !== '0:07') throw new Error('the note did not move beside its button');
            if (host.querySelector('.focus-task-indicators .task-note')) throw new Error('the note stayed above Complete task');
            if (host.querySelector('.focus-task-indicators .task-notes')) throw new Error('its empty line was left under the name');
        } finally { panel?.destroy(); unregisterOption(); unregisterNote(); host.remove(); }
    });

    await test('the plugin footer (Timer Strip) moves to this card while the Task panel is showing in Focus View, and back', async () => {
        const host = buildPanelFixture();
        const routineCard = document.createElement('div');
        routineCard.className = 'task-card ftp-test-routine-card';
        document.body.appendChild(routineCard);
        const strip = document.createElement('div');
        strip.className = 'ftp-test-strip';
        const unregister = registerRoutineFooter({ id: 'demo.strip', pluginId: 'demo', render: () => strip });
        try {
            const { panel } = await makeManager(withDemoPlugin(makeState([T('a')])));
            const panelEl = host.querySelector('#focus-task-panel');
            const where = () => (strip.closest('.focus-task-card') ? 'task panel' : strip.closest('.ftp-test-routine-card') ? 'routine card' : 'nowhere');
            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: {} }));
            if (where() !== 'routine card') throw new Error(`Home View: strip in ${where()}`);
            document.body.classList.add('focus-mode');
            panelEl.inert = false;
            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: {} }));
            if (where() !== 'task panel') throw new Error(`Task panel showing: strip in ${where()}`);
            panelEl.inert = true;
            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: {} }));
            if (where() !== 'routine card') throw new Error(`Routine panel showing: strip in ${where()}`);
            panel.destroy();
            panelEl.inert = false;
            document.dispatchEvent(new CustomEvent('panelCarousel:changed', { detail: {} }));
            if (where() !== 'routine card') throw new Error('destroy did not remove the panel listener');
        } finally {
            document.body.classList.remove('focus-mode');
            unregister();
            document.getElementById('routine-footer-slot')?.remove();
            routineCard.remove();
            host.remove();
        }
    });

    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    return { passed: passed.count, total: total.count };
}
