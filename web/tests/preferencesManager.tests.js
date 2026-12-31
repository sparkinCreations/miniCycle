/**
 * PreferencesManager Tests
 * Tests for modules/ui/preferencesManager.js
 */

import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runPreferencesManagerTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/ui/preferencesManager.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>PreferencesManager Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    // =========================================================
    // 🔌 setupEventListeners wiring snapshot — WRITTEN BEFORE THE REFACTOR
    // =========================================================
    // setupEventListeners is 459 lines, ~23% of this file, and had ZERO test
    // references. It is being broken into per-concern private methods; that is
    // pure code MOTION, so the invariant that matters is simple and total: the
    // same set of (element, event) pairs must still be wired afterwards.
    //
    // This records the whole wiring map rather than asserting a handful of
    // elements, because the failure mode of moving 459 lines is not a crash — it
    // is one block quietly not running, leaving a control that silently does
    // nothing. A count plus a full pair list catches exactly that.

    /** Every id/selector the method wires, so the fixture DOM is complete. */
    const PREF_WIRED_IDS = [
        'open-preferences', 'personalization-btn', 'close-preferences-btn',
        'preferences-open-themes', 'pref-pattern-color', 'pref-pattern-opacity',
        'toggle-checkbox-fill', 'toggle-checkbox-incomplete', 'toggle-bg-pattern',
        'toggle-solid-list-bg', 'toggle-solid-stats-bg', 'toggle-bg-image-visible',
        'toggle-help-window', 'toggle-quick-actions', 'pref-toast-select',
        'toggle-completion-animation', 'toggle-completion-toast', 'preferences-reset-all',
        'pref-save-preset', 'pref-import-preset', 'preferences-undo',
        'bg-image-upload', 'bg-image-upload-btn', 'bg-image-remove-btn', 'bg-image-mode',
        'pref-plugin-settings-layout'
    ];

    function prefFixture() {
        const host = document.createElement('div');
        host.id = 'pref-wiring-fixture';
        host.innerHTML = PREF_WIRED_IDS.map(id =>
            `<input type="checkbox" id="${id}">`).join('')
            + '<div class="preferences-modal-content"></div>'
            + '<div class="preferences-section"><div class="preferences-section-header"></div></div>'
            + '<button class="quick-preset-btn"></button><button class="preferences-reset-btn"></button>';
        document.body.appendChild(host);
        return host;
    }

    /** Wire the manager with a spying safeAddEventListener and return the map. */
    function captureWiring() {
        const wired = [];
        mod.setPreferencesManagerDependencies({
            AppState: { get: () => ({ settings: {} }), update: () => {}, isReady: () => true },
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            safeAddEventListener: (el, event) => {
                wired.push(`${el?.id || el?.className || el?.nodeName || '?'}:${event}`);
            },
            showNotification: () => {}
        });
        const instance = new mod.PreferencesManager();
        instance.setupEventListeners();
        return wired;
    }

    await test('setupEventListeners wires a substantial, stable set of controls', async () => {
        const host = prefFixture();
        try {
            const wired = captureWiring();
            // Guards the whole point: if a moved block stops running, this drops.
            if (wired.length < 20) {
                throw new Error(`only ${wired.length} listener(s) wired — a block is not running: ${wired.join(', ')}`);
            }
        } finally { host.remove(); }
    });

    await test('setupEventListeners wires every toggle, input and action control', async () => {
        // Named explicitly so a silently-skipped section names itself in the failure.
        const host = prefFixture();
        try {
            const wired = captureWiring().join(' ');
            const expected = [
                'open-preferences', 'close-preferences-btn', 'preferences-open-themes',
                'pref-pattern-color', 'pref-pattern-opacity',
                'toggle-checkbox-fill', 'toggle-checkbox-incomplete', 'toggle-bg-pattern',
                'toggle-solid-list-bg', 'toggle-solid-stats-bg', 'toggle-bg-image-visible',
                'toggle-help-window', 'toggle-quick-actions',
                'pref-toast-select', 'toggle-completion-animation', 'toggle-completion-toast',
                'preferences-reset-all', 'pref-save-preset', 'pref-import-preset', 'preferences-undo',
                'pref-plugin-settings-layout'
            ];
            const missing = expected.filter(id => !wired.includes(id));
            if (missing.length) throw new Error(`not wired: ${missing.join(', ')}`);
        } finally { host.remove(); }
    });

    await test('setupEventListeners is idempotent in the wiring it reports', async () => {
        // Two runs on the same DOM must produce the same map; a refactor that made
        // one section conditional on first-run state would show up here.
        const host = prefFixture();
        try {
            const a = captureWiring().sort().join('|');
            const b = captureWiring().sort().join('|');
            if (a !== b) throw new Error('the wiring map changed between two identical runs');
        } finally { host.remove(); }
    });

    await test('personalization button: a long press shows its label on touch and does not open the modal', async () => {
        const { UI_TIMEOUTS, DOM_CLASSES } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const { resetLongPressHints } = await import(`../modules/utils/longPressHint.js?v=${cacheBuster}`);
        const host = prefFixture();
        const btn = document.getElementById('personalization-btn');
        btn.title = 'Personalize colors'; btn.setAttribute('aria-label', 'Personalization');
        mod.setPreferencesManagerDependencies({
            AppState: { get: () => ({ settings: {} }), update: () => {}, isReady: () => true },
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            showNotification: () => {}
        });
        const instance = new mod.PreferencesManager();
        let opened = 0; instance.openModal = () => { opened++; };
        try {
            instance.setupEventListeners();
            btn.dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true }));
            await new Promise(r => setTimeout(r, UI_TIMEOUTS.LONG_PRESS_HINT + 120));
            btn.dispatchEvent(new Event('touchend', { bubbles: true, cancelable: true }));
            btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            const hint = document.getElementById('long-press-hint');
            const { getLabel } = await import('../modules/labels/labelResolver.js');
            const want = getLabel('nav.personalizationHint');
            if (!hint || !hint.classList.contains(DOM_CLASSES.VISIBLE) || hint.textContent !== want) throw new Error(`a long press must show "${want}", got ` + JSON.stringify(hint && hint.textContent));
            if (opened !== 0) throw new Error('asking what the button does must not open the modal');
        } finally {
            host.remove();
            resetLongPressHints();
        }
    });

    await test('setupEventListeners bails cleanly when safeAddEventListener is absent', async () => {
        // First branch in the method: without the dep there is nothing safe to do.
        const host = prefFixture();
        try {
            mod.setPreferencesManagerDependencies({
                AppState: { get: () => ({ settings: {} }), update: () => {}, isReady: () => true },
                getElementById: (id) => document.getElementById(id),
                safeAddEventListener: null
            });
            let threw = null;
            try { new mod.PreferencesManager().setupEventListeners(); } catch (e) { threw = e; }
            if (threw) throw new Error(`should no-op without the dep, threw: ${threw.message}`);
        } finally { host.remove(); }
    });

    await test('setPreferencesManagerDependencies is exported as a function', () => {
        if (typeof mod.setPreferencesManagerDependencies !== 'function') throw new Error('Missing export');
    });

    await test('PreferencesManager class is exported', () => {
        if (typeof mod.PreferencesManager !== 'function') throw new Error('Missing class export');
    });

    await test('initPreferencesManager is exported as a function', () => {
        if (typeof mod.initPreferencesManager !== 'function') throw new Error('Missing export');
    });

    await test('applyCustomColors is exported as a function', () => {
        if (typeof mod.applyCustomColors !== 'function') throw new Error('Missing export');
    });

    await test('removeCustomColors is exported as a function', () => {
        if (typeof mod.removeCustomColors !== 'function') throw new Error('Missing export');
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ DI Setup</h4>';

    await test('setPreferencesManagerDependencies accepts an object without throwing', () => {
        mod.setPreferencesManagerDependencies({});
    });

    await test('injected AppState is actually used by saveColor', () => {
        // Prove the DI wiring takes effect: saveColor writes through the injected AppState.update.
        const captured = { settings: {} };
        mod.setPreferencesManagerDependencies({
            AppState: { get: () => captured, update: (fn) => fn(captured) },
            showNotification: () => {},
            safeAddEventListener: () => {}
        });
        new mod.PreferencesManager().saveColor('appBg', '#abcdef');
        if (captured.settings.customColors?.appBg !== '#abcdef') {
            throw new Error('saveColor should persist the color through the injected AppState.update');
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🏗️ Class Instantiation</h4>';

    await test('constructor initializes the documented default state', () => {
        const instance = new mod.PreferencesManager();
        if (instance._initialized !== false) throw new Error('_initialized should start false');
        if (instance.modal !== null) throw new Error('modal should start null');
        if (!Array.isArray(instance.undoStack) || instance.undoStack.length !== 0) throw new Error('undoStack should start as an empty array');
        if (typeof instance.maxUndoSteps !== 'number' || instance.maxUndoSteps <= 0) throw new Error('maxUndoSteps should be a positive number');
    });

    await test('Instance has init method', () => {
        const instance = new mod.PreferencesManager();
        if (typeof instance.init !== 'function') throw new Error('Missing init method');
    });

    await test('applyCustomColors writes the saved color to a root CSS var', () => {
        const body = document.body;
        const root = document.documentElement;
        const hadDark = body.classList.contains('dark-mode');
        const prevVocab = root.dataset.vocabTheme;
        // Force the default-theme path so applyCustomColors applies vars (source:1509).
        body.classList.remove('dark-mode');
        delete root.dataset.vocabTheme;
        mod.setPreferencesManagerDependencies({
            AppState: { get: () => ({ settings: { customColors: { appBg: '#123456' } } }), update: () => {} }
        });
        try {
            new mod.PreferencesManager().applyCustomColors();
            // appBg is non-translucent → the raw hex is set on --pref-app-bg (COLOR_MAP).
            if (root.style.getPropertyValue('--pref-app-bg') !== '#123456') {
                throw new Error(`--pref-app-bg should be #123456, got "${root.style.getPropertyValue('--pref-app-bg')}"`);
            }
        } finally {
            root.style.removeProperty('--pref-app-bg');
            if (hadDark) body.classList.add('dark-mode');
            if (prevVocab !== undefined) root.dataset.vocabTheme = prevVocab;
        }
    });

    await test('applyCustomColors picks footer and subtitle colours that read on the preset background', () => {
        const body = document.body;
        const root = document.documentElement;
        const hadDark = body.classList.contains('dark-mode');
        const prevVocab = root.dataset.vocabTheme;
        body.classList.remove('dark-mode');
        delete root.dataset.vocabTheme;
        const vars = ['--footer-text', '--footer-text-contrast', '--footer-strip-bg', '--footer-strip-border', '--footer-strip-text', '--pref-subtitle-color', '--pref-subtitle-opacity', '--pref-chrome-ink', '--pref-chrome-glass', '--pref-app-bg'];
        const read = () => Object.fromEntries(vars.map(v => [v, root.style.getPropertyValue(v)]));
        const withBg = (appBg) => {
            mod.setPreferencesManagerDependencies({ AppState: { get: () => ({ settings: { customColors: { appBg } } }), update: () => {} } });
            new mod.PreferencesManager().applyCustomColors();
            return read();
        };
        try {
            // Golden preset: white would be 2.4:1 on #d4a017 → dark links, light strip, subtitle left black.
            const gold = withBg('#d4a017');
            if (gold['--footer-text'] !== '#111111' || gold['--footer-text-contrast'] !== '#111111') throw new Error('Golden: footer text should be near-black, got ' + JSON.stringify(gold));
            if (!/255, 255, 255/.test(gold['--footer-strip-bg'])) throw new Error('Golden: the on-request strip should be light, got ' + gold['--footer-strip-bg']);
            // Nov 2026: the strip carries its own text colour (the default links went navy).
            if (gold['--footer-strip-text'] !== '#111111') throw new Error('Golden: text on the light strip should be near-black, got ' + gold['--footer-strip-text']);
            if (gold['--pref-subtitle-color'] !== '' || gold['--pref-subtitle-opacity'] !== '') throw new Error('Golden: the subtitle should keep its black default, got ' + JSON.stringify(gold));
            if (gold['--pref-chrome-ink'] !== '' || gold['--pref-chrome-glass'] !== '') throw new Error('Golden: the header buttons should keep their navy on white frost, got ' + JSON.stringify(gold));
            // Ocean preset: white is 15:1 on #0a2540 → white links, navy strip, white subtitle at full opacity.
            const ocean = withBg('#0a2540');
            if (ocean['--footer-text'] !== '#ffffff' || ocean['--footer-text-contrast'] !== '#ffffff') throw new Error('Ocean: footer text should be white, got ' + JSON.stringify(ocean));
            if (!/10, 25, 60/.test(ocean['--footer-strip-bg'])) throw new Error('Ocean: the on-request strip should be navy, got ' + ocean['--footer-strip-bg']);
            if (ocean['--footer-strip-text'] !== '#ffffff') throw new Error('Ocean: text on the navy strip should be white, got ' + ocean['--footer-strip-text']);
            if (ocean['--pref-subtitle-color'] !== '#ffffff' || ocean['--pref-subtitle-opacity'] !== '1') throw new Error('Ocean: the subtitle should be white at full opacity, got ' + JSON.stringify(ocean));
            // Nov 2026: the header's glass buttons were navy on navy here.
            if (ocean['--pref-chrome-ink'] !== '#ffffff' || !/10, 25, 60/.test(ocean['--pref-chrome-glass'])) throw new Error('Ocean: the header buttons should be white on a dark frost, got ' + JSON.stringify(ocean));
            // Reset clears every one of them with the --pref-* vars.
            new mod.PreferencesManager().removeCustomColors();
            const cleared = read();
            const left = Object.entries(cleared).filter(([, v]) => v !== '');
            if (left.length) throw new Error('removeCustomColors left vars behind: ' + JSON.stringify(left));
        } finally {
            vars.forEach(v => root.style.removeProperty(v));
            if (hadDark) body.classList.add('dark-mode');
            if (prevVocab !== undefined) root.dataset.vocabTheme = prevVocab;
        }
    });

    await test('REGRESSION: under a vocab theme a dark preset leaves nothing on <html>, in light mode too', () => {
        // Dec 2026: only dark mode cleared the preset's colours off <html>, so
        // under Habit Tracker the header buttons kept a dark preset's white ink
        // until dark mode went on and off, which cleared it for good.
        const body = document.body;
        const root = document.documentElement;
        const hadDark = body.classList.contains('dark-mode');
        const prevVocab = root.dataset.vocabTheme;
        body.classList.remove('dark-mode');
        delete root.dataset.vocabTheme;
        const vars = ['--pref-app-bg', '--pref-task-text', '--pref-chrome-ink', '--pref-chrome-glass', '--pref-subtitle-color', '--footer-text', '--pref-complete-text', '--pref-clear-text'];
        const set = () => vars.filter(v => root.style.getPropertyValue(v) !== '');
        mod.setPreferencesManagerDependencies({ AppState: { get: () => ({ settings: { customColors: { appBg: '#0a2540', taskText: '#e0f0ff', completeBtn: '#06b6d4', clearBtn: '#38bdf8', preset: 'darkOcean' } } }), update: () => {} } });
        const manager = new mod.PreferencesManager();
        try {
            manager.applyCustomColors();
            if (!set().includes('--pref-chrome-ink')) throw new Error('Classic should paint the preset (white header ink on Dark Ocean)');
            root.dataset.vocabTheme = 'habit-tracker';
            manager.applyCustomColors();
            if (set().length) throw new Error('a vocab theme in light mode left the preset on <html>: ' + set().join(', '));
            delete root.dataset.vocabTheme;
            manager.applyCustomColors();
            if (!set().includes('--pref-chrome-ink')) throw new Error('back in Classic the preset should paint again');
        } finally {
            manager.removeCustomColors();
            if (hadDark) body.classList.add('dark-mode');
            if (prevVocab !== undefined) root.dataset.vocabTheme = prevVocab;
        }
    });

    await test('a colour the user picked gets the footer strip class; a quick preset does not; reset clears it', () => {
        const body = document.body;
        const root = document.documentElement;
        const hadDark = body.classList.contains('dark-mode');
        const prevVocab = root.dataset.vocabTheme;
        body.classList.remove('dark-mode', 'custom-app-bg');
        delete root.dataset.vocabTheme;
        const withColors = (customColors) => {
            mod.setPreferencesManagerDependencies({ AppState: { get: () => ({ settings: { customColors } }), update: () => {} } });
            new mod.PreferencesManager().applyCustomColors();
            return body.classList.contains('custom-app-bg');
        };
        try {
            if (withColors({ appBg: '#d4a017', preset: 'goldenGlow' })) throw new Error('a quick preset got the strip class');
            if (!withColors({ appBg: '#6b7280', preset: null })) throw new Error('a user-picked colour did not get the strip class');
            if (withColors({ appBg: '#6b7280' })) throw new Error('an older save with no preset record got the strip class');
            withColors({ appBg: '#6b7280', preset: null });
            new mod.PreferencesManager().removeCustomColors();
            if (body.classList.contains('custom-app-bg')) throw new Error('removeCustomColors left the strip class');
        } finally {
            body.classList.remove('custom-app-bg');
            ['--footer-text', '--footer-text-contrast', '--footer-strip-bg', '--footer-strip-border', '--footer-strip-text', '--pref-subtitle-color', '--pref-subtitle-opacity', '--pref-chrome-ink', '--pref-chrome-glass', '--pref-app-bg'].forEach(v => root.style.removeProperty(v));
            if (hadDark) body.classList.add('dark-mode');
            if (prevVocab !== undefined) root.dataset.vocabTheme = prevVocab;
        }
    });

    await test('readableText: white where it clears 4.5:1, near-black otherwise, cleared on null', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const el = document.createElement('div');
        if (Math.abs(rt.contrastRatio('#ffffff', '#000000') - 21) > 0.01) throw new Error('white/black should be 21:1');
        if (rt.contrastRatio('nope', '#000000') !== null) throw new Error('an unreadable colour should give null');
        if (rt.applyReadableTextColors(el, '#0a2540') !== true || el.style.getPropertyValue('--footer-text') !== '#ffffff' || el.style.getPropertyValue('--pref-subtitle-opacity') !== '1') throw new Error('dark background should pick white: ' + el.style.cssText);
        if (rt.applyReadableTextColors(el, '#8a8a8a') !== false || el.style.getPropertyValue('--footer-text') !== '#111111' || el.style.getPropertyValue('--pref-subtitle-color') !== '') throw new Error('mid grey (white 3.5:1) should pick near-black: ' + el.style.cssText);
        rt.applyReadableTextColors(el, null);
        if (el.style.cssText !== '') throw new Error('null should clear every var, left: ' + el.style.cssText);
    });

    // Dec 2026: "Your routine is empty" was white at 55-90% over every surface
    // and read 1.6-4.3:1 on the presets. The text is now chosen from the modelled
    // surface: the list frost over the page, in Focus View over the dimmed page.
    await test('readableText: the empty routine reads on the list frost in Home and Focus View, and clears with nothing picked', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const el = document.createElement('div');
        const read = (name) => el.style.getPropertyValue(name);
        // Ocean: a dark page under the default 15% white frost reads white everywhere.
        rt.applyEmptyStateInk(el, { page: '#1a3a5c', list: 'rgba(26, 58, 92, 0.15)' });
        if (read('--empty-state-ink') !== '#ffffff' || read('--empty-state-ink-focus') !== '#ffffff' || read('--empty-state-ink-dimmed') !== '#ffffff') throw new Error('a dark page should read white: ' + el.style.cssText);
        // A light page: black in Home View, and white once Focus View dims it enough.
        rt.applyEmptyStateInk(el, { page: '#4c79ff', list: null });
        if (read('--empty-state-ink') !== '#000000' || read('--empty-state-ink-focus') !== '#ffffff') throw new Error('the blue page should be black at home, white in Focus View: ' + el.style.cssText);
        // Every choice clears 4.5:1 on its own modelled surface, mid-tones included
        // (Golden in Focus View, where white and #111 both fall short).
        for (const page of ['#d4a017', '#8a8a8a', '#ffffff', '#000000', '#b5651d', '#7f7f7f']) {
            rt.applyEmptyStateInk(el, { page, list: 'rgba(255, 255, 255, 0.15)' });
            const dimmed = '#' + page.slice(1).match(/../g).map(h => Math.round(parseInt(h, 16) * 0.6).toString(16).padStart(2, '0')).join('');
            const r = rt.contrastRatio(read('--empty-state-ink-dimmed'), dimmed);
            if (r < 4.5) throw new Error(`${page}: the dimmed-page ink reads ${r.toFixed(2)}:1`);
        }
        // A solid list colour (the "solid" switch) is the whole surface.
        rt.applyEmptyStateInk(el, { page: '#1a3a5c', list: '#fff9e6' });
        if (read('--empty-state-ink') !== '#000000') throw new Error('a solid light list should read black: ' + read('--empty-state-ink'));
        rt.applyEmptyStateInk(el, {});
        if (el.style.cssText !== '') throw new Error('nothing picked should clear every var, left: ' + el.style.cssText);
    });

    // Dec 2026: a vocab theme hands over a gradient string. It was read as "no
    // colour", so every theme's footer kept dark navy on the dark end (1.6-2.1:1).
    await test('readableText: a theme gradient picks the footer from its bottom end and the subtitle from its top', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const el = document.createElement('div');
        const read = (name) => el.style.getPropertyValue(name);
        // Habit Tracker: mid-tone amber on top, mahogany below.
        if (rt.applyReadableTextColors(el, 'linear-gradient(160deg, #c87132 0%, #5c2800 100%)') !== true || read('--footer-text') !== '#ffffff') throw new Error('footer on the dark end should be white, got ' + read('--footer-text'));
        if (read('--pref-subtitle-color') !== '' || read('--pref-subtitle-opacity') !== '1') throw new Error('subtitle on a mid-tone top stays dark, at full strength: ' + el.style.cssText);
        // Study Planner: dark at both ends.
        rt.applyReadableTextColors(el, 'linear-gradient(160deg, #3d35b5 0%, #0d3d4a 100%)');
        if (read('--footer-text') !== '#ffffff' || read('--pref-subtitle-color') !== '#ffffff') throw new Error('dark at both ends should be white throughout: ' + el.style.cssText);
        // The same gradient running upward puts the dark end under the header.
        rt.applyReadableTextColors(el, 'linear-gradient(to top, #f4f4f4, #0a2540)');
        if (read('--footer-text') !== '#111111' || read('--pref-subtitle-color') !== '#ffffff') throw new Error('"to top" should flip the ends: ' + el.style.cssText);
        // A solid mid-tone keeps the softened subtitle where it still reads.
        rt.applyReadableTextColors(el, '#8a8a8a');
        if (read('--pref-subtitle-opacity') !== '') throw new Error('#8a8a8a reads at 0.8 and should keep it');
        rt.applyReadableTextColors(el, null);
        if (el.style.cssText !== '') throw new Error('null should clear every var, left: ' + el.style.cssText);
    });

    // Nov 2026: a pale corner-button colour left a white icon on a pale circle.
    await test('a white Complete Cycle color stays white on the glass button', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${window.testCacheBuster || Date.now()}`);
        if (rt.actionTextColor('#ffffff') !== '#ffffff') throw new Error('white must not be darkened to gray');
        if (rt.actionTextColor('#8b0000') === '#8b0000' && CSS.supports('color', 'color-mix(in srgb, red, blue)')) {
            throw new Error('a dark color should still be darkened for legibility');
        }
        const el = document.createElement('div');
        rt.applyActionTextColors(el, '--pref', { complete: '#ffffff', clear: null });
        if (el.style.getPropertyValue('--pref-complete-text') !== '#ffffff') throw new Error('the pick was not applied');
        if (el.style.getPropertyValue('--pref-clear-text') !== '') throw new Error('no pick should leave no value');
        rt.applyActionTextColors(el, '--pref', { complete: null, clear: null });
        if (el.style.getPropertyValue('--pref-complete-text') !== '') throw new Error('clearing should remove it');
    });

    // Nov 2026: Dark Ocean's Complete Cycle read 1.45:1 and Golden Glow's Clear
    // 1.01:1 — the words were never measured against the glass they sit on.
    await test('every quick preset keeps Complete Cycle and Clear readable on the glass button', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const { QUICK_PRESET_DATA } = await import(`../modules/ui/quickPresetData.js?v=${cacheBuster}`);
        // The button's frost: 25% white over the page colour (buttons.css
        // --glass-btn-bg), or 8% on a dark page (--pref-action-glass, Dec 2026:
        // a quarter-white frost over a dark page is a mid-tone nothing reads on).
        const glassOver = (bg) => {
            const alpha = rt.isDarkColor(bg) ? 0.08 : 0.25;
            return '#' + [1, 3, 5]
                .map(i => Math.round(255 * alpha + parseInt(bg.slice(i, i + 2), 16) * (1 - alpha)).toString(16).padStart(2, '0'))
                .join('');
        };
        let checked = 0;
        for (const [key, preset] of Object.entries(QUICK_PRESET_DATA)) {
            const c = preset.colors;
            if (!c?.appBg) continue;
            const glass = glassOver(c.appBg);
            for (const [name, pick] of [['Complete', c.completeBtn], ['Clear', c.clearBtn]]) {
                const text = rt.actionTextColor(pick, c.appBg);
                const ratio = rt.contrastRatio(text, glass);
                // 5.5 on the modelled glass: the drawn one is lighter (pattern,
                // rim, blur), and words tuned to 4.5 here measured 4.1-4.4 for real.
                if (!(ratio >= 5.5)) throw new Error(`${key} ${name}: ${text} on ${glass} is ${ratio?.toFixed(2)}:1, under 5.5:1`);
                checked++;
            }
        }
        if (checked < 2) throw new Error('no presets were checked');
        if (rt.actionTextColor('#fd79a8', '#ff6b6b') !== '#4c2432') throw new Error('Warm Complete Cycle: ' + rt.actionTextColor('#fd79a8', '#ff6b6b'));
    });

    // Dec 2026: a dark page colour with NO button colour picked left the
    // stylesheet's navy on dark glass, and the dark presets' buttons sat on a
    // mid-tone frost (4.1-4.2:1 measured).
    await test('readableText: on a dark page the action buttons take the faint frost, and their default colours are measured too', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const el = document.createElement('div');
        const read = (name) => el.style.getPropertyValue(name);
        rt.applyActionTextColors(el, '--pref', { complete: null, clear: null }, '#0a2540');
        if (read('--pref-action-glass') !== 'rgba(255, 255, 255, 0.08)') throw new Error('dark page should get the faint frost: ' + el.style.cssText);
        for (const name of ['--pref-complete-text', '--pref-clear-text']) {
            const ratio = rt.contrastRatio(read(name), '#0a2540');
            if (!(ratio >= 4.5)) throw new Error(`${name} ${read(name)} on a navy page is ${ratio?.toFixed(2)}:1`);
        }
        // A light page keeps the stylesheet's own frost and colours.
        rt.applyActionTextColors(el, '--pref', { complete: null, clear: null }, '#ffffff');
        if (el.style.cssText !== '') throw new Error('a white page needs no overrides, left: ' + el.style.cssText);
        // The preview takes the same vars under its own prefix.
        rt.applyActionTextColors(el, '--preview', { complete: '#06b6d4', clear: null }, '#0a2540');
        if (read('--preview-action-glass') === '' || read('--preview-complete-text') === '') throw new Error('preview vars missing: ' + el.style.cssText);
        // No solid page colour (a theme gradient): nothing is guessed.
        rt.applyActionTextColors(el, '--preview', { complete: null, clear: null }, null);
        if (el.style.cssText !== '') throw new Error('no page colour should clear everything, left: ' + el.style.cssText);
    });

    // readableText measures the Complete Cycle and Clear buttons' default
    // colours in JS, so they are held twice: as CSS tokens the buttons are
    // drawn with, and as COLORS the contrast maths reads. If a token is
    // retuned and the constant is not, the text is chosen for a colour that is
    // no longer on screen, and nothing else would say so.
    await test('readableText: the action buttons\' default colours in constants.js are the stylesheet\'s tokens', async () => {
        const { COLORS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const css = await (await fetch('/styles/base/variables.css', { cache: 'no-store' })).text();
        const token = (name) => {
            const found = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,8})\\b`));
            return found ? found[1].toLowerCase() : null;
        };
        const pairs = [['--color-navy', COLORS.ACTION_COMPLETE_DEFAULT], ['--color-todo-btn', COLORS.ACTION_CLEAR_DEFAULT]];
        for (const [name, constant] of pairs) {
            if (!token(name)) throw new Error(`${name} not found in variables.css`);
            if (typeof constant !== 'string' || token(name) !== constant.toLowerCase()) {
                throw new Error(`${name} is ${token(name)} in variables.css but ${constant} in COLORS`);
            }
        }
    });

    // Dec 2026: with no corner-button colour picked, the buttons and their
    // captions stayed navy on Mono's and Dark Ocean's dark page.
    await test('readableText: a dark page hands the corner buttons a light ink until a colour is picked', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const el = document.createElement('div');
        const read = (name) => el.style.getPropertyValue(name);
        rt.applyReadableTextColors(el, '#2d3436');
        if (read('--pref-corner-auto-ink') !== '#ffffff' || !read('--pref-corner-auto-glass')) throw new Error('dark page: ' + el.style.cssText);
        rt.applyReadableTextColors(el, '#f4f4f4');
        if (read('--pref-corner-auto-ink') !== '' || read('--pref-corner-auto-glass') !== '') throw new Error('a light page keeps the stylesheet navy: ' + el.style.cssText);
        rt.applyReadableTextColors(el, '#2d3436');
        rt.applyReadableTextColors(el, null);
        if (el.style.cssText !== '') throw new Error('null should clear every var, left: ' + el.style.cssText);
        if (rt.readableTextOn('#2d3436') !== '#ffffff' || rt.readableTextOn('#ffe8a1') !== '#111111' || rt.readableTextOn(null) !== null) throw new Error('readableTextOn');
        if (rt.isDarkColor('#0d3156') !== true || rt.isDarkColor('#ffffff') !== false || rt.isDarkColor(null) !== false) throw new Error('isDarkColor');
    });

    // Dec 2026: the "Stats" heading sits on the panel itself (the Stats
    // background at 45% over the page), and over a dark page that is a mid-tone
    // the dark Stats text of Forest, Mono and Berry read 3.3-3.7:1 on.
    await test('readableText: the Stats heading takes a shade that reads on the panel, and keeps the Stats colour where that already does', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const { QUICK_PRESET_DATA } = await import(`../modules/ui/quickPresetData.js?v=${cacheBuster}`);
        const el = document.createElement('div');
        const read = () => el.style.getPropertyValue(rt.STATS_HEADING_VAR);
        const behind = (panel, page, alpha) => '#' + [1, 3, 5]
            .map(i => Math.round(parseInt(panel.slice(i, i + 2), 16) * alpha + parseInt(page.slice(i, i + 2), 16) * (1 - alpha)).toString(16).padStart(2, '0'))
            .join('');
        let nudged = 0;
        for (const [key, preset] of Object.entries(QUICK_PRESET_DATA)) {
            const c = preset.colors;
            if (!c?.appBg) continue;
            rt.applyStatsHeadingColor(el, { text: c.statsText, panel: c.statsBg, page: c.appBg, panelAlpha: 0.45 });
            const bg = behind(c.statsBg, c.appBg, 0.45);
            const ratio = rt.contrastRatio(read() || c.statsText, bg);
            if (!(ratio >= 4.5)) throw new Error(`${key}: heading ${read() || c.statsText} on ${bg} is ${ratio?.toFixed(2)}:1`);
            if (read()) nudged++;
            else if (!(rt.contrastRatio(c.statsText, bg) >= 4.5)) throw new Error(`${key}: left alone at under 4.5:1`);
        }
        if (nudged < 3) throw new Error(`Forest, Mono and Berry should each get a shade, got ${nudged}`);
        // Warm already read: it keeps its own colour exactly.
        const warm = QUICK_PRESET_DATA.warm.colors;
        rt.applyStatsHeadingColor(el, { text: warm.statsText, panel: warm.statsBg, page: warm.appBg, panelAlpha: 0.45 });
        if (read() !== '') throw new Error('Warm should keep its Stats text colour, got ' + read());
        // A solid Stats background is judged as itself, not through the page.
        const forest = QUICK_PRESET_DATA.forest.colors;
        rt.applyStatsHeadingColor(el, { text: forest.statsText, panel: forest.statsBg, page: forest.appBg, panelAlpha: 1 });
        if (read() !== '') throw new Error('on a solid light panel the dark text reads as it is, got ' + read());
        // No solid page colour (the default gradient, a theme): nothing is guessed.
        rt.applyStatsHeadingColor(el, { text: forest.statsText, panel: forest.statsBg, page: forest.appBg, panelAlpha: 0.45 });
        rt.applyStatsHeadingColor(el, { text: forest.statsText, panel: forest.statsBg, page: null, panelAlpha: 0.45 });
        if (read() !== '') throw new Error('no page colour should clear the var');
        rt.applyStatsHeadingColor(el);
        if (el.style.cssText !== '') throw new Error('no colours should leave nothing: ' + el.style.cssText);
    });

    // Dec 2026: preset colours are COPIED into settings when a preset is tapped,
    // so corrected preset data never reached someone already on Warm or Berry.
    await test('a saved quick preset is brought up to date; a hand-picked colour set is left alone', async () => {
        const { QUICK_PRESET_DATA } = await import(`../modules/ui/quickPresetData.js?v=${cacheBuster}`);
        const current = QUICK_PRESET_DATA.warm.colors;
        if (mod.staleQuickPresetColors({ ...current, preset: 'warm' }) !== null) throw new Error('a current copy needs nothing');
        const old = { ...current, preset: 'warm', panelText: '#ffffff', titleText: '#a85a32' };
        const fresh = mod.staleQuickPresetColors(old);
        if (!fresh || Object.keys(fresh).sort().join() !== 'panelText,titleText') throw new Error('only the changed colours: ' + JSON.stringify(fresh));
        if (fresh.panelText !== current.panelText || fresh.titleText !== current.titleText) throw new Error('should carry the current colours: ' + JSON.stringify(fresh));
        // Picking any colour by hand clears `preset`: those colours are the user's.
        if (mod.staleQuickPresetColors({ ...old, preset: null }) !== null) throw new Error('no preset, no refresh');
        if (mod.staleQuickPresetColors({ ...old, preset: 'toString' }) !== null) throw new Error('an unknown key is not a preset');
        if (mod.staleQuickPresetColors(null) !== null) throw new Error('no colours, no refresh');

        // On boot the stale copy is rewritten once, inside AppState.update.
        const state = { settings: { customColors: { ...old } } };
        let writes = 0;
        mod.setPreferencesManagerDependencies({ AppState: { get: () => state, update: (fn) => { writes++; fn(state); } } });
        const instance = new mod.PreferencesManager();
        instance._refreshQuickPresetColors();
        instance._refreshQuickPresetColors();
        if (writes !== 1) throw new Error(`one write expected, got ${writes}`);
        if (state.settings.customColors.panelText !== current.panelText || state.settings.customColors.preset !== 'warm') throw new Error('state not refreshed: ' + JSON.stringify(state.settings.customColors));
    });

    // Dec 2026: Cool's title read 3.4:1 on its bar, Warm's 4.1, Golden Glow's 4.3.
    await test('every quick preset keeps its title readable on its title bar', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const { QUICK_PRESET_DATA } = await import(`../modules/ui/quickPresetData.js?v=${cacheBuster}`);
        let checked = 0;
        for (const [key, preset] of Object.entries(QUICK_PRESET_DATA)) {
            const c = preset.colors;
            if (!c?.titleBg) continue;
            const ratio = rt.contrastRatio(c.titleText, c.titleBg);
            if (!(ratio >= 4.5)) throw new Error(`${key} title ${c.titleText} on ${c.titleBg} is ${ratio?.toFixed(2)}:1`);
            checked++;
        }
        if (checked < 2) throw new Error('no presets were checked');
    });

    await test('readableText: corner buttons keep a readable icon for any colour', async () => {
        const rt = await import(`../modules/utils/readableText.js?v=${cacheBuster}`);
        const el = document.createElement('div');
        rt.applyCornerButtonColors(el, '#e6efff');
        if (el.style.getPropertyValue('--pref-corner-ink') !== '#111111') throw new Error('pale fill should get a near-black icon: ' + el.style.cssText);
        if (!el.style.getPropertyValue('--pref-corner-glass')) throw new Error('pale colour should get the navy glass for the frosted style: ' + el.style.cssText);
        rt.applyCornerButtonColors(el, '#1b5e20');
        if (el.style.getPropertyValue('--pref-corner-ink') !== '#ffffff') throw new Error('dark fill should get a white icon: ' + el.style.cssText);
        if (el.style.getPropertyValue('--pref-corner-glass') !== '') throw new Error('a colour that reads on white glass keeps the default glass: ' + el.style.cssText);
        rt.applyCornerButtonColors(el, null);
        if (el.style.cssText !== '') throw new Error('null should clear both vars, left: ' + el.style.cssText);
    });

    await test('isDefaultTheme returns true on a clean body and false under a theme class', () => {
        const body = document.body;
        const hadDark = body.classList.contains('dark-mode');
        const prevVocab = document.documentElement.dataset.vocabTheme;
        body.classList.remove('dark-mode');
        delete document.documentElement.dataset.vocabTheme;
        mod.setPreferencesManagerDependencies({ AppState: { get: () => ({ settings: {} }), update: () => {} } });
        try {
            const instance = new mod.PreferencesManager();
            if (instance.isDefaultTheme() !== true) throw new Error('clean body should be the default theme');
            body.classList.add('dark-mode');
            if (instance.isDefaultTheme() !== false) throw new Error('dark-mode should NOT be the default theme');
        } finally {
            body.classList.remove('dark-mode');
            if (hadDark) body.classList.add('dark-mode');
            if (prevVocab !== undefined) document.documentElement.dataset.vocabTheme = prevVocab;
        }
    });

    await test('removeCustomColors clears the root CSS vars it manages', () => {
        const root = document.documentElement;
        root.style.setProperty('--pref-app-bg', '#123456');
        mod.setPreferencesManagerDependencies({ AppState: { get: () => ({ settings: {} }), update: () => {} } });
        try {
            new mod.PreferencesManager().removeCustomColors();
            if (root.style.getPropertyValue('--pref-app-bg') !== '') {
                throw new Error('removeCustomColors should remove --pref-app-bg');
            }
        } finally {
            root.style.removeProperty('--pref-app-bg');
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('setPreferencesManagerDependencies(null) preserves previously injected deps', () => {
        // diBase treats a null dependency object as a no-op — it must NOT wipe prior wiring.
        const captured = { settings: {} };
        mod.setPreferencesManagerDependencies({ AppState: { get: () => captured, update: (fn) => fn(captured) } });
        mod.setPreferencesManagerDependencies(null);
        new mod.PreferencesManager().saveColor('appBg', '#010203');
        if (captured.settings.customColors?.appBg !== '#010203') {
            throw new Error('a null DI call should not clear the previously injected AppState');
        }
    });

    // ============================================
    // Personalization consistency (Dec 2026): every switch reads on = shown, and
    // every Reset is named by its row. Built from the real template.
    // ============================================

    /** The real Personalization markup in a throwaway host. */
    async function realPreferencesHost() {
        const { PREFERENCES_MODAL_HTML } = await import(`../modules/boot/modalTemplates.js?v=${cacheBuster}`);
        const host = document.createElement('div');
        host.innerHTML = PREFERENCES_MODAL_HTML;
        document.body.appendChild(host);
        return host;
    }

    await test('Task Animation and Celebration switches read on = shown and save the opposite', async () => {
        const host = await realPreferencesHost();
        const { DOM_IDS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const state = { settings: { disableCompletionAnimation: true, disableCompletionToast: false } };
        mod.setPreferencesManagerDependencies({
            AppState: { get: () => state, update: (fn) => fn(state), isReady: () => true },
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            showNotification: () => {}
        });
        try {
            const animation = document.getElementById(DOM_IDS.TOGGLE_COMPLETION_ANIMATION);
            const celebration = document.getElementById(DOM_IDS.TOGGLE_COMPLETION_TOAST);
            if (!animation.checked || !celebration.checked) throw new Error('both switches must start on (shown) in the markup');

            const instance = new mod.PreferencesManager();
            instance.setupEventListeners();
            instance.loadSavedColors();
            if (animation.checked) throw new Error('disableCompletionAnimation: true must show the Task Animation switch OFF');
            if (!celebration.checked) throw new Error('disableCompletionToast: false must show the Celebration switch ON');

            animation.checked = true;
            animation.dispatchEvent(new Event('change', { bubbles: true }));
            if (state.settings.disableCompletionAnimation !== false) throw new Error('turning Task Animation on must save disableCompletionAnimation: false');
            celebration.checked = false;
            celebration.dispatchEvent(new Event('change', { bubbles: true }));
            if (state.settings.disableCompletionToast !== true) throw new Error('turning Celebration off must save disableCompletionToast: true');
        } finally { host.remove(); }
    });

    await test('every Reset in Personalization is named by its row, and no two names repeat', async () => {
        const host = await realPreferencesHost();
        try {
            const { DOM_SELECTORS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
            const resets = [...host.querySelectorAll(DOM_SELECTORS.PREFERENCES_RESET_BTN)];
            if (resets.length < 20) throw new Error(`expected the row Resets, found ${resets.length}`);
            const names = resets.map(btn => {
                const ids = (btn.getAttribute('aria-labelledby') || '').split(' ').filter(Boolean);
                const parts = ids.map(id => document.getElementById(id)?.textContent.trim());
                if (ids.length !== 2 || parts.some(p => !p)) throw new Error(`${btn.dataset.target}: aria-labelledby must name the button and its row label`);
                const label = host.querySelector(`label[for="${btn.dataset.target}"]`);
                if (parts[1] !== label?.textContent.trim()) throw new Error(`${btn.dataset.target}: named after "${parts[1]}", its row reads "${label?.textContent.trim()}"`);
                return parts.join(' ');
            });
            const dupes = names.filter((n, i) => names.indexOf(n) !== i);
            if (dupes.length) throw new Error(`screen readers hear the same name twice: ${dupes.join(', ')}`);
        } finally { host.remove(); }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔌 Plugin switches in Layout</h4>';

    /**
     * A plugin controller stand-in: listPlugins as pluginController returns it,
     * and setSetting writing into `values` (or refusing, with `refuse`).
     */
    function fakeController({ added = true, place = 'layout', refuse = false } = {}) {
        const values = { showStrip: false };
        const calls = [];
        return {
            values, calls,
            listPlugins: () => [{
                id: 'taskTimer', icon: 'clock', nameKey: 'plugin.taskTimerName', descriptionKey: 'plugin.taskTimerDescription', added,
                settings: [{ id: 'showStrip', labelKey: 'plugin.taskTimerShowStrip', descriptionKey: 'plugin.taskTimerShowStripDescription', place, defaultValue: false, value: values.showStrip }]
            }],
            setSetting: async (pluginId, settingId, value) => {
                calls.push(`${pluginId}.${settingId}=${value}`);
                if (refuse) return 'not-saved';
                values[settingId] = value;
                return 'ok';
            }
        };
    }

    function layoutManager(controller, notices = []) {
        const host = document.createElement('div');
        host.id = 'pref-plugin-settings-layout';
        document.body.appendChild(host);
        const state = { settings: { customColors: {} }, appState: { activeRoutineId: 'r1' } };
        mod.setPreferencesManagerDependencies({
            AppState: { get: () => state, update: (fn) => fn(state), isReady: () => true },
            getElementById: (id) => document.getElementById(id),
            querySelector: (sel) => document.querySelector(sel),
            querySelectorAll: (sel) => document.querySelectorAll(sel),
            showNotification: (message, type) => notices.push({ message, type }),
            pluginController: controller ? () => controller : null
        });
        return { host, manager: new mod.PreferencesManager() };
    }

    await test('Layout: an added plugin\'s Layout setting is a named switch, saved through the plugin controller', async () => {
        const { getLabel } = await import('../modules/labels/labelResolver.js');
        const controller = fakeController();
        const { host, manager } = layoutManager(controller);
        try {
            manager.renderPluginSettings();
            const box = host.querySelector('input[data-plugin-setting="showStrip"]');
            if (!box || box.checked) throw new Error('the switch is missing, or on');
            if (host.querySelector(`label[for="${box.id}"]`)?.textContent !== getLabel('plugin.taskTimerShowStrip')) throw new Error('the switch is not named by its label');
            if (host.querySelector(`#${box.getAttribute('aria-describedby')}`)?.textContent !== getLabel('plugin.taskTimerShowStripDescription')) throw new Error('the switch has no description');
            if (!box.closest('.toggle-switch')) throw new Error('not drawn as the app\'s switch');
            if (!box.closest('.preferences-color-row').querySelector('.pref-color-icon svg')) throw new Error('the row has no icon (an icon name printed as text instead?)');
            box.checked = true;
            await manager.handlePluginSettingToggle(box);
            if (controller.calls.join() !== 'taskTimer.showStrip=true') throw new Error(`stored as ${controller.calls.join()}`);
            if (!box.checked) throw new Error('the switch went back after a successful save');
        } finally { host.remove(); }
    });

    await test('Layout: nothing is drawn for a plugin that is not added, or for a setting placed elsewhere', async () => {
        for (const options of [{ added: false }, { place: 'somewhere-else' }]) {
            const { host, manager } = layoutManager(fakeController(options));
            try {
                manager.renderPluginSettings();
                if (host.children.length !== 0) throw new Error(`a switch was drawn for ${JSON.stringify(options)}`);
            } finally { host.remove(); }
        }
        const { host, manager } = layoutManager(null);
        try {
            manager.renderPluginSettings();
            if (host.children.length !== 0) throw new Error('a switch was drawn with no plugin controller');
        } finally { host.remove(); }
    });

    await test('Layout: a switch that could not be saved goes back and says so', async () => {
        const { getLabel } = await import('../modules/labels/labelResolver.js');
        const notices = [];
        const { host, manager } = layoutManager(fakeController({ refuse: true }), notices);
        try {
            manager.renderPluginSettings();
            const box = host.querySelector('input[data-plugin-setting="showStrip"]');
            box.checked = true;
            await manager.handlePluginSettingToggle(box);
            if (box.checked) throw new Error('the switch stayed on although nothing was saved');
            if (!notices.some(n => n.message === getLabel('notify.pluginNotSaved') && n.type === 'error')) throw new Error(`not said: ${JSON.stringify(notices)}`);
        } finally { host.remove(); }
    });

    await test('Layout: the Default quick preset (resetAllColors) leaves the plugin switch alone', async () => {
        // The preset runs resetAllColors(); only the Reset All BUTTON resets the
        // plugin switches. A preset that turned the Timer Strip off would change
        // what shows on screen when the user only chose colours (Dec 2026: the
        // contrast gate caught it, the strip vanished after the Default preset).
        const controller = fakeController();
        const { host, manager } = layoutManager(controller);
        try {
            controller.values.showStrip = true;
            manager.renderPluginSettings();
            try { manager.resetAllColors(); } catch (e) { /* the fixture has no colour inputs; only the plugin call matters */ }
            await new Promise(resolve => setTimeout(resolve, 50));
            if (controller.calls.length !== 0) throw new Error(`the preset changed a plugin setting: ${controller.calls.join()}`);
        } finally { host.remove(); }
    });

    await test('Layout: Reset All puts the plugin switch back to its default, and Undo brings the choice back', async () => {
        const controller = fakeController();
        const { host, manager } = layoutManager(controller);
        try {
            controller.values.showStrip = true;
            manager.renderPluginSettings();
            manager.pushToUndoStack();      // what Reset All does first
            await manager.restorePluginSettings();
            if (controller.values.showStrip !== false) throw new Error('Reset did not switch it off');
            if (host.querySelector('input[data-plugin-setting="showStrip"]').checked) throw new Error('the redrawn switch is still on');
            const snapshot = manager.undoStack[manager.undoStack.length - 1];
            await manager.restorePluginSettings(snapshot.plugins);
            if (controller.values.showStrip !== true) throw new Error('Undo did not bring it back');
            if (!host.querySelector('input[data-plugin-setting="showStrip"]').checked) throw new Error('the redrawn switch is off');
            if (controller.calls.join() !== 'taskTimer.showStrip=false,taskTimer.showStrip=true') throw new Error(`calls: ${controller.calls.join()}`);
        } finally { host.remove(); }
    });

    // === UNDO: ONE STEP PER CHANGE, EVERYTHING THE WINDOW CONTROLS (Dec 2026 audit) ===
    // The page redraws (loadSavedColors, applyCustomColors…) are stubbed: these
    // pin what is recorded and restored; the journey checks the screen.
    function undoManager(settings = {}) {
        const state = { settings: { customColors: {}, ...settings }, appState: { activeRoutineId: 'r1' } };
        const notices = [];
        mod.setPreferencesManagerDependencies({
            AppState: { get: () => state, update: (fn) => fn(state), isReady: () => true },
            getElementById: () => null,
            querySelector: () => null,
            querySelectorAll: () => [],
            getBody: () => document.createElement('div'),
            showNotification: (message, type) => notices.push({ message, type }),
            pluginController: null
        });
        const manager = new mod.PreferencesManager();
        ['loadSavedColors', 'updatePreview', 'applyCustomColors', 'applyPatternWithCurrentSettings', 'applyCheckmarkStyle', 'syncCheckmarkStyleSelect', 'updatePatternControlsVisibility', 'renderPluginSettings']
            .forEach(name => { manager[name] = () => {}; });
        manager.isDefaultTheme = () => true;
        manager.isPatternCustomizable = () => true;
        return { state, manager, notices };
    }

    await test('Undo: one drag of a colour picker is one step, and Undo returns to where it started', async () => {
        const { state, manager } = undoManager();
        manager.handleColorChange('pref-title-bg', '#123456');
        manager.endUndoGesture('pref-title-bg');
        for (let i = 0; i < 25; i++) manager.handleColorChange('pref-app-bg', `#2000${String(i).padStart(2, '0')}`);
        manager.endUndoGesture('pref-app-bg');
        if (manager.undoStack.length !== 2) throw new Error(`two changes should be two steps, got ${manager.undoStack.length}`);
        await manager.undoLastChange();
        if (state.settings.customColors.appBg !== undefined) throw new Error(`the drag should be undone in one press, appBg=${state.settings.customColors.appBg}`);
        if (state.settings.customColors.titleBg !== '#123456') throw new Error('the change before the drag must still be there');
        await manager.undoLastChange();
        if (state.settings.customColors.titleBg !== undefined) throw new Error('the earlier change should be undoable too');
    });

    await test('Undo: a second drag on the same picker, after it was let go, is a step of its own', () => {
        const { manager } = undoManager();
        manager.handleColorChange('pref-app-bg', '#111111');
        manager.handleColorChange('pref-app-bg', '#222222');
        manager.endUndoGesture('pref-app-bg');
        manager.handleColorChange('pref-app-bg', '#333333');
        if (manager.undoStack.length !== 2) throw new Error(`got ${manager.undoStack.length} steps`);
        manager.handlePatternOpacityChange(10);
        manager.handlePatternOpacityChange(12);
        if (manager.undoStack.length !== 3) throw new Error(`a drag on another control starts its own step, got ${manager.undoStack.length}`);
    });

    await test('Undo: every switch and select records a step of its own', async () => {
        const { DOM_CLASSES } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
        const { manager } = undoManager();
        const changes = [
            () => manager.handleCheckboxFillToggle(false),
            () => manager.handleCheckboxIncompleteToggle(false),
            () => manager.handleBackgroundPatternToggle(false),
            () => manager.handleSolidBgToggle('solidListBg', true),
            () => manager.handleHelpWindowToggle(false),
            () => manager.handleQuickActionsToggle(false),
            () => manager.handlePatternColorChange('#00aa00'),
            () => manager.setCornerButtonOption('cornerBtnLabels', false)
        ];
        try {
            changes.forEach((change, i) => {
                change();
                if (manager.undoStack.length !== i + 1) throw new Error(`change ${i + 1} recorded no step (stack ${manager.undoStack.length})`);
            });
        } finally {
            // The panel switches set classes on the real body: leave this page as it was.
            document.body.classList.remove(DOM_CLASSES.HIDE_HELP_WINDOW, DOM_CLASSES.HIDE_QUICK_ACTIONS);
        }
    });

    await test('Undo: after a colour and then a switch, Undo takes back only the switch', async () => {
        const { state, manager } = undoManager();
        manager.handleColorChange('pref-task-bg', '#ff0000');
        manager.handleCheckboxFillToggle(false);
        await manager.undoLastChange();
        if (state.settings.customColors.showCheckboxFill === false) throw new Error('the switch should be back on');
        if (state.settings.customColors.taskBg !== '#ff0000') throw new Error(`the colour must stay, got ${state.settings.customColors.taskBg}`);
    });

    await test('Undo: a step holds the completion feedback and checkmark style, and Undo puts them back', async () => {
        const { state, manager } = undoManager({ cycleCompletionToast: 'greatJob', disableCompletionAnimation: true, checkmarkStyle: 'minimal' });
        manager.pushToUndoStack();                  // what Reset All does first
        state.settings.cycleCompletionToast = 'default';
        state.settings.disableCompletionAnimation = false;
        state.settings.disableCompletionToast = false;
        state.settings.checkmarkStyle = 'circle';
        await manager.undoLastChange();
        if (state.settings.cycleCompletionToast !== 'greatJob') throw new Error(`toast: ${state.settings.cycleCompletionToast}`);
        if (state.settings.disableCompletionAnimation !== true) throw new Error('animation setting not put back');
        if ('disableCompletionToast' in state.settings) throw new Error('a setting that was not set before should be unset again');
        if (state.settings.checkmarkStyle !== 'minimal') throw new Error(`checkmark: ${state.settings.checkmarkStyle}`);
    });

    await test('Undo: the history keeps the last steps only, and a new visit starts it empty', () => {
        const { manager } = undoManager();
        for (let i = 0; i < manager.maxUndoSteps + 5; i++) manager.handleCheckboxFillToggle(i % 2 === 0);
        if (manager.undoStack.length !== manager.maxUndoSteps) throw new Error(`capped at ${manager.maxUndoSteps}, got ${manager.undoStack.length}`);
        manager.resetUndoHistory();
        if (manager.undoStack.length !== 0) throw new Error('the history should be empty');
    });

    await test('Undo: says Undone, and does nothing with an empty history', async () => {
        const { getLabel } = await import('../modules/labels/labelResolver.js');
        const { state, manager, notices } = undoManager();
        await manager.undoLastChange();
        if (notices.length) throw new Error('nothing to undo, nothing to say');
        manager.handleSolidBgToggle('solidStatsBg', true);
        state.settings.customColors.solidStatsBg = true;
        await manager.undoLastChange();
        if (!notices.some(n => n.message === getLabel('notify.undone'))) throw new Error(`notices: ${JSON.stringify(notices)}`);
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
