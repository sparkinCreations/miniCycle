/**
 * Data Sanitizer Module (DI-Pure)
 *
 * ⚠️ NOT an XSS layer. This module HARDENS imported data — length-clamps text
 * (via the injected sanitizeInput, which trims/limits but has NEVER escaped
 * HTML), validates date formats, whitelists lite-storage keys, and strips
 * display-only fields. XSS safety in this codebase lives at the RENDER SINKS:
 * textContent for user data, escapeHtml() before any innerHTML interpolation.
 * Do not rely on this module to make imported strings HTML-safe.
 *
 * NO window.* globals - all dependencies must be injected
 *
 * @module utils/dataSanitizer
 */

import { createDIModule, required } from '../core/diBase.js';
import { isSupportedStoredVersion } from '../utils/schemaVersion.js';
import { getRoutines } from '../utils/cycleMode.js';
import { normalizeTaskPlugins } from './pluginData.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('DataSanitizer', {
    sanitizeInput: required()  // Required - no fallbacks
});

/** @type {{sanitizeInput: Function}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Set dependencies for the data sanitizer (e.g., sanitizeInput)
 * @param {Object} dependencies - Dependencies to inject
 * @returns {void}
 */
export function setDataSanitizerDependencies(dependencies) {
    di.setDependencies(dependencies);
}

// ============================================================================
// SANITIZATION FUNCTIONS
// ============================================================================

/**
 * Validate that a date string is a safe ISO date format (YYYY-MM-DD) or null
 * Prevents injection via malformed date strings
 * @param {*} dateValue - Value to validate
 * @returns {string|null} Valid date string or null
 */
function validateDateString(dateValue) {
    if (dateValue === null || dateValue === undefined) return null;
    if (typeof dateValue !== 'string') return null;
    // Only allow ISO date format YYYY-MM-DD with optional time component
    // eslint-disable-next-line security/detect-unsafe-regex -- anchored ISO 8601 pattern, input is length-limited by caller
    if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?([+-]\d{2}:?\d{2}|Z)?)?$/.test(dateValue)) return null;
    // Verify it's actually a valid date
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return null;
    return dateValue;
}

/**
 * A due time is "HH:MM" (24-hour) beside a due date, or null. Anything else,
 * or a time with no date, is dropped. Same rule as dueDateUtils.normalizeDueTime.
 * @param {*} timeValue
 * @param {*} dateValue - the sanitized dueDate it belongs to
 * @returns {string|null}
 */
function validateDueTime(timeValue, dateValue) {
    if (!dateValue || typeof timeValue !== 'string') return null;
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(timeValue) ? timeValue : null;
}

/**
 * Sanitize text content to prevent XSS
 * @param {string} text - Text to sanitize
 * @param {number} maxLength - Maximum length
 * @returns {string} Sanitized text
 */
export function sanitizeText(text, maxLength = 500) {
    const sanitizeInput = _deps.sanitizeInput;

    if (typeof sanitizeInput !== 'function') {
        console.error('DataSanitizer: sanitizeInput dependency not injected');
        throw new Error('sanitizeInput dependency required');
    }

    return sanitizeInput(text, maxLength);
}

function sanitizeTask(task) {
    if (!task || typeof task !== 'object') return;

    if (task.text) {
        task.text = sanitizeText(task.text, 500);
    }
    if (task.dueDate !== undefined) {
        task.dueDate = validateDateString(task.dueDate);
    }
    if (task.dueTime !== undefined) {
        task.dueTime = validateDueTime(task.dueTime, task.dueDate);
    }
    if (task.recurringTemplate?.text) {
        task.recurringTemplate.text = sanitizeText(task.recurringTemplate.text, 500);
    }
    // Plugins' per-task values (utils/pluginData.js): kept only when valid.
    if (task.plugins !== undefined) {
        const plugins = normalizeTaskPlugins(task.plugins);
        if (plugins) task.plugins = plugins;
        else delete task.plugins;
    }
}

function sanitizeCycle(cycle) {
    if (!cycle || typeof cycle !== 'object') return;

    if (cycle.title) {
        cycle.title = sanitizeText(cycle.title, 100);
    }
    if (cycle.name) {
        cycle.name = sanitizeText(cycle.name, 100);
    }

    if (Array.isArray(cycle.tasks)) {
        cycle.tasks.forEach(sanitizeTask);
    }

    // Strip display-only fields from history events — renderer regenerates from getLabel()/icons maps
    if (cycle.history && typeof cycle.history === 'object' && Array.isArray(cycle.history.events)) {
        cycle.history.events.forEach(event => {
            if (event.details && typeof event.details === 'object') {
                delete event.details._eventIcon;
                delete event.details._eventLabel;
                delete event.details._cycleNoun;
                delete event.details._taskNoun;
            }
        });
    }

    // Cleared-task entries are rendered by clearedTasksManager/historyManager
    // from their own fields; nothing else normalised them on restore, and a
    // backup can carry anything as an entry id (Oct 2026). Same bounds the
    // .mcyc importer applies: text through the sanitizer, id a short string,
    // clearedAt a number, everything non-object dropped.
    if (cycle.clearedTasks && typeof cycle.clearedTasks === 'object') {
        const ct = cycle.clearedTasks;
        ct.entries = Array.isArray(ct.entries)
            ? ct.entries.filter(e => e && typeof e === 'object').map(e => {
                if (e.taskText != null) e.taskText = sanitizeText(String(e.taskText), 500);
                if (e.id != null) e.id = String(e.id).slice(0, 100);
                if (typeof e.clearedAt !== 'number') e.clearedAt = Date.now();
                return e;
            })
            : [];
        if (typeof ct.totalCleared !== 'number') ct.totalCleared = ct.entries.length;
    }

    if (cycle.recurringTemplates && typeof cycle.recurringTemplates === 'object') {
        Object.values(cycle.recurringTemplates).forEach(template => {
            if (!template || typeof template !== 'object') return;

            if (template.text) {
                template.text = sanitizeText(template.text, 500);
            }
            if (template.dueDate !== undefined) {
                template.dueDate = validateDateString(template.dueDate);
            }
            if (template.dueTime !== undefined) {
                template.dueTime = validateDueTime(template.dueTime, template.dueDate);
            }
        });
    }
}

