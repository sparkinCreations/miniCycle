#!/usr/bin/env node
/**
 * Colour-contrast regression check (axe-core, rule `color-contrast`)
 * =============================================================================
 * Runs axe's contrast rule against the REAL app, per theme and per view, and
 * reports every text node that fails WCAG AA against the background axe can
 * resolve. It is the mechanical half of the README's accessibility section:
 * names and keyboard operability are covered by run-a11y-tests.cjs; this one
 * covers contrast on solid backgrounds.
 *
 * What it cannot judge: text over the photographic / gradient backgrounds. axe
 * reports those as "incomplete" (needs review) rather than as violations —
 * see docs/reference/REVIEW_PATTERNS.md §13, which says the same thing about
 * eyes and models. They are counted and printed, never failed.
 *
 * Gate: exits non-zero on any SERIOUS or CRITICAL violation once
 * CONTRAST_GATE=1 is set (CI runs it as a report first; flip the env once the
 * baseline is clean). Without the env it always exits 0.
 *
 *   npm run test:contrast
 *   CONTRAST_GATE=1 npm run test:contrast
 */
const path = require('path');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { startStaticServer } = require('./_static-server.cjs');
const { instrumentBrowser } = require('./_di-warnings.cjs');

const WEB_ROOT = path.resolve(__dirname, '..', '..');
const PORT = Number(process.env.CONTRAST_PORT) || 8081;   // another port lets a CONTRAST_ONLY run beside a full one
const GATE = process.env.CONTRAST_GATE === '1';
// CONTRAST_ONLY=presets opens every dialog under every colour preset (not part of a whole run: it is as long again).
// CONTRAST_ONLY=dialogs runs the whole run's dialog pass alone (the default look and dark mode).
// CONTRAST_ONLY=themes opens every dialog under the four unlockable themes and measures each line on its pixels
// (axe cannot judge them; not part of a whole run either).
// CONTRAST_ONLY=badges (or history, about, onboarding, timer, empty) runs just that dialog pass (a whole run is long;
// this is for working on those dialogs). The gate itself always runs everything.
const ONLY = process.env.CONTRAST_ONLY || '';
// CONTRAST_ONLY=empty runs just the empty-state pass; CONTRAST_EMPTY narrows it to the entries whose name has that text.
const EMPTY_FILTER = process.env.CONTRAST_EMPTY || '';
const colors = { reset: '\x1b[0m', bold: '\x1b[1m', red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m', gray: '\x1b[90m', blue: '\x1b[34m' };

// Body classes the theme manager applies — the same ones the stylesheets key on.
// What a user can actually pick (Oct 2026): the Personalization quick presets
// (Golden, Ocean, Berry, …) — applied here by CLICKING the real preset button in
// Preferences, so the page is painted exactly as the app paints it (the
// --pref-* variables on <html>) — plus dark mode and High Contrast, which are
// body classes. The old `data-theme` colour themes (Dark Ocean, Golden Glow) were
// retired in Nov 2026 (boot moves a stored one to its preset); until Oct 2026 this
// runner applied them by body class, which never reached their tokens, so every
// "theme" measured the default gradient and reported one number. Presets only apply in the default (light)
// state — preferencesManager.applyCustomColors is a no-op in dark mode.
const THEMES = [
    { name: 'default', classes: [], preset: 'default' },
    { name: 'dark mode', classes: ['dark-mode'], preset: 'default' },
    { name: 'Golden preset', classes: [], preset: 'goldenGlow' },
    { name: 'Ocean preset', classes: [], preset: 'darkOcean' },
    { name: 'Berry preset', classes: [], preset: 'berry' },
    { name: 'Forest preset', classes: [], preset: 'forest' },
    // Added Dec 2026 with the preset sweep: Warm's white panel text read 2.3:1
    // and Mono's corner buttons were navy on charcoal, and no run looked.
    { name: 'Warm preset', classes: [], preset: 'warm' },
    { name: 'Cool preset', classes: [], preset: 'cool' },
    { name: 'Mono preset', classes: [], preset: 'monochrome' },
    { name: 'Professional preset', classes: [], preset: 'professional' },
    // A colour the user typed into the app-background picker (the hard, mid-tone
    // case): the footer gets its strip and the derived text, and is GATED.
    { name: 'user colour #8a8a8a', classes: [], preset: 'default', custom: '#8a8a8a' },
    { name: 'high contrast', classes: ['high-contrast'], preset: 'default' },
    { name: 'high contrast + dark', classes: ['high-contrast', 'dark-mode'], preset: 'default' }
];
const MODE_CLASSES = ['dark-mode', 'high-contrast'];

// Put the page in one THEMES state the way a user would: clear every mode
// class, pick the preset through the real
// Preferences UI (the 'default' preset is the app's own Reset All), close the
// dialog and the menu, then add the mode classes.
async function applyThemeState(page, theme) {
    await page.evaluate((modes) => {
        document.body.classList.remove(...modes);
    }, MODE_CLASSES);
    await page.evaluate(() => document.querySelector('.menu-button')?.click());
    await page.waitForTimeout(300);
    await page.evaluate(() => {
        document.querySelectorAll('.menu-section.collapsed').forEach(s => s.classList.remove('collapsed'));
        document.getElementById('open-preferences')?.click();
    });
    await page.waitForFunction(() => document.querySelectorAll('.quick-preset-btn').length > 0, null, { timeout: 10000 });
    await page.evaluate((key) => document.querySelector(`.quick-preset-btn[data-preset="${key}"]`)?.click(), theme.preset);
    await page.waitForTimeout(400);
    if (theme.custom) {
        await page.evaluate((hex) => {
            const input = document.getElementById('pref-app-bg');
            if (!input) return;
            input.value = hex;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }, theme.custom);
        await page.waitForTimeout(400);
    }
    await page.evaluate(() => {
        document.getElementById('close-preferences-btn')?.click();
        document.getElementById('close-main-menu')?.click();
    });
    await page.waitForTimeout(300);
    await page.evaluate((classes) => document.body.classList.add(...classes), theme.classes);
    await page.waitForTimeout(350);
}
// The four vocab themes (Dec 2026, empty-state pass). They paint their own
// gradient, list frost, dialogs and menu, and unlock with milestones, so no
// pass had ever seen one. Unlocked in the saved settings once (unlockVocabThemes,
// then a reload), and picked through the real Themes panel.
const VOCAB_THEMES = ['habit-tracker', 'fitness', 'scholar', 'cleaning']
    .flatMap(id => [{ name: `${id} theme`, vocab: id, dark: false }, { name: `${id} theme + dark`, vocab: id, dark: true }]);

async function unlockVocabThemes(page) {
    await page.evaluate((ids) => {
        const d = JSON.parse(localStorage.getItem('miniCycleData'));
        d.settings = d.settings || {};
        d.settings.unlockedThemes = ['classic', ...ids];
        localStorage.setItem('miniCycleData', JSON.stringify(d));
    }, [...new Set(VOCAB_THEMES.map(t => t.vocab))]);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', null, { timeout: 25000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.body.classList.remove('first-run-welcome-active', 'onboarding-active'));
}

async function applyVocabTheme(page, theme) {
    await page.evaluate((modes) => document.body.classList.remove(...modes), MODE_CLASSES);
    await page.evaluate(() => document.querySelector('.menu-button')?.click());
    await page.waitForTimeout(300);
    await page.evaluate(() => {
        document.querySelectorAll('.menu-section.collapsed').forEach(s => s.classList.remove('collapsed'));
        document.getElementById('open-themes-panel')?.click();
    });
    await page.waitForSelector(`input[name="vocab-theme-selection"][value="${theme.vocab}"]`, { state: 'attached', timeout: 10000 });
    await page.evaluate((id) => document.querySelector(`input[name="vocab-theme-selection"][value="${id}"]`).click(), theme.vocab);
    await page.waitForTimeout(500);
    await closeAllDialogs(page);
    await page.evaluate(() => document.getElementById('close-main-menu')?.click());
    await page.waitForTimeout(300);
    const applied = await page.evaluate(() => document.documentElement.dataset.vocabTheme || 'classic');
    if (applied !== theme.vocab) throw new Error(`vocab theme ${theme.vocab} did not apply (${applied})`);
    if (theme.dark) await page.evaluate(() => document.body.classList.add('dark-mode'));
    await page.waitForTimeout(350);
}

// `activate` runs in the page after the classes are applied, for views that
// need a click to come on screen (axe skips what is not rendered on screen —
// the Focus View Task panel lives on the carousel's first tab and its
// "Complete task" button went unmeasured until Oct 2026).
const VIEWS = [
    { name: 'home', classes: [] },
    { name: 'focus view', classes: ['focus-mode'] },
    { name: 'focus task panel', classes: ['focus-mode'], activate: () => document.querySelector('.focus-task-dot')?.click() }
];

// The dialogs the dialog pass opens (Nov 2026): how to open each through its
// real button, and the element axe is scoped to once it is open.
const wait = (ms) => `await new Promise(r => setTimeout(r, ${ms}));`;
const tap = (id) => `document.getElementById('${id}')?.click();`;
const DIALOGS = [
    { name: 'settings', open: tap('open-settings'), selector: '#settings-modal[open]' },
    { name: 'personalize', open: tap('open-themes-panel'), selector: '#themes-modal[open]' },
    { name: 'preferences', open: tap('open-preferences'), selector: '#preferences-modal[open]' },
    { name: 'reminders', open: tap('open-reminders-modal'), selector: '#reminders-modal[open]' },
    { name: 'recurring panel', open: tap('open-recurring-panel'), selector: '#recurring-panel-overlay[open]' },
    { name: 'task options customizer', open: tap('menu-task-options'), selector: '#task-options-customizer-modal[open]' },
    { name: 'games', open: "document.getElementById('games-panel')?.showModal();", selector: '#games-panel[open]' },
    { name: 'keyboard shortcuts', open: tap('open-shortcuts-modal'), selector: '#shortcuts-modal[open]' },
    { name: 'feedback', open: tap('open-feedback-modal'), selector: '#feedback-modal[open]' },
    { name: 'about', open: tap('open-about-modal'), selector: '#about-modal[open]' },
    { name: 'tip archive', open: tap('open-tip-archive'), selector: '#tip-archive-modal[open]' },
    { name: 'create a routine', open: tap('new-mini-cycle'), selector: 'dialog.miniCycle-prompt-dialog[open], #miniCycle-prompt-dialog[open]' },
    { name: 'routine list', open: "document.getElementById('routine-switcher-modal')?.open || " + tap('open-mini-cycle'), selector: '#routine-switcher-modal[open]' },
    { name: 'delete-routine confirm', open: tap('open-mini-cycle') + wait(900) + "document.querySelector('#miniCycleList .mini-cycle-switch-item')?.click();" + wait(300) + tap('switch-delete'), selector: 'dialog.mini-modal-dialog[open]' },
    { name: 'history', open: tap('history-btn'), selector: '#history-modal-dialog[open], .history-modal-dialog[open]' },
    { name: 'achievements', open: tap('achievement-badges-btn'), selector: '#achievements-modal-dialog[open], .achievements-modal-dialog[open]' },
    { name: 'app diagnostics', open: tap('open-testing-modal'), selector: '#testing-modal[open]' },
    { name: 'app diagnostics: debug tab', open: tap('open-testing-modal') + wait(500) + "document.querySelector('.testing-tab[data-tab=\"debug\"]')?.click();", selector: '#testing-modal[open]' },
    { name: 'app diagnostics: tests tab', open: tap('open-testing-modal') + wait(500) + "document.querySelector('.testing-tab[data-tab=\"automated-tests\"]')?.click();", selector: '#testing-modal[open]' },
    // Focus View's Switch Mode: a plain <div> with its own dark panel until Dec
    // 2026, so this pass could not see it. Opened the user's way, from the ⋯
    // menu; `after` leaves Focus View so the next theme starts in Home View.
    { name: 'switch mode (Focus View)',
      open: tap('focus-mode-btn') + wait(900) + tap('focus-mode-menu-btn') + wait(300) + "document.querySelector('[data-action=\"switch-mode\"]')?.click();",
      selector: '#focus-mode-mode-modal[open]',
      after: "if (document.body.classList.contains('focus-mode')) document.getElementById('focus-mode-exit-btn')?.click();" },
    // A plugin's introduction (Dec 2026), over Customize Task Buttons: Add
    // shows it the first time; after that, the row's How it works button. Each
    // slide, so every diagram is measured.
    ...[0, 1, 2].map(slide => ({
        name: `plugin introduction (Task Timer), slide ${slide + 1}`,
        open: tap('menu-task-options') + wait(900)
            + "document.querySelector('[data-plugin-add=\"taskTimer\"]')?.click();" + wait(1800)
            + "if (!document.getElementById('plugin-intro-modal')) document.querySelector('[data-plugin-intro=\"taskTimer\"]')?.click();" + wait(400)
            + `for (let i = 0; i < ${slide}; i++) document.querySelector('#plugin-intro-modal .plugin-intro-actions .btn-primary')?.click();` + wait(200),
        selector: '#plugin-intro-modal[open]'
    })),
    // The Plugins window (Dec 2026): main menu → Rewards & Extras → Plugins.
    // After the introduction passes above, so Task Timer is added and its card
    // shows every control (the switch, How it works, Settings, Remove).
    { name: 'plugins window', open: tap('open-plugins-window'), selector: '#plugins-modal[open]' },
    { name: 'restore from backup', open: tap('open-testing-modal') + wait(500) + tap('create-manual-backup') + wait(1200)
        + "document.querySelectorAll('dialog.mini-modal-dialog[open] .confirm-btn, dialog[open] .miniCycle-btn-confirm').forEach(b => b.click());" + wait(900)
        + tap('restore-from-backup') + wait(1200) + "document.querySelector('#backup-restore-modal .backup-item')?.click();",
      selector: '#backup-restore-modal[open]' }
];

// Close every open dialog the way a user does, with Escape, so each runs its
// own close path. A bare dialog.close() skips it, and the app then refuses the
// next open: the confirm dialog and Achievements both stayed "open" in their
// managers and never came back (measured while writing this pass).
async function closeAllDialogs(page) {
    for (let i = 0; i < 6; i++) {
        const open = await page.evaluate(() => document.querySelectorAll('dialog[open]').length);
        if (!open) return;
        await page.keyboard.press('Escape');
        await page.waitForTimeout(350);
    }
    const stuck = await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id || d.className));
    throw new Error(`dialog(s) would not close with Escape: ${stuck.join(', ')}`);
}

async function boot(page, baseURL) {
    await page.goto(`${baseURL}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    const choice = await page.$('[data-choice="sample"]');
    if (choice) {
        await choice.click();
        await page.waitForSelector('.sample-item', { state: 'attached', timeout: 10000 });
        await page.evaluate(() => document.querySelector('.sample-item').click());
    }
    await page.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', null, { timeout: 25000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { document.body.classList.remove('first-run-welcome-active', 'onboarding-active'); });
    if (await page.evaluate(() => document.body.classList.contains('focus-mode'))) {
        await page.evaluate(() => document.getElementById('focus-mode-exit-btn')?.click());
        await page.waitForTimeout(900);
    }
}

// Runs in the page. Puts a photo background on the way preferencesBgImage does
// (--custom-bg-image on <html>, has-bg-image + bg-mode-cover on <body>), reads the
// text that sits straight on it, then takes the photo off again. axe cannot
// judge text over an image, and a photo can be dark and light under one word,
// so the contract is the treatment, not a ratio: white letters with the dark
// --text-shadow-photo ring. Measured Oct 2026 without it: "ROUTINE MANAGER"
// 1.10:1 on a dark photo, the footer and help line 1.14:1 on a light one.
function measurePhotoText() {
    const c = document.createElement('canvas'); c.width = 40; c.height = 80;
    const g = c.getContext('2d'); g.fillStyle = '#1a1412'; g.fillRect(0, 0, 20, 80); g.fillStyle = '#ece8e0'; g.fillRect(20, 0, 20, 80);
    const root = document.documentElement, body = document.body;
    const hadPhoto = body.classList.contains('has-bg-image');
    root.style.setProperty('--custom-bg-image', `url("${c.toDataURL()}")`);
    body.classList.add('has-bg-image', 'bg-mode-cover');
    const ring = getComputedStyle(root).getPropertyValue('--text-shadow-photo').trim();
    const targets = [
        ['"ROUTINE MANAGER"', '#app-subtitle'],
        ['footer copyright', '#copyright'],
        ['footer copyright link', '#copyright a'],
        ['help-window line', '#help-window .help-window-body']
    ];
    // In High Contrast the help window is an opaque light panel with dark text
    // (accessibility.css, Nov 2026): that text is not on the photo at all, so it
    // is judged as ordinary text on its panel instead of by the photo treatment.
    const parse = (str) => { const m = String(str).match(/rgba?\(([^)]+)\)/); if (!m) return null; const [r, g, b, a = 1] = m[1].split(',').map(Number); return { r, g, b, a: isNaN(a) ? 1 : a }; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    const out = [];
    for (const [name, sel] of targets) {
        const el = document.querySelector(sel);
        if (!el || !el.getClientRects().length) continue;
        const cs = getComputedStyle(el);
        let panel = null;
        for (let w = el; w && w !== body; w = w.parentElement) {
            const c = parse(getComputedStyle(w).backgroundColor);
            if (c && c.a >= 0.9) { panel = c; break; }
        }
        const fg = parse(cs.color);
        out.push({ name, color: cs.color, opacity: cs.opacity, shadow: cs.textShadow, ring: ring.length > 0,
            panelRatio: panel && fg ? ratio(fg, panel) : null });
    }
    if (!hadPhoto) {
        body.classList.remove('has-bg-image', 'bg-mode-cover');
        root.style.removeProperty('--custom-bg-image');
    }
    return out;
}

// Runs in the page. Returns [{ name, ratio, min }] for the hand-measured pairs.
function measureHandChecks(opts) {
    opts = opts || {};
    const parse = (str) => {
        const m = String(str).match(/rgba?\(([^)]+)\)/);
        if (m) { const [r, g, b, a = 1] = m[1].split(',').map(Number); return { r, g, b, a: isNaN(a) ? 1 : a }; }
        const h = String(str).trim().replace('#', '');
        if (/^[0-9a-f]{6}$/i.test(h)) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
        return null;
    };
    const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    const WHITE = { r: 255, g: 255, b: 255, a: 1 };
    const out = [];
    const cb = document.querySelector('#taskList .task input[type="checkbox"]:not(:checked)');
    const row = cb && cb.closest('.task');
    if (cb && row) {
        const rowBg = over(parse(getComputedStyle(row).backgroundColor) || WHITE, WHITE);
        const ring = over(parse(getComputedStyle(cb).borderColor) || WHITE, rowBg);
        const fill = over(parse(getComputedStyle(cb).backgroundColor) || WHITE, rowBg);
        // The boundary a user has to see is the control's edge against the row:
        // either the ring or (when the control is a solid disc, as in dark mode)
        // its fill must stand out from the surface.
        // Reported, not gated: the faint 60% grey ring is a deliberate design
        // choice (restored Oct 2026 after a 3:1 ring was tried). It measures
        // ~1.5:1 in light themes against WCAG 1.4.11's 3:1, so the line stays
        // visible in every run rather than disappearing into a pass.
        out.push({ name: 'checkbox edge vs task surface (ring or fill)', ratio: Math.max(ratio(ring, rowBg), ratio(fill, rowBg)), min: 3, reportOnly: 'design choice, see WCAG 1.4.11' });
    }
    // Focus View's "Complete task" button (on the Task panel): its text used to
    // be hard-coded white over each theme's primary button colour (Oct 2026).
    const complete = document.querySelector('.focus-task-complete-btn');
    if (complete && complete.checkVisibility()) {
        const cs = getComputedStyle(complete);
        const bg = over(parse(cs.backgroundColor) || WHITE, WHITE);
        const text = over(parse(cs.color) || WHITE, bg);
        out.push({ name: 'Focus View "Complete task" button text vs its background', ratio: ratio(text, bg), min: 4.5 });
    }
    // Every visible footer link AND button. Until Dec 2026 this measured only
    // the first <a> (the copyright link), so the Feedback item, a <button>
    // coloured by its own rule, read 1.0-1.2:1 in dark mode with the gate green.
    const footerItems = Array.from(document.querySelectorAll('#footer-container .footer-links a, #footer-container .footer-links button'))
        .filter(el => el.checkVisibility());
    const link = footerItems[0];
    if (link) {
        // Effective text colour: its colour at the product of ancestor opacities.
        const textOf = (item) => {
            let opacity = 1;
            for (let el = item; el && el !== document.body; el = el.parentElement) opacity *= parseFloat(getComputedStyle(el).opacity) || 1;
            const text = parse(getComputedStyle(item).color) || WHITE; text.a *= opacity;
            return text;
        };
        const band = parse(getComputedStyle(link.closest('.footer-links')).backgroundColor) || { r: 0, g: 0, b: 0, a: 0 };
        // What is painted behind the footer is the body's computed background;
        // the --theme-bg-gradient token is only a fallback (dark mode paints its
        // own gradient and leaves the token at the light value).
        const bodyStyle = getComputedStyle(document.body);
        const painted = bodyStyle.backgroundImage;
        // A preset paints one solid colour (--pref-app-bg) and no gradient: measure
        // that colour. Otherwise the part of the painted gradient behind the footer.
        const paintedSolid = /gradient/.test(painted) ? null : parse(bodyStyle.backgroundColor);
        const gradient = /gradient/.test(painted) ? painted : getComputedStyle(document.documentElement).getPropertyValue('--theme-bg-gradient');
        const allStops = [...gradient.matchAll(/#[0-9a-f]{6}|rgba?\([^)]+\)/gi)].map(m => parse(m[0])).filter(Boolean);
        // html and body are 100vh, so the gradient is painted on the viewport and
        // the part behind the footer band is known: its colour at the band's
        // corners, plus any stop between them. Until Nov 2026 this judged every
        // stop, including the dark corner the footer never sits on — fine for
        // white text, but it failed the navy links over pixels that measure
        // 5.4:1. A gradient with explicit stop positions falls back to every stop.
        const behindBand = (rect) => {
            const m = gradient.match(/linear-gradient\(\s*(-?[\d.]+)deg\s*,(.*)\)\s*$/);
            if (!m || /\d(%|px)/.test(m[2].replace(/rgba?\([^)]*\)/g, ''))) return null;
            const n = allStops.length;
            if (n < 2) return null;
            const a = parseFloat(m[1]) * Math.PI / 180, W = window.innerWidth, H = window.innerHeight;
            const dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(W * dx) + Math.abs(H * dy);
            const tAt = (x, y) => Math.min(1, Math.max(0, ((x - W / 2) * dx + (y - H / 2) * dy) / len + 0.5));
            const ts = [[rect.left, rect.top], [rect.right, rect.top], [rect.left, rect.bottom], [rect.right, rect.bottom]].map(([x, y]) => tAt(x, y));
            const lo = Math.min(...ts), hi = Math.max(...ts);
            const colourAt = (t) => {
                const seg = Math.min(n - 2, Math.floor(t * (n - 1))), f = t * (n - 1) - seg, s0 = allStops[seg], s1 = allStops[seg + 1];
                return { r: s0.r + (s1.r - s0.r) * f, g: s0.g + (s1.g - s0.g) * f, b: s0.b + (s1.b - s0.b) * f, a: s0.a + (s1.a - s0.a) * f };
            };
            return [colourAt(lo), colourAt(hi), ...allStops.filter((_, i) => i / (n - 1) > lo && i / (n - 1) < hi)];
        };
        const behind = behindBand(link.closest('.footer-links').getBoundingClientRect());
        const stops = paintedSolid && paintedSolid.a > 0 ? [paintedSolid] : (behind || allStops);
        const solid = parse(getComputedStyle(document.documentElement).getPropertyValue('--theme-bg-solid'));
        const bgs = stops.length ? stops : (solid ? [solid] : [WHITE]);
        let worst = Infinity, worstItem = '';
        for (const item of footerItems) {
            const text = textOf(item);
            for (const bg of bgs) {
                const surface = over(band, over(bg, WHITE));
                const r = ratio(over(text, surface), surface);
                if (r < worst) { worst = r; worstItem = item.textContent.trim(); }
            }
        }
        // Gated in every state since Nov 2026, when the default links went from
        // plain white (2.1-2.5:1, reported only as a design choice) to deep navy.
        out.push({ name: 'footer text over the gradient behind it', ratio: worst, min: 4.5, detail: worstItem });
    }
    return out;
}

// Runs in the page. Text and controls on the translucent ("glass") surfaces,
// composited the way the screen paints them: each ancestor's background layer
// over every stop of the page's painted gradient, worst stop wins. axe reports
// all of these as "incomplete" (it cannot resolve a translucent background),
// which is how light High Contrast shipped them at 1.4-2.9:1 until Nov 2026.
// targets: [{ name, sel, pseudo?, min }]
function measureGlass(targets) {
    const parse = (str) => {
        const m = String(str).match(/rgba?\(([^)]+)\)/);
        if (m) { const [r, g, b, a = 1] = m[1].split(',').map(Number); return { r, g, b, a: isNaN(a) ? 1 : a }; }
        const h = String(str).trim().replace('#', '');
        if (/^[0-9a-f]{6}$/i.test(h)) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
        return null;
    };
    const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    const WHITE = { r: 255, g: 255, b: 255, a: 1 };
    const bodyStyle = getComputedStyle(document.body);
    const painted = bodyStyle.backgroundImage;
    const stops = /gradient/.test(painted)
        ? [...painted.matchAll(/#[0-9a-f]{6}|rgba?\([^)]+\)/gi)].map(m => parse(m[0])).filter(Boolean)
        : [parse(bodyStyle.backgroundColor) || WHITE];
    const out = [];
    for (const t of targets) {
        const el = document.querySelector(t.sel);
        if (!el || !el.getClientRects().length || !el.checkVisibility()) continue;
        const cs = getComputedStyle(el, t.pseudo || null);
        if (t.pseudo && (!cs.content || cs.content === 'none')) continue;
        // Background layers, innermost first; an opaque one ends the walk.
        const layers = [];
        const own = parse(cs.backgroundColor);
        if (t.pseudo && own && own.a > 0) layers.push(own);
        // A pseudo-element caption is drawn outside its element's box (the
        // Focus View action caption sits under the circle), so its element's
        // own fill is not behind it: start at the parent.
        for (let w = t.pseudo ? el.parentElement : el; w && w !== document.body && w !== document.documentElement; w = w.parentElement) {
            const c = parse(getComputedStyle(w).backgroundColor);
            if (c && c.a > 0) { layers.push(c); if (c.a >= 0.95) break; }
        }
        let opacity = 1;
        for (let w = el; w && w !== document.body; w = w.parentElement) opacity *= parseFloat(getComputedStyle(w).opacity) || 1;
        const fg = parse(cs.color) || WHITE;
        fg.a *= opacity;
        let worst = Infinity;
        for (const stop of stops) {
            let base = over(stop, WHITE);
            for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
            worst = Math.min(worst, ratio(over(fg, base), base));
        }
        out.push({ name: t.name, ratio: worst, min: t.min });
    }
    return out;
}

// Runs in the page. The priority edge of a flagged task: until Nov 2026 High
// Contrast's 2px task outline out-ranked .high-priority's coloured left edge, so
// a flagged task looked like every other one (measured `2px solid #333`). Flags
// the first rendered task for the measurement and restores it.
// The close (x) on the newest toast, composited the way the screen does it:
// the glyph (its colour's alpha times every ancestor's opacity) over the
// button's own fill over the toast's fill. Toast fills are solid.
function measureToastClose() {
    const parse = (str) => {
        const m = String(str).match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        const [r, g, b, a = 1] = m[1].split(',').map(Number);
        return { r, g, b, a: isNaN(a) ? 1 : a };
    };
    const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    const toast = document.querySelector('#notification-container .notification:last-child');
    const btn = toast && toast.querySelector(':scope > .close-btn, :scope > .notification-close, .close-btn, .notification-close');
    if (!btn) return null;
    const toastBg = parse(getComputedStyle(toast).backgroundColor);
    if (!toastBg || toastBg.a < 1) return { ratio: 0, detail: `toast fill is not solid (${getComputedStyle(toast).backgroundColor})` };
    const btnBg = over(parse(getComputedStyle(btn).backgroundColor) || { r: 0, g: 0, b: 0, a: 0 }, toastBg);
    const glyph = parse(getComputedStyle(btn).color);
    let opacity = 1;
    for (let n = btn; n && n.nodeType === 1; n = n.parentElement) opacity *= parseFloat(getComputedStyle(n).opacity);
    glyph.a *= opacity;
    return { ratio: ratio(over(glyph, btnBg), btnBg), detail: `${getComputedStyle(btn).color} at ${opacity.toFixed(2)} on ${getComputedStyle(toast).backgroundColor}` };
}

// Empty states (Dec 2026). Each line's text colour, its alpha times every
// ancestor's opacity, composited over the PIXELS under its line boxes, worst
// pixel wins. The pixels are a screenshot taken with every glyph on the page
// made transparent (and toasts hidden), so what is measured is the real
// surface: the page colour or gradient, its pattern, the list frost, Focus
// View's dimming, a dialog's glass. A model of that stack is what the old
// colours were chosen on, and "Your routine is empty" read 1.6-2.1:1 on the
// default gradient with no gate looking.
const EMPTY_HIDE_TEXT = '#notification-container, .notification { visibility: hidden !important; } '
    + '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; '
    + 'text-shadow: none !important; transition: none !important; caret-color: transparent !important; } '
    // SVG text is painted with fill, which `color` does not reach (Dec 2026: the
    // onboarding demo's task names were the first SVG text this suite measured).
    + 'svg text, svg tspan { fill: transparent !important; stroke: transparent !important; }';

// Runs in the page: the visible matches of `sel`, each with its line boxes and colour.
// With `ownText`, only the element's own text nodes are boxed: a child that paints
// its own background (a count pill, a priority dot) is then not read as the
// background of its parent's words; the dialog passes flag that child separately.
function probeTextLines(arg) {
    const { sel, ownText } = typeof arg === 'string' ? { sel: arg, ownText: false } : arg;
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
        if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
        const cs = getComputedStyle(el);
        // SVG text is painted with fill; `color` is only what it inherits.
        const isSvg = el instanceof SVGElement;
        const m = (isSvg ? cs.fill : cs.color).match(/rgba?\(([^)]+)\)/);
        if (!m) continue;
        const [r, g, b, a = 1] = m[1].split(',').map(Number);
        let opacity = 1;
        for (let n = el; n; n = n.parentElement) opacity *= parseFloat(getComputedStyle(n).opacity);
        // Faded out (an animation frame that is not showing): not a line anyone reads.
        if (opacity < 0.05) continue;
        const range = document.createRange();
        const boxes = [];
        if (isSvg) boxes.push(el.getBoundingClientRect());
        else for (const node of ownText ? [...el.childNodes].filter(c => c.nodeType === 3 && c.textContent.trim()) : [el]) {
            range.selectNodeContents(node);
            boxes.push(...range.getClientRects());
        }
        // A text node's boxes are its full text, so a line cut off with an
        // ellipsis reached past its own element: the Task Timer's task name
        // read the Stop button's border beside it (Dec 2026). Clip to the
        // element when it clips its overflow.
        const own = cs.overflowX !== 'visible' ? el.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
        const rects = boxes
            .map(q => ({ x: Math.max(0, q.left, own.left), y: Math.max(0, q.top, own.top), right: Math.min(innerWidth, q.right, own.right), bottom: Math.min(innerHeight, q.bottom, own.bottom) }))
            .map(q => ({ x: q.x, y: q.y, width: q.right - q.x, height: q.bottom - q.y }))
            .filter(q => q.width > 1 && q.height > 1);
        if (!rects.length) continue;
        const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10);
        const large = size >= 24 || (size >= 18.66 && weight >= 700);
        out.push({ text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 44), fg: { r, g, b, a: (isNaN(a) ? 1 : a) * opacity }, rects, min: large ? 3 : 4.5,
            // A switched-off control's words are exempt (WCAG 1.4.3, inactive components); the pixel dialog pass reports them apart.
            inactive: !!el.closest(':disabled, [aria-disabled="true"]') });
    }
    return out;
}

