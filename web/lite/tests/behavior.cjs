/**
 * Behavior tests for miniCycle Lite — the flows the Phase 2 CSS merge and the
 * Phase 3 JS tidy must not break. Several pin specific bugs fixed in Oct 2026
 * (cycle double-count, undo restoring stats, swipe toggling tasks, the feedback
 * modal's Cancel landing on its ✕); each says so in its name.
 *
 * Each test: async ({ open }) => { ... }, where open(opts) returns a fresh page
 * (see helpers.openLite). Throw (via assert*) to fail.
 */
const {
    getState, texts, checkedPattern, checkTask, taskOption, setMode, menuAction,
    waitForReady, assert, assertEqual,
} = require('./helpers.cjs');

const { measureContrast } = require('./contrast.cjs');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ─── Tasks ──────────────────────────────────────────────────────────────

test('loads seeded tasks', async ({ open }) => {
    const { page } = await open();
    assertEqual(texts(await getState(page)), ['Make bed', 'Drink water', 'Stretch', 'Review plan'], 'task list');
});

test('Add Tasks modal adds tasks that persist across reload', async ({ open }) => {
    const { page } = await open({ tasks: [] });
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('Walk dog');
    await page.keyboard.press('Enter');
    await page.locator('#modalTaskInput').fill('Read');
    await page.keyboard.press('Enter');
    await page.locator('#done-adding-tasks').click();
    assertEqual(texts(await getState(page)), ['Walk dog', 'Read'], 'after adding');
    await page.reload();
    await waitForReady(page);
    assertEqual(texts(await getState(page)), ['Walk dog', 'Read'], 'after reload');
});

test('checking a task marks the row complete and fills the progress bar', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    await checkTask(page, 0);
    const s = await getState(page);
    assert(s.tasks[0].checked && s.tasks[0].completeClass, 'row 0 should be checked with .task-complete');
    assert(!s.tasks[1].completeClass, 'row 1 should not be complete');
    const width = await page.evaluate(() => document.getElementById('progressBar').style.width);
    assertEqual(width, '25%', 'progress bar width (1 of 4)');
});

// ─── Cycles & undo ──────────────────────────────────────────────────────

test('Auto Cycle completion counts ONE cycle and resets (double-count regression)', async ({ open }) => {
    const { page } = await open({ mode: 'auto-cycle' });
    for (let i = 0; i < 4; i++) await checkTask(page, i);
    await page.waitForFunction(() => localStorage.getItem('miniCycleLiteCycles') === '1', null, { timeout: 5000 });
    await page.waitForTimeout(800); // a second (buggy) increment would land here
    const s = await getState(page);
    assertEqual(s.cycles, 1, 'cycles after one completion');
    assertEqual(checkedPattern(s), '0000', 'tasks reset');
    assertEqual(await page.locator('#mini-cycle-count').textContent(), '1', 'displayed cycle count');
});

test('undo during the auto-reset delay cancels the reset', async ({ open }) => {
    const { page } = await open({ mode: 'auto-cycle' });
    for (let i = 0; i < 4; i++) await checkTask(page, i);
    // The reset is scheduled ~100ms after the last check, then waits 1.5s.
    // Undo inside that window — after it is pending, or there is nothing to cancel.
    await page.waitForTimeout(400);
    await page.locator('#undo-btn').click();
    await page.waitForTimeout(2200);
    const s = await getState(page);
    assertEqual(s.cycles, 0, 'no cycle counted');
    assertEqual(checkedPattern(s), '1110', 'last check undone, nothing reset');
});

test('undo/redo restore the cycle count after an Auto Cycle', async ({ open }) => {
    const { page } = await open({ mode: 'auto-cycle' });
    for (let i = 0; i < 4; i++) await checkTask(page, i);
    await page.waitForFunction(() => localStorage.getItem('miniCycleLiteCycles') === '1', null, { timeout: 5000 });
    await page.locator('#undo-btn').click();
    assertEqual((await getState(page)).cycles, 0, 'cycles after undo');
    await page.locator('#redo-btn').click();
    assertEqual((await getState(page)).cycles, 1, 'cycles after redo');
});

test('undo of a single check unchecks the box (undo no-op regression)', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    await checkTask(page, 1);
    await page.locator('#undo-btn').click();
    assertEqual(checkedPattern(await getState(page)), '0000', 'after undo');
    await page.locator('#redo-btn').click();
    assertEqual(checkedPattern(await getState(page)), '0100', 'after redo');
});

test('Manual Cycle: Complete All, then Start New Cycle counts one cycle', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const button = page.locator('#completeAll');
    await button.click();
    assertEqual(checkedPattern(await getState(page)), '1111', 'Complete All checks everything');
    assertEqual((await button.textContent()).trim(), 'Start New Cycle', 'button text once all are done');
    await button.click();
    const s = await getState(page);
    assertEqual(s.cycles, 1, 'cycles');
    assertEqual(checkedPattern(s), '0000', 'reset');
});

test('To-Do: Clear Completed removes checked tasks, counts them, and undo restores', async ({ open }) => {
    const { page } = await open({ mode: 'todo-mode' });
    await checkTask(page, 0);
    await checkTask(page, 2);
    await page.locator('#completeAll').click();
    let s = await getState(page);
    assertEqual(texts(s), ['Drink water', 'Review plan'], 'remaining tasks');
    assertEqual(s.cleared, 2, 'Tasks Cleared stat');
    await page.locator('#undo-btn').click();
    s = await getState(page);
    assertEqual(texts(s).length, 4, 'tasks restored');
    assertEqual(s.cleared, 0, 'cleared stat restored');
});

// ─── Modals ─────────────────────────────────────────────────────────────

test('Edit modal: Enter saves, empty is rejected, Escape cancels', async ({ open }) => {
    const { page } = await open();
    const dialog = page.locator('#edit-task-dialog');
    await taskOption(page, 1, 'edit-btn');
    assert(await dialog.isVisible(), 'edit modal opens');
    await page.locator('#editTaskInput').fill('Drink 2L water');
    await page.keyboard.press('Enter');
    assert(!(await dialog.isVisible()), 'closes on save');
    assertEqual(texts(await getState(page))[1], 'Drink 2L water', 'saved name');

    await taskOption(page, 1, 'edit-btn');
    await page.locator('#editTaskInput').fill('   ');
    await page.locator('#save-edit-task').click();
    assert(await dialog.isVisible(), 'stays open on an empty name');
    await page.keyboard.press('Escape');
    assert(!(await dialog.isVisible()), 'Escape closes');
    assertEqual(texts(await getState(page))[1], 'Drink 2L water', 'name unchanged after cancel');
});

test('Delete task asks first (Cancel focused), deletes on confirm, undo restores', async ({ open }) => {
    const { page } = await open();
    await taskOption(page, 0, 'delete-btn');
    assert(await page.locator('#confirm-dialog').isVisible(), 'confirm opens');
    await page.waitForTimeout(100);
    assertEqual(await page.evaluate(() => document.activeElement && document.activeElement.id),
        'confirm-dialog-cancel', 'danger action focuses Cancel');
    await page.locator('#confirm-dialog-ok').click();
    assertEqual(texts(await getState(page)), ['Drink water', 'Stretch', 'Review plan'], 'after delete');
    await page.locator('#undo-btn').click();
    assertEqual(texts(await getState(page)).length, 4, 'after undo');
});

test('menu confirms: Delete All, Reset Stats (Escape keeps), Try Full Version (cancel)', async ({ open }) => {
    const { page } = await open();
    await menuAction(page, 'delete-all-mini-cycle-tasks');
    await page.locator('#confirm-dialog-ok').click();
    assertEqual(texts(await getState(page)).length, 0, 'Delete All');
    await page.locator('#undo-btn').click();
    assertEqual(texts(await getState(page)).length, 4, 'Delete All undone');

    await page.evaluate(() => localStorage.setItem('miniCycleLiteCycles', '3'));
    await menuAction(page, 'reset-all-stats');
    // The dialog listens for Escape on itself and moves focus in ~50ms after
    // opening — wait for that, as a person pressing Escape effectively does.
    await page.waitForFunction(() => document.getElementById('confirm-dialog').contains(document.activeElement));
    await page.keyboard.press('Escape');
    assertEqual((await getState(page)).cycles, 3, 'Escape keeps stats');
    await menuAction(page, 'reset-all-stats');
    await page.locator('#confirm-dialog-ok').click();
    assertEqual((await getState(page)).cycles, 0, 'confirm resets stats');

    await menuAction(page, 'try-full-version');
    // The dialog used to say only "Your tasks will be preserved", and people
    // expected the list to appear in the full app. It says where the list stays.
    const handoff = await page.locator('#confirm-dialog-message').textContent();
    assert(/stays here in Lite/.test(handoff) && /will not appear in the full version/.test(handoff),
        `Try Full Version says the list stays in Lite (got "${handoff}")`);
    await page.locator('#confirm-dialog-cancel').click();
    assertEqual(await page.evaluate(() => localStorage.getItem('miniCycleForceFullVersion')), null,
        'cancel does not switch to the full version');
});

// Old Safari in private mode has localStorage but rejects every write. Until
// Dec 2026 the theme toggle, the mode selector and Try Full Version wrote
// unguarded, so the throw stopped each of them part-way (no redirect at all).
test('storage that rejects writes: theme, mode and Try Full Version still work', async ({ open }) => {
    const { page } = await open();
    await page.route('**/miniCycle.html?*', (route) => route.fulfill({ contentType: 'text/html', body: '<title>full</title>' }));
    await page.evaluate(() => {
        Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
    });

    await page.locator('#quick-dark-toggle').click();
    assert(await page.evaluate(() => document.body.className.indexOf('dark-mode') !== -1), 'dark mode applied');
    assertEqual(await page.locator('#quick-dark-toggle').getAttribute('aria-label'), 'Switch to light mode', 'toggle label follows');

    await setMode(page, 'manual-cycle');
    await page.locator('#completeAll').waitFor({ state: 'visible' });

    await menuAction(page, 'try-full-version');
    await page.locator('#confirm-dialog-ok').click();
    await page.waitForURL(/miniCycle\.html\?.*source=lite/, { timeout: 8000 });
});

test('feedback modal: Cancel sits in the footer, below the fields (overlap regression)', async ({ open }) => {
    const { page } = await open();
    await menuAction(page, 'open-feedback-modal');
    const modal = page.locator('#feedback-modal');
    assert(await modal.isVisible(), 'feedback modal opens');
    const cancel = await page.locator('#feedback-modal .feedback-cancel-btn').boundingBox();
    const close = await page.locator('#feedback-modal .feedback-modal-close').boundingBox();
    const textarea = await page.locator('#feedback-text').boundingBox();
    assert(cancel.y > textarea.y + textarea.height, 'Cancel is below the textarea');
    assert(cancel.y > close.y + close.height, 'Cancel does not overlap the header ✕');
    await page.locator('#feedback-modal .feedback-cancel-btn').click();
    assert(!(await modal.isVisible()), 'Cancel closes');
    await menuAction(page, 'open-feedback-modal');
    await page.locator('#feedback-modal .feedback-modal-close').click();
    assert(!(await modal.isVisible()), '✕ closes');
});

// ─── Gestures ───────────────────────────────────────────────────────────

test('mouse drag reorders, one undo step restores the order', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const rows = page.locator('#taskList .task');
    const from = await rows.nth(0).locator('.task-text').boundingBox();
    const to = await rows.nth(2).boundingBox();
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + from.height / 2 + 20, { steps: 4 });
    await page.mouse.move(from.x + 40, to.y + to.height - 4, { steps: 8 });
    await page.mouse.up();
    let s = await getState(page);
    assertEqual(texts(s), ['Drink water', 'Stretch', 'Make bed', 'Review plan'], 'after drag');
    assertEqual(s.saved, texts(s), 'new order saved');
    assertEqual(checkedPattern(s), '0000', 'drag did not toggle a task');
    await page.locator('#undo-btn').click();
    assertEqual(texts(await getState(page)), ['Make bed', 'Drink water', 'Stretch', 'Review plan'], 'after undo');
});

// The drag itself (Dec 2026): the lifted row used to stay in its slot and jump
// from one to the next; it now moves with the pointer.
test('mouse drag: the lifted row follows the pointer and stays inside the list', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const rows = page.locator('#taskList .task');
    const first = await rows.nth(0).boundingBox();
    const startY = first.y + first.height / 2;
    await page.mouse.move(first.x + 150, startY);
    await page.mouse.down();
    await page.mouse.move(first.x + 150, startY + 12, { steps: 3 });
    await page.mouse.move(first.x + 150, startY + 40, { steps: 4 });
    const lifted = page.locator('#taskList .task-dragging');
    const at = await lifted.boundingBox();
    const centre = at.y + at.height / 2;
    assert(Math.abs(centre - (startY + 40)) <= 6, `lifted row is under the pointer (row centre ${centre.toFixed(0)}, pointer ${(startY + 40).toFixed(0)})`);
    assertEqual(await lifted.locator('.task-text').textContent(), 'Make bed', 'the row that was pressed is the one lifted');

    // Far below the list: the row stops at the list's last slot.
    await page.mouse.move(first.x + 150, startY + 900, { steps: 6 });
    const list = await page.locator('#taskList').boundingBox();
    const low = await lifted.boundingBox();
    assert(low.y + low.height <= list.y + list.height + 8, 'lifted row does not leave the list');
    await page.mouse.up();
    assertEqual(texts(await getState(page)), ['Drink water', 'Stretch', 'Review plan', 'Make bed'], 'dropped at the end');
    await page.waitForTimeout(600);
    const leftovers = await page.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('#taskList .task'),
        (row) => row.style.transform || row.style.transition || /task-(dragging|dropped|holding)/.test(row.className)).length);
    assertEqual(leftovers, 0, 'rows left with drag styles after the drop');
});

// Reported the day the redesign shipped: a task from the middle of the list could
// not be dropped at the top. The lifted row stops at the top of the list, and
// the old rule (its middle must pass the first row's middle) could never be met
// from there when the rows are the same height.
test('drag: a task from the middle can be dropped at the very top, by mouse and by touch', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const rows = page.locator('#taskList .task');
    const third = await rows.nth(2).boundingBox();
    const first = await rows.nth(0).boundingBox();
    const x = third.x + 150;
    await page.mouse.move(x, third.y + third.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, third.y + third.height / 2 - 12, { steps: 3 });
    await page.mouse.move(x, first.y + first.height / 2, { steps: 10 });   // onto the first row, no overshoot
    await page.mouse.up();
    assertEqual(texts(await getState(page)), ['Stretch', 'Make bed', 'Drink water', 'Review plan'], 'mouse: third task dropped on the first row lands first');

    const touch = await open({ mode: 'manual-cycle' });
    await touch.page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const all = document.querySelectorAll('#taskList .task');
        const row = all[3];
        const txt = row.querySelector('.task-text');
        const from = row.getBoundingClientRect();
        const to = all[0].getBoundingClientRect();
        const fire = (type, y) => {
            const t = new Touch({ identifier: 1, target: txt, clientX: from.left + 120, clientY: y });
            txt.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,
                touches: type === 'touchend' ? [] : [t], targetTouches: type === 'touchend' ? [] : [t], changedTouches: [t] }));
        };
        const startY = from.top + from.height / 2;
        const endY = to.top + to.height / 2;
        fire('touchstart', startY);
        await sleep(450);
        for (let i = 1; i <= 12; i++) { fire('touchmove', startY + (endY - startY) * i / 12); await sleep(20); }
        fire('touchend', endY);
        await sleep(200);
    });
    assertEqual(texts(await getState(touch.page)), ['Review plan', 'Make bed', 'Drink water', 'Stretch'], 'touch: last task dropped on the first row lands first');
});

// The list has no scroller of its own: the page scrolls. Until Dec 2026 the
// drag still tried to scroll the list's container, so a long list could not be
// reordered past the bottom of the screen.
test('mouse drag: holding a task above the dock scrolls a long list', async ({ open }) => {
    const tasks = [];
    for (let i = 1; i <= 30; i++) tasks.push('Task ' + i);
    const { page } = await open({ mode: 'manual-cycle', tasks, viewport: { width: 375, height: 667 } });
    const first = await page.locator('#taskList .task').nth(0).boundingBox();
    const dockTop = (await page.locator('#footer-container').boundingBox()).y;
    await page.mouse.move(first.x + 150, first.y + first.height / 2);
    await page.mouse.down();
    await page.mouse.move(first.x + 150, first.y + first.height / 2 + 12, { steps: 3 });
    await page.mouse.move(first.x + 150, dockTop - 10, { steps: 8 });
    await page.waitForTimeout(1500);
    const scrolled = await page.evaluate(() => window.pageYOffset);
    await page.mouse.up();
    assert(scrolled > 200, `the page scrolled while the task was held near the dock (scrolled ${scrolled}px)`);
    const index = texts(await getState(page)).indexOf('Task 1');
    assert(index > 8, `Task 1 travelled past the first screen (now at position ${index + 1})`);
});

test('touch: holding a task tints it before it lifts, and a tap does not', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const seen = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const row = document.querySelectorAll('#taskList .task')[0];
        const txt = row.querySelector('.task-text');
        const b = row.getBoundingClientRect();
        const fire = (type) => {
            const t = new Touch({ identifier: 1, target: txt, clientX: b.left + 120, clientY: b.top + b.height / 2 });
            txt.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,
                touches: type === 'touchend' ? [] : [t], targetTouches: type === 'touchend' ? [] : [t], changedTouches: [t] }));
        };
        const state = () => (/task-holding/.test(row.className) ? 'holding' : /task-dragging/.test(row.className) ? 'lifted' : 'idle');
        const out = {};
        fire('touchstart'); await sleep(60); out.tapAt60 = state();
        fire('touchend'); await sleep(50); out.afterTap = state();
        fire('touchstart'); await sleep(220); out.holdAt220 = state();
        await sleep(230); out.holdAt450 = state();
        fire('touchend'); await sleep(50); out.released = state();
        return out;
    });
    assertEqual(seen, { tapAt60: 'idle', afterTap: 'idle', holdAt220: 'holding', holdAt450: 'lifted', released: 'idle' }, 'row state through a tap and a hold');
});

test('touch long-press drag reorders; sideways motion during it is not a swipe', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const result = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const row = document.querySelectorAll('#taskList .task')[0];
        const txt = row.querySelector('.task-text');
        const b = row.getBoundingClientRect();
        const fire = (type, x, y) => {
            const t = new Touch({ identifier: 1, target: txt, clientX: x, clientY: y });
            txt.dispatchEvent(new TouchEvent(type, {
                bubbles: true, cancelable: true,
                touches: type === 'touchend' ? [] : [t], targetTouches: type === 'touchend' ? [] : [t],
                changedTouches: [t],
            }));
        };
        // One row's pitch, measured: the rows have no gap between them now.
        const next = document.querySelectorAll('#taskList .task')[1].getBoundingClientRect();
        const x = b.left + 120, y = b.top + b.height / 2, step = next.top - b.top;
        fire('touchstart', x, y);
        await sleep(450);
        const lifted = /task-dragging/.test(row.className);
        // A row gives way once the lifted row covers half of it: 1.2 rows down
        // passes the next row's middle (at 0.5) and not the one after (at 1.5).
        fire('touchmove', x, y + step * 0.8); await sleep(30);
        fire('touchmove', x - 140, y + step * 1.2); await sleep(30);
        fire('touchend', x - 140, y + step * 1.2);
        await sleep(200);
        return { lifted };
    });
    assert(result.lifted, 'long-press lifts the task');
    const s = await getState(page);
    assertEqual(texts(s)[1], 'Make bed', 'task moved down one place');
    assert(!s.statsShowing, 'did not swipe to Stats');
    assertEqual(checkedPattern(s), '0000', 'no task toggled');
});

