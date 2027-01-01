/**
 * miniCycle Recurring Tasks - Activation & Template Management
 *
 * Handles activating/deactivating recurring tasks, applying settings,
 * and managing recurring templates.
 *
 * @module recurringActivation
 */

import { createDIModule, optional } from '../core/diBase.js';
import {
    DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS,
    DEFAULT_RECURRING_DELETE_SETTINGS,
    DOM_SELECTORS,
    DATA_SELECTORS, DOM_CLASSES, UI_TIMEOUTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { buildRecurringTemplate, withoutBiweeklyStart } from './recurringTemplate.js';
import { ensureUncheckIntro, markUncheckIntroSaid, readUncheckIntro } from './recurringUncheckIntro.js';
import { autoClearFields, getActiveRoutineId, getAutoClear, getRoutine, setAutoClearSettings } from '../utils/cycleMode.js';
import { priorityFields } from '../utils/priorityLevel.js';
import { applyTaskStatusLabel, setTaskRecurringState } from '../task/taskUtils.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('RecurringActivation', {
    AppState: optional(null),
    updateAppState: optional(null),
    showNotification: optional(null),
    showNotificationWithTip: optional(null),
    notifications: optional(null),
    querySelector: optional(null),
    updateRecurringPanel: optional(null),
    updateRecurringSummary: optional(null),
    updatePanelButtonVisibility: optional(null),
    updateInfoLink: optional(null),
    GlobalUtils: optional(null),
    // Functions from sibling modules (injected to avoid circular imports)
    normalizeRecurringSettings: optional(null),
    calculateNextOccurrence: optional(null),
    restartRecurringWatcher: optional(null)
});

// Late-binding deps via Proxy
const Deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Configure dependencies for the activation module
 * @param {Object} overrides - Dependency overrides
 * @returns {void}
 */
export function setRecurringActivationDependencies(overrides = {}) {
    di.setDependencies(overrides);
}

/**
 * Ensure a dependency is available
 */
function assertInjected(name, value) {
    if (value == null) {
        throw new Error(`recurringActivation: missing required dependency '${name}'. Call setRecurringActivationDependencies() first.`);
    }
}

// ============================================================================
// SHARED STATE MUTATION HELPERS (Pure functions - no DI, no DOM)
// ============================================================================

/**
 * Pure state mutation: Apply recurring state to a task and create its template.
 * Call inside an updateAppState callback on the draft cycle.
 *
 * @param {Object} cycle - Draft cycle object (mutated in place)
 * @param {string} taskId - Task ID to activate
 * @param {Object} normalizedSettings - Already-normalized recurring settings
 * @param {Function} calculateNextOccurrenceFn - Function to calculate next occurrence
 * @returns {void}
 */
export function activateTaskRecurringState(cycle, taskId, normalizedSettings, calculateNextOccurrenceFn) {
    const task = cycle.tasks.find(t => t.id === taskId);
    if (task) {
        task.recurring = true;
        task.recurringSettings = structuredClone(normalizedSettings);
        task.schemaVersion = 2;
        setAutoClearSettings(task, DEFAULT_RECURRING_DELETE_SETTINGS, cycle, DEFAULT_RECURRING_DELETE_SETTINGS);
    }

    if (!cycle.recurringTemplates) {
        cycle.recurringTemplates = {};
    }

    // Where the task sits now is where its recreated instances should return to.
    const taskIndex = cycle.tasks.findIndex(t => t.id === taskId);

    cycle.recurringTemplates[taskId] = buildRecurringTemplate({
        id: taskId,
        text: task?.text || cycle.recurringTemplates[taskId]?.text || getLabel('noun.untitledTask'),
        position: taskIndex >= 0 ? taskIndex : cycle.recurringTemplates[taskId]?.position ?? null,
        recurringSettings: structuredClone(normalizedSettings),
        ...priorityFields(task),
        dueDate: task?.dueDate || null,
        dueTime: task?.dueTime || null,
        remindersEnabled: task?.remindersEnabled || false,
        plugins: task?.plugins || cycle.recurringTemplates[taskId]?.plugins || null,
        nextScheduledOccurrence: calculateNextOccurrenceFn(normalizedSettings, Date.now())
    });
}

/**
 * Pure state mutation: Remove recurring state from a task and delete its template.
 * Call inside an updateAppState callback on the draft cycle.
 * Does NOT delete recurringSettings — preserves them so re-activating remembers config.
 *
 * @param {Object} cycle - Draft cycle object (mutated in place)
 * @param {string} taskId - Task ID to deactivate
 * @returns {void}
 */
