/**
 * miniCycle Recurring Tasks - Watcher/Scheduler
 *
 * Handles watching for recurring tasks that need to be recreated,
 * catching up on missed tasks, and setting up interval-based checks.
 *
 * Features:
 * - Periodic checking for tasks due to respawn
 * - Catchup logic for missed recurring tasks
 * - Configurable check intervals
 * - Respawn limit enforcement
 *
 * @module recurring/recurringWatcher
 * @version 1.0.0
 * @see {@link module:recurring/recurringCore} - Core calculation logic
 * @see {@link module:recurring/recurringPanel} - UI management
 */

/**
 * @typedef {import('../core/types.js').Task} Task
 * @typedef {import('../core/types.js').Cycle} Cycle
 * @typedef {import('../core/types.js').RecurringSettings} RecurringSettings
 */

import { createDIModule, optional } from '../core/diBase.js';
import { INTERVALS, DEFAULT_RECURRING_DELETE_SETTINGS, LIMITS, UI_TIMEOUTS, LOCK_NAMES } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { autoClearFields, getActiveRoutineId, getAutoClearSettings, getRoutine } from '../utils/cycleMode.js';
import { priorityFields } from '../utils/priorityLevel.js';
import { announce } from '../utils/announce.js';
import { createHistoryEvent, appendHistoryEvent } from '../utils/historyEvents.js';
import { taskPluginFields } from '../utils/pluginData.js';
import { isRecurringPinned } from './recurringTemplate.js';
import { computeUncheckIntro, ensureUncheckIntro, markUncheckIntroSaid, readUncheckIntro } from './recurringUncheckIntro.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('RecurringWatcher', {
    appInit: optional(null),
    AppState: optional(null),
    updateAppState: optional(null),
    showNotification: optional(null),
    refreshUIFromState: optional(null),
    now: optional(null),
    setInterval: optional(null),
    clearInterval: optional(null),
    isEnabled: optional(null),
    // Functions from sibling modules (injected to avoid circular imports)
    calculateNextOccurrence: optional(null),
    shouldRecreateRecurringTask: optional(null)
});

// Late-binding deps via Proxy
const Deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Configure dependencies for the watcher module
 * @param {Object} overrides - Dependency overrides
 * @returns {void}
 */
export function setRecurringWatcherDependencies(overrides = {}) {
    di.setDependencies(overrides);
}

/**
 * Ensure a dependency is available
 */
function assertInjected(name, value) {
    if (value == null) {
        throw new Error(`recurringWatcher: missing required dependency '${name}'. Call setRecurringWatcherDependencies() first.`);
    }
}

/**
 * Commit a watcher-driven state mutation WITHOUT it entering undo history.
 *
 * Recurring recreations (and wake-time catch-up) are SYSTEM actions, not user
 * actions. The undo wrapper snapshots every AppState.update during normal operation;
 * passing { system: true } tells the wrapper to skip the snapshot for THIS call.
 * Without it, a user's next Undo removes the system-created task, which then silently
 * reappears on the next tick. See docs/archive/ARCHITECTURE_REVIEW_FINDINGS.md §1.2.
 *
 * The intent travels with the call rather than via the shared
 * AppGlobalState.isSystemMutation flag — the flag guarded an await window, so a
 * user update interleaving mid-commit was mis-tagged as system and silently lost
 * its undo snapshot (review F-005).
 *
 * @param {Function} producer - AppState update producer
 * @param {boolean} immediate - Immediate-save flag passed through to updateAppState
 * @returns {Promise<*>}
 */
async function commitSystemUpdate(producer, immediate) {
    return await Deps.updateAppState(producer, immediate, { system: true });
}

/** True while a boot-time spawn has a UI refresh queued behind app-ready. */
let _refreshQueuedForAppReady = false;

/**
 * Refresh the task list after a spawn — but never before the app is ready.
 *
 * setupRecurringWatcher() runs its first pass inside recurringIntegration's
 * init (phase 4), so a template already due at launch spawns DURING BOOT. A
 * next-tick refresh then re-renders before the later-phase providers exist:
 * TaskRenderer's updateProgressBar (cycleCompletion) and updateMainMenuHeader
 * (menuManager) resolve to null and silently do nothing (measured Nov 2026,
 * under CPU load). So during boot the refresh waits for app-ready instead.
 *
 * Never AWAIT app-ready here: app-ready needs this phase-4 init to finish, so
 * awaiting it from inside would deadlock boot (the same trap as making
 * waitForCore() await isReady() — see CLAUDE.md, Boot Sequence). waitForApp()
 * times out and resolves false rather than hanging, and the refresh runs
 * either way, so the worst case is the old behaviour, later.
 *
 * Feature-checks isAppReady: appInit is an optional dep, and the unit tests
 * inject a stub with only waitForCore — those keep the next-tick refresh.
 * @returns {void}
 */
