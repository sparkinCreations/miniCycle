/**
 * ModalManager Browser Tests
 * Test functions for module-test-suite.html
 *
 * Updated for Phase 3 DI Pattern - direct module imports with DI
 */

import {
    setupTestEnvironment,
    createProtectedTest,
    createMockNotification,
    createMockHideMainMenu,
    createMockSanitizeInput
} from './testHelpers.js';

// Direct import from module (not via appContext which may not be populated)
import {
    ModalManager,
    setModalManagerDependencies,
    initModalManager,
    getModalManager
} from '../modules/ui/modalManager.js';
import { getLabel } from '../modules/labels/labelResolver.js';

export async function runModalManagerTests(resultsDiv) {
    resultsDiv.innerHTML = '<h2>🎭 ModalManager Tests</h2><h3>Setting up mocks...</h3>';

    // =====================================================
    // Use shared testHelpers for comprehensive mock setup
    // =====================================================
    const env = await setupTestEnvironment();

    // =====================================================
    // Create mock dependencies for tests
    // =====================================================
    const mockShowNotification = createMockNotification();
    const mockHideMainMenu = createMockHideMainMenu();
    const mockSanitizeInput = createMockSanitizeInput();
    const mockSafeAddEventListener = (el, ev, fn) => {
        el?.removeEventListener?.(ev, fn);
        el?.addEventListener?.(ev, fn);
    };

    // Mock getModal that looks up real DOM elements by modal name → element ID
    const mockGetModal = (name) => {
        const idMap = {
            feedback: 'feedback-modal', about: 'about-modal',
            settings: 'settings-modal', reminders: 'reminders-modal',
            recurringOverlay: 'recurring-panel-overlay',
            recurringPanel: 'recurring-settings-panel',
            themes: 'theme-modal', games: 'games-modal',
            preferences: 'preferences-modal', help: 'help-window',
            testing: 'testing-modal', routineSwitcher: 'routine-switcher-modal',
            taskOptionsCustomizer: 'task-options-customizer-modal'
        };
        return document.getElementById(idMap[name]) || null;
    };

    // Set dependencies at module level
    setModalManagerDependencies({
        showNotification: mockShowNotification,
        hideMainMenu: mockHideMainMenu,
        sanitizeInput: mockSanitizeInput,
        safeAddEventListener: mockSafeAddEventListener,
        waitForCore: () => Promise.resolve(),
        getModal: mockGetModal
    });

    // Initialize the module-level instance
    let modalManagerInstance = await initModalManager({
        showNotification: mockShowNotification,
        hideMainMenu: mockHideMainMenu,
        sanitizeInput: mockSanitizeInput,
        safeAddEventListener: mockSafeAddEventListener,
        waitForCore: () => Promise.resolve(),
        getModal: mockGetModal
    });

    resultsDiv.innerHTML = '<h2>🎭 ModalManager Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };

    // Use shared test helper with data protection
    const test = createProtectedTest(resultsDiv, passed, total);

    // ===== INITIALIZATION TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Initialization</h4>';

    test('ModalManager class exists', () => {
        if (typeof ModalManager === 'undefined') {
            throw new Error('ModalManager class not found');
        }
    });

    test('creates instance successfully', () => {
        const mm = new ModalManager();
        if (!(mm instanceof ModalManager)) throw new Error('should be a ModalManager instance');
        // Constructor contract (modalManager.js:113): a fresh instance is NOT yet initialized.
        if (mm.initialized !== false) throw new Error(`fresh instance should have initialized===false, got ${mm.initialized}`);
    });

    test('has global instance', () => {
        const instance = getModalManager();
        if (!(instance instanceof ModalManager)) throw new Error('global instance should be a ModalManager');
        // The singleton was awaited through initModalManager() in setup, so init() ran →
        // initialized flips true (modalManager.js:136). A weak truthiness check missed this.
        if (instance.initialized !== true) throw new Error('initialized global instance should have initialized===true');
    });


    test('has initialized property', () => {
        // Assert the EXACT constructor value, not merely "is a boolean" — the old check would
        // pass even if the constructor wrongly started initialized===true.
        const mm = new ModalManager();
        if (mm.initialized !== false) throw new Error(`new ModalManager().initialized should be false, got ${mm.initialized}`);
    });

    // ===== MODAL SETUP TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ Modal Setup</h4>';

    test('setupEventListeners is idempotent (runs sub-setups once)', () => {
        const mm = new ModalManager();
        // Count how many times a delegated sub-setup runs across two calls.
        let feedbackSetups = 0;
        const realSetup = mm.setupFeedbackModal.bind(mm);
        mm.setupFeedbackModal = () => { feedbackSetups++; return realSetup(); };

        mm.setupEventListeners();
        if (mm._eventListenersInitialized !== true) throw new Error('first call should set the idempotency flag');
        if (feedbackSetups !== 1) throw new Error(`first call should run the feedback sub-setup once, ran ${feedbackSetups}`);

        // Second call must early-return (modalManager.js:144) — no duplicate wiring.
        mm.setupEventListeners();
        if (feedbackSetups !== 1) throw new Error(`second call should be a no-op, sub-setup ran ${feedbackSetups} times total`);
    });

    test('setupFeedbackModal method exists', () => {
        const mm = new ModalManager();
        if (typeof mm.setupFeedbackModal !== 'function') {
            throw new Error('setupFeedbackModal method not found');
        }
    });

    test('setupAboutModal method exists', () => {
        const mm = new ModalManager();
        if (typeof mm.setupAboutModal !== 'function') {
            throw new Error('setupAboutModal method not found');
        }
    });

    test('setupSettingsModalClickOutside method exists', () => {
        const mm = new ModalManager();
        if (typeof mm.setupSettingsModalClickOutside !== 'function') {
            throw new Error('setupSettingsModalClickOutside method not found');
        }
    });

    test('setupRemindersModalHandlers method exists', () => {
        const mm = new ModalManager();
        if (typeof mm.setupRemindersModalHandlers !== 'function') {
            throw new Error('setupRemindersModalHandlers method not found');
        }
    });

    test('setupGlobalKeyHandlers method exists', () => {
        const mm = new ModalManager();
        if (typeof mm.setupGlobalKeyHandlers !== 'function') {
            throw new Error('setupGlobalKeyHandlers method not found');
        }
    });

    await test('ESC leaves an open <dialog> to the browser so its cancel event fires', async () => {
        // A native <dialog> fires `cancel` then `close` on ESC, and dialogs hang
        // real behaviour off `cancel` — the routine-creation prompt loads a
        // starter routine there so a user who backs out is not left with zero
        // routines. closeAllModals() calls .close() directly, which fires `close`
        // WITHOUT `cancel`, so routing ESC through it preempted the browser and
        // skipped that: measured, Cancel produced a routine and ESC produced none.
        const mm = new ModalManager();
        mm.setupGlobalKeyHandlers();

        const dialog = document.createElement('dialog');
        dialog.className = 'miniCycle-prompt-dialog';
        document.body.appendChild(dialog);
        dialog.showModal();

        let closedByHandler = false;
        const origClose = dialog.close.bind(dialog);
        dialog.close = (...args) => { closedByHandler = true; return origClose(...args); };

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await new Promise((r) => setTimeout(r, 30));

        try {
            if (closedByHandler) {
                throw new Error('ESC called dialog.close() directly — the cancel event never fires, '
                    + 'so any fallback wired to it is silently skipped');
            }
        } finally {
            dialog.close = origClose;
            if (dialog.open) dialog.close();
            dialog.remove();
        }
    });

    await test('a programmatic closeAllModals still closes ephemeral prompt dialogs', async () => {
        // The ESC exit above must NOT weaken this: "close everything" is a
        // different intent from "the user backed out", and closeAllModals is what
        // routine switching and reset rely on to clear the screen.
        const mm = new ModalManager();
        const dialog = document.createElement('dialog');
        dialog.className = 'miniCycle-prompt-dialog';
        document.body.appendChild(dialog);
        dialog.showModal();

        await mm.closeAllModals();
        const stillOpen = dialog.open;
        dialog.remove();

        if (stillOpen) {
            throw new Error('closeAllModals must still close ephemeral prompt dialogs');
        }
    });

    // ===== CLOSE ALL MODALS TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🚪 Close All Modals</h4>';

    test('closeAllModals method exists', () => {
        const mm = new ModalManager();
        if (typeof mm.closeAllModals !== 'function') {
            throw new Error('closeAllModals method not found');
        }
    });

    await test('REGRESSION: closeAllModals leaves a panel inside a dialog visible for the next open', async () => {
        // #recurring-panel is a <div> inside the overlay <dialog>, and both are
        // registered. The legacy non-dialog fallback set display:none on the div,
        // which nothing cleared: after an in-place factory reset or restore the
        // overlay opened as a blurred backdrop with no panel (Oct 2026).
        const overlay = document.createElement('dialog');
        overlay.id = 'rp-overlay-under-test';
        const panel = document.createElement('div');
        panel.id = 'rp-panel-under-test';
        panel.innerHTML = '<button>inside</button>';
        overlay.appendChild(panel);
        document.body.appendChild(overlay);
        setModalManagerDependencies({
            getModal: (name) => name === 'recurringOverlay' ? overlay : name === 'recurringPanel' ? panel : null
        });
        try {
            overlay.showModal();
            new ModalManager().closeAllModals();
            await new Promise(resolve => setTimeout(resolve, 350));
            if (overlay.open) throw new Error('the overlay dialog should be closed');
            if (panel.style.display === 'none') throw new Error('the panel inside the dialog was hidden with display:none — the next open shows an empty backdrop');
            overlay.showModal();
            if (getComputedStyle(panel).display === 'none') throw new Error('the panel is invisible on the next open');
            overlay.close();
        } finally {
            setModalManagerDependencies({ getModal: mockGetModal });
            overlay.remove();
        }
    });

    await test('closeAllModals returns focus to the opener and clears _previousFocus', async () => {
        const mm = new ModalManager();

        const trigger = document.createElement('button');
        trigger.textContent = 'opener';
        document.body.appendChild(trigger);

        // A real <dialog> with a child: that's the production shape, and it's
        // what makes animateDialogClose take its async (animation) path.
        const modal = document.createElement('dialog');
        modal.id = 'feedback-modal';
        modal.innerHTML = '<div><button>inside</button></div>';
        document.body.appendChild(modal);

        trigger.focus();
        modal._previousFocus = document.activeElement;   // what every open path does
        modal.showModal();

        mm.closeAllModals();

        // Focus lands when the dialog actually CLOSES, not when closeAllModals
        // returns — animateDialogClose waits for the closing animation (200ms
        // fallback). Asserting synchronously here would test the inert window,
        // where a focus() call outside an open modal dialog is ignored.
        await new Promise(resolve => setTimeout(resolve, 350));

        const active = document.activeElement;
        const cleared = modal._previousFocus === null;
        trigger.remove();
        modal.remove();

        if (active !== trigger) {
            throw new Error(`focus should return to the opener, got <${active?.tagName?.toLowerCase()}>`);
        }
        if (!cleared) {
            throw new Error('_previousFocus should be nulled after close (stale ref pins a detached node)');
        }
    });

    test('closeAllModals hides visible modals', () => {
        const mm = new ModalManager();

        // Create test modal
        const modal = document.createElement('div');
        modal.id = 'feedback-modal';
        modal.style.display = 'flex';
        document.body.appendChild(modal);

        mm.closeAllModals();

        if (modal.style.display !== 'none') {
            throw new Error('Modal should be hidden');
        }

        // Cleanup
        modal.remove();
    });

    test('closeAllModals handles data-modal elements', () => {
        const mm = new ModalManager();

        // Create a native <dialog> modal (settings uses 'close' method in registry)
        const modal = document.createElement('dialog');
        modal.id = 'settings-modal';
        document.body.appendChild(modal);
        modal.showModal(); // Opens the dialog natively

        mm.closeAllModals();

        if (modal.open) {
            throw new Error('Modal should be closed');
        }

        // Cleanup
        modal.remove();
    });

    test('closeAllModals handles overlay elements', () => {
        const mm = new ModalManager();

        // Create a native <dialog> overlay (recurringOverlay uses 'close' method in registry)
        const overlay = document.createElement('dialog');
        overlay.id = 'recurring-panel-overlay';
        document.body.appendChild(overlay);
        overlay.showModal(); // Opens the dialog natively

        mm.closeAllModals();

        if (overlay.open) {
            throw new Error('Overlay dialog should be closed');
        }

        // Cleanup
        overlay.remove();
    });

    test('closeAllModals clears task options', () => {
        const mm = new ModalManager();

        // Create test task options
        const taskOptions = document.createElement('div');
        taskOptions.classList.add('task-options');
        // Task options start visible (no force-hidden class)
        document.body.appendChild(taskOptions);

        mm.closeAllModals();

        if (!taskOptions.classList.contains('task-options-force-hidden')) {
            throw new Error('Task options should be hidden');
        }

        // Cleanup
        taskOptions.remove();
    });

    test('closeAllModals resets task states', () => {
        const mm = new ModalManager();

        // Create test task
        const task = document.createElement('div');
        task.classList.add('task', 'long-pressed', 'draggable', 'dragging', 'selected');
        document.body.appendChild(task);

        mm.closeAllModals();

        if (task.classList.contains('long-pressed') ||
            task.classList.contains('draggable') ||
            task.classList.contains('dragging') ||
            task.classList.contains('selected')) {
            throw new Error('Task state classes should be removed');
        }

        // Cleanup
        task.remove();
    });

    test('closeAllModals clears recurring task selections', () => {
        const mm = new ModalManager();

        // Create test recurring task item
        const item = document.createElement('div');
        item.classList.add('recurring-task-item', 'selected');
        document.body.appendChild(item);

        mm.closeAllModals();

        if (item.classList.contains('selected')) {
            throw new Error('Recurring task selection should be cleared');
        }

        // Cleanup
        item.remove();
    });

    test('closeAllModals hides recurring settings panel', () => {
        const mm = new ModalManager();

        // Create test recurring settings panel
        const panel = document.createElement('div');
        panel.id = 'recurring-settings-panel';
        document.body.appendChild(panel);

        mm.closeAllModals();

        if (!panel.classList.contains('hidden')) {
            throw new Error('Recurring settings panel should be hidden');
        }

        // Cleanup
        panel.remove();
    });

    // ===== FEEDBACK MODAL TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">📝 Feedback Modal</h4>';

    test('setupFeedbackModal handles missing elements gracefully', () => {
        const mm = new ModalManager();

        // Should not throw when elements don't exist
        mm.setupFeedbackModal();
    });

    test('setupFeedbackFooterButton opens the feedback dialog and hides thank-you', () => {
        const mm = new ModalManager({ safeAddEventListener: mockSafeAddEventListener });

        const modal = document.createElement('dialog');
        modal.id = 'feedback-modal';
        document.body.appendChild(modal);

        const thankYou = document.createElement('div');
        thankYou.id = 'thank-you-message';
        thankYou.style.display = 'block';
        modal.appendChild(thankYou);

        const footerBtn = document.createElement('button');
        footerBtn.id = 'open-feedback-modal-footer';   // DOM_IDS.OPEN_FEEDBACK_MODAL_FOOTER
        document.body.appendChild(footerBtn);

        mm.setupFeedbackFooterButton();
        footerBtn.click();

        // Source (modalManager.js:363-369): click handler opens the dialog and hides thank-you.
        if (!modal.open) throw new Error('footer button click should open the feedback dialog');
        if (thankYou.style.display !== 'none') throw new Error('footer button click should hide the thank-you message');

        if (modal.open) modal.close();
        modal.remove();
        footerBtn.remove();
    });

    test('feedback modal opens when button clicked', () => {
        const mm = new ModalManager({
            hideMainMenu: mockHideMainMenu,
            safeAddEventListener: mockSafeAddEventListener
        });

        // Create native <dialog> modal (code calls feedbackModal.showModal())
        const modal = document.createElement('dialog');
        modal.id = 'feedback-modal';
        document.body.appendChild(modal);

        const openBtn = document.createElement('button');
        openBtn.id = 'open-feedback-modal';
        document.body.appendChild(openBtn);

        const closeBtn = document.createElement('button');
        closeBtn.classList.add('close-feedback-modal');
        modal.appendChild(closeBtn);

        const form = document.createElement('form');
        form.id = 'feedback-form';
        modal.appendChild(form);

        const textarea = document.createElement('textarea');
        textarea.id = 'feedback-text';
        form.appendChild(textarea);

        const submitBtn = document.createElement('button');
        submitBtn.id = 'submit-feedback';
        submitBtn.type = 'submit';
        form.appendChild(submitBtn);

        const thankYou = document.createElement('div');
        thankYou.id = 'thank-you-message';
        modal.appendChild(thankYou);

        mm.setupFeedbackModal();

        openBtn.click();

        if (!modal.open) {
            throw new Error('Modal should be open after open button clicked');
        }

        // Cleanup
        if (modal.open) modal.close();
        modal.remove();
        openBtn.remove();
    });

    test('feedback modal closes when close button clicked', () => {
        const mm = new ModalManager({
            safeAddEventListener: mockSafeAddEventListener
        });

        // Create native <dialog> modal (code calls feedbackModal.close())
        const modal = document.createElement('dialog');
        modal.id = 'feedback-modal';
        document.body.appendChild(modal);
        modal.showModal(); // Start open

        const openBtn = document.createElement('button');
        openBtn.id = 'open-feedback-modal';
        document.body.appendChild(openBtn);

        const closeBtn = document.createElement('button');
        closeBtn.classList.add('close-feedback-modal');
        modal.appendChild(closeBtn);

        const form = document.createElement('form');
        form.id = 'feedback-form';
        modal.appendChild(form);

        const textarea = document.createElement('textarea');
        textarea.id = 'feedback-text';
        form.appendChild(textarea);

        const submitBtn = document.createElement('button');
        submitBtn.id = 'submit-feedback';
        submitBtn.type = 'submit';
        form.appendChild(submitBtn);

        const thankYou = document.createElement('div');
        thankYou.id = 'thank-you-message';
        modal.appendChild(thankYou);

        mm.setupFeedbackModal();

        closeBtn.click();

        if (modal.open) {
            throw new Error('Modal should be closed after close button clicked');
        }

        // Cleanup
        modal.remove();
        openBtn.remove();
    });

    // Nov 2026 QA report: "test123@" was accepted (the form is novalidate).
    test('feedback: an invalid email blocks the send; a valid one goes through', () => {
        const warnings = [];
        const mm = new ModalManager({
            safeAddEventListener: mockSafeAddEventListener,
            showNotification: (msg) => warnings.push(msg)
        });
        const modal = document.createElement('dialog');
        modal.id = 'feedback-modal';
        modal.innerHTML = `
            <button class="close-feedback-modal"></button>
            <form id="feedback-form" novalidate>
                <input type="hidden" id="feedback-rating-value" value="5">
                <textarea id="feedback-text"></textarea>
                <input type="email" id="feedback-email">
                <button type="submit" id="submit-feedback">Submit</button>
            </form>
            <div id="thank-you-message"></div>`;
        document.body.appendChild(modal);
        const openBtn = document.createElement('button');
        openBtn.id = 'open-feedback-modal';
        document.body.appendChild(openBtn);
        const realFetch = window.fetch;
        let sends = 0;
        window.fetch = () => { sends++; return new Promise(() => {}); };
        try {
            mm.setupFeedbackModal();
            const form = modal.querySelector('#feedback-form');
            const email = modal.querySelector('#feedback-email');
            email.value = 'test123@';
            form.dispatchEvent(new Event('submit', { cancelable: true }));
            if (sends !== 0) throw new Error('an invalid email was sent');
            if (email.getAttribute('aria-invalid') !== 'true') throw new Error('the email field was not marked invalid');
            if (!warnings.some(w => /valid email/i.test(w))) throw new Error(`no warning shown: ${JSON.stringify(warnings)}`);
            email.value = 'test123@example.com';
            form.dispatchEvent(new Event('submit', { cancelable: true }));
            if (sends !== 1) throw new Error('a valid email (with a rating) should send');
            if (email.hasAttribute('aria-invalid')) throw new Error('aria-invalid should clear once the email is valid');
        } finally {
            window.fetch = realFetch;
            modal.remove();
            openBtn.remove();
        }
    });

    // Nov 2026 QA report: the same feedback could be sent over and over.
    await test('feedback: the same feedback is not re-sent, and a second send waits out the cooldown', async () => {
        const { LIMITS } = await import('../modules/core/constants.js');
        const notes = [];
        const state = { userProgress: {} };
        const mm = new ModalManager({
            safeAddEventListener: mockSafeAddEventListener,
            showNotification: (msg) => notes.push(msg),
            AppState: { get: () => state, update: (fn) => { fn(state); return Promise.resolve(); } }
        });
        const modal = document.createElement('dialog');
        modal.id = 'feedback-modal';
        modal.innerHTML = `
            <button class="close-feedback-modal"></button>
            <form id="feedback-form" novalidate>
                <input type="hidden" id="feedback-rating-value" value="5">
                <textarea id="feedback-text"></textarea>
                <input type="email" id="feedback-email" value="me@example.com">
                <button type="submit" id="submit-feedback">Submit</button>
            </form>
            <div id="thank-you-message"></div>`;
        document.body.appendChild(modal);
        const openBtn = document.createElement('button');
        openBtn.id = 'open-feedback-modal';
        document.body.appendChild(openBtn);
        const realFetch = window.fetch;
        let sends = 0;
        window.fetch = () => { sends++; return Promise.resolve({ json: () => Promise.resolve({ success: true }) }); };
        const form = modal.querySelector('#feedback-form');
        const text = modal.querySelector('#feedback-text');
        const submit = async (message) => {
            text.value = message;
            form.dispatchEvent(new Event('submit', { cancelable: true }));
            await new Promise(r => setTimeout(r, 0));
        };
        try {
            mm.setupFeedbackModal();
            await submit('Love the app, thank you!');
            if (sends !== 1) throw new Error('the first feedback should send');
            if (!state.userProgress.lastFeedback?.signature) throw new Error('the send was not remembered');
            if (JSON.stringify(state.userProgress.lastFeedback).includes('Love the app')) throw new Error('the feedback text must not be stored');

            await submit('Love the app, thank you!');
            if (sends !== 1 || !notes.some(n => /already received/i.test(n))) throw new Error(`the same feedback was re-sent: ${JSON.stringify(notes)}`);

            await submit('One more idea for you');
            if (sends !== 1 || !notes.some(n => /wait a moment/i.test(n))) throw new Error(`a second send inside the cooldown went through: ${JSON.stringify(notes)}`);

            state.userProgress.lastFeedback.at = Date.now() - LIMITS.FEEDBACK_COOLDOWN_MS - 1000;
            await submit('One more idea for you');
            if (sends !== 2) throw new Error('different feedback after the cooldown should send');

            state.userProgress.lastFeedback.at = Date.now() - LIMITS.FEEDBACK_DUPLICATE_WINDOW_MS - 1000;
            await submit('One more idea for you');
            if (sends !== 3) throw new Error('the same feedback a day later should send');
        } finally {
            window.fetch = realFetch;
            modal.remove();
            openBtn.remove();
        }
    });

    // ===== ABOUT MODAL TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">ℹ️ About Modal</h4>';

    test('setupAboutModal handles missing elements gracefully', () => {
        const mm = new ModalManager();

        // Should not throw when elements don't exist
        mm.setupAboutModal();
    });

    test('about modal opens when button clicked', () => {
        const mm = new ModalManager({
            safeAddEventListener: mockSafeAddEventListener
        });

        // Create native <dialog> modal (code calls aboutModal.showModal())
        const modal = document.createElement('dialog');
        modal.id = 'about-modal';
        document.body.appendChild(modal);

        const openBtn = document.createElement('button');
        openBtn.id = 'open-about-modal';
        document.body.appendChild(openBtn);

        const closeBtn = document.createElement('button');
        closeBtn.id = 'close-about-btn';
        modal.appendChild(closeBtn);

        mm.setupAboutModal();

        openBtn.click();

        if (!modal.open) {
            throw new Error('About modal should be open after open button clicked');
        }

        // Cleanup
        if (modal.open) modal.close();
        modal.remove();
        openBtn.remove();
    });

    // Dec 2026: the badge's "v" and the "Unknown" fallbacks were English in
    // code and markup. Both lines now come from about.* labels.
    await test('about modal stamps its version badge and cache line from labels', async () => {
        const mm = new ModalManager({
            safeAddEventListener: mockSafeAddEventListener
        });
        const modal = document.createElement('dialog');
        modal.id = 'about-modal';
        const version = document.createElement('span');
        version.id = 'about-version';
        version.textContent = '\u2014';
        const cache = document.createElement('span');
        cache.id = 'about-sw-version';
        cache.textContent = 'stale';
        modal.append(version, cache);
        document.body.appendChild(modal);
        const openBtn = document.createElement('button');
        openBtn.id = 'open-about-modal';
        document.body.appendChild(openBtn);
        try {
            mm.setupAboutModal();
            openBtn.click();
            const build = globalThis.getBuildVersion?.()
                || document.querySelector('meta[name="app-version"]')?.getAttribute('content')
                || globalThis.APP_VERSION;
            const want = build ? getLabel('about.version', { vars: { version: build } }) : getLabel('about.versionUnknown');
            if (version.textContent !== want) {
                throw new Error(`badge read "${version.textContent}", expected "${want}"`);
            }
            // The test page runs no service worker: the cache line shows the placeholder.
            const reg = navigator.serviceWorker ? await navigator.serviceWorker.getRegistration() : null;
            await new Promise(r => setTimeout(r, 50));
            if (!reg?.active && cache.textContent !== getLabel('about.noValue')) {
                throw new Error(`cache line read "${cache.textContent}", expected the about.noValue placeholder`);
            }
        } finally {
            if (modal.open) modal.close();
            modal.remove();
            openBtn.remove();
        }
    });

    test('about modal closes when close button clicked', () => {
        const mm = new ModalManager({
            safeAddEventListener: mockSafeAddEventListener
        });

        // Create native <dialog> modal (code calls aboutModal.close())
        const modal = document.createElement('dialog');
        modal.id = 'about-modal';
        document.body.appendChild(modal);
        modal.showModal(); // Start open

        const openBtn = document.createElement('button');
        openBtn.id = 'open-about-modal';
        document.body.appendChild(openBtn);

        const closeBtn = document.createElement('button');
        closeBtn.id = 'close-about-btn';
        modal.appendChild(closeBtn);

        mm.setupAboutModal();

        closeBtn.click();

        if (modal.open) {
            throw new Error('About modal should be closed after close button clicked');
        }

        // Cleanup
        modal.remove();
        openBtn.remove();
    });

    // ===== REMINDERS MODAL TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">⏰ Reminders Modal</h4>';

    test('setupRemindersModalHandlers handles missing elements gracefully', () => {
        const mm = new ModalManager();

        // Should not throw when elements don't exist
        mm.setupRemindersModalHandlers();
    });

    test('reminders modal closes when close button clicked', () => {
        const mm = new ModalManager({
            safeAddEventListener: mockSafeAddEventListener
        });

        // Create native <dialog> modal (code calls remindersModal.close())
        const modal = document.createElement('dialog');
        modal.id = 'reminders-modal';
        document.body.appendChild(modal);
        modal.showModal(); // Start open

        const closeBtn = document.createElement('button');
        closeBtn.id = 'close-reminders-btn';
        document.body.appendChild(closeBtn);

        mm.setupRemindersModalHandlers();

        closeBtn.click();

        if (modal.open) {
            throw new Error('Reminders modal should be closed after close button clicked');
        }

        // Cleanup
        modal.remove();
        closeBtn.remove();
    });

    // ===== SETTINGS MODAL TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ Settings Modal</h4>';

    test('setupSettingsModalClickOutside handles missing elements gracefully', () => {
        const mm = new ModalManager();

        // Should not throw when elements don't exist
        mm.setupSettingsModalClickOutside();
    });

    // ===== GLOBAL KEY HANDLERS TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">⌨️ Global Key Handlers</h4>';

    test('setupGlobalKeyHandlers attaches ESC key handler', () => {
        // Track if the global key handler was attached
        let keyHandler;
        const mm = new ModalManager({
            safeAddEventListener: (el, ev, fn) => {
                el?.removeEventListener?.(ev, fn);
                el?.addEventListener?.(ev, fn);
                if (el === document && ev === 'keydown') {
                    keyHandler = fn;
                }
            }
        });

        // Create native <dialog> modal
        const modal = document.createElement('dialog');
        modal.id = 'feedback-modal';
        document.body.appendChild(modal);
        modal.showModal(); // Open it natively

        // Call setupGlobalKeyHandlers
        mm.setupGlobalKeyHandlers();

        // Attachment is asserted DIRECTLY, via the captured handler. It used to be
        // inferred from "the dialog closed", which only held because the handler
        // closed native dialogs itself — the very behaviour that swallowed their
        // `cancel` event and broke the routine-creation fallback. A synthetic
        // KeyboardEvent never triggers the browser's own dialog-ESC either, so
        // that inference could not survive the fix.
        const escEvent = new KeyboardEvent('keydown', { key: 'Escape' });
        document.dispatchEvent(escEvent);

        // setupGlobalKeyHandlers attaches via replaceStoredEventListener(document, …),
        // NOT the injected safeAddEventListener — so the mock above never captured
        // anything and `keyHandler` was always undefined. The old assertion only
        // passed because the real handler closed the dialog, which is the behaviour
        // being removed. Assert the stored listener itself instead.
        const handlerWorks = typeof document.__miniCycleModalManagerGlobalKeyHandler === 'function';

        // Cleanup
        if (modal.open) modal.close();
        modal.remove();
        if (keyHandler) {
            document.removeEventListener('keydown', keyHandler);
        }

        if (!handlerWorks) {
            throw new Error('ESC key handler should be attached to document');
        }
    });

    test('ESC key closes NON-dialog modals', () => {
        // Non-dialog modals are what this handler actually owns. Native <dialog>
        // elements are deliberately left to the browser so their `cancel` event
        // fires first — covered by its own test above. This used to assert on a
        // <dialog>, which passed only because the handler was closing it directly.
        // display:flex is what isModalOpen() checks for a non-dialog registry modal
        // regardless of its closeMethod, so this does not depend on which class a
        // particular def happens to toggle.
        const modal = document.createElement('div');
        modal.id = 'recurring-panel-overlay';
        modal.style.display = 'flex';
        document.body.appendChild(modal);

        // Mock safeAddEventListener as a dependency
        let keyHandler;
        const localMockSafeAdd = (element, event, handler) => {
            element?.removeEventListener?.(event, handler);
            element?.addEventListener?.(event, handler);
            if (element === document && event === 'keydown') {
                keyHandler = handler;
            }
        };

        const mm = new ModalManager({
            safeAddEventListener: localMockSafeAdd
        });

        // Spy on closeAllModals rather than inspecting registry internals: the
        // contract is "ESC still routes non-dialog modals through the sweep",
        // and which class each def happens to toggle is not this test's business.
        let sweepCalled = 0;
        const origSweep = mm.closeAllModals.bind(mm);
        mm.closeAllModals = (...args) => { sweepCalled++; return origSweep(...args); };
        mm.setupGlobalKeyHandlers();

        const escEvent = new KeyboardEvent('keydown', { key: 'Escape' });
        document.dispatchEvent(escEvent);

        // Cleanup
        mm.closeAllModals = origSweep;
        modal.remove();
        if (keyHandler) {
            document.removeEventListener('keydown', keyHandler);
        }

        if (sweepCalled === 0) {
            throw new Error('ESC should still sweep non-dialog modals via closeAllModals');
        }
    });


    // ===== IS MODAL OPEN TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔍 Is Modal Open</h4>';

    test('isModalOpen method exists', () => {
        const mm = new ModalManager();
        if (typeof mm.isModalOpen !== 'function') {
            throw new Error('isModalOpen method not found');
        }
    });

    test('isModalOpen returns false when no modals open', () => {
        // Clean up any leftover modals from previous tests
        const cleanupSelectors = [
            '.mini-modal-overlay',
            '.miniCycle-overlay',
            '.onboarding-modal',
            '#feedback-modal',
            '#about-modal',
            '#reminders-modal',
            '.settings-modal'
        ];
        cleanupSelectors.forEach(sel => {
            document.querySelectorAll(sel).forEach(el => el.remove());
        });

        const mm = new ModalManager();
        const result = mm.isModalOpen();

        if (result !== false) {
            throw new Error('Should return false when no modals open');
        }
    });

    test('isModalOpen detects open feedback modal', () => {
        const mm = new ModalManager();

        // Create visible modal
        const modal = document.createElement('div');
        modal.id = 'feedback-modal';
        modal.style.display = 'flex';
        document.body.appendChild(modal);

        const result = mm.isModalOpen();

        if (result !== true) {
            throw new Error('Should detect open feedback modal');
        }

        // Cleanup
        modal.remove();
    });

    test('isModalOpen detects open about modal', () => {
        const mm = new ModalManager();

        // Create visible modal
        const modal = document.createElement('div');
        modal.id = 'about-modal';
        modal.style.display = 'flex';
        document.body.appendChild(modal);

        const result = mm.isModalOpen();

        if (result !== true) {
            throw new Error('Should detect open about modal');
        }

        // Cleanup
        modal.remove();
    });

    test('isModalOpen detects open settings modal', () => {
        const mm = new ModalManager();

        // Create native <dialog> modal (settings uses 'close' method in registry)
        const modal = document.createElement('dialog');
        modal.id = 'settings-modal';
        document.body.appendChild(modal);
        modal.showModal(); // Opens the dialog natively, sets .open = true

        const result = mm.isModalOpen();

        if (result !== true) {
            throw new Error('Should detect open settings modal');
        }

        // Cleanup
        modal.close();
        modal.remove();
    });

    test('isModalOpen detects onboarding modal', () => {
        const mm = new ModalManager();

        // Create visible onboarding modal
        const modal = document.createElement('div');
        modal.classList.add('onboarding-modal');
        document.body.appendChild(modal);

        const result = mm.isModalOpen();

        if (result !== true) {
            throw new Error('Should detect open onboarding modal');
        }

        // Cleanup
        modal.remove();
    });

    // ===== GLOBAL INSTANCE TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🌐 Global Instance</h4>';

    test('closeAllModals is available via getModalManager()', () => {
        const instance = getModalManager();
        if (!instance || typeof instance.closeAllModals !== 'function') {
            throw new Error('closeAllModals not available via getModalManager()');
        }
    });

    test('closeAllModals via getModalManager() closes modals', () => {
        const instance = getModalManager();

        // Create test modal
        const modal = document.createElement('div');
        modal.id = 'feedback-modal';
        modal.style.display = 'flex';
        document.body.appendChild(modal);

        instance.closeAllModals();

        if (modal.style.display !== 'none') {
            throw new Error('closeAllModals via getModalManager() should close modals');
        }

        // Cleanup
        modal.remove();
    });

    test('modalManager instance is accessible via getModalManager()', () => {
        const instance = getModalManager();

        if (!instance) {
            throw new Error('modalManager instance not accessible');
        }
        if (!(instance instanceof ModalManager)) {
            throw new Error('Instance is not ModalManager instance');
        }
    });

    // ===== ERROR HANDLING TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    test('closeAllModals handles missing elements gracefully', () => {
        const mm = new ModalManager();

        // Should not throw when no modals exist
        mm.closeAllModals();
    });

    test('setupFeedbackModal handles null elements', () => {
        const mm = new ModalManager();

        // Clear any existing elements
        const existingModal = document.getElementById('feedback-modal');
        if (existingModal) existingModal.remove();

        // Should not throw
        mm.setupFeedbackModal();
    });

    test('setupAboutModal handles null elements', () => {
        const mm = new ModalManager();

        // Clear any existing elements
        const existingModal = document.getElementById('about-modal');
        if (existingModal) existingModal.remove();

        // Should not throw
        mm.setupAboutModal();
    });

    test('setupRemindersModalHandlers handles null elements', () => {
        const mm = new ModalManager();

        // Clear any existing elements
        const existingModal = document.getElementById('reminders-modal');
        if (existingModal) existingModal.remove();

        // Should not throw
        mm.setupRemindersModalHandlers();
    });

    test('isModalOpen handles no modal elements', () => {
        const mm = new ModalManager();

        // Should return false, not throw
        const result = mm.isModalOpen();

        if (result !== false) {
            throw new Error('Should return false when no modal elements exist');
        }
    });

    // ===== Keyboard Shortcuts list: short, with the manual for the rest (Oct 2026) =====
    resultsDiv.innerHTML += '<h4 class="test-section">⌨️ Keyboard Shortcuts list</h4>';
    const { KEYBOARD_SHORTCUTS, SINGLE_KEY_SHORTCUTS } = await import('../modules/core/constants.js');
    const renderList = ({ focusView = false, singleKeys = false } = {}) => {
        setModalManagerDependencies({ AppState: { get: () => ({ settings: { singleKeyShortcuts: singleKeys } }) } });
        document.body.classList.toggle('focus-mode', focusView);
        const box = document.createElement('div');
        try {
            new ModalManager().renderShortcutsList(box);
        } finally {
            document.body.classList.remove('focus-mode');
            setModalManagerDependencies({ AppState: null });
        }
        return box;
    };

    await test('it shows five keys for the view you are in, and nothing more', () => {
        const focusBox = renderList({ focusView: true });
        const focusStart = [...focusBox.querySelectorAll('.shortcuts-row dd')].map(d => d.textContent);
        const homeStart = [...renderList().querySelectorAll('.shortcuts-row dd')].map(d => d.textContent);
        if (focusStart.length !== 5 || homeStart.length !== 5) throw new Error(`rows: Focus ${focusStart.length}, Home ${homeStart.length}`);
        if (!focusStart.some(t => /Leave Focus View/.test(t))) throw new Error(`Focus View: ${focusStart.join(' | ')}`);
        if (!homeStart.some(t => /new routine/i.test(t))) throw new Error(`Home View: ${homeStart.join(' | ')}`);
    });

    await test('it links to the user manual\'s Keyboard Shortcuts section, in a new tab in a browser', () => {
        const link = renderList().querySelector('.shortcuts-more a');
        if (!link) throw new Error('no link to the manual');
        if (!/legal\/user-manual\.html#keyboard-shortcuts$/.test(link.getAttribute('href'))) throw new Error(`href ${link.getAttribute('href')}`);
        if (link.target !== '_blank' || !/noopener/.test(link.rel)) throw new Error(`target ${link.target}, rel ${link.rel}`);
    });

    await test('while single keys are off, one line says where to turn them on; while on, it is gone', () => {
        if (!/Settings → Behavior/.test(renderList({ singleKeys: false }).textContent)) throw new Error('no line while off');
        if (/Settings → Behavior/.test(renderList({ singleKeys: true }).textContent)) throw new Error('line still there while on');
    });

    // The manual is the complete list now, so it must not fall behind the code.
    await test('the user manual lists every app shortcut and every single key', async () => {
        const html = await (await fetch(`/legal/user-manual.html?v=${Date.now()}`)).text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const section = doc.getElementById('keyboard-shortcuts')?.textContent || '';
        if (!section) throw new Error('no #keyboard-shortcuts section');
        const physical = { Slash: '/', Period: '.', BracketLeft: '[', BracketRight: ']' };
        const missing = Object.entries(KEYBOARD_SHORTCUTS)
            .map(([name, code]) => [name, `Alt+Shift+${physical[code] || code.replace(/^Key/, '')}`])
            .filter(([, combo]) => !section.includes(combo));
        // The single keys: the bold keys of the list under "Single-Key Shortcuts".
        const singleHeading = [...doc.querySelectorAll('#keyboard-shortcuts h3')].find(h => /Single-Key/.test(h.textContent));
        let list = singleHeading?.nextElementSibling;
        while (list && list.tagName !== 'UL') list = list.nextElementSibling;
        const listed = new Set([...(list?.querySelectorAll('strong') || [])].map(b => b.textContent.replace(/:$/, '').trim()));
        const singles = Object.keys(SINGLE_KEY_SHORTCUTS).filter(k => !listed.has(k.toUpperCase()));
        if (missing.length || singles.length) throw new Error(`missing from the manual: ${missing.map(([n, c]) => `${n} (${c})`).join(', ')} ${singles.join(' ')}`);
    });

    // ===== SUMMARY =====

    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${Math.round((passed.count / total.count) * 100)}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">🎉 All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }

    return { passed: passed.count, total: total.count };
}
