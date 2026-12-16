/**
 * Testing Modal Diagnostics - Health checks and info displays
 *
 * Provides diagnostic functions for checking application health,
 * data integrity, schema validation, and displaying system info.
 *
 * @module testing-modal-diagnostics
 */

import { UI_TIMEOUTS, SCHEMA, PRIORITY_LEVELS, DOM_IDS, STORAGE_KEYS } from '../core/constants.js';
import { FINDING, checkTabConnection, watchOtherTabWrites, checkOtherTabs, checkIntegrity, checkSchema, checkStorage, summarize } from './diagnosticChecks.js';
import { getLocalStorageQuota, getLocalStorageUsedBytes, formatBytes } from '../utils/storageUtils.js';
import { GlobalUtils } from '../utils/globalUtils.js';
import { THEME_DEFINITIONS } from '../labels/themes.js';
import { collectSwatchSets } from '../utils/priorityLevel.js';
import { migrateSchema_2_5_to_2_6, SCHEMA_2_6, repairRoutineKeys, isRoutineKeyedById, retireLegacyColorTheme } from '../routine/schemaMigration26.js';
import { getRoutines, getActiveRoutineId } from '../utils/cycleMode.js';
import { classifyStoredVersion } from '../utils/schemaVersion.js';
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
 * Setup diagnostics tab button event listeners
 */
export function setupDiagnosticsButtons() {
    safeAddEventListenerById("run-health-check", "click", () => {
        runHealthCheck();
    });

    safeAddEventListenerById("check-data-integrity", "click", () => {
        checkDataIntegrity();
    });

    safeAddEventListenerById("validate-schema", "click", () => {
        validateSchema();
    });

    safeAddEventListenerById("dry-run-schema-26", "click", () => {
        dryRunSchema26Migration();
    });

    safeAddEventListenerById(DOM_IDS.SHOW_ROUTINE_KEYS, "click", () => {
        showRoutineKeys();
    });

    safeAddEventListenerById("show-app-info", "click", () => {
        showAppInfo();
    });

    safeAddEventListenerById("show-storage-info", "click", () => {
        showStorageInfo();
    });

    safeAddEventListenerById("show-performance-info", "click", () => {
        showPerformanceInfo();
    });

    safeAddEventListenerById("show-boot-timing", "click", () => {
        showBootTiming();
    });
}

// ==========================================
// HEALTH CHECK FUNCTIONS
// ==========================================
// The checks themselves are pure (diagnosticChecks.js); these draw them. No
// artificial delays: the 0.8–1.5s setTimeouts these used to wait in front of
// instant work only made the tool feel slow (Dec 2026).

/** The last Full Diagnostic's report, for the debug package. */
let lastFullReport = null;

/** @returns {string|null} The last Full Diagnostic's report text */
export function getLastDiagnosticReport() {
    return lastFullReport;
}

const LEVEL_LABEL = {
    [FINDING.PROBLEM]: 'diagnostic.levelProblem',
    [FINDING.WARNING]: 'diagnostic.levelWarning',
    [FINDING.OK]: 'diagnostic.levelOk'
};

/**
 * Findings as report lines, problems first: what was found, then what to do.
 * @param {Object[]} findings
 * @returns {string}
 */
export function formatFindings(findings) {
    const order = [FINDING.PROBLEM, FINDING.WARNING, FINDING.OK];
    return [...findings]
        .sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))
        .map(f => {
            const line = `${getLabel(LEVEL_LABEL[f.level])}: ${getLabel(f.key, { count: f.vars?.count, vars: f.vars || {} })}`;
            return f.fix ? `${line}\n    ${getLabel('diagnostic.fixPrefix', { vars: { fix: getLabel(f.fix) } })}` : line;
        })
        .join('\n');
}

/**
 * One verdict line and the notification type that goes with it.
 * @param {Object[]} findings
 * @returns {{text: string, type: string}}
 */