test('swipe: mouse drag across a row opens Stats without toggling it; drag back after using the pill', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const row = await page.locator('#taskList .task').nth(1).locator('.task-text').boundingBox();
    const y = row.y + row.height / 2;
    await page.mouse.move(row.x + 200, y);
    await page.mouse.down();
    await page.mouse.move(row.x + 100, y + 3, { steps: 6 });
    await page.mouse.up();
    let s = await getState(page);
    assert(s.statsShowing, 'drag left opened Stats');
    assertEqual(checkedPattern(s), '0000', 'the row under the drag was not toggled');

    await page.locator('.dot[data-view="tasks"]').click();
    await page.locator('.dot[data-view="stats"]').click(); // stale-flag regression: pill then swipe
    const panel = await page.locator('#stats-panel').boundingBox();
    await page.mouse.move(panel.x + 60, panel.y + 120);
    await page.mouse.down();
    await page.mouse.move(panel.x + 180, panel.y + 122, { steps: 6 });
    await page.mouse.up();
    s = await getState(page);
    assert(!s.statsShowing, 'drag right returned to Tasks');
});

test('a quick touch flick across a row does not toggle it', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const txt = document.querySelectorAll('#taskList .task-text')[2];
        const b = txt.getBoundingClientRect();
        const fire = (type, x, y) => {
            const t = new Touch({ identifier: 2, target: txt, clientX: x, clientY: y });
            txt.dispatchEvent(new TouchEvent(type, {
                bubbles: true, cancelable: true,
                touches: type === 'touchend' ? [] : [t], changedTouches: [t],
            }));
        };
        fire('touchstart', b.left + 20, b.top + 10);
        await sleep(60);
        fire('touchend', b.left + 20, b.top - 50);
        await sleep(200);
    });
    assertEqual(checkedPattern(await getState(page)), '0000', 'flick did not toggle');
});

// ─── Help, layout ───────────────────────────────────────────────────────

test('help popup highlights the current mode and follows mode changes', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    await page.locator('#quick-help-toggle').click();
    await page.locator('#help-next').click();   // the modes are Help's second page
    const active = () => page.evaluate(() => {
        const el = document.querySelector('#help-window .help-mode-active');
        return el && el.getAttribute('data-help-mode');
    });
    const shown = () => page.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('#help-window .help-mode'), (el) => el.offsetHeight > 0).length);
    assertEqual(await active(), 'manual-cycle', 'initial highlight');
    assertEqual(await shown(), 3, 'all three modes are described');
    await setMode(page, 'todo-mode');
    assertEqual(await active(), 'todo-mode', 'after switching mode');
});

test('high-priority icon sits after the text; task names stay aligned', async ({ open }) => {
    const { page } = await open({ tasks: ['One', { text: 'Two', highPriority: true }, 'Three'] });
    const row = page.locator('#taskList .task').nth(1);
    const icon = await row.locator('.priority-indicator').boundingBox();
    const text = await row.locator('.task-text').boundingBox();
    const dots = await row.locator('.three-dots-btn').boundingBox();
    const otherText = await page.locator('#taskList .task').nth(0).locator('.task-text').boundingBox();
    assert(icon.x >= text.x + text.width, 'icon is to the right of the text');
    assert(icon.x + icon.width <= dots.x, 'icon does not overlap the ⋯ button');
    assertEqual(Math.round(text.x), Math.round(otherText.x), 'task name aligned with other rows');
});

// A message rests on the dock. Before Dec 2026 it floated over the routine's
// name and progress, the first thing a person reads.
test('toast rests on the dock: clear of the routine header, the tabs and the bar (phone)', async ({ open }) => {
    const { page } = await open({ viewport: { width: 375, height: 812 }, notifications: true, mode: 'manual-cycle' });
    const gapAbove = async (selector) => {
        await page.evaluate(() => window.showNotification('Test toast', 'info', 0));
        await page.waitForTimeout(300);
        const toast = await page.locator('.mc-toast').boundingBox();
        const below = await page.locator(selector).boundingBox();
        return { gap: below.y - (toast.y + toast.height), toast };
    };
    const tasks = await gapAbove('#mode-button');
    assert(tasks.gap >= 0 && tasks.gap <= 16, `toast should sit 0–16px above the dock tabs (gap ${tasks.gap.toFixed(1)}px)`);
    const head = await page.locator('.routine-head').boundingBox();
    assert(tasks.toast.y > head.y + head.height, 'toast does not cover the routine header');

    await page.locator('.dot[data-view="stats"]').click();
    const stats = await gapAbove('.footer-nav-row');
    assert(stats.gap >= 0 && stats.gap <= 16, `on Stats the toast sits 0–16px above the bar (gap ${stats.gap.toFixed(1)}px)`);

    await page.locator('.dot[data-view="tasks"]').click();
    await page.locator('#focus-toggle').click();
    const focus = await gapAbove('#mode-button');
    assert(focus.gap >= 0 && focus.gap <= 16, `in focus view the toast sits 0–16px above the dock tabs (gap ${focus.gap.toFixed(1)}px)`);
});

// One message per action was the old habit. A message is for what the page
// does not already show.
test('no toast for an action whose result is on screen (add, check, flag, move, mode, theme, undo)', async ({ open }) => {
    const { page } = await open({ notifications: true, mode: 'manual-cycle' });
    await page.evaluate(() => {
        window.__toasts = [];
        const original = window.showNotification;
        window.showNotification = function (message) { window.__toasts.push(message); return original.apply(this, arguments); };
    });
    await checkTask(page, 0);
    await taskOption(page, 1, 'priority-btn');
    await taskOption(page, 1, 'move-down-btn');
    await page.locator('#undo-btn').click();
    await page.locator('#redo-btn').click();
    await setMode(page, 'todo-mode');
    await page.locator('#quick-dark-toggle').click();
    await page.locator('#focus-toggle').click();
    await page.locator('#focus-toggle').click(); // back out: full screen has no Add task
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('Walk dog');
    await page.keyboard.press('Enter');
    await page.locator('#done-adding-tasks').click();
    assertEqual(await page.evaluate(() => window.__toasts), [], 'toasts shown');

    // A refusal still speaks.
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalAddTask').click();
    assertEqual(await page.evaluate(() => window.__toasts), ['Please enter a task'], 'an empty task is still refused out loud');
});

// ─── Image fallback & contrast (Dec 2026) ───────────────────────────────────────

test('a logo image that fails to load is hidden, and the page has no inline event handlers', async ({ open }) => {
    const { page } = await open();
    // The fallback used to be an inline onerror="" on each <img>. The site's
    // Content-Security-Policy has no 'unsafe-inline', so it never ran.
    const html = await page.evaluate(() => fetch(location.href).then((r) => r.text()));
    const inline = html.replace(/<script[\s\S]*?<\/script>/g, '').match(/<[a-z][^>]*\son[a-z]+\s*=/gi) || [];
    assertEqual(inline.map((m) => m.slice(0, 60)), [], 'inline on*="" attributes in the HTML');
    const count = await page.locator('img[data-hide-on-error]').count();
    assert(count >= 3, `expected the three logo images to carry data-hide-on-error (found ${count})`);
    await page.evaluate(() => {
        const imgs = document.querySelectorAll('img[data-hide-on-error]');
        for (let i = 0; i < imgs.length; i++) imgs[i].src = '/web/lite/tests/__no-such-image__.png';
    });
    await page.waitForFunction(() => {
        const imgs = document.querySelectorAll('img[data-hide-on-error]');
        for (let i = 0; i < imgs.length; i++) if (getComputedStyle(imgs[i]).display !== 'none') return false;
        return true;
    }, null, { timeout: 5000 });
});

// Walks the screens a person actually sees and measures every piece of text and
// every meaningful outline on real pixels (see contrast.cjs). A failure names
// the element, the ratio it has and the ratio it needs.
async function contrastWalk(page, { emptyState }) {
    const failures = [];
    let measured = 0;
    const settle = async () => {
        await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
        await page.waitForTimeout(250);
    };
    const look = async (label, { keepPointer } = {}) => {
        if (!keepPointer) await page.mouse.move(2, 300);
        await settle();
        const result = await measureContrast(page, label);
        measured += result.measured;
        failures.push(...result.failures);
    };
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });

    if (emptyState) {
        await page.waitForTimeout(300);
        await look('first screen');
        await page.evaluate(() => { const e = document.getElementById('empty-state'); if (e) e.scrollIntoView(false); });
        await look('first screen, scrolled to the tips');
        return { failures, measured };
    }

    await checkTask(page, 0);
    await look('task list');
    await page.locator('#taskList .task').nth(1).locator('.three-dots-btn').click();
    await look('task menu open, pointer still on its button', { keepPointer: true });
    await page.locator('#taskList .task').nth(1).locator('.edit-btn').click();
    await look('Edit Task dialog');
    await page.locator('#close-edit-task-dialog').click();

    await page.locator('#open-add-task-modal').click();
    await look('Add Tasks dialog, empty');
    await page.locator('#modalTaskInput').fill('One more');
    await page.locator('#modalAddTask').click();
    await look('Add Tasks dialog, one task added');
    await page.locator('#done-adding-tasks').click();

    await page.locator('#quick-help-toggle').click();
    await look('help popup');
    await page.locator('#quick-help-toggle').click();

    await menuAction(page, 'open-feedback-modal');
    await look('feedback dialog');
    await page.locator('#feedback-modal .feedback-cancel-btn').click();
    await menuAction(page, 'reset-all-stats');
    await look('confirm dialog');
    await page.locator('#confirm-dialog .modal-cancel-btn').click();
    if (await page.locator('#close-main-menu').isVisible()) {
        await look('menu');
        await page.locator('#close-main-menu').click();
    }

    await page.locator('.navigation-dots .dot[data-view="stats"]').click();
    await page.waitForTimeout(500);
    await look('Stats');
    return { failures, measured };
}

[
    { where: 'web Lite, phone', opts: { viewport: { width: 390, height: 844 } } },
    // Lite restyles buttons, titles and the task row per breakpoint, so each gets its own pass.
    { where: 'web Lite, tablet', opts: { viewport: { width: 690, height: 1000 } } },
    { where: 'web Lite, desktop', opts: { viewport: { width: 1280, height: 800 } } },
    // 2x: the popup's 0.85 zoom makes its 2px outlines 1.7px, which a 1x
    // screenshot blends into the background.
    { where: 'Chrome Edition popup', opts: { chrome: true, viewport: { width: 400, height: 600 }, deviceScaleFactor: 2 } },
].forEach(({ where, opts }) => {
    [false, true].forEach((dark) => {
        const mode = dark ? 'dark' : 'light';
        test(`contrast: ${where}, ${mode}: every text and outline meets its minimum`, async ({ open }) => {
            const { page } = await open(Object.assign({ mode: 'manual-cycle', dark }, opts));
            const { failures, measured } = await contrastWalk(page, { emptyState: false });
            assert(measured >= 80, `expected to measure 80+ items, measured ${measured}: the walk is not reaching its screens`);
            assert(failures.length === 0, `${failures.length} of ${measured} below minimum:\n      ` + failures.join('\n      '));
        });
        test(`contrast: ${where}, ${mode}: first screen (no tasks yet)`, async ({ open }) => {
            const { page } = await open(Object.assign({ tasks: [], dark }, opts));
            const { failures, measured } = await contrastWalk(page, { emptyState: true });
            assert(measured >= 15, `expected to measure 15+ items, measured ${measured}`);
            assert(failures.length === 0, `${failures.length} of ${measured} below minimum:\n      ` + failures.join('\n      '));
        });
    });
});

// ─── Mode menu and full screen ──────────────────────────────────────────────

test('mode menu: opens from the tab, says what each mode does, ticks the current one, and sets the mode', async ({ open }) => {
    const { page } = await open();
    const menu = page.locator('#mode-menu');
    const button = page.locator('#mode-button');
    assert(!(await menu.isVisible()), 'menu starts closed');
    assert(!(await page.locator('#mode-selector').isVisible()), 'the system dropdown is not shown once the menu is set up');
    assertEqual((await page.locator('#mode-button-label').textContent()).trim(), 'Auto Cycle', 'tab names the current mode');

    await button.click();
    assert(await menu.isVisible(), 'menu opens');
    assertEqual(await button.getAttribute('aria-expanded'), 'true', 'tab says it is expanded');
    const rows = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#mode-menu .mode-option'), (o) => ({
        name: o.querySelector('strong').textContent,
        note: o.querySelector('.mode-option-note').textContent.length > 15,
        checked: o.getAttribute('aria-checked'),
        focused: document.activeElement === o,
    })));
    assertEqual(rows, [
        { name: 'Auto Cycle', note: true, checked: 'true', focused: true },
        { name: 'Manual Cycle', note: true, checked: 'false', focused: false },
        { name: 'To-Do', note: true, checked: 'false', focused: false },
    ], 'rows');

    // Keyboard: down to Manual Cycle, Enter chooses it, focus returns to the tab.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert(!(await menu.isVisible()), 'choosing closes the menu');
    assertEqual((await page.locator('#mode-button-label').textContent()).trim(), 'Manual Cycle', 'tab follows');
    assertEqual(await page.evaluate(() => [document.getElementById('mode-selector').value, localStorage.getItem('miniCycleLiteMode'), document.activeElement.id]),
        ['manual-cycle', 'manual-cycle', 'mode-button'], 'mode set, saved, focus back on the tab');
    await page.locator('#completeAll').waitFor({ state: 'visible' });

    // Escape and a click elsewhere both close it without changing anything.
    await button.click();
    await page.keyboard.press('Escape');
    assert(!(await menu.isVisible()), 'Escape closes');
    await button.click();
    await page.locator('#taskList').click({ position: { x: 300, y: 5 } });
    assert(!(await menu.isVisible()), 'a click outside closes');
    assertEqual((await page.locator('#mode-button-label').textContent()).trim(), 'Manual Cycle', 'mode unchanged');
});

test('full screen: progress and cycles stay, the bar goes, and a swipe still reaches Stats', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle', viewport: { width: 375, height: 812 } });
    await page.evaluate(() => localStorage.setItem('miniCycleLiteCycles', '7'));
    await page.reload();
    await waitForReady(page);
    await checkTask(page, 0);
    await page.locator('#focus-toggle').click();
    const seen = await page.evaluate(() => {
        const shown = (sel) => { const e = document.querySelector(sel); return !!e && e.getBoundingClientRect().height > 0; };
        return {
            progress: document.getElementById('progress-label').textContent,
            progressShown: shown('#progress-label'),
            cycles: document.querySelector('.cycle-count').textContent.replace(/\s+/g, ' ').trim(),
            cyclesShown: shown('.cycle-count'),
            bar: shown('.footer-nav-row'),
            undo: shown('#undo-btn'),
            exitLooksPressed: getComputedStyle(document.getElementById('focus-toggle')).backgroundColor !== 'rgba(0, 0, 0, 0)',
            modeTab: shown('#mode-button'),
            completeAll: shown('#completeAll'),
        };
    });
    assertEqual(seen, { progress: '1 of 4 tasks complete', progressShown: true, cycles: '7 cycles', cyclesShown: true,
        bar: false, undo: false, exitLooksPressed: true, modeTab: true, completeAll: true }, 'full screen');
    // Undo has no button here, but its keyboard shortcut still works.
    await page.keyboard.press('Control+z');
    assertEqual(checkedPattern(await getState(page)), '0000', 'Ctrl+Z still undoes in full screen');
    await checkTask(page, 0);

    const row = await page.locator('#taskList .task').nth(2).boundingBox();
    const y = row.y + row.height / 2;
    await page.mouse.move(row.x + 280, y);
    await page.mouse.down();
    await page.mouse.move(row.x + 60, y, { steps: 8 });
    await page.mouse.up();
    assert((await getState(page)).statsShowing, 'a sideways drag opens Stats with no bar');
    const box = await page.locator('#stats-panel').boundingBox();
    await page.mouse.move(box.x + 60, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 280, box.y + 200, { steps: 8 });
    await page.mouse.up();
    assert(!(await getState(page)).statsShowing, '...and the other way comes back');
});

// Reported from an iPhone the day the redesign shipped: Stats needed a scroll
// to reach the second row of badges, and its empty bar looked full.
test('stats: the whole page fits a phone screen, and an empty bar reads as empty', async ({ open }) => {
    const { page } = await open();
    await page.setViewportSize({ width: 393, height: 700 });   // an iPhone in Safari with both bars showing
    await page.locator('.dot[data-view="stats"]').click();
    await page.waitForTimeout(350);
    const fit = await page.evaluate(() => {
        const last = document.querySelectorAll('#stats-panel .badge-label');
        const dock = document.querySelector('.dock-inner').getBoundingClientRect();
        return {
            scrolls: document.documentElement.scrollHeight > window.innerHeight,
            lastLabelAboveDock: last[last.length - 1].getBoundingClientRect().bottom <= dock.top - 32,   // clear of the fade too
            track: getComputedStyle(document.querySelector('.stats-routine .progress-container')).backgroundColor,
        };
    });
    assertEqual(fit, { scrolls: false, lastLabelAboveDock: true, track: 'rgb(213, 223, 239)' }, 'Stats fits with no scroll; the empty track is grey');
});

test('add tasks from Stats: Done goes to the task list; closing without adding stays on Stats', async ({ open }) => {
    const { page } = await open();
    await page.locator('.dot[data-view="stats"]').click();
    await page.locator('#open-add-task-modal').click();
    await page.locator('#close-add-task-modal').click();
    assert(await page.locator('#stats-panel').isVisible(), 'closing with nothing added stays on Stats');
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('Added from Stats');
    await page.locator('#modalTaskInput').press('Enter');
    await page.locator('#done-adding-tasks').click();
    assert(await page.locator('#task-view').isVisible() && !(await page.locator('#stats-panel').isVisible()), 'Done shows the task list');
    assert(texts(await getState(page)).indexOf('Added from Stats') !== -1, 'with the new task in it');
});

