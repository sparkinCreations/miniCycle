/**
 * RoutineSwitcher Actions Tests
 *
 * The destructive half of the routine switcher: delete, duplicate, download,
 * rename, and the inline-edit flow rename runs through.
 *
 * WRITTEN BEFORE THE EXTRACTION, like the other switcher suites — and this is
 * the one where it matters most. These operations DELETE and OVERWRITE the
 * user's routines. Before this file, `routineSwitcher.tests.js` covered exactly
 * one of them (a single delete happy path), so ~590 lines of destructive code
 * had no net under it.
 *
 * Every guard is tested individually because they are the difference between
 * "nothing happens" and "the wrong routine is destroyed":
 *   - nothing selected            → notify, and DO NOT mutate
 *   - AppState not ready          → notify, and DO NOT mutate
 *   - selection points at a routine that no longer exists → notify, no mutation
 *   - confirmation declined       → routine survives
 *   - duplicate gets a unique name rather than colliding
 *   - rename applies to the routine the user selected, not the active one
 */
import { createProtectedTest } from './testHelpers.js';

import { LIMITS } from '../modules/core/constants.js';

export async function runRoutineSwitcherActionsTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/routine/routineSwitcher.js?v=${cacheBuster}`);
    const { RoutineSwitcher, initRoutineSwitcher } = mod;

    // Duplicate/rename reach getUniqueCycleName and getObjectSizeBytes, module
    // bindings that only exist after init runs its dynamic imports. Without this
    // those tests throw on an undefined function instead of asserting.
    await initRoutineSwitcher({
        safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
        getModal: () => null
    });

    resultsDiv.innerHTML = '<h2>🗂️ RoutineSwitcher Actions Tests</h2><h3>Running tests...</h3>';
    const passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    function cleanupDom() {
        document.querySelectorAll('[data-cycle-key]').forEach(el => el.remove());
    }

    /**
     * An instance with a selectable routine list and a controllable confirm.
     * `confirmAnswer` decides what the confirmation modal reports back.
     */
    function setup({ cycles, selectedKey, activeRoutineId = 'a', confirmAnswer = true, appReady = true } = {}) {
        cleanupDom();
        // userProgress is read by duplicate (totalRoutinesCreated); the lifecycle
        // hooks are awaited with .catch(), so they must return promises. Both
        // learned from running these tests against the pre-split code.
        const state = {
            data: { routine: structuredClone(cycles) },
            appState: { activeRoutineId },
            settings: {},
            userProgress: {},
            // duplicate increments state.metadata.totalRoutinesCreated — not
            // userProgress, as I first assumed. Learned by running these against
            // the pre-split code.
            metadata: { totalRoutinesCreated: 0 }
        };
        const calls = { notifications: [], confirms: [], deleted: [], renamed: [], undoEvents: [] };

        if (selectedKey) {
            const item = document.createElement('div');
            item.className = 'mini-cycle-switch-item';
            item.dataset.cycleKey = selectedKey;
            document.body.appendChild(item);
        }

        const instance = new RoutineSwitcher({
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            getModal: () => null,
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            getBody: () => document.body,
            sanitizeInput: (s) => s,
            AppState: {
                isReady: () => appReady,
                get: () => state,
                update: (producer) => producer(state)
            },
            showNotification: (msg) => calls.notifications.push(String(msg)),
            showConfirmationModal: (opts) => {
                calls.confirms.push(opts);
                opts.callback?.(confirmAnswer);
            },
            showPromptModal: (opts) => opts.callback?.(opts.defaultValue),
            onCycleDeleted: (k) => { calls.deleted.push(k); calls.undoEvents.push(`deleted:${k}`); return Promise.resolve(); },
            onCycleSwitched: (k) => { calls.undoEvents.push(`switched:${k}`); return Promise.resolve(); },
            onCycleRenamed: (a, b) => { calls.renamed.push([a, b]); return Promise.resolve(); },
            loadMiniCycle: () => {}
        });
        // Selection is tracked on the instance, not read from the DOM class.
        instance._selectedCycleKey = selectedKey ?? null;
        // Keep the modal/list plumbing inert — these tests are about the mutations.
        instance.hideSwitchMiniCycleModal = () => {};
        instance.loadMiniCycleList = () => {};
        instance.updatePreview = () => {};
        return { instance, state, calls, cycleKeys: () => Object.keys(state.data.routine) };
    }

    const TWO = { a: { title: 'Alpha', tasks: [] }, b: { title: 'Beta', tasks: [] } };
    const settle = (ms = 950) => new Promise(r => setTimeout(r, ms));

    // =========================================================
    // 🗑️ Delete
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">🗑️ Delete</h4>';

    await test('deletes the SELECTED routine, not the active one', async () => {
        const { instance, state, cycleKeys } = setup({ cycles: TWO, selectedKey: 'b', activeRoutineId: 'a' });
        instance.deleteMiniCycle();
        await settle();
        if (cycleKeys().includes('b')) throw new Error('the selected routine survived');
        if (!cycleKeys().includes('a')) throw new Error('the ACTIVE routine was deleted instead');
        if (state.appState.activeRoutineId !== 'a') throw new Error('active routine should be untouched');
        cleanupDom();
    });

    await test('REGRESSION: deleting the open routine points undo at the routine it switches to', async () => {
        // Undo was told about the delete but not the switch, so it tracked no
        // routine and the first edit in the next one saved over that routine's
        // stored undo history. The switch notice must come AFTER the delete.
        const { instance, state, calls } = setup({ cycles: TWO, selectedKey: 'a', activeRoutineId: 'a' });
        instance.deleteMiniCycle();
        await settle();
        if (state.appState.activeRoutineId !== 'b') throw new Error(`expected b to become active, got ${state.appState.activeRoutineId}`);
        if (calls.undoEvents.join() !== 'deleted:a,switched:b') throw new Error(`undo heard: ${calls.undoEvents.join() || 'nothing'}`);
        cleanupDom();
    });

    await test('deleting a routine that is not open sends no switch notice', async () => {
        const { instance, calls } = setup({ cycles: TWO, selectedKey: 'b', activeRoutineId: 'a' });
        instance.deleteMiniCycle();
        await settle();
        if (calls.undoEvents.join() !== 'deleted:b') throw new Error(`undo heard: ${calls.undoEvents.join()}`);
        cleanupDom();
    });

    await test('declining the confirmation leaves the routine alone', async () => {
        const { instance, cycleKeys } = setup({ cycles: TWO, selectedKey: 'b', confirmAnswer: false });
        instance.deleteMiniCycle();
        await settle(400);
        if (!cycleKeys().includes('b')) throw new Error('a declined delete still removed the routine');
        cleanupDom();
    });

    await test('the confirmation is flagged destructive', async () => {
        const { instance, calls } = setup({ cycles: TWO, selectedKey: 'b' });
        instance.deleteMiniCycle();
        await settle(300);
        if (calls.confirms.length !== 1) throw new Error('expected one confirmation');
        if (calls.confirms[0].destructive !== true) throw new Error('delete must be destructive:true');
        cleanupDom();
    });

    await test('nothing selected: notifies and mutates nothing', async () => {
        const { instance, calls, cycleKeys } = setup({ cycles: TWO, selectedKey: null });
        instance.deleteMiniCycle();
        await settle(300);
        if (cycleKeys().length !== 2) throw new Error('nothing should have been deleted');
        if (calls.notifications.length === 0) throw new Error('the user should be told why nothing happened');
        cleanupDom();
    });

    await test('AppState not ready: notifies and mutates nothing', async () => {
        const { instance, calls, cycleKeys } = setup({ cycles: TWO, selectedKey: 'b', appReady: false });
        instance.deleteMiniCycle();
        await settle(300);
        if (cycleKeys().length !== 2) throw new Error('nothing should have been deleted');
        if (calls.notifications.length === 0) throw new Error('expected a not-ready notification');
        cleanupDom();
    });

    await test('a selection pointing at a missing routine deletes nothing', async () => {
        const { instance, calls, cycleKeys } = setup({ cycles: TWO, selectedKey: 'ghost' });
        instance.deleteMiniCycle();
        await settle(300);
        if (cycleKeys().length !== 2) throw new Error('a stale selection must not delete a real routine');
        if (calls.notifications.length === 0) throw new Error('expected an invalid-selection notification');
        cleanupDom();
    });

    // =========================================================
    // 📑 Duplicate
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">📑 Duplicate</h4>';

    await test('duplicating adds a routine without touching the original', async () => {
        const { instance, state, cycleKeys } = setup({
            cycles: { a: { title: 'Alpha', tasks: [{ id: 't', text: 'x', completed: false }] } },
            selectedKey: 'a'
        });
        instance.duplicateMiniCycle();
        await settle(600);
        if (cycleKeys().length !== 2) throw new Error(`expected 2 routines, got ${cycleKeys().length}`);
        if (state.data.routine.a.title !== 'Alpha') throw new Error('the original was modified');
        cleanupDom();
    });

    await test('the duplicate is keyed by its own generated id, never by its title', async () => {
        const { instance, state, cycleKeys } = setup({ cycles: { a: { id: 'a', title: 'Alpha', tasks: [] } }, selectedKey: 'a' });
        instance.duplicateMiniCycle();
        await settle(600);
        const copyKey = cycleKeys().find(k => k !== 'a');
        if (!copyKey) throw new Error('no copy');
        const copy = state.data.routine[copyKey];
        if (copyKey === copy.title) throw new Error(`the copy is keyed by its title "${copyKey}"`);
        if (copy.id !== copyKey) throw new Error(`key ${copyKey} is not the copy's id ${copy.id}`);
        if (!/^routine-/.test(copyKey)) throw new Error(`key ${copyKey} is not a generated routine id`);
        cleanupDom();
    });

    await test('the duplicate gets a distinct name', async () => {
        const { instance, state } = setup({ cycles: { a: { title: 'Alpha', tasks: [] } }, selectedKey: 'a' });
        instance.duplicateMiniCycle();
        await settle(600);
        const titles = Object.values(state.data.routine).map(c => c.title);
        if (new Set(titles).size !== titles.length) throw new Error(`duplicate name collision: ${titles}`);
        cleanupDom();
    });

    await test('the duplicate keeps the timer buttons the original shows, not its recorded times', async () => {
        // Until Jan 2027 the copy went back to the default buttons, so the
        // Timers its tasks carried were never drawn (routineCopy.js
        // copyRoutinePluginSetup, pluginCatalog.js routineSetup).
        const { instance, state, cycleKeys } = setup({ cycles: { a: { id: 'a', title: 'Alpha', tasks: [] } }, selectedKey: 'a' });
        state.plugins = { taskTimer: { requestedEnabled: true, enabledRoutineIds: ['a'], lastUsedPluginVersion: '1.1.0', dataVersion: 1, data: {
            buttons: { a: { stopwatch: false, countdown: true } },
            cycles: { a: [{ startedAt: 1, endedAt: 2, elapsedMs: 1 }] }
        } } };
        instance.duplicateMiniCycle();
        await settle(600);
        const copyKey = cycleKeys().find(k => k !== 'a');
        const data = state.plugins.taskTimer.data;
        if (!copyKey) throw new Error('no copy');
        if (JSON.stringify(data.buttons[copyKey]) !== JSON.stringify({ stopwatch: false, countdown: true })) {
            throw new Error(`the copy's buttons: ${JSON.stringify(data.buttons[copyKey])}`);
        }
        if (data.buttons[copyKey] === data.buttons.a) throw new Error('the copy shares the original\'s record');
        if (Object.prototype.hasOwnProperty.call(data.cycles, copyKey)) throw new Error('the copy took the original\'s times');
        if (data.cycles.a.length !== 1) throw new Error('the original lost its times');
        cleanupDom();
    });

    await test('nothing selected: duplicate notifies and adds nothing', async () => {
        const { instance, calls, cycleKeys } = setup({ cycles: TWO, selectedKey: null });
        instance.duplicateMiniCycle();
        await settle(300);
        if (cycleKeys().length !== 2) throw new Error('nothing should have been added');
        if (calls.notifications.length === 0) throw new Error('expected a select-first notification');
        cleanupDom();
    });

    // =========================================================
    // ✏️ Rename
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">✏️ Rename</h4>';

    await test('nothing selected: rename notifies and changes nothing', async () => {
        const { instance, calls, state } = setup({ cycles: TWO, selectedKey: null });
        instance.renameMiniCycle();
        await settle(300);
        if (state.data.routine.a.title !== 'Alpha') throw new Error('a title changed with nothing selected');
        if (calls.notifications.length === 0) throw new Error('expected a select-first notification');
        cleanupDom();
    });

    await test('AppState not ready: rename notifies and changes nothing', async () => {
        const { instance, calls, state } = setup({ cycles: TWO, selectedKey: 'b', appReady: false });
        instance.renameMiniCycle();
        await settle(300);
        if (state.data.routine.b.title !== 'Beta') throw new Error('a title changed while state was not ready');
        if (calls.notifications.length === 0) throw new Error('expected a not-ready notification');
        cleanupDom();
    });

    await test('_commitRename renames IN PLACE: only the title changes, the key stays', async () => {
        // Signature is (oldKey, rawNewName, oldName) — three args. Since Nov 2026
        // the key is the routine's identity and never follows its name (it used to
        // be re-keyed under the new title, which made the title the identity).
        const { instance, state, cycleKeys } = setup({ cycles: TWO, selectedKey: 'b', activeRoutineId: 'a' });
        const keysBefore = cycleKeys().join(',');
        instance._commitRename('b', 'Renamed Beta', 'Beta');
        await settle(400);
        if (cycleKeys().join(',') !== keysBefore) throw new Error(`keys changed: ${cycleKeys()}`);
        if (state.data.routine.b.title !== 'Renamed Beta') throw new Error('title not updated');
        if (state.data.routine.a.title !== 'Alpha') throw new Error('the wrong routine was renamed');
        cleanupDom();
    });

    await test('renaming the ACTIVE routine leaves activeRoutineId pointing at it', async () => {
        const { instance, state } = setup({ cycles: TWO, selectedKey: 'a', activeRoutineId: 'a' });
        instance._commitRename('a', 'Alpha Renamed', 'Alpha');
        await settle(400);
        if (state.appState.activeRoutineId !== 'a') {
            throw new Error(`activeRoutineId is "${state.appState.activeRoutineId}" — it must not move on a rename`);
        }
        if (state.data.routine.a.title !== 'Alpha Renamed') throw new Error('title not updated');
        cleanupDom();
    });

    await test('a colliding rename keeps both routines and uniquifies the TITLE', async () => {
        // Uniqueness is enforced on display titles (nameUtils compares titles,
        // since keys are generated ids): renaming Beta to "Alpha" while Alpha
        // exists makes it "Alpha (2)". Before Nov 2026 the KEY was uniquified and
        // two routines could end up showing the same title.
        const { instance, state, cycleKeys } = setup({ cycles: { a: { title: 'Alpha', tasks: [] }, b: { title: 'Beta', tasks: [] } }, selectedKey: 'b' });
        instance._commitRename('b', 'Alpha', 'Beta');
        await settle(400);
        if (cycleKeys().length !== 2) throw new Error(`a colliding rename lost a routine: ${cycleKeys()}`);
        if (state.data.routine.b.title !== 'Alpha (2)') throw new Error(`expected "Alpha (2)", got ${state.data.routine.b.title}`);
        if (state.data.routine.a.title !== 'Alpha') throw new Error('the other routine changed');
        cleanupDom();
    });

    await test('REGRESSION: an over-long rename warns that the name was truncated', async () => {
        // sanitizeInput clamps to LIMITS.CYCLE_NAME_CHARACTER; before this the
        // switcher rename cut the name silently while the title-bar rename warned.
        const { instance, calls } = setup({ cycles: TWO, selectedKey: 'b', activeRoutineId: 'a' });
        const limit = LIMITS.CYCLE_NAME_CHARACTER;
        instance._commitRename('b', 'r'.repeat(limit + 25), 'Beta');
        await settle(400);
        const warned = calls.notifications.find(m => /truncated/i.test(m) && m.includes(String(limit)));
        if (!warned) throw new Error(`expected a "truncated to ${limit}" notification, got: ${JSON.stringify(calls.notifications)}`);
        cleanupDom();
    });

    await test('a rename within the limit does NOT warn about truncation', async () => {
        const { instance, calls } = setup({ cycles: TWO, selectedKey: 'b', activeRoutineId: 'a' });
        instance._commitRename('b', 'r'.repeat(LIMITS.CYCLE_NAME_CHARACTER), 'Beta');
        await settle(400);
        if (calls.notifications.some(m => /truncated/i.test(m))) throw new Error('no truncation warning expected at exactly the limit');
        cleanupDom();
    });

    // =========================================================
    // 💾 Download
    // =========================================================
    resultsDiv.innerHTML += '<h4 class="test-section">💾 Download</h4>';

    await test('nothing selected: download notifies and does not mutate', async () => {
        const { instance, calls, state } = setup({ cycles: TWO, selectedKey: null });
        instance.downloadMiniCycle();
        await settle(300);
        if (Object.keys(state.data.routine).length !== 2) throw new Error('download must not mutate');
        if (calls.notifications.length === 0) throw new Error('expected a select-first notification');
        cleanupDom();
    });

    cleanupDom();

    // =========================================================
    // RESULTS
    // =========================================================
    const percentage = total.count ? Math.round((passed.count / total.count) * 100) : 0;
    const summary = `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    resultsDiv.innerHTML = resultsDiv.innerHTML.replace(/<h3>Running tests\.\.\.<\/h3>/, summary);
    return { passed: passed.count, total: total.count };
}