function scheduleUiRefresh() {
    const appInit = Deps.appInit;
    const bootInProgress = typeof appInit?.isAppReady === 'function' && !appInit.isAppReady();
    if (!bootInProgress) {
        setTimeout(() => { Deps.refreshUIFromState?.(); }, 0);
        return;
    }
    // Several spawns during boot share ONE refresh; it renders fresh state.
    if (_refreshQueuedForAppReady) return;
    _refreshQueuedForAppReady = true;
    appInit.waitForApp().finally(() => {
        // Cleared before the refresh, so a throwing refresh cannot pin the
        // latch and swallow every later boot-time refresh.
        _refreshQueuedForAppReady = false;
        Deps.refreshUIFromState?.();
    });
}

// ============================================================================
// MODULE STATE
// ============================================================================

let _recurringWatcherInitialized = false;
let _watcherIntervalId = null;
let _currentIntervalMs = null;
let _lastWatchTickMs = null;
let _taskLimitNotificationShown = false; // Prevent notification spam
let _visibilityChangeHandler = null; // Stored for cleanup

// ============================================================================
// TASK LIMIT HELPERS
// ============================================================================

/**
 * Check if adding tasks would exceed the cycle limit
 * @param {number} currentTaskCount - Current number of tasks in cycle
 * @param {number} tasksToAdd - Number of tasks to add
 * @returns {Object} { allowed: number, blocked: number, atLimit: boolean }
 */
function checkTaskLimit(currentTaskCount, tasksToAdd) {
    const limit = LIMITS.TASKS_PER_CYCLE;
    const availableSlots = Math.max(0, limit - currentTaskCount);
    const allowed = Math.min(tasksToAdd, availableSlots);
    const blocked = tasksToAdd - allowed;
    return {
        allowed,
        blocked,
        atLimit: currentTaskCount >= limit,
        availableSlots
    };
}

/**
 * Show notification about blocked recurring tasks due to limit
 * Only shows once per session to avoid spam
 * @param {number} blockedCount - Number of tasks blocked
 * @returns {void}
 */
function showTaskLimitNotification(blockedCount) {
    if (_taskLimitNotificationShown) return;
    _taskLimitNotificationShown = true;

    const taskWord = getLabel('noun.task', { count: blockedCount });
    Deps.showNotification?.(
        getLabel('notify.recurringLimitBlocked', { vars: { count: blockedCount, taskWord, limit: LIMITS.TASKS_PER_CYCLE } }),
        'warning',
        UI_TIMEOUTS.NOTIFICATION_PERSISTENT
    );
}

/**
 * Reset the task limit notification flag. Called when a recurring spawn
 * SUCCEEDS (space freed up — a future block is news again), so the
 * once-per-era guard in showTaskLimitNotification doesn't mute forever.
 */
function resetTaskLimitNotification() {
    _taskLimitNotificationShown = false;
}

// ============================================================================
// INTERVAL MANAGEMENT
// ============================================================================

/**
 * Switch the watcher interval (active 15s vs idle 2h — INTERVALS.RECURRING_WATCHER / INTERVALS.RECURRING_WATCHER_IDLE)
 * @param {boolean} hasTemplates - Whether recurring templates exist
 * @returns {void}
 */
function switchInterval(hasTemplates) {
    const targetInterval = hasTemplates
        ? INTERVALS.RECURRING_WATCHER
        : INTERVALS.RECURRING_WATCHER_IDLE;

    // Skip if already at the target interval
    if (_currentIntervalMs === targetInterval) {
        return;
    }

    // Clear existing interval
    if (_watcherIntervalId !== null && Deps.clearInterval) {
        Deps.clearInterval(_watcherIntervalId);
        _watcherIntervalId = null;
    }

    // Start new interval. The tick is async — without the catch, any rejection
    // becomes an unhandled-rejection per tick with no isolation.
    if (Deps.setInterval) {
        _watcherIntervalId = Deps.setInterval(() => {
            watchRecurringTasks().catch((tickError) => {
                console.warn('⚠️ Recurring watcher tick failed:', tickError?.message || tickError);
            });
        }, targetInterval);
        _currentIntervalMs = targetInterval;
    }
}

/**
 * Restart the watcher at active interval (15s)
 * Call this when a recurring template is created
 */
export function restartRecurringWatcher() {
    if (!_recurringWatcherInitialized) {
        return;
    }

    switchInterval(true);

    // Run an immediate check
    watchRecurringTasks();
}

// ============================================================================
// COUNT ENFORCEMENT
// ============================================================================

/**
 * Check if a template has reached its finite repeat limit.
 * @param {Object} template - Recurring template
 * @returns {boolean} True if the template's count limit is reached
 */
function isCountExhausted(template) {
    const settings = template.recurringSettings;
    if (!settings || settings.indefinitely !== false || !settings.count) return false;
    return (template.occurrenceCount ?? 0) >= settings.count;
}

/**
 * Whether a template's task, when its next time comes while it is still in
 * the list, is unchecked rather than left as it is (Dec 2026, the owner's
 * call): recurringSettings.uncheckWhenDue, the form's "Uncheck recurring
 * tasks still in the list when due" (Advanced). Missing reads as on — every
 * template from before the switch existed, and the built-in default.
 * @param {Object} template
 * @returns {boolean}
 */
function unchecksWhenDue(template) {
    return template?.recurringSettings?.uncheckWhenDue !== false;
}

