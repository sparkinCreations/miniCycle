/**
 * Testing Modal Analysis - Data analysis and repair
 *
 * Provides data analysis, issue detection, and repair functionality.
 *
 * @module testing-modal-analysis
 */

import {
    getDeps,
    showNotification,
    appendToTestResults,
    safeAddEventListenerById,
    safeShowConfirmationModal
} from './testing-modal-core.js';
import { STORAGE_KEYS, UI_TIMEOUTS, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS, SCHEMA } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { collectFindings, formatFindings, getLastDiagnosticReport } from './testing-modal-diagnostics.js';
// Local-midnight parse: date-only dueDates read as UTC midnight counted an
// extra task as overdue in negative UTC offsets.
import { parseDateAsLocal } from '../recurring/recurringDateUtils.js';
import { getAutoClear, getAutoClearSettings, getRoutines, setAutoClearSettings, getCycleMode } from '../utils/cycleMode.js';
import { hasPriority } from '../utils/priorityLevel.js';

// ==========================================
// BUTTON SETUP
// ==========================================

/**
 * Setup data tools tab button event listeners
 */
export function setupAnalysisButtons() {
    safeAddEventListenerById("run-full-analysis", "click", () => {
        runFullAnalysis();
    });

    safeAddEventListenerById("export-debug-data", "click", () => {
        exportDebugData();
    });

    safeAddEventListenerById("repair-data", "click", () => {
        repairData();
    });
}

// ==========================================
// ANALYSIS FUNCTIONS
// ==========================================

/**
 * Run full data analysis on all routines and tasks
 */
