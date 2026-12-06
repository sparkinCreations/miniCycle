/**
 * Shared Test Helpers for miniCycle Browser Tests
 *
 * Provides comprehensive mock setup for Phase 3 DI pattern modules.
 * Import this module first in any test file to get pre-configured mocks.
 *
 * @module tests/testHelpers
 * @version 1.1.0
 */

// =====================================================
// MOCK APPSTATE
// =====================================================

/**
 * Creates a mock AppState that reads/writes to localStorage
 * @param {string} storageKey - localStorage key (default: 'miniCycleData')
 * @returns {Object} Mock AppState with isReady, update, get methods
 */
export function createMockAppState(storageKey = 'miniCycleData') {
    return {
        isReady: () => true,

        update: async (updater, replace = false) => {
            const data = JSON.parse(localStorage.getItem(storageKey) || '{}');
            if (typeof updater === 'function') {
                updater(data);
            } else if (replace) {
                Object.assign(data, updater);
            }
            // Update metadata.lastModified like the real AppState does
            if (data.metadata) {
                data.metadata.lastModified = Date.now();
            }
            localStorage.setItem(storageKey, JSON.stringify(data));
            return data;
        },

        get: () => JSON.parse(localStorage.getItem(storageKey) || '{}'),

        // Additional methods that some modules expect
        subscribe: (callback) => {
            // Return unsubscribe function
            return () => {};
        },

        getState: () => JSON.parse(localStorage.getItem(storageKey) || '{}')
    };
}

// =====================================================
// MOCK APPINIT
// =====================================================

/**
 * Sets up appInit so waitForCore() resolves immediately
 * Must be called before importing modules that use appInit
 */
export async function setupAppInit() {
    try {
        const { appInit } = await import('../modules/core/appInit.js');

        // Mark core as ready
        appInit.coreReady = true;

        // Resolve any pending waitForCore() calls
        if (appInit._coreResolve) {
            appInit._coreResolve();
        }

        // Set a resolved promise for any future calls
        appInit._corePromise = Promise.resolve();

        console.log('✅ [TestHelpers] appInit marked as ready');
        return appInit;
    } catch (e) {
        console.warn('⚠️ [TestHelpers] Could not set up appInit:', e);
        return null;
    }
}

// =====================================================
// MOCK UTILITIES
// =====================================================

/**
 * Creates a mock showNotification function that logs calls
 * @param {boolean} log - Whether to console.log notifications (default: false)
 * @returns {Function} Mock notification function
 */
export function createMockNotification(log = false) {
    const calls = [];
    const mockFn = (message, type = 'info', duration = 3000) => {
        calls.push({ message, type, duration, timestamp: Date.now() });
        if (log) {
            console.log(`[Mock Notification] ${type}: ${message}`);
        }
    };
    mockFn.getCalls = () => calls;
    mockFn.clear = () => { calls.length = 0; };
    return mockFn;
}

/**
 * Mock for GlobalUtils.normalizeText / sanitizeInput.
 *
 * FAITHFUL by design: trim + clamp only, exactly like normalizeText — which
 * has never escaped or stripped HTML (escaping happens at the render sink).
 * There is deliberately NO stripping option: production has no stripping
 * sanitizer to mimic, an over-capable mock makes XSS assertions pass that
 * would fail in production (TEST_SUITE_AUDIT Round 2, finding 2), and a
 * single-pass tag-strip regex is itself bypassable (CodeQL
 * js/incomplete-multi-character-sanitization — flagged on PR #16). If a
 * genuine stripping sanitizer ever exists in production, mock THAT function
 * specifically rather than re-adding an option here.
 *
 * @returns {Function} Mock sanitize function
 */
export function createMockSanitizeInput() {
    return (input, maxLength = 100) => {
        if (typeof input !== 'string') return '';
        return input.trim().substring(0, maxLength);
    };
}

/**
 * Creates a mock hideMainMenu function
 * @returns {Function} Mock function
 */
export function createMockHideMainMenu() {
    return () => {};
}

/**
 * Creates a mock generateId function
 * @returns {Function} Mock function that generates unique IDs
 */
export function createMockGenerateId() {
    let counter = 0;
    return () => `test-id-${++counter}-${Date.now()}`;
}

// =====================================================
// LOCALSTORAGE HELPERS
// =====================================================

/**
 * Creates default mock data for localStorage (Schema 2.5 format)
 * @param {Object} overrides - Properties to override in the default data
 * @returns {Object} Mock data object
 */
export function createMockData(overrides = {}) {
    const defaults = {
        metadata: {
            version: "2.5",
            lastModified: Date.now(),
            schemaVersion: "2.6",
            totalRoutinesCreated: 1
        },
        settings: {
            theme: 'default',
            darkMode: false,
            unlockedThemes: [],
            soundEnabled: true,
            notifications: true,
        },
        data: { routine: {
                'cycle-main': {
                    id: 'cycle-main',
                    name: 'Main Cycle',
                    title: 'Main Cycle',
                    tasks: [],
                    cycleCount: 0,
                    autoReset: true,
                    deleteCheckedTasks: false,
                    recurringTemplates: {},
                    createdAt: Date.now()
                }
            }
        },
        appState: {
            activeRoutineId: 'cycle-main',
            currentMode: 'auto-cycle'
        },
        userProgress: {
            cyclesCompleted: 0,
            totalTasksCompleted: 0
        },
        ui: {
            moveArrowsVisible: false
        },
        reminders: {
            enabled: false
        }
    };

    return deepMerge(defaults, overrides);
}