export function verdictOf(findings) {
    const { level, problems, warnings } = summarize(findings);
    if (level === FINDING.PROBLEM) return { text: getLabel('diagnostic.verdictProblems', { count: problems, vars: { count: problems } }), type: 'error' };
    if (level === FINDING.WARNING) return { text: getLabel('diagnostic.verdictWarnings', { count: warnings, vars: { count: warnings } }), type: 'warning' };
    return { text: getLabel('diagnostic.verdictHealthy'), type: 'success' };
}

/** The stored document as text, or null (storage blocked or empty). */
function readStoredDocument() {
    try { return localStorage.getItem(STORAGE_KEYS.DATA); }
    catch (error) { return null; }
}

/**
 * Every check that needs no waiting: this tab's connection, the saved data,
 * its format, storage room. `watched` adds the other-tabs result when the
 * caller ran the watch.
 * @param {{writes: number, tabs: number}|null} watched
 * @returns {Object[]} findings
 */
export function collectFindings(watched) {
    const deps = getDeps();
    const ready = deps.AppState?.isReady?.() === true;
    const clearedElsewhere = deps.AppState?.wasClearedElsewhere?.() === true;
    const findings = [...checkTabConnection({ ready, storedRaw: readStoredDocument(), clearedElsewhere })];
    if (watched) findings.push(...checkOtherTabs(watched, UI_TIMEOUTS.DIAG_TAB_WATCH / 1000));
    // Only a connected tab's data is the data: a disconnected tab holds none.
    const state = ready ? deps.AppState.get() : null;
    if (state) findings.push(...checkIntegrity(state), ...checkSchema(state));
    findings.push(...checkStorage(getLocalStorageUsedBytes(), getLocalStorageQuota()));
    return findings;
}

/**
 * Full Diagnostic: every check, then one verdict. It watches for other tabs'
 * saves for UI_TIMEOUTS.DIAG_TAB_WATCH, the one thing that takes time.
 * @returns {Promise<Object[]>} the findings
 */
export async function runHealthCheck() {
    const seconds = UI_TIMEOUTS.DIAG_TAB_WATCH / 1000;
    appendToTestResults(`${getLabel('diagnostic.heading')}\n`);
    appendToTestResults(`${getLabel('diagnostic.watching', { vars: { seconds } })}\n`);
    showNotification(getLabel('notify.diagHealthCheck'), "info", UI_TIMEOUTS.NOTIFICATION_LONG);

    const watched = await watchOtherTabWrites(window, UI_TIMEOUTS.DIAG_TAB_WATCH);
    const findings = collectFindings(watched);
    const verdict = verdictOf(findings);
    const report = `${verdict.text}\n${formatFindings(findings)}`;
    lastFullReport = report;
    appendToTestResults(`${report}\n\n`);
    showNotification(verdict.text, verdict.type, UI_TIMEOUTS.NOTIFICATION_LONG);
    return findings;
}

/**
 * The saved data's structure (diagnosticChecks.checkIntegrity), in a
 * connected tab; otherwise why it cannot be checked.
 * @returns {Object[]} the findings
 */
export function checkDataIntegrity() {
    const deps = getDeps();
    appendToTestResults(`${getLabel('test.btnCheckDataIntegrity')}\n`);
    const ready = deps.AppState?.isReady?.() === true;
    const findings = ready ? checkIntegrity(deps.AppState.get()) : checkTabConnection({ ready, storedRaw: readStoredDocument() });
    const verdict = verdictOf(findings);
    appendToTestResults(`${verdict.text}\n${formatFindings(findings)}\n\n`);
    showNotification(verdict.text, verdict.type, UI_TIMEOUTS.NOTIFICATION_LONG);
    return findings;
}

/**
 * The document's format and tasks in an older format (diagnosticChecks.checkSchema).
 * @returns {Object[]} the findings
 */
export function validateSchema() {
    const deps = getDeps();
    appendToTestResults(`${getLabel('test.btnValidateSchema')}\n`);
    const ready = deps.AppState?.isReady?.() === true;
    const findings = ready ? checkSchema(deps.AppState.get()) : checkTabConnection({ ready, storedRaw: readStoredDocument() });
    const verdict = verdictOf(findings);
    appendToTestResults(`${verdict.text}\n${formatFindings(findings)}\n\n`);
    showNotification(verdict.text, verdict.type, UI_TIMEOUTS.NOTIFICATION_LONG);
    return findings;
}