// Badges used to be a fixed four that stopped at 50. A row still shows four,
// but moves on: once three are earned its last medal is the next to earn. The
// dialog lists the earned ones.
test('badges: a row of four that moves on as badges are earned; View all earned badges lists them', async ({ open }) => {
    const rowOf = (page, id) => page.evaluate((rowId) => Array.prototype.map.call(
        document.querySelectorAll('#' + rowId + ' .badge'),
        (b) => b.textContent + (b.classList.contains('unlocked') ? '*' : '')), id);

    // Nothing earned: the first four, and no button, since there is nothing to view.
    const fresh = await open();
    await fresh.page.locator('.dot[data-view="stats"]').click();
    assertEqual(await rowOf(fresh.page, 'cycle-badges'), ['1', '10', '25', '50'], 'no cycles: the first four, none earned');
    assert(!(await fresh.page.locator('#see-all-badges').isVisible()), 'no View all earned badges button before a badge is earned');

    // 300 cycles and 12 cleared, as someone arriving from the old four badges.
    const { page } = await open();
    await page.evaluate(() => {
        localStorage.setItem('miniCycleLiteCycles', '300');
        localStorage.setItem('miniCycleLiteToDoDeleted', '12');
        localStorage.setItem('miniCycleLite_celebratedBadges', '[1,10,25,50]');       // what the old four had announced
        localStorage.setItem('miniCycleLite_celebratedClearedBadges', '[1,10]');
        localStorage.removeItem('miniCycleLiteBadgeSet');
        localStorage.setItem('miniCycleLiteNotifications', 'on');
    });
    await page.reload();
    await waitForReady(page);
    await page.waitForTimeout(700);
    assertEqual((await page.locator('.mc-toast').allTextContents()).filter((t) => /Achievement/.test(t)), [], 'badges passed before they existed are not announced on arrival');
    await page.locator('.dot[data-view="stats"]').click();
    assertEqual(await rowOf(page, 'cycle-badges'), ['50*', '100*', '250*', '500'], '300 cycles: three earned and the next');
    assertEqual(await rowOf(page, 'cleared-badges'), ['1*', '10*', '25', '50'], '12 cleared: still the first four, two earned');
    assertEqual(await page.locator('#see-all-badges').textContent(), 'View all earned badges (8)', 'button counts both rows');

    await page.locator('#see-all-badges').click();
    assert(await page.locator('#badges-dialog').isVisible(), 'dialog opens');
    assertEqual(await rowOf(page, 'all-cycle-badges'), ['1*', '10*', '25*', '50*', '100*', '250*'], 'the earned cycle badges, and no others');
    assertEqual(await rowOf(page, 'all-cleared-badges'), ['1*', '10*'], 'the earned cleared badges');
    assertEqual(await page.locator('#all-cycle-badges-count').textContent(), '6 earned', 'cycle total');
    assertEqual(await page.locator('#next-cycle-badge').textContent(), 'Next badge: 500 cycles', 'what comes next');
    const box = await page.evaluate(() => {
        const r = document.querySelector('.badges-dialog-content').getBoundingClientRect();
        return { top: r.top >= 0, bottom: r.bottom <= window.innerHeight };
    });
    assertEqual(box, { top: true, bottom: true }, 'the dialog fits the screen');
    await page.keyboard.press('Escape');
    assert(!(await page.locator('#badges-dialog').isVisible()), 'Escape closes it');
    assertEqual(await page.evaluate(() => document.activeElement.id), 'see-all-badges', 'focus returns to the button');

    // Far along: short numbers in the medal, commas under it, and a dialog that still fits.
    await page.evaluate(() => { localStorage.setItem('miniCycleLiteCycles', '1000000'); localStorage.removeItem('miniCycleLiteBadgeSet'); });
    await page.reload();
    await waitForReady(page);
    await page.locator('.dot[data-view="stats"]').click();
    assertEqual(await rowOf(page, 'cycle-badges'), ['100k*', '250k*', '500k*', '1M*'], 'every badge earned: the last four');
    assertEqual(await page.locator('#cycle-badges .badge-label').nth(0).textContent(), '100,000 cycles', 'caption with commas');
    await page.locator('#see-all-badges').click();
    assertEqual(await page.locator('#all-cycle-badges .badge').count(), 17, 'seventeen badges up to a million');
    assertEqual(await page.locator('#next-cycle-badge').textContent(), 'Every badge earned', 'nothing left');
    const tall = await page.evaluate(() => {
        const r = document.querySelector('.badges-dialog-content').getBoundingClientRect();
        return { top: r.top >= 0, bottom: r.bottom <= window.innerHeight };
    });
    assertEqual(tall, { top: true, bottom: true }, 'a full dialog still fits: its list scrolls inside');
});

test('badges: earning the next one celebrates it and moves the row on', async ({ open }) => {
    const { page } = await open({ mode: 'auto-cycle', notifications: true });
    await page.evaluate(() => { localStorage.setItem('miniCycleLiteCycles', '99'); });
    await page.reload();
    await waitForReady(page);
    for (let i = 0; i < 4; i++) await checkTask(page, i);   // completes the 100th cycle
    await page.waitForTimeout(3000);
    assertEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('miniCycleLite_celebratedBadges')).indexOf(100) !== -1), true, 'the 100 badge is celebrated');
    await page.locator('.dot[data-view="stats"]').click();
    const row = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#cycle-badges .badge'),
        (b) => b.textContent + (b.classList.contains('unlocked') ? '*' : '')));
    assertEqual(row, ['25*', '50*', '100*', '250'], 'the row moved on: 100 earned, 250 next');
});

// From a review: a task typed into the box and left there was thrown away by
// Done, and quotes and < were removed from saved tasks.
test('add tasks: Done adds what is still in the box, and a task keeps its quotes and angle brackets', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('Read "Dune" <ch. 3>');
    await page.locator('#done-adding-tasks').click();   // no press of Add
    const all = texts(await getState(page));
    assertEqual(all[all.length - 1], 'Read "Dune" <ch. 3>', 'the typed task was added, as typed');

    // Two with Add, a third left in the box: all three arrive.
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('One');
    await page.locator('#modalAddTask').click();
    await page.locator('#modalTaskInput').fill('Two');
    await page.locator('#modalAddTask').click();
    await page.locator('#modalTaskInput').fill('Three');
    await page.locator('#done-adding-tasks').click();
    assertEqual(texts(await getState(page)).slice(-3), ['One', 'Two', 'Three'], 'added tasks and the one still in the box');

    // Markup in a task is shown as text and is never run; it survives a reload.
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('<img src=x onerror="window.__ran = 1">');
    await page.locator('#done-adding-tasks').click();
    await page.reload();
    await waitForReady(page);
    const safe = await page.evaluate(() => {
        const rows = document.querySelectorAll('#taskList .task');
        const last = rows[rows.length - 1];
        return { text: last.querySelector('.task-text').textContent, images: last.querySelectorAll('img').length, ran: window.__ran === 1,
            name: last.querySelector('input[type="checkbox"]').getAttribute('aria-label') };
    });
    assertEqual(safe, { text: '<img src=x onerror="window.__ran = 1">', images: 0, ran: false, name: '<img src=x onerror="window.__ran = 1">' }, 'markup is text, not an element');
    // The delete confirmation quotes it as text too.
    await page.locator('#taskList .task').last().locator('.three-dots-btn').click();
    await page.locator('#taskList .task').last().locator('.delete-btn').click();
    assertEqual(await page.evaluate(() => document.querySelectorAll('#confirm-dialog img').length + (window.__ran === 1 ? 1 : 0)), 0, 'and in the confirm window');
    await page.locator('#confirm-dialog-cancel').click();
});

// The full app's marks, on Lite's logo: a finished cycle turns it like a coin,
// and clearing completed tasks passes a blue line down it and back.
test('logo: a finished cycle turns it once, and clearing completed tasks scans it', async ({ open }) => {
    const { page } = await open({ mode: 'auto-cycle' });
    for (let i = 0; i < 4; i++) await checkTask(page, i);
    await page.waitForFunction(() => document.querySelector('.header-logo').classList.contains('logo-spin'), null, { timeout: 4000 });
    assertEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.header-logo')).animationName), 'liteLogoFlip', 'the logo turns');
    await page.waitForTimeout(900);
    assert(!(await page.evaluate(() => document.querySelector('.header-logo').classList.contains('logo-spin'))), 'and comes to rest');

    const todo = await open({ mode: 'todo-mode' });
    await checkTask(todo.page, 0);
    await todo.page.locator('#completeAll').click();
    const line = await todo.page.evaluate(() => {
        const el = document.querySelector('.logo-scan-line');
        if (!el) return null;
        const a = el.getBoundingClientRect();
        const b = document.querySelector('.header-logo').getBoundingClientRect();
        return { overLogo: a.left <= b.left && a.right >= b.right && a.top >= b.top - 2 && a.bottom <= b.bottom + 2, animation: getComputedStyle(el).animationName };
    });
    assertEqual(line, { overLogo: true, animation: 'liteLogoScan' }, 'a line is laid over the logo and scans it');
    await todo.page.waitForTimeout(1100);
    assertEqual(await todo.page.locator('.logo-scan-line').count(), 0, 'the line is removed afterwards');
});

// A list finished in Manual Cycle or To-Do, then switched to Auto Cycle, is a
// finished list in Auto Cycle: it resets and counts, as the full app does.
test('switching to Auto Cycle with every task checked resets the list and counts the cycle', async ({ open }) => {
    for (const from of ['manual-cycle', 'todo-mode']) {
        const { page } = await open({ mode: from });
        for (let i = 0; i < 4; i++) await checkTask(page, i);
        const before = (await getState(page)).cycles;
        assertEqual(checkedPattern(await getState(page)), '1111', `${from}: all checked, not yet reset`);
        await setMode(page, 'auto-cycle');
        await page.waitForFunction(() => document.querySelectorAll('#taskList input:checked').length === 0, null, { timeout: 5000 });
        const after = await getState(page);
        assertEqual(texts(after).length, 4, `${from}: the tasks are kept`);
        assertEqual(after.cycles, before + 1, `${from}: one cycle counted`);
        // One undo step puts the checks back and takes the cycle away.
        await page.locator('#undo-btn').click();
        const undone = await getState(page);
        assertEqual([checkedPattern(undone), undone.cycles], ['1111', before], `${from}: undo restores the checks and the count`);
        // ...and the mode it was finished in. Undoing only the reset left a
        // fully checked list sitting in Auto Cycle (Dec 2026 review).
        const mode = () => page.evaluate(() => [document.getElementById('mode-selector').value, localStorage.getItem('miniCycleLiteMode'), document.getElementById('mode-button-label').textContent]);
        const name = from === 'manual-cycle' ? 'Manual Cycle' : 'To-Do';
        assertEqual(await mode(), [from, from, name], `${from}: undo goes back to the mode too`);
        if (from === 'manual-cycle') assertEqual((await page.locator('#completeAll').textContent()).trim(), 'Start New Cycle', 'and its button is ready again');
        // Redo: Auto Cycle again, reset, the cycle counted. Undo once more: back.
        await page.locator('#redo-btn').click();
        const redone = await getState(page);
        assertEqual([checkedPattern(redone), redone.cycles, (await mode())[0]], ['0000', before + 1, 'auto-cycle'], `${from}: redo returns to Auto Cycle, reset`);
        await page.waitForTimeout(1800);   // nothing resets a second time
        assertEqual((await getState(page)).cycles, before + 1, `${from}: and no second cycle is counted`);
        await page.locator('#undo-btn').click();
        const again = await getState(page);
        assertEqual([checkedPattern(again), again.cycles, (await mode())[0]], ['1111', before, from], `${from}: undo again goes back again`);
    }

    // An ordinary Auto Cycle reset is not a change of mode: undo stays in Auto Cycle.
    {
        const { page } = await open({ mode: 'auto-cycle', tasks: [{ text: 'One' }] });
        await checkTask(page, 0);
        await page.waitForFunction(() => document.querySelectorAll('#taskList input:checked').length === 0, null, { timeout: 5000 });
        await page.locator('#undo-btn').click();
        assertEqual(await page.evaluate(() => document.getElementById('mode-selector').value), 'auto-cycle', 'undoing an ordinary reset keeps Auto Cycle');
    }

    // Not when something is still unchecked.
    const { page } = await open({ mode: 'manual-cycle' });
    await checkTask(page, 0);
    await setMode(page, 'auto-cycle');
    await page.waitForTimeout(2000);
    assertEqual(checkedPattern(await getState(page)), '1000', 'a part-done list is left alone');
});

// ─── Sound ───────────────────────────────────────────────────────────────────

// Audio is replaced with a recorder: what was asked to play, unmuted.
const recordSounds = () => {
    window.__played = [];
    window.Audio = function (src) {
        this.src = src;
        this.muted = false;
        this.play = function () { if (!this.muted) window.__played.push(String(this.src).split('/').pop()); };
        this.pause = function () {};
    };
};

test('sound: on for someone new, off for someone who already had a list; one switch, in the top row or the menu', async ({ open }) => {
    const fresh = await open({ firstVisit: true });
    assertEqual(await fresh.page.evaluate(() => localStorage.getItem('miniCycleLiteSound')), 'on', 'a first visit starts with sound on');

    // A phone wide enough: the speaker is in the top row, and the menu has no Sound line.
    const { page } = await open({ viewport: { width: 393, height: 760 } });   // a saved list, and no choice made yet
    assertEqual(await page.evaluate(() => localStorage.getItem('miniCycleLiteSound')), 'off', 'an existing list starts with sound off');
    await page.evaluate(recordSounds);
    const header = page.locator('#sound-toggle');
    assert(await header.isVisible(), 'the speaker button is in the top row at 393 wide');
    const room = await page.evaluate(() => document.querySelector('.header-actions').getBoundingClientRect().left - document.querySelector('.header-logo').getBoundingClientRect().right);
    assert(room >= 8, `it clears the logo (gap ${Math.round(room)}px)`);
    assertEqual(await header.getAttribute('aria-pressed'), 'false', 'shown as off');
    await header.click();
    assertEqual(await page.evaluate(() => [localStorage.getItem('miniCycleLiteSound'), document.getElementById('sound-toggle').getAttribute('aria-pressed'), window.__played]),
        ['on', 'true', ['reset.mp3']], 'switched on, and the sound plays once so you hear what it is');
    await header.click();
    assertEqual(await page.evaluate(() => [localStorage.getItem('miniCycleLiteSound'), window.__played.length]), ['off', 1], 'switched off, in silence');
    await page.locator('#menu-button').click();
    assert(!(await page.locator('#toggle-sound').isVisible()), 'no Sound line in the menu when the button is in the top row');

    // A narrow phone: no room in the top row, so Sound is a line in the menu.
    const narrow = await open({ viewport: { width: 320, height: 640 } });
    await narrow.page.evaluate(recordSounds);
    assert(!(await narrow.page.locator('#sound-toggle').isVisible()), 'no speaker button at 320 wide');
    const overlap = await narrow.page.evaluate(() => document.querySelector('.header-actions').getBoundingClientRect().left - document.querySelector('.header-logo').getBoundingClientRect().right);
    assert(overlap >= 0, `the top row still clears the logo (gap ${Math.round(overlap)}px)`);
    await narrow.page.locator('#menu-button').click();
    assertEqual(await narrow.page.locator('#toggle-sound-label').textContent(), 'Sound: Off', 'the menu line says so');
    await narrow.page.locator('#toggle-sound').click();
    assertEqual(await narrow.page.locator('#toggle-sound-label').textContent(), 'Sound: On', 'switched on from the menu');
    assertEqual(await narrow.page.evaluate(() => [localStorage.getItem('miniCycleLiteSound'), window.__played]), ['on', ['reset.mp3']], 'saved and heard');
    await narrow.page.reload();
    await waitForReady(narrow.page);
    await narrow.page.locator('#menu-button').click();
    assertEqual(await narrow.page.locator('#toggle-sound-label').textContent(), 'Sound: On', 'the choice is kept');
});

// The one-time notice for someone who used Lite before the redesign now
// mentions sound, and says where its switch is on their screen. Someone who
// has already seen that notice gets no second window: sound just arrives off.
test('notice: it mentions sound and where its switch is; no second notice for someone who has seen it', async ({ open }) => {
    const soundLine = async (viewport) => {
        const { page } = await open({ viewport, returning: true });
        await page.locator('#new-look-ok').waitFor({ state: 'visible', timeout: 6000 });
        return page.evaluate(() => ({
            title: document.getElementById('new-look-title').textContent,
            sound: document.getElementById('new-look-sound-text').textContent,
            lines: document.querySelectorAll('.new-look-list li').length,
        }));
    };
    const wide = await soundLine({ width: 393, height: 760 });
    assertEqual([wide.title, wide.lines], ['miniCycle lite has a new look', 5], 'the notice, with a fifth line');
    assert(/It starts off\. Turn it on with the speaker button at the top\./.test(wide.sound), `wide: points to the top row (got "${wide.sound}")`);
    const narrow = await soundLine({ width: 320, height: 640 });
    assert(/Turn it on with Sound in the menu\./.test(narrow.sound), `narrow: points to the menu (got "${narrow.sound}")`);

    // Arriving from the old Lite with cycles already done: the badges earned
    // before they existed are not announced, and no message sits on the notice.
    const old = await open({ viewport: { width: 320, height: 640 }, returning: true, notifications: true });
    await old.page.evaluate(() => {
        localStorage.setItem('miniCycleLiteCycles', '12');
        localStorage.setItem('miniCycleLiteToDoDeleted', '3');
        localStorage.removeItem('miniCycleLite_celebratedBadges');
        localStorage.removeItem('miniCycleLite_celebratedClearedBadges');
        localStorage.removeItem('miniCycleLiteBadgeSet');
        localStorage.removeItem('miniCycleLiteSeenLook');
    });
    await old.page.reload();
    await old.page.locator('#new-look-ok').waitFor({ state: 'visible', timeout: 6000 });
    assertEqual(await old.page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('.mc-toast-body'), (t) => t.textContent).filter((t) => /Achievement/.test(t))),
        [], 'no achievement announced for badges already earned');
    await old.page.evaluate(() => window.showNotification('Any message', 'info', 8000));
    assert(!(await old.page.locator('.mc-toast').isVisible()), 'no message is shown over the notice');
    assert(/full screen and the menu are the icons at the top right/.test(await old.page.locator('.new-look-list').textContent()), 'the line about the top-right icons is current');
    await old.page.locator('#new-look-ok').click();   // reachable: nothing covers it
    assert(await old.page.locator('.mc-toast').isVisible(), 'messages show again once the notice is closed');
    assertEqual(await old.page.evaluate(() => JSON.parse(localStorage.getItem('miniCycleLite_celebratedBadges'))), [1, 10], 'they are marked as celebrated');

    // Already seen the notice (the tests' default): nothing is shown, and sound is off.
    const { page } = await open();
    await page.waitForTimeout(1700);
    assertEqual(await page.evaluate(() => [document.getElementById('new-look-dialog').style.display !== 'none', localStorage.getItem('miniCycleLiteSound')]),
        [false, 'off'], 'no window, and sound arrives switched off');
});