/**
 * Sets up localStorage with mock data
 * @param {Object} data - Data to store (uses createMockData defaults if not provided)
 * @param {string} key - localStorage key (default: 'miniCycleData')
 */
export function setupLocalStorage(data = null, key = 'miniCycleData') {
    const mockData = data || createMockData();
    localStorage.setItem(key, JSON.stringify(mockData));
    return mockData;
}

/**
 * Clears test-related localStorage keys
 */
export function clearTestStorage() {
    localStorage.removeItem('miniCycleData');
    localStorage.removeItem('miniCycleForceFullVersion');
}

// =====================================================
// DEPENDENCY INJECTION HELPERS
// =====================================================

/**
 * Creates a mock updateCycleData function
 * @returns {Function} Mock function that applies updates to localStorage
 */
export function createMockUpdateCycleData() {
    return (cycleId, updateFn, shouldSave = true) => {
        const data = JSON.parse(localStorage.getItem('miniCycleData') || '{}');
        const cycle = data.data?.routine?.[cycleId];
        if (cycle && typeof updateFn === 'function') {
            updateFn(cycle);
            if (shouldSave) {
                localStorage.setItem('miniCycleData', JSON.stringify(data));
            }
        }
        return true;
    };
}

/**
 * Creates a complete set of common dependencies for DI
 * @param {Object} overrides - Specific dependencies to override
 * @returns {Object} Dependencies object
 */
export function createCommonDependencies(overrides = {}) {
    const mockAppState = createMockAppState();

    // Mock safeAddEventListener that properly adds event listeners
    const mockSafeAddEventListener = (element, event, handler, options) => {
        if (element && typeof element.addEventListener === 'function') {
            element.addEventListener(event, handler, options);
        }
    };

    // Mock safeAddEventListenerById that finds element by ID first
    const mockSafeAddEventListenerById = (id, event, handler, options) => {
        const element = document.getElementById(id);
        if (element) {
            element.addEventListener(event, handler, options);
        }
    };

    return {
        AppState: mockAppState,
        getAppState: () => mockAppState,
        showNotification: createMockNotification(),
        hideMainMenu: createMockHideMainMenu(),
        sanitizeInput: createMockSanitizeInput(),
        generateId: createMockGenerateId(),
        updateCycleData: createMockUpdateCycleData(),
        getElementById: (id) => document.getElementById(id),
        querySelector: (sel) => document.querySelector(sel),
        querySelectorAll: (sel) => document.querySelectorAll(sel),
        safeAddEventListener: mockSafeAddEventListener,
        safeAddEventListenerById: mockSafeAddEventListenerById,
        ...overrides
    };
}

/**
 * Sets up all common window globals for tests that need them
 * @param {Object} deps - Dependencies to expose (uses createCommonDependencies if not provided)
 */
export function setupWindowGlobals(deps = null) {
    const dependencies = deps || createCommonDependencies();

    if (dependencies.AppState) {
        window.AppState = dependencies.AppState;
    }
    if (dependencies.showNotification) {
        window.showNotification = dependencies.showNotification;
    }
    if (dependencies.sanitizeInput) {
        window.sanitizeInput = dependencies.sanitizeInput;
    }
    if (dependencies.generateId) {
        window.generateId = dependencies.generateId;
    }

    return dependencies;
}

/**
 * Cleans up window globals after tests
 */
export function cleanupWindowGlobals() {
    delete window.AppState;
    delete window.showNotification;
    delete window.sanitizeInput;
    delete window.generateId;
}

// =====================================================
// COMPREHENSIVE SETUP
// =====================================================

/**
 * Complete test environment setup - call at start of each test file
 * Sets up appInit, localStorage, and window globals
 * @param {Object} options - Configuration options
 * @returns {Object} Object containing all mocks and helpers
 */
export async function setupTestEnvironment(options = {}) {
    const {
        mockData = null,
        setupGlobals = true,
        dependencies = {}
    } = options;

    // Setup appInit first (must happen before module imports)
    const appInit = await setupAppInit();

    // Setup localStorage with mock data
    const data = setupLocalStorage(mockData);

    // Create dependencies
    const deps = createCommonDependencies(dependencies);

    // Optionally setup window globals
    if (setupGlobals) {
        setupWindowGlobals(deps);
    }

    return {
        appInit,
        data,
        deps,
        // Expose helper references
        AppState: deps.AppState,
        showNotification: deps.showNotification,
        sanitizeInput: deps.sanitizeInput,
        generateId: deps.generateId,
        // Cleanup function
        cleanup: () => {
            if (setupGlobals) {
                cleanupWindowGlobals();
            }
            clearTestStorage();
        }
    };
}

// =====================================================
// TEST RUNNER HELPERS
// =====================================================

