/**
 * UIEffects Tests (DI-Pure)
 * Tests for modules/ui/uiEffects.js
 *
 * Tests visual effects and animations:
 * - The task-check logo flash
 */

let setUIEffectsDependencies = null;
let triggerLogoBackground = null;
let uiEffectsModule = null;

export async function runUIEffectsTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>UIEffects Tests (DI-Pure)</h2><h3>Loading module...</h3>';

    // Import the module directly for DI testing
    try {
        const cacheBuster = window.testCacheBuster || Date.now();
        const module = await import(`../modules/ui/uiEffects.js?v=${cacheBuster}`);
        setUIEffectsDependencies = module.setUIEffectsDependencies;
        triggerLogoBackground = module.triggerLogoBackground;
        uiEffectsModule = module;
        resultsDiv.innerHTML = '<h2>UIEffects Tests (DI-Pure)</h2><h3>Running tests...</h3>';
    } catch (e) {
        resultsDiv.innerHTML = `<h2>UIEffects Tests</h2><div class="result fail">Failed to import module: ${e.message}</div>`;
        return { passed: 0, total: 1 };
    }

    if (!triggerLogoBackground) {
        resultsDiv.innerHTML += '<div class="result fail">triggerLogoBackground function not found</div>';
        return { passed: 0, total: 1 };
    }

    let passed = { count: 0 }, total = { count: 0 };

    // Create mock dependencies
    function createMockDeps(overrides = {}) {
        return {
            querySelector: (sel) => document.querySelector(sel),
            ...overrides
        };
    }

    // Create DOM elements for testing
    function createTestDOM() {
        const container = document.createElement('div');
        container.id = 'test-ui-effects-container';
        container.innerHTML = `
            <div class="header-branding">
                <img class="header-logo" src="" alt="Logo" />
            </div>
        `;
        document.body.appendChild(container);
        return container;
    }

    function cleanupTestDOM() {
        const container = document.getElementById('test-ui-effects-container');
        if (container) container.remove();
    }

    async function test(name, testFn) {
        total.count++;
        try {
            cleanupTestDOM();
            await testFn();
            resultsDiv.innerHTML += `<div class="result pass">${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        } finally {
            cleanupTestDOM();
        }
    }

    // =====================================================
    // triggerLogoBackground Tests
    // =====================================================
    resultsDiv.innerHTML += '<h3>triggerLogoBackground</h3>';

    await test('triggerLogoBackground shows the flash: the flash class, the fallback colour for the CSS', async () => {
        createTestDOM();
        setUIEffectsDependencies(createMockDeps());

        triggerLogoBackground('red', 1000);

        const logo = document.querySelector('.header-branding .header-logo');
        if (!logo.classList.contains('logo-flash')) throw new Error('the flash class is not on the logo');
        if (logo.style.getPropertyValue('--logo-flash-fallback') !== 'red') {
            throw new Error(`fallback colour: "${logo.style.getPropertyValue('--logo-flash-fallback')}"`);
        }
        // Painted behind, never by rounding the image: that crops the logo.
        if (logo.style.borderRadius !== '' || logo.style.backgroundColor !== '') {
            throw new Error('the flash must not set the logo\'s own corners or background inline');
        }
    });

    await test('with no colour given, the flash sets no fallback: the CSS uses the success colour', async () => {
        createTestDOM();
        setUIEffectsDependencies(createMockDeps());

        triggerLogoBackground();

        const logo = document.querySelector('.header-branding .header-logo');
        if (!logo.classList.contains('logo-flash')) throw new Error('the flash class is not on the logo');
        if (logo.style.getPropertyValue('--logo-flash-fallback') !== '') {
            throw new Error(`a fallback was set: "${logo.style.getPropertyValue('--logo-flash-fallback')}"`);
        }
        uiEffectsModule.destroyUiEffects();
    });

    await test('the flash is a round disc of the checkbox colour behind the logo, with a glow (header.css)', async () => {
        createTestDOM();
        // The tokens (variables.css) and the rule (header.css), as the app loads them.
        const load = async (path) => (await fetch(`../styles/${path}?v=${Date.now()}`)).text();
        const css = (await load('base/variables.css')) + '\n' + (await load('layout/header.css'));
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
        const root = document.documentElement;
        const before = root.style.getPropertyValue('--pref-checkbox-bg');
        root.style.setProperty('--pref-checkbox-bg', 'rgb(1, 2, 3)');
        try {
            setUIEffectsDependencies(createMockDeps());
            triggerLogoBackground('green', 1000);
            const logo = document.querySelector('.header-branding .header-logo');
            const cs = getComputedStyle(logo);
            if (!/radial-gradient\(circle closest-side/.test(cs.backgroundImage) || !cs.backgroundImage.includes('rgb(1, 2, 3)')) {
                throw new Error(`the disc: ${cs.backgroundImage}`);
            }
            if (cs.borderRadius === '50%') throw new Error('the image itself was rounded (crops the logo)');
            const glow = getComputedStyle(logo).getPropertyValue('--logo-flash-color').trim();
            if (glow !== 'rgb(1, 2, 3)') throw new Error(`the glow colour: "${glow}"`);
        } finally {
            if (before) root.style.setProperty('--pref-checkbox-bg', before);
            else root.style.removeProperty('--pref-checkbox-bg');
            style.remove();
        }
    });

    await test('triggerLogoBackground takes the flash off after the duration', async () => {
        createTestDOM();
        setUIEffectsDependencies(createMockDeps());

        triggerLogoBackground('blue', 50); // Short duration for test

        const logo = document.querySelector('.header-branding .header-logo');
        await new Promise(resolve => setTimeout(resolve, 100));

        if (logo.classList.contains('logo-flash')) throw new Error('the flash class is still on');
        if (logo.style.getPropertyValue('--logo-flash-fallback') !== '') throw new Error('the fallback colour is still set');
    });

    await test('a second check inside the duration keeps the flash on for its own full duration', async () => {
        createTestDOM();
        setUIEffectsDependencies(createMockDeps());
        const logo = document.querySelector('.header-branding .header-logo');
        const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

        triggerLogoBackground('green', 120);
        await wait(80);
        triggerLogoBackground('green', 120);     // the second check
        await wait(70);                           // past the FIRST flash's end (150 > 120)
        if (!logo.classList.contains('logo-flash')) throw new Error('the first flash\'s timer cut the second one short');
        await wait(100);                          // past the second flash's end
        if (logo.classList.contains('logo-flash')) throw new Error('the second flash did not end');
    });

    await test('destroyUiEffects ends a flash still showing (its timer and class); init returns that destroy', async () => {
        createTestDOM();
        setUIEffectsDependencies(createMockDeps());
        const handle = uiEffectsModule.initUiEffects();
        if (typeof handle?.destroy !== 'function') throw new Error('initUiEffects returns no destroy');
        triggerLogoBackground('green', 5000);
        const logo = document.querySelector('.header-branding .header-logo');
        handle.destroy();
        if (logo.classList.contains('logo-flash') || logo.style.getPropertyValue('--logo-flash-fallback') !== '') {
            throw new Error('the flash outlived destroy');
        }
    });

    await test('triggerLogoBackground handles missing logo gracefully', async () => {
        // Don't create test DOM - no logo element
        setUIEffectsDependencies(createMockDeps());

        // Should not throw
        triggerLogoBackground('green', 100);
        // If we get here without error, test passes
    });

    await test('triggerLogoBackground works with custom querySelector', async () => {
        const mockLogo = document.createElement('img');
        mockLogo.className = 'mock-logo';
        document.body.appendChild(mockLogo);

        setUIEffectsDependencies({
            ...createMockDeps(),
            querySelector: () => mockLogo
        });

        triggerLogoBackground('purple', 100);

        const flashed = mockLogo.classList.contains('logo-flash');
        mockLogo.remove();

        if (!flashed) {
            throw new Error('Custom querySelector should work');
        }
    });

    // Final cleanup
    cleanupTestDOM();

    // Results
    const summary = `<h3>Results: ${passed.count}/${total.count} tests passed</h3>`;
    resultsDiv.innerHTML = resultsDiv.innerHTML.replace('<h3>Running tests...</h3>', summary);

    return { passed: passed.count, total: total.count };
}