test('sound: a finished cycle plays the reset sound, clearing plays the clear sound, and off is silent', async ({ open }) => {
    const withSound = async (opts, on) => {
        const { page } = await open(opts);
        await page.addInitScript(recordSounds);
        await page.evaluate((v) => localStorage.setItem('miniCycleLiteSound', v), on ? 'on' : 'off');
        await page.reload();
        await waitForReady(page);
        return page;
    };

    const auto = await withSound({ mode: 'auto-cycle' }, true);
    for (let i = 0; i < 4; i++) await checkTask(auto, i);
    await auto.waitForFunction(() => document.querySelectorAll('#taskList input:checked').length === 0, null, { timeout: 5000 });
    assertEqual(await auto.evaluate(() => window.__played), ['reset.mp3'], 'Auto Cycle: one reset sound, at the reset');

    const manual = await withSound({ mode: 'manual-cycle' }, true);
    for (let i = 0; i < 4; i++) await checkTask(manual, i);
    await manual.locator('#completeAll').click();
    assertEqual(await manual.evaluate(() => window.__played), ['reset.mp3'], 'Manual Cycle: on Start New Cycle');

    const todo = await withSound({ mode: 'todo-mode' }, true);
    await checkTask(todo, 0);
    await todo.locator('#completeAll').click();
    assertEqual(await todo.evaluate(() => window.__played), ['clear.mp3'], 'To-Do: the clear sound');

    const silent = await withSound({ mode: 'auto-cycle' }, false);
    for (let i = 0; i < 4; i++) await checkTask(silent, i);
    await silent.waitForFunction(() => document.querySelectorAll('#taskList input:checked').length === 0, null, { timeout: 5000 });
    assertEqual(await silent.evaluate(() => window.__played), [], 'sound off: nothing is played');

    // A browser with no Audio at all: the cycle still completes.
    const { page } = await open({ mode: 'auto-cycle' });
    await page.addInitScript(() => { delete window.Audio; window.Audio = undefined; });
    await page.evaluate(() => localStorage.setItem('miniCycleLiteSound', 'on'));
    await page.reload();
    await waitForReady(page);
    for (let i = 0; i < 4; i++) await checkTask(page, i);
    await page.waitForFunction(() => document.querySelectorAll('#taskList input:checked').length === 0, null, { timeout: 5000 });
    assertEqual((await getState(page)).cycles, 1, 'no Audio: the cycle is still counted');
});

test('sound: both files exist beside Lite and are saved for offline use', async () => {
    const fs = require('fs');
    const path = require('path');
    const web = path.resolve(__dirname, '..', '..');
    const script = fs.readFileSync(path.join(web, 'lite', 'miniCycle-lite-scripts.js'), 'utf8');
    const worker = fs.readFileSync(path.join(web, 'service-worker.js'), 'utf8');
    const files = script.match(/'\.\.\/assets\/sounds\/[a-z]+\.mp3'/g) || [];
    assertEqual(files.length, 2, 'two sound files named in the script');
    for (const quoted of files) {
        const rel = quoted.slice(1, -1).replace('../', '');
        assert(fs.existsSync(path.join(web, rel)), `${rel} exists`);
        assert(worker.indexOf(`'./${rel}'`) !== -1, `${rel} is in the service worker's precache`);
    }
});

// ─── Accessibility ───────────────────────────────────────────────────────────

// Reported: a screen reader said "checkbox, not checked" for every task, with
// no name, until the user moved on to the text.
test('a11y: a task\'s checkbox and options button carry its name, and follow edits and priority', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const names = () => page.evaluate(() => {
        const row = document.querySelectorAll('#taskList .task')[1];
        return {
            checkbox: row.querySelector('input[type="checkbox"]').getAttribute('aria-label'),
            options: row.querySelector('.three-dots-btn').getAttribute('aria-label'),
            expanded: row.querySelector('.three-dots-btn').getAttribute('aria-expanded'),
            priority: row.querySelector('.priority-btn').getAttribute('aria-pressed'),
        };
    });
    assertEqual(await names(), { checkbox: 'Drink water', options: 'Options for Drink water', expanded: 'false', priority: 'false' }, 'named from the task');
    const row = page.locator('#taskList .task').nth(1);
    await row.locator('.three-dots-btn').click();
    assertEqual((await names()).expanded, 'true', 'options button says its options are showing');
    await row.locator('.priority-btn').click();
    assertEqual((await names()).checkbox, 'Drink water, high priority', 'priority is in the checkbox name');
    assertEqual((await names()).priority, 'true', 'priority button is pressed');
    await row.locator('.edit-btn').click();
    await page.locator('#editTaskInput').fill('Drink tea');
    await page.keyboard.press('Enter');
    assertEqual((await names()).checkbox, 'Drink tea, high priority', 'the name follows an edit');
    assertEqual((await names()).options, 'Options for Drink tea', 'and so does the options button');
    assertEqual(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Options for Drink tea', 'focus returns to the row after the edit window closes');
    // Tab reaches the task before its options, as on screen.
    const order = await page.evaluate(() => {
        const row = document.querySelectorAll('#taskList .task')[0];
        const all = Array.prototype.slice.call(row.querySelectorAll('input, button'));
        return all.indexOf(row.querySelector('input[type="checkbox"]')) < all.indexOf(row.querySelector('.three-dots-btn'));
    });
    assert(order, 'checkbox comes before the options button in the page');
});

test('a11y: messages are spoken, the progress bar reads in words, and buttons say what they show', async ({ open }) => {
    const { page } = await open({ notifications: true });
    await page.evaluate(() => window.showNotification('A routine name can be up to 50 characters', 'warning', 5000));
    const live = await page.evaluate(() => {
        const wrap = document.querySelector('.mc-toast-wrap');
        return { role: wrap.getAttribute('role'), live: wrap.getAttribute('aria-live'), text: wrap.textContent.trim() };
    });
    assertEqual(live, { role: 'status', live: 'polite', text: 'A routine name can be up to 50 characters' }, 'the message sits in a live region');
    assertEqual(await page.evaluate(() => document.querySelector('[role="progressbar"]').getAttribute('aria-valuetext')), '0 of 4 tasks complete', 'progress in words');
    await checkTask(page, 0);
    assertEqual(await page.evaluate(() => document.querySelector('[role="progressbar"]').getAttribute('aria-valuetext')), '1 of 4 tasks complete', 'and it keeps up');
    // A spoken name contains the words on the button (so voice control can press it).
    const mismatched = await page.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('button[aria-label]'), (el) => {
        const shown = (el.textContent || '').replace(/[+?0-9]/g, '').replace(/\(.*\)/, '').replace(/\s+/g, ' ').trim().toLowerCase();
        return shown.length > 1 && el.getBoundingClientRect().width > 0 && el.getAttribute('aria-label').toLowerCase().indexOf(shown) === -1;
    }).map((el) => `${el.id || el.className}: says "${el.getAttribute('aria-label')}", shows "${el.textContent.trim()}"`));
    assertEqual(mismatched, [], 'buttons whose spoken name leaves out their visible words');
    assertEqual(await page.locator('h1').count(), 1, 'one top heading');
    await page.locator('#quick-help-toggle').click();
    assert(/speaker at the top, or Sound in the menu, turns sound on or off/.test(await page.locator('#help-window').textContent()), 'Help says where the sound switch is');
    await page.keyboard.press('Escape');
});

test('a11y: the menu, feedback and help windows take focus, keep Tab inside, and give focus back', async ({ open }) => {
    const { page } = await open();
    const inside = (sel) => page.evaluate((s) => document.querySelector(s).contains(document.activeElement), sel);
    const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.className);

    await page.locator('#menu-button').focus();
    await page.keyboard.press('Enter');
    assert(await inside('.menu-container'), 'focus moves into the menu');
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); assert(await inside('.menu-container'), `Tab ${i + 1} stays in the menu (went to ${await active()})`); }
    await page.keyboard.press('Shift+Tab');
    assert(await inside('.menu-container'), 'Shift+Tab stays in the menu');
    await page.keyboard.press('Escape');
    assertEqual(await active(), 'menu-button', 'Escape returns focus to the menu button');

    await page.locator('#menu-button').click();
    await page.locator('#open-feedback-modal').click();
    await page.waitForTimeout(250);
    assert(await inside('#feedback-modal'), 'focus moves into the feedback window');
    for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); assert(await inside('#feedback-modal'), `Tab ${i + 1} stays in the feedback window (went to ${await active()})`); }
    await page.keyboard.press('Escape');
    assert(!(await page.locator('#feedback-modal').isVisible()), 'Escape closes it');
    assert((await active()) !== '' && await page.evaluate(() => document.activeElement !== document.body), 'focus is not dropped');

    await page.keyboard.press('Escape');   // the menu, if still open
    await page.locator('#quick-help-toggle').focus();
    await page.keyboard.press('Enter');
    assert(await page.locator('#help-window').isVisible(), 'help opens from the keyboard');
    await page.keyboard.press('Escape');
    assert(!(await page.locator('#help-window').isVisible()), 'Escape closes the help');
    assertEqual(await active(), 'quick-help-toggle', 'focus stays on the help button');
});

