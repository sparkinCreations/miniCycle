/**
 * DarkModeLook Tests
 * Tests for modules/utils/darkModeLook.js
 *
 * Dark mode paints its own colours, so a colour preset, hand-picked colours and
 * an unlockable theme's colours only show in light mode. This module names what
 * is hidden (for the notice in Personalization and the notifications) and
 * leaves dark mode the way the moon button does. The real-app flow (moon
 * button → notification → "Switch to light mode") is driven by the browser in
 * the probe scripts; these pin the decisions.
 */
import { createProtectedTest } from './testHelpers.js';

export async function runDarkModeLookTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const { lookHiddenByDarkMode, isDarkModeOn, switchToLightMode, lightModeAction } =
        await import(`../modules/utils/darkModeLook.js?v=${cacheBuster}`);
    const { DOM_IDS, DOM_CLASSES } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
    const { getLabel } = await import(`../modules/labels/labelResolver.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>DarkModeLook Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // A theme definition as vocabThemeManager.getActiveTheme() returns it
    // (labels/themes.js THEME_DEFINITIONS): only one with a colorPreset has
    // colours for dark mode to hide.
    const themeDef = (theme, name) => {
        if (!theme) return undefined;
        const def = { id: theme, colorPreset: theme === 'classic' ? undefined : { appBg: '#123456' } };
        if (name) def.name = name;
        return def;
    };
    const eq = (a, b, what) => { if (a !== b) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };

    await test('the default look hides nothing', () => {
        eq(lookHiddenByDarkMode({ customColors: {} }, themeDef()), null, 'empty colours');
        eq(lookHiddenByDarkMode({}, themeDef('classic')), null, 'Classic, no colours');
        eq(lookHiddenByDarkMode(null, null), null, 'no state yet (first run)');
    });

    await test('Reset All and layout switches are not custom colours', () => {
        const settings = { customColors: { appBg: null, taskBg: null, showBgPattern: true, solidListBg: true, patternOpacity: 5 } };
        eq(lookHiddenByDarkMode(settings, themeDef()), null, 'only toggles and nulls');
    });

    await test('a preset or a hand-picked colour is hidden', () => {
        const look = lookHiddenByDarkMode({ customColors: { appBg: '#0a2540', preset: 'darkOcean' } }, themeDef('classic'));
        eq(look && look.kind, 'colors', 'kind');
    });

    await test('an unlockable theme is named, and wins over custom colours', () => {
        const look = lookHiddenByDarkMode({ customColors: { appBg: '#0a2540' } }, themeDef('habit-tracker', 'Habit Tracker'));
        eq(look && look.kind, 'theme', 'kind');
        eq(look.name, 'Habit Tracker', 'name');
    });

    await test('a theme with no name yet falls back to its id', () => {
        eq(lookHiddenByDarkMode({}, themeDef('fitness')).name, 'fitness', 'id as name');
    });

    await test('isDarkModeOn reads the body class', () => {
        const body = document.createElement('div');
        eq(isDarkModeOn(body), false, 'off');
        body.classList.add(DOM_CLASSES.DARK_MODE);
        eq(isDarkModeOn(body), true, 'on');
        eq(isDarkModeOn(null), false, 'no body');
    });

    await test('switchToLightMode goes through the Settings switch, so its change handler runs', () => {
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.checked = true;
        let changed = 0;
        toggle.addEventListener('change', () => { changed++; });
        const byId = (id) => (id === DOM_IDS.DARK_MODE_TOGGLE ? toggle : null);
        eq(switchToLightMode(byId), true, 'switched');
        eq(toggle.checked, false, 'unchecked');
        eq(changed, 1, 'change fired once');
        eq(switchToLightMode(byId), false, 'already light: nothing to do');
        eq(changed, 1, 'no second change');
        eq(switchToLightMode(() => null), false, 'no switch on the page');
    });

    await test('lightModeAction is a "Switch to light mode" button that switches', () => {
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.checked = true;
        const action = lightModeAction(() => toggle);
        eq(action.label, getLabel('nav.darkModeHintOff'), 'label');
        action.onClick();
        eq(toggle.checked, false, 'switched to light');
    });

    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += '<div class="result fail">⚠️ Some tests failed</div>';
    }
    return { passed: passed.count, total: total.count };
}