// ==========================================
// 2.5 -> 2.6 MIGRATION DRY RUN
// ==========================================

// Stored 2.5 field names that must not survive the migration anywhere in the
// document. A hit means a container the migration does not walk yet.
const STALE_25_KEYS = ['cycles', 'activeCycleId', 'totalCyclesCreated',
    'deleteWhenComplete', 'deleteWhenCompleteSettings', 'highPriority', 'wasHighPriority', 'priorityColor'];
// Containers whose keys are OPTION IDS that happen to share those names, not
// stored task fields: a routine's `taskOptionButtons` maps option id -> visible
// (`highPriority: true` means "show the priority button"). The migration leaves
// them alone on purpose; the first real-data dry run (Sep 2026, 7 routines)
// reported 8 false positives here before this exemption.
const STALE_SCAN_SKIP = ['taskOptionButtons'];

/**
 * Every path in `value` whose key is one of `keys`, as "a.b[3].c" strings.
 * @param {*} value
 * @param {string[]} keys
 * @param {string} [path='']
 * @param {string[]} [hits=[]]
 * @returns {string[]}
 */
function findKeys(value, keys, path = '', hits = []) {
    if (Array.isArray(value)) {
        value.forEach((item, index) => findKeys(item, keys, `${path}[${index}]`, hits));
    } else if (value && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) {
            if (STALE_SCAN_SKIP.includes(key)) continue;
            const childPath = path ? `${path}.${key}` : key;
            if (keys.includes(key)) hits.push(childPath);
            findKeys(child, keys, childPath, hits);
        }
    }
    return hits;
}

/**
 * Run the 2.5 -> 2.6 migration on a CLONE of the live state and report what it
 * would do (routine keys, clear settings, priority levels) plus the checks a
 * release depends on: the live state is untouched, no 2.5 field name survives,
 * nothing is lost, and running the result through again changes nothing.
 * Never writes. This is the "dry-run on real data before release" the plan
 * asks for (SCHEMA_2_6_PLAN.md, Risks), runnable on any device with data.
 * @returns {Object|null} The report (also printed), or null when it could not run
 */
/**
 * One dry-run line for what boot's legacy colour theme retirement would do
 * (retireLegacyColorTheme; AppState._retireLegacyTheme runs it).
 * @param {Object|null} report - retireLegacyColorTheme's result
 * @returns {string}
 */
function describeLegacyThemeRetirement(report) {
    if (!report) return '- Colour theme: no legacy theme - nothing to retire\n';
    let outcome = 'nothing else changes';
    if (report.preset) outcome = `the ${report.preset} preset is applied`;
    else if (report.keptCustomColors) outcome = "the user's own colours are kept";
    else if (report.darkMode) outcome = 'dark mode is turned on';
    return `- Colour theme: legacy "${report.from}" would be retired at next launch (${outcome})\n`;
}