// Runs in the page: the worst ratio of `fg` over every pixel of a PNG (base64).
async function worstTextOverPixels({ png, fg }) {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, img.width, img.height).data;
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    let worst = Infinity, at = null;
    for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lt = lum(fg.r * fg.a + r * (1 - fg.a), fg.g * fg.a + g * (1 - fg.a), fg.b * fg.a + b * (1 - fg.a));
        const lb = lum(r, g, b);
        const ratio = (Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05);
        if (ratio < worst) { worst = ratio; at = `rgb(${r}, ${g}, ${b})`; }
    }
    return { worst, at };
}

// An on/off switch is a control, not text, so axe does not judge it: its edge
// must stand out from the window behind it at 3:1 (WCAG 1.4.11). Until Dec
// 2026 an OFF switch was a pale grey track: 1.17:1 on the Reminders window's
// light glass, 2.13:1 in dark mode, and an ON one 2.79:1. Runs in the page on
// a shot of the switch with SWITCH_PAD px of window around it: the track's
// edge just inside its right end, against the window just outside it.
const SWITCH_PAD = 6;
async function switchEdgeContrast({ png, w, h, pad }) {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const scale = img.width / (w + pad * 2);
    const px = (x, y) => Array.from(ctx.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data).slice(0, 3);
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const edge = px(pad + w - 1.5, pad + h / 2);
    const outside = px(pad + w + pad - 2, pad + h / 2);
    const [a, b] = [lum(edge), lum(outside)].sort((x, y) => y - x);
    return { ratio: (a + 0.05) / (b + 0.05), edge: `rgb(${edge})`, outside: `rgb(${outside})` };
}