export function deactivateTaskRecurringState(cycle, taskId) {
    const task = cycle.tasks.find(t => t.id === taskId);
    if (task) {
        task.recurring = false;
        task.schemaVersion = 2;
        setAutoClearSettings(task, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS, cycle, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS);
    }

    if (cycle.recurringTemplates?.[taskId]) {
        delete cycle.recurringTemplates[taskId];
    }
}

// ============================================================================
// TASK ACTIVATION
// ============================================================================

/**
 * Activate recurring for a task
 * @param {Object} task - The task object to make recurring
 * @param {Object} taskContext - Context containing taskId, currentCycle, settings
 * @param {HTMLElement} button - The recurring button element (optional)
 * @returns {Promise<void>}
 */
export async function handleRecurringTaskActivation(task, taskContext, button = null) {
    const { assignedTaskId, currentCycle, settings } = taskContext;

    assertInjected('querySelector', Deps.querySelector);
    assertInjected('normalizeRecurringSettings', Deps.normalizeRecurringSettings);
    assertInjected('calculateNextOccurrence', Deps.calculateNextOccurrence);
    // The task ROW. The Focus View task card carries the same data-task-id and
    // comes first in the document, so the bare [data-task-id] lookup this used
    // until Dec 2026 marked the card: the task the card showed (the first, on a
    // fresh session) stayed unmarked until a reload. Same for the other lookups
    // below and in dragDropManager / notifications.
    const taskItem = Deps.querySelector(DATA_SELECTORS.taskById(assignedTaskId));

    const defaultSettings = settings.defaultRecurringSettings || {
        frequency: "daily",
        indefinitely: true,
        time: null
    };

    // Use existing settings if task was previously recurring, otherwise defaults.
    // One-door migration (v2.361): computed into a LOCAL — the old code wrote
    // task.recurringSettings/task.schemaVersion onto the live get() object as a
    // scratch carrier before the producer ran; activateTaskRecurringState sets
    // both properly on the draft, so the pre-producer writes were aliasing-only.
    const normalizedSettings = Deps.normalizeRecurringSettings(structuredClone(
        (task.recurringSettings && Object.keys(task.recurringSettings).length > 0)
            ? task.recurringSettings
            // Defaults saved by older versions carry the date they were saved on as the
            // biweekly Week 1 start; a task made from them starts its own count now.
            : withoutBiweeklyStart(defaultSettings)
    ));

    // A returning user hears once that recurring tasks still in the list are
    // now unchecked when due (recurringUncheckIntro): here, if the schedule has
    // not said it first. Read before the write, which marks it said.
    const uncheckIntro = readUncheckIntro(Deps.AppState?.get?.()?.settings)?.introOwed === true;

    // Commit state FIRST (single source of truth), then sync DOM
    assertInjected('updateAppState', Deps.updateAppState);
    await Deps.updateAppState(draft => {
        const activeCycleId = getActiveRoutineId(draft);
        const currentCycleInState = getRoutine(draft, activeCycleId);

        if (!currentCycleInState) {
            console.warn('⚠️ No active cycle found in AppState for template creation');
            return;
        }

        // Someone making their first recurring task before the boot-time
        // check could run (a first session) meets the feature new: owes nothing.
        ensureUncheckIntro(draft, { introOwed: false, pinOwed: false });
        if (uncheckIntro) markUncheckIntroSaid(draft, 'introOwed');

        activateTaskRecurringState(
            currentCycleInState,
            assignedTaskId,
            normalizedSettings,
            Deps.calculateNextOccurrence
        );
    }, true);

    // Update DOM AFTER state is committed (prevents desync if state update fails)
    if (taskItem) {
        taskItem.setAttribute(DATA_SELECTORS.ATTR_RECURRING_SETTINGS, JSON.stringify(normalizedSettings));
        setTaskRecurringState(taskItem, true);
    }

    // Sync DOM for delete-on-complete state
    if (taskItem && Deps.GlobalUtils?.syncTaskDeleteWhenCompleteDOM) {
        const currentMode = currentCycle?.deleteCheckedTasks ? 'todo' : 'cycle';
        Deps.GlobalUtils.syncTaskDeleteWhenCompleteDOM(
            taskItem,
            autoClearFields({ settings: null, mode: currentMode, defaults: DEFAULT_RECURRING_DELETE_SETTINGS }),
            currentMode,
            { DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS }
        );
    }

    // Show notification
    const frequency = normalizedSettings?.frequency || 'daily';
    const pattern = normalizedSettings?.indefinitely ? getLabel('recurring.patternIndefinitely') : getLabel('recurring.patternLimited');

    if (Deps.notifications?.createRecurringNotificationWithTip) {
        const notificationContent = Deps.notifications.createRecurringNotificationWithTip(assignedTaskId, frequency, pattern, task.text, { uncheckIntro });

        if (Deps.showNotificationWithTip) {
            // ✅ Pass trusted: true because createRecurringNotificationWithTip already escapes user content (task.text)
            const notification = Deps.showNotificationWithTip(notificationContent, "recurring", 10000, 'recurring-cycle-explanation', { trusted: true });
            if (notification && Deps.notifications.initRecurringNotificationListeners) {
                Deps.notifications.initRecurringNotificationListeners(notification);
            }
        } else {
            assertInjected('showNotification', Deps.showNotification);
            const notification = Deps.showNotification(notificationContent, "recurring", UI_TIMEOUTS.NOTIFICATION_OVERLAY);
            if (notification && Deps.notifications.initRecurringNotificationListeners) {
                Deps.notifications.initRecurringNotificationListeners(notification);
            }
        }
    } else {
        assertInjected('showNotification', Deps.showNotification);
        Deps.showNotification(getLabel('notify.taskSetRecurring', { vars: { frequency } }), "success", UI_TIMEOUTS.NOTIFICATION_SLOW);
    }

    // Restart watcher at active interval since a template was created
    Deps.restartRecurringWatcher?.();

    // Update panel button visibility and info link
    if (Deps.updatePanelButtonVisibility && typeof Deps.updatePanelButtonVisibility === 'function') {
        setTimeout(() => {
            Deps.updatePanelButtonVisibility();
            Deps.updateInfoLink?.();
        }, 100);
    }
}

