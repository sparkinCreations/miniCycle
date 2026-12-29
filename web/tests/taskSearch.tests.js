/**
 * TaskSearch Tests
 * Tests for modules/ui/taskSearch.js
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

import { getLabel } from '../modules/labels/labelResolver.js';

export async function runTaskSearchTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/ui/taskSearch.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>TaskSearch Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('setTaskSearchDependencies is exported as a function', () => {
        if (typeof mod.setTaskSearchDependencies !== 'function') throw new Error('Missing export');
    });

    await test('importing the module does not initialize it or resolve its deps (no import-time self-init)', async () => {
        // The module loader wires deps and THEN calls initTaskSearch(). A self-init on
        // import ran before any dep existed: every boot warned "missing required deps",
        // the loader's init hit the isInitialized guard, and the listeners were
        // attached without safeAddEventListener. A fresh instance must import silently.
        const warned = [];
        const origWarn = console.warn;
        console.warn = (...args) => { warned.push(args.map(String).join(' ')); };
        try {
            await import(`../modules/ui/taskSearch.js?v=selfinit-${Date.now()}`);
            await new Promise(r => setTimeout(r, 20));
        } finally {
            console.warn = origWarn;
        }
        const hit = warned.find(w => /TaskSearch missing required deps/.test(w));
        if (hit) throw new Error(`import resolved deps before wiring: ${hit}`);
    });

    await test('initTaskSearch is exported as a function', () => {
        if (typeof mod.initTaskSearch !== 'function') throw new Error('Missing export');
    });

    await test('updateSearchVisibility is exported as a function', () => {
        if (typeof mod.updateSearchVisibility !== 'function') throw new Error('Missing export');
    });

    await test('getTaskCount is exported as a function', () => {
        if (typeof mod.getTaskCount !== 'function') throw new Error('Missing export');
    });

    await test('resetSearch is exported as a function', () => {
        if (typeof mod.resetSearch !== 'function') throw new Error('Missing export');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ DI Setup</h4>';

    await test('setTaskSearchDependencies accepts an object without throwing', () => {
        mod.setTaskSearchDependencies({});
    });

    await test('setTaskSearchDependencies accepts mock dependencies', () => {
        mod.setTaskSearchDependencies({
            getElementById: (id) => document.getElementById(id),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            getBody: () => document.body,
            safeAddEventListener: () => {}
        });
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('getTaskCount returns a number', () => {
        const count = mod.getTaskCount();
        if (typeof count !== 'number') throw new Error('getTaskCount should return a number, got ' + typeof count);
    });

    await test('resetSearch does not throw when not initialized', () => {
        try {
            mod.resetSearch();
        } catch (e) {
            throw new Error('resetSearch should not throw: ' + e.message);
        }
    });

    await test('setTaskSearchDependencies handles null gracefully', () => {
        try {
            mod.setTaskSearchDependencies(null);
        } catch (e) {
            // Acceptable to throw on null — should not crash the module
        }
    });

    // ============================================
    // ============================================
    // 🔁 reapplyActiveFilter — survives a re-render
    //
    // Filtering is inline `display: none`; sorting is DOM node order. Both live
    // ONLY in the DOM, so taskRenderer's replaceChildren discards them and a
    // task appended by taskCRUD is never judged against the query. Callers
    // invoke this after the DOM settles.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔁 reapplyActiveFilter</h4>';

    // Priority chip + sort read the task's level from state through a real
    // VocabThemeManager (classic routine).
    const themesMod = await import(`../modules/labels/themes.js?v=${cacheBuster}`);
    // The AppState surface taskSearch uses: get, plus subscribe/unsubscribe for
    // the re-filter on a task change. emit() stands in for notifyListeners.
    const stateWith = (tasks) => {
        const state = {
            settings: { defaultTheme: 'classic' },
            data: { routine: { r1: { tasks, theme: 'classic' } } },
            appState: { activeRoutineId: 'r1' }
        };
        const listeners = new Map();
        const writes = [];
        return {
            get: () => state,
            // Runs the producer on the live state, like AppState.update, and
            // records each write's options (the saved view must be a system write).
            update: (producer, immediate, options) => {
                const before = structuredClone(state);
                producer(state);
                writes.push({ immediate, options });
                listeners.forEach(fn => fn(state, before));
                return Promise.resolve();
            },
            writes,
            subscribe: (key, fn) => { listeners.set(key, fn); },
            unsubscribe: (key) => listeners.delete(key),
            listenerCount: () => listeners.size,
            emit: () => listeners.forEach(fn => fn(state, state))
        };
    };
    const themes = (() => {
        themesMod.setVocabThemeManagerDependencies({ AppState: stateWith([]) });
        return new themesMod.VocabThemeManager();
    })();

    /** Fresh #taskList with three tasks; returns a per-task display reader. */
    function buildList() {
        document.getElementById('search-probe-root')?.remove();
        const root = document.createElement('div');
        root.id = 'search-probe-root';
        root.innerHTML = `
            <input id="task-search-input" type="text" />
            <ul id="taskList">
              <li class="task" data-task-id="a"><span class="task-text">reset the kitchen</span></li>
              <li class="task" data-task-id="b"><span class="task-text">walk dog</span></li>
              <li class="task" data-task-id="c"><span class="task-text">call mum</span></li>
            </ul>`;
        document.body.appendChild(root);
        mod.setTaskSearchDependencies({
            AppState: stateWith([{ id: 'a', text: 'reset the kitchen' }, { id: 'b', text: 'walk dog' }, { id: 'c', text: 'call mum' }]),
            vocabThemeManager: themes,
            getElementById: (id) => document.getElementById(id),
            querySelectorAll: (s) => document.querySelectorAll(s),
            getBody: () => document.body,
            safeAddEventListener: (el, e, fn) => el?.addEventListener(e, fn)
        });
        // The module takes up routine r1's view (clean), as it does at boot,
        // before any text is put in the box (a first sight of a routine shows
        // that routine's saved view).
        mod.reapplyActiveFilter();
        return {
            hidden: () => [...root.querySelectorAll('.task')].filter(el => el.style.display === 'none').length,
            setQuery: (v) => { document.getElementById('task-search-input').value = v; },
            cleanup: () => root.remove()
        };
    }

    // ── utils/taskSort.js: the comparator the chips and the Focus view share ──
    await test('taskSort: A–Z ignores leading emoji and case, ties keep routine order', async () => {
        const { sortTasksBySort, compareTasksBySort } = await import(`../modules/utils/taskSort.js?v=${cacheBuster}`);
        const tasks = [{ id: 'z', text: '🦓 Zebra' }, { id: 'b', text: 'banana' }, { id: 'a', text: '🍎 Apple' }, { id: 'b2', text: 'Banana' }];
        const order = sortTasksBySort(tasks, 'az').map(t => t.id).join(',');
        if (order !== 'a,b,b2,z') throw new Error(`az order: ${order}`);
        if (compareTasksBySort('default', tasks[0], tasks[1]) !== 0) throw new Error('default must not reorder');
        if (sortTasksBySort(tasks, 'default').map(t => t.id).join(',') !== 'z,b,a,b2') throw new Error('default keeps routine order');
    });

    await test('REGRESSION: taskSort A–Z reads numbers as numbers — "Task 2" before "Task 10"', async () => {
        const { sortTasksBySort } = await import(`../modules/utils/taskSort.js?v=${cacheBuster}`);
        const tasks = [{ id: '10', text: 'Task 10' }, { id: '2', text: 'Task 2' }, { id: '1', text: 'Task 1' }];
        const order = sortTasksBySort(tasks, 'az').map(t => t.id).join(',');
        if (order !== '1,2,10') throw new Error(`az order: ${order} (character order puts 10 before 2)`);
    });

    await test('taskSort: due date puts undated last; priority puts high first, none last', async () => {
        const { sortTasksBySort } = await import(`../modules/utils/taskSort.js?v=${cacheBuster}`);
        const dated = [{ id: 'n', text: 'n', dueDate: null }, { id: 'late', text: 'l', dueDate: '2026-12-01' }, { id: 'soon', text: 's', dueDate: '2026-11-01' }];
        const d = sortTasksBySort(dated, 'due-date').map(t => t.id).join(',');
        if (d !== 'soon,late,n') throw new Error(`due-date order: ${d}`);
        const prio = [{ id: 'none', text: 'x', priority: null }, { id: 'low', text: 'x', priority: 'low' }, { id: 'high', text: 'x', priority: 'high' }, { id: 'med', text: 'x', priority: 'medium' }];
        const p = sortTasksBySort(prio, 'priority').map(t => t.id).join(',');
        if (p !== 'high,med,low,none') throw new Error(`priority order: ${p}`);
    });

    await test('taskSort: desc reverses the values but keeps the empties last', async () => {
        const { sortTasksBySort } = await import(`../modules/utils/taskSort.js?v=${cacheBuster}`);
        const tasks = [{ id: 'z', text: 'Zebra' }, { id: 'b', text: 'banana' }, { id: 'a', text: 'Apple' }];
        const az = sortTasksBySort(tasks, 'az', 'desc').map(t => t.id).join(',');
        if (az !== 'z,b,a') throw new Error(`az desc: ${az}`);
        const dated = [{ id: 'n', text: 'n', dueDate: null }, { id: 'late', text: 'l', dueDate: '2026-12-01' }, { id: 'soon', text: 's', dueDate: '2026-11-01' }];
        const d = sortTasksBySort(dated, 'due-date', 'desc').map(t => t.id).join(',');
        if (d !== 'late,soon,n') throw new Error(`due-date desc should keep undated last: ${d}`);
        const prio = [{ id: 'none', text: 'x', priority: null }, { id: 'low', text: 'x', priority: 'low' }, { id: 'high', text: 'x', priority: 'high' }];
        const p = sortTasksBySort(prio, 'priority', 'desc').map(t => t.id).join(',');
        if (p !== 'low,high,none') throw new Error(`priority desc should keep no-priority last: ${p}`);
    });

    await test('reapplyActiveFilter is exported as a function', () => {
        if (typeof mod.reapplyActiveFilter !== 'function') throw new Error('Missing export');
    });

    await test('re-hides non-matching tasks after a render wiped the inline styles', () => {
        const list = buildList();
        try {
            list.setQuery('reset');
            // Simulates the post-replaceChildren state: query still in the box,
            // every task freshly rendered with no inline display.
            if (list.hidden() !== 0) throw new Error('precondition: nothing should be hidden yet');
            mod.reapplyActiveFilter();
            if (list.hidden() !== 2) {
                throw new Error(`Expected 2 non-matching tasks hidden, got ${list.hidden()}`);
            }
        } finally {
            list.setQuery('');
            mod.reapplyActiveFilter();
            list.cleanup();
        }
    });

    await test('a collapsed search that still filters shows "1 of 3" on the search button, and lets go when cleared', async () => {
        const list = buildList();
        // The button sits in its container inside the title row, as in miniCycle.html.
        const row = document.createElement('div');
        row.className = 'title-row';
        row.style.cssText = 'position:relative;width:320px';
        row.innerHTML = '<div id="task-search-container" style="position:absolute;right:4px;top:0;display:flex">'
            + '<button id="task-search-btn" data-label-aria-key="action.searchTasks" data-label-title-key="action.searchTasks">'
            + '<span class="task-search-count" aria-hidden="true"></span></button></div>';
        document.getElementById('search-probe-root').appendChild(row);
        const btn = row.querySelector('#task-search-btn');
        const count = btn.querySelector('.task-search-count');
        const settle = () => new Promise(resolve => setTimeout(resolve, 0));
        try {
            list.setQuery('reset');
            mod.reapplyActiveFilter();
            await settle();
            if (!btn.classList.contains('task-search-btn--filtering')) throw new Error('no mark while a search hides tasks');
            const vars = { shown: 1, total: 3 };
            if (count.textContent !== getLabel('action.searchShowingCount', { vars })) throw new Error(`count reads "${count.textContent}"`);
            if (btn.getAttribute('aria-label') !== getLabel('action.searchTasksFiltering', { vars })) throw new Error(`named "${btn.getAttribute('aria-label')}"`);
            // A label key re-read by the theme sweep without its numbers would print "{shown}".
            if (btn.dataset.labelAriaKey || btn.dataset.labelTitleKey) throw new Error('the theme sweep would re-read the name without its numbers');
            const reach = parseFloat(row.style.getPropertyValue('--title-search-reach'));
            const measured = Math.ceil(row.getBoundingClientRect().right - row.querySelector('#task-search-container').getBoundingClientRect().left);
            if (reach !== measured) throw new Error(`title reach ${reach}px, the button reaches ${measured}px`);
            list.setQuery('');
            mod.reapplyActiveFilter();
            await settle();
            if (btn.classList.contains('task-search-btn--filtering')) throw new Error('still marked with nothing filtered');
            if (count.textContent !== '') throw new Error('count left behind');
            if (btn.getAttribute('aria-label') !== getLabel('action.searchTasks')) throw new Error('name not restored');
            if (btn.dataset.labelAriaKey !== 'action.searchTasks') throw new Error('label key not put back for the theme sweep');
        } finally {
            list.setQuery('');
            mod.reapplyActiveFilter();
            list.cleanup();
        }
    });

    // ============================================
    // ↕️ Sort chips — Default restores the manual order
    //
    // Sorting is DOM node order; Default puts the rows back in the routine's
    // own order (state). Pressing Default is the ONLY way back to the order
    // the user arranged by hand, so a Default that does not restore silently
    // strands the list in the last sort's order.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">↕️ Sort chips</h4>';

    /** #taskList + the search/filter/sort chrome initTaskSearch needs, wired up. */
    function buildSortable() {
        document.getElementById('sort-probe-root')?.remove();
        const root = document.createElement('div');
        root.id = 'sort-probe-root';
        root.innerHTML = `
            <div id="task-search-container">
              <button id="task-search-btn"></button>
              <div id="task-search-input-row">
                <input id="task-search-input" type="text" />
                <button id="task-search-clear"></button>
              </div>
              <div id="task-filter-sort-row">
                <div class="filter-chip-group">
                  <button class="filter-chip active" data-filter="all" aria-pressed="true">All</button>
                </div>
                <div class="sort-chip-group">
                  <button class="sort-chip active" data-sort="default" aria-pressed="true">Default</button>
                  <button class="sort-chip" data-sort="az" aria-pressed="false">A-Z</button>
                </div>
              </div>
            </div>
            <ul id="taskList">
              <li class="task" data-task-id="a"><span class="task-text">zebra</span></li>
              <li class="task" data-task-id="b"><span class="task-text">apple</span></li>
              <li class="task" data-task-id="c"><span class="task-text">mango</span></li>
            </ul>`;
        document.body.appendChild(root);
        mod.setTaskSearchDependencies({
            AppState: stateWith([{ id: 'a', text: 'zebra' }, { id: 'b', text: 'apple' }, { id: 'c', text: 'mango' }]),
            vocabThemeManager: themes,
            getElementById: (id) => document.getElementById(id),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, e, fn) => el?.addEventListener(e, fn)
        });
        mod.resetSearch();          // clears any state a previous test left
        mod.destroyTaskSearch();    // and its listeners, so init wires THIS root
        mod.initTaskSearch();
        return {
            order: () => [...document.querySelectorAll('#taskList .task')].map(el => el.dataset.taskId).join(','),
            click: (sort) => document.querySelector(`.sort-chip[data-sort="${sort}"]`)?.click(),
            setQuery: (v) => { document.getElementById('task-search-input').value = v; },
            cleanup: () => { mod.resetSearch(); mod.destroyTaskSearch(); root.remove(); }
        };
    }

    await test('Default restores the manual order after a sort, with and without a query', () => {
        // ONE test, two phases, on ONE built list. initTaskSearch() guards on a
        // module-level isInitialized; buildSortable() calls destroyTaskSearch()
        // first so the chips it builds are the ones wired (until Dec 2026 there
        // was no full teardown and a second build bound nothing — a green test
        // asserting on a dead DOM).
        const list = buildSortable();
        try {
            const before = list.order();
            if (before !== 'a,b,c') throw new Error(`precondition: expected a,b,c got ${before}`);

            // --- no query ---
            list.click('az');
            if (list.order() !== 'b,c,a') {
                throw new Error(`A-Z should order apple,mango,zebra (b,c,a), got ${list.order()}`);
            }
            list.click('default');
            if (list.order() !== before) {
                throw new Error(`Default must restore ${before}, got ${list.order()} — ` +
                    'the captured order was cleared before the restore could use it');
            }

            // --- tapping the active chip again reverses it; Default is the way back ---
            list.click('az');
            list.click('az');
            if (list.order() !== 'a,c,b') {
                throw new Error(`a second tap on A-Z should reverse to zebra,mango,apple (a,c,b), got ${list.order()}`);
            }
            if (document.body.dataset.taskSortDirection !== 'desc') throw new Error('body.dataset.taskSortDirection should be desc');
            const azChip = document.querySelector('.sort-chip[data-sort="az"]');
            if (azChip.dataset.direction !== 'desc' || !/Z to A/.test(azChip.title)) {
                throw new Error(`the reversed chip should carry data-direction=desc and a Z-to-A tooltip; got ${azChip.dataset.direction} / "${azChip.title}"`);
            }
            list.click('default');
            if (list.order() !== before) throw new Error(`Default must restore ${before} after a reversed sort, got ${list.order()}`);
            if (document.body.dataset.taskSortDirection !== 'asc') throw new Error('Default resets the direction to asc');

            // --- the sorted view is flagged on <body> for the reorder guard ---
            list.click('az');
            if (!document.body.classList.contains('tasks-sorted')) {
                throw new Error('a non-default sort must set body.tasks-sorted (drag + arrows pause on it)');
            }
            list.click('default');
            if (document.body.classList.contains('tasks-sorted')) {
                throw new Error('returning to Default must clear body.tasks-sorted');
            }
            // --- query active: filtering is display:none, so filtered-out rows
            //     stay in the DOM and the restore must still reorder them ---
            list.setQuery('a');           // matches all three (zebra, apple, mango)
            list.click('az');
            if (list.order() !== 'b,c,a') {
                throw new Error(`A-Z should still sort with a query active, got ${list.order()}`);
            }
            list.click('default');
            if (list.order() !== before) {
                throw new Error(`Default must restore ${before} with a query active, got ${list.order()}`);
            }
        } finally {
            list.setQuery('');
            list.cleanup();
        }
    });

    await test('does nothing when no query, filter, or sort is active', () => {
        // The guard must NOT be read from the DOM: the "All" chip ships with
        // class="filter-chip active" in the markup, so a
        // querySelector('.filter-chip.active') test is always true and would
        // make this run a full DOM pass on every render.
        const list = buildList();
        try {
            list.setQuery('');
            const el = document.querySelector('#taskList .task');
            el.style.display = 'none';   // sentinel the function must not touch
            mod.reapplyActiveFilter();
            if (el.style.display !== 'none') {
                throw new Error('Expected an early return, but the DOM was rewritten');
            }
        } finally {
            list.cleanup();
        }
    });

    // ============================================
    // 🚩 Priority chip + "Priority First" — levels, from state
    //
    // Both used to read the DOM's high-priority class, which is only on/off:
    // Medium and Low tied with High, and sort kept manual order among them.
    // ============================================
    await test('Priority First orders High, Medium, Low, then none; the Priority chip hides only unflagged tasks', async () => {
        // A separate module instance, so this test's chips and deps cannot
        // meet another test's (written before destroyTaskSearch tore down fully).
        const fresh = await import(`../modules/ui/taskSearch.js?v=${cacheBuster}-priority`);
        document.getElementById('priority-probe-root')?.remove();
        const root = document.createElement('div');
        root.id = 'priority-probe-root';
        root.innerHTML = `
            <div id="task-search-container">
              <button id="task-search-btn"></button>
              <div id="task-search-input-row">
                <input id="task-search-input" type="text" />
                <button id="task-search-clear"></button>
              </div>
              <div id="task-filter-sort-row">
                <div class="filter-chip-group collapsed">
                  <button class="filter-chip active" data-filter="all" aria-pressed="true">All</button>
                  <button class="filter-chip" data-filter="priority" aria-pressed="false">Priority</button>
                </div>
                <div class="sort-chip-group">
                  <button class="sort-chip active" data-sort="default" aria-pressed="true">Default</button>
                  <button class="sort-chip" data-sort="priority" aria-pressed="false">Priority</button>
                </div>
              </div>
            </div>
            <ul id="taskList">
              <li class="task" data-task-id="low"><span class="task-text">low</span></li>
              <li class="task" data-task-id="none"><span class="task-text">none</span></li>
              <li class="task" data-task-id="high"><span class="task-text">high</span></li>
              <li class="task" data-task-id="medium"><span class="task-text">medium</span></li>
            </ul>`;
        document.body.appendChild(root);
        // No high-priority classes in the DOM on purpose: the answer must come from state.
        fresh.setTaskSearchDependencies({
            AppState: stateWith([
                { id: 'low', priority: 'low' },
                { id: 'none', priority: null },
                { id: 'high', priority: 'high' },   // habit-tracker's High
                { id: 'medium', priority: 'medium' }
            ]),
            vocabThemeManager: themes,
            getElementById: (id) => document.getElementById(id),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, e, fn) => el?.addEventListener(e, fn)
        });
        fresh.resetSearch();
        fresh.initTaskSearch();
        const order = () => [...document.querySelectorAll('#taskList .task')].map(el => el.dataset.taskId).join(',');
        const shown = () => [...document.querySelectorAll('#taskList .task')]
            .filter(el => el.style.display !== 'none').map(el => el.dataset.taskId).join(',');
        try {
            root.querySelector('.sort-chip[data-sort="priority"]').click();
            if (order() !== 'high,medium,low,none') {
                throw new Error(`Priority First should be high,medium,low,none — got ${order()}`);
            }
            const chip = root.querySelector('.filter-chip[data-filter="priority"]');
            chip.click();   // collapsed group: first click expands
            chip.click();   // second click selects
            if (shown() !== 'high,medium,low') {
                throw new Error(`Priority chip should show the three flagged tasks — got ${shown()}`);
            }
        } finally {
            fresh.resetSearch();
            root.remove();
        }
    });

    // ============================================
    // ✅ A task change re-judges the list
    //
    // Dec 2026 report: under Incomplete, a task the user checked stayed on
    // screen. Only a full render or an added task re-ran the filter; a ticked
    // box re-renders nothing. And the chips read the row (checkbox, due-date
    // input, recurring button) instead of the task in state.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">✅ A task change re-judges the list</h4>';

    /** Search chrome with the Incomplete and Completed chips, initialised. */
    function buildFilterable(tasks) {
        document.getElementById('filter-probe-root')?.remove();
        const root = document.createElement('div');
        root.id = 'filter-probe-root';
        root.innerHTML = `
            <div id="task-search-container">
              <button id="task-search-btn"></button>
              <div id="task-search-input-row">
                <input id="task-search-input" type="text" />
                <button id="task-search-clear"></button>
              </div>
              <div id="task-filter-sort-row">
                <div class="filter-chip-group collapsed">
                  <button class="filter-chip active" data-filter="all" aria-pressed="true">All</button>
                  <button class="filter-chip" data-filter="incomplete" aria-pressed="false">Incomplete</button>
                  <button class="filter-chip" data-filter="completed" aria-pressed="false">Completed</button>
                </div>
                <div class="sort-chip-group">
                  <button class="sort-chip active" data-sort="default" aria-pressed="true">Default</button>
                </div>
              </div>
            </div>
            <ul id="taskList">${tasks.map(t =>
                `<li class="task" data-task-id="${t.id}"><input type="checkbox" class="task-checkbox"${t.completed ? ' checked' : ''}><span class="task-text">${t.text}</span></li>`).join('')}</ul>`;
        document.body.appendChild(root);
        const AppState = stateWith(tasks);
        mod.setTaskSearchDependencies({
            AppState,
            vocabThemeManager: themes,
            getElementById: (id) => document.getElementById(id),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, e, fn) => el?.addEventListener(e, fn)
        });
        mod.resetSearch();
        mod.destroyTaskSearch();
        mod.initTaskSearch();
        return {
            AppState,
            task: (id) => AppState.get().data.routine.r1.tasks.find(t => t.id === id),
            shown: () => [...root.querySelectorAll('#taskList .task')].filter(el => el.style.display !== 'none').map(el => el.dataset.taskId).join(','),
            choose: (filter) => {
                document.querySelector('.filter-chip.active').click();   // the first tap opens the group
                document.querySelector(`.filter-chip[data-filter="${filter}"]`).click();
            },
            cleanup: () => { mod.resetSearch(); mod.destroyTaskSearch(); root.remove(); }
        };
    }
    const microtask = () => new Promise(resolve => queueMicrotask(resolve));

    await test('REGRESSION: a task checked under Incomplete leaves the list; unchecked, it comes back', async () => {
        const f = buildFilterable([{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }, { id: 'c', text: 'three' }]);
        try {
            f.choose('incomplete');
            if (f.shown() !== 'a,b,c') throw new Error(`precondition: ${f.shown()}`);
            f.task('b').completed = true;
            document.querySelector('.task[data-task-id="b"] input').checked = true;
            f.AppState.emit();
            await microtask();
            if (f.shown() !== 'a,c') throw new Error(`a checked task stayed under Incomplete: shown ${f.shown()}`);
            f.task('b').completed = false;
            f.AppState.emit();
            await microtask();
            if (f.shown() !== 'a,b,c') throw new Error(`an unchecked task did not come back: shown ${f.shown()}`);
        } finally {
            f.cleanup();
        }
    });

    await test('a task checked under Completed joins the list', async () => {
        const f = buildFilterable([{ id: 'a', text: 'one', completed: true }, { id: 'b', text: 'two' }]);
        try {
            f.choose('completed');
            if (f.shown() !== 'a') throw new Error(`precondition: ${f.shown()}`);
            f.task('b').completed = true;
            f.AppState.emit();
            await microtask();
            if (f.shown() !== 'a,b') throw new Error(`a checked task did not join Completed: shown ${f.shown()}`);
        } finally {
            f.cleanup();
        }
    });

    await test('the chips decide from the task in state, not from its row', async () => {
        // The row's box disagrees with state (mid-patch): state wins.
        const f = buildFilterable([{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }]);
        try {
            document.querySelector('.task[data-task-id="b"] input').checked = true;
            f.choose('incomplete');
            if (f.shown() !== 'a,b') throw new Error(`a ticked row whose task is not done was hidden: shown ${f.shown()}`);
        } finally {
            f.cleanup();
        }
    });

    await test('the text search matches the task\'s name in state', async () => {
        const f = buildFilterable([{ id: 'a', text: 'water plants' }, { id: 'b', text: 'feed cat' }]);
        try {
            document.getElementById('task-search-input').value = 'cat';
            mod.reapplyActiveFilter();
            if (f.shown() !== 'b') throw new Error(`shown ${f.shown()}`);
            f.task('a').text = 'pet the cat';     // a rename re-renders nothing
            f.AppState.emit();
            await microtask();
            if (f.shown() !== 'a,b') throw new Error(`a renamed task was not re-judged: shown ${f.shown()}`);
        } finally {
            document.getElementById('task-search-input').value = '';
            f.cleanup();
        }
    });

    await test('with nothing narrowing the list, a task change does no filter pass', async () => {
        const f = buildFilterable([{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }]);
        try {
            const row = document.querySelector('.task[data-task-id="a"]');
            row.style.display = 'none';       // a pass would put it back
            f.AppState.emit();
            await microtask();
            if (row.style.display !== 'none') throw new Error('a state change ran a pass with no search, filter or sort');
        } finally {
            f.cleanup();
        }
    });

    await test('destroyTaskSearch lets go of the state subscription', async () => {
        const f = buildFilterable([{ id: 'a', text: 'one' }]);
        if (f.AppState.listenerCount() !== 1) throw new Error(`expected one subscription after init, got ${f.AppState.listenerCount()}`);
        f.cleanup();
        if (f.AppState.listenerCount() !== 0) throw new Error('the subscription outlived destroyTaskSearch');
    });

    // ============================================
    // 🔍 No tasks match
    //
    // Dec 2026 report: a search for a word no task has left the list blank,
    // which read as an empty routine (#empty-state shows only for a list with
    // no rows, and hidden rows are still rows). The list now says so, with a
    // button that takes the search or filter away.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔍 No tasks match</h4>';

    /** buildFilterable's chrome plus the "No tasks match" message and, optionally, the Completed list. */
    function buildNoMatch(tasks, completed = []) {
        document.getElementById('nomatch-probe-root')?.remove();
        const row = (t) => `<li class="task" data-task-id="${t.id}"><span class="task-text">${t.text}</span></li>`;
        const root = document.createElement('div');
        root.id = 'nomatch-probe-root';
        root.innerHTML = `
            <div id="task-search-container">
              <button id="task-search-btn"></button>
              <div id="task-search-input-row">
                <input id="task-search-input" type="text" />
                <button id="task-search-clear"></button>
              </div>
              <div id="task-filter-sort-row">
                <div class="filter-chip-group collapsed">
                  <button class="filter-chip active" data-filter="all" aria-pressed="true">All</button>
                  <button class="filter-chip" data-filter="completed" aria-pressed="false">Completed</button>
                  <button class="filter-chip" data-filter="recurring" aria-pressed="false">Recurring</button>
                </div>
                <div class="sort-chip-group">
                  <button class="sort-chip active" data-sort="default" aria-pressed="true">Default</button>
                </div>
              </div>
            </div>
            <ul id="taskList">${tasks.map(row).join('')}</ul>
            <div id="task-search-empty" hidden>
              <p class="task-search-empty-text"></p>
              <button type="button" class="task-search-empty-clear"></button>
            </div>
            ${completed.length ? `<ul id="completedTaskList">${completed.map(row).join('')}</ul>` : ''}`;
        document.body.appendChild(root);
        const AppState = stateWith([...tasks, ...completed.map(t => ({ ...t, completed: true }))]);
        mod.setTaskSearchDependencies({
            AppState,
            getElementById: (id) => document.getElementById(id),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, e, fn) => el?.addEventListener(e, fn)
        });
        mod.resetSearch();
        mod.destroyTaskSearch();
        mod.initTaskSearch();
        const box = root.querySelector('#task-search-empty');
        const input = root.querySelector('#task-search-input');
        return {
            box,
            input,
            text: () => box.querySelector('.task-search-empty-text').textContent,
            button: () => box.querySelector('.task-search-empty-clear'),
            type: (v) => { input.value = v; input.dispatchEvent(new Event('input')); },
            choose: (filter) => {
                root.querySelector('.filter-chip.active').click();
                root.querySelector(`.filter-chip[data-filter="${filter}"]`).click();
            },
            activeFilter: () => root.querySelector('.filter-chip.active')?.dataset.filter,
            shown: () => [...root.querySelectorAll('#taskList .task')].filter(el => el.style.display !== 'none').length,
            cleanup: () => { mod.resetSearch(); mod.destroyTaskSearch(); root.remove(); }
        };
    }

    await test('a search no task matches says so, with Clear search; a match takes it away', () => {
        const n = buildNoMatch([{ id: 'a', text: 'water plants' }, { id: 'b', text: 'feed cat' }]);
        try {
            if (!n.box.hidden) throw new Error('shown before any search');
            n.type('zzzz');
            if (n.box.hidden) throw new Error('a search that hides every task left the list blank');
            const expected = getLabel('empty.searchNoMatch', { vars: { query: 'zzzz' } });
            if (n.text() !== expected) throw new Error(`reads "${n.text()}", expected "${expected}"`);
            if (n.button().textContent !== getLabel('empty.searchNoMatchClear')) throw new Error(`button reads "${n.button().textContent}"`);
            n.type('cat');
            if (!n.box.hidden) throw new Error('still shown with a task on screen');
        } finally { n.cleanup(); }
    });

    await test('the query is shown as text, never as markup', () => {
        const n = buildNoMatch([{ id: 'a', text: 'one' }]);
        try {
            n.type('<img src=x onerror=1>');
            if (n.box.querySelector('img')) throw new Error('the query became an element');
            if (!n.text().includes('<img src=x onerror=1>')) throw new Error(`the query is missing: "${n.text()}"`);
        } finally { n.cleanup(); }
    });

    await test('Clear search takes the text and the filter away, shows every task, and moves focus to the search button', () => {
        // Three tasks: with fewer the search button is hidden (updateSearchVisibility).
        const n = buildNoMatch([{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }, { id: 'c', text: 'three' }]);
        try {
            n.choose('recurring');
            n.type('zzzz');
            n.button().focus();
            n.button().click();
            if (n.input.value !== '') throw new Error(`text left: "${n.input.value}"`);
            if (n.activeFilter() !== 'all') throw new Error(`filter left: ${n.activeFilter()}`);
            if (n.shown() !== 3) throw new Error(`${n.shown()} of 3 tasks on screen`);
            if (!n.box.hidden) throw new Error('the message stayed');
            if (document.activeElement?.id !== 'task-search-btn') throw new Error(`focus went to ${document.activeElement?.outerHTML.slice(0, 120)}`);
        } finally { n.cleanup(); }
    });

    await test('Clear search shows only while the search bar is closed: open, its own \u00d7 does the same', () => {
        const n = buildNoMatch([{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }, { id: 'c', text: 'three' }]);
        try {
            const searchBtn = document.getElementById('task-search-btn');
            searchBtn.click();                       // open the bar
            n.type('zzzz');
            if (n.box.hidden) throw new Error('the message is missing with the bar open');
            if (!n.button().hidden) throw new Error('Clear search shown beside the bar\u2019s own \u00d7');
            searchBtn.click();                       // close it: the search stays on
            if (n.box.hidden) throw new Error('closing the bar took the message away');
            if (n.button().hidden) throw new Error('Clear search missing with the bar closed, the one way back on screen');
            searchBtn.click();                       // and open again
            if (!n.button().hidden) throw new Error('Clear search came back with the bar open');
        } finally { n.cleanup(); }
    });

    await test('a filter alone with no match says so, and Show all goes back to All', () => {
        const n = buildNoMatch([{ id: 'a', text: 'one' }]);
        try {
            n.choose('recurring');
            if (n.text() !== getLabel('empty.filterNoMatch')) throw new Error(`reads "${n.text()}"`);
            if (n.button().textContent !== getLabel('empty.filterNoMatchClear')) throw new Error(`button reads "${n.button().textContent}"`);
            n.button().click();
            if (n.activeFilter() !== 'all' || n.shown() !== 1 || !n.box.hidden) throw new Error(`filter ${n.activeFilter()}, ${n.shown()} shown, message hidden ${n.box.hidden}`);
        } finally { n.cleanup(); }
    });

    await test('matches only under Completed say where they are; the Completed filter, which asked for them, says nothing', () => {
        const n = buildNoMatch([{ id: 'a', text: 'one' }], [{ id: 'b', text: 'feed cat' }]);
        try {
            n.type('cat');
            if (n.text() !== getLabel('empty.searchOnlyCompleted')) throw new Error(`reads "${n.text()}"`);
            n.choose('completed');
            if (!n.box.hidden) throw new Error('the Completed filter was told only completed tasks match');
        } finally { n.cleanup(); }
    });

    await test('a list with no rows keeps #empty-state: the message never doubles it', () => {
        const n = buildNoMatch([], [{ id: 'b', text: 'feed cat' }]);
        try {
            n.type('zzzz');
            if (!n.box.hidden) throw new Error('shown over an empty list');
        } finally { n.cleanup(); }
    });

    await test('resetSearch takes a shown message away, and a pass with nothing narrowing shows none', () => {
        const n = buildNoMatch([{ id: 'a', text: 'one' }]);
        try {
            n.type('zzzz');
            if (n.box.hidden) throw new Error('precondition: shown');
            mod.resetSearch();
            if (!n.box.hidden) throw new Error('resetSearch left it');
            mod.reapplyActiveFilter();
            if (!n.box.hidden) throw new Error('shown with nothing narrowing');
        } finally { n.cleanup(); }
    });

    await test('an empty query still re-filters while a category filter is active', () => {
        const list = buildList();
        try {
            list.setQuery('');
            mod.resetSearch();          // known-good baseline: all/default
            const el = document.querySelector('#taskList .task');
            el.style.display = 'none';
            mod.reapplyActiveFilter();  // all/default + no query -> early return
            if (el.style.display !== 'none') throw new Error('should have returned early');
        } finally {
            list.cleanup();
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🗂️ Each routine keeps its own search (Dec 2026)</h4>';

    const { DEBOUNCE, LIMITS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
    // A wait that is NaN is a wait of 0: fail loudly if the delay is ever read from the wrong place.
    if (!(DEBOUNCE.TASK_SEARCH_VIEW_SAVE > 0)) throw new Error('DEBOUNCE.TASK_SEARCH_VIEW_SAVE is not a positive delay');
    const afterSave = () => new Promise(resolve => setTimeout(resolve, DEBOUNCE.TASK_SEARCH_VIEW_SAVE + 60));

    /**
     * Two routines in a real-shaped DOM, with a render() that does what
     * taskRenderer does: rebuild the rows for the open routine, then
     * updateSearchVisibility and reapplyActiveFilter. `views` seeds
     * appState.routineViews, as a reload with saved views would.
     */
    function buildRoutines({ views } = {}) {
        const root = document.createElement('div');
        root.id = 'search-probe-root';
        root.innerHTML = `
            <div id="task-search-container">
              <button id="task-search-btn"><span class="task-search-count"></span></button>
              <div id="task-search-input-row" class="hidden">
                <input id="task-search-input" type="text" />
                <button id="task-search-clear"></button>
              </div>
              <div id="task-filter-sort-row" class="hidden">
                <div class="filter-chip-group collapsed">
                  <button class="filter-chip active" data-filter="all" aria-pressed="true">All</button>
                  <button class="filter-chip" data-filter="incomplete" aria-pressed="false">Incomplete</button>
                </div>
                <div class="sort-chip-group">
                  <button class="sort-chip active" data-sort="default" aria-pressed="true">Default</button>
                  <button class="sort-chip" data-sort="az" aria-pressed="false">A-Z</button>
                </div>
              </div>
            </div>
            <ul id="taskList"></ul>`;
        document.body.appendChild(root);
        const AppState = stateWith([{ id: 'a1', text: 'Tuesday stretch' }, { id: 'a2', text: 'Read book' }, { id: 'a3', text: 'Monday run', completed: true }]);
        const state = AppState.get();
        state.data.routine.r2 = { theme: 'classic', tasks: [{ id: 'b1', text: 'Wash car' }, { id: 'b2', text: 'Call mom' }, { id: 'b3', text: 'Pay bills' }] };
        state.data.routine.r3 = { theme: 'classic', tasks: [{ id: 'c1', text: 'Only two' }, { id: 'c2', text: 'tasks here' }] };
        if (views) state.appState.routineViews = structuredClone(views);
        const render = () => {
            const tasks = state.data.routine[state.appState.activeRoutineId].tasks;
            document.getElementById('taskList').replaceChildren(...tasks.map(t => {
                const li = document.createElement('li');
                li.className = 'task';
                li.dataset.taskId = t.id;
                li.innerHTML = '<span class="task-text"></span>';
                li.firstChild.textContent = t.text;
                return li;
            }));
            mod.updateSearchVisibility(tasks.length);
            mod.reapplyActiveFilter();
        };
        mod.destroyTaskSearch();
        mod.setTaskSearchDependencies({
            AppState, vocabThemeManager: themes,
            getElementById: (id) => document.getElementById(id),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            getBody: () => document.body,
            safeAddEventListener: (el, e, fn) => el?.addEventListener(e, fn)
        });
        render();
        mod.initTaskSearch();
        const input = () => document.getElementById('task-search-input');
        return {
            AppState, state, render,
            type: (text) => { input().value = text; input().dispatchEvent(new Event('input')); },
            query: () => input().value,
            open: () => !document.getElementById('task-search-input-row').classList.contains('hidden'),
            shown: () => [...document.querySelectorAll('#taskList .task')].filter(el => el.style.display !== 'none').map(el => el.dataset.taskId).join(','),
            order: () => [...document.querySelectorAll('#taskList .task')].map(el => el.dataset.taskId).join(','),
            chip: (sel) => document.querySelector(sel),
            // A switch as the app makes it: one state write, then a render.
            switchTo: async (id) => { await AppState.update(st => { st.appState.activeRoutineId = id; }); render(); },
            searchButton: () => document.getElementById('task-search-btn'),
            cleanup: () => { mod.destroyTaskSearch(); root.remove(); }
        };
    }

    await test('a search in one routine stays with it: the next routine opens clean, and the first has it back', async () => {
        const w = buildRoutines();
        try {
            w.searchButton().click();
            w.type('day');
            if (w.shown() !== 'a1,a3') throw new Error(`A shows ${w.shown()}`);
            await w.switchTo('r2');
            if (w.query() !== '' || w.open() || w.shown() !== 'b1,b2,b3') throw new Error(`B is not clean: "${w.query()}", open ${w.open()}, shows ${w.shown()}`);
            await w.switchTo('r1');
            if (w.query() !== 'day' || !w.open() || w.shown() !== 'a1,a3') throw new Error(`A came back as "${w.query()}", open ${w.open()}, shows ${w.shown()}`);
        } finally { w.cleanup(); }
    });

    await test('a switch straight after typing (before the save) still keeps the text for the routine it was typed in', async () => {
        const w = buildRoutines();
        try {
            w.searchButton().click();
            w.type('book');
            await w.switchTo('r2');          // no wait: the save is still pending
            await afterSave();
            if (w.state.appState.routineViews?.r1?.query !== 'book') throw new Error(`saved for r1: ${JSON.stringify(w.state.appState.routineViews)}`);
            if (w.state.appState.routineViews?.r2) throw new Error('the text was saved for the routine switched to');
        } finally { w.cleanup(); }
    });

    await test('filter and sort are kept per routine; Default in a routine never uses another routine\'s order', async () => {
        const w = buildRoutines();
        try {
            w.searchButton().click();
            w.chip('.sort-chip[data-sort="az"]').click();
            if (w.order() !== 'a3,a2,a1') throw new Error(`A sorted A–Z: ${w.order()}`);
            await w.switchTo('r2');
            if (!w.chip('.sort-chip[data-sort="default"]').classList.contains('active') || document.body.classList.contains('tasks-sorted')) {
                throw new Error('B arrived sorted (or with reordering paused)');
            }
            w.searchButton().click();
            w.chip('.sort-chip[data-sort="az"]').click();
            w.chip('.sort-chip[data-sort="default"]').click();
            if (w.order() !== 'b1,b2,b3') throw new Error(`B's Default: ${w.order()}`);
            await w.switchTo('r1');
            if (w.order() !== 'a3,a2,a1' || !document.body.classList.contains('tasks-sorted')) throw new Error(`A lost its sort: ${w.order()}`);
            w.chip('.filter-chip[data-filter="all"]').click();           // expand the group
            w.chip('.filter-chip[data-filter="incomplete"]').click();    // choose
            await w.switchTo('r2');
            if (w.shown() !== 'b1,b2,b3') throw new Error(`B took A's filter: ${w.shown()}`);
            await w.switchTo('r1');
            if (w.shown() !== 'a2,a1') throw new Error(`A's filter: ${w.shown()}`);
        } finally { w.cleanup(); document.body.classList.remove('tasks-sorted'); }
    });

    await test('the view is saved with the data as a system write (no Undo step), and a clean view saves nothing', async () => {
        const w = buildRoutines();
        try {
            w.searchButton().click();
            w.type('d');
            w.type('da');
            w.type('day');
            await afterSave();
            const saved = w.state.appState.routineViews?.r1;
            if (!saved || saved.query !== 'day' || saved.open !== true || saved.filter !== 'all' || saved.sort !== 'default') throw new Error(`saved: ${JSON.stringify(saved)}`);
            const writes = w.AppState.writes.filter(x => x.options);
            if (writes.length !== 1) throw new Error(`typing saved ${writes.length} times, not once`);
            if (writes[0].options.system !== true) throw new Error('the save is not a system write');
            w.type('');
            await afterSave();
            if (w.state.appState.routineViews !== undefined) throw new Error(`a cleared search left ${JSON.stringify(w.state.appState.routineViews)}`);
            const before = w.AppState.writes.length;
            await w.switchTo('r2');
            await w.switchTo('r1');
            await afterSave();
            if (w.AppState.writes.length !== before + 2) throw new Error('switching between clean routines wrote views');
        } finally { w.cleanup(); }
    });

    await test('typing with real pauses between letters (shorter than the delay) saves once, after the last', async () => {
        const w = buildRoutines();
        try {
            w.searchButton().click();
            const gap = () => new Promise(resolve => setTimeout(resolve, DEBOUNCE.TASK_SEARCH_VIEW_SAVE / 4));
            for (const text of ['d', 'da', 'day']) { w.type(text); await gap(); }
            const early = w.AppState.writes.filter(x => x.options).length;
            if (early !== 0) throw new Error(`saved ${early} time(s) while still typing`);
            await afterSave();
            const writes = w.AppState.writes.filter(x => x.options);
            if (writes.length !== 1 || w.state.appState.routineViews?.r1?.query !== 'day') {
                throw new Error(`${writes.length} save(s), saved "${w.state.appState.routineViews?.r1?.query}"`);
            }
        } finally { w.cleanup(); }
    });

    await test('after a reload a routine opens as it was saved: text, bar, filter, sort', async () => {
        const w = buildRoutines({ views: { r1: { query: 'day', filter: 'incomplete', sort: 'az', direction: 'desc', open: false } } });
        try {
            if (w.query() !== 'day' || w.open()) throw new Error(`box "${w.query()}", open ${w.open()}`);
            if (w.shown() !== 'a1') throw new Error(`shows ${w.shown()}`);
            if (!w.chip('.filter-chip[data-filter="incomplete"]').classList.contains('active')) throw new Error('the filter chip is not on');
            if (!w.chip('.sort-chip[data-sort="az"]').classList.contains('active')) throw new Error('the sort chip is not on');
            await new Promise(resolve => setTimeout(resolve, 0));   // the button's count follows each pass in a microtask
            if (!w.searchButton().classList.contains('task-search-btn--filtering')) throw new Error('a closed bar that filters must say so on the button');
            if (document.activeElement === document.getElementById('task-search-input')) throw new Error('reopening a view took the focus');
        } finally { w.cleanup(); document.body.classList.remove('tasks-sorted'); }
    });

    await test('a saved view this build cannot show falls back: unknown filter or sort, text past the limit', async () => {
        const long = 'x'.repeat(LIMITS.TASK_SEARCH_QUERY_MAX + 50);
        const w = buildRoutines({ views: { r1: { query: long, filter: 'from-the-future', sort: 'nope', direction: 'sideways', open: true } } });
        try {
            if (w.query().length !== LIMITS.TASK_SEARCH_QUERY_MAX) throw new Error(`text length ${w.query().length}`);
            if (!w.chip('.filter-chip[data-filter="all"]').classList.contains('active')) throw new Error('an unknown filter did not fall back to All');
            if (!w.chip('.sort-chip[data-sort="default"]').classList.contains('active')) throw new Error('an unknown sort did not fall back to Default');
        } finally { w.cleanup(); }
    });

    await test('a routine too small for search does not wipe another routine\'s search, and drops its own', async () => {
        const w = buildRoutines({ views: { r3: { query: 'two', filter: 'all', sort: 'default', direction: 'asc', open: false } } });
        try {
            w.searchButton().click();
            w.type('book');
            await w.switchTo('r3');          // two tasks: no search button
            await afterSave();
            if (w.state.appState.routineViews?.r1?.query !== 'book') throw new Error(`r1 lost its search: ${JSON.stringify(w.state.appState.routineViews)}`);
            if (w.shown() !== 'c1,c2') throw new Error(`a hidden search still filters r3: ${w.shown()}`);
            if (w.state.appState.routineViews?.r3) throw new Error('r3 kept a search it has no button for');
        } finally { w.cleanup(); }
    });

    await test('a deleted routine\'s saved view goes with it', async () => {
        const w = buildRoutines({ views: { r2: { query: 'car', filter: 'all', sort: 'default', direction: 'asc', open: true } } });
        try {
            await w.switchTo('r2');
            await w.AppState.update(st => { delete st.data.routine.r2; st.appState.activeRoutineId = 'r1'; });
            w.render();
            await afterSave();
            if (w.state.appState.routineViews?.r2) throw new Error(`still saved: ${JSON.stringify(w.state.appState.routineViews)}`);
        } finally { w.cleanup(); }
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
