/**
 * TaskOptionsCustomizer Tests
 *
 * Tests for per-cycle task option button visibility customization
 * Follows miniCycle browser testing patterns
 * Compatible with both manual browser testing and automated CI/CD
 */

// Direct import from module (not via appContext which may not be populated)
import {
    TaskOptionsCustomizer,
    setTaskOptionsCustomizerDependencies,
    initTaskOptionsCustomizer
} from '../modules/ui/taskOptionsCustomizer.js';

import {
    createMockAppState,
    setupTestEnvironment
} from './testHelpers.js';

export async function runTaskOptionsCustomizerTests(resultsDiv, isPartOfSuite = false) {
    resultsDiv.innerHTML = '<h2>TaskOptionsCustomizer Tests</h2>';
    let passed = { count: 0 }, total = { count: 0 };

    // 🔒 SAVE REAL APP DATA ONCE before all tests run (only when running individually)
    let savedRealData = {};
    if (!isPartOfSuite) {
        const protectedKeys = ['miniCycleData', 'miniCycleForceFullVersion'];
        protectedKeys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) {
                savedRealData[key] = value;
            }
        });
        console.log('🔒 Saved original localStorage for individual TaskOptionsCustomizer test');
    }

    // Helper to restore original data after all tests (only when running individually)
    function restoreOriginalData() {
        if (!isPartOfSuite) {
            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
            console.log('✅ Individual TaskOptionsCustomizer test completed - original localStorage restored');
        }
    }

    // Setup test environment and dependencies
    await setupTestEnvironment();
    setTaskOptionsCustomizerDependencies({
        showNotification: () => {},
        showConfirmationModal: (opts) => { if (opts.onConfirm) opts.onConfirm(); },
        autoSave: () => {}
    });

    // Check if class is available
    if (!TaskOptionsCustomizer) {
        resultsDiv.innerHTML += '<div class="result fail">TaskOptionsCustomizer class not found. Make sure the module is properly loaded.</div>';
        restoreOriginalData();
        return { passed: 0, total: 1 };
    }

    // Shared mock data factory — each test gets a fresh copy
    function createMockSchemaData() {
        return {
            metadata: {
                version: "2.5",
                lastModified: Date.now()
            },
            settings: {
                showThreeDots: false
            },
            ui: {
                moveArrowsVisible: false
            },
            appState: {
                activeRoutineId: 'test-cycle-1'
            },
            data: { routine: {
                    'test-cycle-1': {
                        id: 'test-cycle-1',
                        title: 'Test Cycle',
                        tasks: [],
                        taskOptionButtons: {
                            customize: true,
                            moveArrows: false,
                            threeDots: false,
                            priority: 'high',
                            rename: true,
                            delete: true,
                            recurring: false,
                            dueDate: false,
                            reminders: false
                        }
                    },
                    'test-cycle-2': {
                        id: 'test-cycle-2',
                        title: 'Test Cycle 2',
                        tasks: []
                        // No taskOptionButtons - should use defaults
                    }
                }
            },
            userProgress: {}
        };
    }

    async function test(name, testFn) {
        total.count++;
        try {
            // Reset environment before each test
            localStorage.clear();

            const mockSchemaData = createMockSchemaData();
            localStorage.setItem('miniCycleData', JSON.stringify(mockSchemaData));

            // Wire DI deps with a proper AppState mock for each test
            // (constructor args are ignored — TaskOptionsCustomizer uses di.resolve())
            setTaskOptionsCustomizerDependencies({
                AppState: {
                    isReady: () => true,
                    get: () => JSON.parse(localStorage.getItem('miniCycleData')),
                    update: (fn) => {
                        const data = JSON.parse(localStorage.getItem('miniCycleData'));
                        fn(data);
                        localStorage.setItem('miniCycleData', JSON.stringify(data));
                    }
                },
                appInit: { waitForCore: () => Promise.resolve() },
                showNotification: () => {},
                showConfirmationModal: (opts) => { if (opts.onConfirm) opts.onConfirm(); },
                renderTaskList: () => {},
                updateMoveArrowsVisibility: () => {},
                safeAddEventListener: (el, event, handler) => {
                    el.removeEventListener(event, handler);
                    el.addEventListener(event, handler);
                },
                autoSave: () => {}
            });

            // Reset DOM state
            document.body.className = '';

            // Remove existing modals
            const existingModal = document.getElementById('task-options-customizer-modal');
            if (existingModal) existingModal.remove();

            const result = testFn();
            if (result instanceof Promise) await result;
            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
        }
    }

    // === INITIALIZATION TESTS ===
    resultsDiv.innerHTML += '<h4>🔧 Initialization Tests</h4>';

    await test('creates instance successfully', () => {
        const instance = new TaskOptionsCustomizer();
        if (!instance || typeof instance.showCustomizationModal !== 'function') {
            throw new Error('TaskOptionsCustomizer not properly initialized');
        }
    });

    // NOTE: Test removed - TaskOptionsCustomizer uses module-level _deps with
    // setTaskOptionsCustomizerDependencies() pattern, not instance.deps. The test
    // was checking the wrong property. DI works correctly through the module pattern.

    // NOTE: Test removed - TaskOptionsCustomizer uses module-level _deps pattern,
    // not instance.deps. Window defaults are no longer used in DI-pure architecture.
    // Dependencies should be set via setTaskOptionsCustomizerDependencies() before use.

    // === MODAL CREATION TESTS ===
    resultsDiv.innerHTML += '<h4>🪟 Modal Creation Tests</h4>';

    await test('showCustomizationModal creates modal element', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        if (!modal) {
            throw new Error('Modal not created');
        }
    });

    await test('modal contains all button options', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');

        // Should have 10 options: customize, moveArrows, threeDots, highPriority, rename, delete, recurring, dueDate, reminders, deleteWhenComplete
        if (checkboxes.length !== 10) {
            throw new Error(`Expected 10 checkboxes, got ${checkboxes.length}`);
        }
    });

    await test('modal contains cycle title in subtitle', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const subtitle = modal.querySelector('.modal-subtitle');

        if (!subtitle || !subtitle.textContent.includes('Test Cycle')) {
            throw new Error('Cycle title not in modal subtitle');
        }
    });

    await test('removes existing modal before creating new one', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');
        await instance.showCustomizationModal('test-cycle-1');

        const modals = document.querySelectorAll('#task-options-customizer-modal');
        if (modals.length !== 1) {
            throw new Error('Should only have one modal at a time');
        }
    });

    // === BUTTON CONFIGURATION TESTS ===
    resultsDiv.innerHTML += '<h4>⚙️ Button Configuration Tests</h4>';

    await test('customize button is always disabled', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const customizeCheckbox = modal.querySelector('[data-option="customize"]');

        if (!customizeCheckbox.disabled || !customizeCheckbox.checked) {
            throw new Error('Customize button should be disabled and checked');
        }
    });

    await test('loads current cycle button settings', async () => {
        // Modify mock data in localStorage before creating instance
        const mockData = JSON.parse(localStorage.getItem('miniCycleData'));
        mockData.data.routine['test-cycle-1'].taskOptionButtons.highPriority = false;
        localStorage.setItem('miniCycleData', JSON.stringify(mockData));

        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const highPriorityCheckbox = modal.querySelector('[data-option="highPriority"]');

        if (highPriorityCheckbox.checked) {
            throw new Error('highPriority should be unchecked based on cycle settings');
        }
    });

    await test('uses defaults when cycle has no taskOptionButtons', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-2');

        const modal = document.getElementById('task-options-customizer-modal');
        const customizeCheckbox = modal.querySelector('[data-option="customize"]');

        if (!customizeCheckbox.checked) {
            throw new Error('Should use default (customize=true)');
        }
    });

    // === SAVE FUNCTIONALITY TESTS ===
    resultsDiv.innerHTML += '<h4>💾 Save Functionality Tests</h4>';

    await test('saves customization to cycle', async () => {
        let updateCalled = false;
        const mockData = JSON.parse(localStorage.getItem('miniCycleData'));
        // Override DI with tracking mock
        setTaskOptionsCustomizerDependencies({
            AppState: {
                isReady: () => true,
                get: () => mockData,
                update: (fn) => { fn(mockData); updateCalled = true; }
            }
        });

        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');
        const recurringCheckbox = modal.querySelector('[data-option="recurring"]');
        recurringCheckbox.checked = true;

        instance.saveCustomization('test-cycle-1', checkboxes);

        if (!updateCalled) {
            throw new Error('AppState.update should be called');
        }

        if (!mockData.data.routine['test-cycle-1'].taskOptionButtons.recurring) {
            throw new Error('Recurring option should be saved as true');
        }
    });

    await test('ensures customize button is always enabled after save', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');

        instance.saveCustomization('test-cycle-1', checkboxes);

        const savedData = JSON.parse(localStorage.getItem('miniCycleData'));
        if (!savedData.data.routine['test-cycle-1'].taskOptionButtons.customize) {
            throw new Error('Customize button should always be enabled after save');
        }
    });

    await test('calls renderTaskList after save', async () => {
        let renderCalled = false;
        // Override renderTaskList to track the call
        setTaskOptionsCustomizerDependencies({
            renderTaskList: () => { renderCalled = true; }
        });

        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');

        await instance.saveCustomization('test-cycle-1', checkboxes);
        // Wait for scheduleRefresh debounce (150ms) + refreshAllTaskButtons microtask
        await new Promise(resolve => setTimeout(resolve, 200));

        if (!renderCalled) {
            throw new Error('renderTaskList should be called after save');
        }
    });

    // === MOVE ARROWS SYNCHRONIZATION TESTS ===
    resultsDiv.innerHTML += '<h4>🔄 Move Arrows Synchronization Tests</h4>';

    await test('syncs move arrows with global setting on modal show', async () => {
        // Set global moveArrowsVisible=true in localStorage
        const mockData = JSON.parse(localStorage.getItem('miniCycleData'));
        mockData.ui.moveArrowsVisible = true;
        mockData.data.routine['test-cycle-1'].taskOptionButtons.moveArrows = false;
        localStorage.setItem('miniCycleData', JSON.stringify(mockData));

        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const moveArrowsCheckbox = modal.querySelector('[data-option="moveArrows"]');

        // Should be checked because global setting is true
        if (!moveArrowsCheckbox.checked) {
            throw new Error('moveArrows should sync with global setting (true)');
        }
    });

    await test('syncs global setting when move arrows changed', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');
        const moveArrowsCheckbox = modal.querySelector('[data-option="moveArrows"]');

        // Enable move arrows
        moveArrowsCheckbox.checked = true;

        instance.saveCustomization('test-cycle-1', checkboxes);

        const savedData = JSON.parse(localStorage.getItem('miniCycleData'));
        if (!savedData.ui.moveArrowsVisible) {
            throw new Error('Global moveArrowsVisible should be synced to true');
        }
    });

    await test('calls updateMoveArrowsVisibility when move arrows changed', async () => {
        let updateArrowsCalled = false;
        setTaskOptionsCustomizerDependencies({
            updateMoveArrowsVisibility: () => { updateArrowsCalled = true; }
        });

        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');
        const moveArrowsCheckbox = modal.querySelector('[data-option="moveArrows"]');

        moveArrowsCheckbox.checked = true;

        await instance.saveCustomization('test-cycle-1', checkboxes);

        if (!updateArrowsCalled) {
            throw new Error('updateMoveArrowsVisibility should be called');
        }
    });

    // === BUTTON VISIBILITY TESTS ===
    resultsDiv.innerHTML += '<h4>👁️ Button Visibility Tests</h4>';

    await test('getButtonVisibility returns cycle settings', () => {
        const instance = new TaskOptionsCustomizer();
        const visibility = instance.getButtonVisibility('test-cycle-1');

        if (!visibility.customize || visibility.moveArrows) {
            throw new Error('Should return cycle taskOptionButtons');
        }
    });

    await test('getButtonVisibility returns defaults when no cycle settings', () => {
        const instance = new TaskOptionsCustomizer();
        const visibility = instance.getButtonVisibility('test-cycle-2');

        // Should use defaults
        if (!visibility.customize) {
            throw new Error('Should return DEFAULT_TASK_OPTION_BUTTONS');
        }
    });

    await test('getButtonVisibility handles missing AppState', () => {
        // Override AppState to null
        setTaskOptionsCustomizerDependencies({ AppState: null });

        const instance = new TaskOptionsCustomizer();
        const visibility = instance.getButtonVisibility('test-cycle-1');

        if (!visibility.customize) {
            throw new Error('Should return defaults when AppState missing');
        }
    });

    // === RESET FUNCTIONALITY TESTS ===
    resultsDiv.innerHTML += '<h4>🔄 Reset Functionality Tests</h4>';

    await test('reset button restores defaults', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');

        // Change all checkboxes
        checkboxes.forEach(cb => {
            if (!cb.disabled) cb.checked = false;
        });

        instance.resetToDefaults(checkboxes);

        // Check that defaults are restored
        const highPriorityCheckbox = modal.querySelector('[data-option="highPriority"]');
        if (!highPriorityCheckbox.checked) {
            throw new Error('highPriority should be reset to default (true)');
        }
    });

    await test('Reset to Default puts three dots back to how they started, whatever the device', async () => {
        // Dec 2026, the user's call: a document restored to another device keeps
        // the start it had, rather than whatever this device would pick.
        const { isTouchCapable } = await import(`../modules/utils/deviceDetection.js?v=${window.testCacheBuster || Date.now()}`);
        const instance = new TaskOptionsCustomizer();
        const threeDots = document.createElement('input');
        threeDots.type = 'checkbox';
        threeDots.dataset.option = 'threeDots';
        try {
            for (const atStart of [!isTouchCapable(), isTouchCapable()]) {
                setTaskOptionsCustomizerDependencies({ AppState: { get: () => ({ settings: { threeDotsAtStart: atStart } }) } });
                threeDots.checked = !atStart;
                instance.resetToDefaults([threeDots]);
                if (threeDots.checked !== atStart) throw new Error(`started ${atStart}, Default gave ${threeDots.checked}`);
            }
        } finally {
            setTaskOptionsCustomizerDependencies({ AppState: null });
        }
    });

    await test('Reset to Default sets the three dots by device when the start was never recorded', async () => {
        const { isTouchCapable } = await import(`../modules/utils/deviceDetection.js?v=${window.testCacheBuster || Date.now()}`);
        const instance = new TaskOptionsCustomizer();
        const threeDots = document.createElement('input');
        threeDots.type = 'checkbox';
        threeDots.dataset.option = 'threeDots';
        threeDots.checked = !isTouchCapable();
        instance.resetToDefaults([threeDots]);
        if (threeDots.checked !== isTouchCapable()) {
            throw new Error(`three dots reset to ${threeDots.checked}, device touch-capable is ${isTouchCapable()}`);
        }
    });

    // === MODAL CLOSE TESTS ===
    resultsDiv.innerHTML += '<h4>❌ Modal Close Tests</h4>';

    await test('closeModal closes the dialog', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        // modal.showModal() is called by createModal — modal.open should be true
        if (!modal.open) {
            throw new Error('Modal should be open before closeModal');
        }

        instance.closeModal(modal);

        if (modal.open) {
            throw new Error('Modal should be closed after closeModal');
        }
    });

    await test('cancel event closes modal', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');

        // Simulate cancel event (triggered by ESC on native <dialog>)
        const cancelEvent = new Event('cancel', { cancelable: true });
        modal.dispatchEvent(cancelEvent);

        if (modal.open) {
            throw new Error('Cancel event should close modal');
        }
    });

    // === ERROR HANDLING TESTS ===
    resultsDiv.innerHTML += '<h4>⚠️ Error Handling Tests</h4>';

    await test('handles missing cycle gracefully', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('non-existent-cycle');

        const modal = document.getElementById('task-options-customizer-modal');
        if (modal) {
            throw new Error('Should not create modal for non-existent cycle');
        }
    });

    await test('handles AppState not ready', async () => {
        // Override AppState to return not ready
        setTaskOptionsCustomizerDependencies({
            AppState: {
                isReady: () => false,
                get: () => JSON.parse(localStorage.getItem('miniCycleData')),
                update: () => {}
            }
        });

        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        if (modal) {
            throw new Error('Should not create modal when AppState not ready');
        }
    });

    await test('handles missing renderTaskList gracefully', async () => {
        // Override renderTaskList to null
        setTaskOptionsCustomizerDependencies({ renderTaskList: null });

        const instance = new TaskOptionsCustomizer();
        // Should not throw
        instance.refreshAllTaskButtons();
    });

    // === INTEGRATION TESTS ===
    resultsDiv.innerHTML += '<h4>🔗 Integration Tests</h4>';

    await test('integrates with AppState when available', async () => {
        // DI deps are already set by the test wrapper — just verify it works
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        if (!modal) {
            throw new Error('Should work with DI-injected AppState');
        }
    });

    await test('global function showTaskOptionsCustomizer works', async () => {
        window.AppState = {
            isReady: () => true,
            get: () => JSON.parse(localStorage.getItem('miniCycleData')),
            update: () => {}
        };

        window.taskOptionsCustomizer = new TaskOptionsCustomizer();

        if (typeof window.taskOptionsCustomizer.showCustomizationModal !== 'function') {
            throw new Error('Global instance should have showCustomizationModal method');
        }

        delete window.AppState;
        delete window.taskOptionsCustomizer;
    });

    // === PERFORMANCE TESTS ===
    resultsDiv.innerHTML += '<h4>⚡ Performance Tests</h4>';

    await test('modal creation completes within reasonable time', async () => {
        const instance = new TaskOptionsCustomizer();

        const startTime = performance.now();
        await instance.showCustomizationModal('test-cycle-1');
        const endTime = performance.now();

        const duration = endTime - startTime;

        if (duration > 100) {
            throw new Error(`Modal creation took too long: ${duration.toFixed(2)}ms`);
        }
    });

    await test('save operation completes quickly', async () => {
        const instance = new TaskOptionsCustomizer();
        await instance.showCustomizationModal('test-cycle-1');

        const modal = document.getElementById('task-options-customizer-modal');
        const checkboxes = modal.querySelectorAll('input[type="checkbox"]');

        const startTime = performance.now();
        instance.saveCustomization('test-cycle-1', checkboxes);
        const endTime = performance.now();

        const duration = endTime - startTime;

        if (duration > 50) {
            throw new Error(`Save operation took too long: ${duration.toFixed(2)}ms`);
        }
    });

    // === SUMMARY ===
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += '<div class="result fail">WARNING: Some tests failed</div>';
    }

    // 🔓 RESTORE original localStorage data (only when running individually)
    // Close any customizer dialog a test left open. In the one-page in-app run the
    // suite that follows (NotificationDialogHost) seeds its stack from every
    // dialog[open] in the document, so a dialog left open here made ALL eleven of
    // its reparenting assertions off by one (found Sep 24 2026 with a probe; the
    // per-page CLI runner never sees it because each suite gets a fresh page).
    document.querySelectorAll('dialog[open]').forEach((dialog) => {
        if (dialog.id === 'task-options-customizer-modal' || dialog.classList.contains('task-options-customizer-modal')) {
            try { dialog.close(); } catch { /* already closed */ }
            dialog.remove();
        }
    });

    restoreOriginalData();

    return { passed: passed.count, total: total.count };
}

// Helper function for exception testing
function expect(fn) {
    return {
        not: {
            toThrow: () => {
                try {
                    fn();
                } catch (error) {
                    throw new Error('Expected function not to throw, but it threw: ' + error.message);
                }
            }
        },
        toThrow: () => {
            let threw = false;
            try {
                fn();
            } catch (error) {
                threw = true;
            }
            if (!threw) {
                throw new Error('Expected function to throw, but it did not');
            }
        }
    };
}