// A toast is measured on itself, so for one the toasts stay visible (their
// text is still made transparent by the rest of the rule).
const EMPTY_HIDE_TEXT_KEEP_TOASTS = EMPTY_HIDE_TEXT.replace(/^[^}]*\}\s*/, '');

// `alsoHide` is extra CSS for the background shot only: a colour emoji in a
// line is a picture, and `color: transparent` does not erase it.
async function measureEmptyLines(page, sel, { keepToasts = false, ownText = false, alsoHide = '' } = {}) {
    await page.waitForTimeout(250);
    const lines = await page.evaluate(probeTextLines, { sel, ownText });
    if (!lines.length) return [];
    const tag = await page.addStyleTag({ content: (keepToasts ? EMPTY_HIDE_TEXT_KEEP_TOASTS : EMPTY_HIDE_TEXT) + alsoHide });
    await page.waitForTimeout(80);
    try {
        for (const line of lines) {
            line.ratio = Infinity;
            for (const clip of line.rects) {
                const png = (await page.screenshot({ clip })).toString('base64');
                const w = await page.evaluate(worstTextOverPixels, { png, fg: line.fg });
                if (w.worst < line.ratio) { line.ratio = w.worst; line.at = w.at; }
            }
        }
    } finally {
        await tag.evaluate(n => n.remove());
    }
    return lines;
}