/**
 * Build the template update after a spawn, enforcing count limits.
 * Increments occurrenceCount and nullifies nextScheduledOccurrence when exhausted.
 * @param {Object} template - Recurring template (not mutated)
 * @param {number} nowMs - Current timestamp in ms
 * @param {Function} calculateNextOccurrence - Next-occurrence calculator
 * @returns {Object} Updated template fields to merge
 */
function buildTemplateUpdate(template, nowMs, calculateNextOccurrence) {
    const newOccurrenceCount = (template.occurrenceCount ?? 0) + 1;
    const settings = template.recurringSettings;
    const isFinite = settings && settings.indefinitely === false && settings.count;
    const exhausted = isFinite && newOccurrenceCount >= settings.count;

    return {
        ...template,
        occurrenceCount: newOccurrenceCount,
        lastTriggeredTimestamp: nowMs,
        nextScheduledOccurrence: exhausted
            ? null
            : calculateNextOccurrence(settings, new Date(nowMs))
    };
}

// ============================================================================
// SHARED RECREATION ENGINE (used by both catch-up and the 15s watch)
// ============================================================================

/**
 * Build a recreated recurring-task INSTANCE from its template.
 *
 * RECREATION SAFETY POLICY — deleteWhenComplete override:
 * Templates may store deleteWhenComplete=false (persistent tasks the user wants to keep),
 * but a recreated instance is ALWAYS forced to deleteWhenComplete=true so it auto-cleans on
 * completion and can't accumulate duplicates. The template's stored preference is never
 * mutated — only the spawned instance is overridden.
 *
 * This is the single source of truth for the recreated-instance shape, shared by both the
 * wake-time catch-up and the 15s watcher (the only two paths that recreate a due task).
 * NOTE: activation (recurringActivation.js) and template-build (recurringSettingsApplicator.js)
 * intentionally build DIFFERENT shapes (different source object / preference-derived
 * deleteWhenComplete) and must NOT be folded in here.
 *
 * @param {Object} template - The recurring template
 * @returns {Object} A fresh task instance ready to push into the cycle
 */
function buildRecurringInstance(template) {
    const templateSettings = getAutoClearSettings(template);
    if (templateSettings && Object.values(templateSettings).some(value => value === false)) {
        console.debug(`⚠️ Template "${template.text}" keeps tasks in some mode; recreated instance forced to clear`);
    }
    // The same complete shape addTask stores (taskUtils), so routineLoader's
    // repair pass finds nothing to fix. A missing dueDate / schemaVersion was
    // "repaired" and SAVED by the next render — with two tabs open, the other
    // tab's redraw after every spawn wrote the document back (Nov 2026).
    return {
        text: template.text,
        completed: false,
        dueDate: template.dueDate ?? null,
        dueTime: template.dueDate ? (template.dueTime || null) : null,
        ...priorityFields(template),
        remindersEnabled: template.remindersEnabled === true,
        // Plugins' per-task values come back with the task (Task Timer's countdown length).
        ...taskPluginFields(template),
        recurring: true,
        id: template.id,
        recurringSettings: template.recurringSettings || {},
        schemaVersion: 2,
        // Always clears, in EVERY mode, whatever the template's map says (safety
        // override). Every mode, not just the current one: a recurring task's
        // pin is one choice for all modes, so a single false key would arrive
        // pinned — and paused — the moment it spawned.
        ...autoClearFields({
            settings: Object.fromEntries(
                Object.keys({ ...DEFAULT_RECURRING_DELETE_SETTINGS, ...templateSettings }).map(key => [key, true])
            ),
            defaults: DEFAULT_RECURRING_DELETE_SETTINGS
        })
    };
}

/**
 * Recreate every currently-due recurring task and advance its template.
 *
 * Shared engine for the two watcher entry points. Given the cycle's templates, it selects
 * the due ones, builds recreated instances, enforces the task limit, commits them as a
 * SYSTEM mutation (kept out of undo history — see §1.2 / commitSystemUpdate), refreshes the
 * UI, and fires the limit / count-exhaustion notifications. Returns stats so the caller can
 * report them (catch-up) or ignore them (watch).
 *
 * Eligibility shared by both callers: task not already present, has a next occurrence, count
 * not exhausted, and the occurrence is due (now ≥ nextScheduledOccurrence). The 15s watch
 * adds one extra gate via `extraEligibility` (re-validates the recurrence pattern); catch-up
 * passes none — a missed-while-closed occurrence is trusted without re-matching the pattern.
 *
 * ONE TAB AT A TIME. The decide-and-save runs under a Web Lock shared by every tab
 * (LOCK_NAMES.RECURRING_SPAWN), and re-reads the routine once it holds it, after
 * adopting any newer save another tab made (AppState.adoptNewerStoredData — that
 * tab's storage event may not have arrived yet). So when two tabs wake together,
 * the second one waits, finds the task already there and the template already
 * advanced, and does nothing. Without the lock both spawned and both saved: the
 * shared id kept it to one copy, but the later whole-document save replaced the
 * earlier one, and anything else the first tab had saved with it was lost
 * (measured Nov 2026: one write per tab; now one write in all).
 * Browsers without navigator.locks (Safari before 15.4) still adopt first; the
 * shared id remains the guarantee there.
 *
 * The lock is taken HERE, not in the two entry points: the watch calls catch-up
 * when it overslept, and a Web Lock is not re-entrant — the nested request
 * would wait forever for the one its own caller holds.
 *
 * @param {string} activeCycleId
 * @param {Object} templates - cycle.recurringTemplates as the caller read them
 * @param {Array} taskList - cycle.tasks as the caller read them
 * @param {Date} now
 * @param {(template: Object, tasks: Array) => boolean} [extraEligibility] - optional
 *   extra per-template gate, given the task list read under the lock
 * @returns {Promise<{added:number, addedNames:string[], unchecked:number, uncheckedNames:string[], updated:number, blocked:number}>}
 */