/**
 * Creates a test function with automatic localStorage protection
 * @param {HTMLElement} resultsDiv - Element to append results to
 * @param {Object} passed - Object with count property for passed tests
 * @param {Object} total - Object with count property for total tests
 * @returns {Function} Test wrapper function
 */
export function createProtectedTest(resultsDiv, passed, total) {
    return async function test(name, testFn) {
        total.count++;

        // 🔒 SAVE REAL APP DATA before test runs
        const savedRealData = {};
        const protectedKeys = ['miniCycleData', 'miniCycleForceFullVersion', 'miniCycleMoveArrows'];
        protectedKeys.forEach(key => {
            const value = localStorage.getItem(key);
            if (value !== null) savedRealData[key] = value;
        });

        // 🔒 ALSO save backup keys (used by test suite for interrupted test recovery)
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('__miniCycle_')) {
                savedRealData[key] = localStorage.getItem(key);
            }
        }

        try {
            // Run test (handle both sync and async)
            const result = testFn();
            if (result instanceof Promise) {
                await result;
            }

            resultsDiv.innerHTML += `<div class="result pass">✅ ${name}</div>`;
            passed.count++;
        } catch (error) {
            resultsDiv.innerHTML += `<div class="result fail">❌ ${name}: ${error.message}</div>`;
            console.error(`Test failed: ${name}`, error);
        } finally {
            // 🔒 RESTORE REAL APP DATA (runs even if test crashes)
            localStorage.clear();
            Object.keys(savedRealData).forEach(key => {
                localStorage.setItem(key, savedRealData[key]);
            });
        }
    };
}

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Deep merge two objects
 */
function deepMerge(target, source) {
    const output = Object.assign({}, target);

    if (isObject(target) && isObject(source)) {
        Object.keys(source).forEach(key => {
            if (isObject(source[key])) {
                if (!(key in target)) {
                    Object.assign(output, { [key]: source[key] });
                } else {
                    output[key] = deepMerge(target[key], source[key]);
                }
            } else {
                Object.assign(output, { [key]: source[key] });
            }
        });
    }

    return output;
}

function isObject(item) {
    return item && typeof item === 'object' && !Array.isArray(item);
}

/**
 * Wait for a specified time
 * @param {number} ms - Milliseconds to wait
 */
export function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Wait for async operations to settle (useful after triggering async saves)
 */
export async function waitForAsyncOperations(ms = 100) {
    await wait(ms);
}

/**
 * Jest-style expect helper for exception testing
 * @param {Function} fn - Function to test
 * @returns {Object} Object with toThrow and not.toThrow methods
 */
export function expect(fn) {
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

console.log('✅ [TestHelpers] Module loaded - comprehensive mock setup available');

// =====================================================
// ORIGINAL HELPERS (preserved for backwards compatibility)
// =====================================================

/**
 * Save all localStorage data
 */
export function saveLocalStorage() {
    const saved = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        saved[key] = localStorage.getItem(key);
    }
    return saved;
}

/**
 * Restore localStorage from saved data
 */
export function restoreLocalStorage(saved) {
    localStorage.clear();
    Object.keys(saved).forEach(key => {
        localStorage.setItem(key, saved[key]);
    });
}

// =====================================================
// CHROME EXTENSION SHELL
// =====================================================

/**
 * Stand in for the Chrome extension shell: the parts of `chrome` that
 * modules/platform/extensionBridge.js uses (runtime.id, permissions, alarms,
 * storage.local). Real Chrome is driven by `npm run test:extension`; this is
 * for the unit tests, which run on an ordinary page.
 *
 * @param {Object} [opts]
 * @param {boolean} [opts.granted=true] - whether the extension holds "notifications"
 * @returns {{alarms: Map<string, number>, store: Object, setGranted: function(boolean): void, restore: function(): void}}
 *   alarms maps each alarm name to its moment (epoch ms); store is what
 *   chrome.storage.local holds; restore() puts the page's own `chrome` back
 */
export function installFakeExtension({ granted = true } = {}) {
    const alarms = new Map();
    const store = {};
    let holds = granted;
    const had = Object.prototype.hasOwnProperty.call(globalThis, 'chrome');
    const original = globalThis.chrome;
    globalThis.chrome = {
        runtime: { id: 'test-extension-id' },
        permissions: {
            contains: async () => holds,
            request: async () => holds
        },
        alarms: {
            create: async (name, info) => { alarms.set(name, info.when); },
            getAll: async () => Array.from(alarms, ([name, scheduledTime]) => ({ name, scheduledTime })),
            clear: async (name) => alarms.delete(name)
        },
        storage: {
            local: {
                set: async (items) => { Object.assign(store, JSON.parse(JSON.stringify(items))); },
                get: async (key) => (Object.prototype.hasOwnProperty.call(store, key) ? { [key]: store[key] } : {}),
                remove: async (key) => { delete store[key]; }
            }
        }
    };
    return {
        alarms,
        store,
        setGranted: (value) => { holds = value === true; },
        restore: () => {
            if (had) globalThis.chrome = original; else delete globalThis.chrome;
        }
    };
}
