/**
 * Testing Modal Debug - Debug reports, browser info, and service worker
 *
 * Provides debugging utilities, browser information display, and
 * service worker testing functionality.
 *
 * @module testing-modal-debug
 */

import { UI_TIMEOUTS, SCHEMA, APP_VERSION } from '../core/constants.js';
import { getLocalStorageUsedBytes, formatBytes } from '../utils/storageUtils.js';
import { getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import {
    getDeps,
    showNotification,
    appendToTestResults,
    safeAddEventListenerById
} from './testing-modal-core.js';
import { getLabel } from '../labels/labelResolver.js';

// ==========================================
// BUTTON SETUP
// ==========================================

/**
 * Setup debug tab button event listeners
 */
export function setupDebugButtons() {
    safeAddEventListenerById("generate-debug-report", "click", () => {
        generateDebugReport();
    });

    safeAddEventListenerById("show-browser-info", "click", () => {
        showBrowserInfo();
    });

    // Service worker buttons
    safeAddEventListenerById("show-service-worker-info", "click", () => {
        showServiceWorkerInfo();
    });

    safeAddEventListenerById("test-service-worker-update", "click", () => {
        testServiceWorkerUpdate();
    });
}

/**
 * Setup console capture button event listeners
 */
export function setupConsoleCaptureButtons() {
    const deps = getDeps();

    // Route console-capture report output into the testing modal's results pane.
    // Without this, Show All Captured Logs / Show Migration Errors appended into
    // a dep that was resolvable nowhere and produced no output (drift-review C-24).
    if (deps.consoleCapture && typeof deps.consoleCapture.setTestResultsAppender === 'function') {
        deps.consoleCapture.setTestResultsAppender(appendToTestResults);
    }

    safeAddEventListenerById("enable-auto-capture", "click", () => {
        deps.safeLocalStorageSet("miniCycle_enableAutoConsoleCapture", "true");
        const cc = deps.consoleCapture;
        if (cc && typeof cc.startAutoConsoleCapture === 'function') {
            cc.startAutoConsoleCapture();
        }
        appendToTestResults(`${getLabel('diagDebug.autoCaptureEnabled')}\n\n`);
        showNotification(getLabel('notify.debugAutoCaptureEnabled'), "success", UI_TIMEOUTS.NOTIFICATION_LONG);
    });

    safeAddEventListenerById("show-all-console-logs", "click", () => {
        const cc = deps.consoleCapture;
        if (cc && typeof cc.showAllCapturedLogs === 'function') {
            cc.showAllCapturedLogs();
        } else {
            appendToTestResults(`${getLabel('diagDebug.captureUnavailable')}\n\n`);
        }
    });

    safeAddEventListenerById("show-migration-errors", "click", () => {
        const cc = deps.consoleCapture;
        if (cc && typeof cc.showMigrationErrorsOnly === 'function') {
            cc.showMigrationErrorsOnly();
        } else {
            appendToTestResults(`${getLabel('diagDebug.migrationErrorsUnavailable')}\n\n`);
        }
    });

    safeAddEventListenerById("clear-all-console-logs", "click", () => {
        const cc = deps.consoleCapture;
        if (cc && typeof cc.clearAllConsoleLogs === 'function') {
            cc.clearAllConsoleLogs();
        } else {
            appendToTestResults(`${getLabel('diagDebug.clearUnavailable')}\n\n`);
        }
    });

    safeAddEventListenerById("stop-console-capture", "click", () => {
        localStorage.removeItem("miniCycle_enableAutoConsoleCapture");
        const cc = deps.consoleCapture;
        if (cc && typeof cc.stopConsoleCapture === 'function') {
            cc.stopConsoleCapture();
        }
        appendToTestResults(`${getLabel('diagDebug.autoCaptureDisabled')}\n\n`);
        showNotification(getLabel('notify.debugAutoCaptureDisabled'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
    });
}

// ==========================================
// DEBUG FUNCTIONS
// ==========================================

/**
 * Generate comprehensive debug report
 */
export function generateDebugReport() {
    const deps = getDeps();
    appendToTestResults(`${getLabel('diagDebug.generatingReport')}\n`);

    // Built at once. It used to sit behind a 2-second timer that waited on
    // nothing — every value below is read synchronously.
    {
        const state = deps.AppState.get();
        if (!state) {
            appendToTestResults(`${getLabel('diagDebug.noStateData')}\n\n`);
            return;
        }

        const { data, metadata } = state;
        const cycles = data.routine || {};
        const activeRoutineId = getActiveRoutineId(state);

        const report = {
            timestamp: new Date().toISOString(),
            appInfo: {
                // The build's version. metadata has no `version` field, so this
                // read "unknown" on every report.
                version: APP_VERSION,
                schemaVersion: metadata?.schemaVersion || SCHEMA.CURRENT,
                name: "miniCycle",
                developer: "Sparkin Creations"
            },
            systemInfo: {
                userAgent: navigator.userAgent,
                viewport: `${window.innerWidth}x${window.innerHeight}`,
                memory: performance.memory?.usedJSHeapSize ?
                    `${(performance.memory.usedJSHeapSize / 1024 / 1024).toFixed(2)} MB` : "N/A",
                cookiesEnabled: navigator.cookieEnabled,
                language: navigator.language
            },
            dataInfo: {
                totalRoutines: Object.keys(cycles).length,
                // Was data.activeCycle, a 2.5 field that no longer exists: the
                // key was undefined and JSON.stringify dropped it silently.
                activeRoutineId: activeRoutineId ?? null,
                activeRoutine: getRoutine(state, activeRoutineId)?.title ?? null,
                totalTasks: Object.values(cycles).reduce((sum, c) => sum + (c.tasks?.length || 0), 0),
                // The same meter as the switcher's storage bar (storageUtils),
                // not the character count of JSON.stringify(localStorage).
                storageUsed: formatBytes(getLocalStorageUsedBytes())
            }
        };

        // Uppercase is the heading's formatting; the test reader finds "=== DEBUG REPORT ===".
        appendToTestResults(`\n=== ${getLabel('diagDebug.reportHeading').toUpperCase()} ===\n`);
        appendToTestResults(JSON.stringify(report, null, 2));
        appendToTestResults("\n====================\n\n");

        showNotification(getLabel('notify.debugReportGenerated'), "success", UI_TIMEOUTS.NOTIFICATION_LONG);
    }
}

/**
 * Display browser information
 */
export function showBrowserInfo() {
    appendToTestResults(`${getLabel('diagDebug.browserInfoHeading')}\n`);
    appendToTestResults(`- ${getLabel('diagDebug.userAgent', { vars: { value: navigator.userAgent } })}\n`);
    appendToTestResults(`- ${getLabel('diagDebug.platform', { vars: { value: navigator.platform } })}\n`);
    appendToTestResults(`- ${getLabel('diagDebug.language', { vars: { value: navigator.language } })}\n`);
    appendToTestResults(`- ${getLabel('diagDebug.cookiesEnabled', { vars: { value: navigator.cookieEnabled } })}\n`);
    appendToTestResults(`- ${getLabel('diagDebug.online', { vars: { value: navigator.onLine } })}\n`);
    appendToTestResults(`- ${getLabel('diagDebug.viewport', { vars: { width: window.innerWidth, height: window.innerHeight } })}\n`);
    appendToTestResults(`- ${getLabel('diagDebug.screen', { vars: { width: screen.width, height: screen.height } })}\n\n`);

    showNotification(getLabel('notify.debugBrowserInfo'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
}

// ==========================================
// SERVICE WORKER FUNCTIONS
// ==========================================

/**
 * Display service worker information
 */
export function showServiceWorkerInfo() {
    appendToTestResults(`${getLabel('diagDebug.swInfoHeading')}\n`);
    const yesNo = (flag) => getLabel(flag ? 'diagDebug.yes' : 'diagDebug.no');

    getServiceWorkerInfo().then(info => {
        appendToTestResults(`- ${getLabel('diagDebug.swSupported', { vars: { value: yesNo(info.supported) } })}\n`);
        appendToTestResults(`- ${getLabel('diagDebug.swRegistered', { vars: { value: yesNo(info.registered) } })}\n`);

        if (info.registered) {
            appendToTestResults(`- ${getLabel('diagDebug.swScope', { vars: { scope: info.scope } })}\n`);
            appendToTestResults(`- ${getLabel('diagDebug.swState', { vars: { state: info.state } })}\n`);
            appendToTestResults(`- ${getLabel('diagDebug.swVersion', { vars: { version: info.version } })}\n`);
            appendToTestResults(`- ${getLabel('diagDebug.swUpdateAvailable', { vars: { value: yesNo(info.updateAvailable) } })}\n`);
            appendToTestResults(`- ${getLabel('diagDebug.swScriptUrl', { vars: { url: info.scriptURL } })}\n`);
        }

        if (info.error) {
            appendToTestResults(`- ${getLabel('diagDebug.swError', { vars: { error: info.error } })}\n`);
        }

        appendToTestResults("\n");
        showNotification(getLabel('notify.debugSwInfo'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
    });
}

/**
 * Test service worker update functionality
 */
export function testServiceWorkerUpdate() {
    appendToTestResults(`${getLabel('diagDebug.swTestingUpdate')}\n`);
    showNotification(getLabel('notify.debugSwTesting'), "info", UI_TIMEOUTS.NOTIFICATION_LONG);

    if (!('serviceWorker' in navigator)) {
        appendToTestResults(`${getLabel('diagDebug.swNotSupported')}\n\n`);
        showNotification(getLabel('notify.debugSwNotSupported'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        return;
    }

    navigator.serviceWorker.getRegistration().then(registration => {
        if (!registration) {
            appendToTestResults(`${getLabel('diagDebug.swNotRegistered')}\n`);
            appendToTestResults(`${getLabel('diagDebug.swRefreshToRegister')}\n\n`);
            showNotification(getLabel('notify.debugSwNotFound'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
            return;
        }

        appendToTestResults(`${getLabel('diagDebug.swFound', { vars: { scope: registration.scope } })}\n`);
        appendToTestResults(`- ${getLabel('diagDebug.swState', { vars: { state: registration.active?.state || getLabel('diagDebug.unknown') } })}\n`);

        if (registration.waiting) {
            appendToTestResults(`${getLabel('diagDebug.swActivatingUpdate')}\n`);

            registration.waiting.postMessage({ type: 'SKIP_WAITING' });

            registration.addEventListener('updatefound', () => {
                appendToTestResults(`${getLabel('diagDebug.swInstalling')}\n`);
            });

            setTimeout(() => {
                appendToTestResults(`${getLabel('diagDebug.swUpdateStarted')}\n`);
                appendToTestResults(`${getLabel('diagDebug.swRefreshToFinish')}\n\n`);
                showNotification(getLabel('notify.debugSwTestComplete'), "success", UI_TIMEOUTS.NOTIFICATION_SHORT);
            }, 1000);

        } else {
            appendToTestResults(`${getLabel('diagDebug.swCheckingUpdates')}\n`);

            registration.update().then(() => {
                appendToTestResults(`${getLabel('diagDebug.swCheckDone')}\n`);

                setTimeout(() => {
                    navigator.serviceWorker.getRegistration().then(updatedReg => {
                        if (updatedReg && updatedReg.waiting) {
                            appendToTestResults(`${getLabel('diagDebug.swNewVersionInstalled')}\n`);
                            appendToTestResults(`${getLabel('diagDebug.swActivatesOnRefresh')}\n`);
                            showNotification(getLabel('notify.debugSwUpdateAvailable'), "success", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
                        } else {
                            appendToTestResults(`${getLabel('diagDebug.swUpToDate')}\n`);
                            showNotification(getLabel('notify.debugSwUpToDate'), "info", UI_TIMEOUTS.NOTIFICATION_LONG);
                        }
                        appendToTestResults("\n");
                    });
                }, 2000);

            }).catch(error => {
                appendToTestResults(`${getLabel('diagDebug.swCheckFailed', { vars: { error: error.message } })}\n\n`);
                showNotification(getLabel('notify.debugSwCheckFailed'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
            });
        }

    }).catch(error => {
        appendToTestResults(`${getLabel('diagDebug.swAccessError', { vars: { error: error.message } })}\n\n`);
        showNotification(getLabel('notify.debugSwAccessError'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
    });
}

/**
 * Get service worker information
 * @returns {Promise<Object>} Service worker info object
 */
export function getServiceWorkerInfo() {
    return new Promise((resolve) => {
        const info = {
            supported: 'serviceWorker' in navigator,
            registered: false,
            state: null,
            scope: null,
            version: null,
            scriptURL: null,
            updateAvailable: false,
            error: null
        };

        if (!info.supported) {
            resolve(info);
            return;
        }

        navigator.serviceWorker.getRegistration()
            .then(registration => {
                if (registration) {
                    info.registered = true;
                    info.state = registration.active?.state || 'unknown';
                    info.scope = registration.scope;
                    info.scriptURL = registration.active?.scriptURL || 'unknown';
                    info.updateAvailable = !!registration.waiting;

                    if (registration.active && info.scriptURL) {
                        const versionMatch = info.scriptURL.match(/[?&]v=([^&]+)/);
                        info.version = versionMatch ? versionMatch[1] : 'active';
                    }
                }
                resolve(info);
            })
            .catch(error => {
                info.error = error.message;
                resolve(info);
            });
    });
}