// axe-core over the main screens and windows, light and dark: gated at zero.
// One test per theme and group of screens, so each stays well inside its time.
const AXE_STATES = {
    'tasks and its options': {
        tasks: async () => {},
        'task options': async (p) => { await p.locator('#taskList .task').nth(1).locator('.three-dots-btn').click(); },
        'mode menu': async (p) => { await p.locator('#mode-button').click(); },
        help: async (p) => { await p.locator('#quick-help-toggle').click(); },
    },
    'stats, menu and messages': {
        stats: async (p) => { await p.locator('.dot[data-view="stats"]').click(); await p.waitForTimeout(450); },
        menu: async (p) => { await p.locator('#menu-button').click(); },
        toast: async (p) => { await p.evaluate(() => window.showNotification('Example message', 'warning', 8000)); },
        empty: async (p) => { await p.evaluate(() => { localStorage.setItem('miniCycleLite', JSON.stringify({ title: 'My Tasks', tasks: [] })); }); await p.reload(); await waitForReady(p); },
    },
    'the windows': {
        'add tasks': async (p) => { await p.locator('#open-add-task-modal').click(); await p.locator('#modalTaskInput').fill('One more'); await p.locator('#modalAddTask').click(); },
        'edit task': async (p) => { await p.locator('#taskList .task').nth(1).locator('.three-dots-btn').click(); await p.locator('#taskList .task').nth(1).locator('.edit-btn').click(); },
        confirm: async (p) => { await p.locator('#menu-button').click(); await p.locator('#delete-all-mini-cycle-tasks').click(); },
        feedback: async (p) => { await p.locator('#menu-button').click(); await p.locator('#open-feedback-modal').click(); },
        'earned badges': async (p) => {
            await p.evaluate(() => { localStorage.setItem('miniCycleLiteCycles', '30'); localStorage.setItem('miniCycleLite_celebratedBadges', '[1,10,25]'); });
            await p.reload(); await waitForReady(p);
            await p.locator('.dot[data-view="stats"]').click(); await p.locator('#see-all-badges').click();
        },
    },
};
for (const dark of [false, true]) {
    for (const group of Object.keys(AXE_STATES)) {
        test(`a11y: axe finds nothing on ${group}, ${dark ? 'dark' : 'light'} theme`, async ({ open }) => {
            const axeSource = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
            const found = [];
            for (const name of Object.keys(AXE_STATES[group])) {
                const { page } = await open({ dark, notifications: name === 'toast' });
                await AXE_STATES[group][name](page);
                await page.waitForTimeout(300);
                await page.addScriptTag({ content: axeSource });
                const violations = await page.evaluate(async () => {
                    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
                    return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes[0].target.join(' ')}`);
                });
                for (const v of violations) found.push(`${name}: ${v}`);
            }
            assertEqual(found, [], 'axe violations');
        });
    }
}

// From a review: on a wide screen the way to add a first task was the dock's
// button, a long way from the text that named it; and the page said "No tasks
// yet" twice.
test('empty list: one message, and a button that starts the first task', async ({ open }) => {
    const { page } = await open({ tasks: [], viewport: { width: 1280, height: 800 } });
    const seen = await page.evaluate(() => {
        const texts = Array.prototype.filter.call(document.querySelectorAll('#task-view *, .lite-top *'),
            (el) => el.children.length === 0 && el.offsetHeight > 0).map((el) => el.textContent.trim());
        return {
            noTasksYet: texts.filter((t) => t === 'No tasks yet').length,
            heading: document.querySelector('.empty-state-title').textContent,
            tips: document.querySelectorAll('#empty-state li').length,
            sentHere: /sent here|redirected/i.test(document.getElementById('empty-state').textContent),
        };
    });
    assertEqual(seen, { noTasksYet: 1, heading: 'Start your list', tips: 0, sentHere: false }, 'one "No tasks yet", no tips, no guess about how you arrived');

    const button = page.locator('#empty-state-add');
    assertEqual(await button.textContent(), 'Add your first task', 'the button');
    assert((await button.boundingBox()).height >= 43.5, 'it is a full-height button');
    await button.click();
    assert(await page.locator('#add-task-modal').isVisible(), 'it opens Add Tasks');
    await page.locator('#modalTaskInput').fill('Check the gauges');
    await page.locator('#done-adding-tasks').click();
    assertEqual(texts(await getState(page)), ['Check the gauges'], 'the task is added');
    assertEqual(await page.locator('#empty-state').count(), 0, 'and the empty state is gone');
    assertEqual(await page.evaluate(() => document.activeElement.id), 'open-add-task-modal', 'focus goes to the dock\'s Add task button, since the first-task button no longer exists');
});

test('add tasks: the closing button says what it will add, and the line beside it gives the same number', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const both = () => page.evaluate(() => [document.getElementById('done-adding-tasks').textContent, document.getElementById('tasks-added-count').textContent]);
    await page.locator('#open-add-task-modal').click();
    assertEqual(await both(), ['Done', ''], 'nothing entered');
    await page.locator('#modalTaskInput').fill('One');
    assertEqual(await both(), ['Add 1 task', '1 task ready to add'], 'one typed, not yet added');
    await page.keyboard.press('Enter');
    assertEqual(await both(), ['Add 1 task', '1 task ready to add'], 'one on the list');
    await page.locator('#modalTaskInput').fill('Two');
    await page.keyboard.press('Enter');
    await page.locator('#modalTaskInput').fill('Three');
    assertEqual(await both(), ['Add 3 tasks', '3 tasks ready to add'], 'two on the list and one in the box: the same count in both places');
    await page.locator('#added-tasks-list .modal-task-remove').first().click();
    assertEqual(await both(), ['Add 2 tasks', '2 tasks ready to add'], 'one removed');
    await page.locator('#done-adding-tasks').click();
    assertEqual(texts(await getState(page)).slice(-2), ['Two', 'Three'], 'and that is what it adds');
    await page.locator('#open-add-task-modal').click();
    assertEqual(await both(), ['Done', ''], 'reset the next time it opens');
});

// From a review: the window works in two steps (add each task, then save them
// together) and nothing said so. One line under the box, always shown, and
// quiet without being faint.
test('add tasks: a line under the box explains the two steps, and is easy to read in both themes', async ({ open }) => {
    const luminance = (rgb) => {
        const [r, g, b] = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const dark of [false, true]) {
        const { page } = await open({ dark, viewport: { width: 393, height: 700 } });
        await page.locator('#open-add-task-modal').click();
        const hint = await page.evaluate(() => {
            const el = document.getElementById('add-task-hint');
            const box = document.querySelector('#add-task-modal .add-task-modal-content');
            const input = document.getElementById('modalTaskInput').getBoundingClientRect();
            const r = el.getBoundingClientRect();
            return {
                text: el.textContent, shown: r.height > 0, underBox: r.top >= input.bottom, size: getComputedStyle(el).fontSize,
                colour: getComputedStyle(el).color, on: getComputedStyle(box).backgroundColor,
                described: document.getElementById('modalTaskInput').getAttribute('aria-describedby'),
            };
        });
        assertEqual([hint.text, hint.shown, hint.underBox, hint.size, hint.described],
            ['Press Add or Enter after each task. The button below adds them all to your list.', true, true, '14px', 'add-task-hint'],
            `${dark ? 'dark' : 'light'}: the line is there before anything is typed, under the box, and tied to it for screen readers`);
        const a = luminance(hint.colour);
        const b = luminance(hint.on);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        assert(ratio >= 7, `${dark ? 'dark' : 'light'}: contrast is ${ratio.toFixed(1)}:1 (${hint.colour} on ${hint.on}); 4.5:1 is the minimum, 7:1 the stricter level`);
        // It stays when tasks are queued, so the window does not jump.
        await page.locator('#modalTaskInput').fill('One');
        await page.keyboard.press('Enter');
        assert(await page.locator('#add-task-hint').isVisible(), `${dark ? 'dark' : 'light'}: still shown with a task queued`);
    }
});

// From a keyboard review (Dec 2026). Escape SAVED what was in the Add Tasks
// window: it put a half-typed task on the list of someone backing out.
test('add tasks: Escape, the X and a press outside back out (asking first if something was entered); only the bottom button adds', async ({ open }) => {
    const { page } = await open({ tasks: [{ text: 'Already here' }] });
    const texts = () => page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#taskList .task-text'), (t) => t.textContent));
    const confirm = page.locator('#confirm-dialog');
    const modal = page.locator('#add-task-modal');

    // Nothing entered: Escape just closes. (Focus moves into the window a
    // moment after it opens: wait for that, as a person effectively does.)
    const inBox = () => page.waitForFunction(() => document.activeElement && document.activeElement.id === 'modalTaskInput');
    await page.locator('#open-add-task-modal').click();
    await inBox();
    await page.keyboard.press('Escape');
    assert(!(await modal.isVisible()) && !(await confirm.isVisible()), 'Escape with nothing entered closes without a question');

    // Text in the box: Escape asks. Keep editing keeps it, and focus.
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('Half typed');
    await page.keyboard.press('Escape');
    assert(await confirm.isVisible() && await modal.isVisible(), 'Escape with text asks, with the window still open');
    assertEqual([await page.locator('#confirm-dialog-title').textContent(), await page.locator('#confirm-dialog-ok').textContent(), await page.locator('#confirm-dialog-cancel').textContent()],
        ['Discard this task?', 'Discard', 'Keep editing'], 'what it asks');
    assertEqual(await texts(), ['Already here'], 'nothing has been added');
    await page.locator('#confirm-dialog-cancel').click();
    assertEqual([await modal.isVisible(), await page.locator('#modalTaskInput').inputValue(), await page.evaluate(() => document.activeElement.id), await page.evaluate(() => document.body.style.overflow)],
        [true, 'Half typed', 'modalTaskInput', 'hidden'], 'Keep editing: the text and focus are where they were, and the page behind stays still');

    // Discard: closed, nothing added.
    await page.keyboard.press('Escape');
    await page.locator('#confirm-dialog-ok').click();
    assert(!(await modal.isVisible()), 'Discard closes the window');
    assertEqual(await texts(), ['Already here'], 'Escape then Discard adds nothing');
    assertEqual(await page.evaluate(() => document.activeElement.id), 'open-add-task-modal', 'focus is back on the button that opened it');

    // The X with two queued and one typed asks about three; a press outside asks too.
    await page.locator('#open-add-task-modal').click();
    for (const t of ['One', 'Two']) { await page.locator('#modalTaskInput').fill(t); await page.keyboard.press('Enter'); }
    await page.locator('#modalTaskInput').fill('Three');
    await page.locator('#close-add-task-modal').click();
    assertEqual(await page.locator('#confirm-dialog-title').textContent(), 'Discard 3 tasks?', 'the X asks, and counts the one in the box');
    await page.locator('#confirm-dialog-cancel').click();
    await page.locator('.add-task-modal-overlay').first().click({ position: { x: 5, y: 5 } });
    assert(await confirm.isVisible(), 'a press outside asks too');
    await page.locator('#confirm-dialog-cancel').click();
    assertEqual(await page.evaluate(() => document.activeElement.id), 'modalTaskInput', 'and Keep editing puts focus in the window, not behind it');

    // The bottom button is the one that adds.
    await page.locator('#done-adding-tasks').click();
    assertEqual(await texts(), ['Already here', 'One', 'Two', 'Three'], 'the bottom button adds all three');
});

test('keyboard: an arrow key that changes the view moves focus to that view\'s tab; opening Help moves focus into it', async ({ open }) => {
    const { page } = await open({ tasks: [{ text: 'One' }] });
    const focused = () => page.evaluate(() => { const a = document.activeElement; return a.id || a.getAttribute('data-view') || a.tagName; });
    await page.locator('.dot[data-view="tasks"]').focus();
    await page.keyboard.press('ArrowRight');
    assertEqual([await page.locator('#stats-panel').isVisible(), await focused()], [true, 'stats'], 'Right: Stats shows and its tab has focus');
    await page.keyboard.press('ArrowLeft');
    assertEqual([await page.locator('#task-view').isVisible(), await focused()], [true, 'tasks'], 'Left: Tasks shows and its tab has focus');
    // With focus nowhere in particular, it goes to the tab as well.
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('ArrowRight');
    assertEqual(await focused(), 'stats', 'from the page itself, focus goes to the Stats tab');
    await page.keyboard.press('ArrowLeft');

    // Help: focus goes in, Tab reaches its arrow, the arrow keys turn pages, Escape gives focus back.
    await page.locator('#quick-help-toggle').focus();
    await page.keyboard.press('Enter');
    assertEqual(await focused(), 'help-window', 'opening Help moves focus into it');
    await page.keyboard.press('Tab');
    assertEqual(await focused(), 'help-next', 'one Tab reaches the page arrow');
    await page.keyboard.press('ArrowRight');
    assertEqual(await page.locator('#help-page-count').textContent(), '2 of 4', 'the arrow keys turn the page');
    await page.keyboard.press('Escape');
    assertEqual([await page.locator('#help-window').isVisible(), await focused()], [false, 'quick-help-toggle'], 'Escape closes it and gives focus back');
});

test('to-do: Clear Completed is off until a task is checked', async ({ open }) => {
    const { page } = await open({ mode: 'todo-mode', tasks: [{ text: 'One' }, { text: 'Two' }] });
    const btn = page.locator('#completeAll');
    assertEqual([await btn.isDisabled(), (await btn.textContent()).trim()], [true, 'Clear Completed (0 checked)'], 'nothing checked: off');
    await page.locator('#taskList input[type="checkbox"]').first().check();
    assertEqual([await btn.isDisabled(), (await btn.textContent()).trim()], [false, 'Clear Completed (1 checked)'], 'one checked: on');
    await page.locator('#taskList input[type="checkbox"]').first().uncheck();
    assert(await btn.isDisabled(), 'unchecked again: off');
    // The cycle modes are untouched: Complete All works with nothing checked.
    await setMode(page, 'manual-cycle');
    assert(!(await btn.isDisabled()), 'Manual Cycle: Complete All is on');
});

test('mode tab: reads "Mode: Auto Cycle" on a wide screen, and just the name on a phone', async ({ open }) => {
    for (const [viewport, shown] of [[{ width: 1280, height: 800 }, true], [{ width: 393, height: 700 }, false]]) {
        const { page } = await open({ viewport });
        const tab = await page.evaluate(() => {
            const prefix = document.querySelector('.mode-button-prefix');
            const b = document.getElementById('mode-button').getBoundingClientRect();
            const next = document.getElementById('completeAll').getBoundingClientRect();
            return { shown: prefix.offsetWidth > 0, text: document.getElementById('mode-button').innerText.replace(/\s+/g, ' ').trim(), clear: next.width === 0 || b.right <= next.left };
        });
        assertEqual([tab.shown, tab.text, tab.clear], [shown, shown ? 'Mode: Auto Cycle' : 'Auto Cycle', true], `${viewport.width}px wide`);
    }
});

// Manual Cycle's arrow turns when Start New Cycle is pressed. Auto Cycle has
// no button: the cycle arrow on its mode tab turns when the list resets itself.
test('auto cycle: the mode tab\'s arrow goes round once when the list resets, and not in the other modes', async ({ open }) => {
    const { page } = await open({ mode: 'auto-cycle', tasks: [{ text: 'One' }, { text: 'Two', completed: true }] });
    const spinning = () => page.evaluate(() => {
        const icon = document.getElementById('mode-button-icon');
        return { on: icon.classList.contains('cycle-spin'), name: getComputedStyle(icon.querySelector('.icon')).animationName };
    });
    assertEqual(await spinning(), { on: false, name: 'none' }, 'still to start with');
    await page.locator('#taskList input[type="checkbox"]').first().check();
    await page.waitForFunction(() => document.getElementById('mode-button-icon').classList.contains('cycle-spin'), null, { timeout: 5000 });
    assertEqual((await spinning()).name, 'liteCycleSpin', 'the arrow turns as the cycle resets');
    await page.waitForFunction(() => !document.getElementById('mode-button-icon').classList.contains('cycle-spin'), null, { timeout: 5000 });
    assertEqual((await getState(page)).cycles, 1, 'and the cycle counted');

    // Manual Cycle: its own button turns; the tab's icon stays still.
    await setMode(page, 'manual-cycle');
    await page.locator('#completeAll').click();   // complete all
    await page.locator('#completeAll').click();   // Start New Cycle
    await page.waitForFunction(() => document.getElementById('completeAll').classList.contains('cycle-spin'), null, { timeout: 5000 });
    assertEqual((await spinning()).on, false, 'Manual Cycle: the tab icon does not turn');
});

test('auto cycle: with reduced motion the tab\'s arrow does not turn', async ({ open }) => {
    const { page } = await open({ mode: 'auto-cycle', tasks: [{ text: 'One' }] });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#taskList input[type="checkbox"]').first().check();
    await page.waitForFunction(() => document.getElementById('mode-button-icon').classList.contains('cycle-spin'), null, { timeout: 5000 });
    const moving = await page.evaluate(() => { const st = getComputedStyle(document.querySelector('#mode-button-icon .icon')); return st.animationName !== 'none' && parseFloat(st.animationDuration) > 0.01; });
    assert(!moving, 'no movement for someone who asked for less');
});

// Reported: two tasks added, the box left empty, and the button said
// "Add 3 tasks". The count was taken before the box was cleared, so the task
// just added was counted in the list AND as still in the box.
test('add tasks: the count is right straight after a task is added, with the box empty', async ({ open }) => {
    const { page } = await open({ tasks: [{ text: 'Already here' }] });
    const seen = () => page.evaluate(() => [document.getElementById('tasks-added-count').textContent, document.getElementById('done-adding-tasks').textContent, document.getElementById('modalTaskInput').value]);
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('One');
    await page.keyboard.press('Enter');
    assertEqual(await seen(), ['1 task ready to add', 'Add 1 task', ''], 'one added with Enter, box empty');
    await page.locator('#modalTaskInput').fill('Two');
    await page.locator('#modalAddTask').click();
    assertEqual(await seen(), ['2 tasks ready to add', 'Add 2 tasks', ''], 'two added (the second with the Add button), box empty');
    await page.locator('#done-adding-tasks').click();
    assertEqual(await page.evaluate(() => document.querySelectorAll('#taskList .task').length), 3, 'and exactly two were added to the one already there');
});

// A task stops at 100 characters without a word. The count shows for the last
// twenty and turns red for the last ten, as the Edit Task window's does.
test('add tasks: a character count appears as a task nears its limit, and goes when the box is cleared', async ({ open }) => {
    const { page } = await open({ viewport: { width: 393, height: 700 } });
    await page.locator('#open-add-task-modal').click();
    const count = () => page.evaluate(() => {
        const el = document.getElementById('add-task-char-count');
        return { shown: el.offsetHeight > 0, text: el.textContent, red: el.classList.contains('edit-task-char-count-warn') };
    });
    await page.locator('#modalTaskInput').fill('Water the plants');
    assertEqual(await count(), { shown: false, text: '', red: false }, 'an ordinary task: no count');
    await page.locator('#modalTaskInput').fill('x'.repeat(80));
    assertEqual(await count(), { shown: true, text: '80 / 100', red: false }, 'from 80 characters');
    await page.locator('#modalTaskInput').fill('x'.repeat(140));
    assertEqual([await count(), (await page.locator('#modalTaskInput').inputValue()).length], [{ shown: true, text: '100 / 100', red: true }, 100], 'at the limit: red, and the box holds 100');
    await page.keyboard.press('Enter');
    assertEqual(await count(), { shown: false, text: '', red: false }, 'gone once the task is added and the box is empty');
});

// Reported by the owner, on the release that claimed to have fixed it: finish
// a cycle in Manual Cycle, check a task, switch to Auto Cycle, Undo twice. The
// second Undo put back the finished list, in Auto Cycle, where nothing resets
// it and there is no button: stuck. (The earlier fix only covered a reset
// caused BY the switch.) Every undo step now remembers its mode.
test('undo across a change of mode: a finished list is never left sitting in Auto Cycle, and a mode chosen on purpose is kept', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle', tasks: [{ text: 'One' }, { text: 'Two' }, { text: 'Three' }] });
    const seen = async () => { const st = await getState(page); return [await page.evaluate(() => document.getElementById('mode-selector').value), checkedPattern(st), st.cycles]; };
    await page.locator('#completeAll').click();                       // Complete All
    await page.locator('#completeAll').click();                       // Start New Cycle
    await page.waitForFunction(() => document.querySelectorAll('#taskList input:checked').length === 0, null, { timeout: 5000 });
    await checkTask(page, 0);
    await setMode(page, 'auto-cycle');
    assertEqual(await seen(), ['auto-cycle', '100', 1], 'the reported steps, before Undo');

    await page.locator('#undo-btn').click();
    assertEqual(await seen(), ['auto-cycle', '000', 1], 'Undo 1: the check goes; the mode chosen on purpose stays');
    await page.locator('#undo-btn').click();
    assertEqual(await seen(), ['manual-cycle', '111', 0], 'Undo 2: the finished list comes back in the mode it was finished in');
    assertEqual((await page.locator('#completeAll').textContent()).trim(), 'Start New Cycle', 'with its button, so it is not stuck');
    await page.waitForTimeout(1800);
    assertEqual(await seen(), ['manual-cycle', '111', 0], 'and nothing resets behind it');

    // Redo walks forward again without leaving a finished list in Auto Cycle.
    await page.locator('#redo-btn').click();
    const redo1 = await seen();
    assertEqual([redo1[1], redo1[2]], ['000', 1], 'Redo 1: the new cycle again');
    await page.locator('#redo-btn').click();
    const redo2 = await seen();
    assertEqual([redo2[1], redo2[2]], ['100', 1], 'Redo 2: the check again');
    assert(!(redo2[0] === 'auto-cycle' && redo2[1] === '111'), 'never a finished list in Auto Cycle');

    // The other way round: a cycle finished in Auto Cycle, then a switch to
    // Manual Cycle. Undo takes back the last check and its cycle, and stays in
    // Manual Cycle, which has a button whatever the list holds.
    const second = await open({ mode: 'auto-cycle', tasks: [{ text: 'One' }] });
    await checkTask(second.page, 0);
    await second.page.waitForFunction(() => document.querySelectorAll('#taskList input:checked').length === 0, null, { timeout: 5000 });
    await setMode(second.page, 'manual-cycle');
    await second.page.locator('#undo-btn').click();
    const st = await getState(second.page);
    assertEqual([await second.page.evaluate(() => document.getElementById('mode-selector').value), checkedPattern(st), st.cycles, await second.page.locator('#completeAll').isVisible()],
        ['manual-cycle', '0', 0, true], 'Auto Cycle then Manual Cycle then Undo: the check and its cycle go, the mode stays, and the button is there');
});

// Manual Cycle waits on one press, and the button for it only changed its words.
test('manual cycle: Start New Cycle wears the cycle arrow, pulses when it is ready, and turns when pressed', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const button = () => page.evaluate(() => {
        const el = document.getElementById('completeAll');
        return { text: el.textContent, arrow: el.classList.contains('starts-cycle'), pulse: el.classList.contains('ready-pulse'), spin: el.classList.contains('cycle-spin'),
            icon: getComputedStyle(el, ':before').backgroundImage.indexOf('rotate(100') !== -1 };
    });
    assertEqual(await button(), { text: 'Complete All (4 left)', arrow: false, pulse: false, spin: false, icon: false }, 'tasks left: the tick, and still');
    for (let i = 0; i < 4; i++) await checkTask(page, i);
    assertEqual(await button(), { text: 'Start New Cycle', arrow: true, pulse: true, spin: false, icon: true }, 'all done: the arrow, pulsing');
    assertEqual(await page.evaluate(() => getComputedStyle(document.getElementById('completeAll')).animationName), 'liteReadyPulse', 'the pulse is playing');
    await page.waitForTimeout(1700);
    assertEqual((await button()).pulse, false, 'the pulse stops by itself');

    await page.locator('#completeAll').click();
    const pressed = await button();
    assertEqual([pressed.text, pressed.spin, pressed.icon], ['Complete All (4 left)', true, true], 'pressed: the list resets and the arrow is still there, turning');
    assertEqual(await page.evaluate(() => getComputedStyle(document.getElementById('completeAll'), ':before').animationName), 'liteCycleSpin', 'the turn is playing');
    assert(await page.locator('.cycle-complete-animation').count() >= 1, 'the tick still pops in the middle of the screen');
    await page.waitForTimeout(900);
    assertEqual(await button(), { text: 'Complete All (4 left)', arrow: false, pulse: false, spin: false, icon: false }, 'then it is the tick again');

    // A list that is already finished when the page opens does not pulse.
    const done = await open({ mode: 'manual-cycle', tasks: [{ text: 'A', completed: true }, { text: 'B', completed: true }] });
    assertEqual(await done.page.evaluate(() => { const el = document.getElementById('completeAll'); return [el.classList.contains('starts-cycle'), el.classList.contains('ready-pulse')]; }), [true, false], 'arrow, no pulse, on arrival');

    // To-Do keeps its broom.
    const todo = await open({ mode: 'todo-mode' });
    for (let i = 0; i < 4; i++) await checkTask(todo.page, i);
    assertEqual(await todo.page.evaluate(() => document.getElementById('completeAll').classList.contains('starts-cycle')), false, 'To-Do is not a cycle button');
});

test('stats: the cleared total says it counts To-Do', async ({ open }) => {
    const { page } = await open();
    await page.locator('.dot[data-view="stats"]').click();
    assertEqual(await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('.stats-total-label'), (el) => el.textContent)),
        ['Total cycles completed', 'Tasks cleared in To-Do'], 'the two totals');
});

// Delete All and Uncheck All used to ask their question over a list with
// nothing to delete or uncheck. They are greyed out and cannot be pressed.
test('menu: Delete All is off with no tasks, Uncheck All with nothing checked; Delete All can be undone', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    const off = (id) => page.evaluate((i) => document.getElementById(i).disabled, id);
    await page.locator('#menu-button').click();
    assertEqual([await off('delete-all-mini-cycle-tasks'), await off('clear-mini-cycle-tasks')], [false, true], 'four tasks, none checked: Uncheck All is off');
    await page.keyboard.press('Escape');
    await checkTask(page, 0);
    await page.locator('#menu-button').click();
    assertEqual(await off('clear-mini-cycle-tasks'), false, 'one checked: Uncheck All is on');

    await page.locator('#delete-all-mini-cycle-tasks').click();
    assert(/You can undo this/.test(await page.locator('#confirm-dialog-message').textContent()), 'the question says it can be undone');
    await page.locator('#confirm-dialog-ok').click();
    assertEqual(texts(await getState(page)).length, 0, 'all deleted');
    await page.locator('#menu-button').click();
    assertEqual([await off('delete-all-mini-cycle-tasks'), await off('clear-mini-cycle-tasks')], [true, true], 'no tasks: both are off');
    await page.locator('#delete-all-mini-cycle-tasks').click({ force: true });
    assert(!(await page.locator('#confirm-dialog').isVisible()), 'pressing it does nothing');
    await page.keyboard.press('Escape');
    await page.locator('#undo-btn').click();
    assertEqual([texts(await getState(page)).length, checkedPattern(await getState(page))], [4, '1000'], 'Undo brings every task back, with its check');
    await page.locator('#menu-button').click();
    assertEqual(await off('delete-all-mini-cycle-tasks'), false, 'and Delete All is on again');
});

// Reset Stats said "This can't be undone", yet undoing an earlier action
// brought the stats back, because every undo step remembers them. It is
// undoable on purpose now, and the three questions say how long Undo lasts.
test('undo: Reset Stats can be undone and redone, the questions say how long Undo lasts, and there are twenty steps', async ({ open }) => {
    const { page } = await open({ mode: 'manual-cycle' });
    await page.evaluate(() => { localStorage.setItem('miniCycleLiteCycles', '12'); localStorage.setItem('miniCycleLite_celebratedBadges', '[1,10]'); });
    await page.reload();
    await waitForReady(page);
    const cycles = async () => (await getState(page)).cycles;
    const LASTS = /You can undo this until you close or reload the page\./;

    await page.locator('#menu-button').click();
    await page.locator('#reset-all-stats').click();
    assert(LASTS.test(await page.locator('#confirm-dialog-message').textContent()), 'Reset Stats says it can be undone, and for how long');
    await page.locator('#confirm-dialog-ok').click();
    assertEqual(await cycles(), 0, 'stats reset');
    await page.keyboard.press('Escape');
    await page.locator('#undo-btn').click();
    assertEqual(await cycles(), 12, 'Undo brings the stats back');
    await page.locator('#redo-btn').click();
    assertEqual(await cycles(), 0, 'Redo resets them again');
    await page.locator('#undo-btn').click();

    await page.locator('#menu-button').click();
    await page.locator('#delete-all-mini-cycle-tasks').click();
    assert(LASTS.test(await page.locator('#confirm-dialog-message').textContent()), 'Delete All says the same');
    await page.locator('#confirm-dialog-cancel').click();
    await page.keyboard.press('Escape');
    await page.locator('#taskList .task').first().locator('.three-dots-btn').click();
    await page.locator('#taskList .task').first().locator('.delete-btn').click();
    assert(LASTS.test(await page.locator('#confirm-dialog-message').textContent()), 'and so does deleting one task');
    await page.locator('#confirm-dialog-cancel').click();

    // Twenty steps are kept: 22 changes, then Undo until it runs out.
    for (let i = 0; i < 22; i++) await page.locator('#taskList .task input').first().click();
    let undone = 0;
    while (!(await page.evaluate(() => document.getElementById('undo-btn').disabled)) && undone < 40) { await page.locator('#undo-btn').click(); undone++; }
    assertEqual(undone, 20, 'twenty steps can be undone');
});

test('help: four pages turned with arrows; it says the name can be changed, describes the three modes, where the list is kept, and that a refresh clears Undo', async ({ open }) => {
    const { page } = await open({ viewport: { width: 320, height: 568 } });
    await page.locator('#quick-help-toggle').click();
    const view = () => page.evaluate(() => {
        const el = document.getElementById('help-window');
        const shown = Array.prototype.filter.call(el.querySelectorAll('.help-page'), (p) => p.offsetHeight > 0);
        const r = el.getBoundingClientRect();
        return {
            pages: shown.length, title: shown[0] ? shown[0].querySelector('.help-page-title').textContent : '',
            text: shown[0] ? shown[0].textContent.replace(/\s+/g, ' ') : '', count: document.getElementById('help-page-count').textContent,
            prevOff: document.getElementById('help-prev').disabled, nextOff: document.getElementById('help-next').disabled,
            fits: r.top >= 0 && el.scrollHeight <= el.clientHeight + 1,
        };
    });
    let v = await view();
    assertEqual([v.pages, v.title, v.count, v.prevOff, v.nextOff, v.fits], [1, 'The basics', '1 of 4', true, false, true], 'page 1, on a small screen, with nothing to scroll');
    assert(/Tap the routine's name at the top to change it/.test(v.text), 'the routine name line');
    await page.locator('#help-next').click();
    v = await view();
    assertEqual([v.title, v.count, v.prevOff, v.nextOff, v.fits], ['The three modes', '2 of 4', false, false, true], 'page 2');
    assert(/Auto Cycle: Tasks reset by themselves/.test(v.text) && /Manual Cycle: Tasks reset when you press Start New Cycle/.test(v.text) && /To-Do: Clear Completed removes the checked tasks/.test(v.text), 'all three modes');
    await page.locator('#help-next').click();
    v = await view();
    assertEqual([v.title, v.count, v.fits], ['Getting around', '3 of 4', true], 'page 3');
    assert(/speaker at the top, or Sound in the menu, turns sound on or off/.test(v.text), 'where the sound switch is');
    await page.locator('#help-next').click();
    v = await view();
    assertEqual([v.title, v.count, v.prevOff, v.nextOff, v.fits], ['Your list', '4 of 4', false, true, true], 'page 4');
    assert(/Where it is kept: in this browser, on this device only\. It is not sent anywhere/.test(v.text), 'where the list is kept');
    assert(/Undo and Redo appear beside the name\. Refreshing the page clears them/.test(v.text), 'a refresh clears Undo');
    assertEqual(await page.evaluate(() => document.activeElement.id), 'help-prev', 'focus moves off the arrow that has just gone grey');

    // From the keyboard: the arrow keys turn Help's pages and leave the view alone.
    await page.keyboard.press('ArrowLeft');
    assertEqual([(await view()).count, await page.locator('#task-view').isVisible()], ['3 of 4', true], 'Left turns back a page; still on Tasks');
    // It opens at the first page each time, and the name really is editable.
    await page.keyboard.press('Escape');
    await page.locator('#quick-help-toggle').click();
    assertEqual((await view()).count, '1 of 4', 'reopened at the start');
    await page.keyboard.press('Escape');
    assertEqual(await page.evaluate(() => document.getElementById('mini-cycle-title').getAttribute('contenteditable')), 'true', 'the routine name is editable');
});

// Reported: the same list open in two tabs. Step one checked in the first tab,
// step two in the second, and after a reload only step two was checked: each
// tab saved its own copy of the whole list over the other's.
test('two tabs: each takes in what the other saved, so neither overwrites it', async ({ open }) => {
    const { page: first } = await open({ mode: 'manual-cycle' });
    const second = await first.context().newPage();
    await second.goto(first.url(), { waitUntil: 'load' });
    await waitForReady(second);
    const settle = (p) => p.waitForTimeout(350);
    const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('miniCycleLite')).tasks.map((t) => (t.completed ? '1' : '0')).join(''));
    await settle(first);

    await checkTask(first, 0);                    // step one, in the first tab
    await settle(second);
    assertEqual(checkedPattern(await getState(second)), '1000', 'the second tab shows the first tab\'s check');
    await checkTask(second, 1);                   // step two, in the second tab
    await settle(first);
    assertEqual(await stored(first), '1100', 'both checks are saved');
    assertEqual(checkedPattern(await getState(first)), '1100', 'and the first tab shows the second tab\'s check');

    // After a reload, as in the report.
    await first.reload();
    await waitForReady(first);
    assertEqual(checkedPattern(await getState(first)), '1100', 'both survive a reload');

    // A task added in one tab appears in the other, and a cycle finished in one is counted in both.
    await first.locator('#open-add-task-modal').click();
    await first.locator('#modalTaskInput').fill('Added in the first tab');
    await first.locator('#done-adding-tasks').click();
    await settle(second);
    assertEqual(texts(await getState(second)).length, 5, 'the new task is in the second tab');
    for (let i = 2; i < 5; i++) await checkTask(second, i);
    await second.locator('#completeAll').click();   // Start New Cycle
    await settle(first);
    const firstNow = await getState(first);
    assertEqual([checkedPattern(firstNow), firstNow.cycles, await first.locator('#header-cycle-count').textContent()], ['00000', 1, '1'], 'the first tab shows the reset and the cycle');

    // An open window here is not disturbed: the other tab's change waits for it.
    await first.locator('#taskList .task').first().locator('.three-dots-btn').click();
    await first.locator('#taskList .task').first().locator('.edit-btn').click();
    await checkTask(second, 3);
    await settle(first);
    assert(await first.locator('#edit-task-dialog').isVisible(), 'the edit window stays open');
    await first.locator('#editTaskInput').fill('Renamed while the other tab changed');
    await first.keyboard.press('Enter');
    await first.waitForTimeout(700);
    const afterEdit = await getState(first);
    assertEqual([checkedPattern(afterEdit), texts(afterEdit)[0]], ['00010', 'Renamed while the other tab changed'], 'the edit lands on the other tab\'s list: its check and this rename are both kept');
    await settle(second);
    assertEqual(texts(await getState(second))[0], 'Renamed while the other tab changed', 'and the rename reaches the other tab');
    await second.close();
});

test('empty list: what it says follows the mode', async ({ open }) => {
    const { page } = await open({ tasks: [] });
    const says = () => page.locator('#empty-state-subtitle').textContent();
    assert(/resets by itself/.test(await says()), `Auto Cycle (got "${await says()}")`);
    await setMode(page, 'manual-cycle');
    assert(/press Start New Cycle/.test(await says()), `Manual Cycle (got "${await says()}")`);
    await setMode(page, 'todo-mode');
    assert(/press Clear Completed to remove them/.test(await says()) && !/routine/.test(await says()), `To-Do (got "${await says()}")`);
});

test('changing view: the incoming view animates in from its own side and settles in place', async ({ open }) => {
    const { page } = await open();
    const playing = (sel) => page.evaluate((s) => {
        const style = getComputedStyle(document.querySelector(s));
        return { name: style.animationName, seconds: parseFloat(style.animationDuration) };
    }, sel);
    await page.locator('.dot[data-view="stats"]').click();
    assertEqual(await playing('#stats-panel .stats-routine'), { name: 'liteViewFromRight', seconds: 0.32 }, 'Stats comes in from the right');
    // It travels far enough to see (a third of its width), and the page never scrolls sideways for it.
    const start = await page.evaluate(() => ({
        offset: Math.round(document.querySelector('#stats-panel .stats-routine').getBoundingClientRect().left),
        sideways: document.documentElement.scrollWidth > window.innerWidth
    }));
    assert(start.offset > 60, `the slide starts well to the right (was ${start.offset}px)`);
    assert(!start.sideways, 'no sideways scroll while it slides');
    await page.locator('.dot[data-view="tasks"]').click();
    assertEqual(await playing('#task-view'), { name: 'liteViewFromLeft', seconds: 0.32 }, 'Tasks comes in from the left');
    // In a window wider than the app, the list must not be drawn across the page's left margin as it comes.
    assertEqual(await page.evaluate(() => getComputedStyle(document.getElementById('app-container')).overflowX), 'hidden',
        'the box around Tasks clips the slide to the app column');
    await page.waitForTimeout(450);
    const settled = await page.evaluate(() => {
        const view = document.getElementById('task-view');
        const style = getComputedStyle(view);
        return { opacity: style.opacity, left: Math.round(view.getBoundingClientRect().left - document.querySelector('.app-shell').getBoundingClientRect().left) };
    });
    assertEqual(settled, { opacity: '1', left: 0 }, 'the view ends fully visible and in place');
    await checkTask(page, 0);
    assertEqual(checkedPattern(await getState(page)), '1000', 'and works');
});

test('keyboard: right and left arrows switch Tasks and Stats, but not while typing or in a menu', async ({ open }) => {
    const { page } = await open();
    const stats = async () => (await getState(page)).statsShowing;
    await page.keyboard.press('ArrowRight');
    assert(await stats(), 'right arrow opens Stats');
    await page.keyboard.press('ArrowRight');
    assert(await stats(), 'right arrow again stays on Stats');
    await page.keyboard.press('ArrowLeft');
    assert(!(await stats()), 'left arrow returns to Tasks');

    // Full screen has no Tasks | Stats buttons: this is the keyboard's way across.
    await page.locator('#focus-toggle').click();
    await page.keyboard.press('ArrowRight');
    assert(await stats(), 'right arrow opens Stats in full screen, with the focus on a button');
    await page.keyboard.press('ArrowLeft');
    await page.locator('#focus-toggle').click();

    // Typing: the arrows move the caret.
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('Walk dog');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    assert(!(await stats()), 'arrows in a text field do not change view');
    await page.locator('#close-add-task-modal').click();
    await page.locator('#confirm-dialog-ok').click();   // typed text: it asks; discard

    // A task's own buttons use the arrows to move between themselves.
    await page.locator('#taskList .task').nth(0).locator('.three-dots-btn').click();
    await page.locator('#taskList .task').nth(0).locator('.three-dots-btn').focus();
    await page.keyboard.press('ArrowRight');
    assert(!(await stats()), 'arrows among a task\'s buttons do not change view');

    await page.locator('#mode-button').click();
    await page.keyboard.press('ArrowRight');
    assert(!(await stats()), 'arrows in the mode menu do not change view');
});

// The header is pinned (Dec 2026): on a long list it used to scroll away, taking
// the menu, dark mode and full-screen buttons with it.
test('pinned header: stays while a long list scrolls behind it; hidden tasks cannot be tapped through it', async ({ open }) => {
    const tasks = [];
    for (let i = 1; i <= 25; i++) tasks.push('Task ' + i);
    const { page } = await open({ mode: 'manual-cycle', tasks, viewport: { width: 375, height: 812 } });
    const headerBox = () => page.locator('.lite-top').boundingBox();
    const start = await headerBox();
    const first = await page.locator('#taskList .task').nth(0).boundingBox();
    assert(first.y >= start.y + start.height - 60, `at the top, the first task starts below the header (task ${first.y}, header ends ${start.y + start.height})`);

    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(150);
    const after = await headerBox();
    assertEqual([Math.round(after.y), Math.round(after.height)], [0, Math.round(start.height)], 'header is still at the top, the same size');
    assert(await page.locator('#menu-button').isVisible(), 'menu button still reachable');

    // A tap on the routine's name area lands on the header, not on the task scrolled behind it.
    const before = checkedPattern(await getState(page));
    await page.mouse.click(300, 150);
    await page.mouse.click(120, 120);
    assertEqual(checkedPattern(await getState(page)), before, 'no task was toggled through the header');

    // ...and a task below the header still works.
    const visible = await page.evaluate((limit) => {
        const rows = document.querySelectorAll('#taskList .task');
        for (let i = 0; i < rows.length; i++) if (rows[i].getBoundingClientRect().top > limit) return i;
        return -1;
    }, after.height + 10);
    await page.locator('#taskList .task').nth(visible).locator('.task-text').click();
    assertEqual((await getState(page)).tasks[visible].checked, true, 'a task below the header can be checked');

    // Switching view and full screen keep the page's top space in step with the header.
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const step of [() => page.locator('#focus-toggle').click(), () => page.locator('#focus-toggle').click()]) {
        await step();
        const gap = await page.evaluate(() => {
            const top = document.querySelector('.lite-top').getBoundingClientRect();
            const row = document.querySelector('#taskList .task').getBoundingClientRect();
            return Math.round(row.top - top.bottom);
        });
        assert(gap >= -60 && gap <= 8, `first task sits just under the header after a full-screen toggle (gap ${gap}px)`);
    }
});

test('long list: tasks fade out under the header and above the dock, in both themes', async ({ open }) => {
    const tasks = [];
    for (let i = 1; i <= 25; i++) tasks.push('Task ' + i);
    for (const dark of [false, true]) {
        const { page } = await open({ tasks, dark, viewport: { width: 375, height: 812 } });
        await page.evaluate(() => window.scrollTo(0, 400));
        const fades = await page.evaluate(() => {
            const fade = (sel) => getComputedStyle(document.querySelector(sel), ':before').backgroundImage;
            return { top: fade('.lite-top'), bottom: fade('.dock-inner') };
        });
        // The fades end in the page's own colour, whatever it is.
        const solid = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        const clear = solid.replace('rgb(', 'rgba(').replace(')', ', 0)');
        assertEqual(solid, dark ? 'rgb(15, 22, 38)' : 'rgb(241, 248, 254)', 'page colour');
        for (const end of ['top', 'bottom']) {
            assert(/gradient/.test(fades[end]) && fades[end].indexOf(solid) !== -1 && fades[end].indexOf(clear) !== -1,
                `${dark ? 'dark' : 'light'} ${end} fade runs from the page colour to clear (got ${fades[end]})`);
        }
        // The fade is paint only at the bottom: a task under it can still be checked.
        const dockTop = (await page.locator('.dock-inner').boundingBox()).y;
        const index = await page.evaluate((limit) => {
            const rows = document.querySelectorAll('#taskList .task');
            for (let i = rows.length - 1; i >= 0; i--) {
                const r = rows[i].getBoundingClientRect();
                if (r.top + r.height / 2 < limit) return i;
            }
            return -1;
        }, dockTop - 4);
        const row = await page.locator('#taskList .task').nth(index).boundingBox();
        await page.mouse.click(row.x + 150, Math.min(row.y + row.height / 2, dockTop - 6));
        assertEqual((await getState(page)).tasks[index].checked, true, 'a task under the bottom fade can be checked');
    }
});

test('short screens: the header is not pinned, so the list keeps its room', async ({ open }) => {
    const tasks = [];
    for (let i = 1; i <= 25; i++) tasks.push('Task ' + i);
    const { page } = await open({ tasks, viewport: { width: 320, height: 568 } });
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(150);
    const header = await page.locator('.lite-top').boundingBox();
    assert(header.y + header.height <= 0, 'header has scrolled away');
    assertEqual(await page.evaluate(() => document.getElementById('app-container').style.paddingTop), '', 'no extra space at the top of the page');
});

test('To-Do: Clear Completed wears a broom, and clearing pops a broom where a cycle pops a tick', async ({ open }) => {
    const { page } = await open({ mode: 'todo-mode' });
    const prefix = () => page.evaluate(() => {
        const before = getComputedStyle(document.getElementById('completeAll'), ':before');
        return { text: before.content.replace(/["']/g, ''), image: /svg/.test(before.backgroundImage) };
    });
    assertEqual(await prefix(), { text: '', image: true }, 'To-Do button prefix is the broom picture');
    await checkTask(page, 0);
    await page.locator('#completeAll').click();
    const pop = page.locator('.cycle-complete-animation');
    await pop.waitFor({ state: 'visible' });
    assertEqual(await pop.evaluate((el) => [/(^|\s)cleared(\s|$)/.test(el.className), !!el.querySelector('svg rect')]), [true, true], 'the pop-up is the broom');

    await setMode(page, 'manual-cycle');
    assertEqual(await prefix(), { text: '✓', image: false }, 'Manual Cycle button prefix is the tick');
    await page.locator('.cycle-complete-animation').waitFor({ state: 'detached', timeout: 4000 });
    await page.locator('#completeAll').click();   // complete all
    await page.locator('#completeAll').click();   // start new cycle
    const tick = page.locator('.cycle-complete-animation');
    await tick.waitFor({ state: 'visible' });
    assertEqual(await tick.evaluate((el) => /(^|\s)cleared(\s|$)/.test(el.className)), false, 'a finished cycle still pops the tick');
});

test('help: the ? button shows as pressed while the help is open', async ({ open }) => {
    const { page } = await open();
    const button = page.locator('#quick-help-toggle');
    const look = () => button.evaluate((el) => ({ expanded: el.getAttribute('aria-expanded'), filled: getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)' }));
    assertEqual(await look(), { expanded: 'false', filled: false }, 'closed');
    await button.click();
    assert(await page.locator('#help-window').isVisible(), 'help opens');
    assertEqual(await look(), { expanded: 'true', filled: true }, 'open');
    // A click elsewhere closes it (to the right of the Help window, which is now wider).
    const list = await page.locator('#taskList').boundingBox();
    await page.mouse.click(list.x + list.width - 60, list.y + 5);
    assertEqual(await look(), { expanded: 'false', filled: false }, 'closed by a click elsewhere');
    await button.click();
    await page.locator('#mode-button').click();                              // the mode menu takes its place
    assertEqual(await look(), { expanded: 'false', filled: false }, 'closed by the mode menu opening');
});

test('routine name: 50 characters when edited; a longer saved name is left alone until then', async ({ open }) => {
    const { page } = await open({ notifications: true });
    const title = page.locator('#mini-cycle-title');
    const text = () => title.evaluate((el) => el.textContent);
    await title.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('1234567890'.repeat(6));   // 60 characters
    assertEqual((await text()).length, 50, 'typing stops at 50');
    assert(await page.locator('.mc-toast').isVisible(), 'and says why');
    await page.keyboard.press('Enter');
    assertEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('miniCycleLite')).title.length), 50, 'saved at 50');

    // Text put in all at once (a paste) is cut back too.
    await title.click();
    await title.evaluate((el) => {
        el.textContent = 'x'.repeat(200);
        el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assertEqual((await text()).length, 50, 'a long paste is cut to 50');

    // A name saved before the limit existed stays until it is edited.
    const long = 'A long routine name that was saved before any limit was added to Lite';
    const old = await open();
    await old.page.evaluate((name) => {
        const data = JSON.parse(localStorage.getItem('miniCycleLite'));
        data.title = name;
        localStorage.setItem('miniCycleLite', JSON.stringify(data));
    }, long);
    await old.page.reload();
    await waitForReady(old.page);
    const oldTitle = old.page.locator('#mini-cycle-title');
    assertEqual(await oldTitle.evaluate((el) => el.textContent), long, 'shown in full');
    await oldTitle.click();
    await old.page.locator('#taskList').click({ position: { x: 300, y: 5 } });
    assertEqual(await oldTitle.evaluate((el) => el.textContent), long, 'still in full after a focus and blur with no edit');
});

// ─── New-look notice ────────────────────────────────────────────────────────

test('new-look notice: once for someone with a saved list, never for a first visit', async ({ open }) => {
    const shown = (page) => page.evaluate(() => document.getElementById('new-look-dialog').style.display !== 'none');

    const returning = await open({ returning: true });
    await returning.page.locator('#new-look-ok').waitFor({ state: 'visible', timeout: 5000 });
    assert(await returning.page.evaluate(() => document.activeElement && document.activeElement.id === 'new-look-ok'), 'Got it has the focus');
    await returning.page.locator('#new-look-ok').click();
    assert(!(await shown(returning.page)), 'Got it closes the notice');
    await checkTask(returning.page, 0);
    assertEqual(checkedPattern(await getState(returning.page)), '1000', 'the list works after the notice');
    await returning.page.reload();
    await waitForReady(returning.page);
    await returning.page.waitForTimeout(1600);
    assert(!(await shown(returning.page)), 'not shown a second time');

    // A first visit: add a task, come back. That list is theirs, not an old one.
    const fresh = await open({ firstVisit: true });
    await fresh.page.waitForTimeout(1600);
    assert(!(await shown(fresh.page)), 'not shown on a first visit');
    await fresh.page.locator('#open-add-task-modal').click();
    await fresh.page.locator('#modalTaskInput').fill('Walk dog');
    await fresh.page.keyboard.press('Enter');
    await fresh.page.locator('#done-adding-tasks').click();
    await fresh.page.reload();
    await waitForReady(fresh.page);
    await fresh.page.waitForTimeout(1600);
    assert(!(await shown(fresh.page)), 'not shown when a first-time visitor comes back');
});

// ─── Standards: what Lite's oldest browsers can run ─────────────────────────
// Static, no page: web Lite's script and stylesheet must stay inside the floor
// set in CLEANUP_PLAN.md ("Ground rules") and at the top of the stylesheet.
// A modern token in the script stops the whole file on an old browser; an
// unknown CSS value silently drops its declaration.

test('standards: web Lite script is ES5 and the stylesheet stays inside the old-browser floor', async () => {
    const fs = require('fs');
    const path = require('path');
    const acorn = require('acorn');
    const dir = path.join(__dirname, '..');
    const problems = [];

    const sources = [['miniCycle-lite-scripts.js', fs.readFileSync(path.join(dir, 'miniCycle-lite-scripts.js'), 'utf8')]];
    const html = fs.readFileSync(path.join(dir, 'miniCycle-lite.html'), 'utf8');
    const inline = /<script>([\s\S]*?)<\/script>/g;
    let m;
    let n = 0;
    while ((m = inline.exec(html))) sources.push([`miniCycle-lite.html inline script ${++n}`, m[1]]);
    sources.forEach(([name, code]) => {
        try { acorn.parse(code, { ecmaVersion: 5 }); } catch (e) { problems.push(`${name}: not ES5 (${e.message})`); }
    });
    // No debug logging ships (console.warn and console.error, for real failures, stay),
    // and storage is reached only through the three guarded helpers: a browser that
    // refuses storage (private mode, a full disk) must never throw into the page.
    sources.forEach(([name, code]) => {
        const logs = (code.replace(/\/\/.*$/gm, '').match(/console\.log\(/g) || []).length;
        if (logs) problems.push(`${name}: ${logs} console.log call(s)`);
    });
    const direct = sources[0][1].split('\n').filter((line) => /localStorage\./.test(line) && !/^\s*try \{ (return )?localStorage\./.test(line));
    if (direct.length) problems.push(`script reaches localStorage outside the helpers: ${direct[0].trim()}`);

    // A name nothing defines parses fine and throws when its line runs. Dec 2026:
    // a removed `var count` left one reader behind, and Done in Add Tasks threw.
    const { Linter } = require('eslint');
    const browser = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'console', 'setTimeout', 'clearTimeout',
        'setInterval', 'clearInterval', 'MutationObserver', 'XMLHttpRequest', 'FormData', 'MessageChannel', 'Storage', 'confirm',
        'caches', 'history', 'location', 'showNotification'];
    const globals = {};
    browser.forEach((name) => { globals[name] = 'writable'; });
    new Linter().verify(sources[0][1], { languageOptions: { ecmaVersion: 5, sourceType: 'script', globals }, rules: { 'no-undef': 'error' } })
        .forEach((msg) => problems.push(`script line ${msg.line}: ${msg.message}`));

    // ES5 syntax can still call what an old browser lacks: these need a guard or a helper.
    const js = sources[0][1].replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    [/\.forEach\(/, /Object\.(keys|assign|entries|values)\b/, /\.(includes|startsWith|endsWith|padStart|repeat|find|findIndex)\(/,
        /Array\.(from|of)\b/, /\bPromise\b/, /\bfetch\(/, /\.dataset\b/, /\.remove\(\)/, /requestAnimationFrame/]
        .forEach((re) => { if (re.test(js)) problems.push(`script uses ${re.source}`); });

    // The Chrome Edition's own stylesheet (chrome/lite/popup.css, kept by hand) is
    // held to the same floor: it is part of Lite, and the owner's rule is one rule.
    const css = [path.join(dir, 'miniCycle-lite-styles.css'), path.join(dir, '..', '..', 'chrome', 'lite', 'popup.css')]
        .map((file) => fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
    [[/var\(--/, 'a CSS custom property'], [/display:\s*(inline-)?grid/, 'grid'], [/(^|[\s;{])gap:/, 'flex gap'],
        [/(^|[\s;{])inset:/, 'inset'], [/\b(clamp|min|max)\(/, 'clamp()/min()/max()'], [/:(is|where|has)\(/, ':is/:where/:has'],
        [/position:\s*sticky/, 'position: sticky'], [/aspect-ratio/, 'aspect-ratio'],
        [/background-position:\s*(right|left|top|bottom)\s+[\d.]/, 'a 4-value background-position']]
        .forEach(([re, what]) => { if (re.test(css)) problems.push(`stylesheet uses ${what}`); });

    const NEWER = /calc\(|\d(vh|vw)\b|env\(|constant\(/;
    const PREFIXED = ['transform', 'transition', 'animation', 'box-shadow', 'box-sizing', 'user-select', 'appearance', 'flex', 'order',
        'align-items', 'justify-content', 'flex-direction'];
    const rule = /([^{}]+)\{([^{}]*)\}/g;
    while ((m = rule.exec(css))) {
        const selector = m[1].trim().split('\n').pop().trim();
        const decls = m[2].split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
            const i = d.indexOf(':');
            return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
        });
        decls.forEach(([prop, value], i) => {
            const before = decls.slice(0, i);
            if (prop === 'display' && value === 'flex' &&
                !(before.some(([p, v]) => p === 'display' && v === '-webkit-box') && before.some(([p, v]) => p === 'display' && v === '-webkit-flex'))) {
                problems.push(`${selector}: display: flex without -webkit-box and -webkit-flex before it`);
            }
            // A keyframe step ("50%") is exempt: each @keyframes has an @-webkit-keyframes twin.
            if (PREFIXED.indexOf(prop) !== -1 && !/%$/.test(selector) && !before.some(([p]) => p.indexOf('-webkit-') === 0)) {
                problems.push(`${selector}: ${prop} without a -webkit- form before it`);
            }
            if (NEWER.test(value) && !before.some(([p, v]) => !NEWER.test(v) && (p === prop || prop.indexOf(p + '-') === 0))) {
                problems.push(`${selector}: ${prop}: ${value} has no plain fallback before it`);
            }
        });
    }
    assertEqual(problems, [], 'Lite standards');
});

// The scheme at the top of the stylesheet, counted. Before Dec 2026 the page had
// two "same" blues, five light blues, 14 corner sizes and 16 text sizes.
test('standards: web Lite stylesheet keeps to its scheme (colours, corners, text sizes, button height)', async ({ open }) => {
    const fs = require('fs');
    const path = require('path');
    const css = fs.readFileSync(path.join(__dirname, '..', 'miniCycle-lite-styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const light = css.slice(0, css.indexOf('body.dark-mode'));
    const stray = (found, allowed) => Array.from(new Set(found)).filter((v) => allowed.indexOf(v) === -1).sort();

    const COLOURS = ['#ffffff', '#f1f8fe', '#0b1f5c', '#0b6bd3', '#8ec9f7', '#e6f3fd', '#3b9cf0', '#1a7f37', '#b3261e', '#33456e', '#55678d', '#d5dfef'];
    const colours = (light.match(/(#|%23)[0-9a-fA-F]{6}\b/g) || []).map((c) => c.replace('%23', '#').toLowerCase());
    assertEqual(stray(colours, COLOURS), [], 'colours outside the scheme (light theme)');

    const radii = (css.match(/border-radius:\s*[^;]+/g) || []).map((r) => r.replace(/border-radius:\s*/, ''))
        .reduce((all, r) => all.concat(r.split(/\s+/)), []);
    assertEqual(stray(radii, ['20px', '12px', '6px', '999px', '50%', '0']), [], 'corner sizes outside the scheme');

    const sizes = (css.match(/font-size:\s*[^;]+/g) || []).map((f) => f.replace(/font-size:\s*/, ''));
    assertEqual(stray(sizes, ['12px', '14px', '16px', '18px', '20px', '24px', '30px', '44px']), [], 'text sizes outside the scheme');

    // Every button a person can see, on both views and in a dialog, is at least 44px tall.
    const { page } = await open({ mode: 'manual-cycle' });
    const short = async (label) => page.evaluate((where) => {
        const out = [];
        Array.prototype.forEach.call(document.querySelectorAll('button, select'), (el) => {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.height < 43.5) out.push(`${where}: ${el.id || el.className} is ${Math.round(r.height)}px tall`);
        });
        return out;
    }, label);
    await checkTask(page, 0);
    let low = await short('tasks');
    await page.locator('#taskList .task').nth(1).locator('.three-dots-btn').click();
    low = low.concat(await short('task options'));
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('One more');
    await page.locator('#modalAddTask').click();
    low = low.concat(await short('Add Tasks dialog'));
    await page.locator('#done-adding-tasks').click();
    await page.locator('.dot[data-view="stats"]').click();
    low = low.concat(await short('stats'));
    await page.locator('#menu-button').click();
    low = low.concat(await short('menu'));
    assertEqual(low, [], 'buttons under 44px');
});

// Nothing said the routine's name could be changed where it stands (Dec 2026):
// a small pencil shows in its card while the pointer is over it. CSS only, so
// an old browser that lacks a piece of it simply shows no pencil.
test('routine name: a small pencil shows while the pointer is over its card, and goes while the name is edited', async ({ open }) => {
    const places = [
        { where: 'web', opts: {} },
        { where: 'web, dark', opts: { dark: true } },
        { where: 'Chrome Edition popup', opts: { chrome: true, viewport: { width: 400, height: 600 } } },
    ];
    for (const { where, opts } of places) {
        const { page } = await open(opts);
        const look = () => page.evaluate(() => {
            const title = document.getElementById('mini-cycle-title');
            const card = title.parentNode.getBoundingClientRect();
            const pencil = getComputedStyle(title, ':after');
            const right = title.getBoundingClientRect().right - parseFloat(pencil.right);
            return {
                opacity: pencil.opacity,
                picture: /^url\("data:image\/svg/.test(pencil.backgroundImage),
                stroke: (pencil.backgroundImage.match(/stroke='%23([0-9a-f]{6})'/) || [])[1],
                insideCard: right <= card.right && right - parseFloat(pencil.width) >= title.getBoundingClientRect().right,
                cardWidth: Math.round(card.width),
            };
        });
        const rest = await look();
        assertEqual([rest.opacity, rest.picture], ['0', true], `${where}: no pencil at rest`);
        await page.locator('.routine-head .title-card').hover();
        await page.waitForTimeout(300);
        const over = await look();
        assertEqual([over.opacity, over.insideCard, over.cardWidth], ['1', true, rest.cardWidth], `${where}: the pencil shows, inside the card, and the card keeps its size`);
        assertEqual(over.stroke, opts.dark ? 'e6efff' : '0b1f5c', `${where}: the pencil is the name's own colour`);
        await page.locator('#mini-cycle-title').click();
        await page.waitForTimeout(300);
        assertEqual((await look()).opacity, '0', `${where}: the pencil goes while the name has focus`);
        const stats = await page.evaluate(() => getComputedStyle(document.querySelector('.stats-title'), ':after').content);
        assert(stats === 'none' || stats === 'normal', `${where}: the Stats heading cannot be edited, so it has no pencil (got ${stats})`);
    }
});

// Full screen used to keep the brand and drop the routine's name (Dec 2026):
// while working down a list, its name is the one worth the room.
test('full screen: the routine\'s name takes the brand\'s place, on one line, clear of the buttons', async ({ open }) => {
    const places = [
        { where: 'web, phone', opts: { viewport: { width: 375, height: 812 } } },
        { where: 'web, small phone', opts: { viewport: { width: 320, height: 568 } } },
        { where: 'web, desktop, dark', opts: { dark: true }, fits: true },   // wide enough for the whole name
        { where: 'Chrome Edition popup', opts: { chrome: true, viewport: { width: 400, height: 600 } } },
    ];
    const NAME = 'Saturday Morning Deep Clean Routine';
    for (const { where, opts, fits } of places) {
        const { page } = await open(Object.assign({ mode: 'manual-cycle' }, opts));
        await page.evaluate((name) => {
            const data = JSON.parse(localStorage.getItem('miniCycleLite'));
            data.title = name;
            localStorage.setItem('miniCycleLite', JSON.stringify(data));
        }, NAME);
        await page.reload();
        await waitForReady(page);
        const look = () => page.evaluate(() => {
            const box = (sel) => document.querySelector(sel).getBoundingClientRect();
            const title = document.getElementById('mini-cycle-title');
            const card = box('.routine-head .title-card');
            const header = box('.lite-header');
            const buttons = Array.prototype.filter.call(document.querySelectorAll('.header-actions .header-btn'), (b) => b.offsetWidth > 0)
                .map((b) => b.getBoundingClientRect().left);
            return {
                brand: getComputedStyle(document.querySelector('.header-branding')).visibility,
                inTopRow: card.height > 0 && card.top >= header.top && card.bottom <= header.bottom + 1,
                clearOfButtons: card.right <= Math.min.apply(null, buttons) - 4,
                oneLine: title.getBoundingClientRect().height < parseFloat(getComputedStyle(title).fontSize) * 1.8,
                cut: title.scrollWidth > title.clientWidth,
                name: title.textContent,
            };
        });
        const before = await look();
        assertEqual([before.brand, before.inTopRow], ['visible', false], `${where}: outside full screen the brand shows and the name has its own row`);

        await page.locator('#focus-toggle').click();
        await page.waitForTimeout(400);
        assertEqual(await look(), { brand: 'hidden', inTopRow: true, clearOfButtons: true, oneLine: true, cut: !fits, name: NAME },
            `${where}: in full screen the name is in the top row, on one line${fits ? '' : ', cut with dots'}`);

        // It is still the name: the pencil shows, and a click edits it.
        await page.locator('.routine-head .title-card').hover();
        await page.waitForTimeout(300);
        const pencil = await page.evaluate(() => {
            const title = document.getElementById('mini-cycle-title');
            const style = getComputedStyle(title, ':after');
            const right = title.getBoundingClientRect().right - parseFloat(style.right);
            return [style.opacity, right <= title.parentNode.getBoundingClientRect().right];
        });
        assertEqual(pencil, ['1', true], `${where}: the pencil shows inside the card`);
        await page.locator('#mini-cycle-title').click();
        assertEqual(await page.evaluate(() => document.activeElement.id), 'mini-cycle-title', `${where}: a click edits the name`);
        await page.evaluate(() => document.activeElement.blur());

        // Stats has no routine header, so the brand is back there.
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(500);
        assert((await getState(page)).statsShowing, `${where}: the arrow key opened Stats`);
        assertEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.header-branding')).visibility), 'visible',
            `${where}: on Stats in full screen the brand shows`);
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(500);

        await page.locator('#focus-toggle').click();
        await page.waitForTimeout(400);
        const after = await look();
        assertEqual([after.brand, after.inTopRow, after.name], ['visible', false, NAME], `${where}: leaving full screen puts both back`);
    }
});

// A button that shows no word says what it does when the pointer rests on it
// (Dec 2026). The browser's own tooltip, from the title attribute: nothing to
// draw, and nothing an old browser can lack. Undo and Redo, the routine's
// name and the Close buttons had none.
test('tooltips: every button that shows no word has one, on the web and in the Chrome Edition popup', async ({ open }) => {
    const places = [
        { where: 'web, phone', opts: { viewport: { width: 375, height: 812 } } },
        { where: 'Chrome Edition popup', opts: { chrome: true, viewport: { width: 400, height: 600 } } },
    ];
    for (const { where, opts } of places) {
        const { page } = await open(Object.assign({ mode: 'manual-cycle' }, opts));
        const tip = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.getAttribute('title') : null; }, sel);

        assertEqual(await tip('#mini-cycle-title'), 'Rename', `${where}: the routine's name`);
        await checkTask(page, 0);
        assertEqual([await tip('#undo-btn'), await tip('#redo-btn')], ['Undo', 'Nothing to redo'], `${where}: Undo and Redo after one step`);
        await page.locator('#undo-btn').click();
        assertEqual([await tip('#undo-btn'), await tip('#redo-btn')], ['Nothing to undo', 'Redo'], `${where}: ...and after undoing it`);

        // Every button in the page, shown or not yet: one with no words of its own needs a tooltip.
        const bare = await page.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('button'), (b) => {
            const clone = b.cloneNode(true);
            Array.prototype.forEach.call(clone.querySelectorAll('svg, [aria-hidden="true"]'), (n) => n.parentNode.removeChild(n));
            const words = clone.textContent.replace(/[^A-Za-z]/g, '');
            return words.length < 2 && !b.getAttribute('title');
        }).map((b) => b.id || b.className));
        assertEqual(bare, [], `${where}: buttons with no word and no tooltip`);

        // In full screen the name is on one line and may be cut short: its tooltip is the whole name.
        const NAME = 'A long routine name as an example';
        const nameTip = () => tip('#mini-cycle-title');
        await page.locator('#mini-cycle-title').click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type(NAME);
        await page.keyboard.press('Enter');
        assertEqual(await nameTip(), 'Rename', `${where}: outside full screen the name's tooltip still says Rename`);
        await page.locator('#focus-toggle').click();
        assertEqual(await nameTip(), NAME, `${where}: in full screen the tooltip is the whole name`);
        await page.locator('#mini-cycle-title').click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type('Evening');
        await page.keyboard.press('Enter');
        assertEqual(await nameTip(), 'Evening', `${where}: ...and follows a rename made there`);
        await page.reload();
        await waitForReady(page);
        assertEqual(await nameTip(), 'Evening', `${where}: ...and is there when the page opens in full screen`);
        await page.keyboard.press('ControlOrMeta+z');
        assertEqual(await nameTip(), await page.evaluate(() => document.getElementById('mini-cycle-title').textContent),
            `${where}: ...and matches the name after an undo`);
        await page.locator('#focus-toggle').click();
        assertEqual(await nameTip(), 'Rename', `${where}: leaving full screen puts Rename back`);

        // The controls that do show a word say what the word does not.
        // (This page is in Manual Cycle with four tasks, none checked after the undo above.)
        const taskTip = (i) => page.evaluate((n) => document.querySelectorAll('#taskList .task-content')[n].getAttribute('title'), i);
        assertEqual(await taskTip(0), 'Check off (hold to move)', `${where}: an unchecked task`);
        await checkTask(page, 0);
        assertEqual([await taskTip(0), await taskTip(1)], ['Uncheck (hold to move)', 'Check off (hold to move)'], `${where}: a checked task, and its neighbour`);
        assertEqual(await tip('#mode-button'), 'Change mode', `${where}: the mode selector`);
        assertEqual(await tip('#completeAll'), 'Checks every task; press again to reset the list and count a cycle', `${where}: Complete All in Manual Cycle`);
        await page.locator('#completeAll').click();
        assertEqual([await taskTip(3), await tip('#completeAll')], ['Uncheck (hold to move)', 'Resets the list and counts a cycle'],
            `${where}: every task checked by the button, which is now Start New Cycle`);
        await page.locator('#completeAll').click();
        await page.waitForTimeout(400);
        assertEqual([await taskTip(0), await tip('#completeAll')], ['Check off (hold to move)', 'Checks every task; press again to reset the list and count a cycle'],
            `${where}: after the reset, which unchecks with no click on a task`);
        assertEqual(await tip('#see-all-badges'), 'Shows every badge you have earned', `${where}: View all earned badges`);
        await page.evaluate(() => localStorage.setItem('miniCycleLiteMode', 'todo-mode'));
        await page.reload();
        await waitForReady(page);
        assertEqual(await tip('#completeAll'), 'Removes checked tasks from the list', `${where}: Clear Completed in To-Do`);

        // ...and the task's own buttons, which the script builds.
        const built = await page.evaluate(() => Array.prototype.map.call(document.querySelectorAll('#taskList .task')[0].querySelectorAll('.task-btn'), (b) => b.getAttribute('title')));
        assert(built.length === 6 && built.every(Boolean), `${where}: the six task buttons each have a tooltip (got ${JSON.stringify(built)})`);
    }
});

