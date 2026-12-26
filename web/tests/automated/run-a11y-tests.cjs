/**
 * Accessibility Semantics Regression Tests
 * =============================================================================
 * Drives the REAL app through its main surfaces and asserts two properties that
 * no other gate in this repo can see, because both are about ROLE and
 * OPERABILITY rather than about labels:
 *
 *   A. Custom controls are keyboard-operable.
 *      An element the author made focusable (tabindex >= 0) and gave a click
 *      handler is a control. If it is not a native control, it must also carry
 *      an interactive role AND a key handler — a focusable <div> does not fire
 *      click from the keyboard, so a click-only handler is unreachable without
 *      a pointer (WCAG 2.1.1 Keyboard, Level A).
 *
 *      That is exactly how Recreate shipped: entries were focusable divs with a
 *      click-only handler. Arrow-key navigation between them already worked,
 *      which is what made the gap easy to miss — the feature looked keyboard-
 *      aware right up until you tried to select something.
 *
 *   B. Interactive elements have an accessible name.
 *      The task-option checkboxes carried id and name attributes and a visible
 *      sibling <span>, and reported name="" to every screen reader.
 *
 * WHY tabindex IS THE DISCRIMINATOR FOR (A)
 * Listeners are recorded by wrapping addEventListener at document_start, so a
 * DELEGATED handler registers against the container, not the row that will
 * actually be clicked. Flagging every container with a click listener would be
 * mostly false positives. Requiring tabindex >= 0 keeps the check on elements
 * the author deliberately made focusable — i.e. meant as controls — which is
 * both the real defect shape and something a delegating wrapper almost never
 * has. The cost is that a non-focusable div-with-onclick is not reported here;
 * that is a separate defect (it fails 2.1.1 by being unreachable at all) and is
 * left to manual review rather than guessed at.
 *
 * Usage:
 *   npm run test:a11y
 *
 * Exits 0 when every surface is clean, 1 otherwise (CI-ready).
 */

const { chromium } = require('playwright');
const path = require('path');
const { startStaticServer } = require('./_static-server.cjs');
const { instrumentBrowser } = require('./_di-warnings.cjs');

const colors = {
    reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m',
    yellow: '\x1b[33m', blue: '\x1b[34m', cyan: '\x1b[36m', gray: '\x1b[90m'
};

const PORT = 8076;
const WEB_ROOT = path.join(__dirname, '..', '..');

// Elements that are keyboard-operable by the platform, so a click handler on
// them is already reachable via Enter/Space with no extra work.
const NATIVE_INTERACTIVE = 'a[href],button,input,select,textarea,summary,details';
// Roles that promise the user "this does something when you activate it".
const INTERACTIVE_ROLES = ['button', 'checkbox', 'link', 'menuitem', 'menuitemcheckbox',
    'menuitemradio', 'option', 'radio', 'switch', 'tab', 'treeitem'];

// Recorded at document_start so listeners registered during boot are captured.
function installListenerRecorder() {
    const orig = EventTarget.prototype.addEventListener;
    const map = new WeakMap();
    globalThis.__a11yListenerTypes = (el) => Array.from(map.get(el) || []);
    EventTarget.prototype.addEventListener = function (type, fn, opts) {
        try {
            if (this instanceof Element) {
                let set = map.get(this);
                if (!set) { set = new Set(); map.set(this, set); }
                set.add(type);
            }
        } catch { /* cross-realm element — not ours to audit */ }
        return orig.call(this, type, fn, opts);
    };
}

// Runs in the page. Returns elements that are controls by intent but not by
// construction.
function findOperabilityViolations(nativeSel, roles) {
    const out = [];
    const describe = (el) => {
        const id = el.id ? `#${el.id}` : '';
        const cls = typeof el.className === 'string' && el.className.trim()
            ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
        return `${el.tagName.toLowerCase()}${id}${cls}`;
    };
    document.querySelectorAll('[tabindex]').forEach(el => {
        if (parseInt(el.getAttribute('tabindex'), 10) < 0) return;
        if (el.matches(nativeSel)) return;                       // platform handles it
        const types = globalThis.__a11yListenerTypes(el);
        if (!types.includes('click')) return;                    // not a control
        const role = el.getAttribute('role');
        const hasKey = types.some(t => t === 'keydown' || t === 'keyup' || t === 'keypress');
        const reasons = [];
        if (!role || !roles.includes(role)) reasons.push(`role=${role || 'none'}`);
        if (!hasKey) reasons.push('no key handler');
        if (reasons.length) out.push({ el: describe(el), reasons: reasons.join(', ') });
    });
    return out;
}