// How each empty state comes on screen, and goes again. The routine is the
// sample one, so its tasks are lifted out of #taskList (the list goes :empty,
// which is all the stylesheet keys on) and put back; Focus View is entered and
// left through its own buttons. All-done is the body class the app sets from
// state. Achievements has no reachable empty state for a new user (the
// upcoming badges fill it), so its markup is put in the real dialog.
const liftTasks = () => { const l = document.getElementById('taskList'); window.__liftedTasks = [...l.children]; window.__liftedTasks.forEach(c => c.remove()); };
const restoreTasks = () => { const l = document.getElementById('taskList'); (window.__liftedTasks || []).forEach(c => l.appendChild(c)); window.__liftedTasks = null; };
const enterFocus = async (page) => { await page.evaluate(() => document.getElementById('focus-mode-btn')?.click()); await page.waitForTimeout(900); };
const leaveFocus = async (page) => { await page.evaluate(() => document.getElementById('focus-mode-exit-btn')?.click()); await page.waitForTimeout(900); };
const showRecurringLine = () => {
    const l = document.getElementById('recurring-info-link');
    window.__recurringLine = { show: l.classList.contains('show'), text: l.textContent };
    l.classList.add('show');
    if (!window.__recurringLine.show) l.textContent = '1 task set to recurring';
    l.scrollIntoView({ block: 'center' });
};
const hideRecurringLine = () => {
    const l = document.getElementById('recurring-info-link');
    const was = window.__recurringLine || { show: false, text: '' };
    if (!was.show) { l.classList.remove('show'); l.textContent = was.text; }
    window.__recurringLine = null;
};
const TASK_NO_MATCH_LINES = '#task-search-empty:not([hidden]) :is(.task-search-empty-text, .task-search-empty-clear)';
const searchNoMatch = async () => {
    const input = document.getElementById('task-search-input');
    if (document.getElementById('task-search-input-row').classList.contains('hidden')) document.getElementById('task-search-btn').click();
    input.value = 'zzzq no such task';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 300));
    // Clear search shows only with the bar closed (taskSearch.js
    // syncNoMatchClear), so close it: the search stays on. Missing words
    // would otherwise pass unmeasured.
    document.getElementById('task-search-btn').click();
    await new Promise(r => setTimeout(r, 300));
    const box = document.getElementById('task-search-empty');
    const clear = box.querySelector('.task-search-empty-clear');
    if (box.hidden || !clear || clear.hidden) throw new Error('no-match message or its Clear search words not shown with the search bar closed');
    box.scrollIntoView({ block: 'center' });
};
const clearTaskSearch = () => {
    const input = document.getElementById('task-search-input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
};
const EMPTY_LIST_LINES = '#empty-state :is(.empty-state-text, .empty-state-pitch, .empty-state-hint, .empty-state-hint-visible, .empty-state-hint-focus, .empty-state-hint-focus-visible, .empty-state-alldone-text, .empty-state-alldone-hint)';
const EMPTY_STATES = [
    { name: 'empty routine, Home', sel: EMPTY_LIST_LINES, phone: true,
      on: async (p) => p.evaluate(liftTasks), off: async (p) => p.evaluate(restoreTasks) },
    { name: 'empty routine, Home, task bar open', sel: EMPTY_LIST_LINES,
      on: async (p) => { await p.evaluate(liftTasks); await p.evaluate(() => document.body.classList.add('input-bar-visible')); },
      off: async (p) => { await p.evaluate(() => document.body.classList.remove('input-bar-visible')); await p.evaluate(restoreTasks); } },
    { name: 'routine all done, Home', sel: EMPTY_LIST_LINES,
      on: async (p) => { await p.evaluate(liftTasks); await p.evaluate(() => document.body.classList.add('all-tasks-complete')); },
      off: async (p) => { await p.evaluate(() => document.body.classList.remove('all-tasks-complete')); await p.evaluate(restoreTasks); } },
    { name: 'empty routine, Focus View', sel: EMPTY_LIST_LINES, phone: true,
      on: async (p) => { await p.evaluate(liftTasks); await enterFocus(p); },
      off: async (p) => { await leaveFocus(p); await p.evaluate(restoreTasks); } },
    { name: 'routine all done, Focus View', sel: EMPTY_LIST_LINES,
      on: async (p) => { await p.evaluate(liftTasks); await enterFocus(p); await p.evaluate(() => document.body.classList.add('all-tasks-complete')); },
      off: async (p) => { await p.evaluate(() => document.body.classList.remove('all-tasks-complete')); await leaveFocus(p); await p.evaluate(restoreTasks); } },
    // The Task panel drops its card for an empty routine (focus-task-panel.css):
    // the lines sit on the dimmed page itself.
    { name: 'empty routine, Focus View Task panel', sel: '.focus-task-card.focus-task-empty :is(.focus-task-alldone-text, .focus-task-alldone-hint)', phone: true,
      on: async (p) => {
          await enterFocus(p);
          await p.evaluate(() => document.querySelector('.focus-task-dot')?.click());
          await p.waitForTimeout(700);
          await p.evaluate(() => {
              const card = document.querySelector('.focus-task-card');
              card.classList.add('focus-task-empty');
              card.querySelectorAll(':scope > *').forEach(e => { e.dataset.contrastHidden = e.classList.contains('hidden') ? '1' : ''; e.classList.add('hidden'); });
              const done = card.querySelector('.focus-task-alldone');
              done.classList.remove('hidden');
              done.querySelector('.focus-task-alldone-text').textContent = 'Your routine is empty';
              done.querySelector('.focus-task-alldone-hint').textContent = 'Swipe to Routine to add your first task';
          });
      },
      off: async (p) => {
          await p.evaluate(() => {
              const card = document.querySelector('.focus-task-card');
              card.classList.remove('focus-task-empty');
              card.querySelectorAll(':scope > *').forEach(e => { if (!e.dataset.contrastHidden) e.classList.remove('hidden'); delete e.dataset.contrastHidden; });
          });
          await leaveFocus(p);
      } },
    { name: 'History, no history yet', sel: '.history-empty-state :is(.history-empty-text, .history-empty-hint)',
      // A theme switch is logged, so under a vocab theme the history is not
      // empty: the panel's own empty markup goes in its real content instead.
      on: async (p) => {
          await p.evaluate(() => document.getElementById('history-btn')?.click());
          await p.waitForTimeout(900);
          await p.evaluate(() => {
              if (document.querySelector('.history-empty-state')) return;
              const c = document.querySelector('.history-modal-content');
              if (c) c.innerHTML = '<div class="history-empty-state"><div class="history-empty-emoji">📜</div><p class="history-empty-text">No history yet</p><p class="history-empty-hint">Complete cycles or clear tasks to see history here</p></div>';
          });
      },
      off: closeAllDialogs },
    { name: 'Achievements, none yet', sel: '.achievements-empty-state .achievements-empty-text',
      on: async (p) => {
          await p.evaluate(() => document.getElementById('achievement-badges-btn')?.click());
          await p.waitForTimeout(900);
          await p.evaluate(() => { const c = document.querySelector('.achievements-modal-content'); if (c) c.innerHTML = '<div class="achievements-empty-state"><div class="achievements-empty-emoji">🏆</div><p class="achievements-empty-text">No achievements yet</p></div>'; });
      },
      off: closeAllDialogs },
    { name: 'Recurring, none yet', sel: '#recurring-empty-state p',
      on: async (p) => { await p.evaluate(() => document.getElementById('open-recurring-panel')?.click()); await p.waitForTimeout(900); },
      off: closeAllDialogs },
    // A task search that hides every row says so in the list (Dec 2026:
    // until then the list was blank and read as an empty routine). Typed into
    // the real search box; Escape clears and closes it again.
    { name: 'task search, no match, Home', sel: TASK_NO_MATCH_LINES, phone: true,
      on: async (p) => p.evaluate(searchNoMatch), off: async (p) => p.evaluate(clearTaskSearch) },
    { name: 'task search, no match, Focus View', sel: TASK_NO_MATCH_LINES, phone: true,
      on: async (p) => { await p.evaluate(searchNoMatch); await enterFocus(p); },
      off: async (p) => { await leaveFocus(p); await p.evaluate(clearTaskSearch); } },
    { name: 'routine search, no match', sel: '.routine-search-empty',
      on: async (p) => {
          await p.evaluate(() => document.getElementById('open-mini-cycle')?.click());
          await p.waitForTimeout(900);
          await p.evaluate(() => { const i = document.querySelector('#routine-switcher-modal input'); i.value = 'zzzq no such routine'; i.dispatchEvent(new Event('input', { bubbles: true })); });
          await p.waitForTimeout(400);
      },
      off: closeAllDialogs },
    // The "1 task set to recurring" line under the tasks (recurringBoot) sits on
    // the same list frost as the empty state, and read 2.0-2.2:1 in white at 70%
    // on the default gradient until Dec 2026 — found on a phone, not here. The
    // sample routine has no recurring task, so the line is shown the way
    // recurringBoot shows it, scrolled to the middle of the list, and put back.
    { name: 'recurring line under the tasks, Home', sel: '#recurring-info-link', phone: true,
      on: async (p) => p.evaluate(showRecurringLine), off: async (p) => p.evaluate(hideRecurringLine) },
    { name: 'recurring line under the tasks, Focus View', sel: '#recurring-info-link', phone: true,
      on: async (p) => { await enterFocus(p); await p.evaluate(showRecurringLine); },
      off: async (p) => { await p.evaluate(hideRecurringLine); await leaveFocus(p); } },
    // The toast a task gets when it is made recurring (notifications.js). Its
    // white text read 4.4:1 under a 0.9 fade and "Change Settings" 3.9:1 on a
    // white tint (Dec 2026). The markup is the toast's own, put in the real
    // container.
    { name: 'recurring toast', sel: '.contrast-probe-toast :is(.recurring-task-name, .recurring-info-note, .show-quick-actions, [id^="contrast-probe-settings"])', phone: true, toast: true,
      // It slides and fades in (notificationSlideIn): measured mid-animation,
      // its text read faded, so the pass waits for the toast's own animations.
      // The app's other toasts are hidden while it is measured: they stack
      // above it and dismiss on timers, and one leaving between finding the
      // lines and the screenshot moved the toast out from under them.
      on: async (p) => p.evaluate(async () => {
          document.querySelectorAll('#notification-container > .notification').forEach(o => { o.dataset.contrastHiddenToast = '1'; o.style.display = 'none'; });
          const n = document.createElement('div');
          n.className = 'notification show recurring contrast-probe-toast';
          n.innerHTML = '<div class="main-notification-content"><div class="recurring-task-name">"Call light in reach"</div>'
              + '<span id="contrast-probe-settings">Recurring set to <strong>daily</strong> (Indefinitely)</span>'
              + '<p class="recurring-info-note">Recurring tasks are removed on cycle reset and will reappear on their schedule</p>'
              + '<button class="show-quick-actions">Change Settings</button></div>';
          document.getElementById('notification-container').appendChild(n);
          await Promise.all(n.getAnimations({ subtree: true }).map(a => a.finished.catch(() => {})));
      }),
      off: async (p) => p.evaluate(() => {
          document.querySelectorAll('.contrast-probe-toast').forEach(n => n.remove());
          document.querySelectorAll('[data-contrast-hidden-toast]').forEach(o => { o.style.display = ''; delete o.dataset.contrastHiddenToast; });
      }) },
    // The main menu as it opens, sections collapsed: the date, the Recently
    // Used arrows, the section arrows and the current mode's name beside
    // "Mode Info" were all faded (50-70%) and read 2.4-3.8:1 on its glass, in
    // light or dark (Dec 2026). axe calls glass "incomplete", so no pass saw them.
    { name: 'main menu, sections collapsed', sel: '#current-date, .quick-actions-menu-row .quick-actions-tab, .menu-section.collapsed .menu-section-toggle, .mode-description-toggle .mode-badge', phone: true,
      on: async (p) => {
          await p.evaluate(() => document.querySelector('.menu-button')?.click());
          await p.waitForTimeout(600);
          await p.evaluate(() => {
              window.__modeInfoExpanded = document.getElementById('mode-description-toggle')?.getAttribute('aria-expanded');
              if (window.__modeInfoExpanded === 'true') document.getElementById('mode-description-toggle').click();
              document.querySelector('.mode-description-toggle')?.scrollIntoView({ block: 'center' });
          });
          await p.waitForTimeout(400);
      },
      off: async (p) => {
          await p.evaluate(() => { if (window.__modeInfoExpanded === 'true') document.getElementById('mode-description-toggle')?.click(); window.__modeInfoExpanded = null; });
          await p.evaluate(() => document.getElementById('close-main-menu')?.click());
          await p.waitForTimeout(300);
      } },
    // The recurring panel's instruction line ("Tap a recurring task…") read
    // 3.0-3.2:1 in gray-500, light or dark (Dec 2026). It only shows once a
    // task is recurring, so it is shown in the real panel and hidden again.
    { name: 'recurring panel instruction line', sel: '#recurring-panel-overlay .recurring-panel-hint',
      on: async (p) => {
          await p.evaluate(() => document.getElementById('open-recurring-panel')?.click());
          await p.waitForTimeout(900);
          await p.evaluate(() => { const h = document.querySelector('#recurring-panel-overlay .recurring-panel-hint'); window.__hintHidden = h.classList.contains('hidden'); h.classList.remove('hidden'); });
      },
      off: async (p) => {
          await p.evaluate(() => { const h = document.querySelector('#recurring-panel-overlay .recurring-panel-hint'); if (h && window.__hintHidden) h.classList.add('hidden'); window.__hintHidden = null; });
          await closeAllDialogs(p);
      } },
    // Recent and Frequent are empty for a new user, but by the time this pass
    // runs the theme switching above has been recorded as recent use. The line
    // the panel renders (quickActionsManager) is put in its real slots row,
    // the desktop window's and (phone) the menu's top row, and the row put back.
    { name: 'Quick Actions, nothing recent', sel: '.quick-actions-empty-msg', phone: true,
      on: async (p) => {
          if (await p.evaluate(() => innerWidth < 1024)) { await p.evaluate(() => document.querySelector('.menu-button')?.click()); await p.waitForTimeout(500); }
          await p.evaluate(() => {
              const row = document.getElementById(innerWidth < 1024 ? 'quick-actions-menu-slots' : 'quick-actions-slots');
              window.__quickActionsSlots = [...row.childNodes];
              const msg = document.createElement('div');
              msg.className = 'quick-actions-empty-msg';
              msg.textContent = 'No recent actions yet';
              row.replaceChildren(msg);
          });
      },
      off: async (p) => {
          await p.evaluate(() => {
              const row = document.getElementById(innerWidth < 1024 ? 'quick-actions-menu-slots' : 'quick-actions-slots');
              row.replaceChildren(...(window.__quickActionsSlots || []));
              window.__quickActionsSlots = null;
          });
          if (await p.evaluate(() => innerWidth < 1024)) { await p.evaluate(() => document.getElementById('close-main-menu')?.click()); await p.waitForTimeout(300); }
      } }
];

function measurePriorityEdge() {
    const row = document.querySelector('#taskList .task');
    if (!row) return null;
    const had = row.classList.contains('high-priority');
    const prev = row.style.getPropertyValue('--task-priority-color');
    row.classList.add('high-priority');
    row.style.setProperty('--task-priority-color', '#dc3545');
    const plain = document.querySelector('#taskList .task:not(.high-priority)');
    const cs = getComputedStyle(row);
    const result = {
        width: parseFloat(cs.borderLeftWidth),
        color: cs.borderLeftColor,
        plainWidth: plain ? parseFloat(getComputedStyle(plain).borderLeftWidth) : 0,
        plainColor: plain ? getComputedStyle(plain).borderLeftColor : null
    };
    if (!had) row.classList.remove('high-priority');
    if (prev) row.style.setProperty('--task-priority-color', prev); else row.style.removeProperty('--task-priority-color');
    return result;
}

// The glass surfaces checked per view. Gated in High Contrast only: outside it
// the glass look is a design choice (the default theme's status bubble sits
// near 2:1 by design), and that is not what this asserts. `everyTheme` gates
// one in every theme: the Home View eye button's white glyph read 1.89:1 on
// the default light gradient until Dec 2026, and Focus View's action button
// 2.9:1, unseen because only High Contrast was gated.
const GLASS_TARGETS = [
    { name: 'status bubble text', sel: '#help-window p', min: 4.5 },
    { name: 'Quick Actions tabs', sel: '#quick-actions-window .quick-actions-tab', min: 4.5 },
    { name: 'Complete / Clear button text', sel: '#completeAll', min: 4.5 },
    { name: 'Focus View button (icon)', sel: '#focus-mode-btn', min: 3, everyTheme: true },
    // Focus View's own controls, white on the Help line's frost since Dec 2026
    // (focus-mode.css). This measure does not see Focus View's dimming, so it
    // reads them LOWER than the screen does (default 3.9:1, measured 8.1+ on
    // the pixels): it catches white on a light glass (the old default read
    // 1.6-1.7:1 here), not a dark glyph on the dimmed page.
    { name: 'Focus View ⋯ button (icon)', sel: '#focus-mode-menu-btn', min: 3, everyTheme: true },
    { name: 'Focus View × button (icon)', sel: '#focus-mode-exit-btn', min: 3, everyTheme: true },
    { name: 'Focus View action button (icon)', sel: '#focus-action-btn', min: 3, everyTheme: true },
    { name: 'Focus View action caption', sel: '#focus-action-btn', pseudo: '::after', min: 4.5 },
    { name: 'routine title', sel: '#mini-cycle-title', min: 4.5 }
];
// A mode's description, while the Help window shows it (see the pass in run()).
const MODE_DESCRIPTION_TARGETS = [
    { name: 'mode description title', sel: '#help-window .mode-help-content h4', min: 4.5 },
    { name: 'mode description text', sel: '#help-window .mode-help-content p', min: 4.5 }
];
// Runs in the page. Picks `mode` in the real mode menu (null: only reports the
// mode that is picked now). Returns the mode that was picked before.
function switchMode(mode) {
    const menu = document.getElementById('mode-selector');
    if (!menu) return null;
    const before = menu.value;
    if (mode && mode !== before) {
        menu.value = mode;
        menu.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return before;
}
// Every line of text on the Welcome Screen (modules/ui/titleScreen.js).
const WELCOME_SCREEN_LINES = '#title-screen :is(.first-run-wordmark, .first-run-descriptor, .first-run-headline, .first-run-tagline, .first-run-btn, #title-screen-close, .first-run-tip-header, .first-run-tip-text, .first-run-restore, .first-run-links a, .first-run-links span:not(.first-run-links-sep))';

// Every line of text on the tutorial card (onboardingCarousel.js), measured on pixels.
const TUTORIAL_CARD_LINES = '#first-run-welcome :is(.first-run-welcome__title, .first-run-welcome__message > p, .first-run-welcome__cta, #first-run-welcome-dismiss)';

const BANNER_TARGETS = [
    { name: 'onboarding banner title', sel: '#first-run-welcome .first-run-welcome__title', min: 4.5 },
    { name: 'onboarding banner text', sel: '#first-run-welcome .first-run-welcome__message', min: 4.5 },
    { name: 'onboarding banner Skip', sel: '#first-run-welcome-dismiss', min: 4.5 }
];

// ── The badge dialogs, locked and unlocked, on real pixels ──
// Achievements (the list) and the detail a badge opens. Unlocked details are
// painted per reward (data-reward), the list swaps its upcoming cards for
// unlocked ones, and both sit on glass over the page, so axe cannot judge them
// and the dialog pass above only opened the list, all locked, in two themes.
// Every theme state at phone width: all locked (with some progress, so the
// bars and "remaining" lines show), then all five unlocked. The saved
// achievements are put back afterwards. Pass null to setAchievementState to read only.
const BADGE_MILESTONES = [5, 25, 50, 75, 100];

// Runs in the page: flag the text of `sel` that its scroll box shows in full
// (a line scrolled under the box's edge would be measured against the
// backdrop), and report whether the box can scroll further. Lines are kept
// across scroll steps by text, so each is measured clear of the edges at
// some step.
function markDialogText(sel) {
    document.querySelectorAll('[data-cx-text]').forEach(n => n.removeAttribute('data-cx-text'));
    const root = document.querySelector(sel);
    if (!root) return { marked: -1 };
    let marked = 0;
    for (const el of root.querySelectorAll('*')) {
        // Emoji and glyph marks are pictures, not text: they keep their own colours.
        if (el.closest('.badge-coin-emoji, .achievement-card-emoji, .achievement-legend-bullet, .history-event-icon, .history-empty-emoji, .cleared-entry-checkbox, #notification-container, .notification, .long-press-hint')) continue;
        if (![...el.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) continue;
        const r = el.getBoundingClientRect();
        let shown = r.width > 0 && r.height > 0;
        for (let p = el.parentElement; p && shown; p = p.parentElement) {
            if (!/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowY)) continue;
            const pr = p.getBoundingClientRect();
            // 4px clear of the edge: the Close bar's focus ring overlaps the
            // bottom of the list, and a line there read the ring's blue.
            if (r.top < pr.top + 4 || r.bottom > pr.bottom - 4) shown = false;
        }
        if (shown) { el.setAttribute('data-cx-text', ''); marked++; }
    }
    const box = [...root.querySelectorAll('*')].find(n => /(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1);
    return { marked, more: !!box && box.scrollTop + box.clientHeight < box.scrollHeight - 1 };
}
function scrollDialog(sel) {
    const root = document.querySelector(sel);
    const box = root && [...root.querySelectorAll('*')].find(n => /(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1);
    // Instant, so the lines flagged next are where the screenshot finds them.
    if (box) { box.style.scrollBehavior = 'auto'; box.scrollTop += Math.max(40, box.clientHeight * 0.6); }
}

// Every text line of an open dialog, scrolled through; the worst reading per line.
async function measureDialogText(page, sel, { alsoHide = '' } = {}) {
    const byText = new Map();
    for (let step = 0; step < 12; step++) {
        const { marked, more } = await page.evaluate(markDialogText, sel);
        if (marked < 0) throw new Error(`${sel} is not open`);
        for (const l of await measureEmptyLines(page, `${sel} [data-cx-text]`, { ownText: true, alsoHide })) {
            const had = byText.get(l.text);
            if (!had || l.ratio < had.ratio) byText.set(l.text, l);
        }
        if (!more) break;
        await page.evaluate(scrollDialog, sel);
        await page.waitForTimeout(150);
    }
    await page.evaluate(() => document.querySelectorAll('[data-cx-text]').forEach(n => n.removeAttribute('data-cx-text')));
    return [...byText.values()];
}

// Runs in the page: put achievements and progress into the app's own state
// (the AppState instance coreBoot made — see readStateReadinessInPage in the
// journeys), and hand back what was there.
async function setAchievementState(next) {
    const url = (p) => (globalThis.__MC_MODULE_MAP && globalThis.__MC_MODULE_MAP[p]) || `${p}?v=${globalThis.APP_VERSION}`;
    const { getStateManager } = await import(url('/modules/core/appState.js'));
    const AppState = getStateManager();
    const was = JSON.parse(JSON.stringify({ achievements: AppState.get().achievements, userProgress: AppState.get().userProgress }));
    if (next) {
        await AppState.update(state => {
            state.achievements = next.achievements;
            state.userProgress = next.userProgress;
        }, true);
    }
    return was;
}

async function runBadgeDialogPass(page, serious) {
    console.log(`\n${colors.bold}— Badge dialogs —${colors.reset}`);
    await unlockVocabThemes(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const now = Date.now();
    const PHASES = [
        { name: 'locked', details: [5, 100], state: (was) => ({
            achievements: { ...(was.achievements || {}), unlocked: [] },
            userProgress: { ...(was.userProgress || {}), cyclesCompleted: 3, totalTasksCompleted: 12 } }) },
        { name: 'unlocked', details: BADGE_MILESTONES, state: (was) => ({
            achievements: { ...(was.achievements || {}), unlocked: ['milestone-5', 'milestone-25', 'milestone-50', 'milestone-75', 'milestone-100'].map((milestoneId, i) => ({ milestoneId, unlockedAt: now - i * 86400000, unlockedVia: i % 2 ? 'tasks' : 'cycles' })) },
            userProgress: { ...(was.userProgress || {}), cyclesCompleted: 120, totalTasksCompleted: 600 } }) }
    ];
    let saved = null;
    try {
        for (const theme of [...THEMES, ...VOCAB_THEMES]) {
            await closeAllDialogs(page);
            if (theme.vocab) await applyVocabTheme(page, theme);
            else await applyThemeState(page, theme);
            for (const phase of PHASES) {
                if (!saved) saved = await page.evaluate(setAchievementState, null);
                await page.evaluate(setAchievementState, phase.state(saved));
                const targets = [
                    { what: 'achievements list', sel: '#achievements-modal-dialog[open]', open: () => document.getElementById('achievement-badges-btn').click() },
                    ...phase.details.map(m => ({ what: `badge ${m} detail`, sel: '#badge-detail-overlay[open]', open: new Function(`document.querySelector('.badge[data-milestone="${m}"]').click();`) }))
                ];
                for (const t of targets) {
                    const label = `${theme.name} / ${phase.name} / ${t.what}`;
                    try {
                        await closeAllDialogs(page);
                        await page.evaluate(t.open);
                        await page.waitForSelector(t.sel, { timeout: 6000 });
                        await page.waitForTimeout(700);   // fade and scale-in settle
                        const lines = await measureDialogText(page, t.sel);
                        if (!lines.length) { console.log(`   ${colors.red}❌ ${label}: no text measured${colors.reset}`); serious.push(`${label}: no text measured`); continue; }
                        const failing = lines.filter(l => l.ratio < l.min);
                        const worst = lines.reduce((a, b) => (b.ratio / b.min < a.ratio / a.min ? b : a));
                        if (!failing.length) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${lines.length} lines, worst "${worst.text}" ${worst.ratio.toFixed(2)}:1 (min ${worst.min}:1)${colors.reset}`);
                        for (const l of failing) {
                            const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                            console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`);
                            serious.push(`${label}: ${line}`);
                        }
                    } catch (e) {
                        console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message.split('\n')[0]}${colors.reset}`);
                        serious.push(`${label}: not measured (${e.message.split('\n')[0]})`);
                    }
                }
            }
        }
    } finally {
        await closeAllDialogs(page).catch(() => {});
        if (saved) await page.evaluate(setAchievementState, saved).catch(() => {});
        await applyVocabTheme(page, { vocab: 'classic', dark: false }).catch(() => {});
        await page.setViewportSize({ width: 1280, height: 900 });
    }
}

// ── History, on real pixels ──
// The same treatment as the badge dialogs: cards and metadata on the themed
// glass, which axe calls "incomplete" and the dialog pass therefore never
// failed. Seeded with every kind of event the list draws (a cycle with the
// checked/button split, a clear with its names, a rename, a priority, a theme,
// an undo, across Today / Yesterday / Earlier) and cleared tasks carrying every
// tag (priority, due date, reminders, recurring, mode), then measured on the
// Events tab, the Cleared Tasks tab, and Recreate mode with one task selected.
// The active routine's history and cleared list are put back afterwards.
async function setHistoryState(seed) {
    const url = (p) => (globalThis.__MC_MODULE_MAP && globalThis.__MC_MODULE_MAP[p]) || `${p}?v=${globalThis.APP_VERSION}`;
    const { getStateManager } = await import(url('/modules/core/appState.js'));
    const AppState = getStateManager();
    const id = AppState.get().appState.activeRoutineId;
    const r = AppState.get().data.routine[id];
    const was = JSON.parse(JSON.stringify({ history: r.history, clearedTasks: r.clearedTasks }));
    let next = seed;
    if (seed === 'demo') {
        const now = Date.now(), day = 86400000;
        const ev = (type, details, at) => ({ id: `evt-cx-${type}-${at}`, type, timestamp: now - at, details });
        next = {
            history: { maxEvents: (was.history && was.history.maxEvents) || 100, events: [
                ev('cycle_completed', { cycleCount: 12, manualCount: 2, autoCount: 1, manualNames: ['Stretch', 'Water plants'], autoNames: ['Journal'] }, 60000),
                ev('tasks_cleared', { tasksCleared: 3, clearedNames: ['Buy milk', 'Call the bank'] }, 120000),
                ev('task_edited', { oldName: 'Run', newName: 'Run 5k' }, 180000),
                ev('task_priority_set', { taskName: 'Pay rent', priority: 'high' }, 240000),
                ev('achievement_unlocked', { achievementId: 'milestone-5', achievementName: 'Habit Tracker' }, day + 1000),
                ev('task_added', { taskName: 'Meditate' }, day + 2000),
                ev('theme_changed', { themeName: 'Fitness' }, 3 * day),
                ev('undo', { description: 'Mode changed' }, 3 * day + 1000),
                ev('tasks_removed_on_reset', { count: 2, taskNames: ['Old task', 'Another'] }, 4 * day)
            ] },
            clearedTasks: { autoPruneEnabled: true, totalCleared: 2, entries: [
                { id: 'cx-cleared-1', taskText: 'Renew passport', clearedAt: now - 3600000, priority: 'high', dueDate: new Date(now + 5 * day).toISOString().slice(0, 10), remindersEnabled: true, recurring: true, clearedInMode: 'todo' },
                { id: 'cx-cleared-2', taskText: 'Clean the gutters', clearedAt: now - 2 * day, clearedInMode: 'cycle' }
            ] }
        };
    }
    if (next) {
        await AppState.update(state => {
            const routine = state.data.routine[id];
            routine.history = next.history;
            routine.clearedTasks = next.clearedTasks;
        }, true);
    }
    return was;
}

async function runHistoryDialogPass(page, serious) {
    console.log(`\n${colors.bold}— History —${colors.reset}`);
    await unlockVocabThemes(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const SEL = '#history-modal-dialog[open]';
    const VIEWS = [
        { what: 'events', go: () => document.querySelector('#history-modal-dialog .history-tab[data-tab="events"]').click() },
        { what: 'cleared tasks', go: () => document.querySelector('#history-modal-dialog .history-tab[data-tab="cleared"]').click() },
        { what: 'recreate mode', go: () => {
            document.querySelector('#history-modal-dialog .history-action-btn').click();
            document.querySelector('#history-modal-dialog .cleared-entry')?.click();
        } }
    ];
    let saved = null;
    try {
        saved = await page.evaluate(setHistoryState, 'demo');
        for (const theme of [...THEMES, ...VOCAB_THEMES]) {
            await closeAllDialogs(page);
            if (theme.vocab) await applyVocabTheme(page, theme);
            else await applyThemeState(page, theme);
            try {
                await page.evaluate(() => document.getElementById('history-btn').click());
                await page.waitForSelector(SEL, { timeout: 6000 });
                await page.waitForTimeout(500);
            } catch (e) {
                console.log(`   ${colors.red}❌ ${theme.name} / history did not open${colors.reset}`);
                serious.push(`${theme.name} / history: did not open`);
                continue;
            }
            for (const v of VIEWS) {
                const label = `${theme.name} / history: ${v.what}`;
                try {
                    await page.evaluate(v.go);
                    await page.waitForTimeout(500);
                    await page.evaluate(() => document.querySelector('#history-modal-dialog .history-modal-content').scrollTop = 0);
                    const lines = await measureDialogText(page, SEL);
                    if (lines.length < 5) throw new Error(`only ${lines.length} lines found`);
                    const failing = lines.filter(l => l.ratio < l.min);
                    const worst = lines.reduce((a, b) => (b.ratio / b.min < a.ratio / a.min ? b : a));
                    if (!failing.length) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${lines.length} lines, worst "${worst.text}" ${worst.ratio.toFixed(2)}:1 (min ${worst.min}:1)${colors.reset}`);
                    for (const l of failing) {
                        const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                        console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`);
                        serious.push(`${label}: ${line}`);
                    }
                } catch (e) {
                    console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message.split('\n')[0]}${colors.reset}`);
                    serious.push(`${label}: not measured (${e.message.split('\n')[0]})`);
                }
            }
            // Leave Recreate mode the user's way before closing.
            await page.evaluate(() => document.querySelector('#history-modal-dialog .history-footer .btn-secondary')?.click());
            await page.waitForTimeout(200);
        }
    } finally {
        await closeAllDialogs(page).catch(() => {});
        if (saved) await page.evaluate(setHistoryState, saved).catch(() => {});
        await applyVocabTheme(page, { vocab: 'classic', dark: false }).catch(() => {});
        await page.setViewportSize({ width: 1280, height: 900 });
    }
}

// The About dialog sits on glass, so axe marks its text "incomplete" and never
// judges it: until Dec 2026 its links (#17a2b8, 2.1:1) and the faded footer
// (1.3:1) shipped on light themes with the gate green. Every theme at phone
// width, every line measured on the pixels under it.
async function runAboutDialogPass(page, serious) {
    console.log(`\n${colors.bold}— About —${colors.reset}`);
    await unlockVocabThemes(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const SEL = '#about-modal[open]';
    try {
        for (const theme of [...THEMES, ...VOCAB_THEMES]) {
            await closeAllDialogs(page);
            if (theme.vocab) await applyVocabTheme(page, theme);
            else await applyThemeState(page, theme);
            const label = `${theme.name} / about`;
            try {
                // The user's way in: the menu, then its About button.
                await page.evaluate(() => document.querySelector('.menu-button').click());
                await page.waitForTimeout(400);
                await page.evaluate(() => document.getElementById('open-about-modal').click());
                await page.waitForSelector(SEL, { timeout: 6000 });
                await page.waitForTimeout(500);
                // Focus lands on the first link; its ring is not the line's background.
                await page.evaluate(() => document.activeElement?.blur());
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label} did not open${colors.reset}`);
                serious.push(`${label}: did not open`);
                continue;
            }
            try {
                const lines = await measureDialogText(page, SEL);
                if (lines.length < 8) throw new Error(`only ${lines.length} lines found`);
                const failing = lines.filter(l => l.ratio < l.min);
                const worst = lines.reduce((a, b) => (b.ratio / b.min < a.ratio / a.min ? b : a));
                if (!failing.length) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${lines.length} lines, worst "${worst.text}" ${worst.ratio.toFixed(2)}:1 (min ${worst.min}:1)${colors.reset}`);
                for (const l of failing) {
                    const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                    console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`);
                    serious.push(`${label}: ${line}`);
                }
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message.split('\n')[0]}${colors.reset}`);
                serious.push(`${label}: not measured (${e.message.split('\n')[0]})`);
            }
            // About opens over the menu; leave by both, as a user would.
            await closeAllDialogs(page);
            await page.evaluate(() => document.getElementById('close-main-menu')?.click());
            await page.waitForTimeout(300);
        }
    } finally {
        await closeAllDialogs(page).catch(() => {});
        await applyVocabTheme(page, { vocab: 'classic', dark: false }).catch(() => {});
        await page.setViewportSize({ width: 1280, height: 900 });
    }
}

// The Home View onboarding walkthrough (Dec 2026): Welcome Screen → "How cycles
// work" for a returning user in Home View. It is a plain <div role="dialog">,
// so the dialog pass (which waits for dialog[open]) never saw it, and the
// banner pass below replays it from Focus View, where the banner shows
// instead. Dark mode had near-white task names on a white demo card and a grey
// Back button with blue text. Every text line of each step on its pixels, the
// demo's SVG task names and the "Try it yourself!" card included; reduced motion holds the animations still,
// and the tour picture's cursor (a pointer drawn over the Start Tour button) is
// hidden, since it is not what the text sits on.
async function runOnboardingReplayPass(page, serious) {
    console.log(`\n${colors.bold}— Onboarding walkthrough (Home View) —${colors.reset}`);
    await unlockVocabThemes(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(400);
    const SEL = '#onboarding-modal';
    const STEP_MIN_LINES = [5, 9, 5];
    try {
        for (const theme of [...THEMES, ...VOCAB_THEMES]) {
            await closeAllDialogs(page);
            if (theme.vocab) await applyVocabTheme(page, theme);
            else await applyThemeState(page, theme);
            const label = `${theme.name} / onboarding walkthrough`;
            try {
                await page.evaluate(() => { if (document.body.classList.contains('focus-mode')) document.getElementById('focus-mode-exit-btn')?.click(); });
                await page.waitForFunction(() => !document.body.classList.contains('focus-mode'), null, { timeout: 5000 });
                await page.evaluate(() => document.getElementById('menu-open-title-screen').click());
                await page.waitForSelector('#title-screen-how-cycles-work', { timeout: 5000 });
                await page.evaluate(() => document.getElementById('title-screen-how-cycles-work').click());
                await page.waitForSelector(`${SEL} .onboarding-content`, { timeout: 8000 });
                await page.waitForTimeout(400);
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label} did not open: ${e.message.split('\n')[0]}${colors.reset}`);
                serious.push(`${label}: did not open`);
                continue;
            }
            try {
                for (let step = 0; step < 3; step++) {
                    const demoTask = await page.evaluate(() => document.querySelector('#onboarding-modal .cycle-anim-task-text')?.textContent.trim() || null);
                    const lines = await measureDialogText(page, SEL, { alsoHide: '.tour-anim-cursor { visibility: hidden !important; }' });
                    const where = `${label}, step ${step + 1}`;
                    if (lines.length < STEP_MIN_LINES[step]) throw new Error(`step ${step + 1}: only ${lines.length} lines found`);
                    if (demoTask && !lines.some(l => l.text === demoTask)) throw new Error(`step ${step + 1}: the demo's "${demoTask}" was not measured`);
                    const failing = lines.filter(l => l.ratio < l.min);
                    const worst = lines.reduce((a, b) => (b.ratio / b.min < a.ratio / a.min ? b : a));
                    if (!failing.length) console.log(`   ${colors.green}✅${colors.reset} ${where} ${colors.gray}${lines.length} lines, worst "${worst.text}" ${worst.ratio.toFixed(2)}:1 (min ${worst.min}:1)${colors.reset}`);
                    for (const l of failing) {
                        const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                        console.log(`   ${colors.red}❌ ${where} ${line}${colors.reset}`);
                        serious.push(`${where}: ${line}`);
                    }
                    if (step === 1) {
                        // "Try it yourself!" swaps the animation for a card you tick.
                        await page.evaluate(() => document.querySelector('#onboarding-modal .onboarding-try-btn').click());
                        await page.waitForSelector(`${SEL} .cycle-demo-task-text`, { timeout: 3000 });
                        const tryTask = await page.evaluate(() => document.querySelector('#onboarding-modal .cycle-demo-task-text').textContent.trim());
                        const tryLines = await measureDialogText(page, SEL);
                        const tryWhere = `${label}, step 2 (Try it yourself)`;
                        if (!tryLines.some(l => l.text === tryTask)) throw new Error(`Try it yourself: "${tryTask}" was not measured`);
                        const tryFailing = tryLines.filter(l => l.ratio < l.min);
                        if (!tryFailing.length) console.log(`   ${colors.green}✅${colors.reset} ${tryWhere} ${colors.gray}${tryLines.length} lines${colors.reset}`);
                        for (const l of tryFailing) {
                            const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                            console.log(`   ${colors.red}❌ ${tryWhere} ${line}${colors.reset}`);
                            serious.push(`${tryWhere}: ${line}`);
                        }
                    }
                    if (step < 2) {
                        await page.evaluate(() => document.getElementById('onboarding-next').click());
                        await page.waitForTimeout(400);
                    }
                }
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message.split('\n')[0]}${colors.reset}`);
                serious.push(`${label}: not measured (${e.message.split('\n')[0]})`);
            } finally {
                // A replay's Skip only closes it.
                await page.evaluate(() => document.getElementById('onboarding-skip')?.click());
                await page.waitForFunction(() => !document.getElementById('onboarding-modal'), null, { timeout: 5000 }).catch(() => {});
                await page.waitForTimeout(300);
            }
        }
    } finally {
        await page.evaluate(() => document.getElementById('onboarding-skip')?.click()).catch(() => {});
        await page.emulateMedia({ reducedMotion: null });
        await applyVocabTheme(page, { vocab: 'classic', dark: false }).catch(() => {});
        await page.setViewportSize({ width: 1280, height: 900 });
    }
}

// A dialog's switches, each in the state it is in (Reminders' start off,
// Personalization's Help Window on): edge against the window. Inside the open
// dialog: some selectors are lists ("A, B"), so "${sel} .toggle-switch" would
// match the dialog itself.
async function measureDialogSwitches(page, dlg, label, serious) {
    const dialogRoot = await page.$(dlg.selector);
    const switches = dialogRoot ? await dialogRoot.$$('.toggle-switch') : [];
    for (const [i, sw] of switches.entries()) {
        const box = await sw.boundingBox();
        if (!box || box.width < 10 || !(await sw.isVisible())) continue;
        const png = (await page.screenshot({ clip: { x: box.x - SWITCH_PAD, y: box.y - SWITCH_PAD, width: box.width + SWITCH_PAD * 2, height: box.height + SWITCH_PAD * 2 } })).toString('base64');
        const on = await sw.evaluate(el => !!el.querySelector('input')?.checked);
        const m = await page.evaluate(switchEdgeContrast, { png, w: box.width, h: box.height, pad: SWITCH_PAD });
        const line = `switch ${i + 1} (${on ? 'on' : 'off'}) edge ${m.ratio.toFixed(2)}:1 (min 3:1; ${m.edge} on ${m.outside})`;
        if (m.ratio >= 3) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
        else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${line}`); }
    }
}