async function recreateDueTasks(activeCycleId, templates, taskList, now, extraEligibility) {
    return withRecurringSpawnLock(() => {
        const fresh = readRoutineAfterOtherTabs(activeCycleId);
        if (fresh === null) return { added: 0, addedNames: [], unchecked: 0, uncheckedNames: [], introHints: [], updated: 0, blocked: 0 };
        return spawnDueTasks(
            activeCycleId,
            fresh ? (fresh.recurringTemplates || {}) : templates,
            fresh ? (fresh.tasks || []) : taskList,
            now,
            extraEligibility
        );
    });
}

/**
 * Run `work` while holding the cross-tab recurring lock, or directly where the
 * browser has no Web Locks.
 * @template T
 * @param {() => Promise<T>} work
 * @returns {Promise<T>}
 */
function withRecurringSpawnLock(work) {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (!locks || typeof locks.request !== 'function') return work();
    return locks.request(LOCK_NAMES.RECURRING_SPAWN, work);
}

/**
 * The routine as it stands now, after adopting another tab's newer save.
 * @param {string} routineId
 * @returns {Object|null|undefined} the routine; null when it no longer exists
 *   (another tab deleted it); undefined when there is no AppState to read
 *   (unit tests with a bare stub), so the caller keeps what it was given
 */
function readRoutineAfterOtherTabs(routineId) {
    const appState = Deps.AppState;
    if (typeof appState?.get !== 'function') return undefined;
    if (typeof appState.adoptNewerStoredData === 'function') appState.adoptNewerStoredData();
    const state = appState.get();
    if (!state) return undefined;
    return getRoutine(state, routineId) || null;
}

/**
 * The decide-and-save body of recreateDueTasks, run under its lock.
 * @param {string} activeCycleId
 * @param {Object} templates
 * @param {Array} taskList
 * @param {Date} now
 * @param {(template: Object, tasks: Array) => boolean} [extraEligibility]
 * @returns {Promise<{added:number, updated:number, blocked:number}>}
 */