export function dryRunSchema26Migration() {
    const deps = getDeps();
    appendToTestResults(`Schema 2.5 -> ${SCHEMA_2_6} migration dry run (nothing is written):\n`);

    if (!deps.AppState?.isReady?.()) {
        appendToTestResults("AppState not ready\n\n");
        showNotification(getLabel('notify.diagNoAppState'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        return null;
    }
    const live = deps.AppState.get();
    if (!live) {
        appendToTestResults("No state data available\n\n");
        return null;
    }

    const liveBefore = JSON.stringify(live);
    const kind = classifyStoredVersion(live, SCHEMA_2_6);
    if (kind !== 'older') {
        appendToTestResults(`- Stored schema is ${live.schemaVersion ?? live.metadata?.schemaVersion} (${kind} for ${SCHEMA_2_6}) - nothing to migrate\n`);
        // A 2.6 document can still hold title-keyed routines (creation, import and
        // rename wrote them until Nov 2026). Boot re-keys them; report what it would do.
        let repaired = [];
        if (kind === 'current') {
            const clone = structuredClone(live);
            repaired = repairRoutineKeys(clone, () => GlobalUtils.generateId('routine'));
            if (repaired.length === 0) {
                appendToTestResults('- Routine keys: every routine is keyed by its id - nothing to repair\n');
            } else {
                appendToTestResults(`- Routine keys: ${repaired.length} title-keyed routine(s) would be re-keyed at next launch:\n`);
                repaired.slice(0, 5).forEach(([oldKey, newKey]) => appendToTestResults(`    "${oldKey}" -> ${newKey}\n`));
                if (repaired.length > 5) appendToTestResults(`    ... ${repaired.length - 5} more\n`);
            }
        }
        // A 2.6 document can also hold a legacy colour theme; boot retires it.
        const retired = kind === 'current' ? retireLegacyColorTheme(structuredClone(live)) : null;
        if (kind === 'current') appendToTestResults(describeLegacyThemeRetirement(retired));
        if (JSON.stringify(live) !== liveBefore) appendToTestResults('- PROBLEM: the LIVE state was modified\n');
        appendToTestResults('\n');
        return { kind, migrated: false, repaired: repaired.length, retiredTheme: retired };
    }

    const options = {
        makeId: () => GlobalUtils.generateId('routine'),
        swatchSets: collectSwatchSets(THEME_DEFINITIONS)
    };
    let migrated;
    try {
        migrated = migrateSchema_2_5_to_2_6(live, options);
    } catch (error) {
        appendToTestResults(`- FAILED: ${error.message}\n\n`);
        showNotification(getLabel('notify.diagMigrationDryRunFailed'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        return { kind, migrated: false, error: error.message };
    }

    // What it would do
    const before = live.data?.cycles || {};
    const after = migrated.data?.routine || {};
    const keyMap = Object.keys(before).map((name, i) => [name, Object.keys(after)[i]]);
    const routinesAfter = Object.values(after);
    const tasksAfter = routinesAfter.flatMap(r => Array.isArray(r.tasks) ? r.tasks : []);
    const templatesAfter = routinesAfter.flatMap(r => Object.values(r.recurringTemplates || {}));
    const entriesAfter = routinesAfter.flatMap(r => r.clearedTasks?.entries || []);
    const levels = Object.fromEntries([...PRIORITY_LEVELS, 'none'].map(l => [l, 0]));
    tasksAfter.forEach(t => { levels[t.priority ?? 'none']++; });

    appendToTestResults(`- Routines: ${keyMap.length} re-keyed, active -> ${migrated.appState?.activeRoutineId ? 'mapped' : 'NONE'}\n`);
    keyMap.slice(0, 5).forEach(([name, key]) => appendToTestResults(`    "${name}" -> ${key}\n`));
    if (keyMap.length > 5) appendToTestResults(`    ... ${keyMap.length - 5} more\n`);
    appendToTestResults(`- Tasks: ${tasksAfter.length}, recurring templates: ${templatesAfter.length}, cleared entries: ${entriesAfter.length}\n`);
    appendToTestResults(`- Priority levels: ${PRIORITY_LEVELS.map(l => `${l} ${levels[l]}`).join(', ')}, none ${levels.none}\n`);
    appendToTestResults(`- Default priority: ${migrated.settings?.defaultPriority ?? 'none'}\n`);
    appendToTestResults(describeLegacyThemeRetirement(retireLegacyColorTheme(structuredClone(migrated))));

    // Release checks
    const problems = [];
    if (JSON.stringify(live) !== liveBefore) problems.push('the LIVE state was modified');
    const stale = findKeys(migrated, STALE_25_KEYS);
    if (stale.length) problems.push(`${stale.length} stale 2.5 key(s) survive: ${stale.slice(0, 5).join(', ')}${stale.length > 5 ? ', ...' : ''}`);
    const tasksBefore = Object.values(before).reduce((n, r) => n + (Array.isArray(r.tasks) ? r.tasks.length : 0), 0);
    if (tasksBefore !== tasksAfter.length) problems.push(`task count changed: ${tasksBefore} -> ${tasksAfter.length}`);
    const textsBefore = Object.values(before).flatMap(r => (r.tasks || []).map(t => t.text)).join(' ');
    const textsAfter = tasksAfter.map(t => t.text).join(' ');
    if (textsBefore !== textsAfter) problems.push('task texts or order changed');
    const badAutoClear = tasksAfter.filter(t => !t.autoClear || typeof t.autoClear.cycle !== 'boolean' || typeof t.autoClear.todo !== 'boolean');
    if (badAutoClear.length) problems.push(`${badAutoClear.length} task(s) without a complete autoClear map`);
    const badPriority = [...tasksAfter, ...templatesAfter, ...entriesAfter].filter(t => t.priority !== null && !PRIORITY_LEVELS.includes(t.priority));
    if (badPriority.length) problems.push(`${badPriority.length} record(s) with an invalid priority`);
    if (!Object.prototype.hasOwnProperty.call(after, migrated.appState?.activeRoutineId)) problems.push('activeRoutineId does not name a routine');
    if (String(migrated.schemaVersion) !== SCHEMA_2_6 || String(migrated.metadata?.schemaVersion) !== SCHEMA_2_6) problems.push('version not stamped on both document and metadata');
    try {
        const again = migrateSchema_2_5_to_2_6(migrated, options);
        if (JSON.stringify(again) !== JSON.stringify(migrated)) problems.push('running the migration twice changes the result');
    } catch (error) {
        problems.push(`second run threw: ${error.message}`);
    }

    if (problems.length === 0) {
        appendToTestResults('- Checks: live state untouched, no 2.5 keys survive, nothing lost, idempotent - PASS\n\n');
        showNotification(getLabel('notify.diagMigrationDryRunOk'), "success", UI_TIMEOUTS.NOTIFICATION_LONG);
    } else {
        problems.forEach(problem => appendToTestResults(`- PROBLEM: ${problem}\n`));
        appendToTestResults('\n');
        showNotification(getLabel('notify.diagMigrationDryRunProblems', { vars: { count: problems.length } }), "warning", UI_TIMEOUTS.NOTIFICATION_LONG);
    }
    return { kind, migrated: true, problems, levels, routines: keyMap.length, tasks: tasksAfter.length };
}

// ==========================================
// INFO DISPLAY FUNCTIONS
// ==========================================

/**
 * List every routine's storage key, title and task count — the readable map a
 * developer needs now that keys are generated ids, not names. Flags any routine
 * whose key is not its own id (boot re-keys those: AppState._repairRoutineKeys).
 * Output goes through appendToTestResults (textContent), so titles stay inert text.
 * @returns {{rows: Array<Object>, notKeyedById: number}|null}
 */
export function showRoutineKeys() {
    const deps = getDeps();
    appendToTestResults("Routine keys (key -> title, task count; * = active):\n");
    const state = deps.AppState?.isReady?.() ? deps.AppState.get() : null;
    if (!state) {
        appendToTestResults("AppState not ready\n\n");
        showNotification(getLabel('notify.diagNoAppState'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        return null;
    }
    const routines = getRoutines(state) || {};
    const activeKey = getActiveRoutineId(state);
    const rows = Object.entries(routines).map(([key, routine]) => ({
        key,
        title: typeof routine?.title === 'string' ? routine.title : '(no title)',
        tasks: Array.isArray(routine?.tasks) ? routine.tasks.length : 0,
        keyedById: isRoutineKeyedById(key, routine),
        active: key === activeKey
    }));
    rows.forEach(row => appendToTestResults(
        `${row.active ? '*' : ' '} ${row.key} -> "${row.title}" (${row.tasks} task${row.tasks === 1 ? '' : 's'})${row.keyedById ? '' : '  [key is not its id]'}\n`
    ));
    const notKeyedById = rows.filter(row => !row.keyedById).length;
    appendToTestResults(`- ${rows.length} routine(s), ${notKeyedById} not keyed by id\n\n`);
    if (notKeyedById > 0) {
        showNotification(getLabel('notify.diagRoutineKeysMismatch', { vars: { count: notKeyedById } }), "warning", UI_TIMEOUTS.NOTIFICATION_LONG);
    } else {
        showNotification(getLabel('notify.diagRoutineKeysOk'), "success", UI_TIMEOUTS.NOTIFICATION_SHORT);
    }
    return { rows, notKeyedById };
}

/**
 * Display application information
 */
export function showAppInfo() {
    const deps = getDeps();
    appendToTestResults("Application Information:\n");

    const state = deps.AppState?.get();
    const metadata = state?.metadata || {};
    // APP version comes from version.js — the single source of truth, and what
    // showBootTiming below already uses. This previously read
    // `metadata.version || metadata.schemaVersion || "1.371"`; metadata has no
    // `version` field, so it fell through to the SCHEMA version and printed
    // "Version: 2.5" next to "Schema Version: 2.5" — the same number twice, one
    // mislabelled, with the real app version shown nowhere. Anyone reporting a
    // bug from this panel reported the wrong version (fixed Aug 2026).
    const version = globalThis.APP_VERSION || 'unknown';
    const dataLastModified = metadata.lastModified
        ? new Date(metadata.lastModified).toLocaleString()
        : "Unknown";

    appendToTestResults(`- App Version: ${version}\n`);
    appendToTestResults(`- Cache Version: ${globalThis.CACHE_VERSION || 'unknown'}\n`);
    appendToTestResults(`- Schema Version: ${metadata.schemaVersion || SCHEMA.CURRENT}\n`);
    appendToTestResults(`- Name: miniCycle\n`);
    appendToTestResults(`- Developer: Sparkin Creations\n`);
    appendToTestResults(`- Data Last Modified: ${dataLastModified}\n`);
    appendToTestResults(`- User Agent: ${navigator.userAgent}\n\n`);

    showNotification(getLabel('notify.diagAppInfo'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
}

/**
 * Display storage usage information
 */
export function showStorageInfo() {
    appendToTestResults("Storage Analysis:\n");

    // Keys and values at 2 bytes a character, from storageUtils — the same
    // meter as the switcher's storage bar, the debug report and the storage
    // viewer. (This file used to carry its own copy of the loop; the debug
    // report still had the older JSON.stringify(localStorage) count.)
    const storageUsed = getLocalStorageUsedBytes();
    // The app's own quota figure rather than an assumed 5MB — storageUtils
    // probes this lazily and browsers differ. Still labelled "Estimated": this
    // returns a conservative default until a detection pass has run, so
    // claiming "detected" would overstate it (fixed Aug 2026).
    const storageLimit = getLocalStorageQuota();
    const usagePercent = ((storageUsed / storageLimit) * 100).toFixed(2);

    appendToTestResults(`- Storage Used: ${formatBytes(storageUsed)}\n`);
    appendToTestResults(`- Estimated Limit: ${(storageLimit / 1024 / 1024).toFixed(2)} MB\n`);
    appendToTestResults(`- Usage: ${usagePercent}%\n`);
    appendToTestResults(`- Keys Stored: ${Object.keys(localStorage).length}\n\n`);

    showNotification(getLabel('diagnostic.storageOk', { vars: { percent: Math.round(Number(usagePercent)) } }), "info", UI_TIMEOUTS.NOTIFICATION_LONG);
}

/**
 * Display performance metrics
 */
export function showPerformanceInfo() {
    appendToTestResults("Performance Information:\n");

    const performanceInfo = performance.getEntriesByType("navigation")[0];
    if (performanceInfo) {
        const pageLoadTime = performanceInfo.loadEventEnd - performanceInfo.fetchStart;
        const domLoadTime = performanceInfo.domContentLoadedEventEnd - performanceInfo.fetchStart;

        appendToTestResults(`- Page Load Time: ${pageLoadTime > 0 ? pageLoadTime.toFixed(2) + 'ms' : 'N/A'}\n`);
        appendToTestResults(`- DOM Content Loaded: ${domLoadTime > 0 ? domLoadTime.toFixed(2) + 'ms' : 'N/A'}\n`);
        appendToTestResults(`- DNS Lookup: ${(performanceInfo.domainLookupEnd - performanceInfo.domainLookupStart).toFixed(2)}ms\n`);
        appendToTestResults(`- Server Response: ${(performanceInfo.responseEnd - performanceInfo.requestStart).toFixed(2)}ms\n`);
    } else {
        appendToTestResults(`- Performance data not available\n`);
    }

    appendToTestResults(`- Memory Used: ${(performance.memory?.usedJSHeapSize / 1024 / 1024 || 0).toFixed(2)} MB\n`);
    appendToTestResults(`- Memory Limit: ${(performance.memory?.jsHeapSizeLimit / 1024 / 1024 || 0).toFixed(2)} MB\n`);
    appendToTestResults(`- Viewport: ${window.innerWidth}x${window.innerHeight}\n\n`);

    showNotification(getLabel('notify.diagPerfInfo'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
}

/**
 * Display boot phase timing recorded by the orchestrator.
 * Reads window.getMiniCycleBootTiming() — the diagnostic accessor exposed
 * during boot. Especially useful on slow devices to see WHERE boot time goes
 * (module fetch vs core vs feature wiring vs UI).
 */
export function showBootTiming() {
    const timing = window.getMiniCycleBootTiming?.();
    if (!timing || timing.interactiveSinceNavigation_ms == null) {
        appendToTestResults("⏱️ BOOT TIMING\n- Not available (page may have booted before instrumentation, or perf API blocked)\n\n");
        showNotification(getLabel('notify.diagBootTiming'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
        return;
    }

    // Output renders in .testing-output (monospace, pre-wrap) — aligned columns
    // and bars display correctly. Keep lines ≤ ~45 chars for the mobile modal.
    const RULE_W = 34;
    const ms = (v) => (v == null ? 'N/A' : `${v}ms`);
    const p = timing.phases || {};
    const boot = timing.bootSequence_ms;
    const out = [];

    // Version + cache + capture-time stamp: traces get shared (screenshots /
    // feedback form) — without these a trace can't be attributed to a build or
    // placed in a rollout timeline (July 14 lesson: an Android trace arrived
    // unidentifiable mid-rollout). Time = when the trace was captured, local.
    out.push(`⏱️ BOOT TIMING (v${globalThis.APP_VERSION || '?'} · cache ${globalThis.CACHE_VERSION || '?'})`);
    out.push(new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }));
    out.push('═'.repeat(RULE_W));
    out.push(`${'Interactive'.padEnd(15)}${ms(timing.interactiveSinceNavigation_ms).padStart(8)}  (since page open)`);
    out.push(`${'Boot started'.padEnd(15)}${ms(timing.bootStartSinceNavigation_ms).padStart(8)}`);
    out.push(`${'Boot sequence'.padEnd(15)}${ms(boot).padStart(8)}`);
    const pctOf = (v, total) => (v != null && total ? `${String(Math.round((v / total) * 100)).padStart(4)}%` : '');
    [['Imports', p.moduleImport_ms],
     ['Core', p.core_ms],
     ['Features', p.features_ms],
     ['UI finalize', p.ui_ms]].forEach(([label, v]) => {
        out.push(`  ${label.padEnd(13)}${ms(v).padStart(8)}${pctOf(v, boot)}`);
    });

    // First-run choice-screen perception (only present for a brand-new user's
    // first session — the screen sets the marks). Shows how much of the real
    // boot the choice screen masked: perceived wait ≪ real boot is the win.
    const fr = timing.firstRun;
    if (fr) {
        out.push('');
        out.push('FIRST-RUN PERCEPTION');
        out.push('─'.repeat(RULE_W));
        out.push(`${'Choice shown'.padEnd(16)}${ms(fr.choiceShownAt_ms).padStart(8)}  (since page open)`);
        out.push(`${'User decided in'.padEnd(16)}${ms(fr.decisionTime_ms).padStart(8)}`);
        out.push(`${'Perceived wait'.padEnd(16)}${ms(fr.perceivedWait_ms).padStart(8)}  (after tapping)`);
        out.push(`${'Real boot'.padEnd(16)}${ms(boot).padStart(8)}`);
        if (fr.bootDoneBeforeTap === true) out.push('  ✓ boot finished before the user picked');
    }

    // Per-phase breakdown of the Features window, ranked with bars — the dominant
    // phase is the first defer/parallelization target on slow devices.
    const rankedPhases = Object.entries(timing.featuresByPhase || {})
        .map(([k, v]) => [k.replace(/_ms$/, ''), v ?? 0])
        .sort((a, b) => b[1] - a[1]);
    if (rankedPhases.length) {
        out.push('');
        out.push('FEATURES BY PHASE');
        out.push('─'.repeat(RULE_W));
        const maxPhase = rankedPhases[0][1] || 1;
        const featTotal = p.features_ms || rankedPhases.reduce((s, [, v]) => s + v, 0) || 1;
        rankedPhases.forEach(([name, v]) => {
            const bar = '█'.repeat(Math.max(1, Math.round((v / maxPhase) * 10)));
            out.push(`${name.padEnd(16)}${ms(v).padStart(7)}${pctOf(v, featTotal)} ${bar}`);
        });
    }

    // Per-module ranking (top 15) — the deferral decision data. init is exact
    // (sequential wire+init incl. DI wiring); import overlaps within a phase
    // (parallel fetch+parse), so rank by it but never sum it.
    const mods = timing.moduleTimings || [];
    if (mods.length) {
        const interactiveAt = timing.interactiveSinceNavigation_ms;
        const n = (v) => (v == null ? '–' : String(v));
        out.push('');
        out.push(`TOP MODULES (15 of ${mods.length}, ms)`);
        out.push('─'.repeat(RULE_W));
        out.push(`${'module'.padEnd(22)}${'total'.padStart(6)}${'imp'.padStart(5)}${'init'.padStart(5)}`);
        mods.slice(0, 15).forEach(m => {
            const post = interactiveAt != null && m.at_ms != null && m.at_ms >= interactiveAt;
            out.push(`${(m.name + (post ? '⁺' : '')).padEnd(22)}${n(m.total_ms).padStart(6)}${n(m.import_ms).padStart(5)}${n(m.init_ms).padStart(5)}`);
        });
        out.push('⁺ = post-boot (loaded after interactive)');
        out.push('init exact · imp overlaps — rank, don\'t sum');
    }

    // ── Network/cache accounting for THIS load + precache completeness ──
    // Answers "was this run actually served from cache?" remotely (July 14:
    // a device's warm runs showed network-shaped imps; a controlled run served
    // 121/121 from SW — the trace must be able to tell those apart itself).
    // transferSize === 0 ⇒ served from SW/HTTP cache; > 0 ⇒ real network bytes.
    const js = performance.getEntriesByType('resource').filter(e => /\.js(\?|$)/.test(e.name));
    const cached = js.filter(e => e.transferSize === 0).length;
    const networked = js.filter(e => e.transferSize > 0);
    const netKB = Math.round(networked.reduce((s, e) => s + e.transferSize, 0) / 1024);
    out.push('');
    out.push('NETWORK (this load, JS)');
    out.push('─'.repeat(RULE_W));
    out.push(`${'served'.padEnd(12)}${String(js.length).padStart(5)}   cached ${cached} · networked ${networked.length} (${netKB}KB)`);
    [...networked].sort((a, b) => b.duration - a.duration).slice(0, 5).forEach(e => {
        out.push(`  ${Math.round(e.duration)}ms ${Math.round(e.transferSize / 1024)}KB ${e.name.split('/').pop().split('?')[0].slice(0, 28)}`);
    });

    appendToTestResults(out.join('\n') + '\n');

    // Precache completeness (async): count entries in the static cache — an
    // interrupted install (Android kills the SW with the app) leaves this short
    // and every later "warm" load re-fetches the missing files.
    if (typeof caches !== 'undefined' && caches.keys) {
        caches.keys().then(async (names) => {
            const lines = [];
            for (const name of names.filter(n => n.includes('miniCycle'))) {
                const c = await caches.open(name);
                const count = (await c.keys()).length;
                lines.push(`${name}: ${count} entries`);
            }
            const controlled = navigator.serviceWorker?.controller ? 'controlling' : 'NOT controlling';
            appendToTestResults(`SW ${controlled} · ` + (lines.join(' · ') || 'no caches') + '\n\n');
        }).catch(() => appendToTestResults('cache enumeration unavailable\n\n'));
    } else {
        appendToTestResults('\n');
    }

    showNotification(getLabel('notify.diagBootTiming'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
}