// Chrome lists whatever an extension writes to the console, warnings included,
// on its Errors page (Jan 2027: three "Stat element not found" warnings on
// every update, for rows the Stats redesign had removed). Ordinary use writes
// nothing there.
test('console: ordinary use logs no warnings or errors, on the web and in the Chrome Edition popup', async ({ open }) => {
    const places = [
        { where: 'web, phone', opts: { viewport: { width: 375, height: 812 } } },
        { where: 'Chrome Edition popup', opts: { chrome: true, viewport: { width: 400, height: 600 } } },
    ];
    for (const { where, opts } of places) {
        const { page } = await open(Object.assign({ mode: 'manual-cycle' }, opts));
        const logged = [];
        // These tests block the service worker, and the page says so twice: that is the harness, not the page.
        const fromHarness = /Service Worker registration blocked|SW registration failed/;
        page.on('console', (msg) => {
            if ((msg.type() === 'warning' || msg.type() === 'error') && !fromHarness.test(msg.text())) logged.push(msg.type() + ': ' + msg.text());
        });
        await page.reload();   // so that what the page says while it starts is heard too
        await waitForReady(page);
        await checkTask(page, 0);
        await page.locator('.dot[data-view="stats"]').click();
        await page.waitForTimeout(400);
        await page.locator('.dot[data-view="tasks"]').click();
        await page.waitForTimeout(400);
        await page.locator('#completeAll').click();   // checks the rest
        await page.locator('#completeAll').click();   // Start New Cycle
        await page.waitForTimeout(500);
        await page.locator('#focus-toggle').click();
        await page.locator('#focus-toggle').click();
        await page.locator('#undo-btn').click();
        await page.waitForTimeout(300);
        assertEqual(logged, [], `${where}: console warnings and errors`);
    }
});