async function spawnDueTasks(activeCycleId, templates, taskList, now, extraEligibility) {
    const nowMs = now.getTime();
    const tasksToAdd = [];
    const templateUpdates = {};
    // Still in the list when it fell due (uncheckWhenDue on): unchecked when
    // checked, and either way its occurrence is taken — counted and the next
    // one scheduled — so a task left unchecked is not unchecked the moment it
    // is checked off later (its occurrence would still read as due).
    const tasksToUncheck = [];
    const occurrencesTakenInPlace = [];

    // The gates every due occurrence passes, in or out of the list. The watch's
    // pattern re-validation (extraEligibility) also refuses a task that is in
    // the list, so for one that is, it is asked about the list without it.
    const isDue = (template, tasksForEligibility) => template.paused !== true          // paused by the user (panel)
        && template.nextScheduledOccurrence != null                                     // finished / exhausted
        && !isCountExhausted(template)                                                  // count limit reached
        && nowMs >= template.nextScheduledOccurrence                                    // due
        && (!extraEligibility || extraEligibility(template, tasksForEligibility));       // watch: pattern re-validation

    Object.values(templates).forEach(template => {
        // Per-template isolation: one template with poisoned settings (bad
        // date leaf, malformed pattern) must not halt spawning for EVERY
        // template on every tick — eligibility re-validation and
        // calculateNextOccurrence both evaluate template data and can throw.
        // The bad template is skipped (and stays due for a later retry after
        // repair); the rest of the fleet keeps spawning.
        try {
            const instance = taskList.find(t => t.id === template.id);
            if (instance) {
                // Already in the list. Until Dec 2026 that held the schedule:
                // a checked task the cycle had not yet cleared (or a pinned
                // one) stayed checked past every occurrence.
                if (!unchecksWhenDue(template)) return;
                if (!isDue(template, taskList.filter(t => t.id !== template.id))) return;
                templateUpdates[template.id] = buildTemplateUpdate(template, nowMs, Deps.calculateNextOccurrence);
                if (instance.completed === true) tasksToUncheck.push(instance);
                else occurrencesTakenInPlace.push(instance);
                return;
            }
            if (!isDue(template, taskList)) return;

            tasksToAdd.push(buildRecurringInstance(template));
            templateUpdates[template.id] = buildTemplateUpdate(template, nowMs, Deps.calculateNextOccurrence);
        } catch (templateError) {
            console.warn(`⚠️ Skipping recurring template "${template?.text || template?.id}" — evaluation failed:`, templateError?.message || templateError);
        }
    });

    // Only add tasks up to the limit (templates are NOT deleted — they just won't spawn)
    const limitCheck = checkTaskLimit(taskList.length, tasksToAdd.length);
    const tasksToActuallyAdd = tasksToAdd.slice(0, limitCheck.allowed);

    // A BLOCKED spawn must not consume its occurrence (boot-review tally
    // correction): only templates whose task actually made it in get their
    // occurrenceCount/nextScheduledOccurrence advanced. Blocked templates stay
    // due and retry on later ticks/catch-ups until space frees up — previously
    // they advanced anyway, silently losing the occurrence (and burning
    // finite-count templates toward exhaustion on tasks that never existed).
    const addedIds = new Set([...tasksToActuallyAdd, ...tasksToUncheck, ...occurrencesTakenInPlace].map(t => t.id));
    const committedUpdates = {};
    Object.entries(templateUpdates).forEach(([templateId, updatedTemplate]) => {
        if (addedIds.has(templateId)) committedUpdates[templateId] = updatedTemplate;
    });

    let uncheckedNames = [];
    const introHints = [];
    if (tasksToActuallyAdd.length > 0 || Object.keys(committedUpdates).length > 0) {
        assertInjected('updateAppState', Deps.updateAppState);

        await commitSystemUpdate(draft => {
            const cycle = getRoutine(draft, activeCycleId);
            // Due again while still in the list: unchecked here, in the same
            // system write (no Undo step: the schedule did it, not the user).
            const unchecked = [];
            let pinnedUnchecked = false;
            tasksToUncheck.forEach(({ id }) => {
                const task = cycle.tasks.find(t => t.id === id);
                if (task && task.completed === true) {
                    if (isRecurringPinned(cycle, id)) pinnedUnchecked = true;
                    task.completed = false;
                    unchecked.push(task.text);
                }
            });
            uncheckedNames = unchecked;
            // A returning user hears once, with the first notice that unchecks,
            // that this is new — and, if they pinned recurring tasks to hold
            // them, that a pin no longer does (recurringUncheckIntro). Marked
            // said in this same write, so a second tab cannot say it again.
            const intro = unchecked.length > 0 ? readUncheckIntro(draft.settings) : null;
            if (intro?.introOwed) {
                introHints.push('intro');
                markUncheckIntroSaid(draft, 'introOwed');
            }
            if (intro?.pinOwed && pinnedUnchecked) {
                introHints.push('pin');
                markUncheckIntroSaid(draft, 'pinOwed');
            }
            // Put each instance back where its template says it sat (recorded when
            // the previous instance was removed, or at activation/import). Ascending
            // order so earlier inserts shift later targets correctly; a template with
            // no position, or one past the end, appends — the old behaviour.
            const positionOf = (taskData) => {
                const p = templates[taskData.id]?.position;
                return Number.isInteger(p) && p >= 0 ? p : Number.MAX_SAFE_INTEGER;
            };
            [...tasksToActuallyAdd]
                .sort((a, b) => positionOf(a) - positionOf(b))
                .forEach(taskData => {
                    const at = Math.min(positionOf(taskData), cycle.tasks.length);
                    cycle.tasks.splice(at, 0, { ...taskData, dateCreated: now.toISOString() });
                });
            Object.entries(committedUpdates).forEach(([templateId, updatedTemplate]) => {
                cycle.recurringTemplates[templateId] = updatedTemplate;
            });
            // In this routine's History, in this same system write (no Undo
            // step): a reset logs a recurring task leaving ("Recurring Tasks
            // Removed"), and until Dec 2026 nothing logged it coming back, so
            // History showed only half of what the schedule did. Names capped
            // as the reset's are (LIMITS.HISTORY_EVENT_TASK_NAMES); the count
            // is exact. Words snapshotted in the routine's theme.
            const count = tasksToActuallyAdd.length;
            if (count > 0) {
                appendHistoryEvent(cycle, createHistoryEvent('recurring_tasks_returned', {
                    count,
                    taskNames: tasksToActuallyAdd.map(t => t.text).filter(Boolean).slice(0, LIMITS.HISTORY_EVENT_TASK_NAMES),
                    _taskNoun: getLabel('noun.task', { count, routineId: activeCycleId }),
                    _eventLabel: getLabel('history.recurringTasksReturned', { count, routineId: activeCycleId })
                }));
            }
            if (unchecked.length > 0) {
                appendHistoryEvent(cycle, createHistoryEvent('recurring_tasks_unchecked', {
                    count: unchecked.length,
                    taskNames: unchecked.filter(Boolean).slice(0, LIMITS.HISTORY_EVENT_TASK_NAMES),
                    _taskNoun: getLabel('noun.task', { count: unchecked.length, routineId: activeCycleId }),
                    _eventLabel: getLabel('history.recurringTasksUnchecked', { count: unchecked.length, routineId: activeCycleId })
                }));
            }
        }, true); // Immediate save

        // Refresh DOM on the next tick — or after app-ready, if this spawn ran during boot
        scheduleUiRefresh();
        notifyExhaustedTemplates(committedUpdates);

        // A successful spawn means space freed up — end the "blocked era" so
        // the next block (if any) notifies again.
        resetTaskLimitNotification();
    }

    // Blocked templates now retry every tick, so the limit notification leans
    // on showTaskLimitNotification's once-per-era guard — without it the watch
    // would nag every 15 seconds until the user deletes a task. (Outside the
    // commit guard: when EVERYTHING is blocked there is no commit, but the
    // user still needs to hear it once.)
    if (limitCheck.blocked > 0) {
        showTaskLimitNotification(limitCheck.blocked);
    }

    return {
        added: tasksToActuallyAdd.length,
        addedNames: tasksToActuallyAdd.map(t => t.text),
        unchecked: uncheckedNames.length,
        uncheckedNames,
        introHints,
        updated: Object.keys(committedUpdates).length,
        blocked: limitCheck.blocked
    };
}

