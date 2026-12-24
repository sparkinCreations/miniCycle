/**
 * Icons Tests
 * Tests for modules/utils/icons.js
 */
import { setupTestEnvironment, createProtectedTest } from './testHelpers.js';

export async function runIconsTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/utils/icons.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>Icons Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('Module loads without error', () => {
        if (!mod) throw new Error('Module is falsy');
    });

    await test('ICONS is an object with entries', () => {
        if (typeof mod.ICONS !== 'object' || mod.ICONS === null) {
            throw new Error(`Expected object, got ${typeof mod.ICONS}`);
        }
        if (Object.keys(mod.ICONS).length === 0) {
            throw new Error('ICONS has no entries');
        }
    });

    await test('FA_MAP is an exported object', () => {
        if (typeof mod.FA_MAP !== 'object' || mod.FA_MAP === null) {
            throw new Error(`Expected object, got ${typeof mod.FA_MAP}`);
        }
    });

    await test('getIcon is an exported function', () => {
        if (typeof mod.getIcon !== 'function') {
            throw new Error(`Expected function, got ${typeof mod.getIcon}`);
        }
    });

    await test('getIcon returns a string for a known icon', () => {
        // Try a common icon name — if it exists, result should be a string
        const firstKey = Object.keys(mod.ICONS)[0];
        if (firstKey) {
            const result = mod.getIcon(firstKey);
            if (typeof result !== 'string') {
                throw new Error(`Expected string, got ${typeof result}`);
            }
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🧹 Full-colour broom and soap (Dec 2026)</h4>';

    await test('broom-color and soap-color keep their own colours: data-full-color, flat fills, no ids', () => {
        for (const name of ['broom-color', 'soap-color']) {
            const svg = mod.ICONS[name];
            if (!svg) throw new Error(`${name} missing`);
            if (!/data-full-color=""/.test(svg)) throw new Error(`${name}: without data-full-color, icons.css paints its paths in currentColor`);
            if (/\bid=|url\(#|Gradient/.test(svg)) throw new Error(`${name}: an id or gradient breaks when the icon is on the page more than once`);
            if (!/fill="#[0-9a-f]{3,6}"/i.test(svg)) throw new Error(`${name}: no colours of its own`);
        }
    });

    await test('the CSS copies of the broom (task row, Focus View\'s Clear button) are the same drawing as broom-color', async () => {
        const expected = mod.ICONS['broom-color'].replace(' data-full-color=""', '');
        for (const file of ['../styles/components/task-list.css', '../styles/components/focus-mode.css']) {
            const css = await fetch(`${file}?v=${cacheBuster}`).then((r) => r.text());
            const found = [...css.matchAll(/url\("data:image\/svg\+xml,([^"]+)"\)/g)]
                .map((m) => decodeURIComponent(m[1]).replace(/'/g, '"'))
                .filter((svg) => svg.includes('#f4c542'));   // the straw
            if (found.length !== 1) throw new Error(`${file}: expected one broom data: URI, found ${found.length}`);
            if (found[0] !== expected) throw new Error(`${file}: its broom has drifted from icons.js 'broom-color'`);
        }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">🏅 Drawn milestone badges (Dec 2026)</h4>';

    const { MILESTONES } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
    const { THEME_DEFINITIONS } = await import(`../modules/labels/themes.js?v=${cacheBuster}`);
    const themeIcon = await import(`../modules/utils/themeIcon.js?v=${cacheBuster}`);

    await test('every milestone tier and every vocab theme names a badge drawing that exists, in the full-colour rules', () => {
        const names = MILESTONES.TIERS.map((tier) => tier.icon)
            .concat(Object.values(THEME_DEFINITIONS).filter((def) => def.id !== 'classic').map((def) => def.icons?.iconName));
        for (const name of names) {
            const svg = mod.ICONS[name];
            if (!svg) throw new Error(`"${name}" is not in icons.js, so the emoji would show instead`);
            if (!/data-full-color=""/.test(svg)) throw new Error(`${name}: must be data-full-color`);
            // Gradients are allowed here (getIcon gives each drawing its own ids),
            // but every id carries the badge's own prefix and every reference
            // points inside the same drawing, so the manual's inline copies never clash.
            const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
            const prefixes = new Set(ids.map((id) => id.split('-')[0]));
            if (prefixes.size > 1) throw new Error(`${name}: ids share no single prefix (${[...prefixes].join(', ')})`);
            for (const ref of svg.matchAll(/url\(#([^)]+)\)/g)) {
                if (!ids.includes(ref[1])) throw new Error(`${name}: url(#${ref[1]}) points outside the drawing`);
            }
        }
        const cleaning = THEME_DEFINITIONS.cleaning;
        if (!mod.ICONS[cleaning.icons.cycleCompleteIconName]) throw new Error('the Cleaning theme\'s cycle-complete mark (🧼) has no drawing');
    });

    await test('every drawing of a badge gets its own ids, so a hidden first copy cannot blank the others', () => {
        const a = mod.getIcon('badge-habit');
        const b = mod.getIcon('badge-habit');
        const idsOf = (svg) => [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
        const ia = idsOf(a), ib = idsOf(b);
        if (!ia.length) throw new Error('badge-habit has no gradients to test with');
        if (ia.some((id) => ib.includes(id))) throw new Error('two drawings share an id');
        for (const svg of [a, b]) {
            const ids = idsOf(svg);
            for (const ref of svg.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(ref[1])) throw new Error(`url(#${ref[1]}) not renamed with its id`);
        }
        const el = mod.createIconElement('badge-crowned');
        const el2 = mod.createIconElement('badge-crowned');
        const first = el.querySelector('[id]')?.id, second = el2.querySelector('[id]')?.id;
        if (!first || first === second) throw new Error(`createIconElement reused ids: ${first} / ${second}`);
        if (mod.getIcon('check-circle') !== mod.ICONS['check-circle']) throw new Error('an icon without ids should come back unchanged');
    });

    await test('themeIcon: the drawing when there is one, the emoji when not, and a notice carries no emoji with a drawing', () => {
        const fitness = THEME_DEFINITIONS.fitness;
        if (themeIcon.themeIconName(fitness) !== 'badge-fitness') throw new Error(`fitness: ${themeIcon.themeIconName(fitness)}`);
        if (themeIcon.themeIconName(MILESTONES.TIERS[4]) !== 'badge-crowned') throw new Error('a tier names its drawing in `icon`');
        const drawn = themeIcon.themeIconElement(fitness, { emoji: '💪' });
        if (!drawn?.querySelector('svg[data-full-color]') || drawn.textContent !== '') throw new Error('no drawing for a theme that has one');
        const plain = themeIcon.themeIconElement({ icons: {} }, { emoji: '✨' });
        if (plain?.textContent !== '✨' || plain.getAttribute('aria-hidden') !== 'true') throw new Error('no emoji fallback');
        if (themeIcon.themeIconElement({ icons: {} }) !== null) throw new Error('nothing to show should be null');
        if (!/^<span class="icon theme-icon[^"]*" aria-hidden="true"><svg/.test(themeIcon.themeIconHtml(fitness))) throw new Error('themeIconHtml did not draw');
        const notice = themeIcon.themeNotice(fitness, 'Fitness unlocked', '💪');
        if (notice.message !== 'Fitness unlocked' || notice.icon !== 'badge-fitness') throw new Error(`notice: ${JSON.stringify(notice)}`);
        const old = themeIcon.themeNotice({ icons: {} }, 'Theme applied', '🎨');
        if (old.message !== '🎨 Theme applied' || old.icon !== undefined) throw new Error(`fallback notice: ${JSON.stringify(old)}`);
    });

    resultsDiv.innerHTML += '<h4 class="test-section">📋 Menu Section Icons</h4>';

    /**
     * Lock the registration of icons used by the main menu's section
     * headers. If any of these are dropped from ICONS or mistyped in
     * FA_MAP, the section header would silently render nothing offline.
     */
    const menuSectionIcons = [
        'list',           // Routine Actions
        'check-circle',   // Task Actions & Features
        'trophy',         // Rewards & Extras
        'question-circle',// Help & Support
        'balance-scale',  // Legal & Info
        'cog',            // Settings & Personalization
        'scroll'          // Mode Info (toggle, not a collapsible section)
    ];

    await test('focusEye icon exists and combines the expand brackets with an eye', () => {
        const svg = mod.getIcon('focusEye');
        if (!svg || !svg.startsWith('<svg')) throw new Error('focusEye should resolve to an SVG');
        if (!/<circle/.test(svg)) throw new Error('focusEye should draw a pupil (circle)');
        if ((svg.match(/<path/g) || []).length < 2) throw new Error('focusEye should draw the brackets AND the eye outline');
        if (!/V2h/.test(svg)) throw new Error('focusEye should keep the corner-bracket geometry of expand');
        if (mod.getIcon('expand') === svg) throw new Error('expand must stay distinct — it is still used elsewhere');
    });

    await test('Menu section icons are registered in ICONS', () => {
        for (const name of menuSectionIcons) {
            if (!mod.ICONS[name]) {
                throw new Error(`Missing ICONS["${name}"] — menu section header would render empty offline`);
            }
            if (typeof mod.ICONS[name] !== 'string') {
                throw new Error(`ICONS["${name}"] should be an SVG string, got ${typeof mod.ICONS[name]}`);
            }
            if (!mod.ICONS[name].includes('<svg')) {
                throw new Error(`ICONS["${name}"] does not look like an SVG markup string`);
            }
        }
    });

    await test('Menu section icons have FA_MAP entries pointing to ICONS keys', () => {
        for (const name of menuSectionIcons) {
            const faKey = `fa-${name}`;
            if (!mod.FA_MAP[faKey]) {
                throw new Error(`Missing FA_MAP["${faKey}"] — replaceFAIcon() can't resolve <i class="fas ${faKey}">`);
            }
            if (mod.FA_MAP[faKey] !== name) {
                throw new Error(`FA_MAP["${faKey}"] should map to "${name}", got "${mod.FA_MAP[faKey]}"`);
            }
        }
    });

    /**
     * The Add or Remove Task Buttons feature is "+/-" everywhere: on every task,
     * in the main menu, in Settings, in the Task Options title and its Quick
     * Action. The icon was drawn minus-first ("−/+") until Dec 2026. Read the
     * drawing: the plus is the sign with a vertical stroke, and it must sit left
     * of the slash.
     */
    await test('plus-minus icon draws the plus first, as "+/−"', () => {
        if (mod.ICONS['minus-plus']) throw new Error('ICONS["minus-plus"] should be gone — the icon is "plus-minus"');
        const svg = mod.getIcon('plus-minus');
        if (!svg.includes('<svg')) throw new Error('ICONS["plus-minus"] is missing');
        const lines = [...svg.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g)]
            .map(m => m.slice(1).map(Number));
        const vertical = lines.filter(([x1, y1, x2, y2]) => x1 === x2 && y1 !== y2);
        const slash = lines.find(([x1, y1, x2, y2]) => x1 !== x2 && y1 !== y2);
        if (vertical.length !== 1 || !slash) throw new Error(`Expected one vertical stroke and one slash, got ${JSON.stringify(lines)}`);
        const slashLeft = Math.min(slash[0], slash[2]);
        if (vertical[0][0] >= slashLeft) {
            throw new Error(`The plus (vertical stroke at x=${vertical[0][0]}) is right of the slash (x≥${slashLeft}) — it reads "−/+"`);
        }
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