// ============================================================================
// TASK DEACTIVATION
// ============================================================================

/**
 * Deactivate recurring for a task
 * @param {Object} task - The task object to make non-recurring
 * @param {Object} taskContext - Context containing taskId, currentCycle
 * @param {string} assignedTaskId - The task ID
 * @returns {Promise<void>}
 */
export async function handleRecurringTaskDeactivation(task, taskContext, assignedTaskId) {
    assertInjected('querySelector', Deps.querySelector);
    assertInjected('updateAppState', Deps.updateAppState);
    assertInjected('AppState', Deps.AppState);

    if (!Deps.AppState?.isReady?.()) {
        console.warn('⚠️ AppState not ready for handleRecurringTaskDeactivation');
        return;
    }

    const state = Deps.AppState?.get();
    const activeCycleId = getActiveRoutineId(state);

    if (!activeCycleId) {
        console.error('❌ No active cycle found for handleRecurringTaskDeactivation');
        return;
    }

    const taskItem = Deps.querySelector(DATA_SELECTORS.taskById(assignedTaskId));

    // Get current mode
    const currentCycle = getRoutine(state, activeCycleId);
    const isToDoMode = currentCycle?.deleteCheckedTasks === true;
    const currentMode = isToDoMode ? 'todo' : 'cycle';

    // Update via AppState
    await Deps.updateAppState(draft => {
        const cycle = getRoutine(draft, activeCycleId);

        deactivateTaskRecurringState(cycle, assignedTaskId);

        // Fallback: ensure task stays in main array even if not found
        const targetTask = cycle.tasks.find(t => t.id === assignedTaskId);
        if (!targetTask) {
            console.warn('⚠️ Task missing from main array, re-adding:', assignedTaskId);
            cycle.tasks.push({
                ...task,
                recurring: false,
                recurringSettings: task.recurringSettings || {},
                ...autoClearFields({ settings: null, mode: currentMode, defaults: DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS }),
                schemaVersion: 2
            });
        }
    }, true);

    // Update DOM
    if (taskItem) {
        taskItem.removeAttribute(DATA_SELECTORS.ATTR_RECURRING_SETTINGS);
        setTaskRecurringState(taskItem, false);

        if (Deps.GlobalUtils?.syncTaskDeleteWhenCompleteDOM) {
            Deps.GlobalUtils.syncTaskDeleteWhenCompleteDOM(
                taskItem,
                autoClearFields({ settings: null, mode: currentMode, defaults: DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS }),
                currentMode,
                { DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS }
            );
        }
    }

    assertInjected('showNotification', Deps.showNotification);
    Deps.showNotification(getLabel('notify.recurringTurnedOff'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT, { icon: 'history' });

    if (Deps.updatePanelButtonVisibility && typeof Deps.updatePanelButtonVisibility === 'function') {
        Deps.updatePanelButtonVisibility();
    }
    Deps.updateInfoLink?.();
}

// ============================================================================
// SETTINGS APPLICATION
// ============================================================================

/**
 * Apply recurring settings to a task (Schema 2.6)
 * @param {string} taskId - The task ID
 * @param {Object} newSettings - New recurring settings to apply
 * @returns {Promise<void>}
 */
export async function applyRecurringToTask(taskId, newSettings) {
    assertInjected('AppState', Deps.AppState);
    assertInjected('updateAppState', Deps.updateAppState);

    if (!Deps.AppState?.isReady?.()) {
        console.warn('⚠️ AppState not ready for applyRecurringToTask');
        return;
    }

    const state = Deps.AppState?.get();
    const activeCycleId = getActiveRoutineId(state);

    if (!activeCycleId) {
        console.error('❌ No active cycle found for applyRecurringToTask');
        return;
    }

    const cycleData = getRoutine(state, activeCycleId);
    if (!cycleData) {
        console.error('❌ Cycle data not found for applyRecurringToTask');
        return;
    }

    const task = cycleData.tasks.find(t => t.id === taskId);
    if (!task) {
        console.error('❌ Task not found for applyRecurringToTask:', taskId);
        return;
    }

    // Merge new settings with existing, then normalize
    const mergedSettings = { ...task.recurringSettings, ...newSettings };
    const normalizedSettings = Deps.normalizeRecurringSettings
        ? Deps.normalizeRecurringSettings(mergedSettings)
        : mergedSettings;

    // Delegate to the canonical activation function (single source of truth
    // for task + template state shape)
    await Deps.updateAppState(draft => {
        const cycle = getRoutine(draft, activeCycleId);
        activateTaskRecurringState(cycle, taskId, normalizedSettings, Deps.calculateNextOccurrence);
    }, true);

    // Re-read task from updated state (the `task` variable above holds pre-update data)
    const updatedState = Deps.AppState.get();
    const updatedCycle = getRoutine(updatedState, activeCycleId);
    const updatedTask = updatedCycle?.tasks?.find(t => t.id === taskId);

    // Update DOM
    assertInjected('querySelector', Deps.querySelector);
    const taskElement = Deps.querySelector(DATA_SELECTORS.taskById(taskId));
    if (taskElement) {
        setTaskRecurringState(taskElement, true);
        taskElement.setAttribute(DATA_SELECTORS.ATTR_RECURRING_SETTINGS, JSON.stringify(updatedTask?.recurringSettings || task.recurringSettings));
        const recurringBtn = taskElement.querySelector(DOM_SELECTORS.RECURRING_BTN);
        if (recurringBtn) {
            recurringBtn.classList.add(DOM_CLASSES.ACTIVE);
            recurringBtn.setAttribute("aria-pressed", "true");
        }
    }

    // Update panel displays
    if (Deps.updateRecurringPanel && typeof Deps.updateRecurringPanel === 'function') {
        Deps.updateRecurringPanel();
    }

    if (Deps.updateRecurringSummary && typeof Deps.updateRecurringSummary === 'function') {
        Deps.updateRecurringSummary();
    }

    if (Deps.updatePanelButtonVisibility && typeof Deps.updatePanelButtonVisibility === 'function') {
        Deps.updatePanelButtonVisibility();
    }
    Deps.updateInfoLink?.();

    // Restart watcher at active interval since a template was created/updated
    Deps.restartRecurringWatcher?.();

}

// ============================================================================
// TEMPLATE MANAGEMENT
// ============================================================================

/**
 * Delete a recurring template
 * @param {string} taskId - The task ID
 * @returns {Promise<void>}
 */
export async function deleteRecurringTemplate(taskId) {

    assertInjected('updateAppState', Deps.updateAppState);
    assertInjected('AppState', Deps.AppState);

    if (!Deps.AppState?.isReady?.()) {
        console.warn('⚠️ AppState not ready for deleteRecurringTemplate');
        return;
    }

    const state = Deps.AppState?.get();
    const activeCycleId = getActiveRoutineId(state);

    if (!activeCycleId) {
        console.error('❌ No active cycle found for deleteRecurringTemplate');
        return;
    }

    const cycleData = getRoutine(state, activeCycleId);
    if (!cycleData) {
        console.error('❌ Cycle data not found for deleteRecurringTemplate');
        return;
    }

    if (!cycleData.recurringTemplates || !cycleData.recurringTemplates[taskId]) {
        console.warn(`⚠ Task "${taskId}" not found in recurring templates.`);
        return;
    }

    await Deps.updateAppState(draft => {
        const cycle = getRoutine(draft, activeCycleId);
        if (cycle?.recurringTemplates?.[taskId]) {
            delete cycle.recurringTemplates[taskId];
        }
    }, true);

}

/**
 * PLAN the recurring-task removal for a cycle reset: performs the DOM effects
 * (element removal / checkbox unchecks) and computes the state changes, but
 * does NOT touch state. One-door migration (v2.361): this function previously
 * spliced tasks, flipped flags, and advanced templates directly on the LIVE
 * AppState object the caller handed in — while its docstring claimed the
 * argument was "not a live AppState reference". The caller applies the
 * returned plan inside its reset producer, so the mutations are dirty-marked,
 * listener-visible, and undo-consistent.
 *
 * @param {Array} taskElements - Array of task DOM elements
 * @param {Object} cycleData - Current cycle data (READ ONLY here)
 * @returns {{removedIds: string[], keptIds: string[], templateUpdates: Object}}
 *   templateUpdates maps taskId → { nextScheduledOccurrence, lastTriggeredTimestamp }
 */
export function removeRecurringTasksFromCycle(taskElements, cycleData) {
    const plan = { removedIds: [], keptIds: [], templateUpdates: {} };

    taskElements.forEach(taskEl => {
        const taskId = taskEl.dataset.taskId;
        const isRecurring = taskEl.classList.contains(DOM_CLASSES.RECURRING);

        if (isRecurring) {
            const task = cycleData?.tasks?.find(t => t.id === taskId);
            // Recurring defaults: a recurring task with no stored choice clears.
            const shouldDelete = getAutoClear(task, cycleData, DEFAULT_RECURRING_DELETE_SETTINGS);

            if (!shouldDelete) {
                const checkbox = taskEl.querySelector(DOM_SELECTORS.TASK_CHECKBOX);
                if (checkbox) checkbox.checked = false;
                // The row's accessible name is a written attribute, not read from
                // the box: unchecked without this, a pinned recurring task kept
                // announcing "Completed" after the reset (review, Dec 2026). The
                // non-recurring rows get the same call in taskCycleReset.
                applyTaskStatusLabel(taskEl, false, { recurring: true });
                plan.keptIds.push(taskId);
                return;
            }

            // Remove from DOM (state removal happens in the caller's producer)
            taskEl.remove();
            plan.removedIds.push(taskId);

            // Compute the template advance here (calculation lives with the
            // recurring domain); the producer applies the plain values.
            if (cycleData?.recurringTemplates?.[taskId]) {
                const template = cycleData.recurringTemplates[taskId];
                // Remember where the task sat, so the watcher can put the next
                // instance back there instead of at the bottom of the routine.
                const position = (cycleData.tasks || []).findIndex(t => t.id === taskId);
                plan.templateUpdates[taskId] = {
                    nextScheduledOccurrence: Deps.calculateNextOccurrence(
                        template.recurringSettings,
                        Date.now()
                    ),
                    lastTriggeredTimestamp: null,
                    position: position >= 0 ? position : (template.position ?? null)
                };
            }
        }
    });

    // No progress-bar update here. The bar reads AppState, and state still holds
    // the removed tasks until the caller's reset producer applies this plan, so a
    // count taken now would be stale. resetTasksImpl animates the bar itself
    // (animateProgressBarEmpty) once the reset has been applied.

    return plan;
}

/**
 * Handle recurring tasks after cycle reset
 */
export function handleRecurringTasksAfterReset() {

    assertInjected('AppState', Deps.AppState);

    if (!Deps.AppState?.isReady?.()) {
        console.warn('⚠️ AppState not ready for handleRecurringTasksAfterReset');
        return;
    }

    const state = Deps.AppState?.get();
    const activeCycleId = getActiveRoutineId(state);

    if (!activeCycleId) {
        console.error('❌ No active cycle found for handleRecurringTasksAfterReset');
        return;
    }

    const cycleData = getRoutine(state, activeCycleId);
    if (!cycleData) {
        console.warn('⚠️ No active cycle data found for recurring task reset');
        return;
    }

    const recurringTemplates = cycleData.recurringTemplates || {};
    const templateCount = Object.keys(recurringTemplates).length;

}