/**
 * The notice for recurring tasks the schedule brought back and/or unchecked
 * (Dec 2026): catch-up names both, apart ("Added missed recurring task: A ·
 * Recurring task unchecked as scheduled: B"); the live watch, which adds silently, only the
 * unchecked ones. Named when few, counted when many (namedList).
 * @param {{added: number, addedNames: string[], unchecked: number, uncheckedNames: string[]}} stats
 * @param {{includeAdded: boolean}} options
 * @returns {string|null} null when there is nothing to say
 */
function recurringScheduleNotice(stats, { includeAdded }) {
    const parts = [];
    if (includeAdded && stats.added > 0) {
        const taskWord = getLabel('noun.task', { count: stats.added });
        const names = namedList(stats.addedNames);
        parts.push(names
            ? getLabel('notify.recurringMissedAddedNamed', { vars: { taskWord, names } })
            : getLabel('notify.recurringMissedAdded', { vars: { count: stats.added, taskWord } }));
    }
    if (stats.unchecked > 0) {
        const taskWord = getLabel('noun.task', { count: stats.unchecked });
        const names = namedList(stats.uncheckedNames);
        parts.push(names
            ? getLabel('notify.recurringUncheckedNamed', { vars: { names, taskWord } })
            : getLabel('notify.recurringUnchecked', { vars: { count: stats.unchecked, taskWord } }));
    }
    if (!parts.length) return null;
    return parts.length === 2 ? getLabel('notify.recurringScheduleBoth', { vars: { first: parts[0], second: parts[1] } }) : parts[0];
}

/**
 * Show the schedule's notice, with the one-time explanations under it for a
 * returning user (stats.introHints, set in the write that unchecked).
 * @param {string} message
 * @param {{introHints?: string[]}} stats
 * @returns {void}
 */
function showRecurringScheduleNotice(message, stats) {
    assertInjected('showNotification', Deps.showNotification);
    // A catch-up at launch runs during boot, under the loading screen: wait
    // for the app (as scheduleUiRefresh does), or the notice spends its time
    // — the first one with a one-time line under it — behind the loader.
    const appInit = Deps.appInit;
    if (typeof appInit?.isAppReady === 'function' && !appInit.isAppReady() && typeof appInit.waitForApp === 'function') {
        appInit.waitForApp().finally(() => showRecurringScheduleNoticeNow(message, stats));
        return;
    }
    showRecurringScheduleNoticeNow(message, stats);
}

/** @see showRecurringScheduleNotice */
function showRecurringScheduleNoticeNow(message, stats) {
    const hints = [];
    if ((stats.introHints || []).includes('intro')) hints.push({ message: getLabel('notify.recurringUncheckIntro', { vars: { moreOptions: getLabel('recurring.showAdvanced') } }), icon: 'info-circle' });
    if ((stats.introHints || []).includes('pin')) hints.push({ message: getLabel('notify.recurringPinIntro'), icon: 'pause' });
    Deps.showNotification(message, 'info',
        hints.length ? UI_TIMEOUTS.RECURRING_UNCHECK_INTRO : UI_TIMEOUTS.RECURRING_SCHEDULE_NOTICE,
        hints.length ? { icon: 'clock', hint: hints } : { icon: 'clock' });
}

/**
 * The respawned tasks' names as one phrase, or null when there are more than
 * LIMITS.RECURRING_NAMED_MAX (then the message counts them instead).
 * @param {string[]} names
 * @returns {string|null}
 */
function namedList(names) {
    const list = (names || []).filter(Boolean);
    if (!list.length || list.length > LIMITS.RECURRING_NAMED_MAX) return null;
    return list.join(', ');
}

// ============================================================================
// CATCH-UP LOGIC
// ============================================================================

/**
 * Catch up on missed recurring tasks
 * Adds tasks that should have appeared while tab was inactive
 * Each template only creates ONE task, even if multiple occurrences were missed
 *
 * RECREATION SAFETY POLICY — deleteWhenComplete override:
 * Templates may store deleteWhenComplete=false (persistent tasks the user wants to keep).
 * However, recreated instances are ALWAYS forced to deleteWhenComplete=true to prevent
 * duplicate accumulation. The template's stored preference is never mutated — only the
 * spawned instance is overridden. This ensures that if a persistent task is deleted by
 * the user, the recreated copy auto-cleans on completion rather than lingering.
 *
 * @returns {Promise<Object>} Stats { added: number, updated: number, blocked: number }
 */