// ─── Chrome Edition popup ───────────────────────────────────────────────

// The popup is generated from web/lite/ (web/scripts/build-chrome-lite.cjs).
// Until Dec 2026 it was ported by hand and fell a whole design behind.
test('Chrome Edition: chrome/lite/ is what the build makes from web/lite/ today', async () => {
    const { outOfDate } = require('../../scripts/build-chrome-lite.cjs');
    assertEqual(outOfDate(), [], 'generated files that differ from a fresh build (run: npm run build:chrome-lite)');
});

test('Chrome Edition: the new design in a 400x600 popup, with no inline script', async ({ open }) => {
    const { page, errors } = await open({ chrome: true, viewport: { width: 400, height: 600 }, mode: 'manual-cycle' });
    const seen = await page.evaluate(() => ({
        inlineScripts: Array.prototype.filter.call(document.scripts, (s) => !s.src).length,
        serviceWorkerCode: /serviceWorker\.register/.test(document.documentElement.innerHTML),
        dock: !!document.querySelector('.footer-nav-row'),
        modeTab: document.getElementById('mode-button').innerText.trim(),
        footer: document.querySelector('.footer-links').textContent.replace(/\s+/g, ' ').trim(),
        productLink: document.querySelector('.footer-product-link').getAttribute('href'),
        brokenImages: Array.prototype.filter.call(document.images, (i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src')),
        sideways: document.documentElement.scrollWidth > 400,
    }));
    assert(/Chrome Edition v\d+\.\d+$/.test(seen.footer), `footer names the edition (got "${seen.footer}")`);
    delete seen.footer;
    assertEqual(seen, { inlineScripts: 0, serviceWorkerCode: false, dock: true, modeTab: 'Manual Cycle',
        productLink: 'https://minicycleapp.com', brokenImages: [], sideways: false }, 'popup');
    await setMode(page, 'todo-mode');
    await checkTask(page, 1);
    await page.locator('#completeAll').click();
    assertEqual(texts(await getState(page)), ['Make bed', 'Stretch', 'Review plan'], 'Clear Completed works in the popup');
    assertEqual(errors, [], 'page errors');
});

// The popup is 600px tall, under the 620px the shared stylesheet pins the
// header from, so until Dec 2026 its header scrolled away with the list.
// chrome/lite/popup.css (kept by hand) now pins it at any height.
test('Chrome Edition: the header stays while a long list scrolls in the popup', async ({ open }) => {
    const tasks = [];
    for (let i = 1; i <= 25; i++) tasks.push('Task ' + i);
    const { page, errors } = await open({ chrome: true, viewport: { width: 400, height: 600 }, mode: 'manual-cycle', tasks });
    const headerBox = () => page.locator('.lite-top').boundingBox();
    const start = await headerBox();
    const first = await page.locator('#taskList .task').nth(0).boundingBox();
    assert(first.y >= start.y + start.height - 60, `at the top, the first task starts below the header (task ${first.y}, header ends ${start.y + start.height})`);
    const dockTop = (await page.locator('.dock-inner').boundingBox()).y;
    assert(dockTop - (start.y + start.height) >= 150, `the list keeps room between the header and the dock (${Math.round(dockTop - start.height)}px)`);

    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForTimeout(150);
    const after = await headerBox();
    assertEqual([Math.round(after.y), Math.round(after.height)], [0, Math.round(start.height)], 'header is still at the top, the same size');
    assert(await page.locator('#menu-button').isVisible(), 'menu button still reachable');

    // A tap on the header's blue lands on the header, not on the task scrolled behind it.
    const before = checkedPattern(await getState(page));
    await page.mouse.click(300, 120);
    assertEqual(checkedPattern(await getState(page)), before, 'no task was toggled through the header');

    // ...and a task below the header still works.
    const visible = await page.evaluate((limit) => {
        const rows = document.querySelectorAll('#taskList .task');
        for (let i = 0; i < rows.length; i++) if (rows[i].getBoundingClientRect().top > limit) return i;
        return -1;
    }, after.height + 10);
    await page.locator('#taskList .task').nth(visible).locator('.task-text').click();
    assertEqual((await getState(page)).tasks[visible].checked, true, 'a task below the header can be checked');

    // Full screen changes the header's height: the page's top space follows it.
    await page.evaluate(() => window.scrollTo(0, 0));
    for (let i = 0; i < 2; i++) {
        await page.locator('#focus-toggle').click();
        const gap = await page.evaluate(() => {
            const top = document.querySelector('.lite-top').getBoundingClientRect();
            const row = document.querySelector('#taskList .task').getBoundingClientRect();
            return Math.round(row.top - top.bottom);
        });
        assert(gap >= -60 && gap <= 8, `first task sits just under the header after a full-screen toggle (gap ${gap}px)`);
    }
    assertEqual(errors, [], 'page errors');
});

// The popup's closer fit (the owner's decision, Dec 2026): the shared page's
// phone sizes showed four tasks in the popup, six and a half in full screen,
// and Stats needed a scroll. Web Lite keeps its sizes.
test('Chrome Edition: the popup shows six tasks, nine in full screen, and all of Stats; only the bar\'s and a task\'s buttons are under 44px', async ({ open }) => {
    const tasks = [];
    for (let i = 1; i <= 12; i++) tasks.push('Task ' + i);
    const { page, errors } = await open({ chrome: true, viewport: { width: 400, height: 600 }, mode: 'manual-cycle', tasks });
    const rowsInView = () => page.evaluate(() => {
        const top = document.querySelector('.lite-top').getBoundingClientRect().bottom;
        const bottom = document.getElementById('mode-button').getBoundingClientRect().top;
        return Array.prototype.filter.call(document.querySelectorAll('#taskList .task'), (row) => {
            const box = row.getBoundingClientRect();
            return box.top >= top - 1 && box.bottom <= bottom + 1;
        }).length;
    });
    // In the popup the bar's four buttons are 40px and a task's own buttons 36px, by the owner's decision;
    // every other button keeps Lite's 44px.
    const lowButtons = () => page.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('button'), (b) => {
        const box = b.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.height < 44 && !b.parentNode.closest('.footer-nav-row') && !/\btask-btn\b/.test(b.className);
    }).map((b) => (b.id || b.className) + ' ' + Math.round(b.getBoundingClientRect().height)));
    const bar = await page.evaluate(() => ({
        row: Math.round(document.querySelector('.footer-nav-row').getBoundingClientRect().height),
        buttons: Array.prototype.map.call(document.querySelectorAll('.footer-nav-row button'), (b) => Math.round(b.getBoundingClientRect().height)),
    }));
    assertEqual(bar, { row: 48, buttons: [40, 40, 40, 40] }, 'the bar and its four buttons');

    // A task's buttons are scaled with its row: the pill of actions fits inside the row it belongs to.
    await page.locator('#taskList .task').nth(2).locator('.three-dots-btn').click();
    await page.waitForTimeout(300);
    const pill = await page.evaluate(() => {
        const row = document.querySelectorAll('#taskList .task')[2];
        const rowBox = row.getBoundingClientRect();
        const menu = row.querySelector('.options-menu').getBoundingClientRect();
        const dots = row.querySelector('.three-dots-btn').getBoundingClientRect();
        const buttons = row.querySelectorAll('.options-menu .task-btn');
        return {
            shown: menu.height > 0,
            insideRow: menu.top >= rowBox.top && menu.bottom <= rowBox.bottom,
            besideDots: Math.round(dots.left - menu.right),
            sizes: Array.prototype.map.call(buttons, (b) => Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height))
                .filter((v, i, all) => all.indexOf(v) === i),
            dots: Math.round(dots.width) + 'x' + Math.round(dots.height),
            icon: Math.round(buttons[0].querySelector('svg').getBoundingClientRect().width),
        };
    });
    assertEqual(pill, { shown: true, insideRow: true, besideDots: 0, sizes: ['36x36'], dots: '36x36', icon: 18 }, 'the pill of actions, open on the third task');
    await page.keyboard.press('Escape');
    await page.locator('.lite-header').click({ position: { x: 5, y: 5 } });
    await page.waitForTimeout(200);

    assert(await rowsInView() >= 6, `six whole tasks show between the header and the mode tab (got ${await rowsInView()})`);
    assertEqual(await lowButtons(), [], 'Tasks: buttons under 44px');
    const sizes = await page.evaluate(() => ({
        row: Math.round(document.querySelector('#taskList .task').getBoundingClientRect().height),
        text: getComputedStyle(document.querySelector('.task-text')).fontSize,
        name: getComputedStyle(document.getElementById('mini-cycle-title')).fontSize,
    }));
    assertEqual(sizes, { row: 48, text: '18px', name: '20px' }, 'the popup\'s sizes');

    await page.locator('#focus-toggle').click();
    await page.waitForTimeout(400);
    assert(await rowsInView() >= 9, `nine whole tasks show in full screen (got ${await rowsInView()})`);
    assertEqual(await lowButtons(), [], 'full screen: buttons under 44px');
    await page.locator('#focus-toggle').click();
    await page.waitForTimeout(400);

    await page.locator('.dot[data-view="stats"]').click();
    await page.waitForTimeout(500);
    const stats = await page.evaluate(() => {
        const labels = document.querySelectorAll('#stats-panel .badge-label');
        const medal = document.querySelector('#stats-panel .badge').getBoundingClientRect();
        return {
            scrolls: document.documentElement.scrollHeight > window.innerHeight,
            rows: document.querySelectorAll('#stats-panel .badges').length,
            lastLabelAboveBar: labels[labels.length - 1].getBoundingClientRect().bottom <= document.querySelector('.dock-inner').getBoundingClientRect().top,
            medal: Math.round(medal.width),
            total: getComputedStyle(document.querySelector('.stats-total-value')).fontSize,
        };
    });
    assertEqual(stats, { scrolls: false, rows: 2, lastLabelAboveBar: true, medal: 40, total: '30px' }, 'Stats fits the popup with no scroll');
    assertEqual(await lowButtons(), [], 'Stats: buttons under 44px');

    // The Earned badges dialog keeps the full-size medals.
    const seeAll = page.locator('#see-all-badges');
    if (await seeAll.isVisible()) {
        await seeAll.click();
        await page.waitForTimeout(400);
        const inDialog = await page.evaluate(() => {
            const medal = document.querySelector('.all-badges .badge');
            return medal ? Math.round(medal.getBoundingClientRect().width) : null;
        });
        assert(inDialog === null || inDialog === 46, `medals in the Earned badges dialog keep their size (got ${inDialog})`);
    }
    assertEqual(errors, [], 'page errors');
});