function sanitizeState(state) {
    const cycles = getRoutines(state) || state?.cycles;
    if (!cycles || typeof cycles !== 'object') {
        return;
    }

    Object.values(cycles).forEach(sanitizeCycle);
}

function sanitizeLiteStructuredValue(value) {
    if (typeof value === 'string') {
        return sanitizeText(value, 500);
    }
    if (Array.isArray(value)) {
        return value.map(item => sanitizeLiteStructuredValue(item));
    }
    if (value && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([key, entryValue]) => [key, sanitizeLiteStructuredValue(entryValue)])
        );
    }
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : 0;
    }
    if (typeof value === 'boolean' || value === null) {
        return value;
    }
    return null;
}

function sanitizeNonNegativeIntegerString(value) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
        return null;
    }
    return String(parsed);
}

function sanitizeLiteStringArrayJson(value) {
    try {
        const parsed = JSON.parse(value);
        if (!Array.isArray(parsed)) return null;
        return JSON.stringify(parsed.map(item => sanitizeText(String(item), 100)));
    } catch {
        return null;
    }
}

function sanitizeLiteStorage(backupData) {
    if (!backupData.liteStorage || typeof backupData.liteStorage !== 'object' || Array.isArray(backupData.liteStorage)) {
        return;
    }

    const sanitizedLiteStorage = {};

    Object.entries(backupData.liteStorage).forEach(([key, value]) => {
        if (typeof value !== 'string') {
            return;
        }

        switch (key) {
            case 'miniCycleLite': {
                try {
                    const parsed = JSON.parse(value);
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                        return;
                    }
                    sanitizedLiteStorage[key] = JSON.stringify(sanitizeLiteStructuredValue(parsed));
                } catch {
                    return;
                }
                break;
            }
            case 'miniCycleLiteMode':
                if (['auto-cycle', 'manual-cycle', 'todo-mode'].includes(value)) {
                    sanitizedLiteStorage[key] = value;
                }
                break;
            case 'miniCycleLiteTheme':
                if (['default', 'dark'].includes(value)) {
                    sanitizedLiteStorage[key] = value;
                }
                break;
            case 'miniCycleLiteCycles':
            case 'miniCycleLiteLifetimeCompleted':
            case 'miniCycleLiteToDoDeleted': {
                const sanitizedValue = sanitizeNonNegativeIntegerString(value);
                if (sanitizedValue !== null) {
                    sanitizedLiteStorage[key] = sanitizedValue;
                }
                break;
            }
            case 'miniCycleLite_celebratedBadges':
            case 'miniCycleLite_celebratedClearedBadges': {
                const sanitizedValue = sanitizeLiteStringArrayJson(value);
                if (sanitizedValue !== null) {
                    sanitizedLiteStorage[key] = sanitizedValue;
                }
                break;
            }
            case 'miniCycleLiteNotifications':
                if (value === 'off') {
                    sanitizedLiteStorage[key] = value;
                }
                break;
            case 'miniCycleLiteFocusMode':
                if (value === 'on' || value === 'off') {
                    sanitizedLiteStorage[key] = value;
                }
                break;
            default:
                break;
        }
    });

    backupData.liteStorage = sanitizedLiteStorage;
}

/**
 * Harden all user-generated content in imported backup data: length-clamp
 * text fields, validate dates, whitelist lite-storage keys. Does NOT escape
 * HTML — render sinks own XSS safety (see module header).
 * @param {Object} backupData - The parsed backup data object
 * @returns {Object} Hardened backup data
 */
export function sanitizeImportedData(backupData) {

    // Sanitize the state document
    if (isSupportedStoredVersion(backupData) && backupData.miniCycleData) {
        try {
            const data = JSON.parse(backupData.miniCycleData);
            sanitizeState(data);

            // Write sanitized data back
            backupData.miniCycleData = JSON.stringify(data);
        } catch (error) {
            console.error('Error sanitizing stored data:', error);
        }
    }

    sanitizeLiteStorage(backupData);

    return backupData;
}