// The dialog pass: every dialog in DIALOGS, opened through its real button in
// each of the given themes, and judged on its own (axe scoped to it). The
// main run gives it the default look and dark mode; CONTRAST_ONLY=presets
// gives it every colour preset and the user-colour case (Jan 2027: the task
// options customizer read 2.2-3.9:1 on eight of nine presets, and no run had
// ever opened a dialog under one).
async function runDialogPass(page, serious, themes, allViewClasses) {
    for (const theme of themes) {
        await page.evaluate((viewOff) => document.body.classList.remove(...viewOff), allViewClasses);
        await applyThemeState(page, theme);
        for (const dlg of DIALOGS) {
            const label = `${theme.name} / dialog: ${dlg.name}`;
            try {
                await closeAllDialogs(page);
                await page.evaluate(`(async () => { ${dlg.open} })()`);
                await page.waitForFunction((sel) => !!document.querySelector(sel), dlg.selector, { timeout: 6000 });
                await page.waitForTimeout(400);
                const results = await new AxeBuilder({ page }).include(dlg.selector).withRules(['color-contrast']).analyze();
                const failing = results.violations.flatMap(v => v.nodes.map(n => ({ impact: n.impact || v.impact, target: n.target.join(' '), summary: (n.failureSummary || '').split('\n').find(l => /contrast/.test(l)) || '' })));
                await measureDialogSwitches(page, dlg, label, serious);
                if (failing.length === 0) console.log(`   ${colors.green}✅${colors.reset} ${label}`);
                else {
                    console.log(`   ${colors.red}❌ ${label}${colors.reset} ${failing.length} failing node(s)`);
                    failing.slice(0, 8).forEach(v => console.log(`      ${colors.red}${v.impact}${colors.reset} ${v.target}${colors.gray} — ${v.summary.trim().slice(0, 140)}${colors.reset}`));
                    failing.forEach(v => { if (v.impact === 'serious' || v.impact === 'critical') serious.push(`${label}: ${v.target}`); });
                }
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label} did not open: ${e.message.split('\n')[0]}${colors.reset}`);
                serious.push(`${label}: did not open`);
            } finally {
                if (dlg.after) {
                    await closeAllDialogs(page);
                    await page.evaluate(`(async () => { ${dlg.after} })()`);
                    await page.waitForTimeout(900);
                }
            }
        }
        await closeAllDialogs(page);
    }
}

// Runs in the page: the worst ratio of each line over its own pixels, all read
// from ONE shot of the viewport. measureEmptyLines takes a shot per line box,
// which is minutes per window; this pass opens 300.
async function worstLinesOverShot({ png, lines }) {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const scale = img.width / innerWidth;
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return lines.map(({ fg, rects }) => {
        let worst = Infinity, at = null;
        for (const q of rects) {
            const x = Math.ceil(q.x * scale), y = Math.ceil(q.y * scale);
            const w = Math.floor((q.x + q.width) * scale) - x, h = Math.floor((q.y + q.height) * scale) - y;
            if (w < 1 || h < 1 || x + w > img.width || y + h > img.height) continue;
            const d = ctx.getImageData(x, y, w, h).data;
            for (let i = 0; i < d.length; i += 4) {
                const r = d[i], g = d[i + 1], b = d[i + 2];
                const lt = lum(fg.r * fg.a + r * (1 - fg.a), fg.g * fg.a + g * (1 - fg.a), fg.b * fg.a + b * (1 - fg.a));
                const lb = lum(r, g, b);
                const ratio = (Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05);
                if (ratio < worst) { worst = ratio; at = `rgb(${r}, ${g}, ${b})`; }
            }
        }
        return { worst, at };
    });
}

// measureDialogText, one shot per scroll step (see worstLinesOverShot).
async function measureDialogTextOneShot(page, sel) {
    const byText = new Map();
    for (let step = 0; step < 12; step++) {
        const { marked, more } = await page.evaluate(markDialogText, sel);
        if (marked < 0) throw new Error(`${sel} is not open`);
        await page.waitForTimeout(150);
        const lines = await page.evaluate(probeTextLines, { sel: `:is(${sel}) [data-cx-text]`, ownText: true });
        if (lines.length) {
            const tag = await page.addStyleTag({ content: EMPTY_HIDE_TEXT });
            await page.waitForTimeout(80);
            let readings;
            try {
                const png = (await page.screenshot()).toString('base64');
                readings = await page.evaluate(worstLinesOverShot, { png, lines: lines.map(l => ({ fg: l.fg, rects: l.rects })) });
            } finally {
                await tag.evaluate(n => n.remove());
            }
            lines.forEach((l, i) => {
                if (!isFinite(readings[i].worst)) return;
                l.ratio = readings[i].worst; l.at = readings[i].at;
                const had = byText.get(l.text);
                if (!had || l.ratio < had.ratio) byText.set(l.text, l);
            });
        }
        if (!more) break;
        await page.evaluate(scrollDialog, sel);
        await page.waitForTimeout(150);
    }
    await page.evaluate(() => document.querySelectorAll('[data-cx-text]').forEach(n => n.removeAttribute('data-cx-text')));
    return [...byText.values()];
}

// The dialog pass on real pixels (Jan 2027), CONTRAST_ONLY=themes: every
// dialog in DIALOGS under the four unlockable themes, light and dark, with the
// default look and dark mode first as a baseline. A vocab theme re-points the
// brand blues inside a dialog and paints a gradient behind it, so axe calls
// every line "incomplete" and the dialog pass above cannot fail one: under
// Habit Tracker the customizer's section headings read 2.2-2.8:1 and no run
// said so. Each line is its colour over the pixels under it (worst pixel), so
// a line with a colour emoji in it reads low against the emoji: check a
// finding's "worst over" colour before believing it. Not part of a whole run.
async function runDialogPixelPass(page, serious) {
    console.log(`\n${colors.bold}— Dialogs on pixels, unlockable themes —${colors.reset}`);
    await unlockVocabThemes(page);
    const themes = [...THEMES.filter(t => t.name === 'default' || t.name === 'dark mode'), ...VOCAB_THEMES];
    try {
        for (const theme of themes) {
            await closeAllDialogs(page);
            if (theme.vocab) await applyVocabTheme(page, theme);
            else await applyThemeState(page, theme);
            // About is left to its own pass (runAboutDialogPass: every theme, phone
            // width, opened over the menu); at this width none of its lines sits
            // clear of its scroll box, so nothing would be measured here.
            for (const dlg of DIALOGS.filter(d => d.name !== 'about')) {
                const label = `${theme.name} / dialog: ${dlg.name}`;
                try {
                    await closeAllDialogs(page);
                    await page.evaluate(`(async () => { ${dlg.open} })()`);
                    await page.waitForFunction((sel) => !!document.querySelector(sel), dlg.selector, { timeout: 6000 });
                    await page.waitForTimeout(700);   // fade and scale-in settle
                    const lines = await measureDialogTextOneShot(page, dlg.selector);
                    if (!lines.length) { console.log(`   ${colors.red}❌ ${label}: no text measured${colors.reset}`); serious.push(`${label}: no text measured`); continue; }
                    const failing = lines.filter(l => l.ratio < l.min && !l.inactive);
                    const inactive = lines.filter(l => l.ratio < l.min && l.inactive);
                    const worst = lines.reduce((a, b) => (b.ratio / b.min < a.ratio / a.min ? b : a));
                    if (!failing.length) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${lines.length} lines, worst "${worst.text}" ${worst.ratio.toFixed(2)}:1 (min ${worst.min}:1)${inactive.length ? `; ${inactive.length} switched-off control(s) not judged` : ''}${colors.reset}`);
                    for (const l of failing) {
                        const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, rgba(${l.fg.r}, ${l.fg.g}, ${l.fg.b}, ${l.fg.a.toFixed(2)}) worst over ${l.at})`;
                        console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`);
                        serious.push(`${label}: ${line}`);
                    }
                    await measureDialogSwitches(page, dlg, label, serious);
                } catch (e) {
                    console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message.split('\n')[0]}${colors.reset}`);
                    serious.push(`${label}: not measured (${e.message.split('\n')[0]})`);
                } finally {
                    if (dlg.after) {
                        await closeAllDialogs(page).catch(() => {});
                        await page.evaluate(`(async () => { ${dlg.after} })()`).catch(() => {});
                        await page.waitForTimeout(900);
                    }
                }
            }
        }
    } finally {
        await closeAllDialogs(page).catch(() => {});
        await applyVocabTheme(page, { vocab: 'classic', dark: false }).catch(() => {});
    }
}

// The empty-state pass, on its own so CONTRAST_ONLY=empty can run it alone
// (CONTRAST_EMPTY=<part of an entry name> narrows it to those entries).
async function runEmptyStatePass(page, serious) {
    // Empty-state pass (Dec 2026): every "nothing here" line, in every
    // theme state, on the pixels actually under it (measureEmptyLines).
    // Desktop for all of them; at phone width the ones whose surface
    // changes there (the routine card, the menu's Quick Actions row). An
    // empty state that does not come on screen fails: a pass that quietly
    // measures nothing is how these went unseen.
    await unlockVocabThemes(page);
    for (const size of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'phone', width: 390, height: 844 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(400);
        for (const theme of [...THEMES, ...VOCAB_THEMES]) {
            if (theme.vocab) await applyVocabTheme(page, theme);
            else await applyThemeState(page, theme);
            for (const state of EMPTY_STATES.filter(e => (size.name === 'desktop' || e.phone) && (!EMPTY_FILTER || e.name.includes(EMPTY_FILTER)))) {
                const label = `${theme.name} / ${size.name} / ${state.name}`;
                let lines = [];
                try {
                    await state.on(page);
                    lines = await measureEmptyLines(page, state.sel, { keepToasts: !!state.toast });
                } finally {
                    await state.off(page);
                }
                if (!lines.length) { console.log(`   ${colors.red}❌ ${label}: not shown${colors.reset}`); serious.push(`${label}: not shown`); continue; }
                for (const l of lines) {
                    const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                    if (l.ratio >= l.min) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                    else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${line}`); }
                }
            }
        }
        // Back to Classic, so the next size's presets are not painted under a vocab theme.
        await applyVocabTheme(page, { vocab: 'classic', dark: false });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
}