export function runFullAnalysis() {
    const deps = getDeps();
    const rule = "=".repeat(50);
    appendToTestResults(`${rule}\n${getLabel('diagnostic.analysisHeading')}\n${rule}\n\n`);
    showNotification(getLabel('notify.analysisRunning'), "info", UI_TIMEOUTS.NOTIFICATION_LONG);

    const state = deps.AppState?.isReady?.() === true ? deps.AppState.get() : null;
    if (!state) {
        appendToTestResults(`${getLabel('diagnostic.tabNotConnected')}\n\n`);
        showNotification(getLabel('notify.diagNoData'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
        return;
    }

    // What is IN the routines. Whether anything is WRONG is Full Diagnostic's
    // question: this used to run a second, slightly different integrity scan
    // of its own, so the two buttons could disagree (Dec 2026).
    const routines = getRoutines(state) || {};
    const counts = { routines: 0, tasks: 0, completed: 0, recurring: 0, auto: 0, manual: 0, todo: 0, priority: 0, due: 0, overdue: 0, reminders: 0, clearing: 0 };
    const today = new Date();
    Object.values(routines).forEach(routine => {
        counts.routines++;
        counts[getCycleMode(routine)]++;
        (routine.tasks || []).forEach(task => {
            counts.tasks++;
            if (task.completed) counts.completed++;
            if (task.recurring) counts.recurring++;
            if (hasPriority(task)) counts.priority++;
            if (task.dueDate) {
                counts.due++;
                if ((parseDateAsLocal(task.dueDate) || new Date(task.dueDate)) < today) counts.overdue++;
            }
            if (task.remindersEnabled) counts.reminders++;
            if (getAutoClear(task, routine, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS)) counts.clearing++;
        });
    });
    const percent = counts.tasks > 0 ? ((counts.completed / counts.tasks) * 100).toFixed(1) : '0';
    const line = (key, vars) => appendToTestResults(`- ${getLabel(key, { count: vars.count, vars })}\n`);
    line('diagnostic.analysisRoutines', { count: counts.routines, auto: counts.auto, manual: counts.manual, todo: counts.todo });
    line('diagnostic.analysisTasks', { count: counts.tasks, completed: counts.completed, percent });
    line('diagnostic.analysisRecurring', { count: counts.recurring });
    line('diagnostic.analysisPriority', { count: counts.priority });
    line('diagnostic.analysisDue', { count: counts.due, overdue: counts.overdue });
    line('diagnostic.analysisReminders', { count: counts.reminders });
    line('diagnostic.analysisClearing', { count: counts.clearing });
    appendToTestResults(`- ${getLabel('diagnostic.schemaCurrent', { vars: { version: state.schemaVersion || state.metadata?.schemaVersion || SCHEMA.CURRENT } })}\n\n`);
    appendToTestResults(`${getLabel('diagnostic.analysisSeeDiagnostic')}\n\n`);

    showNotification(getLabel('notify.analysisComplete', { vars: { routineCount: counts.routines, taskCount: counts.tasks } }), "success", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
}

/**
 * Export debug data package
 */
export function exportDebugData() {
    appendToTestResults("Exporting Debug Package...\n");

    // One timestamp for BOTH the filename and the message below — these were
    // two separate Date.now() calls, so the "File: ..." line could name a file
    // that was never written (fixed Aug 2026).
    const stamp = Date.now();
    const filename = `minicycle-debug-${stamp}.json`;

    const debugData = {
        timestamp: new Date().toISOString(),
        // From version.js, not a hardcoded "1.0" — this package is what gets
        // attached to a bug report, so a wrong version here misdirects triage.
        appVersion: globalThis.APP_VERSION || 'unknown',
        cacheVersion: globalThis.CACHE_VERSION || 'unknown',
        userAgent: navigator.userAgent,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        localStorage: Object.fromEntries(
            Object.entries({ ...localStorage }).filter(([key]) =>
                key.startsWith('miniCycle') || key.startsWith('__miniCycle')
            )
        ),
        performanceData: performance.getEntriesByType("navigation")[0],
        memoryInfo: performance.memory || "Not available",
        // What the Full Diagnostic would say, so one file tells the story: the
        // checks run now (all but the few-second watch for other tabs), plus
        // the last Full Diagnostic's report when one ran this session. Captured
        // console logs are in `localStorage` above (miniCycle_console_logs).
        diagnostic: {
            now: formatFindings(collectFindings(null)),
            lastFull: getLastDiagnosticReport()
        },
        capturedLogs: (() => {
            try { return getDeps().consoleCapture?.getConsoleCaptureStats?.() || null; }
            catch (e) { return null; }
        })()
    };

    const blob = new Blob([JSON.stringify(debugData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    appendToTestResults(`Debug package exported successfully\n`);
    appendToTestResults(`File: ${filename}\n\n`);

    showNotification(getLabel('notify.debugPackageExported'), "success", UI_TIMEOUTS.NOTIFICATION_LONG);
}

// Test data patterns to detect and remove.
//
// IDS ONLY, deliberately. Users never type cycle keys — the app derives them —
// so an id match cannot be a real routine. Title matching was removed (Aug 2026):
// it deleted any routine literally named "Main Cycle", "Test Cycle" or "Test
// Routine", and "Main Cycle" is a plausible name in an app built on cycles. No
// detection was lost: the fixture in tests/testHelpers.js carries the id
// ('cycle-main') alongside the name, so ids alone still match it.
//
// A `taskPatterns` list (/^test task/i, /^sample task/i, /^[TEST]/i) also lived
// here, unread by any code. It was removed rather than left loaded next to the
// consumer of its siblings — wired up the way cycleNames was, it would have
// deleted user tasks named "Test task" or "Sample task".
//
// The leak this cleanup was written for is closed anyway: the in-app runner now
// runs on test.minicycle.app with browser-isolated storage (see coreBoot.js), so
// fixtures can no longer reach real data. This only matters for profiles that
// predate that change.
const TEST_DATA_PATTERNS = {
    cycleIds: ['cycle-main', 'test-cycle', 'test_cycle']
};

/**
 * Check if a cycle appears to be test data. Matches the key OR the title: test
 * fixtures used to be keyed by name ("test-cycle"), and since routines are keyed
 * by generated id the name only survives in `title`.
 * @param {string} cycleId - Cycle ID (the routine's key)
 * @param {Object} [routine] - The routine, for its title
 * @returns {boolean} True if cycle appears to be test data
 */
function isTestDataCycle(cycleId, routine) {
    return TEST_DATA_PATTERNS.cycleIds.includes(cycleId)
        || (typeof routine?.title === 'string' && TEST_DATA_PATTERNS.cycleIds.includes(routine.title));
}

/**
 * Find test-data cycles WITHOUT mutating — the confirmation below has to name
 * what it is about to delete, which means scanning before the repair pass.
 * @param {Object} data - Schema 2.5 `data` object
 * @returns {Array<{id: string, label: string}>}
 */
export function scanTestDataCycles(data) {
    const found = [];
    for (const cycleId of Object.keys(data?.routine || {})) {
        const cycle = data.routine[cycleId];
        if (!isTestDataCycle(cycleId, cycle)) continue;
        found.push({ id: cycleId, label: cycle?.title || cycle?.name || cycleId });
    }
    return found;
}

/**
 * Build a replacement id for a task the repair pass found without one.
 *
 * Must be a STRING in the shape taskUtils generates. This was previously
 * `Date.now() + Math.floor(Math.random() * 1000) + index` — arithmetic, so it
 * produced a NUMBER. Real ids are strings, and two subsystems filter on the
 * type: undoRedoManager's snapshot sanitizer keeps only tasks whose
 * `typeof id === 'string'`, and the .mcyc importer requires a string matching
 * /^[A-Za-z0-9._:-]{1,64}$/. A task "repaired" with a numeric id was therefore
 * schema-shaped but silently dropped from undo history AND from exports —
 * the repair quietly made it worse (fixed Aug 2026).
 *
 * @param {number} index - Task position, for uniqueness within one repair pass
 * @returns {string} Task id
 */
export function generateRepairedTaskId(index) {
    return `task-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Repair data issues automatically
 */
export function repairData() {
    const deps = getDeps();
    appendToTestResults("Repairing Data Issues...\n");
    showNotification(getLabel('notify.analysisRepairing'), "warning", UI_TIMEOUTS.NOTIFICATION_LONG);

    {
        // A tab not connected to its data (another tab reset or replaced it)
        // has a document in storage and none loaded. Its saves are skipped, so
        // a repair here changes nothing — and the report, built from what the
        // skipped step found, used to say "data is healthy" without having
        // looked (Dec 2026, four tabs and a factory reset). Say so instead.
        let storedRaw = null;
        try { storedRaw = localStorage.getItem(STORAGE_KEYS.DATA); } catch (e) { /* storage blocked — treated as nothing saved */ }
        if (deps.AppState && deps.AppState.isReady?.() !== true && storedRaw) {
            appendToTestResults(`${getLabel('diagnostic.repairNotConnected')}\n\n`);
            showNotification(getLabel('diagnostic.repairNotConnected'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
            return;
        }

        let state = deps.AppState?.get?.();

        // If AppState not available, try reading localStorage directly as diagnostic
        if (!state) {
            console.warn('⚠️ Repair: AppState.get() returned null, trying localStorage directly');
            appendToTestResults("AppState not available, reading localStorage directly...\n");

            try {
                const rawData = localStorage.getItem(STORAGE_KEYS.DATA);
                if (rawData) {
                    state = JSON.parse(rawData);
                    appendToTestResults(`Found data in localStorage (${rawData.length} chars)\n`);
                }
            } catch (e) {
                console.error('❌ Repair: Failed to read localStorage:', e);
            }
        }

        if (!state) {
            appendToTestResults("No state data available\n\n");
            return;
        }

        const repairs = [];
        const testDataFound = [];
        const useLocalStorage = !deps.AppState?.update;

        // Helper to perform repairs on data object
        function performRepairs(data, appState) {
            // FIRST: Detect and remove test data
            const allCycleIds = Object.keys(data.routine || {});
            for (const cycleId of allCycleIds) {
                const cycle = data.routine[cycleId];
                if (isTestDataCycle(cycleId, cycle)) {
                    testDataFound.push(`"${cycle.title || cycle.name || cycleId}" (id: ${cycleId})`);
                    delete data.routine[cycleId];
                    repairs.push(`Removed test data cycle: "${cycle.title || cycleId}"`);

                    // If this was the active cycle, we'll fix that below
                    if (appState?.activeRoutineId === cycleId) {
                        appState.activeRoutineId = null;
                    }
                }
            }

            // Fix missing cycles object
            if (!data.routine || typeof data.routine !== 'object') {
                data.routine = {};
                repairs.push("Created missing cycles object");
            }

            // Fix corrupted cycles
            const cycleIds = Object.keys(data.routine);
            for (const cycleId of cycleIds) {
                const cycle = data.routine[cycleId];

                if (!cycle || typeof cycle !== 'object' || Array.isArray(cycle)) {
                    delete data.routine[cycleId];
                    repairs.push(`Removed corrupted cycle: ${cycleId}`);
                    continue;
                }

                if (!cycle.tasks || !Array.isArray(cycle.tasks)) {
                    cycle.tasks = [];
                    repairs.push(`Fixed missing tasks array in "${cycle.title || cycleId}"`);
                }

                if (!cycle.title || typeof cycle.title !== 'string') {
                    cycle.title = cycleId;
                    repairs.push(`Fixed missing title for cycle ${cycleId}`);
                }

                // (A `mode` field was "repaired" in here until Dec 2026: routines
                // have no such field since 2.6 — the mode is autoReset +
                // deleteCheckedTasks — so every run reported a repair for every
                // routine and wrote a dead field into it.)

                const validTasks = [];
                const seenIds = new Set();
                cycle.tasks.forEach((task, index) => {
                    if (!task || typeof task !== 'object') {
                        repairs.push(`Removed corrupted task at index ${index} in "${cycle.title}"`);
                        return;
                    }

                    if (task.id === undefined || task.id === null) {
                        task.id = generateRepairedTaskId(index);
                        repairs.push(`Generated unique ID for task in "${cycle.title}"`);
                    } else if (seenIds.has(task.id)) {
                        // A second task with the same id: completing, editing or
                        // undoing one acts on the other. The first keeps the id
                        // (and any recurring template filed under it).
                        task.id = generateRepairedTaskId(index);
                        repairs.push(getLabel('diagnostic.repairDuplicateId', { vars: { routine: cycle.title, task: task.text } }));
                    }
                    seenIds.add(task.id);

                    if (!task.text || typeof task.text !== 'string') {
                        task.text = task.text ? String(task.text) : `Task ${task.id}`;
                        repairs.push(`Fixed invalid text for task ${task.id}`);
                    }

                    if (typeof task.completed !== 'boolean') {
                        task.completed = false;
                        repairs.push(`Fixed missing completed status for "${task.text}"`);
                    }

                    const autoClear = getAutoClearSettings(task);
                    if (!autoClear || typeof autoClear !== 'object') {
                        setAutoClearSettings(task, null, cycle, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS);
                    }

                    validTasks.push(task);
                });

                cycle.tasks = validTasks;
            }

            // Fix active cycle reference
            const activeCycleKey = appState?.activeRoutineId;
            // None open while routines exist: every Add fails with "No active
            // cycle found". Open the first one (the Full Diagnostic reports it).
            if (appState && !activeCycleKey && Object.keys(data.routine).length > 0) {
                appState.activeRoutineId = Object.keys(data.routine)[0];
                repairs.push(getLabel('diagnostic.repairOpenedRoutine', { vars: { routine: data.routine[appState.activeRoutineId]?.title || appState.activeRoutineId } }));
            }
            if (activeCycleKey) {
                const activeCycleExists = data.routine[activeCycleKey];
                if (!activeCycleExists) {
                    const availableCycles = Object.keys(data.routine);
                    if (availableCycles.length > 0) {
                        appState.activeRoutineId = availableCycles[0];
                        repairs.push(`Fixed invalid activeCycle reference`);
                    } else {
                        appState.activeRoutineId = null;
                        repairs.push("Cleared activeCycle (no routines exist)");
                    }
                }
            }

            // (A "missing settings" repair stood here until Dec 2026. It looked
            // for `data.settings`, but settings are at the top of the document
            // (state.settings), so it "repaired" on every run, reported a
            // repair that was not one, and wrote an empty object nothing reads.)
        }

        // Report what the repair pass did (called after repairs are applied).
        const reportResults = () => {
            appendToTestResults(`Data Repair Complete:\n`);
            appendToTestResults(`- Total repairs: ${repairs.length}\n`);

            if (testDataFound.length > 0) {
                appendToTestResults(`- Test data removed: ${testDataFound.length} cycle(s)\n`);
                testDataFound.forEach(t => appendToTestResults(`  - ${t}\n`));
            }

            if (repairs.length > 0) {
                appendToTestResults(`- Repair details:\n`);
                repairs.forEach(r => appendToTestResults(`  - ${r}\n`));
            } else {
                appendToTestResults(`- ${getLabel('notify.analysisNoRepairs')}\n`);
            }
            appendToTestResults("\n");

            if (testDataFound.length > 0) {
                showNotification(getLabel('diagnostic.repairDoneWithTestData', { vars: { removed: testDataFound.length, count: repairs.length } }), "success", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
            } else if (repairs.length > 0) {
                showNotification(getLabel('diagnostic.repairDone', { count: repairs.length, vars: { count: repairs.length } }), "success", UI_TIMEOUTS.NOTIFICATION_LONG);
            } else {
                showNotification(getLabel('notify.analysisNoRepairs'), "success", UI_TIMEOUTS.NOTIFICATION_SHORT);
            }
        };

        // Everything below MUTATES. Snapshot first, then (if routines are about
        // to be deleted) get explicit consent naming them — this button ships in
        // the Diagnostics modal behind a plain Settings button, so the person
        // clicking it is someone who already thinks their data is broken.
        const applyRepairs = async () => {
            if (useLocalStorage) {
                appendToTestResults("Using localStorage fallback for repairs...\n");
                performRepairs(state.data, state.appState);

                // Save back to localStorage. NOTE: this branch bypasses AppState
                // and therefore undo — it only runs when AppState.update is
                // unavailable, and the backup above is the recovery path.
                try {
                    state.metadata = state.metadata || {};
                    state.metadata.lastModified = Date.now();
                    localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(state));
                } catch (e) {
                    console.error('❌ Repair: Failed to save to localStorage:', e);
                    appendToTestResults(`ERROR: Failed to save repairs: ${e.message}\n`);
                }
            } else {
                // Awaited, and checked: update() skips its producer when the
                // state is not ready, and the report below is built from what
                // the producer found — so a skipped repair read as "healthy".
                let ran = false;
                await deps.AppState.update(appState => {
                    ran = true;
                    performRepairs(appState.data, appState.appState);
                }, true);
                if (!ran) {
                    appendToTestResults(`${getLabel('diagnostic.repairNotSaved')}\n\n`);
                    showNotification(getLabel('diagnostic.repairNotSaved'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
                    return;
                }
            }
            reportResults();
        };

        // Snapshot before touching anything. If the backup can't be written we
        // ABORT rather than delete unrecoverably — matches dataRecovery's
        // snapshot-before-repair discipline.
        const backupThenApply = async () => {
            try {
                const backupFn = deps.backupManager?.createManualBackup;
                if (typeof backupFn === 'function') {
                    await deps.backupManager.createManualBackup('Before data repair');
                    appendToTestResults("Backup saved: \"Before data repair\"\n");
                } else {
                    console.warn('⚠️ Repair: backupManager unavailable — aborting to protect data');
                    appendToTestResults("ABORTED: no backup available — nothing was changed.\n");
                    showNotification(getLabel('notify.analysisBackupFailed'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
                    return;
                }
            } catch (e) {
                console.error('❌ Repair: backup failed:', e);
                appendToTestResults(`ABORTED: backup failed (${e.message}) — nothing was changed.\n`);
                showNotification(getLabel('notify.analysisBackupFailed'), "error", UI_TIMEOUTS.NOTIFICATION_LONG);
                return;
            }
            await applyRepairs();
        };

        // safeShowConfirmationModal answers via `callback` on the real modal but
        // RETURNS a promise on its confirm() fallback. Normalize both into one
        // single-settle promise so neither path can answer twice or not at all.
        const askConfirm = (options) => new Promise(resolve => {
            let settled = false;
            const done = (value) => { if (!settled) { settled = true; resolve(!!value); } };
            const returned = safeShowConfirmationModal({ ...options, callback: done });
            if (returned && typeof returned.then === 'function') returned.then(done);
        });

        const pendingRemovals = scanTestDataCycles(state.data);
        if (pendingRemovals.length > 0) {
            askConfirm({
                title: getLabel('modal.repairDataTitle'),
                message: getLabel('modal.repairDataMessage', {
                    vars: {
                        count: pendingRemovals.length,
                        names: pendingRemovals.map(c => `• ${c.label}`).join('\n')
                    }
                }),
                confirmText: getLabel('modal.repairDataConfirm'),
                destructive: true
            }).then(confirmed => {
                if (!confirmed) {
                    appendToTestResults("Repair cancelled — nothing was changed.\n");
                    showNotification(getLabel('notify.analysisRepairCancelled'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
                    return;
                }
                backupThenApply();
            });
            return;
        }

        // Nothing would be deleted — the remaining repairs only fix malformed
        // fields and drop non-object junk. Still backed up.
        backupThenApply();
    }
}

