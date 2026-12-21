/**
 * Diagnostic checks — what "Run Full Diagnostic" asks, as pure functions.
 *
 * Each check takes what it reads (the state, the stored document, a readiness
 * flag) and returns findings; nothing here writes, renders or notifies, so
 * every check runs the same in a unit test as in the Diagnostics window
 * (testing-modal-diagnostics.js draws them).
 *
 * Why this file exists (Dec 2026): with the app open in four tabs, a factory
 * reset in one left the others answering each other's saves with an empty
 * document, and every Add in the reset tab failed. The Full Diagnostic said
 * "Health check completed successfully!": it counted routines and printed
 * "Storage Status: OK" without checking anything, and it never looked at the
 * two things that were wrong — this tab was not connected to its saved data,
 * and other tabs were rewriting it several times a second.
 *
 * A finding: { level, key, vars?, fix? }
 *   level — 'problem' (something is broken), 'warning' (worth a look),
 *           'ok' (checked and fine)
 *   key   — a getLabel key under `diagnostic.` saying what was found
 *   fix   — a getLabel key saying what to do, for problems and warnings
 *
 * @module testing/diagnosticChecks
 */

import { SCHEMA, PRIORITY_LEVELS, STORAGE_KEYS, LIMITS } from '../core/constants.js';
import { getRoutines, getActiveRoutineId } from '../utils/cycleMode.js';
import { isRoutineKeyedById } from '../routine/schemaMigration26.js';

export const FINDING = Object.freeze({ PROBLEM: 'problem', WARNING: 'warning', OK: 'ok' });

const finding = (level, key, vars, fix) => ({ level, key, ...(vars ? { vars } : {}), ...(fix ? { fix } : {}) });

/**
 * Is this tab connected to the saved data? A tab whose state was dropped (a
 * factory reset or restore in another tab) has a document in storage and none
 * loaded: everything it saves is skipped, and its screen is stale.
 * @param {{ready: boolean, storedRaw: string|null, clearedElsewhere?: boolean}} args
 * @returns {Object[]} findings
 */
export function checkTabConnection({ ready, storedRaw, clearedElsewhere = false }) {
    // Cleared in another tab since this page loaded: the state may have been
    // read again since, but the screen is from before. Only a refresh redraws it.
    if (clearedElsewhere) return [finding(FINDING.PROBLEM, 'diagnostic.tabClearedElsewhere', null, 'diagnostic.fixRefreshTab')];
    if (ready) return [finding(FINDING.OK, 'diagnostic.tabConnected')];
    if (storedRaw) return [finding(FINDING.PROBLEM, 'diagnostic.tabNotConnected', null, 'diagnostic.fixRefreshTab')];
    return [finding(FINDING.OK, 'diagnostic.tabNoData')];
}

/**
 * Watch for other tabs saving, for `ms`. The `storage` event fires only for
 * OTHER tabs' writes, so this tab's own saves are never counted. A removal (a
 * reset elsewhere) counts as a write.
 * @param {{addEventListener: Function, removeEventListener: Function}} target - window
 * @param {number} ms
 * @returns {Promise<{writes: number, tabs: number}>}
 */
export function watchOtherTabWrites(target, ms) {
    return new Promise((resolve) => {
        let writes = 0;
        const tabs = new Set();
        const onStorage = (event) => {
            if (event.key !== STORAGE_KEYS.DATA) return;
            writes++;
            try {
                const tab = event.newValue ? JSON.parse(event.newValue)?.metadata?.lastModifiedBy : null;
                if (tab) tabs.add(tab);
            } catch (error) {
                // A write that is not JSON still counts; it just names no tab.
            }
        };
        target.addEventListener('storage', onStorage);
        setTimeout(() => {
            target.removeEventListener('storage', onStorage);
            resolve({ writes, tabs: tabs.size });
        }, ms);
    });
}

/**
 * What the watch found. A few saves are another tab in use; LIMITS.DIAG_OTHER_TAB_WRITES
 * or more in one watch is tabs answering each other.
 * @param {{writes: number, tabs: number}} watched
 * @param {number} seconds - How long the watch ran
 * @returns {Object[]} findings
 */
export function checkOtherTabs({ writes, tabs }, seconds) {
    if (writes === 0) return [finding(FINDING.OK, 'diagnostic.otherTabsQuiet', { seconds })];
    if (writes >= LIMITS.DIAG_OTHER_TAB_WRITES) {
        return [finding(FINDING.PROBLEM, 'diagnostic.otherTabsLoop', { count: writes, seconds, tabs: Math.max(tabs, 1) }, 'diagnostic.fixCloseOtherTabs')];
    }
    return [finding(FINDING.OK, 'diagnostic.otherTabsSome', { count: writes })];
}

/**
 * The saved data's structure: what the app needs to open a routine and work
 * on its tasks. Each issue is something a user meets as an error or a missing
 * item, with what to do about it.
 * @param {Object} state - The 2.6 document
 * @returns {Object[]} findings
 */
