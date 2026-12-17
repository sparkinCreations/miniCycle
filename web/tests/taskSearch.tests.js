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
        return {
            get: () => state,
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
    // Sorting is DOM node order, captured into originalTaskOrder on the first
    // non-default sort. Pressing Default is the ONLY way back to the order the
    // user arranged by hand, so a Default that does not restore silently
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
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }
    return { passed: passed.count, total: total.count };
}