// The Task Timer plugin (Dec 2026): its line in the Help window and the time on
// the task row (where the times show by default), its strip under the task list
// (the "Show timer strip" setting), each in Home View and Focus View, and its
// Times tab in the History modal (its own Timer History dialog until the tab
// replaced it). The line, the strip and the tab sit on glass, so axe never
// judges them; until Dec 2026 the dates and notes were --theme-text-muted
// (3.2:1 on the light glass, 2.7:1 on Ocean). Turned on and run the user's way:
// the plugin added from a task's customizer, a timer started from the task, one
// cycle finished so the tab has a full entry, then timing again. Every theme is
// measured with the strip off (line and task time), then the strip is switched
// on in the customizer and every theme is measured again (strip and Times tab).
// The strip's History button opens the modal on the Times tab. The entries are
// <details>; they are opened so the per-task rows are measured too.
async function runTaskTimerPass(page, serious) {
    console.log(`\n${colors.bold}— Task Timer —${colors.reset}`);
    await unlockVocabThemes(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const STRIP = '.task-timer-strip';
    const LINE = '#help-window .task-timer-line';
    const NOTE = '#taskList .task-timer-note';
    const COUNTDOWN = '#taskList .task-timer-countdown';
    const SET_DIALOG = 'dialog.countdown-dialog[open]';
    const HISTORY = '#history-modal-dialog[open]';
    const TIMES = `${HISTORY} .task-timer-history`;
    const startTimer = () => page.evaluate(() => document.querySelector('#taskList .task .plugin-task-btn').click());
    // The strip is not in a scroll box, but #app-container (overflow hidden, the
    // header's height) is its ancestor, so markDialogText would read every line
    // as scrolled out of view. Its lines are flagged here and measured in place.
    // The readout's spans paint no background, so for the background shot they
    // are hidden outright: the task name starts with the task's emoji (🧼 read
    // as 1.1-3.5:1 against its own text). A checkpoint save redraws the strip
    // and drops the flags, so a short read is taken again. The Help window line
    // and the task time are read the same way (the task time is in the scrolling
    // list, the line under the same #app-container).
    const stripLines = async (sel, minLines) => {
        let lines = [];
        for (let attempt = 0; attempt < 3 && lines.length < minLines; attempt++) {
            await page.evaluate(s => {
                document.querySelectorAll('[data-cx-text]').forEach(n => n.removeAttribute('data-cx-text'));
                for (const el of document.querySelector(s)?.querySelectorAll('*') || []) {
                    if ([...el.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) el.setAttribute('data-cx-text', '');
                }
            }, sel);
            try { lines = await measureEmptyLines(page, `${sel} [data-cx-text]`, { ownText: true, alsoHide: ` ${sel} .task-timer-readout * { visibility: hidden !important; }` }); }
            finally { await page.evaluate(() => document.querySelectorAll('[data-cx-text]').forEach(n => n.removeAttribute('data-cx-text'))); }
        }
        return lines;
    };
    // The Times tab is redrawn by the same checkpoint saves (fillHistory), which
    // drops the dialog's text flags mid-read: retried like the strip. Dec 2026,
    // CI: one theme read 7 lines where the 20 others read 18 — the v2.716 deploy
    // was held back by it.
    const historyLines = async (sel, minLines) => {
        let lines = [];
        for (let attempt = 0; attempt < 3 && lines.length < minLines; attempt++) {
            if (attempt > 0) await page.waitForTimeout(400);
            lines = await measureDialogText(page, sel);
        }
        return lines;
    };
    const measure = async (label, sel, minLines) => {
        try {
            const lines = sel === HISTORY ? await historyLines(sel, minLines)
                : sel === SET_DIALOG ? await measureDialogText(page, sel)
                : await stripLines(sel, minLines);
            if (lines.length < minLines) throw new Error(`only ${lines.length} lines found`);
            const failing = lines.filter(l => l.ratio < l.min);
            const worst = lines.reduce((a, b) => (b.ratio / b.min < a.ratio / a.min ? b : a));
            if (!failing.length) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${lines.length} lines, worst "${worst.text}" ${worst.ratio.toFixed(2)}:1 (min ${worst.min}:1)${colors.reset}`);
            for (const l of failing) {
                const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`);
                serious.push(`${label}: ${line}`);
            }
        } catch (e) {
            console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message.split('\n')[0]}${colors.reset}`);
            serious.push(`${label}: not measured (${e.message.split('\n')[0]})`);
        }
    };
    try {
        await closeAllDialogs(page);
        if (await page.evaluate(() => document.body.classList.contains('focus-mode'))) await leaveFocus(page);
        await page.evaluate(() => document.querySelector('#taskList .customize-btn').click());
        // Added, Task Timer's box has Remove and a checkbox for each of its two
        // buttons (Stopwatch, on by default, and Timer), not one plugin-wide
        // checkbox (Dec 2026). The Timer is checked as well, so its countdown
        // and its Set timer / Reset button on the row are measured with the
        // stopwatch time (both are .task-timer-note). The Stopwatch stays the
        // row's first plugin button, the one startTimer presses.
        await page.waitForSelector('[data-plugin-add="taskTimer"], [data-plugin-remove="taskTimer"]', { timeout: 10000 });
        await page.evaluate(() => document.querySelector('[data-plugin-add="taskTimer"]')?.click());
        await page.waitForSelector('[data-plugin-remove="taskTimer"]', { timeout: 15000 });
        await page.waitForSelector('[data-plugin-choice-toggle="taskTimer.countdown"]', { timeout: 10000 });
        await page.evaluate(() => { const box = document.querySelector('[data-plugin-choice-toggle="taskTimer.countdown"]'); if (!box.checked) box.click(); });
        await page.waitForFunction(() => document.querySelector('[data-plugin-choice-toggle="taskTimer.countdown"]')?.checked, null, { timeout: 10000 });
        await closeAllDialogs(page);
        // A task has a countdown once its hourglass adds one (Dec 2026): give the first task its Timer.
        await page.evaluate(() => document.querySelector('#taskList .task [data-plugin-option="taskTimer.countdown"]').click());
        await page.waitForSelector('#taskList .task-timer-countdown', { timeout: 10000 });
        await page.evaluate(() => document.querySelectorAll('#notification-container .notification').forEach(n => n.remove()));
        await startTimer();
        // The customizer's tip (10s) may be next in the Help window's queue.
        await page.waitForSelector(LINE, { timeout: 25000 });
        await page.waitForTimeout(1200);
        for (const box of await page.$$('#taskList li input[type="checkbox"]')) { if (!(await box.isChecked())) await box.check(); }
        await page.waitForTimeout(400);
        if (await page.evaluate(() => document.getElementById('completeAll')?.checkVisibility())) await page.click('#completeAll');
        await page.waitForFunction(() => document.querySelectorAll('#taskList li input[type="checkbox"]:checked').length === 0, null, { timeout: 15000 });
        await page.waitForTimeout(800);
        // A first finished cycle puts up the celebration overlay (75% black over
        // the whole page); the user taps it away.
        await page.evaluate(() => document.querySelectorAll('.first-cycle-overlay').forEach(o => o.click()));
        await closeAllDialogs(page);
        await startTimer();
        await page.waitForTimeout(1200);
    } catch (e) {
        console.log(`   ${colors.red}❌ Task Timer could not be set up: ${e.message.split('\n')[0]}${colors.reset}`);
        serious.push(`task timer: not set up (${e.message.split('\n')[0]})`);
        return;
    }
    const useTheme = async (theme) => {
        await closeAllDialogs(page);
        if (await page.evaluate(() => document.body.classList.contains('focus-mode'))) await leaveFocus(page);
        if (theme.vocab) await applyVocabTheme(page, theme);
        else await applyThemeState(page, theme);
        await page.evaluate(() => document.querySelectorAll('.first-cycle-overlay').forEach(o => o.click()));
    };
    // A message in the Help window (a tip, a mode description) takes the place
    // of the timer line for a few seconds; the line comes back by itself.
    const lineBack = () => page.waitForSelector(LINE, { state: 'visible', timeout: 20000 }).catch(() => {});
    try {
        // Strip off (the default): the cycle time is the Help window's line.
        for (const theme of [...THEMES, ...VOCAB_THEMES]) {
            await useTheme(theme);
            await lineBack();
            await measure(`${theme.name} / timer line`, LINE, 3);
            // The timed task's row: the page may be scrolled down to the Help window.
            await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), NOTE);
            await measure(`${theme.name} / task time`, NOTE, 1);
            // The Timer's countdown on the same row, not started: its time, which
            // is the Edit timer control (dotted underline; Reset shows only once
            // it starts, Dec 2026). A second .task-timer-note, so NOTE never reaches it.
            await measure(`${theme.name} / countdown`, COUNTDOWN, 1);
            await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), LINE);
            await enterFocus(page);
            await lineBack();
            await measure(`${theme.name} / timer line (Focus View)`, LINE, 3);
            await leaveFocus(page);
        }
        // The Edit timer dialog (Dec 2026), opened by pressing the row's
        // countdown time, in light and dark like every other dialog.
        for (const theme of THEMES.slice(0, 2)) {
            await useTheme(theme);
            await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), COUNTDOWN);
            await page.evaluate(s => document.querySelector(`${s} button.task-timer-countdown-edit`).click(), COUNTDOWN);
            await page.waitForSelector(SET_DIALOG, { timeout: 10000 });
            await page.waitForTimeout(400);
            await measure(`${theme.name} / Set timer dialog`, SET_DIALOG, 8);
            await closeAllDialogs(page);
        }
        // Strip on: switched on where the user does it, Personalization → Layout
        // (under Task Timer in Customize Task Buttons until Dec 2026).
        try {
            await useTheme({ vocab: 'classic', dark: false, name: 'classic' });
            await page.evaluate(() => (document.getElementById('personalization-btn') || document.getElementById('open-preferences')).click());
            await page.waitForSelector('#pref-plugin-settings-layout [data-plugin-setting="showStrip"]', { state: 'attached', timeout: 10000 });
            await page.evaluate(() => { const box = document.querySelector('#pref-plugin-settings-layout [data-plugin-setting="showStrip"]'); if (!box.checked) box.click(); });
            await page.waitForSelector(STRIP, { timeout: 10000 });
            await closeAllDialogs(page);
        } catch (e) {
            console.log(`   ${colors.red}❌ The timer strip could not be switched on: ${e.message.split('\n')[0]}${colors.reset}`);
            serious.push(`task timer: strip not switched on (${e.message.split('\n')[0]})`);
            return;
        }
        for (const theme of [...THEMES, ...VOCAB_THEMES]) {
            await useTheme(theme);
            await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), STRIP);
            await measure(`${theme.name} / timer strip`, STRIP, 4);
            try {
                await page.evaluate(() => document.querySelector('.task-timer-strip [data-timer-action="history"]').click());
                await page.waitForSelector(TIMES, { timeout: 6000 });
                // The tab draws its list after it opens: wait for the cycles, open
                // them, and wait for their task rows before measuring. Measured too
                // soon, one theme in CI found 6 lines where every other found 16
                // (Dec 2026, high contrast) — the timing, not the colours.
                await page.waitForFunction(s => document.querySelectorAll(`${s} details`).length > 0, TIMES, { timeout: 6000 });
                await page.evaluate(s => document.querySelectorAll(`${s} details`).forEach(d => { d.open = true; }), TIMES);
                await page.waitForFunction(s => [...document.querySelectorAll(`${s} .task-timer-task-row`)].some(r => r.getBoundingClientRect().height > 0), TIMES, { timeout: 6000 });
                await page.waitForTimeout(300);
                await page.evaluate(() => document.activeElement?.blur());
                await measure(`${theme.name} / timer history`, HISTORY, 8);
            } catch (e) {
                console.log(`   ${colors.red}❌ ${theme.name} / timer history did not open${colors.reset}`);
                serious.push(`${theme.name} / timer history: did not open`);
            }
            await closeAllDialogs(page);
            await enterFocus(page);
            await measure(`${theme.name} / timer strip (Focus View)`, STRIP, 4);
            await leaveFocus(page);
        }
    } finally {
        await closeAllDialogs(page).catch(() => {});
        if (await page.evaluate(() => document.body.classList.contains('focus-mode')).catch(() => false)) await leaveFocus(page).catch(() => {});
        await applyVocabTheme(page, { vocab: 'classic', dark: false }).catch(() => {});
        await page.setViewportSize({ width: 1280, height: 900 });
    }
}

async function run() {
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);
    console.log(`${colors.blue}🎨 miniCycle Colour-Contrast Check (axe color-contrast)${colors.reset}`);
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);
    let srv;
    try { srv = await startStaticServer(WEB_ROOT, PORT); }
    catch (e) { console.error(`${colors.red}❌ Could not start test server: ${e.message}${colors.reset}`); process.exit(1); }
    console.log(`${colors.gray}   server on ${srv.url} (web/)${colors.reset}`);

    const browser = await chromium.launch({ headless: true });
    // A dependency that never arrived does not throw: the app degrades on purpose
    // (ADR-006) and only logs. Collect those lines on every page; any one fails the run.
    const di = instrumentBrowser(browser);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addInitScript(() => {
        if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.reject(new Error('SW off for contrast test'));
    });
    const page = await context.newPage();
    const serious = [];
    let needsReview = 0;
    try {
        await boot(page, srv.url);
        const allViewClasses = [...new Set(VIEWS.flatMap(v => v.classes))];
        passes: { if (ONLY) break passes;
        for (const theme of THEMES) {
            const handReported = new Set();
            for (const view of VIEWS) {
                await page.evaluate((viewOff) => document.body.classList.remove(...viewOff), allViewClasses);
                await applyThemeState(page, theme);
                await page.evaluate((viewOn) => document.body.classList.add(...viewOn), view.classes);
                if (view.activate) { await page.evaluate(view.activate); await page.waitForTimeout(600); }
                await page.waitForTimeout(350);   // theme transitions settle
                const label = `${theme.name} / ${view.name}`.padEnd(32);
                // Two things axe cannot judge, measured by hand (Oct 2026 audit):
                // the incomplete checkbox's ring (non-text, 3:1 — WCAG 1.4.11)
                // and the footer links over the page gradient (text, 4.5:1 at
                // EVERY gradient stop — WCAG 1.4.3). Alpha is composited the
                // way the screen does it.
                {
                    // Every view, each check reported once per theme (the first
                    // view that renders the element wins).
                    const measured = (await page.evaluate(measureHandChecks)).filter(m => !handReported.has(m.name));
                    measured.forEach(m => handReported.add(m.name));
                    for (const m of measured) {
                        const ok = m.ratio >= m.min;
                        const line = `${m.name}${m.detail ? ` (worst: ${m.detail})` : ""}: ${m.ratio.toFixed(2)}:1 (min ${m.min}:1)`;
                        if (ok) console.log(`   ${colors.green}✅${colors.reset} ${label.trim()} ${colors.gray}${line}${colors.reset}`);
                        else if (m.reportOnly) console.log(`   ${colors.yellow}▲${colors.reset} ${label.trim()} ${colors.gray}${line} — reported, not gated: ${m.reportOnly}${colors.reset}`);
                        else { console.log(`   ${colors.red}❌ ${label.trim()} ${line}${colors.reset}`); serious.push(`${label.trim()}: ${m.name} ${m.ratio.toFixed(2)}:1`); }
                    }
                }
                // High Contrast: the glass surfaces must be readable (the
                // `everyTheme` ones in every theme), and a flagged task must
                // keep its priority edge (every theme).
                {
                    const hc = theme.classes.includes('high-contrast');
                    const checks = (await page.evaluate(measureGlass, hc ? GLASS_TARGETS : GLASS_TARGETS.filter(t => t.everyTheme))).filter(m => !handReported.has(m.name));
                    const edge = handReported.has('priority edge') ? null : await page.evaluate(measurePriorityEdge);
                    if (edge) {
                        handReported.add('priority edge');
                        const visible = edge.width >= 4 && edge.color !== edge.plainColor && edge.width > edge.plainWidth;
                        const line = `priority edge on a flagged task: ${edge.width}px ${edge.color} (plain task: ${edge.plainWidth}px ${edge.plainColor})`;
                        if (visible) console.log(`   ${colors.green}✅${colors.reset} ${label.trim()} ${colors.gray}${line}${colors.reset}`);
                        else { console.log(`   ${colors.red}❌ ${label.trim()} ${line} — the flag is invisible${colors.reset}`); serious.push(`${label.trim()}: ${line}`); }
                    }
                    for (const m of checks) {
                        handReported.add(m.name);
                        const line = `${m.name}${m.detail ? ` (worst: ${m.detail})` : ""}: ${m.ratio.toFixed(2)}:1 (min ${m.min}:1)`;
                        if (m.ratio >= m.min) console.log(`   ${colors.green}✅${colors.reset} ${label.trim()} ${colors.gray}${line}${colors.reset}`);
                        else { console.log(`   ${colors.red}❌ ${label.trim()} ${line}${colors.reset}`); serious.push(`${label.trim()}: ${m.name} ${m.ratio.toFixed(2)}:1`); }
                    }
                }
                const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
                const violations = results.violations.flatMap(v => v.nodes.map(n => ({ impact: n.impact || v.impact, target: n.target.join(' '), summary: (n.failureSummary || '').split('\n').find(l => /contrast/.test(l)) || '' })));
                const incomplete = results.incomplete.reduce((n, r) => n + r.nodes.length, 0);
                needsReview += incomplete;
                if (violations.length === 0) {
                    console.log(`   ${colors.green}✅${colors.reset} ${label}${colors.gray} needs review: ${incomplete}${colors.reset}`);
                } else {
                    console.log(`   ${colors.red}❌ ${label}${colors.reset} ${violations.length} failing node(s)${colors.gray}, needs review: ${incomplete}${colors.reset}`);
                    violations.slice(0, 8).forEach(v => console.log(`      ${colors.red}${v.impact}${colors.reset} ${v.target}${colors.gray} — ${v.summary.trim().slice(0, 140)}${colors.reset}`));
                    if (violations.length > 8) console.log(`      ${colors.gray}… ${violations.length - 8} more${colors.reset}`);
                    violations.forEach(v => { if (v.impact === 'serious' || v.impact === 'critical') serious.push(`${label.trim()}: ${v.target}`); });
                }
            }
            // A mode's description in the Help window (Dec 2026). It is only on
            // screen for ten seconds after a mode switch, so no pass above ever
            // saw it: its title was the accent blue on the light glass, 1.8-2.4:1.
            // Shown through the real mode menu, measured, and the mode put back.
            // Gated in every theme; one that does not appear fails the gate.
            {
                await page.evaluate((viewOff) => document.body.classList.remove(...viewOff), allViewClasses);
                await page.waitForTimeout(300);
                const original = await page.evaluate(switchMode, null);
                let shown = false;
                if (original) {
                    await page.evaluate(switchMode, original === 'manual-cycle' ? 'auto-cycle' : 'manual-cycle');
                    shown = await page.waitForFunction(() => {
                        const title = document.querySelector('#help-window .mode-help-content h4');
                        return !!title && title.checkVisibility();
                    }, null, { timeout: 5000 }).then(() => true, () => false);
                }
                const label = `${theme.name} / mode description`;
                const measured = shown ? await page.evaluate(measureGlass, MODE_DESCRIPTION_TARGETS) : [];
                if (measured.length !== MODE_DESCRIPTION_TARGETS.length) {
                    console.log(`   ${colors.red}❌ ${label}: the description did not appear, so it was not measured${colors.reset}`);
                    serious.push(`${label}: not shown`);
                }
                for (const m of measured) {
                    const line = `${m.name}: ${m.ratio.toFixed(2)}:1 (min ${m.min}:1)`;
                    if (m.ratio >= m.min) console.log(`   ${colors.green}✅${colors.reset} ${theme.name} ${colors.gray}${line}${colors.reset}`);
                    else { console.log(`   ${colors.red}❌ ${theme.name} ${line}${colors.reset}`); serious.push(`${theme.name}: ${m.name} ${m.ratio.toFixed(2)}:1`); }
                }
                if (original) {
                    await page.evaluate(switchMode, original);
                    await page.waitForTimeout(200);
                    // A tap on the Help window dismisses the message showing.
                    await page.evaluate(() => {
                        if (document.querySelector('#help-window .mode-help-content')) document.getElementById('help-window').click();
                    });
                    await page.waitForTimeout(200);
                }
            }
        }
        // Dialogs (Nov 2026). Until then this gate never opened one, so no dialog
        // had ever been measured: App Diagnostics' buttons (3.0–3.8:1), its
        // Restore from Backup list (1.03:1 in light mode), the task options
        // customizer and the recurring panel all shipped failing. Each is opened
        // through its real button and judged on its own (axe scoped to it), in
        // light and dark. One that does not open fails the gate: a skipped
        // dialog is an unchecked one.
        await runDialogPass(page, serious, THEMES.filter(t => t.name === 'default' || t.name === 'dark mode'), allViewClasses);

        // High Contrast onboarding banner: the boot above strips it, so bring it
        // back the way a user does (Welcome Screen → "How cycles work", from a
        // real Focus View) and measure it composited over the gradient.
        for (const theme of THEMES.filter(t => t.classes.includes('high-contrast'))) {
            await page.evaluate((viewOff) => document.body.classList.remove(...viewOff), allViewClasses);
            await applyThemeState(page, theme);
            const label = `${theme.name} / onboarding banner`;
            try {
                await page.evaluate(() => document.getElementById('focus-mode-btn')?.click());
                await page.waitForFunction(() => document.body.classList.contains('focus-mode'), null, { timeout: 5000 });
                await page.evaluate(() => document.getElementById('menu-open-title-screen')?.click());
                await page.waitForSelector('#title-screen-how-cycles-work', { timeout: 5000 });
                await page.evaluate(() => document.getElementById('title-screen-how-cycles-work').click());
                await page.waitForSelector('#first-run-welcome.first-run-welcome--visible', { timeout: 8000 });
                await page.waitForFunction(() => !document.getElementById('first-run-splash'), null, { timeout: 12000 });
                await page.waitForTimeout(400);
                const checks = await page.evaluate(measureGlass, BANNER_TARGETS);
                if (checks.length !== BANNER_TARGETS.length) throw new Error(`measured ${checks.length} of ${BANNER_TARGETS.length} banner parts`);
                for (const m of checks) {
                    const line = `${m.name}${m.detail ? ` (worst: ${m.detail})` : ""}: ${m.ratio.toFixed(2)}:1 (min ${m.min}:1)`;
                    if (m.ratio >= m.min) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                    else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${m.name} ${m.ratio.toFixed(2)}:1`); }
                }
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message}${colors.reset}`);
                serious.push(`${label}: not measured (${e.message})`);
            } finally {
                await page.evaluate(() => {
                    document.getElementById('first-run-welcome-dismiss')?.click();
                    if (document.body.classList.contains('focus-mode')) document.getElementById('focus-mode-exit-btn')?.click();
                });
                await page.waitForTimeout(900);
            }
        }

        // Phone pass: the footer layout changes below 768px (only the copyright
        // line shows), so measure the same text at a phone width.
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate((viewOff) => document.body.classList.remove(...viewOff), allViewClasses);
        for (const theme of THEMES) {
            await applyThemeState(page, theme);
            const label = `${theme.name} / phone`;
            for (const m of (await page.evaluate(measureHandChecks)).filter(x => /footer/.test(x.name))) {
                const line = `${m.name}${m.detail ? ` (worst: ${m.detail})` : ""}: ${m.ratio.toFixed(2)}:1 (min ${m.min}:1)`;
                if (m.ratio >= m.min) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                else if (m.reportOnly) console.log(`   ${colors.yellow}▲${colors.reset} ${label} ${colors.gray}${line} — reported, not gated: ${m.reportOnly}${colors.reset}`);
                else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${m.name} ${m.ratio.toFixed(2)}:1`); }
            }
        }
        // Photo-background pass: every theme state, at phone and desktop width,
        // and on phones with Increase Contrast too — that mode switches the
        // copyright to the dark --footer-text-contrast, which inside a dark ring
        // would be mud on a dark photo.
        const photoPasses = [
            { name: 'phone', size: { width: 390, height: 844 }, contrast: null },
            { name: 'desktop', size: { width: 1280, height: 900 }, contrast: null },
            { name: 'phone / prefers-contrast: more', size: { width: 390, height: 844 }, contrast: 'more' }
        ];
        for (const pass of photoPasses) {
            await page.setViewportSize(pass.size);
            await page.emulateMedia({ contrast: pass.contrast });
            for (const theme of THEMES) {
                await applyThemeState(page, theme);
                const label = `${theme.name} / ${pass.name} / photo background`;
                for (const m of await page.evaluate(measurePhotoText)) {
                    const white = m.color === 'rgb(255, 255, 255)';
                    const ringed = m.ring && m.shadow !== 'none' && m.shadow.includes('rgba(0, 0, 0');
                    const solid = m.opacity === '1';
                    const line = `${m.name}: colour ${m.color}, opacity ${m.opacity}, text-shadow ${m.shadow === 'none' ? 'none' : 'set'}`;
                    if (m.panelRatio !== null && m.panelRatio >= 4.5) {
                        console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${m.name}: on its own opaque panel, ${m.panelRatio.toFixed(2)}:1${colors.reset}`);
                    } else if (white && ringed && solid) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                    else {
                        console.log(`   ${colors.red}❌ ${label} ${line} — text on a photo must be white with the --text-shadow-photo ring${colors.reset}`);
                        serious.push(`${label}: ${m.name} lost the photo treatment (${line})`);
                    }
                }
            }
        }
        await page.emulateMedia({ contrast: null });

        // More-contrast pass: the OS "Increase contrast" setting (prefers-contrast)
        // brings the footer strip back on desktop and dark text on phones, and
        // that mode is GATED at 4.5:1 on every theme at both widths.
        await page.emulateMedia({ contrast: 'more' });
        for (const width of [{ name: 'desktop', size: { width: 1280, height: 900 } }, { name: 'phone', size: { width: 390, height: 844 } }]) {
            await page.setViewportSize(width.size);
            for (const theme of THEMES) {
                await applyThemeState(page, theme);
                const label = `${theme.name} / ${width.name} / prefers-contrast: more`;
                for (const m of (await page.evaluate(measureHandChecks, { moreContrast: true })).filter(x => /footer/.test(x.name))) {
                    const line = `${m.name}${m.detail ? ` (worst: ${m.detail})` : ""}: ${m.ratio.toFixed(2)}:1 (min ${m.min}:1)`;
                    if (m.ratio >= m.min) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                    else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${m.name} ${m.ratio.toFixed(2)}:1`); }
                }
            }
        }
        await page.emulateMedia({ contrast: null });

        // Toast close (x) pass: on every toast type, from both builders, in
        // every mode, resting AND hovered, the x clears 4.5:1 on its own toast.
        // Until Dec 2026 it was forced white and faded to 70%: 1.73:1 on the
        // amber warning, 3.15-3.55:1 on success, error, info and the dark grey.
        // Presets do not repaint toasts, so the four mode states cover them.
        await page.setViewportSize({ width: 1280, height: 900 });
        const toastUrl = await page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name).find(n => /\/utils\/notifications\.js/.test(n)));
        if (!toastUrl) serious.push('toast close: notifications.js was not found among the loaded modules');
        const TOAST_TYPES = ['default', 'success', 'error', 'info', 'warning', 'recurring'];
        for (const theme of toastUrl ? THEMES.filter(t => t.preset === 'default' && !t.custom) : []) {
            await applyThemeState(page, theme);
            for (const builder of ['show', 'showWithTip', 'recurring task']) {
                for (const type of builder === 'recurring task' ? ['recurring'] : TOAST_TYPES) {
                    const label = `${theme.name} / toast close / ${builder} ${type}`;
                    await page.evaluate(async ({ url, builder, type }) => {
                        document.querySelectorAll('#notification-container .notification').forEach(n => n.remove());
                        const m = await import(url);
                        const n = new m.MiniCycleNotifications();
                        const text = 'Toast message for the close-button contrast check';
                        if (builder === 'show') n.show(text, type, 0);
                        else if (builder === 'showWithTip') n.showWithTip(`<p>${text}</p>`, type, 0, null, {});
                        else n.showWithTip(n.createRecurringNotificationWithTip('t1', 'daily', 'Repeats daily', 'Water the plants'), 'recurring', 0, 'recurring-cycle-explanation', { trusted: true });
                    }, { url: toastUrl, builder, type });
                    await page.waitForTimeout(450);
                    for (const state of ['resting', 'hovered']) {
                        if (state === 'hovered') {
                            await page.hover('#notification-container .notification:last-child :is(.close-btn, .notification-close)', { timeout: 3000 }).catch(() => {});
                            await page.waitForTimeout(300);
                        }
                        const m = await page.evaluate(measureToastClose);
                        if (!m) { console.log(`   ${colors.red}❌ ${label} has no close button${colors.reset}`); serious.push(`${label}: no close button`); break; }
                        const line = `x ${state}: ${m.ratio.toFixed(2)}:1 (min 4.5:1; ${m.detail})`;
                        if (m.ratio >= 4.5) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                        else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${line}`); }
                    }
                    await page.mouse.move(1, 1);
                }
            }
            await page.evaluate(() => document.querySelectorAll('#notification-container .notification').forEach(n => n.remove()));
        }

        await runEmptyStatePass(page, serious);

        // ── The Welcome Screen, on real pixels ──
        // White text on the deep blue it shares with the startup screen, with
        // the checklist art behind part of it: clear in a corner on a wide
        // screen, a band under the use case on a phone. Each line is measured
        // over what is actually painted behind it, at both sizes. The screen
        // sets its own colours, so one theme covers it. The rotating use case
        // is left out: it is the headline's white, and mid-crossfade its
        // opacity is not the one it is read at.
        console.log(`\n${colors.bold}— Welcome Screen —${colors.reset}`);
        for (const size of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'phone', width: 390, height: 844 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(400);
            await closeAllDialogs(page);
            const label = `Welcome Screen / ${size.name}`;
            let lines = [];
            try {
                await page.evaluate(() => document.getElementById('menu-open-title-screen')?.click());
                await page.waitForSelector('#title-screen[open] .first-run-tip.visible', { timeout: 8000 });
                await page.waitForTimeout(500);
                lines = await measureEmptyLines(page, WELCOME_SCREEN_LINES);
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label}: ${e.message.split('\n')[0]}${colors.reset}`);
            } finally {
                await page.evaluate(() => document.getElementById('title-screen-close')?.click());
                await page.waitForTimeout(200);
            }
            // Brand 2, headline, tagline, three buttons, Close, tip 2, two quiet
            // links, four legal links, the credit's three pieces: 19 lines.
            if (lines.length < 19) { console.log(`   ${colors.red}❌ ${label}: ${lines.length} of 19 lines shown${colors.reset}`); serious.push(`${label}: ${lines.length} of 19 lines shown`); continue; }
            for (const l of lines) {
                const line = `"${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                if (l.ratio >= l.min) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${line}`); }
            }
        }
        // ── The tutorial card, on real pixels ──
        // White text on frosted glass over the page gradient, so axe cannot
        // judge it, and the High Contrast pass above only sees the solid panel.
        // Until Dec 2026 nothing measured the glass a user actually gets: the
        // card's prose sat at 0.85 opacity under a white top sheen and read
        // 3.1-4.2:1 at its lightest pixel, which an iPhone screenshot caught.
        // The card reads --pref-modal-bg, so every theme, at phone width, with
        // the carousel paused and stepped through each slide.
        console.log(`\n${colors.bold}— Tutorial card —${colors.reset}`);
        await page.setViewportSize({ width: 390, height: 844 });
        for (const theme of THEMES.filter(t => !t.classes.includes('high-contrast'))) {
            await closeAllDialogs(page);
            await page.evaluate((viewOff) => document.body.classList.remove(...viewOff), allViewClasses);
            await applyThemeState(page, theme);
            const label = `${theme.name} / tutorial card`;
            const seen = new Set();
            try {
                await page.evaluate(() => document.getElementById('focus-mode-btn')?.click());
                await page.waitForFunction(() => document.body.classList.contains('focus-mode'), null, { timeout: 5000 });
                await page.evaluate(() => document.getElementById('menu-open-title-screen')?.click());
                await page.waitForSelector('#title-screen-how-cycles-work', { timeout: 5000 });
                await page.evaluate(() => document.getElementById('title-screen-how-cycles-work').click());
                await page.waitForSelector('#first-run-welcome.first-run-welcome--visible', { timeout: 8000 });
                await page.waitForFunction(() => !document.getElementById('first-run-splash'), null, { timeout: 12000 });
                await page.evaluate(() => document.querySelector('#first-run-welcome .first-run-welcome__toggle')?.click());
                for (let step = 0; step < 8; step++) {
                    await page.waitForTimeout(700);
                    const slide = await page.evaluate(() => document.getElementById('first-run-welcome').dataset.slideIndex);
                    if (seen.has(slide)) break;
                    seen.add(slide);
                    for (const l of await measureEmptyLines(page, TUTORIAL_CARD_LINES)) {
                        const line = `slide ${slide} "${l.text}" ${l.ratio.toFixed(2)}:1 (min ${l.min}:1, worst over ${l.at})`;
                        if (l.ratio >= l.min) console.log(`   ${colors.green}✅${colors.reset} ${label} ${colors.gray}${line}${colors.reset}`);
                        else { console.log(`   ${colors.red}❌ ${label} ${line}${colors.reset}`); serious.push(`${label}: ${line}`); }
                    }
                    await page.evaluate(() => document.querySelector('#first-run-welcome .first-run-welcome__nav--next')?.click());
                }
            } catch (e) {
                console.log(`   ${colors.red}❌ ${label} could not be measured: ${e.message.split('\n')[0]}${colors.reset}`);
                serious.push(`${label}: not measured (${e.message.split('\n')[0]})`);
            } finally {
                await page.evaluate(() => {
                    document.getElementById('first-run-welcome-dismiss')?.click();
                    if (document.body.classList.contains('focus-mode')) document.getElementById('focus-mode-exit-btn')?.click();
                });
                await page.waitForTimeout(900);
            }
            // The text slides are 0, 1 and 3; slide 2 is the cycle demo.
            if (seen.size < 4) { console.log(`   ${colors.red}❌ ${label}: ${seen.size} of 4 slides reached${colors.reset}`); serious.push(`${label}: ${seen.size} of 4 slides reached`); }
        }
        await page.setViewportSize({ width: 1280, height: 900 });
        } // passes

        if (!ONLY || ONLY === 'badges') await runBadgeDialogPass(page, serious);
        if (!ONLY || ONLY === 'history') await runHistoryDialogPass(page, serious);
        if (!ONLY || ONLY === 'about') await runAboutDialogPass(page, serious);
        if (!ONLY || ONLY === 'onboarding') await runOnboardingReplayPass(page, serious);
        if (!ONLY || ONLY === 'timer') await runTaskTimerPass(page, serious);
        if (ONLY === 'empty') await runEmptyStatePass(page, serious);
        // Every dialog under every colour preset and the user colour (long: about 30 dialogs, 9 themes).
        if (ONLY === 'dialogs') await runDialogPass(page, serious, THEMES.filter(t => t.name === 'default' || t.name === 'dark mode'), allViewClasses);
        if (ONLY === 'themes') await runDialogPixelPass(page, serious);
        if (ONLY === 'presets') await runDialogPass(page, serious, THEMES.filter(t => !t.classes.length && t.name !== 'default'), allViewClasses);
    } catch (e) {
        console.error(`${colors.red}❌ contrast run errored: ${e.message}${colors.reset}`);
        serious.push(`harness error: ${e.message}`);
    } finally {
        await browser.close();
        await srv.close?.();
    }
    console.log(`\n${colors.gray}   ${needsReview} node(s) over image/gradient backgrounds need a manual check (axe cannot resolve them).${colors.reset}`);
    // A starved dependency fails the run whether or not CONTRAST_GATE is set:
    // GATE is about contrast ratios, and a page missing a feature was not the
    // page the ratios were measured on.
    const diFailures = di.failures();
    if (diFailures.length) {
        console.log(`${colors.red}⚠️  ${diFailures.length} DI wiring gap(s) while auditing:${colors.reset}`);
        diFailures.forEach(f => console.log(`   ${colors.red}• ${f}${colors.reset}`));
        process.exit(1);
    }
    if (serious.length === 0) {
        console.log(`${colors.green}🎉 No serious contrast violations on solid backgrounds.${colors.reset}`);
        process.exit(0);
    }
    console.log(`${colors.red}⚠️  ${serious.length} serious contrast violation(s)${colors.reset}${GATE ? '' : colors.gray + ' (report only — set CONTRAST_GATE=1 to fail the run)' + colors.reset}`);
    process.exit(GATE ? 1 : 0);
}

run();