export async function catchUpMissedRecurringTasks() {

    // Check feature flag
    assertInjected('isEnabled', Deps.isEnabled);
    if (!Deps.isEnabled()) {
        return { added: 0, updated: 0 };
    }

    // Wait for core systems to be ready
    await Deps.appInit?.waitForCore();

    // Read from AppState. The AppState Proxy is always truthy, so `?.get()` can't
    // short-circuit when it's torn down — guard on `get` being a function instead.
    // This is the path the switch-back-to-tab (visibilitychange) handler hits.
    const getState = Deps.AppState?.get;
    if (typeof getState !== 'function') {
        console.warn('⚠️ Recurring catch-up skipped — AppState not ready');
        return { added: 0, updated: 0 };
    }
    const state = Deps.AppState.get();
    const activeCycleId = getActiveRoutineId(state);

    if (!activeCycleId) {
        console.warn('⚠️ No active cycle ID found for catch-up');
        return { added: 0, updated: 0 };
    }

    const cycleData = getRoutine(state, activeCycleId);
    if (!cycleData) {
        console.warn('⚠️ No active cycle found for catch-up');
        return { added: 0, updated: 0 };
    }

    const templates = cycleData.recurringTemplates || {};
    const taskList = cycleData.tasks || [];

    if (!Object.keys(templates).length) {
        return { added: 0, updated: 0 };
    }

    assertInjected('now', Deps.now);
    const now = new Date(Deps.now());

    // Catch-up trusts a missed-while-closed occurrence — it recreates WITHOUT re-validating
    // the recurrence pattern (no extraEligibility gate) and reports how many it added.
    const stats = await recreateDueTasks(activeCycleId, templates, taskList, now);

    // Named when few (Nov 2026): "Added 1 missed recurring task" never said which.
    // Since Dec 2026 also the ones unchecked because they were due again.
    const message = recurringScheduleNotice(stats, { includeAdded: true });
    if (message) showRecurringScheduleNotice(message, stats);

    return stats;
}

// ============================================================================
// WATCH LOGIC
// ============================================================================

/**
 * Watch recurring tasks and recreate them when due
 * Runs as part of the 15-second interval check
 *
 * Applies the same RECREATION SAFETY POLICY as catchUpMissedRecurringTasks:
 * recreated instances always have deleteWhenComplete=true regardless of the
 * template's stored preference, preventing duplicate task accumulation.
 */
export async function watchRecurringTasks() {

    // Check feature flag
    assertInjected('isEnabled', Deps.isEnabled);
    if (!Deps.isEnabled()) {
        return;
    }

    // Wait for core systems
    await Deps.appInit?.waitForCore();

    // Read from AppState
    assertInjected('AppState', Deps.AppState);

    const state = Deps.AppState?.get();
    const activeCycleId = getActiveRoutineId(state);

    if (!activeCycleId) {
        console.warn('⚠️ No active cycle ID found for recurring task watch');
        return;
    }

    const cycleData = getRoutine(state, activeCycleId);
    if (!cycleData) {
        console.warn('⚠️ No active cycle found for recurring task watch');
        return;
    }

    const templates = cycleData.recurringTemplates || {};
    const taskList = cycleData.tasks || [];
    const hasTemplates = Object.keys(templates).length > 0;

    // Dynamic interval: slow down when no templates, speed up when templates exist
    switchInterval(hasTemplates);

    if (!hasTemplates) {
        return;
    }

    assertInjected('now', Deps.now);
    const now = new Date(Deps.now());

    // OVERSLEEP DETECTION (recurring review Finding B): the pattern gate below
    // requires the current time to MATCH the schedule (exact minute for timed
    // tasks) — correct for a live 15s cadence, but timers don't tick through
    // device sleep or a frozen tab. If the polls resume after the scheduled
    // minute, every tick answers "not now" until the next day, and a
    // visible→visible sleep fires no visibilitychange to trigger catch-up.
    // When the gap since the last tick shows we overslept, delegate this tick
    // to catch-up, which trusts the timestamp (and tells the user).
    const nowMsForGap = now.getTime();
    const expectedGapMs = _currentIntervalMs || INTERVALS.RECURRING_WATCHER;
    const overslept = _lastWatchTickMs !== null
        && (nowMsForGap - _lastWatchTickMs) > expectedGapMs * LIMITS.RECURRING_OVERSLEEP_FACTOR;
    _lastWatchTickMs = nowMsForGap;
    if (overslept) {
        await catchUpMissedRecurringTasks();
        return;
    }

    // The 15s watch re-validates the recurrence pattern (slow path) before recreating, so a
    // task only spawns when it genuinely matches now. Recreation is visually silent (no
    // notification) but spoken by name: the task list is not a live region, so without this
    // a screen-reader user never learned a task had come back.
    assertInjected('shouldRecreateRecurringTask', Deps.shouldRecreateRecurringTask);
    const stats = await recreateDueTasks(
        activeCycleId, templates, taskList, now,
        (template, tasks) => Deps.shouldRecreateRecurringTask(template, tasks, now)
    );
    if (stats.added > 0) {
        const taskWord = getLabel('noun.task', { count: stats.added });
        const names = namedList(stats.addedNames);
        announce(names
            ? getLabel('accessibility.recurringTasksBack', { vars: { taskWord, names } })
            : getLabel('accessibility.recurringTasksBackCount', { vars: { count: stats.added, taskWord } }));
    }
    // A task coming back is plain to see; one unchecking under the user's
    // finger is not, so that one says so (a notification, which is spoken too).
    const unchecked = recurringScheduleNotice(stats, { includeAdded: false });
    if (unchecked) showRecurringScheduleNotice(unchecked, stats);
}

