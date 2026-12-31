/**
 * OnboardingManager Browser Tests (DI-Pure)
 * Test functions for module-test-suite.html
 *
 * Uses dependency injection pattern - no reliance on window.* globals
 */

// DI-pure pattern: direct module imports instead of testContext

// Upper bound for the splash to leave the DOM after _hideFirstRunSplash: the
// fade transitionend normally settles it in ~600ms, but when the stylesheet
// isn't loaded no transition fires and the module's own safety-net timer
// (UI_TIMEOUTS.NOTIFICATION_LONG, 3000ms) does the removal. Sits above both.
const SPLASH_SETTLE_TIMEOUT_MS = 3500;

// Import the module and its DI setter
let OnboardingManager = null;
let setOnboardingManagerDependencies = null;
let onboardingManagerInstance = null;

export async function runOnboardingManagerTests(resultsDiv) {
    resultsDiv.innerHTML = '<h2>🎓 OnboardingManager Tests (DI-Pure)</h2><h3>Loading module...</h3>';

    // Import the module directly for DI testing
    try {
        const cacheBuster = window.testCacheBuster || Date.now();
        const module = await import(`../modules/ui/onboardingManager.js?v=${cacheBuster}`);
        OnboardingManager = module.OnboardingManager;  // Named export, not default
        setOnboardingManagerDependencies = module.setOnboardingManagerDependencies;
        onboardingManagerInstance = module.onboardingManager;
        resultsDiv.innerHTML = '<h2>🎓 OnboardingManager Tests (DI-Pure)</h2><h3>Running tests...</h3>';
    } catch (e) {
        resultsDiv.innerHTML = `<h2>🎓 OnboardingManager Tests</h2><div class="result fail">❌ Failed to import module: ${e.message}</div>`;
        return { passed: 0, total: 1 };
    }

    let passed = { count: 0 };
    let total = { count: 0 };

    // Create mock dependencies for DI-pure testing
    function createMockDeps(overrides = {}) {
        const mockState = {
            settings: { onboardingCompleted: false, theme: 'default' }
        };
        return {
            AppState: {
                isReady: () => true,
                get: () => mockState,
                update: (fn) => { fn(mockState); return mockState; }
            },
            AppMeta: { version: '1.0.0-test' },
            showNotification: () => {},
            showCycleCreationModal: () => {},
            completeInitialSetup: () => {},
            safeAddEventListenerById: () => {},
            safeAddEventListener: (el, event, handler, options) => {
                if (el && typeof el.addEventListener === 'function') {
                    el.addEventListener(event, handler, options);
                }
            },
            ...overrides
        };
    }

    async function test(name, testFn) {
        total.count++;

        // 🔒 SAVE REAL APP DATA before test runs
        const savedRealData = {};
        const protectedKeys = ['miniCycleData', 'miniCycleForceFullVersion'];
        protectedKeys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) {
                savedRealData[key] = value;
            }
        });

        try {
            const result = testFn();
            // Handle async test functions
            if (result instanceof Promise) {
                await result;
            }
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        } finally {
            // 🔒 RESTORE REAL APP DATA after test completes (even if it failed)
            // Also clean up any modals created during tests
            const testModal = document.getElementById('onboarding-modal');
            if (testModal) {
                testModal.remove();
            }

            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
        }
    }

    // ===== INITIALIZATION TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Initialization</h4>';

    await test('OnboardingManager class exists', () => {
        if (typeof OnboardingManager === 'undefined') {
            throw new Error('OnboardingManager class not found');
        }
    });

    await test('creates instance with DI successfully', () => {
        const mockDeps = createMockDeps();
        setOnboardingManagerDependencies(mockDeps);
        const om = new OnboardingManager();
        if (!om || typeof om.showOnboarding !== 'function') {
            throw new Error('OnboardingManager not properly initialized');
        }
    });

    await test('module exports singleton instance', () => {
        // Module exports onboardingManager as named export
        if (!onboardingManagerInstance) {
            throw new Error('Module-level onboardingManager instance not found');
        }
        if (typeof onboardingManagerInstance.showOnboarding !== 'function') {
            throw new Error('Module instance missing methods');
        }
    });

    await test('accepts dependency injection with AppMeta', () => {
        const mockDeps = createMockDeps();
        setOnboardingManagerDependencies(mockDeps);
        const om = new OnboardingManager();
        // Version property comes from AppMeta when injected
        if (mockDeps.AppMeta && !om.version) {
            throw new Error('Version should come from injected AppMeta');
        }
    });

    // ===== APPSTATE INTEGRATION TESTS (DI-Pure) =====

    resultsDiv.innerHTML += '<h4 class="test-section">🏠 Home View invitation</h4>';

    // Dec 2026: the welcome sat above a window opened under it (Create New
    // Routine from the menu), covering the name box.
    function welcomeWorld() {
        const shown = [];
        const tours = [];
        const creates = [];
        setOnboardingManagerDependencies(createMockDeps({
            startGuidedTour: () => tours.push(true),
            createNewMiniCycle: () => creates.push(true),
            showNotification: (msg, type, dur, opts) => {
                const n = document.createElement('div');
                n.className = 'notification';
                n.innerHTML = '<button class="close-btn"></button>';
                n.querySelector('.close-btn').addEventListener('click', () => n.remove());
                document.body.appendChild(n);
                shown.push({ msg, opts, el: n });
                return n;
            }
        }));
        const om = new OnboardingManager();
        const settle = () => new Promise(resolve => setTimeout(resolve, 30));
        return { om, shown, tours, creates, settle };
    }

    await test('the Home View welcome closes when a window opens while it shows', async () => {
        const { om, shown, settle } = welcomeWorld();
        om._showHomeViewWelcomeNotification();
        if (shown.length !== 1 || !shown[0].el.isConnected) throw new Error('the welcome was not shown');
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        try {
            dialog.showModal();
            await settle();
            if (shown[0].el.isConnected) throw new Error('the welcome stayed on top of the window');
        } finally { dialog.close(); dialog.remove(); om.destroy?.(); }
    });

    await test('the Home View welcome waits while a window is already open, and shows once it closes', async () => {
        const { om, shown, settle } = welcomeWorld();
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        try {
            dialog.showModal();
            om._showHomeViewWelcomeNotification();
            await settle();
            if (shown.length !== 0) throw new Error('the welcome arrived on top of an open window');
            dialog.close();
            await settle();
            if (shown.length !== 1) throw new Error(`the welcome did not follow once the window closed (${shown.length})`);
            om._showHomeViewWelcomeNotification();
            if (shown.length !== 1) throw new Error('the welcome showed twice');
        } finally {
            if (dialog.open) dialog.close();
            dialog.remove();
            shown.forEach(n => n.el.remove());
            om.destroy?.();
        }
    });

    // Dec 2026: closing the welcome for a window took its Start Tour with it,
    // and the welcome had already cancelled the tour manager's own offer, so a
    // user who created a routine first was never offered the tour.
    const { UI_TIMEOUTS: OM_UI } = await import(`../modules/core/constants.js?v=${window.testCacheBuster || Date.now()}`);
    // Bare, like the module's own import, so both read one label instance.
    const { getLabel } = await import('../modules/labels/labelResolver.js');
    const afterSettle = () => new Promise(resolve => setTimeout(resolve, OM_UI.HOME_VIEW_TOUR_OFFER_SETTLE + 150));
    const tourOffers = (shown) => shown.filter(n => n.msg === getLabel('tour.welcomeMessage'));

    await test('a welcome closed for a window offers the tour once the window closes', async () => {
        const { om, shown, tours, settle } = welcomeWorld();
        om._showHomeViewWelcomeNotification();
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        try {
            dialog.showModal();
            await settle();
            if (shown[0].el.isConnected) throw new Error('setup: the welcome should close for the window');
            await afterSettle();
            if (tourOffers(shown).length) throw new Error('the offer came while the window was still open');
            dialog.close();
            await afterSettle();
            const offers = tourOffers(shown);
            if (offers.length !== 1) throw new Error(`expected one tour offer after the window closed, got ${offers.length}`);
            if (offers[0].opts?.actionButton?.label !== getLabel('homeView.startTourButton')) throw new Error('the offer needs the Start Tour button');
            if (offers[0].opts?.secondaryActionButton) throw new Error('Start Tour only, no Create New Routine');
            offers[0].opts.actionButton.onClick();
            if (tours.length !== 1) throw new Error('Start Tour should start the tour');
        } finally {
            if (dialog.open) dialog.close();
            dialog.remove();
            shown.forEach(n => n.el.remove());
            om.destroy?.();
        }
    });

    await test('the welcome\'s Create New Routine offers the tour after the new routine\'s window', async () => {
        const { om, shown, creates } = welcomeWorld();
        om._showHomeViewWelcomeNotification();
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        try {
            shown[0].opts.actionButton.onClick();
            if (creates.length !== 1) throw new Error('Create New Routine should create');
            dialog.showModal();   // the create window, a moment later
            await afterSettle();
            if (tourOffers(shown).length) throw new Error('the offer came over the create window');
            dialog.close();
            await afterSettle();
            if (tourOffers(shown).length !== 1) throw new Error('no tour offer once the routine was created');
        } finally {
            if (dialog.open) dialog.close();
            dialog.remove();
            shown.forEach(n => n.el.remove());
            om.destroy?.();
        }
    });

    await test('the tour offer waits through one window closing and the next opening', async () => {
        const { om, shown } = welcomeWorld();
        om._showHomeViewWelcomeNotification();
        const menu = document.createElement('dialog');
        const create = document.createElement('dialog');
        document.body.append(menu, create);
        try {
            menu.showModal();
            await new Promise(r => setTimeout(r, 30));
            menu.close();                 // the menu closes...
            await new Promise(r => setTimeout(r, 100));
            create.showModal();           // ...and Create New Routine opens
            await afterSettle();
            if (tourOffers(shown).length) throw new Error('the offer landed on the second window');
            create.close();
            await afterSettle();
            if (tourOffers(shown).length !== 1) throw new Error('no offer once both had closed');
        } finally {
            [menu, create].forEach(d => { if (d.open) d.close(); d.remove(); });
            shown.forEach(n => n.el.remove());
            om.destroy?.();
        }
    });

    await test('a welcome closed with its × offers no tour later', async () => {
        const { om, shown } = welcomeWorld();
        om._showHomeViewWelcomeNotification();
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        try {
            shown[0].el.querySelector('.close-btn').click();
            dialog.showModal();
            await new Promise(r => setTimeout(r, 30));
            dialog.close();
            await afterSettle();
            if (tourOffers(shown).length) throw new Error('the × means no');
        } finally {
            if (dialog.open) dialog.close();
            dialog.remove();
            shown.forEach(n => n.el.remove());
            om.destroy?.();
        }
    });

    await test('first focus-view exit invites the user regardless of tour prompts', async () => {
        // Tour prompts became opt-in (Sep 2026) and default to OFF. This
        // invitation is NOT one of them: it is the single offer a brand-new user
        // gets on leaving Focus View for the first time, and it is how they learn
        // the app has a Home View at all. It reaches showNotification directly
        // rather than through guidedTourManager's prompt gate — easy to "tidy"
        // into that gate later and silently strand every new user, so pin it with
        // prompts explicitly disabled.
        const mockState = {
            settings: { onboardingCompleted: false, tourPromptsEnabled: false },
            data: { routine: {} }
        };
        const shown = [];
        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => mockState,
                update: (fn) => { fn(mockState); }
            },
            showNotification: (msg, type, dur, opts) => shown.push({ msg, opts })
        }));
        const om = new OnboardingManager();
        om.armFirstSessionLifecycle();

        document.dispatchEvent(new Event('focusMode:deactivated'));
        await new Promise((r) => setTimeout(r, 30));

        if (shown.length === 0) {
            throw new Error('no invitation shown on first focus-view exit');
        }
        // Both routes out of the welcome must survive: start a routine, or take
        // the tour. The tour button is the only entry point to the Home View tour
        // now that prompts no longer offer it automatically.
        const withTour = shown.find((n) => n.opts?.secondaryActionButton);
        if (!withTour) {
            throw new Error('invitation lost its tour action — that is now the only way in');
        }
        if (!withTour.opts?.actionButton) {
            throw new Error('invitation lost its primary "start a routine" action');
        }
    });

    resultsDiv.innerHTML += '<h4 class="test-section">💾 AppState Integration (DI)</h4>';

    await test('completeOnboarding updates AppState (DI)', () => {
        let updateCalled = false;
        const mockState = {
            settings: { onboardingCompleted: false }
        };

        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState,
                update: (updateFn, save) => {
                    updateCalled = true;
                    updateFn(mockState);
                }
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        // Create mock modal
        const modal = document.createElement('div');
        modal.id = 'onboarding-modal';

        om.completeOnboarding(modal, {}, null);

        if (!updateCalled) {
            throw new Error('AppState.update not called');
        }
        if (mockState.settings.onboardingCompleted !== true) {
            throw new Error('onboardingCompleted not set to true');
        }
    });

    await test('resetOnboarding clears flag in AppState (DI)', () => {
        let updateCalled = false;
        let notificationShown = false;
        const mockState = {
            settings: { onboardingCompleted: true }
        };

        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState,
                update: (updateFn, save) => {
                    updateCalled = true;
                    updateFn(mockState);
                }
            },
            AppMeta: { version: '1.0.0' },
            showNotification: () => { notificationShown = true; }
        });
        const om = new OnboardingManager();

        om.resetOnboarding();

        if (!updateCalled) {
            throw new Error('AppState.update not called');
        }
        if (mockState.settings.onboardingCompleted !== false) {
            throw new Error('onboardingCompleted not set to false');
        }
        if (mockState.settings.onboardingResetRequested !== true) {
            throw new Error('Reset Onboarding must leave the one-shot marker the boot gate reads — cleared flags alone now mean "migrated profile", not "reset"');
        }
    });

    await test('resetOnboarding handles AppState not ready (DI)', () => {
        let notificationShown = false;

        setOnboardingManagerDependencies({
            AppState: { isReady: () => false, get: () => null },
            AppMeta: { version: '1.0.0' },
            showNotification: () => { notificationShown = true; }
        });
        const om = new OnboardingManager();

        // Should not throw
        om.resetOnboarding();

        if (!notificationShown) {
            throw new Error('Should show error notification when AppState not ready');
        }
    });

    // ===== DOM MANIPULATION TESTS (DI-Pure) =====

    resultsDiv.innerHTML += '<h4 class="test-section">🎨 DOM Manipulation (DI)</h4>';

    await test('createOnboardingModal creates modal with correct structure (DI)', () => {
        setOnboardingManagerDependencies(createMockDeps());
        const om = new OnboardingManager();

        const modal = om.createOnboardingModal('default');

        if (!modal || modal.id !== 'onboarding-modal') {
            throw new Error('Modal not created with correct ID');
        }
        if (!modal.querySelector('#onboarding-skip')) {
            throw new Error('Skip button not found');
        }
        if (!modal.querySelector('#onboarding-step-content')) {
            throw new Error('Step content container not found');
        }
        if (!modal.querySelector('#onboarding-next')) {
            throw new Error('Next button not found');
        }
        if (!modal.querySelector('#onboarding-prev')) {
            throw new Error('Prev button not found');
        }

        // Cleanup
        modal.remove();
    });

    await test('createOnboardingModal applies theme correctly (DI)', () => {
        setOnboardingManagerDependencies(createMockDeps());
        const om = new OnboardingManager();

        const modal = om.createOnboardingModal('ocean');

        const content = modal.querySelector('.onboarding-content');
        if (!content || !content.className.includes('theme-ocean')) {
            throw new Error('Theme not applied correctly');
        }

        // Cleanup
        modal.remove();
    });

    await test('showOnboarding creates modal in DOM (DI)', () => {
        const mockState = {
            settings: { theme: 'default', onboardingCompleted: false }
        };
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        if (!modal) {
            throw new Error('Modal not added to DOM');
        }

        // Cleanup
        modal.remove();
    });

    await test('showOnboarding handles AppState not ready (DI)', () => {
        setOnboardingManagerDependencies({
            AppState: { isReady: () => false, get: () => null },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        // Should not throw
        om.showOnboarding({}, null);

        // Should not create modal
        const modal = document.getElementById('onboarding-modal');
        if (modal) {
            modal.remove();
            throw new Error('Should not create modal when AppState not ready');
        }
    });

    await test('showOnboarding handles missing settings object (DI)', () => {
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => ({}) // Missing settings
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        // Should not throw, should use default theme
        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        if (modal) {
            const content = modal.querySelector('.onboarding-content');
            if (!content.className.includes('theme-default')) {
                throw new Error('Should use default theme when settings missing');
            }
            modal.remove();
        }
    });

    await test('modal contains 3 steps of content (DI)', () => {
        const mockState = {
            settings: { theme: 'default', onboardingCompleted: false }
        };
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        if (!modal) {
            throw new Error('Modal not created');
        }

        const stepContent = modal.querySelector('#onboarding-step-content');
        if (!stepContent || !stepContent.innerHTML.includes('Welcome to miniCycle')) {
            throw new Error('First step content not rendered');
        }

        // Cleanup
        modal.remove();
    });

    // ===== MODAL CONTROLS TESTS (DI-Pure) =====

    resultsDiv.innerHTML += '<h4 class="test-section">🎮 Modal Controls (DI)</h4>';

    await test('next button advances to step 2 (DI)', () => {
        const mockState = {
            settings: { theme: 'default' }
        };
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        const nextBtn = modal.querySelector('#onboarding-next');
        const stepContent = modal.querySelector('#onboarding-step-content');

        // Click next
        nextBtn.click();

        // Check if step content changed
        if (!stepContent.innerHTML.includes('How Cycles Work')) {
            throw new Error('Did not advance to step 2');
        }

        // Cleanup
        modal.remove();
    });

    await test('prev button goes back to step 1 (DI)', () => {
        const mockState = {
            settings: { theme: 'default' }
        };
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        const nextBtn = modal.querySelector('#onboarding-next');
        const prevBtn = modal.querySelector('#onboarding-prev');
        const stepContent = modal.querySelector('#onboarding-step-content');

        // Go to step 2
        nextBtn.click();

        // Go back to step 1
        prevBtn.click();

        // Check if back to step 1
        if (!stepContent.innerHTML.includes('Welcome to miniCycle')) {
            throw new Error('Did not go back to step 1');
        }

        // Cleanup
        modal.remove();
    });

    await test('prev button hidden on first step (DI)', () => {
        const mockState = {
            settings: { theme: 'default' }
        };
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        const prevBtn = modal.querySelector('#onboarding-prev');

        if (!prevBtn.classList.contains('hidden')) {
            throw new Error('Prev button should be hidden on first step');
        }

        // Cleanup
        modal.remove();
    });

    await test('next button shows "Let\'s Go!" on last step (DI)', () => {
        const mockState = {
            settings: { theme: 'default' }
        };
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        const nextBtn = modal.querySelector('#onboarding-next');

        // Go to last step
        nextBtn.click();
        nextBtn.click();

        // On the last step, the button shows getLabel('onboarding.start') which is "Let's Go!" + 🚀
        if (!nextBtn.textContent.includes("Let's Go!")) {
            throw new Error(`Next button should show "Let's Go!" on last step, got "${nextBtn.textContent}"`);
        }

        // Cleanup
        modal.remove();
    });

    await test('skip button completes onboarding (DI)', () => {
        let updateCalled = false;
        const mockState = {
            settings: { theme: 'default', onboardingCompleted: false }
        };

        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState,
                update: (updateFn) => {
                    updateCalled = true;
                    updateFn(mockState);
                }
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');
        const skipBtn = modal.querySelector('#onboarding-skip');

        // Click skip
        skipBtn.click();

        if (!updateCalled) {
            throw new Error('Skip should complete onboarding');
        }
        if (mockState.settings.onboardingCompleted !== true) {
            throw new Error('onboardingCompleted should be true after skip');
        }
    });

    await test('clicking outside modal completes onboarding (DI)', () => {
        let updateCalled = false;
        const mockState = {
            settings: { theme: 'default', onboardingCompleted: false }
        };

        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockState,
                update: (updateFn) => {
                    updateCalled = true;
                    updateFn(mockState);
                }
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        om.showOnboarding({}, null);

        const modal = document.getElementById('onboarding-modal');

        // Simulate click on modal background (not content)
        const event = new MouseEvent('click', { bubbles: true });
        Object.defineProperty(event, 'target', { value: modal, enumerable: true });
        modal.dispatchEvent(event);

        if (!updateCalled) {
            throw new Error('Click outside should complete onboarding');
        }
    });

    // ===== FLOW INTEGRATION TESTS (DI-Pure) =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔄 Flow Integration (DI)</h4>';

    // NOTE: Async test for 'showCycleCreationModal when no cycle' removed - flaky in automated
    // test environment due to setTimeout timing issues. Run manually in browser test suite.

    await test('completeOnboarding calls completeInitialSetup when has cycle (DI)', () => {
        let setupCalled = false;

        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => ({ settings: {} }),
                update: (updateFn) => { updateFn({ settings: {} }); }
            },
            AppMeta: { version: '1.0.0' },
            completeInitialSetup: () => { setupCalled = true; }
        });
        const om = new OnboardingManager();

        const modal = document.createElement('div');
        modal.id = 'onboarding-modal';

        const cycles = { 'cycle1': { title: 'Test Cycle' } };

        // Complete with active cycle
        om.completeOnboarding(modal, cycles, 'cycle1');

        if (!setupCalled) {
            throw new Error('completeInitialSetup should be called when has active cycle');
        }
    });

    await test('completeOnboarding removes modal from DOM (DI)', () => {
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => ({ settings: {} }),
                update: (updateFn) => { updateFn({ settings: {} }); }
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        const modal = document.createElement('div');
        modal.id = 'onboarding-modal';
        document.body.appendChild(modal);

        om.completeOnboarding(modal, {}, null);

        // Modal should be removed
        const checkModal = document.getElementById('onboarding-modal');
        if (checkModal) {
            throw new Error('Modal should be removed after completion');
        }
    });

    await test('completeOnboarding handles missing dependencies gracefully (DI)', () => {
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => ({ settings: {} }),
                update: (updateFn) => { updateFn({ settings: {} }); }
            },
            AppMeta: { version: '1.0.0' }
            // No showCycleCreationModal or completeInitialSetup
        });
        const om = new OnboardingManager();

        const modal = document.createElement('div');
        modal.id = 'onboarding-modal';

        // Should not throw
        om.completeOnboarding(modal, {}, null);
    });

    // ===== MODULE EXPORTS TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Exports</h4>';

    await test('OnboardingManager class is exported', () => {
        if (typeof OnboardingManager !== 'function') {
            throw new Error('OnboardingManager class not exported');
        }
    });

    await test('setOnboardingManagerDependencies function is exported', () => {
        if (typeof setOnboardingManagerDependencies !== 'function') {
            throw new Error('setOnboardingManagerDependencies not exported');
        }
    });

    await test('module instance can call showOnboarding', () => {
        if (!onboardingManagerInstance) {
            throw new Error('Module instance not available');
        }
        if (typeof onboardingManagerInstance.showOnboarding !== 'function') {
            throw new Error('Module instance missing showOnboarding method');
        }
    });

    await test('module instance is OnboardingManager type', () => {
        if (!onboardingManagerInstance) {
            throw new Error('Module instance not available');
        }
        if (!(onboardingManagerInstance instanceof OnboardingManager)) {
            throw new Error('Module instance is not OnboardingManager type');
        }
    });

    // ===== ERROR HANDLING TESTS (DI-Pure) =====

    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling (DI)</h4>';

    await test('handles null AppState gracefully (DI)', () => {
        setOnboardingManagerDependencies({
            AppState: null,
            AppMeta: { version: '1.0.0' },
            showNotification: () => {}
        });
        const om = new OnboardingManager();

        // Should not throw
        om.showOnboarding({}, null);
        om.resetOnboarding();
    });

    await test('handles null cycles and activeCycle (DI)', () => {
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => ({ settings: {} }),
                update: (updateFn) => { updateFn({ settings: {} }); }
            },
            AppMeta: { version: '1.0.0' }
        });
        const om = new OnboardingManager();

        const modal = document.createElement('div');

        // Should not throw
        om.completeOnboarding(modal, null, null);
        om.completeOnboarding(modal, undefined, undefined);
    });

    await test('resetOnboarding handles missing showNotification (DI)', () => {
        setOnboardingManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => ({ settings: {} }),
                update: (updateFn) => { updateFn({ settings: {} }); }
            },
            AppMeta: { version: '1.0.0' }
            // No showNotification - falls back to console
        });
        const om = new OnboardingManager();

        // Should not throw (uses fallback notification)
        om.resetOnboarding();
    });

    // ===== FIRST-RUN FOCUS-FIRST FLOW =====

    resultsDiv.innerHTML += '<h4 class="test-section">🚀 First-Run Focus-First Flow</h4>';

    await test('runFirstRunFlow loads sample, sets focus state, attaches lifecycle', async () => {
        const state = { settings: {}, data: { routine: {} } };
        let preloadCalled = false;
        let activateCalled = false;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            preloadInitialRunCycle: async () => { preloadCalled = true; return true; },
            activateFocusMode: () => { activateCalled = true; },
            appInit: { isAppReady: () => true }
        }));
        const om = new OnboardingManager();

        const ok = await om.runFirstRunFlow();

        if (!ok) throw new Error('runFirstRunFlow returned false on success path');
        if (!preloadCalled) throw new Error('preloadInitialRunCycle was not called');
        if (state.settings.focusModeActive !== true) {
            throw new Error('state.settings.focusModeActive should be true after runFirstRunFlow');
        }
        if (!activateCalled) throw new Error('activateFocusMode was not called when isAppReady=true');

        // Cleanup any listeners that armFirstSessionLifecycle attached
        om.destroy();
    });

    await test('runFirstRunFlow rolls back focus state when sample load fails', async () => {
        const state = { settings: {}, data: { routine: {} } };
        let creationModalShown = false;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            preloadInitialRunCycle: async () => false,
            activateFocusMode: () => {},
            showCycleCreationModal: () => { creationModalShown = true; },
            appInit: { isAppReady: () => true }
        }));
        const om = new OnboardingManager();

        const ok = await om.runFirstRunFlow();

        if (ok) throw new Error('runFirstRunFlow should return false when load fails');
        if (state.settings.focusModeActive !== false) {
            throw new Error('focusModeActive should be rolled back to false on failure');
        }
        if (!creationModalShown) throw new Error('showCycleCreationModal should be called as fallback');

        om.destroy();
    });

    await test('runFirstRunFlow defers activation until init:app-ready when app not ready', async () => {
        const state = { settings: {}, data: { routine: {} } };
        let activateCalled = false;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            preloadInitialRunCycle: async () => true,
            activateFocusMode: () => { activateCalled = true; },
            appInit: { isAppReady: () => false }
        }));
        const om = new OnboardingManager();

        await om.runFirstRunFlow();

        if (activateCalled) throw new Error('activate should NOT fire before init:app-ready when app not ready');

        // Simulate the app-ready event firing
        document.dispatchEvent(new Event('init:app-ready'));

        if (!activateCalled) throw new Error('activate should fire after init:app-ready');

        om.destroy();
    });

    await test('first focus-view exit marks onboardingCompleted + dispatches setup-complete', async () => {
        const state = { settings: {}, data: { routine: {} } };
        let setupCompleteFired = false;
        const onSetupComplete = () => { setupCompleteFired = true; };
        document.addEventListener('onboarding:setup-complete', onSetupComplete);

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            preloadInitialRunCycle: async () => true,
            activateFocusMode: () => {},
            appInit: { isAppReady: () => true }
        }));
        const om = new OnboardingManager();

        await om.runFirstRunFlow();

        // Simulate user exiting focus view
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        if (state.settings.onboardingCompleted !== true) {
            throw new Error('onboardingCompleted should be true after first focus exit');
        }
        if (!setupCompleteFired) throw new Error('onboarding:setup-complete event should fire on first focus exit');

        document.removeEventListener('onboarding:setup-complete', onSetupComplete);
        om.destroy();
    });

    await test('first focus-view exit shows Home View welcome notification with action button', async () => {
        const state = { settings: {}, data: { routine: {} } };
        const notificationCalls = [];
        let createNewCalled = 0;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            preloadInitialRunCycle: async () => true,
            activateFocusMode: () => {},
            appInit: { isAppReady: () => true },
            showNotification: (msg, type, duration, options) => {
                notificationCalls.push({ msg, type, duration, options });
            },
            createNewMiniCycle: () => { createNewCalled++; }
        }));
        const om = new OnboardingManager();

        await om.runFirstRunFlow();
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        // Should have exactly one notification with the home-view welcome message
        // (the activation toast was muted by runFirstRunFlow's silent activate).
        const welcomeCalls = notificationCalls.filter(
            n => typeof n.msg === 'string' && /Welcome to Home View/.test(n.msg)
        );
        if (welcomeCalls.length !== 1) {
            throw new Error(
                `Expected exactly one Home View welcome notification, got ${welcomeCalls.length}. ` +
                `All calls: ${JSON.stringify(notificationCalls.map(c => c.msg))}`
            );
        }

        // Notification should carry the action button + className opt-in
        const call = welcomeCalls[0];
        if (!call.options?.actionButton?.label) {
            throw new Error('Welcome notification should have an actionButton with a label');
        }
        if (typeof call.options.actionButton.onClick !== 'function') {
            throw new Error('Welcome notification actionButton should have an onClick function');
        }
        if (call.options.className !== 'notification-titled') {
            throw new Error(`Expected className "notification-titled", got "${call.options.className}"`);
        }

        // Action button should call createNewMiniCycle when clicked
        call.options.actionButton.onClick();
        if (createNewCalled !== 1) {
            throw new Error(`Expected createNewMiniCycle to be called once, got ${createNewCalled}`);
        }

        om.destroy();
    });

    await test('Home View welcome notification fires only once (one-shot listener)', async () => {
        const state = { settings: {}, data: { routine: {} } };
        const notificationCalls = [];

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            preloadInitialRunCycle: async () => true,
            activateFocusMode: () => {},
            appInit: { isAppReady: () => true },
            showNotification: (msg, type, duration, options) => {
                notificationCalls.push({ msg, type, duration, options });
            }
        }));
        const om = new OnboardingManager();

        await om.runFirstRunFlow();
        // Fire the event multiple times — only the first should trigger the welcome
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        const welcomeCalls = notificationCalls.filter(
            n => typeof n.msg === 'string' && /Welcome to Home View/.test(n.msg)
        );
        if (welcomeCalls.length !== 1) {
            throw new Error(
                `Welcome notification should fire exactly once across multiple focus-exits, got ${welcomeCalls.length}`
            );
        }

        om.destroy();
    });

    await test('resetOnboarding does NOT mount welcome banner immediately (deferred to next launch)', () => {
        const state = { settings: { onboardingCompleted: true } };

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            }
        }));
        const om = new OnboardingManager();

        // Spy on _attachFirstSessionLifecycle to verify it is NOT invoked
        let attachCalled = 0;
        const original = om._attachFirstSessionLifecycle?.bind(om);
        om._attachFirstSessionLifecycle = function (...args) {
            attachCalled++;
            return original?.(...args);
        };

        om.resetOnboarding();

        if (attachCalled !== 0) {
            throw new Error(
                `resetOnboarding should defer onboarding to next launch — ` +
                `_attachFirstSessionLifecycle should NOT be called, got ${attachCalled} calls`
            );
        }

        // Flags should still be cleared so the next launch picks the right surface
        if (state.settings.onboardingCompleted !== false) {
            throw new Error('resetOnboarding should clear onboardingCompleted to false');
        }
        if (state.settings.firstRunWelcomeDismissed !== false) {
            throw new Error('resetOnboarding should clear firstRunWelcomeDismissed to false');
        }

        om.destroy();
    });

    await test('beforeunload does NOT graduate onboarding (closing app keeps welcome+splash on reload)', async () => {
        const state = { settings: {}, data: { routine: {} } };

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            preloadInitialRunCycle: async () => true,
            activateFocusMode: () => {},
            appInit: { isAppReady: () => true }
        }));
        const om = new OnboardingManager();

        await om.runFirstRunFlow();

        // Simulate beforeunload — should NOT mark onboarding complete.
        // Per spec: only dismiss-welcome OR exit-focus-mode graduates the user.
        window.dispatchEvent(new Event('beforeunload'));

        if (state.settings.onboardingCompleted === true) {
            throw new Error('onboardingCompleted should NOT be true after just a beforeunload');
        }

        om.destroy();
    });

    // === STANDALONE WELCOME SPLASH (create / sample first-run picks) ===

    // Earlier tests can leave a splash mid-fade: _hideFirstRunSplash clears
    // the instance reference immediately but the element lives on until its
    // own removal timer fires, so destroy() can no longer reach it. Start from
    // a known-empty DOM instead of inheriting one.
    const clearSplashDom = () => {
        document.querySelectorAll('#first-run-splash').forEach(el => el.remove());
    };

    await test('showWelcomeSplash mounts the centered splash and skips the banner hand-off', async () => {
        clearSplashDom();
        const state = { settings: {}, data: { routine: {} } };
        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } }
        }));
        const om = new OnboardingManager();

        const done = om.showWelcomeSplash();

        const splash = document.getElementById('first-run-splash');
        if (!splash) throw new Error('showWelcomeSplash should mount #first-run-splash');
        if (typeof done?.then !== 'function') throw new Error('showWelcomeSplash must return a promise (callers gate their dialog on it)');
        // Phase 3 flies each word up to the welcome banner. There is no banner
        // on the create/sample paths, so no word may be put in landing mode.
        if (splash.querySelector('.first-run-splash__word--landing')) {
            throw new Error('standalone splash must NOT run the phase-3 banner landing');
        }

        om.destroy();
        await done; // destroy must settle it — see the stranding test below
    });

    await test('showWelcomeSplash resolves once the splash is gone', async () => {
        clearSplashDom();
        const state = { settings: {}, data: { routine: {} } };
        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } }
        }));
        const om = new OnboardingManager();

        const done = om.showWelcomeSplash();
        // Hold the element itself — asserting via getElementById would pick up
        // any unrelated splash and make this test depend on DOM cleanliness.
        const splashEl = document.getElementById('first-run-splash');

        // Drive the lifecycle directly rather than waiting out the real ~6s
        // cascade — the contract under test is "hide ⇒ promise settles".
        om._hideFirstRunSplash();

        const outcome = await Promise.race([
            done.then(() => 'settled'),
            new Promise(r => setTimeout(() => r('timeout'), SPLASH_SETTLE_TIMEOUT_MS))
        ]);
        if (outcome !== 'settled') throw new Error('promise should settle after the splash is hidden + removed');
        if (splashEl.isConnected) {
            throw new Error('splash element should be removed from the DOM before the promise settles');
        }

        om.destroy();
    });

    await test('destroy settles a pending splash promise (never strands the create/sample dialog)', async () => {
        clearSplashDom();
        const state = { settings: {}, data: { routine: {} } };
        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } }
        }));
        const om = new OnboardingManager();

        const done = om.showWelcomeSplash();
        om.destroy(); // e.g. a boot retry mid-splash

        // If destroy leaked the resolver, this race resolves to 'timeout' and
        // the real app would sit on a black screen with no dialog forever.
        const outcome = await Promise.race([
            done.then(() => 'settled'),
            new Promise(r => setTimeout(() => r('timeout'), SPLASH_SETTLE_TIMEOUT_MS))
        ]);
        if (outcome !== 'settled') throw new Error('destroy must settle the splash promise, not strand awaiting callers');
    });

    await test('showWelcomeSplash adopts a pre-boot #first-run-splash instead of mounting a second one', async () => {
        clearSplashDom();
        // Mirror what miniCycle.html's showPrebootSplash mounts at tap time:
        // the marker class plus at least one char span the module can read.
        const preboot = document.createElement('div');
        preboot.id = 'first-run-splash';
        preboot.className = 'first-run-splash first-run-splash--preboot';
        const ch = document.createElement('span');
        ch.className = 'first-run-splash__char';
        ch.textContent = 'W';
        preboot.appendChild(ch);
        document.body.appendChild(preboot);

        const state = { settings: {}, data: { routine: {} } };
        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } }
        }));
        const om = new OnboardingManager();

        const done = om.showWelcomeSplash();

        const splashes = document.querySelectorAll('#first-run-splash');
        if (splashes.length !== 1) throw new Error(`expected exactly one splash, found ${splashes.length}`);
        if (splashes[0] !== preboot) throw new Error('module must adopt the pre-boot splash element, not replace it');
        if (typeof done?.then !== 'function') throw new Error('adopted splash must still return the completion promise');

        // Same contract as a fresh splash: hide ⇒ element removed ⇒ promise settles.
        om._hideFirstRunSplash();
        const outcome = await Promise.race([
            done.then(() => 'settled'),
            new Promise(r => setTimeout(() => r('timeout'), SPLASH_SETTLE_TIMEOUT_MS))
        ]);
        if (outcome !== 'settled') throw new Error('adopted splash promise should settle after hide');
        if (preboot.isConnected) throw new Error('adopted splash should be removed from the DOM');

        om.destroy();
    });

    await test('showWelcomeSplash honours a pre-boot tap-to-skip request immediately', async () => {
        clearSplashDom();
        const preboot = document.createElement('div');
        preboot.id = 'first-run-splash';
        preboot.className = 'first-run-splash first-run-splash--preboot';
        preboot.setAttribute('data-skip', '1'); // user tapped before boot arrived
        const ch = document.createElement('span');
        ch.className = 'first-run-splash__char';
        ch.textContent = 'W';
        preboot.appendChild(ch);
        document.body.appendChild(preboot);

        const state = { settings: {}, data: { routine: {} } };
        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } }
        }));
        const om = new OnboardingManager();

        const done = om.showWelcomeSplash();
        // No hide() call here: the skip request alone must settle it.
        const outcome = await Promise.race([
            done.then(() => 'settled'),
            new Promise(r => setTimeout(() => r('timeout'), SPLASH_SETTLE_TIMEOUT_MS))
        ]);
        if (outcome !== 'settled') throw new Error('a pre-boot skip must settle the splash without waiting out the cascade');
        if (preboot.isConnected) throw new Error('skipped splash should be removed from the DOM');
        om.destroy();
    });

    await test('showWelcomeSplash removes a stranded pre-boot splash when the welcome was already dismissed', async () => {
        clearSplashDom();
        const preboot = document.createElement('div');
        preboot.id = 'first-run-splash';
        preboot.className = 'first-run-splash first-run-splash--preboot';
        document.body.appendChild(preboot);

        const state = { settings: { firstRunWelcomeDismissed: true }, data: { routine: {} } };
        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } }
        }));
        const om = new OnboardingManager();

        await om.showWelcomeSplash(); // resolves immediately by contract
        if (!preboot.classList.contains('first-run-splash--fading')) {
            throw new Error('dismissed state must start fading the pre-boot splash, not leave it covering the app');
        }
        await new Promise(r => setTimeout(r, SPLASH_SETTLE_TIMEOUT_MS));
        if (preboot.isConnected) throw new Error('pre-boot splash should be removed after its fade');
        om.destroy();
    });

    await test('showWelcomeSplash no-ops once the welcome has been dismissed', async () => {
        const state = { settings: { firstRunWelcomeDismissed: true }, data: { routine: {} } };
        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } }
        }));
        const om = new OnboardingManager();

        const done = om.showWelcomeSplash();
        if (document.getElementById('first-run-splash')) {
            throw new Error('splash must not mount for a user who already dismissed the welcome');
        }
        // Must still resolve — the caller opens its dialog off this promise.
        const outcome = await Promise.race([
            done.then(() => 'settled'),
            new Promise(r => setTimeout(() => r('timeout'), SPLASH_SETTLE_TIMEOUT_MS))
        ]);
        if (outcome !== 'settled') throw new Error('gated-off splash must still resolve immediately');

        om.destroy();
    });

    await test('armFirstSessionLifecycle is idempotent', async () => {
        const state = { settings: {}, data: { routine: {} } };
        let updateCount = 0;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { updateCount++; fn(state); return state; }
            }
        }));
        const om = new OnboardingManager();

        om.armFirstSessionLifecycle();
        om.armFirstSessionLifecycle();  // second call should be a no-op
        om.armFirstSessionLifecycle();  // third too

        // Only one set of listeners should be registered — fire the focus-exit
        // event once and confirm only one update happens.
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        if (updateCount !== 1) {
            throw new Error(`Expected exactly 1 AppState.update from focus-exit, got ${updateCount}`);
        }

        om.destroy();
    });

    await test('destroy cleans up first-session lifecycle listeners', async () => {
        const state = { settings: {}, data: { routine: {} } };
        let updateCount = 0;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { updateCount++; fn(state); return state; }
            },
            preloadInitialRunCycle: async () => true,
            activateFocusMode: () => {},
            appInit: { isAppReady: () => true }
        }));
        const om = new OnboardingManager();

        await om.runFirstRunFlow();
        om.destroy();

        // Listeners should be removed — events post-destroy should not flip state
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));
        window.dispatchEvent(new Event('beforeunload'));

        if (state.settings.onboardingCompleted === true) {
            throw new Error('onboardingCompleted should not flip after destroy');
        }
    });

    // ===== SAMPLE / CREATE FIRST-EXIT WELCOME =====

    resultsDiv.innerHTML += '<h4 class="test-section">🏠 First-exit Home View welcome (sample vs create)</h4>';

    // Detect the merged "Welcome to Home View" notification by its distinctive
    // shape: a 4th options arg carrying BOTH a primary and secondary action
    // button. The "we start you in Focus View" toast has no options arg.
    const isMergedWelcome = (args) => !!(args[3] && args[3].actionButton && args[3].secondaryActionButton);

    await test('the first Focus View exit removes the "started you in Focus View" notice at once', async () => {
        const state = { settings: {}, data: { routine: {} } };
        const notice = document.createElement('div');
        const close = document.createElement('button');
        close.className = 'close-btn';
        let closed = 0;
        close.addEventListener('click', () => { closed++; });
        notice.appendChild(close);
        document.body.appendChild(notice);

        setOnboardingManagerDependencies(createMockDeps({
            AppState: { isReady: () => true, get: () => state, update: (fn) => { fn(state); return state; } },
            appInit: { isAppReady: () => true },
            activateFocusMode: () => {},
            showNotification: () => notice,
            markTourWelcomeShown: () => {},
            createNewMiniCycle: () => {},
            startGuidedTour: () => {}
        }));
        const om = new OnboardingManager();
        await om.startFocusViewForNewRoutine('sample');
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        const stillThere = notice.isConnected;
        notice.remove();
        om.destroy();
        if (stillThere) throw new Error('the notice should leave the page the moment Focus View is exited');
        if (closed !== 1) throw new Error('the notice should close through its own button, so its timers stop');
    });

    await test('startFocusViewForNewRoutine("sample") shows merged Home View welcome on first focus exit', async () => {
        const state = { settings: {}, data: { routine: {} } };
        const notifications = [];
        let tourWelcomeMarked = 0;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            appInit: { isAppReady: () => true },
            activateFocusMode: () => {},
            showNotification: (...args) => { notifications.push(args); },
            markTourWelcomeShown: () => { tourWelcomeMarked++; },
            createNewMiniCycle: () => {},
            startGuidedTour: () => {}
        }));
        const om = new OnboardingManager();

        await om.startFocusViewForNewRoutine('sample');

        // Not until they leave Focus View — only the focus-view toast so far.
        if (notifications.filter(isMergedWelcome).length !== 0) {
            throw new Error('Merged welcome should not fire before Focus View is exited');
        }

        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        const merged = notifications.filter(isMergedWelcome);
        if (merged.length !== 1) {
            throw new Error(`Expected exactly 1 merged welcome on focus exit, got ${merged.length}`);
        }
        if (tourWelcomeMarked !== 1) {
            throw new Error('markTourWelcomeShown should fire once so the auto tour-welcome does not stack');
        }

        om.destroy();
    });

    await test('startFocusViewForNewRoutine("create") DOES show merged welcome on focus exit', async () => {
        const state = { settings: {}, data: { routine: {} } };
        const notifications = [];
        let tourWelcomeMarked = 0;

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            appInit: { isAppReady: () => true },
            activateFocusMode: () => {},
            showNotification: (...args) => { notifications.push(args); },
            markTourWelcomeShown: () => { tourWelcomeMarked++; }
        }));
        const om = new OnboardingManager();

        await om.startFocusViewForNewRoutine('create');
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        // Inverted Sep 2026. "create" used to be excluded here because
        // guidedTourManager's lighter first-exit prompt covered it — but that
        // prompt became opt-in and now defaults to OFF, so the exclusion left
        // create users with NOTHING on their first exit. The exclusion depended
        // on a behaviour owned by another module, which is what made it rot
        // silently. Every first-run choice now gets the welcome.
        const merged = notifications.filter(isMergedWelcome).length;
        if (merged !== 1) {
            throw new Error(`Create path must show the merged welcome exactly once, got ${merged}`);
        }
        if (tourWelcomeMarked !== 1) {
            throw new Error('showing the merged welcome must suppress the delayed auto tour-welcome');
        }

        om.destroy();
    });

    await test('sample first-exit welcome fires only once across repeated focus exits', async () => {
        const state = { settings: {}, data: { routine: {} } };
        const notifications = [];

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            appInit: { isAppReady: () => true },
            activateFocusMode: () => {},
            showNotification: (...args) => { notifications.push(args); },
            markTourWelcomeShown: () => {},
            createNewMiniCycle: () => {},
            startGuidedTour: () => {}
        }));
        const om = new OnboardingManager();

        await om.startFocusViewForNewRoutine('sample');
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));
        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        const merged = notifications.filter(isMergedWelcome);
        if (merged.length !== 1) {
            throw new Error(`Expected merged welcome exactly once across repeated exits, got ${merged.length}`);
        }

        om.destroy();
    });

    await test('destroy cleans up the pending sample first-exit welcome listener', async () => {
        const state = { settings: {}, data: { routine: {} } };
        const notifications = [];

        setOnboardingManagerDependencies(createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { fn(state); return state; }
            },
            appInit: { isAppReady: () => true },
            activateFocusMode: () => {},
            showNotification: (...args) => { notifications.push(args); },
            markTourWelcomeShown: () => {}
        }));
        const om = new OnboardingManager();

        await om.startFocusViewForNewRoutine('sample');
        om.destroy();

        document.dispatchEvent(new CustomEvent('focusMode:deactivated'));

        if (notifications.filter(isMergedWelcome).length !== 0) {
            throw new Error('Merged welcome should not fire after destroy — the one-shot listener must be removed');
        }
    });

    // ===== REPLAY (Welcome Screen → "How cycles work") =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔁 Replay for a returning user</h4>';

    function replayDeps(calls) {
        const state = {
            settings: { onboardingCompleted: true, theme: 'default' },
            data: { routine: { r1: { title: 'Mine', tasks: [{ id: 't1', text: 'A' }] } } },
            appState: { activeRoutineId: 'r1' }
        };
        return createMockDeps({
            AppState: {
                isReady: () => true,
                get: () => state,
                update: (fn) => { calls.updates++; fn(state); return state; }
            },
            completeInitialSetup: () => { calls.setup++; },
            preloadGettingStartedCycle: () => { calls.sample++; return Promise.resolve(true); }
        });
    }

    await test('replayOnboarding shows the walkthrough and changes nothing on close', async () => {
        // Earlier tests in this file can leave a first-run banner mounted, and an
        // open banner counts as "already showing" (replayOnboarding returns early).
        document.getElementById('first-run-welcome')?.remove();
        const calls = { updates: 0, setup: 0, sample: 0 };
        setOnboardingManagerDependencies(replayDeps(calls));
        const om = new OnboardingManager();
        if (om.replayOnboarding() !== true) throw new Error('replay reported failure');
        if (!document.getElementById('onboarding-modal')) throw new Error('no walkthrough shown');
        if (document.body.classList.contains('onboarding-active')) {
            throw new Error('a replay must not swap the routine for the first-run placeholder');
        }
        document.getElementById('onboarding-skip').click();
        await new Promise(r => setTimeout(r, 350));
        if (document.getElementById('onboarding-modal')) throw new Error('walkthrough still open after Skip');
        if (calls.updates !== 0) throw new Error(`a replay wrote state ${calls.updates} time(s)`);
        if (calls.setup !== 0) throw new Error('a replay re-ran the first-launch setup');
        if (calls.sample !== 0) throw new Error('a replay loaded the sample routine');
    });

    await test('replay in Focus View plays the Focus View onboarding (banner), not the Home View modal', async () => {
        const calls = { updates: 0, setup: 0, sample: 0 };
        const deps = replayDeps(calls);
        deps.AppState.get().settings.focusModeActive = true;
        deps.AppState.get().settings.firstRunWelcomeDismissed = true; // a graduated user
        setOnboardingManagerDependencies(deps);
        const om = new OnboardingManager();
        try {
            if (om.replayOnboarding() !== true) throw new Error('replay reported failure');
            if (document.getElementById('onboarding-modal')) throw new Error('showed the Home View modal in Focus View');
            if (!document.getElementById('first-run-welcome')) throw new Error('no Focus View welcome banner');
            document.getElementById('first-run-welcome-dismiss').click();
            if (calls.updates !== 0) throw new Error(`closing the replayed banner wrote state ${calls.updates} time(s)`);

            // A second replay, then leaving Focus View removes it.
            await new Promise(r => setTimeout(r, 1200)); // the first banner's fade-out
            om.replayOnboarding();
            if (!document.getElementById('first-run-welcome')) throw new Error('second replay showed nothing');
            document.dispatchEvent(new Event('focusMode:deactivated'));
            await new Promise(r => setTimeout(r, 1200));
            if (document.getElementById('first-run-welcome')) throw new Error('leaving Focus View left the replayed banner up');
            if (calls.updates !== 0) throw new Error('a Focus View replay wrote state');
        } finally {
            om._hideFirstRunSplash();
            om._carousel._hideFirstRunWelcome();
            om.destroy();
        }
    });

    await test('after a replay, a real onboarding still records completion', async () => {
        const calls = { updates: 0, setup: 0, sample: 0 };
        const deps = replayDeps(calls);
        setOnboardingManagerDependencies(deps);
        const om = new OnboardingManager();
        om.replayOnboarding();
        document.getElementById('onboarding-skip').click();
        const state = deps.AppState.get();
        state.settings.onboardingCompleted = false;
        om.showOnboarding(state.data.routine, 'r1', state);
        document.getElementById('onboarding-skip').click();
        if (state.settings.onboardingCompleted !== true || calls.updates !== 1) {
            throw new Error('the replay flag leaked into the next onboarding');
        }
        if (calls.setup !== 1) throw new Error('the real onboarding should run the first-launch setup');
        document.body.classList.remove('onboarding-active');
    });

    // ===== SUMMARY =====

    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">🎉 All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }

    return { passed: passed.count, total: total.count };
}
