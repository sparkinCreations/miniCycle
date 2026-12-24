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
