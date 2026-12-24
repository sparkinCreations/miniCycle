/**
 * ==========================================
 * 🎯 CONSOLE CAPTURE MODULE FOR MIGRATIONS (DI-Pure)
 * ==========================================
 *
 * Provides enhanced console logging and capture functionality
 * specifically designed for debugging migration processes.
 *
 * Note: localStorage, sessionStorage are browser APIs, not dependencies.
 *
 * @module consoleCapture
 */

import { STORAGE_KEYS, UI_TIMEOUTS, LIMITS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createDIModule, optional } from '../core/diBase.js';

const di = createDIModule('ConsoleCapture', {
    showNotification: optional(null),
    appendToTestResults: optional(null)
});

/**
 * Set dependencies for ConsoleCapture (e.g., showNotification)
 * @param {Object} dependencies - Dependencies to inject
 * @returns {void}
 */
export const setConsoleCaptureDependencies = di.setDependencies;

/**
 * Captures and buffers console output for debugging and migration error review
 */
export class MiniCycleConsoleCapture {
    constructor() {
        this.consoleLogBuffer = [];
        this.originalConsole = {};
        this.consoleCapturing = false;
        this.autoStarted = false;
        this.captureInterval = null;

        // Dependency injection - resolves from DI container with instance fallback
        Object.defineProperty(this, 'deps', {
            get: () => {
                const resolved = di.resolve();
                return {
                    showNotification: resolved.showNotification || this.fallbackNotification.bind(this),
                    appendToTestResults: resolved.appendToTestResults
                };
            }
        });

        // Auto-start if conditions are met
        if (this.shouldAutoStartConsoleCapture()) {
            this.startAutoConsoleCapture();
        }
    }

    /**
     * Fallback notification (console only)
     */
    fallbackNotification(message, type = 'info', duration = 3000) {
        // Use original console to avoid recursion
        if (this.originalConsole.log) {
            this.originalConsole.log(`[ConsoleCapture] ${type.toUpperCase()}: ${message}`);
        }
    }

    // Check if we should auto-start console capture
    shouldAutoStartConsoleCapture() {
        // Auto-start only when capture is explicitly enabled (testing mode). It used
        // to also start for pre-2.5 data awaiting migration and for the migration's
        // fallback mode; both went with that migration (retired Sep 2026), and a
        // leftover legacy key must not be read at all.
        return localStorage.getItem(STORAGE_KEYS.CONSOLE_CAPTURE_ENABLED) === "true";
    }

    // Enhanced console capture that works across page refreshes
    startAutoConsoleCapture() {
        if (this.consoleCapturing || this.autoStarted) return;
        
        this.autoStarted = true;
        this.consoleCapturing = true;
        this.consoleLogBuffer = [];
        
        // Load any existing buffer from previous sessions
        try {
            const storedBuffer = localStorage.getItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER);
            if (storedBuffer) {
                const storedLogs = JSON.parse(storedBuffer);
                this.consoleLogBuffer = Array.isArray(storedLogs) ? storedLogs : [];
            }
        } catch (e) {
            console.warn("⚠️ Could not restore previous console buffer");
        }
        
        // Store original console methods
        this.originalConsole = {
            log: console.log,
            error: console.error,
            warn: console.warn,
            info: console.info,
            debug: console.debug,
            table: console.table
        };
        
        // Enhanced console override with better formatting and filtering
        console.log = (...args) => {
            const timestamp = new Date().toLocaleTimeString();
            const message = this.formatConsoleArgs(args);
            const logEntry = `[${timestamp}] 📝 LOG: ${message}`;
            
            this.consoleLogBuffer.push(logEntry);
            this.keepBufferManageable();
            this.originalConsole.log.apply(console, args);
        };
        
        console.error = (...args) => {
            const timestamp = new Date().toLocaleTimeString();
            const message = this.formatConsoleArgs(args);
            const logEntry = `[${timestamp}] ❌ ERROR: ${message}`;
            
            this.consoleLogBuffer.push(logEntry);
            this.keepBufferManageable();
            this.originalConsole.error.apply(console, args);
        };
        
        console.warn = (...args) => {
            const timestamp = new Date().toLocaleTimeString();
            const message = this.formatConsoleArgs(args);
            const logEntry = `[${timestamp}] ⚠️ WARN: ${message}`;
            
            this.consoleLogBuffer.push(logEntry);
            this.keepBufferManageable();
            this.originalConsole.warn.apply(console, args);
        };
        
        console.info = (...args) => {
            const timestamp = new Date().toLocaleTimeString();
            const message = this.formatConsoleArgs(args);
            const logEntry = `[${timestamp}] ℹ️ INFO: ${message}`;
            
            this.consoleLogBuffer.push(logEntry);
            this.keepBufferManageable();
            this.originalConsole.info.apply(console, args);
        };
        
