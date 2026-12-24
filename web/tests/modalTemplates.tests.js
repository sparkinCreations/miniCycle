/**
 * ModalTemplates Tests
 * Tests for modules/boot/modalTemplates.js
 */
import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runModalTemplatesTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/boot/modalTemplates.js?v=${cacheBuster}`);
    const { DEFAULT_LABELS, LENS_SENSITIVE_KEYS } = await import(`../modules/labels/defaultLabels.js?v=${cacheBuster}`);
    const { getLabel, setLabelResolverDependencies } = await import(`../modules/labels/labelResolver.js?v=${cacheBuster}`);
    // No theme: the markup's fallback text is the app's own wording.
    setLabelResolverDependencies({ getActiveLens: null, getRoutineLens: null }, { replace: true });

    const getDefaultLabel = (key) => {
        const [cat, name] = key.split('.');
        return DEFAULT_LABELS?.[cat]?.[name];
    };

    resultsDiv.innerHTML = '<h2>ModalTemplates Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('Module loads without error', () => {
        if (!mod) throw new Error('Module is falsy');
    });

    await test('RECURRING_PANEL_HTML is a non-empty string', () => {
        if (typeof mod.RECURRING_PANEL_HTML !== 'string') {
            throw new Error(`Expected string, got ${typeof mod.RECURRING_PANEL_HTML}`);
        }
        if (mod.RECURRING_PANEL_HTML.length === 0) {
            throw new Error('RECURRING_PANEL_HTML is empty');
        }
    });

    await test('PREFERENCES_MODAL_HTML is a non-empty string', () => {
        if (typeof mod.PREFERENCES_MODAL_HTML !== 'string') {
            throw new Error(`Expected string, got ${typeof mod.PREFERENCES_MODAL_HTML}`);
        }
        if (mod.PREFERENCES_MODAL_HTML.length === 0) {
            throw new Error('PREFERENCES_MODAL_HTML is empty');
        }
    });

    await test('SETTINGS_MODAL_HTML is a non-empty string', () => {
        if (typeof mod.SETTINGS_MODAL_HTML !== 'string') {
            throw new Error(`Expected string, got ${typeof mod.SETTINGS_MODAL_HTML}`);
        }
        if (mod.SETTINGS_MODAL_HTML.length === 0) {
            throw new Error('SETTINGS_MODAL_HTML is empty');
        }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🏷️ data-label-key lens sweep (July 2026 audit M2)</h4>';

    // Parse tagged elements out of all three injected templates. The vocab-lens
    // sweep in themeManager._refreshLiveLensLabels() does el.textContent =
    // getLabel(el.dataset.labelKey), so every tag must satisfy the invariants below
    // or it will either silently do nothing or clobber wrong content.
    const allHtml = mod.RECURRING_PANEL_HTML + mod.PREFERENCES_MODAL_HTML + mod.SETTINGS_MODAL_HTML;
    const doc = new DOMParser().parseFromString(`<div>${allHtml}</div>`, 'text/html');
    const tagged = [...doc.querySelectorAll('[data-label-key]')];

    await test('at least one element is tagged (fix present)', () => {
        if (tagged.length === 0) throw new Error('No data-label-key elements — M2 fix missing');
    });

    await test('every data-label-key resolves to a real DEFAULT_LABELS entry', () => {
        const bad = tagged.map(el => el.dataset.labelKey).filter(k => getDefaultLabel(k) === undefined);
        if (bad.length) throw new Error(`Unknown label keys tagged: ${bad.join(', ')}`);
    });

    await test('every data-label-key is lens-sensitive (sweeping a non-lens key is pointless)', () => {
        const notLens = tagged.map(el => el.dataset.labelKey).filter(k => !LENS_SENSITIVE_KEYS.has(k));
        if (notLens.length) throw new Error(`Non-lens keys tagged (won't ever change, drop the tag): ${notLens.join(', ')}`);
    });

    await test('tagged text matches the default label (no interpolation/count baked in)', () => {
        // The sweep overwrites textContent wholesale — if the baked text differs from
        // the pure default label, the element has interpolation/pluralization and must
        // NOT carry the tag (the sweep would drop the dynamic part).
        // Compared with what getLabel() resolves with no theme and no caller vars:
        // since Dec 2026 a label may name the theme's nouns ({taskWord}, {aTask}),
        // which getLabel fills itself, and a { touch, pointer } label resolves to
        // one side. A caller var cannot resolve to the baked text here ({name}
        // stays "{name}", {count} reads "undefined"), so a tag on interpolated
        // text is still caught.
        const pure = (key) => getLabel(key);
        const mismatched = tagged
            .filter(el => el.textContent.trim() !== String(pure(el.dataset.labelKey)).trim())
            .map(el => `${el.dataset.labelKey}: "${el.textContent.trim()}" ≠ "${pure(el.dataset.labelKey)}"`);
        if (mismatched.length) throw new Error(`Tagged element text is not a pure label: ${mismatched.join(' | ')}`);
    });

    await test('elements with sibling icons wrap the label in a child span (icon-preservation)', () => {
        // A tagged element whose PARENT is a <button> must be an inner span, not the
        // button itself — otherwise the sweep's textContent wipe removes the icon.
        // Assert the two icon buttons keep their <i>/<span class="icon"> sibling.
        for (const id of ['backup-mini-cycles', 'restore-mini-cycles']) {
            const btn = doc.getElementById(id);
            if (!btn) throw new Error(`${id} not found in template`);
            if (btn.hasAttribute('data-label-key')) {
                throw new Error(`${id} is tagged directly — sweep would wipe its icon; wrap the text in a span instead`);
            }
            if (!btn.querySelector('[data-label-key]')) throw new Error(`${id} label span not tagged`);
            if (!btn.querySelector('.icon svg')) throw new Error(`${id} lost its icon element`);
        }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ Settings consistency (Dec 2026 audit)</h4>';

    const settingsDoc = new DOMParser().parseFromString(`<div>${mod.SETTINGS_MODAL_HTML}</div>`, 'text/html');

    await test('every Settings button draws its icon from the registry (no Font Awesome tags)', () => {
        // The <i class="fas fa-…"> tags were swapped for SVGs after load, and a name
        // missing from that swap map drew nothing with no error: Delete the Copy had
        // no icon (fa-trash-alt) until Dec 2026.
        const faTags = settingsDoc.querySelectorAll('i.fas, i.far, i.fab, i.fa');
        if (faTags.length) throw new Error(`${faTags.length} Font Awesome tag(s) left in Settings`);
        const buttons = [...settingsDoc.querySelectorAll('.settings-btn')];
        if (buttons.length < 15) throw new Error(`expected the Settings buttons, found ${buttons.length}`);
        const blank = buttons.filter(b => !b.querySelector('.icon[aria-hidden="true"] svg')).map(b => b.id);
        if (blank.length) throw new Error(`no icon drawn on: ${blank.join(', ')}`);
    });

    await test('every Settings control says what it does: a description it points to (Dec 2026: Advanced, Data and Font Size had none)', () => {
        // The pre-update copy's buttons share the note above them; the Close bar needs none.
        const exempt = new Set(['close-settings']);
        const controls = [...settingsDoc.querySelectorAll('.settings-section-content input[type="checkbox"], .settings-section-content select, .settings-section-content > button, .settings-section-content fieldset')]
            .filter((el) => !exempt.has(el.id) && !el.closest('[hidden]'));
        if (controls.length < 25) throw new Error(`expected the Settings controls, found ${controls.length}`);
        const missing = controls.filter((el) => {
            const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
            return !ids.some((id) => (settingsDoc.getElementById(id)?.textContent || '').trim().length > 10);
        }).map((el) => el.id || el.name || el.tagName);
        if (missing.length) throw new Error(`no description: ${missing.join(', ')}`);
    });

    await test('the two new-routine Add Task bar switches: Home View off and Focus View on as markup defaults', async () => {
        const { DOM_IDS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const home = settingsDoc.getElementById(DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_HOME);
        const focus = settingsDoc.getElementById(DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_FOCUS);
        if (!home || !focus) throw new Error('a switch is missing');
        if (home.hasAttribute('checked') || !focus.hasAttribute('checked')) throw new Error('defaults are Home off, Focus on');
    });

    await test('Settings buttons that destroy something for good are btn-danger', async () => {
        const { DOM_IDS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const destructive = ['factory-reset', 'reset-achievement-progress', 'clear-undo-history', DOM_IDS.PRE_MIGRATION_DELETE];
        const wrong = destructive.filter(id => !settingsDoc.getElementById(id)?.classList.contains('btn-danger'));
        if (wrong.length) throw new Error(`not red: ${wrong.join(', ')}`);
    });

    await test('a switch shown in two windows has one name in both', () => {
        const prefsDoc = new DOMParser().parseFromString(`<div>${mod.PREFERENCES_MODAL_HTML}</div>`, 'text/html');
        const textOf = (d, sel) => d.querySelector(sel)?.textContent.trim();
        const settingsText = (id) => settingsDoc.getElementById(id)?.closest('.settings-option')?.querySelector('.settings-option-text > span')?.textContent.trim();
        const pairs = [
            ['Help Window', settingsText('settings-toggle-help-window'), textOf(prefsDoc, 'label[for="toggle-help-window"]')],
            ['Quick Actions', settingsText('settings-toggle-quick-actions'), textOf(prefsDoc, 'label[for="toggle-quick-actions"]')],
            ['Move Task Arrows', settingsText('toggle-move-arrows'), getLabel('taskOptions.moveArrowsLabel')],
            ['Three Dots Menu', settingsText('toggle-three-dots'), getLabel('taskOptions.threeDotsLabel')]
        ];
        const differ = pairs.filter(([, a, b]) => !a || a !== b).map(([n, a, b]) => `${n}: "${a}" vs "${b}"`);
        if (differ.length) throw new Error(differ.join(' | '));
    });

    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }
    return { passed: passed.count, total: total.count };
}