export function checkIntegrity(state) {
    const routines = getRoutines(state) || {};
    const entries = Object.entries(routines);
    const found = [];
    if (entries.length === 0) return [finding(FINDING.OK, 'diagnostic.noRoutines')];

    // The open routine: "No active cycle found" on every Add when it is missing.
    const activeId = getActiveRoutineId(state);
    if (!activeId) {
        found.push(finding(FINDING.PROBLEM, 'diagnostic.noOpenRoutine', null, 'diagnostic.fixOpenRoutine'));
    } else if (!Object.prototype.hasOwnProperty.call(routines, activeId)) {
        found.push(finding(FINDING.PROBLEM, 'diagnostic.openRoutineMissing', null, 'diagnostic.fixOpenRoutine'));
    }

    const misKeyed = entries.filter(([key, routine]) => !isRoutineKeyedById(key, routine)).length;
    if (misKeyed > 0) found.push(finding(FINDING.WARNING, 'diagnostic.routineKeyMismatch', { count: misKeyed }, 'diagnostic.fixNextLaunch'));

    for (const [key, routine] of entries) {
        const name = (routine && routine.title) || key;
        if (!routine || !routine.title) found.push(finding(FINDING.WARNING, 'diagnostic.routineNoTitle', { routine: key }, 'diagnostic.fixRename'));
        if (!routine || !Array.isArray(routine.tasks)) {
            found.push(finding(FINDING.PROBLEM, 'diagnostic.routineTasksBroken', { routine: name }, 'diagnostic.fixRepair'));
            continue;
        }
        const tasks = routine.tasks;
        const noId = tasks.filter(t => !t || typeof t.id !== 'string' || t.id === '').length;
        const noText = tasks.filter(t => !t || typeof t.text !== 'string' || t.text.trim() === '').length;
        const ids = tasks.map(t => t && t.id).filter(id => typeof id === 'string' && id !== '');
        const duplicates = ids.length - new Set(ids).size;
        const badPriority = tasks.filter(t => t && t.priority != null && !PRIORITY_LEVELS.includes(t.priority)).length;
        const badAutoClear = tasks.filter(t => t && t.autoClear !== undefined && (t.autoClear === null || typeof t.autoClear !== 'object' || Array.isArray(t.autoClear))).length;
        // Templates stay when their task is cleared (it returns on schedule), so
        // a template with no task in the list is normal. One with no name is
        // not: it comes back as "Untitled Task" (older .mcyc imports, Dec 2026).
        const templates = routine.recurringTemplates && typeof routine.recurringTemplates === 'object' ? Object.values(routine.recurringTemplates) : [];
        const unnamed = templates.filter(t => !t || typeof t.text !== 'string' || t.text.trim() === '').length;
        if (noId) found.push(finding(FINDING.PROBLEM, 'diagnostic.taskNoId', { routine: name, count: noId }, 'diagnostic.fixRepair'));
        if (duplicates) found.push(finding(FINDING.PROBLEM, 'diagnostic.taskDuplicateIds', { routine: name, count: duplicates }, 'diagnostic.fixRepair'));
        if (noText) found.push(finding(FINDING.WARNING, 'diagnostic.taskNoText', { routine: name, count: noText }, 'diagnostic.fixRepair'));
        if (unnamed) found.push(finding(FINDING.WARNING, 'diagnostic.templateNoName', { routine: name, count: unnamed }, 'diagnostic.fixRecurringPanel'));
        if (badPriority) found.push(finding(FINDING.WARNING, 'diagnostic.taskBadPriority', { routine: name, count: badPriority }, 'diagnostic.fixOpenToRepair'));
        if (badAutoClear) found.push(finding(FINDING.WARNING, 'diagnostic.taskBadClearing', { routine: name, count: badAutoClear }, 'diagnostic.fixOpenToRepair'));
    }
    if (found.length === 0) found.push(finding(FINDING.OK, 'diagnostic.dataSound', { count: entries.length }));
    return found;
}

/**
 * The document's format, and tasks still in an older task format.
 * @param {Object} state
 * @returns {Object[]} findings
 */
export function checkSchema(state) {
    const version = state?.schemaVersion || state?.metadata?.schemaVersion || null;
    const found = [];
    if (version !== SCHEMA.CURRENT) {
        found.push(finding(FINDING.WARNING, 'diagnostic.schemaOld', { version: version || '?', current: SCHEMA.CURRENT }, 'diagnostic.fixNextLaunch'));
    }
    let old = 0;
    Object.values(getRoutines(state) || {}).forEach(routine => {
        (Array.isArray(routine?.tasks) ? routine.tasks : []).forEach(task => {
            if (typeof task?.schemaVersion !== 'number' || task.schemaVersion < SCHEMA.CURRENT_TASK) old++;
        });
    });
    if (old > 0) found.push(finding(FINDING.WARNING, 'diagnostic.tasksOldFormat', { count: old }, 'diagnostic.fixOpenToRepair'));
    if (found.length === 0) found.push(finding(FINDING.OK, 'diagnostic.schemaCurrent', { version }));
    return found;
}

/**
 * How full this browser's storage for the app is.
 * @param {number} usedBytes
 * @param {number} quotaBytes
 * @returns {Object[]} findings
 */
export function checkStorage(usedBytes, quotaBytes) {
    const percent = quotaBytes > 0 ? Math.round((usedBytes / quotaBytes) * 100) : 0;
    if (percent >= LIMITS.STORAGE_WARNING_PERCENTAGE) {
        return [finding(FINDING.WARNING, 'diagnostic.storageTight', { percent }, 'diagnostic.fixStorage')];
    }
    return [finding(FINDING.OK, 'diagnostic.storageOk', { percent })];
}

/**
 * One verdict over every finding: problems first, then warnings.
 * @param {Object[]} findings
 * @returns {{level: string, problems: number, warnings: number}}
 */
export function summarize(findings) {
    const problems = findings.filter(f => f.level === FINDING.PROBLEM).length;
    const warnings = findings.filter(f => f.level === FINDING.WARNING).length;
    const level = problems ? FINDING.PROBLEM : (warnings ? FINDING.WARNING : FINDING.OK);
    return { level, problems, warnings };
}