test('Chrome Edition: loads, checks a task, Try Full Version opens minicycleapp.com', async ({ open }) => {
    const { page } = await open({ chrome: true, viewport: { width: 400, height: 600 }, mode: 'manual-cycle' });
    await checkTask(page, 0);
    assertEqual(checkedPattern(await getState(page)), '1000', 'checked');
    const label = await page.evaluate(() => window.editionLabel);
    assert(/^Chrome Edition v\d+\.\d+$/.test(label), `edition label (got ${label})`);
    const opened = await page.evaluate(() => {
        let url = null;
        const original = window.open;
        window.open = (u) => { url = u; };
        window.handleTryFullVersion();
        window.open = original;
        return url;
    });
    assertEqual(opened, 'https://minicycleapp.com', 'Try Full Version target');
});

// ─── The old-version copy (lite/old-version.html + lite/v2.097/) ─────────────
// Lite 2.097, kept to look back at, is served from the same site as the live
// Lite and the full app. The 2.097 code saved its list under the very names the
// live Lite uses, registered the site's service worker, set two flags the full
// app reads and posted feedback to the live inbox. The copy must do none of it.

test('old version: the copy has no page scripts, no service worker code, its own storage names, and is unlisted', async () => {
    const fs = require('fs');
    const path = require('path');
    const dir = path.join(__dirname, '..');
    const read = (...parts) => fs.readFileSync(path.join(dir, ...parts), 'utf8');
    const html = read('old-version.html');
    const code = read('v2.097', 'scripts.js') + '\n' + read('v2.097', 'page.js');

    // The site's script policy runs only the page scripts it has listed, and no inline handlers.
    assert(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'a script is written into the page');
    assert(!/\son[a-z]+\s*=\s*["']/i.test(html), 'an inline handler (onclick=, onerror=) is in the page');
    assert(/<meta name="robots" content="noindex, nofollow">/.test(html), 'the page is not marked noindex');
    assert(!/rel=["']manifest["']/.test(html), 'the page links a web app manifest (it would be installable)');
    assert(!/web3forms|access_key/i.test(html + code), 'the feedback address or its key is still there');

    ['serviceWorker', 'CLEAR_FULL_VERSION_CACHE', 'miniCycleForceFullVersion', 'miniCycleShouldUseLite_'].forEach((word) => {
        assert(code.indexOf(word) === -1, `${word} is in the old copy's scripts`);
    });
    assert(/function switchToFullVersion\(\) \{[^}]*window\.location\.href = '\.\.\/app';\s*\}/.test(code), 'Try Full Version is not a plain link to the app');

    // Every storage name it reads or writes is its own.
    const names = [];
    code.replace(/localStorage\.(?:getItem|setItem|removeItem)\(\s*(['"])([^'"]+)\1/g, (m, q, name) => { names.push(name); return m; });
    assert(names.length > 20, `expected the storage calls to be found (got ${names.length})`);
    const foreign = names.filter((name) => name.indexOf('oldLite2097_') !== 0);
    assertEqual(foreign, [], 'storage names that are not the old copy\'s own');
    assert(!/(['"])miniCycleLite[A-Za-z_]*\1/.test(code), 'a live Lite storage name is quoted in the old copy\'s scripts');

    // Unlisted: nothing on the site points at it, and robots.txt does not name it.
    [['..', 'sitemap.xml'], ['..', 'robots.txt'], ['miniCycle-lite.html'], ['..', 'pages', 'product.html'], ['..', 'miniCycle.html']].forEach((parts) => {
        assert(!/old-version|v2\.097\//.test(read(...parts)), `${parts.join('/')} mentions the old version`);
    });
});

test('old version: using it leaves everything the live Lite saved exactly as it was', async ({ open }) => {
    const { page } = await open(); // the live Lite, with its seeded list
    // Sorted by name: storage lists its keys in no fixed order.
    const snapshot = () => page.evaluate(() => {
        const names = [];
        for (let i = 0; i < localStorage.length; i++) names.push(localStorage.key(i));
        const all = {};
        names.sort().forEach((key) => { all[key] = localStorage.getItem(key); });
        return all;
    });
    const before = await snapshot();
    assert(Object.keys(before).length > 3 && !Object.keys(before).some((k) => k.indexOf('oldLite2097_') === 0), 'fixture: the live Lite has saved its own data only');

    await page.goto(new URL('old-version.html', page.url()).href);
    await waitForReady(page);
    assertEqual(await page.locator('#taskList .task').count(), 0, 'the old copy starts with its own, empty list');
    assert(/2\.097/.test(await page.locator('#old-version-note').textContent()), 'the note says which version this is');
    assertEqual(await page.locator('#old-version-note a').getAttribute('href'), 'miniCycle-lite.html', 'the note links to the current Lite');

    // Use it: add a task, check it (Auto Cycle completes and resets), switch to dark.
    await page.locator('#open-add-task-modal').click();
    await page.locator('#modalTaskInput').fill('Old copy task');
    await page.keyboard.press('Enter');
    await page.locator('#done-adding-tasks').click();
    await page.waitForFunction(() => document.querySelectorAll('#taskList .task').length === 1);
    await page.evaluate(() => document.querySelector('#taskList .task input[type="checkbox"]').click());
    await page.locator('#quick-dark-toggle').click();
    await page.waitForFunction(() => localStorage.getItem('oldLite2097_miniCycleLiteCycles') === '1', null, { timeout: 8000 });

    const after = await snapshot();
    const own = Object.keys(after).filter((k) => k.indexOf('oldLite2097_') === 0);
    assert(own.indexOf('oldLite2097_miniCycleLite') !== -1 && after.oldLite2097_miniCycleLite.indexOf('Old copy task') !== -1, 'the old copy saved its list under its own name');
    assertEqual(after.oldLite2097_miniCycleLiteTheme, 'dark', 'and its theme');
    const live = {};
    Object.keys(after).forEach((k) => { if (own.indexOf(k) === -1) live[k] = after[k]; });
    assertEqual(live, before, 'the live Lite\'s storage');

    await page.locator('#old-version-note-close').click();
    assertEqual(await page.locator('#old-version-note').count(), 0, 'the X hides the note');
});

module.exports = { tests };