// ============================================================================
// COUNT EXHAUSTION NOTIFICATION
// ============================================================================

/**
 * Show notification for templates that just reached their count limit
 * @param {Object} templateUpdates - Map of templateId → updated template
 * @returns {void}
 */
function notifyExhaustedTemplates(templateUpdates) {
    Object.values(templateUpdates).forEach(updated => {
        if (updated.nextScheduledOccurrence !== null) return;
        const settings = updated.recurringSettings;
        if (!settings) return;

        const countFinished = settings.indefinitely === false && settings.count
            && (updated.occurrenceCount ?? 0) >= settings.count;

        if (countFinished) {
            Deps.showNotification?.(
                getLabel('notify.recurringCountFinished', { vars: { taskName: updated.text, count: settings.count } }),
                'info',
                UI_TIMEOUTS.NOTIFICATION_LONG,
                { icon: 'repeat' }
            );
        } else if (settings.untilDate) {
            // Null next without a reached count = the calculator clamped at the
            // end date: this spawn was the routine's final occurrence.
            Deps.showNotification?.(
                getLabel('notify.recurringEndDateFinished', { vars: { taskName: updated.text } }),
                'info',
                UI_TIMEOUTS.NOTIFICATION_LONG,
                { icon: 'repeat' }
            );
        }
    });
}

// ============================================================================
// SETUP
// ============================================================================

/**
 * Setup the recurring task watcher interval
 * Checks every 15 seconds for tasks that need to be recreated (2h idle when no templates)
 */
export async function setupRecurringWatcher() {
    // Idempotency guard
    if (_recurringWatcherInitialized) {
        return;
    }

    // Check feature flag
    assertInjected('isEnabled', Deps.isEnabled);
    if (!Deps.isEnabled()) {
        return;
    }

    // Wait for core systems
    await Deps.appInit?.waitForCore();

    // Read from AppState
    assertInjected('AppState', Deps.AppState);
    const state = Deps.AppState?.get();

    if (!state) {
        return;
    }

    // Once, the first boot after Uncheck when due arrived (Dec 2026): what
    // this user is owed hearing about it (recurringUncheckIntro). Before the
    // catch-up below, which may be the first notice to say it.
    if (readUncheckIntro(state.settings) === null && typeof Deps.updateAppState === 'function') {
        await commitSystemUpdate(draft => ensureUncheckIntro(draft, computeUncheckIntro(draft)), true);
    }

    const activeCycleId = getActiveRoutineId(state);

    if (!activeCycleId) {
        return;
    }

    const cycleData = getRoutine(state, activeCycleId);
    if (!cycleData) {
        return;
    }

    const recurringTemplates = cycleData.recurringTemplates || {};
    const hasTemplates = Object.keys(recurringTemplates).length > 0;

    if (hasTemplates) {
        // Initial check only if templates exist
        await catchUpMissedRecurringTasks();
        await watchRecurringTasks();
    }

    // Setup interval (active or idle based on template count)
    assertInjected('setInterval', Deps.setInterval);
    switchInterval(hasTemplates);

    // Re-check when tab becomes visible (remove previous listener to prevent leaks)
    if (_visibilityChangeHandler) {
        document.removeEventListener("visibilitychange", _visibilityChangeHandler);
    }
    _visibilityChangeHandler = async () => {
        if (document.visibilityState === "visible") {
            await catchUpMissedRecurringTasks();
            await watchRecurringTasks();
        }
    };
    document.addEventListener("visibilitychange", _visibilityChangeHandler);

    _recurringWatcherInitialized = true;
}

/**
 * Check if watcher is initialized (for testing)
 */
export function isWatcherInitialized() {
    return _recurringWatcherInitialized;
}

/**
 * Reset watcher state (for testing)
 */
export function resetWatcherState() {
    if (_watcherIntervalId !== null && Deps.clearInterval) {
        Deps.clearInterval(_watcherIntervalId);
    }
    _recurringWatcherInitialized = false;
    _watcherIntervalId = null;
    _currentIntervalMs = null;
    _lastWatchTickMs = null;
    _taskLimitNotificationShown = false;
    _refreshQueuedForAppReady = false;
    if (_visibilityChangeHandler) {
        document.removeEventListener("visibilitychange", _visibilityChangeHandler);
        _visibilityChangeHandler = null;
    }
}