function collectNamed(node, out = []) {
    if (!node) return out;
    if (/^(button|checkbox|link|radio|switch|tab|menuitem|option|combobox|textbox|slider)$/i.test(node.role || '')) {
        out.push({ role: node.role, name: (node.name || '').trim() });
    }
    (node.children || []).forEach(c => collectNamed(c, out));
    return out;
}

async function run() {
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);
    console.log(`${colors.blue}♿ miniCycle Accessibility Semantics Tests${colors.reset}`);
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);

    let srv;
    try {
        srv = await startStaticServer(WEB_ROOT, PORT);
    } catch (e) {
        console.error(`${colors.red}❌ Could not start test server: ${e.message}${colors.reset}`);
        process.exit(1);
    }
    console.log(`${colors.gray}   server on ${srv.url} (web/)${colors.reset}`);

    const browser = await chromium.launch({ headless: true });
    // A dependency that never arrived does not throw: the app degrades on purpose
    // (ADR-006) and only logs. Collect those lines on every page; any one fails the run.
    const di = instrumentBrowser(browser);
    const context = await browser.newContext({ viewport: { width: 900, height: 950 } });
    await context.addInitScript(installListenerRecorder);
    await context.addInitScript(() => {
        if (navigator.serviceWorker) {
            navigator.serviceWorker.register = () => Promise.reject(new Error('SW off for a11y test'));
        }
    });
    const page = await context.newPage();
    const failures = [];

    const check = async (surface) => {
        const ops = await page.evaluate(
            ([sel, roles]) => findOperabilityViolations(sel, roles),
            [NATIVE_INTERACTIVE, INTERACTIVE_ROLES]
        );
        const snap = await page.accessibility.snapshot({ interestingOnly: false });
        const unnamed = collectNamed(snap).filter(x => !x.name);

        const ok = ops.length === 0 && unnamed.length === 0;
        if (ok) {
            console.log(`   ${colors.green}✅${colors.reset} ${surface}`);
        } else {
            console.log(`   ${colors.red}❌ ${surface}${colors.reset}`);
            ops.forEach(v => {
                const msg = `${surface}: ${v.el} is focusable with a click handler but ${v.reasons}`;
                console.log(`      ${colors.red}operability: ${v.el} — ${v.reasons}${colors.reset}`);
                failures.push(msg);
            });
            unnamed.forEach(v => {
                const msg = `${surface}: a ${v.role} has no accessible name`;
                console.log(`      ${colors.red}unnamed ${v.role}${colors.reset}`);
                failures.push(msg);
            });
        }
    };

    // Each surface: how to open it, and how to know it actually opened. A surface
    // that fails to open is reported as a FAILURE, never skipped — silent
    // no-coverage is how the whole To-Do flow rode green CI for days.
    const SURFACES = [
        { name: 'main menu',
          open: () => document.querySelector('.menu-button')?.click(),
          ready: () => document.getElementById('main-menu')?.classList.contains('visible'),
          close: () => document.querySelector('.menu-button')?.click() },
        { name: 'task options customizer',
          open: () => document.getElementById('open-task-options-customizer')?.click(),
          ready: () => document.getElementById('task-options-customizer-modal')?.open },
        { name: 'recurring panel',
          open: () => document.getElementById('open-recurring-panel')?.click(),
          ready: () => document.getElementById('recurring-panel-overlay')?.open
                    || document.getElementById('recurring-panel')?.open },
        { name: 'themes modal',
          open: () => document.getElementById('open-themes-panel')?.click(),
          ready: () => document.getElementById('themes-modal')?.open },
        { name: 'routine switcher',
          open: () => document.getElementById('open-mini-cycle')?.click(),
          ready: () => document.getElementById('routine-switcher-modal')?.open,
          // The Routine Actions row is display:none until a routine is selected,
          // so opening the modal alone audits a modal with its five icon-only
          // buttons still out of the tree. Select one, then REQUIRE the row to be
          // laid out — an unmet `reveals` fails the surface instead of quietly
          // auditing less than it claims to.
          prepare: () => document.querySelector('.mini-cycle-switch-item')?.click(),
          reveals: () => {
              const r = document.getElementById('switch-rename')?.getBoundingClientRect();
              return !!r && r.width > 0 && r.height > 0;
          } },
        { name: 'reminders modal',
          open: () => document.getElementById('open-reminders-modal')?.click(),
          ready: () => document.getElementById('reminders-modal')?.open },
        { name: 'settings modal',
          open: () => document.getElementById('open-settings')?.click(),
          ready: () => document.getElementById('settings-modal')?.open },
        // Added Aug 2026. This panel was NOT audited, and its absence let an
        // external review report "20 color inputs have no accessible names" —
        // false, they are all named via label[for], but nothing in CI could say
        // so either way. It is the most control-dense surface in the app, so it
        // is the last one that should have been missing.
        { name: 'personalization',
          open: () => document.getElementById('personalization-btn')?.click(),
          ready: () => document.getElementById('preferences-modal')?.open,
          // The colour inputs live inside collapsible sections that are closed
          // by default, so opening the modal alone audits a fraction of the
          // controls. Expand everything, then REQUIRE a colour input to be laid
          // out — an unmet `reveals` fails the surface rather than quietly
          // auditing less than it claims to (same pattern as routine switcher).
          prepare: () => document.querySelectorAll('#preferences-modal .collapsed')
                        .forEach(el => el.classList.remove('collapsed')),
          reveals: () => {
              const el = document.querySelector('#preferences-modal input[type="color"]');
              const r = el?.getBoundingClientRect();
              return !!r && r.width > 0 && r.height > 0;
          },
          close: () => document.getElementById('preferences-modal')?.close() },
        { name: 'stats panel',
          open: () => document.querySelector('#nav-dots [aria-controls="stats-panel"]')?.click(),
          ready: () => document.getElementById('stats-panel')?.classList.contains('show'),
          close: () => document.getElementById('nav-dot-task-view')?.click() }
    ];

    try {
        await page.goto(`${srv.url}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', { timeout: 25000 });
        const learn = await page.$('.first-run-btn[data-choice="learn"]');
        if (learn) { await learn.click(); await page.waitForTimeout(3000); }
        await page.addScriptTag({ content: `${findOperabilityViolations.toString()}` });

        await check('routine view');

        // Live regions that must stay quiet (Nov 2026 screen-reader audit). The
        // task list is rebuilt with replaceChildren() on every refresh: as a live
        // region it handed a screen reader the WHOLE list — and a recurring task
        // coming back was never named. The Help window re-spoke its status line
        // ("13 tasks remaining • ~11 KB") after nearly every action. The
        // notification popover is re-shown per notification, so VoiceOver never
        // spoke text arriving in it. All three speak through utils/announce.js.
        {
            const live = await page.evaluate(() => ['taskList', 'help-window', 'notification-container'].map(id => {
                const el = document.getElementById(id);
                if (!el) return `${id}: missing`;
                const politeness = el.getAttribute('aria-live');
                const role = el.getAttribute('role') || '';
                return (politeness && politeness !== 'off') || /^(status|alert|log)$/.test(role)
                    ? `${id} is a live region (aria-live="${politeness || ''}" role="${role}")` : null;
            }).filter(Boolean));
            if (live.length === 0) {
                console.log(`   ${colors.green}✅${colors.reset} task list, Help window and notification container are not live regions`);
            } else {
                live.forEach(msg => { console.log(`   ${colors.red}❌ ${msg}${colors.reset}`); failures.push(msg); });
            }
        }

        // Keyboard priority toggle (Nov 2026). The level picker it opens sat ~40
        // tab stops away and closed in 8 s, so a keyboard user could not reach
        // the choice it asked for. Toggled with Enter, focus now lands on the
        // current level; Escape hands it back to the row's priority button
        // (re-shown first: the row hides its buttons on focusout).
        {
            const fail = (msg) => { console.log(`   ${colors.red}❌ keyboard priority picker: ${msg}${colors.reset}`); failures.push(`keyboard priority picker: ${msg}`); };
            await page.waitForTimeout(2500);   // boot-time focus restoration settles
            // Pointer off the list first. This check used to pass only because
            // the click on "Show How Cycles Work" left the mouse over a task row,
            // whose :hover had already shown its buttons; when the startup screen
            // was redesigned (Dec 2026) that button moved, and so did the mouse.
            await page.mouse.move(1, 1);
            const shown = await page.evaluate(() => {
                document.querySelectorAll('#notification-container .notification').forEach(n => n.remove());
                const btn = document.querySelector('#taskList li .priority-btn');
                if (!btn) return 'no priority button in the routine';
                btn.closest('li').querySelector('.task-options')?.classList.add('task-options-visible');
                return 'ok';
            });
            // .task-options transitions `visibility`, so for the first frame after
            // the class lands the button is still hidden and focus() is refused.
            if (shown === 'ok') {
                await page.waitForFunction(() => {
                    const btn = document.querySelector('#taskList li .priority-btn');
                    return !!btn && getComputedStyle(btn).visibility === 'visible';
                }, null, { timeout: 3000 }).catch(() => {});
            }
            const ready = shown !== 'ok' ? shown : await page.evaluate(() => {
                const btn = document.querySelector('#taskList li .priority-btn');
                btn.tabIndex = 0;
                btn.focus();
                return document.activeElement === btn ? 'ok' : 'could not focus the priority button';
            });
            if (ready !== 'ok') fail(ready);
            else {
                await page.keyboard.press('Enter');
                await page.waitForTimeout(400);
                const inPicker = await page.evaluate(() => {
                    const a = document.activeElement;
                    return !!a?.closest('#notification-container .priority-color-picker') && a.getAttribute('aria-checked') === 'true';
                });
                if (!inPicker) fail('Enter on the priority button did not put focus on the current level');
                else {
                    await page.keyboard.press('Escape');
                    await page.waitForTimeout(600);
                    const back = await page.evaluate(() => document.activeElement?.matches?.('#taskList li .priority-btn') === true);
                    if (!back) fail('Escape did not return focus to the priority button');
                    else console.log(`   ${colors.green}✅${colors.reset} keyboard priority toggle: focus on the current level, Escape returns it`);
                }
            }
            // Close any toast left open so it does not cover the surfaces below.
            await page.evaluate(() => document.querySelector('#notification-container .notification')?.remove());
        }

        // Add Tasks focuses the bar it reveals INSIDE the click (Nov 2026 QA
        // report): iOS only opens the keyboard for a focus() made within the
        // user's gesture, and the old frame-later focus missed it there.
        {
            const r = await page.evaluate(() => {
                const toggle = document.getElementById('toggle-task-input-btn');
                const row = document.getElementById('task-input-row');
                if (!toggle || !row) return 'no Add Tasks toggle';
                if (!row.classList.contains('hidden')) document.getElementById('hide-task-input-btn').click();   // start from hidden (the × hides it)
                toggle.click();
                if (document.activeElement?.id !== 'taskInput') return `focus after the click was on ${document.activeElement?.id || document.activeElement?.tagName}`;
                // Pressed again with the bar up: in Home View it stays and the
                // cursor goes back to it; Focus View's ⋯ item is still a switch.
                document.activeElement.blur();
                toggle.click();
                if (document.body.classList.contains('focus-mode')) {
                    if (!row.classList.contains('hidden')) return 'pressed again in Focus View, the bar stayed';
                    toggle.click();   // leave it showing, as it was
                    return 'ok';
                }
                if (row.classList.contains('hidden')) return 'pressed again, Add Tasks hid the bar';
                return document.activeElement?.id === 'taskInput' ? 'ok' : `pressed again, focus was on ${document.activeElement?.id || document.activeElement?.tagName}`;
            });
            if (r === 'ok') console.log(`   ${colors.green}✅${colors.reset} Add Tasks focuses the task input within the click`);
            else { console.log(`   ${colors.red}❌ Add Tasks: ${r}${colors.reset}`); failures.push(`Add Tasks focus: ${r}`); }
            await page.evaluate(() => document.activeElement?.blur?.());
        }

        // Shortcut keys show in the controls' tooltips (Nov 2026), worded for
        // the platform — Alt/Ctrl, or Option/Cmd on Apple devices.
        {
            const t = await page.evaluate(() => ({
                routines: document.getElementById('routine-switcher-btn')?.title || '',
                undo: document.getElementById('undo-btn')?.title || ''
            }));
            const ok = /\((Alt|Option)\+Shift\+O\)$/.test(t.routines) && /\((Ctrl|Cmd)\+Z\)$/.test(t.undo);
            if (ok) console.log(`   ${colors.green}✅${colors.reset} tooltips name their shortcut keys (${t.routines} · ${t.undo})`);
            else { console.log(`   ${colors.red}❌ shortcut keys missing from tooltips: ${JSON.stringify(t)}${colors.reset}`); failures.push(`shortcut tooltips: ${JSON.stringify(t)}`); }
        }

        for (const surface of SURFACES) {
            // Menus need the menu open first; modals are reached from it.
            const needsMenu = !['main menu', 'task options customizer', 'stats panel'].includes(surface.name);
            if (needsMenu) {
                await page.evaluate(() => {
                    const m = document.getElementById('main-menu');
                    if (!m?.classList.contains('visible')) document.querySelector('.menu-button')?.click();
                });
                await page.waitForTimeout(700);
                await page.evaluate(() => document.querySelectorAll('.menu-section.collapsed')
                    .forEach(sec => sec.classList.remove('collapsed')));
            }
            await page.evaluate(surface.open);
            await page.waitForTimeout(1600);
            const opened = await page.evaluate(surface.ready);
            if (!opened) {
                console.log(`   ${colors.red}❌ ${surface.name} — could not open${colors.reset}`);
                failures.push(`${surface.name}: could not be opened, so it was NOT audited`);
                await page.keyboard.press('Escape');
                await page.waitForTimeout(600);
                continue;
            }
            if (surface.prepare) {
                await page.evaluate(surface.prepare);
                await page.waitForTimeout(900);
            }
            if (surface.reveals && !(await page.evaluate(surface.reveals))) {
                console.log(`   ${colors.red}❌ ${surface.name} — prepare() did not reveal its content${colors.reset}`);
                failures.push(`${surface.name}: prepare() ran but the content it should reveal is still not laid out, `
                    + `so the audit would have skipped it`);
                await page.keyboard.press('Escape');
                await page.waitForTimeout(600);
                continue;
            }
            await page.addScriptTag({ content: `${findOperabilityViolations.toString()}` });
            await check(surface.name);
            if (surface.close) await page.evaluate(surface.close);
            else await page.keyboard.press('Escape');
            await page.waitForTimeout(800);
        }

        // History needs cleared-task content, so it runs last with its own setup.
        await page.evaluate(() => {
            const cb = document.getElementById('deleteCheckedTasks');
            if (cb && !cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); }
        });
        await page.waitForTimeout(1200);
        await page.evaluate(() => document.querySelectorAll('#taskList .task input[type="checkbox"]')
            .forEach(cb => { if (!cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); } }));
        await page.waitForTimeout(3500);

        await page.evaluate(() => document.getElementById('history-btn')?.click());
        await page.waitForTimeout(1500);
        await page.addScriptTag({ content: `${findOperabilityViolations.toString()}` });
        await check('history modal — events tab');

        await page.evaluate(() => document.querySelector('.history-tab[data-tab="cleared"]')?.click());
        await page.waitForTimeout(1200);
        await check('history modal — cleared tasks tab');

        await page.evaluate(() => document.querySelector('.history-action-btn')?.click());
        await page.waitForTimeout(1200);
        await check('history modal — recreate mode');

        // ── C. Context changes reach the live region ────────────────────────
        // Naming and operability say nothing about whether a screen reader is
        // TOLD when something changes. A Sep 2026 audit found routine create,
        // switch and rename were all completely silent: each replaces the title
        // and the whole task list, and the title is a contenteditable whose
        // aria-label names the FIELD ("Routine name"), never the value. No gate
        // could see it, because no gate looked at #live-region.
        //
        // Each case asserts the ANNOUNCEMENT and the EFFECT. Without the effect
        // check, a flow that silently failed to run would look identical to a
        // flow that ran and announced nothing — and would pass.
        await page.keyboard.press('Escape');
        await page.waitForTimeout(800);
        await page.evaluate(() => {
            window.__ann = [];
            const lr = document.getElementById('live-region');
            if (lr) new MutationObserver(() => {
                const t = lr.textContent.trim();
                if (t) window.__ann.push(t);
            }).observe(lr, { childList: true, characterData: true, subtree: true });
        });
        const announced = () => page.evaluate(() => {
            const a = window.__ann.slice(); window.__ann.length = 0; return a;
        });
        const titleNow = () => page.evaluate(
            () => document.getElementById('mini-cycle-title')?.textContent.trim() || '');

        const announceCase = async (name, act, expectFragment) => {
            await announced();                       // drain
            const before = await titleNow();
            await act();
            const heard = await announced();
            const after = await titleNow();
            if (before === after) {
                console.log(`   ${colors.red}❌ ${name} — no effect${colors.reset}`);
                failures.push(`${name}: the routine title did not change, so this case did not exercise the flow`);
                return;
            }
            const hit = heard.some(t => t.toLowerCase().includes(expectFragment));
            if (!hit) {
                console.log(`   ${colors.red}❌ ${name} — silent${colors.reset}`);
                failures.push(`${name}: title changed "${before}" -> "${after}" but #live-region said `
                    + `${heard.length ? JSON.stringify(heard) : 'NOTHING'} — a screen reader is not told the context changed`);
            } else {
                console.log(`   ${colors.green}✅ ${name} announced${colors.reset}`);
            }
        };

        await announceCase('routine created', async () => {
            await page.evaluate(() => document.getElementById('quick-actions-btn')?.click());
            await page.waitForTimeout(600);
            await page.evaluate(() => document.getElementById('create-routine-btn')?.click());
            await page.waitForTimeout(1200);
            await page.evaluate(() => {
                const d = [...document.querySelectorAll('dialog.miniCycle-prompt-dialog')].pop();
                const i = d?.querySelector('#sample-creation-input') || d?.querySelector('input');
                if (!i) return;
                i.value = 'A11y Probe Routine';
                i.dispatchEvent(new Event('input', { bubbles: true }));
                d.querySelector('.miniCycle-btn-confirm')?.click();
            });
            await page.waitForTimeout(2500);
        }, 'routine created');

        // ── D. Toggle buttons expose their STATE ───────────────────────────
        // A <button> with an accessible name passes both checks above, so a
        // toggle that never says whether it is on or off sails through: name
        // and role present, VALUE missing (WCAG 4.1.2). The quick dark-mode
        // button had exactly that — its only state cue was the emoji, which is
        // decorative AND overridden by its own aria-label, so it announced
        // identically in both states.
        const darkState = () => page.evaluate(() => {
            const q = document.getElementById('quick-dark-toggle');
            return q ? { pressed: q.getAttribute('aria-pressed'),
                         dark: document.body.classList.contains('dark-mode') } : null;
        });
        const d0 = await darkState();
        if (!d0) {
            failures.push('quick dark toggle: #quick-dark-toggle not found, so its state was NOT audited');
        } else if (d0.pressed === null) {
            console.log(`   ${colors.red}❌ dark toggle — no aria-pressed${colors.reset}`);
            failures.push('quick dark toggle: no aria-pressed, so a screen reader cannot tell whether '
                + 'dark mode is on — the emoji is its only state cue and aria-label overrides it');
        } else {
            await page.evaluate(() => document.getElementById('quick-dark-toggle')?.click());
            await page.waitForTimeout(1500);
            const d1 = await darkState();
            if (String(d1.dark) !== d1.pressed) {
                console.log(`   ${colors.red}❌ dark toggle — aria-pressed out of sync${colors.reset}`);
                failures.push(`quick dark toggle: aria-pressed="${d1.pressed}" but body dark-mode is ${d1.dark}`);
            } else if (d1.pressed === d0.pressed) {
                console.log(`   ${colors.red}❌ dark toggle — aria-pressed did not change${colors.reset}`);
                failures.push(`quick dark toggle: aria-pressed stayed "${d0.pressed}" across a toggle`);
            } else {
                console.log(`   ${colors.green}✅ dark toggle exposes and updates aria-pressed${colors.reset}`);
            }
            await page.evaluate(() => document.getElementById('quick-dark-toggle')?.click());
            await page.waitForTimeout(1200);
        }

        await announceCase('routine renamed', async () => {
            await page.evaluate(() => {
                const t = document.getElementById('mini-cycle-title');
                t.textContent = 'A11y Renamed Routine';
                t.dispatchEvent(new Event('input', { bubbles: true }));
                t.dispatchEvent(new Event('blur', { bubbles: true }));
            });
            await page.waitForTimeout(2000);
        }, 'renamed');

        // ── E. The task-options trigger must announce the menu's REAL state ──
        // aria-expanded on the three-dots button used to be maintained at the
        // CALL SITES rather than by the function that owns visibility, so only
        // the click path kept it right. Every other route desynced, in both
        // directions (reported Oct 2026: "the controls can disappear while their
        // trigger still reports itself as expanded").
        //
        // This asserts the INVARIANT — aria-expanded matches whether the menu is
        // actually on screen — rather than any one route, deliberately: two of
        // the routes bypass TaskOptionsVisibilityController entirely (Escape in
        // taskButtons.js and _restoreActiveTaskOptions in taskRenderer.js, neither
        // of which has the controller injected) and hand-mirror its writes. Only
        // an end-state check covers a path that does not exist yet.
        //
        // Requires three-dots mode — in hover mode the button is never built, so
        // there is no trigger to audit. If the setting cannot be turned on, that
        // is reported rather than silently skipped.
        await page.keyboard.press('Escape');
        await page.waitForTimeout(600);

        // Three-dots mode has to be ON for a trigger to exist at all, and it
        // cannot be switched on from the Settings toggle here: setupThreeDotsToggle()
        // latches its idempotency flag BEFORE its `if (!settings) return`, so on a
        // first-run boot (state deliberately not ready — see CLAUDE.md "core-ready
        // does not mean state-ready") the handler is never attached and can never be
        // retried. Measured Oct 2026: the checkbox flips, settings.showThreeDots
        // stays false, no trigger is ever built. Filed separately; this section
        // routes around it by seeding the setting BEFORE boot, in its own context,
        // so the main audit above is untouched.
        const ariaCtx = await browser.newContext();
        await ariaCtx.addInitScript(() => {
            const r = {
                id: 'a11y', title: 'Aria Probe', tasks: [
                    { id: 'a1', text: 'one', completed: false },
                    { id: 'a2', text: 'two', completed: false },
                    { id: 'a3', text: 'three', completed: false }
                ],
                cycleCount: 0, recurringTemplates: {},
                history: { events: [], maxEvents: 100 },
                clearedTasks: { entries: [], totalCleared: 0, autoPruneEnabled: false }
            };
            try {
                localStorage.setItem('miniCycleData', JSON.stringify({
                    schemaVersion: '2.6',
                    metadata: { schemaVersion: '2.6', createdAt: Date.now(), lastModified: Date.now() },
                    settings: { onboardingCompleted: true, showThreeDots: true },
                    appState: { activeRoutineId: 'a11y' },
                    data: { routine: { a11y: r } },
                    userProgress: { cyclesCompleted: 0 }
                }));
            } catch (e) { /* storage unavailable — the guard below reports it unaudited */ }
        });
        const ariaPage = await ariaCtx.newPage();
        await ariaPage.goto(`${srv.url}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await ariaPage.waitForTimeout(6000);
        const threeDotsOn = await ariaPage.evaluate(
            () => document.querySelectorAll('#taskList .task .three-dots-btn').length > 0);

        const probe = () => ariaPage.evaluate(() => {
            const rows = [...document.querySelectorAll('#taskList .task')];
            return rows.map(t => {
                const trig = t.querySelector('.three-dots-btn');
                const opts = t.querySelector('.task-options');
                if (!trig || !opts) return null;
                const visible = opts.classList.contains('task-options-visible')
                    && !opts.classList.contains('task-options-force-hidden');
                return { expanded: trig.getAttribute('aria-expanded'), visible };
            }).filter(Boolean);
        });

        const firstRow = (rows) => rows[0] || null;
        const mismatches = (rows) => rows.filter(r => String(r.visible) !== r.expanded);

        const baseline = await probe();
        if (!threeDotsOn || baseline.length === 0) {
            failures.push('task-options trigger: no .three-dots-btn rendered, so aria-expanded was NOT audited');
        } else {
            // EFFECT CHECKS ARE MANDATORY HERE. aria-expanded and visibility are
            // consistent when BOTH are false, so a step that silently did nothing
            // looks identical to a step that worked — the same trap the
            // announceCase helper above warns about. Measured: without the
            // expectVisible assertion this whole section passed against the
            // unfixed code, because a mis-sequenced Escape left the menu open and
            // the later focusout then had nothing to hide.
            const openMenu = async () => {
                await ariaPage.evaluate(() => document.querySelector('#taskList .task .three-dots-btn')?.click());
                await ariaPage.waitForTimeout(900);
            };
            const ariaCase = async (label, expectVisible) => {
                const rows = await probe();
                const first = firstRow(rows);
                if (!first) {
                    failures.push(`task-options trigger (${label}): no task row to audit`);
                    return;
                }
                if (first.visible !== expectVisible) {
                    console.log(`   ${colors.red}❌ task-options aria-expanded — ${label} (no effect)${colors.reset}`);
                    failures.push(`task-options trigger (${label}): expected the menu to be `
                        + `${expectVisible ? 'OPEN' : 'CLOSED'} but it was not, so this case did not exercise the `
                        + `aria sync at all — fix the step, do not trust the pass`);
                    return;
                }
                const bad = mismatches(rows);
                if (bad.length) {
                    console.log(`   ${colors.red}❌ task-options aria-expanded — ${label}${colors.reset}`);
                    failures.push(`task-options trigger (${label}): aria-expanded disagrees with the menu on screen in `
                        + `${bad.length}/${rows.length} task(s) — ${JSON.stringify(bad.slice(0, 3))}. A screen reader is told `
                        + `the menu is ${bad[0].expanded === 'true' ? 'OPEN while it is gone' : 'CLOSED while it is on screen'}.`);
                } else {
                    console.log(`   ${colors.green}✅ task-options aria-expanded correct — ${label}${colors.reset}`);
                }
            };

            // aria-controls names WHAT the trigger expands. Audited here because
            // this is the only place both halves exist: taskDOM sets the attribute,
            // taskButtons sets the matching id on the options row, and a rename in
            // either one alone leaves it dangling at nothing.
            const controls = await ariaPage.evaluate(() => {
                const t = document.querySelector('#taskList .task');
                const trig = t?.querySelector('.three-dots-btn');
                const ac = trig?.getAttribute('aria-controls') || null;
                const target = ac ? document.getElementById(ac) : null;
                return { ac, resolves: !!target, isOptionsRow: !!target && target === t.querySelector('.task-options') };
            });
            if (!controls.ac) {
                console.log(`   ${colors.red}❌ task-options trigger — no aria-controls${colors.reset}`);
                failures.push('task-options trigger: no aria-controls, so aria-expanded announces a state '
                    + 'without naming what is in it');
            } else if (!controls.resolves || !controls.isOptionsRow) {
                console.log(`   ${colors.red}❌ task-options trigger — aria-controls dangles${colors.reset}`);
                failures.push(`task-options trigger: aria-controls="${controls.ac}" does not resolve to the task's `
                    + `.task-options row (resolves=${controls.resolves}) — the id scheme changed on one side only`);
            } else {
                console.log(`   ${colors.green}✅ aria-controls names the options row (${controls.ac})${colors.reset}`);
            }

            await ariaCase('initial render (all collapsed)', false);

            await openMenu();
            await ariaCase('opened via the three-dots button', true);

            // THE REPORTED CASE: focus leaves the task, the controller hides the
            // menu, and before Oct 2026 the trigger kept announcing expanded="true".
            // Verified to FAIL against the unfixed source: {"expanded":"true","visible":false}.
            await ariaPage.evaluate(() => document.querySelector('#taskList .task')
                ?.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
            await ariaPage.waitForTimeout(900);
            await ariaCase('focus left the task (focusout hid the menu)', false);

            await openMenu();
            await ariaCase('reopened after a focusout close', true);

            // A re-render while the menu is open must not strand the announcement.
            await ariaPage.evaluate(() => {
                const boxes = [...document.querySelectorAll('#taskList .task input[type="checkbox"]')];
                const other = boxes[boxes.length - 1];
                if (other && !other.checked) { other.checked = true; other.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            await ariaPage.waitForTimeout(1800);
            await ariaCase('another task completed while the menu was open', true);
        }
        await ariaCtx.close();
    } catch (e) {
        console.log(`   ${colors.red}❌ harness error: ${e.message}${colors.reset}`);
        failures.push(`harness error: ${e.message}`);
    } finally {
        await browser.close();
        await srv.close?.();
    }
    failures.push(...di.failures());

    console.log(`\n${colors.blue}${'='.repeat(64)}${colors.reset}`);
    if (failures.length) {
        console.log(`${colors.red}⚠️  ${failures.length} accessibility violation(s):${colors.reset}`);
        failures.forEach(f => console.log(`   ${colors.red}• ${f}${colors.reset}`));
        console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);
        process.exit(1);
    }
    console.log(`${colors.green}🎉 Every audited surface exposes operable, named controls.${colors.reset}`);
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);
    process.exit(0);
}

run();