        console.table = (...args) => {
            const timestamp = new Date().toLocaleTimeString();
            const message = this.formatConsoleArgs(args);
            const logEntry = `[${timestamp}] 📊 TABLE: ${message}`;
            
            this.consoleLogBuffer.push(logEntry);
            this.keepBufferManageable();
            this.originalConsole.table.apply(console, args);
        };
        
        
        // Store captured logs in localStorage periodically
        this.captureInterval = setInterval(() => {
            if (this.consoleLogBuffer.length > 0) {
                this.saveBufferToStorage();
            }
        }, 2000);
    }

    // Keep buffer size manageable (caps at LIMITS.CONSOLE_BUFFER_MAX)
    keepBufferManageable() {
        if (this.consoleLogBuffer.length > LIMITS.CONSOLE_BUFFER_MAX) {
            this.consoleLogBuffer = this.consoleLogBuffer.slice(-LIMITS.CONSOLE_BUFFER_MAX);
        }
    }

    // Save buffer to storage with error handling
    saveBufferToStorage() {
        try {
            localStorage.setItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER, JSON.stringify(this.consoleLogBuffer));
        } catch (e) {
            // Storage might be full, trim down to LIMITS.CONSOLE_BUFFER_TRIM_TARGET
            if (this.consoleLogBuffer.length > LIMITS.CONSOLE_BUFFER_TRIM_TARGET) {
                this.consoleLogBuffer = this.consoleLogBuffer.slice(-LIMITS.CONSOLE_BUFFER_TRIM_TARGET);
                try {
                    localStorage.setItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER, JSON.stringify(this.consoleLogBuffer));
                } catch (e2) {
                    console.warn("⚠️ Unable to save console buffer to localStorage");
                }
            }
        }
    }

    // Helper function to format console arguments
    formatConsoleArgs(args) {
        return args.map(arg => {
            if (typeof arg === 'object') {
                try {
                    if (arg === null) return 'null';
                    if (arg === undefined) return 'undefined';
                    if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
                    if (Array.isArray(arg)) return `[${arg.length} items]: ${JSON.stringify(arg).substring(0, 100)}${arg.length > 3 ? '...' : ''}`;
                    
                    const str = JSON.stringify(arg, null, 2);
                    return str.length > 200 ? str.substring(0, 200) + '...' : str;
                } catch (e) {
                    return '[Object - could not stringify]';
                }
            }
            return String(arg);
        }).join(' ');
    }

    // Enhanced stop function
    stopConsoleCapture() {
        if (!this.consoleCapturing) return;
        
        // Restore original console methods
        console.log = this.originalConsole.log;
        console.error = this.originalConsole.error;
        console.warn = this.originalConsole.warn;
        console.info = this.originalConsole.info;
        console.debug = this.originalConsole.debug;
        console.table = this.originalConsole.table;
        
        // Clear interval
        if (this.captureInterval) {
            clearInterval(this.captureInterval);
            this.captureInterval = null;
        }
        
        this.consoleCapturing = false;
        this.autoStarted = false;
        
        // Clear the stored buffer
        localStorage.removeItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER);
        
    }

    // Enhanced log display with better filtering and search
    showAllCapturedLogs() {
        const allLogs = [...this.consoleLogBuffer];
        
        // Also try to get any stored logs from localStorage
        const storedBuffer = localStorage.getItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER);
        if (storedBuffer) {
            try {
                const storedLogs = JSON.parse(storedBuffer);
                storedLogs.forEach(log => {
                    if (!allLogs.some(existingLog => existingLog === log)) {
                        allLogs.push(log);
                    }
                });
            } catch (e) {
                console.warn("Could not parse stored console buffer");
            }
        }
        
        if (!allLogs.length) {
            this.appendToTestResults(`📭 ${getLabel('diagDebug.noLogsCaptured')}\n\n`);
            return;
        }
        
        // Sort by timestamp
        allLogs.sort((a, b) => {
            const timeA = a.match(/\[(.*?)\]/)?.[1] || '';
            const timeB = b.match(/\[(.*?)\]/)?.[1] || '';
            return timeA.localeCompare(timeB);
        });
        
        // allLogs is non-empty here (the empty case returned above).
        const unknown = getLabel('diagDebug.unknown');
        const firstTime = allLogs[0].match(/\[(.*?)\]/)?.[1] || unknown;
        const lastTime = allLogs[allLogs.length - 1].match(/\[(.*?)\]/)?.[1] || unknown;
        this.appendToTestResults(`📊 ${getLabel('diagDebug.allLogsHeading').toUpperCase()}:\n`);
        this.appendToTestResults("==========================================\n");
        this.appendToTestResults(`📅 ${getLabel('diagDebug.capturePeriod', { vars: { start: firstTime, end: lastTime } })}\n`);
        this.appendToTestResults(`🔢 ${getLabel('diagDebug.totalMessages', { vars: { count: allLogs.length } })}\n`);
        this.appendToTestResults("==========================================\n\n");
        
        // Group by type for better organization
        const logTypes = {
            'ERROR': allLogs.filter(log => log.includes('❌ ERROR:')),
            'WARN': allLogs.filter(log => log.includes('⚠️ WARN:')),
            'INFO': allLogs.filter(log => log.includes('ℹ️ INFO:')),
            'LOG': allLogs.filter(log => log.includes('📝 LOG:')),
            'TABLE': allLogs.filter(log => log.includes('📊 TABLE:'))
        };
        
        this.appendToTestResults(`📈 ${getLabel('diagDebug.breakdownHeading').toUpperCase()}:\n`);
        Object.entries(logTypes).forEach(([type, logs]) => {
            if (logs.length > 0) {
                this.appendToTestResults(`  ${getLabel('diagDebug.typeCount', { count: logs.length, vars: { type, count: logs.length } })}\n`);
            }
        });
        this.appendToTestResults("\n");
        
        // Display all messages
        allLogs.forEach((log, index) => {
            this.appendToTestResults(`${String(index + 1).padStart(3, '0')}. ${log}\n`);
        });
        
        this.appendToTestResults("\n==========================================\n");
        this.appendToTestResults(`📊 ${getLabel('diagDebug.captureComplete', { count: allLogs.length, vars: { count: allLogs.length } })}\n\n`);

        this.deps.showNotification(getLabel('notify.consoleCaptureDisplayed', { vars: { count: allLogs.length } }), "success", UI_TIMEOUTS.NOTIFICATION_EXTENDED, { icon: 'chart-bar' });
    }

    clearAllConsoleLogs() {
        this.consoleLogBuffer = [];
        localStorage.removeItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER);
        this.appendToTestResults(`✓ ${getLabel('diagDebug.logsCleared')}\n`);
        this.appendToTestResults(`✨ ${getLabel('diagDebug.readyToCapture')}\n\n`);

        this.deps.showNotification(getLabel('notify.logsCleared'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT, { icon: 'eraser' });
    }

    // Enhanced error filtering with more sophisticated detection
    showMigrationErrorsOnly() {
        const allLogs = [...this.consoleLogBuffer];
        
        // Also get stored logs
        const storedBuffer = localStorage.getItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER);
        if (storedBuffer) {
            try {
                const storedLogs = JSON.parse(storedBuffer);
                storedLogs.forEach(log => {
                    if (!allLogs.some(existingLog => existingLog === log)) {
                        allLogs.push(log);
                    }
                });
            } catch (e) {
                console.warn('⚠️ Failed to parse stored console buffer:', e.message);
            }
        }
        
        // Enhanced filtering for migration-related messages
        const migrationKeywords = [
            'migration', 'schema', 'backup', 'restore', 'fallback',
            'legacy'
        ];
        
        const errorMessages = allLogs.filter(log => {
            const logLower = log.toLowerCase();
            return (
                log.includes('❌ ERROR:') || 
                log.includes('⚠️ WARN:') ||
                migrationKeywords.some(keyword => logLower.includes(keyword.toLowerCase())) ||
                log.includes('🔄') ||
                log.includes('📥') ||
                log.includes('✅') ||
                log.includes('🚨')
            );
        });
        
        if (errorMessages.length === 0) {
            this.appendToTestResults(`✅ ${getLabel('diagDebug.noMigrationMessages')}\n`);
            this.appendToTestResults(`${getLabel('diagDebug.thisCouldMean')}\n`);
            this.appendToTestResults(`  • ${getLabel('diagDebug.reasonNoMigration')}\n`);
            this.appendToTestResults(`  • ${getLabel('diagDebug.reasonNoLogging')}\n`);
            this.appendToTestResults(`  • ${getLabel('diagDebug.reasonCaptureInactive')}\n\n`);
            return;
        }
        
        // Sort by timestamp
        errorMessages.sort((a, b) => {
            const timeA = a.match(/\[(.*?)\]/)?.[1] || '';
            const timeB = b.match(/\[(.*?)\]/)?.[1] || '';
            return timeA.localeCompare(timeB);
        });
        
        const notAvailable = getLabel('diagDebug.notAvailable');
        this.appendToTestResults(`🚨 ${getLabel('diagDebug.migrationHeading').toUpperCase()}:\n`);
        this.appendToTestResults("==========================================\n");
        this.appendToTestResults(`📅 ${getLabel('diagDebug.timeRange', { vars: {
            start: errorMessages[0]?.match(/\[(.*?)\]/)?.[1] || notAvailable,
            end: errorMessages[errorMessages.length - 1]?.match(/\[(.*?)\]/)?.[1] || notAvailable
        } })}\n`);
        this.appendToTestResults("==========================================\n\n");
        
        // Categorize messages — keyed by id; each heading is a diagDebug label
        const categories = {
            criticalErrors: errorMessages.filter(log => log.includes('❌ ERROR:') || log.includes('🚨')),
            warnings: errorMessages.filter(log => log.includes('⚠️ WARN:')),
            migrationProgress: errorMessages.filter(log => log.includes('🔄') && !log.includes('ERROR') && !log.includes('WARN')),
            backupOperations: errorMessages.filter(log => log.includes('📥') && !log.includes('ERROR') && !log.includes('WARN')),
            successMessages: errorMessages.filter(log => log.includes('✅') && !log.includes('ERROR') && !log.includes('WARN'))
        };
        const categoryLabelKeys = {
            criticalErrors: 'diagDebug.categoryCriticalErrors',
            warnings: 'diagDebug.categoryWarnings',
            migrationProgress: 'diagDebug.categoryMigrationProgress',
            backupOperations: 'diagDebug.categoryBackupOperations',
            successMessages: 'diagDebug.categorySuccessMessages'
        };
        
        Object.entries(categories).forEach(([category, messages]) => {
            if (messages.length > 0) {
                const heading = getLabel('diagDebug.categoryHeading', { vars: {
                    category: getLabel(categoryLabelKeys[category]).toUpperCase(),
                    count: messages.length
                } });
                this.appendToTestResults(`\n📋 ${heading}:\n`);
                this.appendToTestResults("─".repeat(40) + "\n");
                messages.forEach((message, index) => {
                    this.appendToTestResults(`${String(index + 1).padStart(2, '0')}. ${message}\n`);
                });
            }
        });
        
        this.appendToTestResults("\n==========================================\n");
        this.appendToTestResults(`🔍 ${getLabel('diagDebug.analysisComplete', { count: errorMessages.length, vars: { count: errorMessages.length } })}\n\n`);
        
        if (categories.criticalErrors.length > 0) {
            this.appendToTestResults(`🚨 ${getLabel('diagDebug.criticalErrorsDetected')}\n\n`);
            this.deps.showNotification(getLabel('notify.migrationErrorsFound', { vars: { count: errorMessages.length, errorCount: categories.criticalErrors.length } }), "error", UI_TIMEOUTS.NOTIFICATION_EXTRA_LONG);
        } else if (categories.warnings.length > 0) {
            this.appendToTestResults(`⚠️ ${getLabel('diagDebug.warningsOnly')}\n\n`);
            this.deps.showNotification(getLabel('notify.migrationWarningsFound', { vars: { count: errorMessages.length, warningCount: categories.warnings.length } }), "warning", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
        } else {
            this.appendToTestResults(`✅ ${getLabel('diagDebug.noCriticalErrors')}\n\n`);
            this.deps.showNotification(getLabel('notify.migrationNoErrors', { vars: { count: errorMessages.length } }), "success", UI_TIMEOUTS.NOTIFICATION_EXTENDED, { icon: 'chart-bar' });
        }
    }

    // Helper to interact with testing modal (DI-pure)
    appendToTestResults(text) {
        if (this.deps.appendToTestResults) {
            this.deps.appendToTestResults(text);
        }
    }

    /**
     * Wire the testing modal's results pane as the output sink. Called by
     * testing-modal-debug with the instance it already holds via deps —
     * an instance method (not a module import) so the testing modal never
     * statically imports this module, which could split it into a second
     * instance under ?v= cache busting.
     * @param {Function} fn - appendToTestResults from testing-modal-core
     */
    setTestResultsAppender(fn) {
        di.setDependencies({ appendToTestResults: fn });
    }

    // Helper function to get console capture stats
    getConsoleCaptureStats() {
        return {
            capturing: this.consoleCapturing,
            bufferSize: this.consoleLogBuffer.length,
            autoStarted: this.autoStarted,
            hasStoredBuffer: !!localStorage.getItem(STORAGE_KEYS.CONSOLE_CAPTURE_BUFFER)
        };
    }
}

// Auto-create instance and make globally accessible
const consoleCapture = new MiniCycleConsoleCapture();

/**
 * Destructured singleton methods for direct import convenience
 * @type {{ showAllCapturedLogs: Function, clearAllConsoleLogs: Function, showMigrationErrorsOnly: Function, getConsoleCaptureStats: Function, stopConsoleCapture: Function, startAutoConsoleCapture: Function }}
 */
export const {
    showAllCapturedLogs,
    clearAllConsoleLogs,
    showMigrationErrorsOnly,
    getConsoleCaptureStats,
    stopConsoleCapture,
    startAutoConsoleCapture
} = consoleCapture;

// Named export (preferred over default export)
export { consoleCapture };