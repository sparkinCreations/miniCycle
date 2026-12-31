/**
 * MiniCycleNotifications Browser Tests
 * Test functions for module-test-suite.html
 */

import { getTestMiniCycleNotifications, getTestEducationalTipManager, hasGlobal } from './helpers/testContext.js';

// Module-level variables for dynamic imports
let setNotificationsDependencies, MiniCycleNotifications;

export async function runNotificationsTests(resultsDiv) {
    // Dynamic import with cache busting
    const cacheBuster = window.testCacheBuster || Date.now();
    const module = await import(`../modules/utils/notifications.js?v=${cacheBuster}`);
    setNotificationsDependencies = module.setNotificationsDependencies;
    MiniCycleNotifications = module.MiniCycleNotifications;

    // Make class available globally for tests
    window.MiniCycleNotifications = MiniCycleNotifications;
    resultsDiv.innerHTML = '<h2>🔔 MiniCycleNotifications Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };

    // ✅ CRITICAL: Mark core as ready for test environment
    // This allows async functions using appInit.waitForCore() to proceed
    if (window.appInit && !window.appInit.isCoreReady()) {
        await window.appInit.markCoreSystemsReady();
        console.log('✅ Test environment: AppInit core systems marked as ready');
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
            // Clean up before each test
            cleanupTestEnvironment();

            // Set up mock globals for each test
            setupMockGlobals();

            const result = testFn();
            // Handle async test functions
            if (result instanceof Promise) {
                await result;
            }
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
        } finally {
            // Clean up after each test
            cleanupTestEnvironment();
            // Clean up mock globals
            delete window.AppState;
            delete window.generateHashId;

            // 🔒 RESTORE REAL APP DATA after test completes (even if it failed)
            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
        }
    }

    // ===== HELPER FUNCTIONS =====

    function cleanupTestEnvironment() {
        // Remove notification container
        const existingContainer = document.getElementById('notification-container');
        if (existingContainer) {
            existingContainer.remove();
        }

        // Remove any modals/overlays (old and new selectors)
        document.querySelectorAll('.mini-modal-overlay, .miniCycle-overlay, .mini-modal-dialog, .miniCycle-prompt-dialog').forEach(el => el.remove());

        // Reset body styles
        document.body.style.userSelect = '';
        document.body.style.overflow = '';

        // Clear localStorage
        localStorage.clear();
    }

    function createNotificationContainer() {
        const container = document.createElement('div');
        container.id = 'notification-container';
        document.body.appendChild(container);
        return container;
    }

    function createMockSchemaData() {
        return {
            schemaVersion: "2.6",
            metadata: {
                lastModified: Date.now(),
                version: "2.5"
            },
            settings: {
                theme: 'default',
                darkMode: false,
                notificationPosition: { x: 100, y: 20 },
                notificationPositionModified: false,
                dismissedEducationalTips: {}
            },
            data: { routine: {
                    'test-cycle': {
                        tasks: []
                    }
                }
            },
            appState: {
                activeRoutineId: 'test-cycle'
            }
        };
    }

    function setupMockGlobals() {
        // Mock generateHashId
        window.generateHashId = (str) => {
            let hash = 0;
            for (let i = 0; i < str.length; i++) {
                hash = ((hash << 5) - hash) + str.charCodeAt(i);
                hash = hash & hash;
            }
            return 'hash-' + Math.abs(hash).toString(36);
        };

        // Mock safeAddEventListener and set it as a dependency for the Notifications module
        const mockSafeAddEventListener = (element, event, handler, options) => {
            if (element && typeof element.addEventListener === 'function') {
                element.addEventListener(event, handler, options);
            }
        };
        window.safeAddEventListener = mockSafeAddEventListener;

        // Set module dependencies so DI system has access to safeAddEventListener and generateHashId
        setNotificationsDependencies({
            safeAddEventListener: mockSafeAddEventListener,
            generateHashId: window.generateHashId
        });

        // Mock AppState - improved to not rely on window.loadMiniCycleData during update
        window.AppState = {
            isReady: () => true,
            get: () => {
                const data = localStorage.getItem('miniCycleData');
                return data ? JSON.parse(data) : null;
            },
            update: (updateFn, immediate) => {
                const data = localStorage.getItem('miniCycleData');
                if (data && data !== 'null') {
                    const parsedData = JSON.parse(data);
                    // Only call updateFn if parsedData is valid (not null, not undefined, and is an object)
                    if (parsedData !== null && parsedData !== undefined && typeof parsedData === 'object') {
                        updateFn(parsedData);
                        if (!parsedData.metadata) {
                            parsedData.metadata = {};
                        }
                        parsedData.metadata.lastModified = Date.now();
                        localStorage.setItem('miniCycleData', JSON.stringify(parsedData));
                    }
                }
            }
        };
    }

    // ===== INITIALIZATION TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Initialization</h4>';

    await test('MiniCycleNotifications creates successfully', () => {
        const notifications = new window.MiniCycleNotifications();
        if (!notifications || typeof notifications.show !== 'function') {
            throw new Error('MiniCycleNotifications not properly initialized');
        }
    });

    await test('has educationalTips manager', () => {
        const notifications = new window.MiniCycleNotifications();
        if (!notifications.educationalTips) {
            throw new Error('educationalTips manager not initialized');
        }
    });

    // Nov 2026: toasts stay fully on screen, and a resize never overwrites the dragged spot.
    await test('the whole panel stays inside the window', () => {
        const notifications = new window.MiniCycleNotifications();
        const panel = { offsetWidth: 280, offsetHeight: 120 };
        const far = notifications.clampNotificationPosition(99999, 99999, panel);
        if (far.x + 280 > window.innerWidth || far.y + 120 > window.innerHeight) throw new Error(`past the far edge: ${JSON.stringify(far)}`);
        const near = notifications.clampNotificationPosition(-500, -500, panel);
        if (near.x < 0 || near.y < 0) throw new Error(`past the near edge: ${JSON.stringify(near)}`);
    });

    await test('a resize moves the panel to fit, and widening again returns it to the dragged spot', () => {
        const notifications = new window.MiniCycleNotifications();
        const state = { settings: { notificationPosition: { x: 900, y: 500 }, notificationPositionModified: true } };
        Object.defineProperty(notifications, 'deps', { value: { AppState: { get: () => state } } });
        const panel = document.createElement('div');
        panel.style.cssText = 'position:fixed;width:280px;height:100px';
        document.body.appendChild(panel);
        const widthDesc = Object.getOwnPropertyDescriptor(window, 'innerWidth');
        const heightDesc = Object.getOwnPropertyDescriptor(window, 'innerHeight');
        const setWindow = (w, h) => {
            Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
            Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
        };
        try {
            setWindow(600, 400);
            notifications.fitNotificationOnScreen(panel);
            if (parseFloat(panel.style.left) + 280 > 600 || parseFloat(panel.style.top) + 100 > 400) throw new Error(`off screen: ${panel.style.left}, ${panel.style.top}`);
            if (state.settings.notificationPosition.x !== 900 || state.settings.notificationPosition.y !== 500) throw new Error('the dragged spot was overwritten');
            setWindow(1600, 1000);
            notifications.fitNotificationOnScreen(panel);
            if (panel.style.left !== '900px' || panel.style.top !== '500px') throw new Error(`did not return: ${panel.style.left}, ${panel.style.top}`);
        } finally {
            Object.defineProperty(window, 'innerWidth', widthDesc);
            Object.defineProperty(window, 'innerHeight', heightDesc);
            panel.remove();
        }
    });

    await test('has dragging state tracking', () => {
        const notifications = new window.MiniCycleNotifications();
        if (typeof notifications.isDraggingNotification !== 'boolean') {
            throw new Error('isDraggingNotification not initialized');
        }
    });

    // ===== BASIC NOTIFICATION TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔔 Basic Notifications</h4>';

    await test('REGRESSION: a prompt in a dialog goes below a title that sits in a header row, not over the corner logo', () => {
        // Dec 2026 review: History's and Achievements' tour prompts were put
        // first in the dialog — only a direct-child title counted — so the
        // corner logo covered their first letters.
        setupMockGlobals();
        const box = document.createElement('div');
        box.innerHTML = '<div class="hdr"><h2>History</h2><button>Clear All</button></div><div class="body">events</div>';
        document.body.appendChild(box);
        try {
            const el = new window.MiniCycleNotifications().show('Take a tour', 'info', 0, { container: box });
            if (el.previousElementSibling !== box.querySelector('.hdr')) {
                throw new Error(`the prompt is not right after the header row: ${[...box.children].map(c => c.className || c.tagName).join(',')}`);
            }
        } finally {
            box.remove();
        }
    });

    await test('options.after puts an in-container notification right after that element', () => {
        setupMockGlobals();
        const box = document.createElement('nav');
        box.innerHTML = '<div class="row"><span>Title</span></div><div class="s1"></div><div class="s2"></div>';
        document.body.appendChild(box);
        try {
            const after = box.querySelector('.row span');   // inside the row: placed after the row itself
            const el = new window.MiniCycleNotifications().show('Take a tour', 'info', 0, { container: box, after });
            if (el.previousElementSibling !== box.querySelector('.row') || el.nextElementSibling !== box.querySelector('.s1')) {
                throw new Error(`placed at ${[...box.children].indexOf(el)} of ${box.children.length}`);
            }
        } finally {
            box.remove();
        }
    });

    await test('show() creates notification element', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.show('Test message', 'info', 3000);

        const notif = container.querySelector('.notification');
        if (!notif) {
            throw new Error('Notification element not created');
        }
    });

    // Nov 2026, found with VoiceOver: the container popover is re-shown for every
    // notification, and VoiceOver skipped text arriving as the region came back
    // ("Undone: …" was silent). Notifications are spoken through announce().
    const settleFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await test('show() speaks the message (not the Close button) through the live region', async () => {
        setupMockGlobals();
        createNotificationContainer();
        let region = document.getElementById('live-region');
        const made = !region;
        if (made) { region = document.createElement('div'); region.id = 'live-region'; document.body.appendChild(region); }
        try {
            const notifications = new window.MiniCycleNotifications();
            notifications.show('Undone: Task completed: Stretch', 'success', 3000);
            await settleFrames();
            const spoken = region.textContent;
            if (!spoken.includes('Undone: Task completed: Stretch')) throw new Error(`message not spoken, got "${spoken}"`);
            if (/close/i.test(spoken)) throw new Error(`the Close button was spoken: "${spoken}"`);
        } finally {
            if (made) region.remove();
        }
    });

    await test('show() while a modal dialog is open speaks inside that dialog', async () => {
        setupMockGlobals();
        createNotificationContainer();
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        dialog.showModal();
        try {
            const notifications = new window.MiniCycleNotifications();
            notifications.show('Settings saved', 'info', 3000);
            await settleFrames();
            const inDialog = dialog.querySelector('.announce-region')?.textContent || '';
            if (!inDialog.includes('Settings saved')) throw new Error(`not spoken inside the open dialog, got "${inDialog}"`);
        } finally {
            dialog.close();
            dialog.remove();
        }
    });

    // Nov 2026: the Focus View first-run tip names its exit button — a hint LIST,
    // the icon given a spoken label, and the spoken text keeps its sentence gaps.
    await test('show() renders a list of hints, one icon label spoken, sentences spaced', async () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        let region = document.getElementById('live-region');
        const made = !region;
        if (made) { region = document.createElement('div'); region.id = 'live-region'; document.body.appendChild(region); }
        try {
            const notifications = new window.MiniCycleNotifications();
            notifications.show('Welcome.', 'info', 3000, { hint: [
                { message: 'Click this button to go back.', icon: 'compress', iconLabel: 'Exit Focus View' },
                { message: 'Drag to move this message.', icon: 'drag-handle' }
            ] });
            const hints = container.querySelectorAll('.notification-hint');
            if (hints.length !== 2) throw new Error(`expected 2 hint lines, got ${hints.length}`);
            if (!hints[0].querySelector('.visually-hidden')?.textContent.includes('Exit Focus View')) throw new Error('icon label missing');
            if (hints[0].querySelector('.notification-hint-icon')?.getAttribute('aria-hidden') !== 'true') throw new Error('the icon itself should be hidden from assistive tech');
            await settleFrames();
            const spoken = region.textContent;
            if (!/Welcome\. Exit Focus View\. Click this button to go back\. Drag to move/.test(spoken)) throw new Error(`spoken text: "${spoken}"`);
        } finally {
            if (made) region.remove();
        }
    });

    // Nov 2026: toggling priority with the keyboard opened a level picker ~40 tab
    // stops away that closed in 8 s — the choice it asked for was unreachable.
    const pickerWith = (focusOptions) => {
        setupMockGlobals();
        createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();
        notifications.showPriorityColorPickerNotification('#dc3545', 8000, null, null, focusOptions);
        const radios = [...document.querySelectorAll('#notification-container .priority-color-btn')];
        return { radios, waitFocus: () => new Promise(r => setTimeout(r, 60)) };
    };
    const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

    await test('priority picker: focus option puts focus on the current level, one tab stop', async () => {
        const { radios, waitFocus } = pickerWith({ focus: true });
        await waitFocus();
        const active = document.activeElement;
        if (!radios.includes(active)) throw new Error('focus did not move into the picker');
        if (active.getAttribute('aria-checked') !== 'true') throw new Error('focus is not on the current level');
        if (radios.filter(r => r.tabIndex === 0).length !== 1) throw new Error('expected exactly one tab stop in the group');
    });

    await test('priority picker: without the focus option, focus stays put', async () => {
        const outside = document.createElement('button');
        document.body.appendChild(outside);
        try {
            outside.focus();
            const { waitFocus } = pickerWith({});
            await waitFocus();
            if (document.activeElement !== outside) throw new Error('a mouse-opened picker took focus');
        } finally { outside.remove(); }
    });

    await test('priority picker: arrows move between levels and wrap', async () => {
        const { radios, waitFocus } = pickerWith({ focus: true });
        await waitFocus();
        const start = radios.indexOf(document.activeElement);
        key(document.activeElement, 'ArrowRight');
        if (radios.indexOf(document.activeElement) !== (start + 1) % radios.length) throw new Error('ArrowRight did not move to the next level');
        key(document.activeElement, 'ArrowLeft');
        key(document.activeElement, 'ArrowLeft');
        if (radios.indexOf(document.activeElement) !== (start - 1 + radios.length) % radios.length) throw new Error('ArrowLeft did not wrap');
        if (document.activeElement.tabIndex !== 0) throw new Error('the focused level is not the tab stop');
    });

    await test('priority picker: Escape and choosing a level hand focus back', async () => {
        let returned = 0;
        const first = pickerWith({ focus: true, returnFocus: () => { returned++; } });
        await first.waitFocus();
        key(document.activeElement, 'Escape');
        if (returned !== 1) throw new Error('Escape did not hand focus back');
        const second = pickerWith({ focus: true, returnFocus: () => { returned++; } });
        await second.waitFocus();
        document.activeElement.click();
        await new Promise(r => setTimeout(r, 0));
        if (returned !== 2) throw new Error('choosing a level did not hand focus back');
    });

    // Browse Routines: a toast over it covers the routine being read (the user,
    // Oct 2026). Held while its dialog is open, shown when it closes; errors
    // still show at once.
    await test('while Browse Routines is open, a notification waits and shows when it closes', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();
        const browse = document.createElement('dialog');
        browse.id = 'routine-browser';
        document.body.appendChild(browse);
        try {
            browse.showModal();
            notifications.show('Held tip', 'info', 3000);
            notifications.show('Held tip', 'info', 3000);   // the same text twice → once
            if (container.querySelector('.notification')) throw new Error('a notification showed over Browse');
            browse.close();
            document.dispatchEvent(new CustomEvent('routines:browserClosed'));
            const shown = container.querySelectorAll('.notification');
            if (shown.length !== 1) throw new Error(`${shown.length} notifications after Browse closed (want 1)`);
        } finally {
            if (browse.open) browse.close();
            browse.remove();
            notifications.destroy();
        }
    });

    await test('an error still shows over Browse Routines', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();
        const browse = document.createElement('dialog');
        browse.id = 'routine-browser';
        document.body.appendChild(browse);
        try {
            browse.showModal();
            notifications.show('Save failed', 'error', 3000);
            if (!container.querySelector('.notification')) throw new Error('the error was held');
        } finally {
            browse.close();
            browse.remove();
            notifications.destroy();
        }
    });

    // Hardening regression: setupMockGlobals() does NOT inject escapeHtml, so this
    // exercises the un-wired path. Before the fix this path fell back to the raw
    // message and parsed injected markup; getEscapeHtml() now guarantees a
    // complete escaper even with no DI. Would fail (img injected) pre-fix.
    await test('show() escapes HTML in message even when escapeHtml is NOT injected', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        const payload = '<img src=x onerror="alert(1)">';
        notifications.show(payload, 'info');

        const notif = container.querySelector('.notification');
        if (!notif) throw new Error('notification not created');
        if (notif.querySelector('img')) {
            throw new Error('XSS: <img> was parsed into the notification DOM (escape fallback failed)');
        }
        if (notif.textContent.indexOf('<img') === -1) {
            throw new Error('escaped payload should appear as literal text in the notification');
        }
    });

    await test('show() applies correct type classes', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.show('Error message', 'error');
        if (!container.querySelector('.notification.error')) {
            throw new Error('Error class not applied');
        }

        container.innerHTML = '';

        notifications.show('Success message', 'success');
        if (!container.querySelector('.notification.success')) {
            throw new Error('Success class not applied');
        }
    });

    await test('show() adds close button', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.show('Test', 'info');

        const closeBtn = container.querySelector('.close-btn');
        if (!closeBtn) {
            throw new Error('Close button not added');
        }
    });

    await test('show() calls onDismiss when close button is clicked', async () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();
        let dismissCount = 0;

        notifications.show('Dismiss me', 'info', 0, {
            onDismiss: () => {
                dismissCount++;
            }
        });

        container.querySelector('.close-btn')?.click();
        await new Promise(resolve => setTimeout(resolve, 350));

        if (dismissCount !== 1) {
            throw new Error(`Expected onDismiss once, got ${dismissCount}`);
        }
    });

    await test('show() calls onDismiss when auto-dismiss removes notification', async () => {
        setupMockGlobals();
        createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();
        let dismissCount = 0;

        notifications.show('Auto dismiss', 'info', 10, {
            onDismiss: () => {
                dismissCount++;
            }
        });

        await new Promise(resolve => setTimeout(resolve, 400));

        if (dismissCount !== 1) {
            throw new Error(`Expected auto-dismiss onDismiss once, got ${dismissCount}`);
        }
    });

    await test('show() prevents duplicate notifications', () => {
        setupMockGlobals();
        // Ensure clean container with no leftover notifications
        const existingContainer = document.getElementById('notification-container');
        if (existingContainer) existingContainer.remove();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.show('Same message', 'info');
        notifications.show('Same message', 'info');

        const notifs = container.querySelectorAll('.notification');
        if (notifs.length !== 1) {
            throw new Error(`Expected 1 notification, found ${notifs.length}`);
        }
    });

    await test('show() handles empty message', () => {
        setupMockGlobals();
        createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        // Should not throw, should show warning message
        notifications.show('', 'info');
        // Test passes if no error thrown
    });

    await test('show() handles missing container', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();

        // Should not throw, should warn
        notifications.show('Test', 'info');
        // Test passes if no error thrown
    });

    // ===== NOTIFICATION WITH TIPS TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">💡 Notifications with Tips</h4>';

    await test('showWithTip() creates notification element', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.showWithTip('Test with tip', 'info', 3000, 'test-tip');

        const notif = container.querySelector('.notification');
        if (!notif) {
            throw new Error('Notification element not created');
        }
    });

    await test('showWithTip() applies type classes', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.showWithTip('Recurring message', 'recurring');

        if (!container.querySelector('.notification.recurring')) {
            throw new Error('Recurring class not applied');
        }
    });

    await test('showWithTip() prevents duplicates', () => {
        setupMockGlobals();
        // Ensure clean container with no leftover notifications
        const existingContainer = document.getElementById('notification-container');
        if (existingContainer) existingContainer.remove();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.showWithTip('Same tip message', 'info');
        notifications.showWithTip('Same tip message', 'info');

        const notifs = container.querySelectorAll('.notification');
        if (notifs.length !== 1) {
            throw new Error(`Duplicate notification created: found ${notifs.length}`);
        }
    });

    // ===== EDUCATIONAL TIP MANAGER TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🎓 Educational Tips</h4>';

    // --- SPLIT SEAM (Aug 2026) ---
    // EducationalTipManager moved to modules/utils/educationalTips.js and reaches
    // its consumers only because notifications.js RE-EXPORTS it. That re-export is
    // the same shape of seam the v2.347 statsPanel split dropped: remove it and
    // nothing throws at the source — importers just receive undefined, and the
    // harness's `window.EducationalTipManager = mod.EducationalTipManager` quietly
    // assigns undefined. Every tip test below would then fail with a confusing
    // "not a constructor" instead of naming the cause, so these run first.

    await test('notifications.js re-exports EducationalTipManager (split seam)', async () => {
        const mod = await import(`../modules/utils/notifications.js?v=${cacheBuster}`);
        if (typeof mod.EducationalTipManager !== 'function') {
            throw new Error(
                'notifications.js must re-export EducationalTipManager — it lives in ' +
                './educationalTips.js since the Aug 2026 split, and the test harness plus ' +
                'every existing importer reach it through this facade re-export'
            );
        }
    });

    await test('the facade uses the class it re-exports (no second copy)', async () => {
        // Deliberately compared INSIDE one module graph. The facade imports
        // './educationalTips.js' bare while a test importing it with ?v= gets a
        // separate registry entry, so comparing those two is guaranteed to differ
        // and would prove nothing. What matters is that the class a caller gets
        // from the facade is the one the facade itself instantiates.
        const facade = await import(`../modules/utils/notifications.js?v=${cacheBuster}`);
        const instance = new facade.MiniCycleNotifications();
        if (!(instance.educationalTips instanceof facade.EducationalTipManager)) {
            throw new Error(
                'The tip manager held by MiniCycleNotifications is not an instance of the ' +
                're-exported class — two copies mean dismissed-tip state can diverge'
            );
        }
    });

    await test('the extracted class still resolves deps through the live getter', async () => {
        const { EducationalTipManager } = await import(`../modules/utils/educationalTips.js?v=${cacheBuster}`);
        let handed = { marker: 'first' };
        const tipManager = new EducationalTipManager(() => handed);
        if (tipManager.deps.marker !== 'first') {
            throw new Error('Constructor getter not consulted on read');
        }
        // The getter exists so LATE-injected deps propagate without re-wiring.
        // A split that captured deps by value instead would pass the line above
        // and silently freeze the notifications instance's deps at boot.
        handed = { marker: 'second' };
        if (tipManager.deps.marker !== 'second') {
            throw new Error('deps captured by value — late-injected deps will never reach this class');
        }
    });

    await test('an unavailable data source is not cached as "nothing dismissed"', async () => {
        // A tip-bearing notification can fire before AppState is ready.
        // Caching {} at that moment made every already-dismissed tip reappear.
        const { EducationalTipManager } = await import(`../modules/utils/educationalTips.js?v=${cacheBuster}`);
        let deps = {};                       // AppState not available yet
        const tipManager = new EducationalTipManager(() => deps);

        if (tipManager.isTipDismissed('already-dismissed') !== false) {
            throw new Error('Expected false while the source is unavailable');
        }

        // Source arrives late, reporting a real dismissal.
        deps = { AppState: { isReady: () => true, get: () => ({ settings: { dismissedEducationalTips: { 'already-dismissed': true } } }) } };
        if (tipManager.isTipDismissed('already-dismissed') !== true) {
            throw new Error('Fallback was cached — the real dismissed map is now unreachable');
        }
    });

    await test('saving merges into stored dismissals instead of replacing them', async () => {
        // The replace-wholesale version erased every prior dismissal the first
        // time a user dismissed a tip after a failed early load.
        const { EducationalTipManager } = await import(`../modules/utils/educationalTips.js?v=${cacheBuster}`);
        const stored = { settings: { dismissedEducationalTips: { old: true, older: true } } };
        let updated = null;
        const deps = {
            AppState: {
                isReady: () => true,
                get: () => stored,
                update: async (producer) => { producer(stored); updated = stored.settings.dismissedEducationalTips; }
            }
        };
        const tipManager = new EducationalTipManager(() => deps);
        tipManager.dismissedTips = {};       // simulate a poisoned/empty local cache

        await tipManager.saveDismissedTips({ fresh: true });

        if (!updated || updated.old !== true || updated.older !== true) {
            throw new Error(`Prior dismissals erased: ${JSON.stringify(updated)}`);
        }
        if (updated.fresh !== true) {
            throw new Error('New dismissal not persisted');
        }
    });

    await test('un-dismissing removes only that tip', async () => {
        const { EducationalTipManager } = await import(`../modules/utils/educationalTips.js?v=${cacheBuster}`);
        const stored = { settings: { dismissedEducationalTips: { keep: true, drop: true } } };
        let updated = null;
        const deps = {
            AppState: {
                isReady: () => true,
                get: () => stored,
                update: async (producer) => { producer(stored); updated = stored.settings.dismissedEducationalTips; }
            }
        };
        const tipManager = new EducationalTipManager(() => deps);
        await tipManager.saveDismissedTips({ drop: false });

        if (updated.keep !== true) throw new Error('Un-dismissing one tip removed another');
        if ('drop' in updated) throw new Error('Un-dismissed tip was not removed');
    });

    await test('a plain object still works as the constructor argument', async () => {
        // Backwards compatibility: the pre-split class accepted either shape, and
        // the harness constructs it with no argument at all.
        const { EducationalTipManager } = await import(`../modules/utils/educationalTips.js?v=${cacheBuster}`);
        const withObject = new EducationalTipManager({ marker: 'obj' });
        if (withObject.deps.marker !== 'obj') {
            throw new Error('Plain-object deps argument no longer supported');
        }
        const withNothing = new EducationalTipManager();
        if (typeof withNothing.deps === 'undefined' && withNothing.deps !== undefined) {
            throw new Error('Zero-argument construction should not throw');
        }
    });

    await test('EducationalTipManager creates successfully', () => {
        const tipManager = new window.EducationalTipManager();
        if (!tipManager) {
            throw new Error('EducationalTipManager not created');
        }
    });

    await test('isTipDismissed() returns false for new tip', () => {
        setupMockGlobals();
        localStorage.setItem('miniCycleData', JSON.stringify(createMockSchemaData()));

        const tipManager = new window.EducationalTipManager();
        if (tipManager.isTipDismissed('new-tip')) {
            throw new Error('New tip should not be dismissed');
        }
    });

    await test('dismissTip() marks tip as dismissed', () => {
        setupMockGlobals();
        localStorage.setItem('miniCycleData', JSON.stringify(createMockSchemaData()));

        const tipManager = new window.EducationalTipManager();
        tipManager.dismissTip('test-tip');

        if (!tipManager.isTipDismissed('test-tip')) {
            throw new Error('Tip not marked as dismissed');
        }
    });

    await test('showTip() unmarks dismissed tip', () => {
        setupMockGlobals();
        const mockData = createMockSchemaData();
        mockData.settings.dismissedEducationalTips = { 'test-tip': true };
        localStorage.setItem('miniCycleData', JSON.stringify(mockData));

        const tipManager = new window.EducationalTipManager();
        tipManager.showTip('test-tip');

        if (tipManager.isTipDismissed('test-tip')) {
            throw new Error('Tip still marked as dismissed');
        }
    });

    await test('createTip() generates tip HTML', () => {
        setupMockGlobals();
        localStorage.setItem('miniCycleData', JSON.stringify(createMockSchemaData()));

        const tipManager = new window.EducationalTipManager();
        const tipHTML = tipManager.createTip('test-tip', 'Test tip text');

        if (!tipHTML.includes('Test tip text')) {
            throw new Error('Tip text not in HTML');
        }
        if (!tipHTML.includes('tip-test-tip')) {
            throw new Error('Tip ID not in HTML');
        }
    });

    // ===== POSITION MANAGEMENT TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">📍 Position Management</h4>';

    await test('setDefaultPosition() sets smart defaults', () => {
        setupMockGlobals();
        localStorage.setItem('miniCycleData', JSON.stringify(createMockSchemaData()));

        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.setDefaultPosition(container);

        if (!container.style.top || !container.style.left) {
            throw new Error('Default position not set');
        }
    });


    // ===== MODAL TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">💬 Modal Dialogs</h4>';

    await test('showConfirmationModal() creates modal', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();

        notifications.showConfirmationModal({
            title: 'Test',
            message: 'Test message',
            callback: () => {}
        });

        const modal = document.querySelector('.mini-modal-dialog');
        if (!modal) {
            throw new Error('Modal not created');
        }
    });

    await test('showConfirmationModal() has confirm and cancel buttons', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();

        notifications.showConfirmationModal({
            title: 'Test',
            confirmText: 'Yes',
            cancelText: 'No',
            callback: () => {}
        });

        const dialog = document.querySelector('.mini-modal-dialog');
        const confirmBtn = dialog.querySelector('.btn-confirm');
        const cancelBtn = dialog.querySelector('.btn-cancel');

        if (!confirmBtn || confirmBtn.textContent !== 'Yes') {
            throw new Error('Confirm button not correct');
        }
        if (!cancelBtn || cancelBtn.textContent !== 'No') {
            throw new Error('Cancel button not correct');
        }
    });

    // Nov 2026 audit: these dialogs were announced only as "dialog" (no name),
    // and the box inside the native <dialog> was a second role="dialog".
    await test('confirmation, choice and prompt dialogs are named by their title', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const last = (sel) => Array.from(document.querySelectorAll(sel)).pop();
        const nameOf = (dialog) => {
            const id = dialog.getAttribute('aria-labelledby');
            const el = id && document.getElementById(id);
            return el ? el.textContent.trim() : null;
        };

        notifications.showConfirmationModal({ title: 'Delete this?', message: 'Gone for good.', callback: () => {} });
        const confirm = last('.mini-modal-dialog');
        if (nameOf(confirm) !== 'Delete this?') throw new Error(`confirm dialog name: ${nameOf(confirm)}`);
        const descId = confirm.getAttribute('aria-describedby');
        if (!descId || document.getElementById(descId)?.textContent.trim() !== 'Gone for good.') {
            throw new Error('confirm dialog must be described by its message');
        }
        if (confirm.querySelector('[role="dialog"]')) throw new Error('confirm dialog nests a second role="dialog"');
        confirm.querySelector('.btn-cancel').click();

        notifications.showChoiceModal({ title: 'Pick one', choices: [{ text: 'A', value: 'a' }], callback: () => {} });
        const choice = last('.mini-modal-dialog');
        if (nameOf(choice) !== 'Pick one') throw new Error(`choice dialog name: ${nameOf(choice)}`);
        if (choice.querySelector('[role="dialog"]')) throw new Error('choice dialog nests a second role="dialog"');
        choice.querySelector('.btn-cancel').click();

        notifications.showPromptModal({ title: 'Name it', callback: () => {} });
        const prompt = last('.miniCycle-prompt-dialog');
        if (nameOf(prompt) !== 'Name it') throw new Error(`prompt dialog name: ${nameOf(prompt)}`);
        prompt.querySelector('.miniCycle-btn-cancel').click();
    });

    // Every question dialog carries an icon before its title (Dec 2026), as the
    // big windows do. The icon is decoration: the dialog's spoken name must not
    // change, and a name not in ICONS draws nothing rather than breaking.
    await test('question dialogs draw the named title icon; their name stays the title', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const last = (sel) => Array.from(document.querySelectorAll(sel)).pop();
        const nameOf = (dialog) => document.getElementById(dialog.getAttribute('aria-labelledby'))?.textContent.trim();
        const titleIcon = (dialog) => dialog.querySelector('.mini-modal-header .icon[aria-hidden="true"] svg, .miniCycle-prompt-title .icon[aria-hidden="true"] svg');

        notifications.showConfirmationModal({ title: 'Delete Task', icon: 'trash', callback: () => {} });
        const confirm = last('.mini-modal-dialog');
        if (!titleIcon(confirm)) throw new Error('confirm: no title icon');
        if (nameOf(confirm) !== 'Delete Task') throw new Error(`confirm name changed: "${nameOf(confirm)}"`);
        confirm.querySelector('.btn-cancel').click();

        notifications.showChoiceModal({ title: 'Import Routine', icon: 'file-upload', choices: [{ text: 'A', value: 'a' }], callback: () => {} });
        const choice = last('.mini-modal-dialog');
        if (!titleIcon(choice)) throw new Error('choice: no title icon');
        if (nameOf(choice) !== 'Import Routine') throw new Error(`choice name changed: "${nameOf(choice)}"`);
        choice.querySelector('.btn-cancel').click();

        notifications.showPromptModal({ title: 'Duplicate Routine', icon: 'copy', callback: () => {} });
        const prompt = last('.miniCycle-prompt-dialog');
        if (!titleIcon(prompt)) throw new Error('prompt: no title icon');
        if (nameOf(prompt) !== 'Duplicate Routine') throw new Error(`prompt name changed: "${nameOf(prompt)}"`);
        prompt.querySelector('.miniCycle-btn-cancel').click();

        notifications.showConfirmationModal({ title: 'Plain', icon: 'no-such-icon', callback: () => {} });
        const unknown = last('.mini-modal-dialog');
        if (unknown.querySelector('.mini-modal-header .icon')) throw new Error('an unknown icon name must draw nothing');
        if (nameOf(unknown) !== 'Plain') throw new Error(`name: "${nameOf(unknown)}"`);
        unknown.querySelector('.btn-cancel').click();
    });

    await test('showConfirmationModal() confirm button triggers callback', (done) => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        let callbackCalled = false;

        notifications.showConfirmationModal({
            title: 'Test',
            callback: (confirmed) => {
                callbackCalled = true;
                if (!confirmed) {
                    throw new Error('Callback should receive true');
                }
            }
        });

        const dialog = document.querySelector('.mini-modal-dialog');
        const confirmBtn = dialog.querySelector('.btn-confirm');
        confirmBtn.click();

        if (!callbackCalled) {
            throw new Error('Callback not called');
        }
    });

    await test('showConfirmationModal() checkbox option: rendered, unchecked by default, state reaches the callback', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const seen = [];
        notifications.showConfirmationModal({
            title: 'Test',
            checkbox: { label: 'Skip the <safety> step' },   // angle brackets: must be escaped, not rendered
            callback: (confirmed, detail) => seen.push({ confirmed, detail })
        });
        const dialog = document.querySelector('.mini-modal-dialog');
        const box = dialog.querySelector('.mini-modal-checkbox-input');
        if (!box) throw new Error('checkbox input not rendered');
        if (box.checked) throw new Error('checkbox must default to unchecked');
        const labelText = dialog.querySelector('.mini-modal-checkbox').textContent;
        if (!labelText.includes('Skip the <safety> step')) throw new Error('label text wrong or HTML-interpreted: ' + labelText);
        if (dialog.querySelector('.mini-modal-checkbox safety')) throw new Error('label was injected as HTML');
        box.click();
        dialog.querySelector('.btn-confirm').click();
        if (seen.length !== 1) throw new Error('callback should fire once');
        if (seen[0].confirmed !== true) throw new Error('confirm should pass true');
        if (!seen[0].detail || seen[0].detail.checked !== true) throw new Error('callback should receive { checked: true } after ticking: ' + JSON.stringify(seen[0].detail));
    });

    await test('showConfirmationModal() checkboxes option: rows in order, each default kept, every state reaches the callback by id', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const seen = [];
        notifications.showConfirmationModal({
            title: 'Test',
            checkboxes: [
                { id: 'deleteLite', label: 'Also delete <Lite>', checked: true },
                { id: 'skipBackup', label: 'Skip the backup' }
            ],
            callback: (confirmed, detail) => seen.push({ confirmed, detail })
        });
        const dialog = document.querySelector('.mini-modal-dialog');
        const group = dialog.querySelector('.mini-modal-checkboxes');
        if (!group) throw new Error('several rows should sit in one group');
        const boxes = [...group.querySelectorAll('.mini-modal-checkbox-input')];
        if (boxes.length !== 2) throw new Error(`two rows expected, got ${boxes.length}`);
        if (!boxes[0].checked || boxes[1].checked) throw new Error('each row keeps its own default');
        if (!group.textContent.includes('Also delete <Lite>')) throw new Error('labels must be escaped text');
        boxes[0].click();   // untick the first
        dialog.querySelector('.btn-confirm').click();
        const detail = seen[0]?.detail;
        if (!detail || detail.checks?.deleteLite !== false || detail.checks?.skipBackup !== false) throw new Error(`checks by id: ${JSON.stringify(detail)}`);
        if (detail.checked !== false) throw new Error('checked is the first row');
    });

    await test('showConfirmationModal() without the checkbox option: no checkbox, callback detail undefined', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const seen = [];
        notifications.showConfirmationModal({ title: 'Test', callback: (confirmed, detail) => seen.push({ confirmed, detail }) });
        const dialog = document.querySelector('.mini-modal-dialog');
        if (dialog.querySelector('.mini-modal-checkbox')) throw new Error('no checkbox row expected');
        dialog.querySelector('.btn-cancel').click();
        if (seen.length !== 1 || seen[0].confirmed !== false) throw new Error('cancel should pass false once');
        if (seen[0].detail !== undefined) throw new Error('detail should be undefined without a checkbox');
    });

    await test('showConfirmationModal() dismissed before Enter-arm delay: callback fires once, later Enter is inert', async () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const results = [];

        notifications.showConfirmationModal({
            title: 'Test',
            destructive: false,
            callback: (confirmed) => results.push(confirmed)
        });

        // Dismiss inside the arm window — before the delayed Enter-anywhere
        // handler attaches. Pre-fix, the un-cancelled arm timer attached the
        // handler anyway; a later Enter then fired callback(true) with no
        // modal on screen (results became [false, true]).
        const dialog = document.querySelector('.mini-modal-dialog');
        dialog.querySelector('.btn-cancel').click();

        await new Promise(r => setTimeout(r, 180)); // let the arm timer fire if it leaked
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        await new Promise(r => setTimeout(r, 20));

        if (results.length !== 1 || results[0] !== false) {
            throw new Error(`callback must fire exactly once with false, got [${results}]`);
        }
    });

    await test('showChoiceModal() settles once: cancel after choice is inert', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const results = [];

        notifications.showChoiceModal({
            title: 'Test',
            choices: [{ text: 'Option A', value: 'a' }],
            callback: (choice) => results.push(choice)
        });

        const dialog = document.querySelector('.mini-modal-dialog');
        const cancelBtn = dialog.querySelector('.btn-cancel');
        dialog.querySelector('.btn-choice').click();
        // Pre-contract, a held reference to the detached cancel button could
        // still fire callback(null) as a second, contradictory answer.
        cancelBtn.click();

        if (results.length !== 1 || results[0] !== 'a') {
            throw new Error(`callback must fire exactly once with 'a', got [${results}]`);
        }
    });

    await test('showPromptModal() settles once: cancel after confirm is inert', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const results = [];

        notifications.showPromptModal({
            title: 'Test',
            defaultValue: 'hello',
            callback: (value) => results.push(value)
        });

        const dialog = document.querySelector('.miniCycle-prompt-dialog');
        const cancelBtn = dialog.querySelector('.miniCycle-btn-cancel');
        dialog.querySelector('.miniCycle-btn-confirm').click();
        cancelBtn.click();

        if (results.length !== 1 || results[0] !== 'hello') {
            throw new Error(`callback must fire exactly once with 'hello', got [${results}]`);
        }
    });

    await test('showPromptModal() required-empty does not settle; retry still works', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        const results = [];

        notifications.showPromptModal({
            title: 'Test',
            required: true,
            callback: (value) => results.push(value)
        });

        const dialog = document.querySelector('.miniCycle-prompt-dialog');
        const input = dialog.querySelector('.miniCycle-prompt-input');
        const confirmBtn = dialog.querySelector('.miniCycle-btn-confirm');

        confirmBtn.click(); // empty + required → must NOT settle
        if (results.length !== 0) {
            throw new Error(`empty required submit must not fire callback, got [${results}]`);
        }

        input.value = 'second try';
        confirmBtn.click();
        if (results.length !== 1 || results[0] !== 'second try') {
            throw new Error(`retry must settle with the value, got [${results}]`);
        }
    });

    await test('showPromptModal() creates prompt', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();

        notifications.showPromptModal({
            title: 'Enter value',
            placeholder: 'Enter text',
            callback: () => {}
        });

        const modal = document.querySelector('.miniCycle-prompt-dialog');
        const input = document.querySelector('.miniCycle-prompt-input');

        if (!modal) {
            throw new Error('Prompt modal not created');
        }
        if (!input) {
            throw new Error('Input field not created');
        }
    });

    await test('showPromptModal() has default value', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();

        notifications.showPromptModal({
            title: 'Test',
            defaultValue: 'Default text',
            callback: () => {}
        });

        const input = document.querySelector('.miniCycle-prompt-input');
        if (input.value !== 'Default text') {
            throw new Error('Default value not set');
        }
    });

    await test('showPromptModal() enforces required field', () => {
        setupMockGlobals();
        const notifications = new window.MiniCycleNotifications();
        let callbackCalled = false;

        notifications.showPromptModal({
            title: 'Test',
            required: true,
            callback: (value) => {
                callbackCalled = true;
            }
        });

        const confirmBtn = document.querySelector('.miniCycle-btn-confirm');
        const input = document.querySelector('.miniCycle-prompt-input');

        input.value = ''; // Empty value
        confirmBtn.click();

        // Should not call callback with empty required field
        if (callbackCalled) {
            throw new Error('Callback should not be called with empty required field');
        }

        // Input should have error class
        if (!input.classList.contains('miniCycle-input-error')) {
            throw new Error('Input should have error class');
        }
    });

    // ===== AUTO-REMOVE TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">⏰ Auto-Remove</h4>';

    await test('setupAutoRemove() attaches hover listeners', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notification = document.createElement('div');
        notification.className = 'notification';
        container.appendChild(notification);

        // Record every event type registered on the notification. setupAutoRemove
        // attaches its listeners via addEventListener (through the injected
        // safeAddEventListener, which forwards to element.addEventListener), so a
        // recording wrapper captures them. The old test checked `.onmouseenter`/
        // `.onmouseleave` — always null since listeners aren't attached as properties —
        // and left its only branch empty, so it verified nothing.
        const registered = [];
        const realAdd = notification.addEventListener.bind(notification);
        notification.addEventListener = (type, handler, options) => {
            registered.push(type);
            return realAdd(type, handler, options);
        };

        const notifications = new window.MiniCycleNotifications();
        notifications.setupAutoRemove(notification, 3000);

        if (!registered.includes('mouseenter') || !registered.includes('mouseleave')) {
            throw new Error(`hover listeners not attached — registered: [${registered.join(', ')}]`);
        }
    });

    // ===== DRAGGING TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🖱️ Dragging</h4>';

    await test('setupNotificationDragging() attaches listeners', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.setupNotificationDragging(container);

        if (!container.dragListenersAttached) {
            throw new Error('Drag listeners flag not set');
        }
    });

    await test('setupNotificationDragging() only attaches once', () => {
        setupMockGlobals();
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        notifications.setupNotificationDragging(container);
        const observer1 = container._pointerEventsObserver;
        notifications.setupNotificationDragging(container);
        const observer2 = container._pointerEventsObserver;

        // The dedup guard (`if (!container._pointerEventsObserver)`) installs the observer
        // once and makes the second call a no-op. The old test only checked "no error thrown".
        if (!observer1) {
            throw new Error('first setupNotificationDragging should install the pointer-events observer');
        }
        if (observer1 !== observer2) {
            throw new Error('second setupNotificationDragging should be a no-op (observer must not be recreated)');
        }
    });

    await test('setDraggingState() updates state', () => {
        const notifications = new window.MiniCycleNotifications();

        notifications.setDraggingState(true);
        if (!notifications.isDraggingNotification) {
            throw new Error('Dragging state not set to true');
        }

        notifications.setDraggingState(false);
        if (notifications.isDraggingNotification) {
            throw new Error('Dragging state not set to false');
        }
    });

    // ===== ERROR HANDLING TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('show() handles missing generateHashId gracefully', () => {
        setupMockGlobals();
        createNotificationContainer();
        delete window.generateHashId;

        const notifications = new window.MiniCycleNotifications();

        // Should NOT throw - Simple Instance pattern catches errors gracefully
        try {
            notifications.show('Test', 'info');
            // If we get here, the error was handled gracefully (correct behavior)
        } catch (error) {
            throw new Error('Should NOT throw - should handle error gracefully');
        }
    });

    await test('restoreNotificationPosition() handles missing data', () => {
        setupMockGlobals();

        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();

        // Should not throw, should use defaults
        notifications.restoreNotificationPosition(container);

        if (!container.style.top || !container.style.left) {
            throw new Error('Default position not set when data missing');
        }
    });

    await test('loadDismissedTips() handles a missing AppState', () => {

        const tipManager = new window.EducationalTipManager();
        const tips = tipManager.loadDismissedTips();

        // Contract changed deliberately: null means "could not load", which is
        // NOT the same as "loaded, nothing dismissed". Returning {} here is what
        // let getDismissedTips() cache an empty map forever and, via the old
        // wholesale save, erase the user's real dismissals.
        if (tips !== null) {
            throw new Error(`Should return null when the data source is missing, got ${JSON.stringify(tips)}`);
        }
    });

    await test('saveDismissedTips() handles a missing AppState', () => {

        const tipManager = new window.EducationalTipManager();

        // Should not throw, should warn
        tipManager.saveDismissedTips();
        // Test passes if no error thrown
    });

    // ===== RECURRING NOTIFICATION TESTS =====

    resultsDiv.innerHTML += '<h4 class="test-section">🔁 Recurring Notifications</h4>';

    await test('createRecurringNotificationWithTip() generates HTML', () => {
        const notifications = new window.MiniCycleNotifications();

        const html = notifications.createRecurringNotificationWithTip(
            'task-123',
            'daily',
            'indefinitely'
        );

        if (!html.includes('task-123')) {
            throw new Error('Task ID not in HTML');
        }
        if (!html.includes('daily')) {
            throw new Error('Frequency not in HTML');
        }
    });

    await test('recurring popup: ⓘ starts open the first time, then collapsed (no 💡, no tip banner)', () => {
        const notifications = new window.MiniCycleNotifications();
        let seen = false;
        notifications.educationalTips = { isTipDismissed: () => seen, dismissTip: () => { seen = true; } };
        const host = document.createElement('div');
        host.innerHTML = notifications.createRecurringNotificationWithTip('task-9', 'daily', 'indefinitely', 'Water plants');
        const btn = host.querySelector('.recurring-info-btn');
        const note = btn && host.querySelector('#' + CSS.escape(btn.getAttribute('aria-controls')));
        if (!btn || !note) throw new Error('missing the ⓘ or its note');
        if (btn.getAttribute('aria-expanded') !== 'true' || note.hidden) throw new Error('first time: the note should be open');
        if (!seen) throw new Error('first showing should mark the explanation as seen');
        if (host.querySelector('.tip-toggle-btn, .educational-tip') || host.innerHTML.includes('💡')) throw new Error('old tip banner / lightbulb still rendered');
        host.innerHTML = notifications.createRecurringNotificationWithTip('task-9', 'daily', 'indefinitely', 'Water plants');
        const btn2 = host.querySelector('.recurring-info-btn');
        const note2 = host.querySelector('#' + CSS.escape(btn2.getAttribute('aria-controls')));
        if (btn2.getAttribute('aria-expanded') !== 'false' || !note2.hidden) throw new Error('after the first time: collapsed');
    });

    await test('createRecurringNotificationWithTip() includes quick options', () => {
        const notifications = new window.MiniCycleNotifications();

        const html = notifications.createRecurringNotificationWithTip(
            'task-123',
            'weekly',
            'indefinitely'
        );

        if (!html.includes('quick-recurring-options')) {
            throw new Error('Quick options not included');
        }
        if (!html.includes('Hourly') || !html.includes('Daily') ||
            !html.includes('Weekly') || !html.includes('Monthly')) {
            throw new Error('All frequency options not included');
        }
    });

    await test('createRecurringNotificationWithTip() marks selected frequency', () => {
        const notifications = new window.MiniCycleNotifications();

        const html = notifications.createRecurringNotificationWithTip(
            'task-123',
            'monthly',
            'indefinitely'
        );

        // The MONTHLY option specifically must carry the `selected` class — not merely that
        // a monthly option exists AND some option is selected (both are always true for any
        // valid frequency). Source: notifications.js:1252-1253 renders
        // `class="radio-circle ${freq==='monthly'?'selected':''}" data-freq="monthly"`.
        if (!html.includes('radio-circle selected" data-freq="monthly"')) {
            throw new Error('Monthly option should be marked selected');
        }
        // And a different frequency must NOT be marked (guards against highlighting the wrong one).
        if (html.includes('radio-circle selected" data-freq="daily"')) {
            throw new Error('Daily should not be marked selected when monthly is chosen');
        }
    });

    // Security (notifications-review): the status line renders frequency into
    // HTML (rendered { trusted: true }), so a hostile frequency that survived
    // normalization must still be escaped at the sink — defense in depth.
    await test('createRecurringNotificationWithTip() escapes a hostile frequency', () => {
        const notifications = new window.MiniCycleNotifications();
        const html = notifications.createRecurringNotificationWithTip(
            'task-123',
            '<img src=x onerror=alert(1)>',
            'indefinitely'
        );
        if (html.includes('<img src=x onerror=alert(1)>')) {
            throw new Error('raw <img> payload reached the notification HTML — frequency not escaped at the sink');
        }
        if (!html.includes('&lt;img')) {
            throw new Error('escaped frequency should appear as an HTML entity');
        }
    });

    // ===== PRIORITY PICKER =====
    // Swatches are LEVELS. The picker names them High / Medium / Low (visible text
    // and accessible name) and selects by level, so a colour picked under another
    // theme lights up the matching swatch. Swatch colours come from the theme
    // manager, never a theme id read off the DOM.
    resultsDiv.innerHTML += '<h4 class="test-section">🚩 Priority picker</h4>';

    const openPicker = (currentColor) => {
        // The picker mounts into the FIRST #notification-container; drop any an
        // earlier test left behind so the assertions read this picker.
        document.querySelectorAll('#notification-container').forEach(el => el.remove());
        const container = createNotificationContainer();
        const notifications = new window.MiniCycleNotifications();
        notifications.showPriorityColorPickerNotification(currentColor, 8000, null, null);
        const buttons = [...container.querySelectorAll('.priority-color-btn')];
        return { container, buttons };
    };

    await test('priority picker names each swatch by level and checks the current level', () => {
        setupMockGlobals();
        setNotificationsDependencies({ vocabThemeManager: null });   // defaults path
        const { container, buttons } = openPicker('#facc15');
        try {
            const names = buttons.map(b => b.getAttribute('aria-label')).join(',');
            if (names !== 'High,Medium,Low') throw new Error(`accessible names should be High,Medium,Low — got ${names}`);
            const visible = buttons.map(b => b.querySelector('.priority-swatch-label')?.textContent).join(',');
            if (visible !== 'High,Medium,Low') throw new Error(`visible labels should be High,Medium,Low — got ${visible}`);
            const checked = buttons.filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.level);
            if (checked.join(',') !== 'medium') throw new Error(`only Medium should be checked — got ${checked.join(',')}`);
        } finally { container.remove(); }
    });

    await test('priority picker uses the theme manager\'s swatches and selects a foreign theme\'s colour by level', () => {
        setupMockGlobals();
        const habitSwatches = [
            { level: 'high', hex: '#8b1a1a', labelKey: 'notify.priorityHigh' },
            { level: 'medium', hex: '#7a4d00', labelKey: 'notify.priorityMedium' },
            { level: 'low', hex: '#1a5c2e', labelKey: 'notify.priorityLow' }
        ];
        setNotificationsDependencies({
            vocabThemeManager: {
                getPrioritySwatches: () => habitSwatches,
                // classic's Low green → low
                getTaskPriorityLevel: (task) => (task.priorityColor === '#28a745' ? 'low' : 'high')
            }
        });
        const { container, buttons } = openPicker('#28a745');
        try {
            const colours = buttons.map(b => b.dataset.color).join(',');
            if (colours !== '#8b1a1a,#7a4d00,#1a5c2e') throw new Error(`swatches should be the manager's — got ${colours}`);
            const checked = buttons.filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.level);
            if (checked.join(',') !== 'low') throw new Error(`classic green should select Low — got ${checked.join(',')}`);
        } finally {
            container.remove();
            setNotificationsDependencies({ vocabThemeManager: null });
        }
    });

    // === HINT LINE (show(..., { hint: { message, icon } })) ===
    // A second idea under a divider. The hint text is escaped like the message;
    // the icon is looked up by name in ICONS, so only trusted SVG reaches the DOM.
    function showAndGrab(n, message, options) {
        n.show(message, 'info', 5000, options);
        const all = document.querySelectorAll('#notification-container .notification');
        return all[all.length - 1];
    }

    await test('show() renders a hint under the message with its icon', () => {
        const n = new window.MiniCycleNotifications();
        const el = showAndGrab(n, 'Hint test one', { hint: { message: 'Drag me', icon: 'drag-handle' } });
        if (!el) throw new Error('notification not rendered');
        const hint = el.querySelector('.notification-hint');
        if (!hint) throw new Error('hint line missing');
        if (hint.querySelector('.notification-hint-text')?.textContent !== 'Drag me') throw new Error('hint text wrong');
        if (!hint.querySelector('.notification-hint-icon svg')) throw new Error('drag-handle icon missing');
        if (!el.querySelector('.notification-content.notification-has-hint')) throw new Error('content should stack as a column');
        if (el.querySelector('.notification-message')?.textContent.trim() !== 'Hint test one') throw new Error('message text wrong');
        if (!el.querySelector('.close-btn')) throw new Error('close button missing');
    });

    await test('show() escapes the hint text', () => {
        const n = new window.MiniCycleNotifications();
        const el = showAndGrab(n, 'Hint test two', { hint: { message: '<img src=x onerror="window.__hintXss=1">' } });
        if (el.querySelector('.notification-hint img')) throw new Error('hint markup was not escaped');
        if (!el.querySelector('.notification-hint-text').textContent.includes('<img')) throw new Error('escaped text should show literally');
    });

    await test('show() drops an unknown hint icon but keeps the text', () => {
        const n = new window.MiniCycleNotifications();
        const el = showAndGrab(n, 'Hint test three', { hint: { message: 'Still here', icon: 'no-such-icon' } });
        if (el.querySelector('.notification-hint-icon')) throw new Error('unknown icon should render nothing');
        if (el.querySelector('.notification-hint-text')?.textContent !== 'Still here') throw new Error('hint text missing');
    });

    await test('show() without a hint keeps the plain markup', () => {
        const n = new window.MiniCycleNotifications();
        const el = showAndGrab(n, 'Hint test four', {});
        if (el.querySelector('.notification-hint, .notification-has-hint, .notification-message')) {
            throw new Error('no hint should mean the original single-block markup');
        }
    });

    // === DEFAULT POSITION CLEARS THE TASK INPUT BAR ===
    // The first-run Focus View tip used to sit on the task input for ~8s, so a
    // tap on the input hit the tip. A DEFAULT-positioned panel that would overlap
    // the visible bar now drops just below it; one that would not stays put.
    function withInputBar(rect, fn) {
        const bar = document.createElement('div');
        bar.id = 'task-input-row';
        Object.assign(bar.style, { position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
        const panel = document.createElement('div');
        Object.assign(panel.style, { position: 'fixed', width: '300px', height: '160px' });
        document.body.append(bar, panel);
        try { return fn(bar, panel); } finally { bar.remove(); panel.remove(); }
    }

    await test('clearOfTaskInput drops an overlapping panel below the bar', () => {
        const n = new window.MiniCycleNotifications();
        withInputBar({ left: 40, top: 150, width: 310, height: 48 }, (bar, panel) => {
            const y = n.clearOfTaskInput(50, 70, panel);
            const expected = 198 + 8; // bar bottom + NOTIFICATION_INPUT_GAP
            if (y !== expected) throw new Error(`expected y=${expected}, got ${y}`);
        });
    });

    await test('clearOfTaskInput leaves a panel alone when it does not reach the bar', () => {
        const n = new window.MiniCycleNotifications();
        withInputBar({ left: 40, top: 300, width: 310, height: 48 }, (bar, panel) => {
            const y = n.clearOfTaskInput(50, 70, panel);
            if (y !== 70) throw new Error(`expected y=70, got ${y}`);
        });
    });

    await test('clearOfTaskInput ignores a hidden bar', () => {
        const n = new window.MiniCycleNotifications();
        withInputBar({ left: 40, top: 150, width: 310, height: 48 }, (bar, panel) => {
            bar.style.display = 'none';
            const y = n.clearOfTaskInput(50, 70, panel);
            if (y !== 70) throw new Error(`expected y=70 with the bar hidden, got ${y}`);
        });
    });

    await test('clearOfTaskInput measures where a sliding bar will rest', async () => {
        const n = new window.MiniCycleNotifications();
        // Fixed wrapper, bar placed inside it: a transformed ancestor becomes the
        // containing block for fixed children, so the bar itself is absolute.
        const wrap = document.createElement('div');
        Object.assign(wrap.style, { position: 'fixed', left: '0px', top: '0px', width: '0px', height: '0px' });
        const bar = document.createElement('div');
        bar.id = 'task-input-row';
        Object.assign(bar.style, { position: 'absolute', left: '40px', top: '150px', width: '310px', height: '48px' });
        const panel = document.createElement('div');
        Object.assign(panel.style, { position: 'fixed', width: '300px', height: '160px' });
        wrap.appendChild(bar);
        document.body.append(wrap, panel);
        // The bar slides in from 400px above its resting place (Focus View's entrance).
        const anim = wrap.animate([{ transform: 'translateY(-400px)' }, { transform: 'none' }], { duration: 2000 });
        try {
            await new Promise(resolve => requestAnimationFrame(resolve));
            const top = bar.getBoundingClientRect().top;
            if (top > 0) throw new Error(`setup: bar should be offscreen mid-slide, top=${top}`);
            const y = n.clearOfTaskInput(50, 70, panel);
            if (Math.round(y) !== 206) throw new Error(`expected the resting spot (206), got ${y}`);
        } finally {
            anim.cancel();
            wrap.remove();
            panel.remove();
        }
    });

    // === THE RECURRING NOTICE TELLS A RETURNING USER ABOUT UNCHECK WHEN DUE ===
    await test('the recurring notice opens its note with the news when owed, and not otherwise', async () => {
        const { getLabel: bareLabel } = await import('../modules/labels/labelResolver.js');
        const n = new window.MiniCycleNotifications();
        n.educationalTips.isTipDismissed = () => true;     // a returning user has read the explanation
        n.educationalTips.dismissTip = () => {};
        const wrap = document.createElement('div');
        wrap.innerHTML = n.createRecurringNotificationWithTip('t1', 'Daily', 'indefinitely', 'Water plants', { uncheckIntro: true });
        const note = wrap.querySelector('.recurring-info-note, [id^="recurring-info-note"]') || wrap.querySelector('p');
        if (!note || note.hidden) throw new Error('the note should start open');
        const moreOptions = bareLabel('recurring.showAdvanced');
        if (!note.textContent.includes(bareLabel('notify.recurringUncheckIntroOff', { vars: { moreOptions } }))) throw new Error(`note: ${note.textContent}`);
        // Names the recurring form's fold as its button reads (renamed from Advanced, Dec 2026).
        if (!note.textContent.includes(moreOptions) || /\{moreOptions\}|Advanced/.test(note.textContent)) throw new Error(`note should name ${moreOptions}: ${note.textContent}`);
        wrap.innerHTML = n.createRecurringNotificationWithTip('t1', 'Daily', 'indefinitely', 'Water plants');
        const plain = wrap.querySelector('.recurring-info-note, [id^="recurring-info-note"]') || wrap.querySelector('p');
        if (!plain.hidden) throw new Error('without the news it stays collapsed for a returning user');
    });

    // === NOTIFICATIONS A RELOAD CUT OFF COME BACK (Dec 2026) ===
    // What is on screen when the page goes away is saved (pagehide) and shown
    // again for UI_TIMEOUTS.NOTICE_REPLAY once the reloaded app is up.
    const { UI_TIMEOUTS: REPLAY_UI, STORAGE_KEYS: REPLAY_KEYS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);
    const REPLAY_KEY = REPLAY_KEYS.NOTICE_REPLAY_SESSION;
    const savedReplay = () => JSON.parse(sessionStorage.getItem(REPLAY_KEY) || 'null');
    const opened = [];
    const remindersOpened = [];
    const replayDeps = (appReady = true) => setNotificationsDependencies({
        appInit: { waitForApp: async () => appReady },
        openSettingsModal: (options) => { opened.push(options); return true; },
        openRemindersModal: () => { remindersOpened.push(true); }
    });
    const endReplayTest = () => {
        sessionStorage.removeItem(REPLAY_KEY);
        document.documentElement.classList.remove('mc-first-run');
        setNotificationsDependencies({ appInit: window.appInit || null, openSettingsModal: null, openRemindersModal: null });
        opened.length = 0;
        remindersOpened.length = 0;
    };

    await test('a notice on screen when the page goes away is saved with what it needs to come back', () => {
        try {
            const n = new window.MiniCycleNotifications();
            n.show('Replay plain', 'info', 5000, { className: 'notification-titled', hint: { message: 'Drag me', icon: 'drag-handle' } });
            n._saveInterruptedNotices();
            const saved = savedReplay();
            if (!saved || typeof saved.savedAt !== 'number') throw new Error('nothing saved');
            const notice = saved.notices[0];
            if (notice.message !== 'Replay plain' || notice.type !== 'info' || notice.className !== 'notification-titled') throw new Error(JSON.stringify(notice));
            if (notice.hint?.[0]?.message !== 'Drag me' || notice.hint[0].icon !== 'drag-handle') throw new Error('hint not kept: ' + JSON.stringify(notice.hint));
        } finally { endReplayTest(); }
    });

    await test('an Undo-style button, a reload notice and a notice in a dialog are not saved', () => {
        try {
            const n = new window.MiniCycleNotifications();
            n.show('Replay undo', 'info', 5000, { actionButton: { label: 'Undo', onClick: () => {} } });
            n.show('Replay about the reload', 'info', 5000, { replay: false });
            const box = document.createElement('div');
            document.body.appendChild(box);
            n.show('Replay in a dialog', 'info', 5000, { container: box });
            n._saveInterruptedNotices();
            box.remove();
            if (savedReplay() !== null) throw new Error('saved: ' + sessionStorage.getItem(REPLAY_KEY));
            const reloadNotice = [...document.querySelectorAll('#notification-container .notification')].find(el => el.textContent.includes('Replay about the reload'));
            if (reloadNotice?.dataset.noReplay !== 'true') throw new Error('the reload notice should carry data-no-replay for boot-sw.js');
        } finally { endReplayTest(); }
    });

    await test('a notice that names its button (replayAction) is saved with the button label', () => {
        try {
            const n = new window.MiniCycleNotifications();
            n.show('Replay tip', 'info', 5000, {
                actionButton: { label: 'Settings', onClick: () => {} },
                replayAction: { type: 'openSettings', section: 'plugins' }
            });
            n.show('Replay bad section', 'info', 5000, {
                actionButton: { label: 'Settings', onClick: () => {} },
                replayAction: { type: 'openSettings', section: 'nowhere' }
            });
            n._saveInterruptedNotices();
            const notices = savedReplay()?.notices || [];
            if (notices.length !== 1) throw new Error('expected only the valid one, got ' + JSON.stringify(notices));
            if (JSON.stringify(notices[0].replayAction) !== JSON.stringify({ type: 'openSettings', section: 'plugins', label: 'Settings' })) throw new Error(JSON.stringify(notices[0]));
        } finally { endReplayTest(); }
    });

    await test('a closed notice is not saved, and nothing on screen clears an old entry', () => {
        try {
            const n = new window.MiniCycleNotifications();
            sessionStorage.setItem(REPLAY_KEY, JSON.stringify({ savedAt: Date.now(), notices: [{ message: 'old', type: 'info' }] }));
            const el = n.show('Replay closed', 'info', 5000);
            el.querySelector('.close-btn').click();
            n._saveInterruptedNotices();
            if (sessionStorage.getItem(REPLAY_KEY) !== null) throw new Error('should be cleared');
        } finally { endReplayTest(); }
    });

    await test('replayInterruptedNotices shows them again for NOTICE_REPLAY, with a working button, once', async () => {
        try {
            replayDeps();
            createNotificationContainer();
            sessionStorage.setItem(REPLAY_KEY, JSON.stringify({ savedAt: Date.now(), notices: [
                { message: 'Back plain', type: 'success', className: 'notification-titled' },
                { message: 'Back tip', type: 'info', replayAction: { type: 'openSettings', section: 'plugins', label: 'Settings' } }
            ] }));
            const n = new window.MiniCycleNotifications();
            let durations = [];
            const realSetup = n.setupAutoRemove.bind(n);
            n.setupAutoRemove = (el, ms, cb) => { durations.push(ms); return realSetup(el, ms, cb); };
            const count = await n.replayInterruptedNotices();
            if (count !== 2) throw new Error('expected 2, got ' + count);
            if (sessionStorage.getItem(REPLAY_KEY) !== null) throw new Error('entry should be dropped');
            if (!durations.every(ms => ms === REPLAY_UI.NOTICE_REPLAY)) throw new Error('durations ' + JSON.stringify(durations));
            const els = [...document.querySelectorAll('#notification-container .notification')];
            const plain = els.find(el => el.textContent.includes('Back plain'));
            if (!plain || !plain.classList.contains('success') || !plain.classList.contains('notification-titled')) throw new Error('plain notice not restored as it was');
            const tip = els.find(el => el.textContent.includes('Back tip'));
            const btn = tip?.querySelector('.notification-action-btn');
            if (btn?.textContent !== 'Settings') throw new Error('button missing');
            btn.click();
            await new Promise(r => setTimeout(r, REPLAY_UI.NOTIFICATION_FADE + 50));
            if (JSON.stringify(opened) !== JSON.stringify([{ section: 'plugins' }])) throw new Error('button should open Settings on Plugins: ' + JSON.stringify(opened));
            if (await n.replayInterruptedNotices() !== 0) throw new Error('a second call should show nothing');
        } finally { endReplayTest(); }
    });

    await test('a notice whose button opens Reminders comes back with it, and the button opens Reminders', async () => {
        try {
            replayDeps();
            createNotificationContainer();
            sessionStorage.setItem(REPLAY_KEY, JSON.stringify({ savedAt: Date.now(), notices: [
                { message: 'Back to Reminders', type: 'info', replayAction: { type: 'openReminders', label: 'Reminders' } }
            ] }));
            const n = new window.MiniCycleNotifications();
            if (await n.replayInterruptedNotices() !== 1) throw new Error('not shown');
            const btn = [...document.querySelectorAll('#notification-container .notification')]
                .find(el => el.textContent.includes('Back to Reminders'))?.querySelector('.notification-action-btn');
            if (btn?.textContent !== 'Reminders') throw new Error('button missing');
            btn.click();
            await new Promise(r => setTimeout(r, REPLAY_UI.NOTIFICATION_FADE + 50));
            if (remindersOpened.length !== 1) throw new Error('should open the Reminders window');
        } finally { endReplayTest(); }
    });

    await test('an old entry, the first-run screen or an app that never came up shows nothing', async () => {
        try {
            replayDeps();
            createNotificationContainer();
            const n = new window.MiniCycleNotifications();
            sessionStorage.setItem(REPLAY_KEY, JSON.stringify({ savedAt: Date.now() - REPLAY_UI.NOTICE_REPLAY_WINDOW - 1000, notices: [{ message: 'Too old', type: 'info' }] }));
            if (await n.replayInterruptedNotices() !== 0) throw new Error('an old entry came back');
            document.documentElement.classList.add('mc-first-run');
            sessionStorage.setItem(REPLAY_KEY, JSON.stringify({ savedAt: Date.now(), notices: [{ message: 'After reset', type: 'info' }] }));
            if (await n.replayInterruptedNotices() !== 0) throw new Error('came back on the first-run screen');
            document.documentElement.classList.remove('mc-first-run');
            replayDeps(false);
            sessionStorage.setItem(REPLAY_KEY, JSON.stringify({ savedAt: Date.now(), notices: [{ message: 'Never up', type: 'info' }] }));
            if (await n.replayInterruptedNotices() !== 0) throw new Error('came back though the app never came up');
            if (document.querySelector('#notification-container .notification')) throw new Error('a notice is on screen');
        } finally { endReplayTest(); }
    });

    await test('a replayed notice the app already shows by itself does not appear twice', async () => {
        try {
            replayDeps();
            createNotificationContainer();
            const n = new window.MiniCycleNotifications();
            n.show('Shown at boot', 'info', 5000);
            sessionStorage.setItem(REPLAY_KEY, JSON.stringify({ savedAt: Date.now(), notices: [{ message: 'Shown at boot', type: 'info' }] }));
            if (await n.replayInterruptedNotices() !== 0) throw new Error('should be dropped as a duplicate');
            if (document.querySelectorAll('#notification-container .notification').length !== 1) throw new Error('two on screen');
        } finally { endReplayTest(); }
    });

    // Summary
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">🎉 All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }

    return { passed: passed.count, total: total.count };
}
