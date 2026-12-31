/**
 * 🔔 miniCycle Reminders Module (DI-Pure)
 * Handles reminder scheduling, notifications, and task-level reminder management
 *
 * Features:
 * - Global reminder enable/disable
 * - Per-task reminder toggles
 * - Flexible scheduling (minutes/hours/days)
 * - Indefinite or limited repeat counts
 * - Persistence across sessions
 * - Integration with the Schema 2.6 state document
 *
 * Note: document.getElementById, document.querySelectorAll are browser APIs,
 * not dependencies - they cannot be injected (but can be overridden for testing).
 *
 * @module reminders
 */

import { createDIModule, optional } from '../core/diBase.js';
import { UI_TIMEOUTS, DOM_IDS, DOM_SELECTORS, DOM_CLASSES, DATA_SELECTORS, FREQUENCY_MS, LIMITS, DEFAULT_REMINDERS, SYSTEM_NOTIFICATIONS } from '../core/constants.js';
import { DEFAULT_TASK_OPTION_BUTTONS } from '../utils/globalUtils.js';
import { getLabel } from '../labels/labelResolver.js';
import { isClickOnNotification, restoreFocusAfterClose, installDialogTabWrap } from '../ui/modalUtils.js';
import { isDesktopApp } from '../platform/desktopBridge.js';
// Pure leaf module, like the two bridges around it.
import {
    isExtensionApp,
    requestExtensionNotificationPermission,
    canScheduleExtensionNotifications,
    scheduleExtensionNotifications,
    cancelExtensionNotifications,
    EXTENSION_NOTIFICATION_KINDS
} from '../platform/extensionBridge.js';
import { postSystemNotification } from '../utils/systemNotifications.js';
import { getActiveRoutine, getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import { syncTemplateFromTask } from '../recurring/recurringTemplate.js';
import { formatTimeOfDay } from '../utils/timeFormat.js';
import {
    isNativeApp,
    requestNotificationPermission,
    checkNotificationPermission,
    scheduleNativeReminderSeries,
    cancelNativeReminderSeries
} from '../platform/capacitorBridge.js';

/** A stored reminder unit (FREQUENCY_MS key) → its counted word's label key. */
const FREQUENCY_UNIT_LABEL_KEYS = Object.freeze({
    minutes: 'reminders.nextMinuteUnit',
    hours: 'reminders.nextHourUnit',
    days: 'reminders.nextDayUnit'
});

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('Reminders', {
    AppState: optional(null),
    showNotification: optional(null),
    appInit: optional(null),
    refreshTaskListUI: optional(null),
    updateUndoRedoButtons: optional(null),
    autoSave: optional(null),
    AppGlobalState: optional(null),
    AppMeta: optional(null),
    getModal: optional(null),
    showConfirmationModal: optional(null),
    hideMainMenu: optional(null),
    trackAction: optional(null),
    showRemindersTourNotification: optional(null),
    // Accessor for the plugin controller (other/pluginController.js), a later
    // phase: read only when the modal opens, for the line under the
    // notifications switch naming an added plugin's notices (Task Timer).
    pluginController: optional(null)
});

// Late-binding deps via Proxy
/** @type {{AppState: Object|null, showNotification: Function|null, appInit: Object|null, refreshTaskListUI: Function|null, updateUndoRedoButtons: Function|null, autoSave: Function|null, AppGlobalState: Object|null, AppMeta: Object|null, hideMainMenu: Function|null, trackAction: Function|null}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Set dependencies for MiniCycleReminders (call before creating instance)
 * @param {Object} dependencies - { AppState, showNotification, appInit, refreshTaskListUI, AppGlobalState, AppMeta }
 * @returns {void}
 */
export function setRemindersDependencies(dependencies) {
    di.setDependencies(dependencies);
    // Invalidate cached deps if manager already exists
    if (reminderManager?._cachedDeps) {
        reminderManager._cachedDeps = null;
    }
}

function replaceStoredEventListener(element, event, key, handler, options) {
    if (!element) return;

    if (typeof element[key] === 'function') {
        element.removeEventListener(event, element[key], options);
    }

    element[key] = handler;
    element.addEventListener(event, handler, options);
}

export class MiniCycleReminders {
    constructor(dependencies = {}) {
        // Store constructor-provided deps that won't change (browser API overrides for testing)
        this._constructorDeps = {
            getElementById: dependencies.getElementById || ((id) => document.getElementById(id)),
            querySelectorAll: dependencies.querySelectorAll || ((selector) => document.querySelectorAll(selector)),
            safeAddEventListener: dependencies.safeAddEventListener
        };

        // Store constructor-provided version (can be overridden by _deps.AppMeta)
        this._constructorVersion = dependencies.AppMeta?.version;

        // Track active reminder notification to prevent stacking
        this._activeReminderNotification = null;

    }

    /**
     * Resolve and cache dependencies - avoids repeated Proxy/resolve overhead
     */
    _resolveAndCacheDeps() {
        this._cachedDeps = {
            AppState: _deps.AppState,
            showNotification: _deps.showNotification || this.fallbackNotification,
            appInit: _deps.appInit,
            refreshTaskListUI: _deps.refreshTaskListUI,
            updateUndoRedoButtons: _deps.updateUndoRedoButtons || (() => {}),
            autoSave: _deps.autoSave || (() => console.warn('⚠️ autoSave not available')),
            getModal: _deps.getModal,
            showConfirmationModal: _deps.showConfirmationModal,
            hideMainMenu: _deps.hideMainMenu,
            trackAction: _deps.trackAction,
            showRemindersTourNotification: _deps.showRemindersTourNotification,
            // An accessor (call it): the controller is a later phase.
            pluginController: _deps.pluginController,
            ...this._constructorDeps
        };
    }

    /**
     * Getter for dependencies - returns cached deps for performance
     */
    get deps() {
        if (!this._cachedDeps) {
            this._resolveAndCacheDeps();
        }
        return this._cachedDeps;
    }

    /**
     * Get current version from deps or constructor
     */
    get currentVersion() {
        return _deps.AppMeta?.version || this._constructorVersion;
    }

    /**
     * Get AppGlobalState from deps (DI-pure)
     */
    get appGlobalState() {
        return _deps.AppGlobalState;
    }

    /**
     * Internal state accessor (uses injected AppGlobalState)
     */
    get state() {
        const globalState = this.appGlobalState;
        return {
            get reminderTimeoutId() { return globalState?.reminderTimeoutId || null; },
            set reminderTimeoutId(value) { if (globalState) globalState.reminderTimeoutId = value; },

            // Alias for tests compatibility (tests use reminderIntervalId)
            get reminderIntervalId() { return globalState?.reminderTimeoutId || null; },
            set reminderIntervalId(value) { if (globalState) globalState.reminderTimeoutId = value; },

            // Track how many times reminders have been shown
            get timesReminded() { return globalState?.timesReminded || 0; },
            set timesReminded(value) { if (globalState) globalState.timesReminded = value; }
        };
    }

    /**
     * Initialize reminder system
     * Must be called after DOM is ready and appInit core is ready
     */
    async init() {

        // Wait for core systems to be ready (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        try {
            this.setupReminderToggle();
            this.setupReminderInputListeners();
            this.setupModalCloseListeners();
            this.wireOpenRemindersModalListener();

            // Arm reminders from STATE now, independent of the DOM. The afterApp
            // hook below is no guarantee on its own: runHooks never replays for a
            // hook added after afterApp has run (this one is added after
            // waitForCore, which a slow engine — WebKit / the iOS WKWebView — can
            // resolve that late), and it used to bail while no task row was
            // rendered yet, which is exactly what afterApp saw on a measured
            // Chromium boot (Oct 2026). Either race left a user with reminders
            // on and no timer until something else started one — the same bug
            // dueDates.js had with its 9:00 notification. startReminders() is
            // state-derived, serialised and idempotent, and a no-op until state
            // is ready (first run) or while reminders are off.
            this.startReminders().catch(error => console.warn('⚠️ Could not start reminders at boot:', error));

            // After each app (re)init — an in-place restore or import can bring
            // new reminder settings — re-arm from state, and refresh the 🔔
            // buttons. The button refresh is DOM work, so only it waits on rows.
            if (appInitModule?.addHook) {
                appInitModule.addHook('afterApp', async () => {
                    await this.startReminders();

                    if (this._state() && this.deps.querySelectorAll(DOM_SELECTORS.TASK).length > 0) {
                        await this.updateReminderButtons();
                    }
                });
            }

        } catch (error) {
            console.warn('⚠️ Reminder system initialization failed:', error);
            this.deps.showNotification(getLabel('notify.reminderLimited'), 'warning');
        }
    }

    async openRemindersModal() {
        const remindersModal = this.deps.getModal?.('reminders');
        if (!remindersModal) {
            console.warn('⚠️ Reminders modal not found');
            return false;
        }

        const previousFocus = document.activeElement;

        try {
            await this.loadRemindersSettings();
        } catch (error) {
            console.warn('⚠️ Could not load reminder settings:', error);
            this.deps.showNotification?.(getLabel('notify.reminderLimited'), 'warning', UI_TIMEOUTS.NOTIFICATION_SHORT);
            return false;
        }

        if (!remindersModal.open) {
            remindersModal._previousFocus = previousFocus;
            remindersModal.showModal();
        }

        // Show tour prompt after modal is open
        this.deps.showRemindersTourNotification?.();
        this._startSummaryRefresh();

        return true;
    }

    closeRemindersModal() {
        const remindersModal = this.deps.getModal?.('reminders');
        if (remindersModal?.open) {
            remindersModal.close();
        }
        this._stopSummaryRefresh();
    }

    /**
     * Re-render the "next reminder" line while the modal is open, so "in 45
     * minutes" does not sit there until the modal is reopened. Cleared on close
     * (both the Close button and the dialog's own close event reach
     * _stopSummaryRefresh), so a closed modal owns no timer.
     */
    _startSummaryRefresh() {
        this._stopSummaryRefresh();
        this._summaryRefreshId = setInterval(() => this.renderNextReminderSummary(), UI_TIMEOUTS.REMINDERS_SUMMARY_REFRESH);
    }

    _stopSummaryRefresh() {
        if (this._summaryRefreshId) {
            clearInterval(this._summaryRefreshId);
            this._summaryRefreshId = null;
        }
    }

    /**
     * Describe when the next reminder fires, the way the recurring panel's
     * next-occurrence line does (same buckets: under a minute, minutes, hours,
     * tomorrow, this week, a date) but worded for reminders.
     * @param {number} nextTime - epoch ms of the next reminder
     * @param {number} now - epoch ms
     * @returns {string}
     */
    _describeNextReminder(nextTime, now) {
        const msUntil = nextTime - now;
        if (msUntil < FREQUENCY_MS.minutes) return getLabel('reminders.nextUnderMinute');
        if (msUntil < FREQUENCY_MS.hours) {
            const count = Math.floor(msUntil / FREQUENCY_MS.minutes);
            return getLabel('reminders.nextIn', { vars: { count, unit: getLabel('reminders.nextMinuteUnit', { count }) } });
        }
        if (msUntil < FREQUENCY_MS.days) {
            const count = Math.floor(msUntil / FREQUENCY_MS.hours);
            return getLabel('reminders.nextIn', { vars: { count, unit: getLabel('reminders.nextHourUnit', { count }) } });
        }
        const next = new Date(nextTime);
        // The Time Format setting's clock, like every other time in the app.
        const time = formatTimeOfDay(next);
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        if (next.toDateString() === tomorrow.toDateString()) {
            return getLabel('reminders.nextTomorrow', { vars: { time } });
        }
        if (msUntil < 7 * FREQUENCY_MS.days) {
            const weekday = next.toLocaleDateString(undefined, { weekday: 'long' });
            return getLabel('reminders.nextWeekday', { vars: { weekday, time } });
        }
        const date = next.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
        return getLabel('reminders.nextDate', { vars: { date, time } });
    }

    /**
     * Fill the summary line under "Enable Reminders" from state: when the next
     * reminder fires, how many tasks carry the 🔔, and how many of a capped
     * round have gone out. Hidden while reminders are off. Reads state, never
     * the form, so it describes what will actually happen — and says so when
     * nothing will (no task flagged, or the round is finished), the two cases
     * where a schedule line alone would be a false promise.
     *
     * The time mirrors scheduleNextReminder: a stored nextReminderTime in the
     * future is the truth; otherwise the timer will be armed one interval from
     * now, so that is what is shown.
     * @returns {void}
     */
    renderNextReminderSummary() {
        const summary = this.deps.getElementById(DOM_IDS.REMINDERS_NEXT_SUMMARY);
        if (!summary) return;
        const state = this._state();
        const settings = state?.customReminders;
        if (!state || !settings?.enabled) {
            summary.hidden = true;
            summary.textContent = '';
            return;
        }
        const flagged = (getActiveRoutine(state)?.tasks || [])
            .filter(t => t.remindersEnabled && !t.completed).length;
        const timesReminded = settings.timesReminded || 0;
        const capped = !settings.indefinite;
        const total = settings.repeatCount || 0;
        let text;
        if (flagged === 0) {
            text = getLabel('reminders.summaryNoTasks');
        } else if (capped && timesReminded >= total) {
            text = getLabel('reminders.summaryAllSent', { vars: { total } });
        } else {
            const now = Date.now();
            const multiplier = FREQUENCY_MS[settings.frequencyUnit] || FREQUENCY_MS.minutes;
            const intervalMs = (settings.frequencyValue || 1) * multiplier;
            const nextTime = settings.nextReminderTime > now ? settings.nextReminderTime : now + intervalMs;
            const parts = [
                this._describeNextReminder(nextTime, now),
                getLabel('reminders.summaryTasks', { vars: { count: flagged, taskWord: getLabel('noun.task', { count: flagged }) } })
            ];
            if (capped) parts.push(getLabel('reminders.summarySent', { vars: { sent: timesReminded, total } }));
            text = parts.join(' · ');
        }
        summary.textContent = text;
        summary.hidden = false;
    }

    /**
     * Handle reminder toggle (enable/disable globally)
     */
    async handleReminderToggle() {

        // Wait for core systems (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        const enableReminders = this.deps.getElementById(DOM_IDS.ENABLE_REMINDERS);
        if (!enableReminders) {
            console.warn('⚠️ enableReminders checkbox not found');
            return;
        }

        const isEnabled = enableReminders.checked;

        // Get previous settings from state
        const state = this._state();
        if (!state) {
            console.error('❌ State data required for handleReminderToggle');
            throw new Error('State data not found');
        }

        const previousSettings = state.customReminders || {};
        const wasEnabled = previousSettings.enabled === true;

        // Update the visibility of the frequency section
        const frequencySection = this.deps.getElementById(DOM_IDS.FREQUENCY_SECTION);
        if (frequencySection) {
            frequencySection.classList.toggle(DOM_CLASSES.HIDDEN, !isEnabled);
        }

        // Save updated settings and get the current global state
        // Fix #30: autoSaveReminders is async, must await to get actual boolean
        const globalReminderState = await this.autoSaveReminders();

        // The bell button follows the switch, on the open routine's tasks.
        await this.setTaskOptionButton('reminders', isEnabled);

        // Update the 🔔 task buttons
        this.updateReminderButtons();

        // ✅ Refresh task list to show/hide reminder buttons (DI-pure)
        const refreshTaskListUI = this.deps.refreshTaskListUI;
        if (typeof refreshTaskListUI === 'function') {
            refreshTaskListUI();
        }

        // Start or stop reminders. The notices say what changed on the tasks
        // and that due dates do not depend on it (notify.reminderEnabled).
        if (globalReminderState) {
            if (!wasEnabled) {
                this.deps.showNotification(getLabel('notify.reminderEnabled'), "success", UI_TIMEOUTS.NOTIFICATION_EXTENDED, { icon: 'bell' });
            }
            setTimeout(() => this.startReminders(), UI_TIMEOUTS.ANIMATION_SHORT);
        } else {
            if (wasEnabled) {
                this.deps.showNotification(getLabel('notify.reminderDisabled'), "info", UI_TIMEOUTS.NOTIFICATION_EXTENDED, { icon: 'bell' });
            }
            this.stopReminders();
        }

    }

    /**
     * Show or hide one built-in button on the open routine's tasks
     * (routine.taskOptionButtons), keep the customizer's checkbox in step if it
     * is open, and redraw the list. A routine that never customised its
     * buttons starts from DEFAULT_TASK_OPTION_BUTTONS: the customizer reads the
     * object whole, so one holding only this key showed the others unchecked.
     * @param {string} key - e.g. 'reminders', 'dueDate'
     * @param {boolean} visible
     * @returns {Promise<boolean>} True when the button's visibility changed
     */
    async setTaskOptionButton(key, visible) {
        const AppState = typeof this.deps.AppState === 'function' ? this.deps.AppState() : this.deps.AppState;
        const state = AppState?.get?.();
        const routineId = state ? getActiveRoutineId(state) : null;
        const routine = routineId ? getRoutine(state, routineId) : null;
        if (!routine) return false;
        const current = routine.taskOptionButtons || DEFAULT_TASK_OPTION_BUTTONS;
        const changed = (current[key] === true) !== visible;
        if (changed) {
            await AppState.update(s => {
                const r = getRoutine(s, routineId);
                if (!r) return;
                r.taskOptionButtons = { ...DEFAULT_TASK_OPTION_BUTTONS, ...(r.taskOptionButtons || {}), [key]: visible };
            }, true);
        }
        const customizer = this.deps.getElementById(DOM_IDS.TASK_OPTIONS_CUSTOMIZER_MODAL);
        const checkbox = customizer?.querySelector(DATA_SELECTORS.taskOptionCheckbox(key));
        if (checkbox) checkbox.checked = visible;
        if (changed) this.deps.refreshTaskListUI?.();
        return changed;
    }

    /**
     * Enable Due Date Notifications was switched. On: the due-date button is
     * put on the open routine's tasks too, so the switch is never a dead end
     * (dates are set with that button). Off: the button and the dates stay;
     * due dates are useful without notices (overdue marks, sort, filter).
     * Either way a notice says what changed, and that reminders are not
     * needed (Dec 2026).
     * @param {boolean} isOn
     * @returns {Promise<void>}
     */
    async handleDueDateNoticesToggle(isOn) {
        const saved = await this.updateReminderSettings({ dueDatesReminders: isOn });
        if (!saved) return;
        const buttonAdded = isOn && await this.setTaskOptionButton('dueDate', true);
        const key = !isOn ? 'notify.dueDateNoticesOff'
            : buttonAdded ? 'notify.dueDateNoticesOnButtonAdded' : 'notify.dueDateNoticesOn';
        this.deps.showNotification?.(getLabel(key), isOn ? 'success' : 'info', UI_TIMEOUTS.NOTIFICATION_EXTENDED, { icon: 'calendar-alt' });
    }

    /**
     * Set up reminder toggle event listener
     */
    setupReminderToggle() {

        const enableReminders = this.deps.getElementById(DOM_IDS.ENABLE_REMINDERS);
        if (!enableReminders) {
            console.warn('⚠️ enableReminders checkbox not found');
            return;
        }

        replaceStoredEventListener(enableReminders, "change", "__miniCycleRemindersToggleChangeHandler", () => this.handleReminderToggle());

        // Load reminder settings from state
        const state = this._state();
        if (!state) {
            console.warn('⚠️ No state data yet - reminder toggle will initialize after cycle creation');
            return; // Gracefully exit - settings will be loaded when data exists
        }

        const reminderSettings = state.customReminders || {
            enabled: false,
            indefinite: true,
            dueDatesReminders: false,
            repeatCount: 0,
            frequencyValue: 0,
            frequencyUnit: "hours"
        };

        // Apply settings to UI elements
        enableReminders.checked = reminderSettings.enabled === true;

        const frequencySection = this.deps.getElementById(DOM_IDS.FREQUENCY_SECTION);
        if (frequencySection) {
            frequencySection.classList.toggle(DOM_CLASSES.HIDDEN, !reminderSettings.enabled);
        }

        // NOTE: startReminders() runs from init() (state-derived); updateReminderButtons()
        // runs from the afterApp hook, once task rows are rendered.
    }

    /**
     * Stop the reminder system
     */
    stopReminders() {

        if (this.state.reminderTimeoutId) {
            clearTimeout(this.state.reminderTimeoutId);
            this.state.reminderTimeoutId = null;
        }

        // Native: clear the OS-scheduled series too, or the phone keeps
        // delivering reminders the app no longer intends to send.
        if (isNativeApp()) {
            cancelNativeReminderSeries(LIMITS.NATIVE_REMINDER_SCHEDULE_MAX);
        }
        // The Chrome extension: the same for the alarms Chrome holds (no-op elsewhere).
        cancelExtensionNotifications(EXTENSION_NOTIFICATION_KINDS.REMINDER);

    }

    /**
     * Patch reminder settings WITHOUT rebuilding them from the DOM.
     *
     * autoSaveReminders() reads EVERY control and replaces state.customReminders
     * wholesale. That is only correct when the form is hydrated — and it is not
     * hydrated until loadRemindersSettings() runs, which happens on modal open.
     * Any save before that wrote HTML defaults over the stored settings: opening
     * Reminders from Quick Actions bypassed the hydrating opener, so expanding the
     * Privacy Notice erased dueDatesReminders, repeatCount AND frequencyValue in
     * one write (measured; v2.481 fixes both halves).
     *
     * So each handler owns one field and patches only that field. A stale or
     * un-hydrated control can no longer overwrite its neighbours, which makes the
     * hydration fix a second line of defence rather than the only one.
     *
     * DEFAULT_REMINDERS is the base every reader of customReminders substitutes when
     * `customReminders` is absent, so a profile missing the key persists exactly the
     * settings it was already showing.
     *
     * @param {Object} patch - the field(s) this handler owns
     * @returns {Promise<boolean>} true if persisted, false if AppState wasn't ready
     */
    async updateReminderSettings(patch) {
        const AppStatePatch = typeof this.deps.AppState === 'function' ? this.deps.AppState() : this.deps.AppState;
        if (!AppStatePatch?.isReady?.()) {
            // Named, not silent: the old due-date handler used `if (state.customReminders)`
            // and did nothing when the key was absent, so the toggle looked like it
            // worked and never persisted.
            console.error('\u274c AppState not ready \u2014 reminder setting not saved:', Object.keys(patch).join(', '));
            return false;
        }
        await AppStatePatch.update(state => {
            state.customReminders = {
                ...DEFAULT_REMINDERS,
                ...(state.customReminders || {}),
                ...patch
            };
        }, true); // immediate save for reminders
        this.renderNextReminderSummary();
        return true;
    }

    /**
     * Auto-save reminder settings — rebuilds the WHOLE object from the form.
     *
     * Only the main Enable Reminders switch may call this: it owns `enabled` plus the
     * timer fields that initialise with it, and it lives inside the reminders modal,
     * which cannot be opened without loadRemindersSettings() hydrating the form first.
     * Every other handler patches its own field through updateReminderSettings() —
     * see the note there for what a stray whole-form write cost.
     *
     * @returns {Promise<boolean>} - Returns the enabled state
     */
    async autoSaveReminders() {

        const state = this._state();
        if (!state) {
            console.error('❌ State data required for autoSaveReminders');
            throw new Error('State data not found');
        }

        const enabled = this.deps.getElementById(DOM_IDS.ENABLE_REMINDERS)?.checked || false;
        const previousSettings = state.customReminders || {};

        const remindersToSave = {
            enabled,
            // Fix #31: Use ?? instead of || so false doesn't become true
            indefinite: this.deps.getElementById(DOM_IDS.INDEFINITE_CHECKBOX)?.checked ?? true,
            dueDatesReminders: this.deps.getElementById(DOM_IDS.DUE_DATES_REMINDERS)?.checked ?? false,
            browserNotifications: this.deps.getElementById(DOM_IDS.BROWSER_NOTIFICATIONS)?.checked ?? false,
            privacyNoticeOpen: this.deps.getElementById(DOM_IDS.PRIVACY_NOTICE_DETAILS)?.open ?? false,
            repeatCount: parseInt(this.deps.getElementById(DOM_IDS.REPEAT_COUNT)?.value) || 0,
            frequencyValue: parseInt(this.deps.getElementById(DOM_IDS.FREQUENCY_VALUE)?.value) || 0,
            frequencyUnit: this.deps.getElementById(DOM_IDS.FREQUENCY_UNIT)?.value || "hours"
        };

        // If enabling for first time or settings changed, reset timers
        const settingsChanged =
            previousSettings.frequencyValue !== remindersToSave.frequencyValue ||
            previousSettings.frequencyUnit !== remindersToSave.frequencyUnit;

        if (enabled && (!previousSettings.enabled || settingsChanged)) {
            // First enable or settings changed - reset everything
            const now = Date.now();
            const multiplier = FREQUENCY_MS[remindersToSave.frequencyUnit] || FREQUENCY_MS.minutes;
            const intervalMs = remindersToSave.frequencyValue * multiplier;

            remindersToSave.nextReminderTime = now + intervalMs;
            remindersToSave.reminderStartTime = now; // ✅ Track when reminders started
            remindersToSave.timesReminded = 0;
        } else if (enabled) {
            // Keep existing values when just toggling other settings
            remindersToSave.nextReminderTime = previousSettings.nextReminderTime || Date.now();
            remindersToSave.reminderStartTime = previousSettings.reminderStartTime || Date.now(); // ✅ Preserve start time
            remindersToSave.timesReminded = previousSettings.timesReminded || 0;
        }

        // ✅ Use AppState only (no localStorage fallback)
        const AppStateSave = typeof this.deps.AppState === 'function' ? this.deps.AppState() : this.deps.AppState;
        if (AppStateSave?.isReady?.()) {
            await AppStateSave.update(state => {
                state.customReminders = remindersToSave;
            }, true); // immediate save for reminders
        } else {
            console.error('❌ AppState not ready for saveRemindersSettings');
            return false;
        }
        this.renderNextReminderSummary();

        return enabled;
    }

    /**
     * Load reminder settings from storage and update UI
     */
    /**
     * The line under the notifications switch that says what else it covers:
     * an added plugin that posts system notifications (its catalog
     * systemNoticeNoteKey — Task Timer's Timer at 0:00), which follow this
     * switch (basicPluginSystem.scheduleSystemNotice). Hidden while none is
     * added. Called when the modal opens.
     */
    syncPluginNoticeNote() {
        const note = this.deps.getElementById(DOM_IDS.REMINDERS_TIMER_NOTE);
        if (!note) return;
        const controller = this.deps.pluginController?.();
        const routineId = getActiveRoutineId(this._state());
        const keys = controller
            ? controller.listPlugins(routineId).filter(p => p.added && p.systemNoticeNoteKey).map(p => p.systemNoticeNoteKey)
            : [];
        note.textContent = keys.map(key => getLabel(key)).join(' ');
        note.hidden = keys.length === 0;
    }

    /**
     * The line under the due-date switch: turning it on also adds the
     * due-date button to the routine's tasks (Dec 2026 — "Enable Due Date
     * Notifications" reads as a notification setting only). Set when the
     * modal opens, not once at setup, so the theme's word for tasks follows
     * the routine that is open now.
     */
    syncDueDatesButtonNote() {
        const note = this.deps.getElementById(DOM_IDS.DUE_DATES_BUTTON_NOTE);
        if (note) note.textContent = getLabel('reminders.dueDatesButtonNote');
    }

    async loadRemindersSettings() {

        // Wait for core systems (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        const state = this._state();
        if (!state) {
            console.error('❌ State data required for loadRemindersSettings');
            throw new Error('State data not found');
        }

        const reminders = state.customReminders || {
            enabled: false,
            indefinite: true,
            dueDatesReminders: false,
            repeatCount: 0,
            frequencyValue: 0,
            frequencyUnit: "hours"
        };

        // Suppress handler writes while the form is being filled from state. Setting
        // `<details>.open` fires a real `toggle` event, so hydration would otherwise
        // trigger a save of the value it just read.
        this._hydratingSettings = true;

        try {

            // Apply settings to UI
            const enableReminders = this.deps.getElementById(DOM_IDS.ENABLE_REMINDERS);
            const indefiniteCheckbox = this.deps.getElementById(DOM_IDS.INDEFINITE_CHECKBOX);
            const dueDatesReminders = this.deps.getElementById(DOM_IDS.DUE_DATES_REMINDERS);
            const repeatCount = this.deps.getElementById(DOM_IDS.REPEAT_COUNT);
            const frequencyValue = this.deps.getElementById(DOM_IDS.FREQUENCY_VALUE);
            const frequencyUnit = this.deps.getElementById(DOM_IDS.FREQUENCY_UNIT);

            const browserNotifications = this.deps.getElementById(DOM_IDS.BROWSER_NOTIFICATIONS);

            if (enableReminders) enableReminders.checked = reminders.enabled;
            if (indefiniteCheckbox) indefiniteCheckbox.checked = reminders.indefinite;
            if (dueDatesReminders) dueDatesReminders.checked = reminders.dueDatesReminders;
            // Only check browser notifications if permission is still granted.
            // Native app: the WebView has no web Notification API, so verify against
            // the native permission — the web-only check silently uncleared the box
            // on every launch, killing system reminders until re-enabled by hand.
            if (browserNotifications) {
                if (isNativeApp()) {
                    const nativePerm = await checkNotificationPermission();
                    browserNotifications.checked = !!reminders.browserNotifications && nativePerm === 'granted';
                } else {
                    browserNotifications.checked = reminders.browserNotifications &&
                        typeof Notification !== 'undefined' && Notification.permission === 'granted';
                }
            }
            const privacyNotice = this.deps.getElementById(DOM_IDS.PRIVACY_NOTICE_DETAILS);
            if (privacyNotice) privacyNotice.open = reminders.privacyNoticeOpen ?? false;
            if (repeatCount) repeatCount.value = reminders.repeatCount;
            if (frequencyValue) frequencyValue.value = reminders.frequencyValue;
            if (frequencyUnit) frequencyUnit.value = reminders.frequencyUnit;

            // Show/hide frequency settings dynamically
            const frequencySection = this.deps.getElementById(DOM_IDS.FREQUENCY_SECTION);
            if (frequencySection) {
                frequencySection.classList.toggle(DOM_CLASSES.HIDDEN, !reminders.enabled);
            }

            const repeatCountRow = this.deps.getElementById(DOM_IDS.REPEAT_COUNT_ROW);
            if (repeatCountRow) {
                repeatCountRow.style.display = reminders.indefinite ? "none" : "block";
            }

            // Show/hide reminder buttons on load
            this.updateReminderButtons();
            this.renderNextReminderSummary();
            this.syncPluginNoticeNote();
            this.syncDueDatesButtonNote();

        } finally {
            // `toggle` on <details> is queued as a task, so it lands AFTER this
            // function returns — release the guard on the next turn, not
            // synchronously.
            //
            // In `finally` because a throw between here and the flag being set
            // would otherwise strand it at `true`, and every later due-date and
            // privacy interaction would silently no-op — a failure shaped exactly
            // like the bug this guard exists to prevent. Nothing in the guarded
            // span currently throws (checkNotificationPermission catches its own
            // errors and returns null), but that safety lives in another module,
            // so it holds by audit rather than by construction. This makes it
            // structural.
            setTimeout(() => { this._hydratingSettings = false; }, 0);
        }
    }

    /**
     * Save reminder state for a specific task
     * @param {string} taskId - The ID of the task
     * @param {boolean} isEnabled - Whether reminders are enabled for this task
     * @returns {Promise<void>}
     */
    async saveTaskReminderState(taskId, isEnabled) {

        // Wait for core systems (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        const state = this._state();
        if (!state) {
            console.error('❌ State data required for saveTaskReminderState');
            throw new Error('State data not found');
        }

        const activeCycle = getActiveRoutineId(state);
        const routine = getActiveRoutine(state);
        if (!activeCycle || !routine) {
            console.error('❌ No active cycle found for task reminder state');
            return;
        }

        if (!routine.tasks?.some(t => t.id === taskId)) {
            console.warn(`⚠️ Task with ID "${taskId}" not found in active cycle`);
            return;
        }

        // Written inside the producer (CLAUDE.md #13). This used to flip the flag on
        // the live task first, then assign the whole routine back over itself.
        const AppStateTask = typeof this.deps.AppState === 'function' ? this.deps.AppState() : this.deps.AppState;
        await AppStateTask.update(draft => {
            const routine = getRoutine(draft, activeCycle);
            const task = routine?.tasks?.find(t => t.id === taskId);
            if (task) task.remindersEnabled = isEnabled;
            // The next occurrence of a recurring task takes this flag from its
            // template; without the sync the toggle held only until then.
            syncTemplateFromTask(routine, taskId, { remindersEnabled: isEnabled });
        }, true); // immediate save for task changes

    }

    /**
     * Send reminder notification and schedule next one
     */
    async sendReminderNotificationIfNeeded() {

        // Wait for core systems (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        // State only. Return, don't throw: this runs inside a timer
        // callback, where a throw becomes an unhandled rejection — matching
        // how scheduleNextReminder already handles the same condition.
        const state = this._state();
        if (!state) {
            console.error('❌ State data required for sendReminderNotificationIfNeeded');
            return;
        }

        const remindersSettings = state.customReminders || {};

        // Read task state from AppState, never the DOM (CLAUDE.md rule #14):
        // the DOM holds only the active routine's currently RENDERED tasks, so
        // render timing, mid-switch states, and filtered/collapsed views all
        // leaked into reminder decisions when this queried
        // querySelectorAll(TASK) + .reminder-active + .checked.
        const incompleteTasks = (getActiveRoutine(state)?.tasks || [])
            .filter(t => t.remindersEnabled && !t.completed)
            .map(t => t.text);

        if (incompleteTasks.length === 0) {
            this.stopReminders();
            return;
        }

        // Check if max reminders reached
        const timesReminded = remindersSettings.timesReminded || 0;
        if (!remindersSettings.indefinite && timesReminded >= remindersSettings.repeatCount) {
            this.stopReminders();
            return;
        }

        // Send notification
        // Dismiss previous reminder notification to prevent stacking
        if (this._activeReminderNotification?.parentNode) {
            this._activeReminderNotification.remove();
        }
        // No duration = requires manual dismissal (user may be away from app)
        // Use \n instead of <br> - CSS white-space: pre-line renders newlines (XSS-safe)
        this._activeReminderNotification = this.deps.showNotification(`${getLabel('notify.reminderTasksToComplete')}\n~ ${incompleteTasks.join("\n~ ")}`, "info", 0, { icon: 'bell' });

        // Send a system notification if enabled.
        if (remindersSettings.browserNotifications) {
            const notificationBody = incompleteTasks.map(t => `~ ${t}`).join('\n');

            // Native (Capacitor): NO immediate send — the OS-scheduled series
            // (syncNativeReminderSeries) already has an occurrence at this exact
            // time, so an immediate send would double-notify on Android. The
            // series is re-anchored below via scheduleNextReminder().
            // The Chrome extension likewise: its background worker posts this
            // occurrence from the alarm Chrome holds, side panel open or not.
            if (!isNativeApp() && !canScheduleExtensionNotifications() && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                try {
                    // Clears the earlier reminder first so this one alerts
                    // instead of silently replacing it (systemNotifications.js).
                    await postSystemNotification({
                        title: getLabel('notify.reminderNotificationTitle'),
                        body: notificationBody,
                        tag: SYSTEM_NOTIFICATIONS.TAG_REMINDER
                    });
                } catch (e) {
                    console.warn('⚠️ Browser notification failed:', e);
                }
            }
        }

        // Update counter and next reminder time
        const multiplier = FREQUENCY_MS[remindersSettings.frequencyUnit] || FREQUENCY_MS.minutes;
        const intervalMs = remindersSettings.frequencyValue * multiplier;
        const now = Date.now();

        // ✅ Use AppState only (no localStorage fallback)
        const AppStateNotify = typeof this.deps.AppState === 'function' ? this.deps.AppState() : this.deps.AppState;
        if (AppStateNotify?.isReady?.()) {
            await AppStateNotify.update(state => {
                // Fix: Write to customReminders (where every reader looks)
                // Previously wrote to cycles[id].reminders which was never read back
                if (state.customReminders) {
                    state.customReminders.timesReminded = timesReminded + 1;
                    state.customReminders.nextReminderTime = now + intervalMs;
                }
            }, true); // immediate save for reminders
        } else {
            console.error('❌ AppState not ready for sendReminderNotificationIfNeeded');
            return;
        }

        this.renderNextReminderSummary();
        // Schedule next reminder
        this.scheduleNextReminder();
    }

    /**
     * Start the reminder system.
     *
     * Calls are serialised. One boot starts reminders from several places (init,
     * the afterApp hook, appInit's settings load, the routine loader), and
     * overlapping runs each saw the same overdue nextReminderTime and each
     * posted the catch-up: three notifications for one overdue reminder,
     * measured Oct 2026. Queued, a later run reads the time the earlier one
     * just wrote and only re-arms.
     * @returns {Promise<void>}
     */
    startReminders() {
        // Idle: start now, same timing as an unserialised call. Busy: queue.
        const run = this._startRemindersRunning
            ? this._startRemindersRunning.then(() => this._startRemindersNow())
            : this._startRemindersNow();
        const settled = run.catch(() => {}).then(() => {
            if (this._startRemindersRunning === settled) this._startRemindersRunning = null;
        });
        this._startRemindersRunning = settled;
        return run;
    }

    /** One run of startReminders(); call through startReminders(), never directly. */
    async _startRemindersNow() {

        // Wait for core systems (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        // Clear any existing timeout
        if (this.state.reminderTimeoutId) {
            clearTimeout(this.state.reminderTimeoutId);
            this.state.reminderTimeoutId = null;
        }

        // Every way out below that leaves reminders off also clears the series
        // the phone may still hold (native only) — as dueDates.syncDueDateNotifications
        // does. The OS keeps scheduled notifications through a factory reset, a
        // restore or an import that turns reminders off, and nothing else on
        // those paths cancels them, so the phone kept delivering reminders the
        // app no longer has.
        // Awaited: startReminders() is serialised, so a series scheduled by the
        // next call can never be cancelled by this one landing late.
        const clearNativeSeries = async () => {
            if (isNativeApp()) await cancelNativeReminderSeries(LIMITS.NATIVE_REMINDER_SCHEDULE_MAX);
            await cancelExtensionNotifications(EXTENSION_NOTIFICATION_KINDS.REMINDER);
        };

        // State only
        const state = this._state();
        if (!state) {
            console.warn('⚠️ No state data yet - reminders will start after cycle creation');
            await clearNativeSeries();
            return; // Gracefully exit - reminders will start when data exists
        }

        const remindersSettings = state.customReminders || {};

        if (!remindersSettings.enabled) {
            await clearNativeSeries();
            return;
        }

        const now = Date.now();
        const nextReminderTime = remindersSettings.nextReminderTime || now;
        const timesReminded = remindersSettings.timesReminded || 0;

        // Check if max reminders already sent
        if (!remindersSettings.indefinite && timesReminded >= remindersSettings.repeatCount) {
            await clearNativeSeries();
            return;
        }

        // Check if we're overdue for a reminder (catch-up)
        if (now >= nextReminderTime) {
            await this.sendReminderNotificationIfNeeded();
        }

        // Always schedule the next reminder when enabled (even if we just sent one)
        // ✅ This ensures the interval is created for tests and normal operation
        this.scheduleNextReminder();

    }

    /**
     * Schedule the next reminder timeout
     */
    async scheduleNextReminder() {
        // Wait for core systems (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        const state = this._state();
        if (!state) {
            console.error('❌ State data required for scheduleNextReminder');
            return;
        }

        const remindersSettings = state.customReminders || {};

        if (!remindersSettings.enabled) {
            return;
        }

        const now = Date.now();
        let nextReminderTime = remindersSettings.nextReminderTime || now;
        let timeUntilNext = nextReminderTime - now;

        // ✅ If no future reminder time is set, calculate it from frequency settings
        if (timeUntilNext <= 0) {
            const multiplier = FREQUENCY_MS[remindersSettings.frequencyUnit] || FREQUENCY_MS.minutes;
            const intervalMs = (remindersSettings.frequencyValue || 1) * multiplier;
            nextReminderTime = now + intervalMs;
            timeUntilNext = intervalMs;
        }

        // Clear any existing timeout
        if (this.state.reminderTimeoutId) {
            clearTimeout(this.state.reminderTimeoutId);
        }

        // Schedule the next reminder.
        //
        // setTimeout stores its delay as a signed 32-bit int, so anything above
        // ~24.8 days overflows and fires IMMEDIATELY (Node warns outright:
        // "does not fit into a 32-bit signed integer. Timeout duration was set
        // to 1"). The frequency input offers Days with min="1" and no max, so
        // "every 30 days" — the obvious monthly reminder — overflowed. And
        // because the fired handler reschedules, each immediate fire armed
        // another: a notification LOOP, unbounded whenever `indefinite` is set
        // (the repeatCount short-circuit is the only thing that stops it
        // otherwise). Verified Aug 2026: 25/30/60 days and 720 hours overflow;
        // 7 days and 596 hours do not.
        //
        // Clamping here rather than at the interval math covers every entry
        // path, including a nextReminderTime restored from previously-saved
        // state. nextReminderTime remains the true target; we just re-arm until
        // the clock actually reaches it.
        this.state.reminderTimeoutId = setTimeout(async () => {
            if (Date.now() < nextReminderTime) {
                this.scheduleNextReminder(); // not due yet — re-arm for the remainder
                return;
            }
            await this.sendReminderNotificationIfNeeded();
        }, Math.min(timeUntilNext, LIMITS.MAX_TIMEOUT_MS));

        // Native: mirror the upcoming occurrences as OS-scheduled notifications
        // so they deliver while the app is backgrounded/closed (fire-and-forget;
        // the bridge swallows its own errors and no-ops on the web).
        this.syncNativeReminderSeries();

    }

    /**
     * Mirror the upcoming reminder occurrences into OS-scheduled local
     * notifications (native only). The WebView's JS timer dies the moment the
     * OS suspends the app, so these are the only reminders that reach the user
     * with the app backgrounded or closed. Every call re-anchors the whole
     * series from current settings; stopReminders() clears it.
     */
    async syncNativeReminderSeries() {
        // The Chrome extension schedules the same series with Chrome, whose
        // background worker posts it while the side panel is closed.
        const inExtension = canScheduleExtensionNotifications();
        if (!isNativeApp() && !inExtension) return;

        const remindersSettings = this._state()?.customReminders || {};

        // Off, or system notifications not opted in — make sure nothing is pending.
        if (!remindersSettings.enabled || !remindersSettings.browserNotifications) {
            if (inExtension) await cancelExtensionNotifications(EXTENSION_NOTIFICATION_KINDS.REMINDER);
            else await cancelNativeReminderSeries(LIMITS.NATIVE_REMINDER_SCHEDULE_MAX);
            return;
        }

        const multiplier = FREQUENCY_MS[remindersSettings.frequencyUnit] || FREQUENCY_MS.minutes;
        const intervalMs = (remindersSettings.frequencyValue || 1) * multiplier;
        const now = Date.now();
        let startAt = remindersSettings.nextReminderTime || (now + intervalMs);
        if (startAt <= now) startAt = now + intervalMs;

        // Respect the repeat cap: only schedule the reminders still owed.
        const timesReminded = remindersSettings.timesReminded || 0;
        const count = remindersSettings.indefinite
            ? LIMITS.NATIVE_REMINDER_SCHEDULE_MAX
            : Math.max(0, (remindersSettings.repeatCount || 0) - timesReminded);

        // Content is static — future task state is unknowable at schedule time;
        // the series is re-anchored on every fire/change, so staleness is bounded.
        if (inExtension) {
            const title = getLabel('notify.reminderNotificationTitle');
            const body = getLabel('notify.reminderBackgroundBody');
            await scheduleExtensionNotifications({
                kind: EXTENSION_NOTIFICATION_KINDS.REMINDER,
                items: Array.from({ length: Math.min(count, LIMITS.NATIVE_REMINDER_SCHEDULE_MAX) }, (_, i) => ({ at: startAt + i * intervalMs, title, body })),
                maxCount: LIMITS.NATIVE_REMINDER_SCHEDULE_MAX,
                tag: SYSTEM_NOTIFICATIONS.TAG_REMINDER
            });
            return;
        }
        await scheduleNativeReminderSeries({
            title: getLabel('notify.reminderNotificationTitle'),
            body: getLabel('notify.reminderBackgroundBody'),
            startAt,
            intervalMs,
            count,
            maxCount: LIMITS.NATIVE_REMINDER_SCHEDULE_MAX
        });
    }

    /**
     * Set up reminder button event handler for a specific task
     * @param {HTMLElement} button - The reminder button element
     * @param {Object} taskContext - Context containing task ID
     * @returns {void}
     */
    setupReminderButtonHandler(button, taskContext) {
        const { assignedTaskId } = taskContext;
        const safeAdd = this.deps.safeAddEventListener;

        button._reminderClickHandler = async () => {
            // Wait for core systems (DI-pure)
            const appInitModule = this.deps.appInit;
            if (appInitModule?.waitForCore) {
                await appInitModule.waitForCore();
            }

            // ✅ Read fresh state (source of truth)
            const state = this._state();
            if (!state) {
                console.error('❌ Cannot toggle reminder - no data available');
                return;
            }

            const task = getActiveRoutine(state)?.tasks?.find(t => t.id === assignedTaskId);

            if (!task) {
                console.warn('⚠️ Task not found for reminder toggle:', assignedTaskId);
                return;
            }

            // Toggle based on AppState, not DOM
            const isCurrentlyEnabled = task.remindersEnabled === true;
            const isActive = !isCurrentlyEnabled;

            button.classList.toggle(DOM_CLASSES.REMINDER_ACTIVE, isActive);
            button.setAttribute("aria-pressed", isActive.toString());

            await this.saveTaskReminderState(assignedTaskId, isActive);
            // Turning a bell ON is a request to be reminded, and with the global
            // switch off nothing would ever fire. Switch it on, the way a first
            // due date switches due-date notices on (Oct 2026). Turning a bell
            // OFF leaves the global switch alone: other tasks may still have theirs.
            let autoEnabled = false;
            if (isActive && state.customReminders?.enabled !== true) {
                autoEnabled = await this._autoEnableReminders();
            }
            // No autoSaveReminders() here. This button lives on the TASK LIST, not in
            // the reminders modal, so it is reachable while that form is still at its
            // HTML defaults — and the rebuild-from-DOM save then wiped the global
            // settings. The task state is persisted above, and the one global
            // change this click can make (switching reminders on) is patched into
            // state by _autoEnableReminders(), not read back from the form.
            this.startReminders();

            // Update undo/redo button states
            this.deps.updateUndoRedoButtons();

            if (isActive) {
                // Fresh read: the auto-enable above may have just changed it.
                const reminderSettings = this._state()?.customReminders || state.customReminders || {};

                // Normally the switch is on by now (switched on above if it was
                // off). If that failed (state not ready), the task's own flag is
                // still saved, and the MESSAGE must not claim a reminder is running
                // while the global switch is off: startReminders() returns immediately on
                // `!remindersSettings.enabled`, so nothing fires. Worse, the
                // enabled-copy interpolates the stored frequency, promising a
                // schedule ("Every 1 hours") read from the very object whose
                // enabled:false makes it inert. The 🔔 button is reachable in this
                // state because updateReminderButtons() deliberately stopped
                // gating its visibility on the global setting — it is controlled
                // by taskOptionButtons customization instead.
                const remindersGloballyEnabled = reminderSettings.enabled === true;

                let message;
                let notificationType;
                let actionLabel;
                if (remindersGloballyEnabled) {
                    const freq = Number(reminderSettings.frequencyValue) || 0;
                    // The unit as a word for that number ("1 minute", "2 minutes"):
                    // the stored key is always plural, and was written as is
                    // ("Every 1 minutes") until Dec 2026.
                    const unitKey = Object.prototype.hasOwnProperty.call(FREQUENCY_UNIT_LABEL_KEYS, reminderSettings.frequencyUnit)
                        ? FREQUENCY_UNIT_LABEL_KEYS[reminderSettings.frequencyUnit]
                        : FREQUENCY_UNIT_LABEL_KEYS.hours;
                    const settingsText = freq > 0
                        ? getLabel('notify.reminderEveryFrequency', { vars: { freq, unit: getLabel(unitKey, { count: freq }) } })
                        : getLabel('notify.reminderCustomSettings');
                    const messageKey = autoEnabled ? 'notify.reminderAutoEnabled' : 'notify.reminderEnabledWithSettings';
                    message = getLabel(messageKey, { vars: { settings: settingsText } });
                    notificationType = 'success';
                    actionLabel = getLabel('notify.reminderOpenSettings');
                } else {
                    // 'info' rather than 'success': the actionable truth is
                    // that no notification will arrive yet.
                    message = getLabel('notify.reminderSelectedGlobalOff');
                    notificationType = 'info';
                    actionLabel = getLabel('notify.reminderTurnOnReminders');
                }

                const notificationElement = this.deps.showNotification(
                    message,
                    notificationType,
                    UI_TIMEOUTS.NOTIFICATION_SLOW,
                    {
                        icon: 'bell',
                        actionButton: {
                            label: actionLabel,
                            onClick: () => this.openRemindersModal()
                        }
                    }
                );

                // Enable line breaks in the notification content
                const notificationContent = notificationElement?.querySelector(DOM_SELECTORS.NOTIFICATION_CONTENT);
                if (notificationContent) {
                    notificationContent.style.whiteSpace = 'pre-line';
                }
            } else {
                this.deps.showNotification(getLabel('notify.taskReminderDisabled'), 'info', UI_TIMEOUTS.NOTIFICATION_BRIEF, { icon: 'bell' });
            }
        };
        safeAdd(button, "click", button._reminderClickHandler);
    }

    /**
     * Switch global reminders on for a task's 🔔, keeping the saved schedule.
     *
     * Patches state directly (updateReminderSettings), never autoSaveReminders():
     * the bell is reachable while the reminders form is still at its HTML
     * defaults, and a whole-form save from there wipes the user's settings.
     * The timer fields start the way the main switch starts them. A schedule
     * that could never fire is repaired: a frequency of 0 takes the default,
     * and "not indefinite, repeat 0 times" (what new data is created with)
     * becomes indefinite. A real repeat cap the user set is kept.
     * @returns {Promise<boolean>} true when reminders were switched on
     */
    async _autoEnableReminders() {
        const current = { ...DEFAULT_REMINDERS, ...(this._state()?.customReminders || {}) };
        const frequencyValue = current.frequencyValue > 0 ? current.frequencyValue : DEFAULT_REMINDERS.frequencyValue;
        const frequencyUnit = FREQUENCY_MS[current.frequencyUnit] ? current.frequencyUnit : DEFAULT_REMINDERS.frequencyUnit;
        const indefinite = current.indefinite === true || !(current.repeatCount >= 1);
        const now = Date.now();
        const saved = await this.updateReminderSettings({
            enabled: true,
            indefinite,
            frequencyValue,
            frequencyUnit,
            nextReminderTime: now + frequencyValue * FREQUENCY_MS[frequencyUnit],
            reminderStartTime: now,
            timesReminded: 0
        });
        if (!saved) return false;

        // Keep the reminders form in step if it has been built.
        const enableReminders = this.deps.getElementById(DOM_IDS.ENABLE_REMINDERS);
        if (enableReminders) enableReminders.checked = true;
        this.deps.getElementById(DOM_IDS.FREQUENCY_SECTION)?.classList.remove(DOM_CLASSES.HIDDEN);
        return true;
    }

    /**
     * Update visibility and state of all reminder buttons
     */
    async updateReminderButtons() {

        // Wait for core systems (DI-pure)
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        // State only
        const state = this._state();
        if (!state) {
            console.error('❌ State data required for updateReminderButtons');
            return;
        }

        const currentCycle = getActiveRoutine(state);
        const reminderSettings = state.customReminders || {};
        const remindersGloballyEnabled = reminderSettings.enabled === true;

        this.deps.querySelectorAll(DOM_SELECTORS.TASK).forEach(taskItem => {
          const buttonContainer = taskItem.querySelector(DOM_SELECTORS.TASK_OPTIONS);
          const reminderButton = buttonContainer?.querySelector(DOM_SELECTORS.ENABLE_TASK_REMINDERS);

          const taskId = taskItem.dataset.taskId;
          if (!taskId) {
            console.warn("⚠ Skipping task with missing ID:", taskItem);
            return;
          }

          // Get task data from state
          const taskData = currentCycle?.tasks?.find(t => t.id === taskId);
          const isActive = taskData?.remindersEnabled === true;

          // ✅ NO LONGER control button visibility based on global settings
          // Button visibility is now controlled by taskOptionButtons customization
          // Only update the button state (active/inactive) if it exists
          if (reminderButton) {
            reminderButton.classList.toggle(DOM_CLASSES.REMINDER_ACTIVE, isActive);
            reminderButton.setAttribute("aria-pressed", isActive.toString());
          }
        });

    }

    /**
     * Set up event listeners for reminder input changes
     */
    setupReminderInputListeners() {

        // Indefinite checkbox listener
        const indefiniteCheckbox = this.deps.getElementById(DOM_IDS.INDEFINITE_CHECKBOX);
        if (indefiniteCheckbox) {
            replaceStoredEventListener(indefiniteCheckbox, "change", "__miniCycleRemindersIndefiniteChangeHandler", () => {

                const repeatCountRow = this.deps.getElementById(DOM_IDS.REPEAT_COUNT_ROW);
                if (repeatCountRow) {
                    repeatCountRow.style.display = indefiniteCheckbox.checked ? "none" : "block";
                }

                this.updateReminderSettings({ indefinite: indefiniteCheckbox.checked })
                    .then(() => this.startReminders());
            });
        }

        // Due dates reminders listener
        const dueDatesReminders = this.deps.getElementById(DOM_IDS.DUE_DATES_REMINDERS);
        if (dueDatesReminders) {
            replaceStoredEventListener(dueDatesReminders, "change", "__miniCycleRemindersDueDatesChangeHandler", async () => {
                if (this._hydratingSettings) return;
                await this.handleDueDateNoticesToggle(dueDatesReminders.checked);
            });
        }

        // Reminder input listeners (repeat count, frequency value, frequency unit)
        ["repeatCount", "frequencyValue", "frequencyUnit"].forEach(id => {
            const element = this.deps.getElementById(id);
            if (element) {
                replaceStoredEventListener(element, "input", "__miniCycleRemindersInputHandler", () => {

                    const state = this._state();
                    if (!state) {
                        console.error('❌ State data required for reminder input change');
                        return;
                    }

                    const settings = state.customReminders || {};
                    if (!settings.enabled) return;

                    const frequencyValue = parseInt(this.deps.getElementById(DOM_IDS.FREQUENCY_VALUE)?.value) || 0;
                    const frequencyUnit = this.deps.getElementById(DOM_IDS.FREQUENCY_UNIT)?.value || "hours";
                    const patch = {
                        repeatCount: parseInt(this.deps.getElementById(DOM_IDS.REPEAT_COUNT)?.value) || 0,
                        frequencyValue,
                        frequencyUnit
                    };

                    // The timer fields are derived from the frequency, so this handler
                    // owns them too — restating autoSaveReminders' reset rule for the
                    // one case that can reach it.
                    if (settings.frequencyValue !== frequencyValue || settings.frequencyUnit !== frequencyUnit) {
                        const now = Date.now();
                        const multiplier = FREQUENCY_MS[frequencyUnit] || FREQUENCY_MS.minutes;
                        patch.nextReminderTime = now + (frequencyValue * multiplier);
                        patch.reminderStartTime = now;
                        patch.timesReminded = 0;
                    }

                    this.updateReminderSettings(patch).then(() => this.startReminders());
                });
            }
        });

        // Browser notifications toggle listener
        const browserNotificationsCheckbox = this.deps.getElementById(DOM_IDS.BROWSER_NOTIFICATIONS);
        if (browserNotificationsCheckbox) {
            replaceStoredEventListener(browserNotificationsCheckbox, "change", "__miniCycleRemindersBrowserNotificationsChangeHandler", () => {
                if (browserNotificationsCheckbox.checked) {
                    // Uncheck immediately — only re-check after confirmation + permission
                    browserNotificationsCheckbox.checked = false;

                    // Native (Capacitor) path — the Android WebView lacks the web
                    // Notification API, so request the LocalNotifications permission.
                    if (isNativeApp()) {
                        const enableNative = async () => {
                            const permission = await requestNotificationPermission();
                            if (permission === 'granted') {
                                browserNotificationsCheckbox.checked = true;
                                await this.updateReminderSettings({ browserNotifications: true });
                                // Anchor the OS-scheduled series now — waiting for
                                // the next JS fire could be hours away, and the app
                                // may be backgrounded before then.
                                this.syncNativeReminderSeries();
                                this.deps.showNotification(getLabel('reminders.permissionGranted'), 'success', UI_TIMEOUTS.NOTIFICATION_MEDIUM);
                            } else {
                                this.deps.showNotification(getLabel('reminders.permissionDenied'), 'info', UI_TIMEOUTS.NOTIFICATION_EXTENDED);
                            }
                        };
                        const showConfirmNative = this.deps.showConfirmationModal;
                        if (showConfirmNative) {
                            showConfirmNative({
                                title: getLabel('reminders.browserNotifications'),
                                message: getLabel('reminders.browserNotificationsWarning'),
                                confirmText: getLabel('button.enable'),
                                cancelText: getLabel('button.cancel'),
                                callback: (confirmed) => { if (confirmed) enableNative(); }
                            });
                        } else {
                            enableNative();
                        }
                        return;
                    }

                    // Case 1: Browser doesn't support Notification API
                    if (typeof Notification === 'undefined') {
                        this.deps.showNotification(getLabel('reminders.permissionUnsupported'), 'warning', UI_TIMEOUTS.NOTIFICATION_LONG);
                        return;
                    }

                    // Case 2: Permission was previously denied/blocked — can't re-prompt
                    if (Notification.permission === 'denied') {
                        this.deps.showNotification(getLabel('reminders.permissionBlocked'), 'warning', UI_TIMEOUTS.NOTIFICATION_SLOW);
                        return;
                    }

                    // Desktop (Electron): the shell pre-grants the permission, so the
                    // "already granted" case below would tick the box with no consent
                    // shown and nothing posted — and macOS only asks the user to allow
                    // miniCycle the first time a notification is actually posted, which
                    // was the first reminder, hours later, with nobody looking. Go
                    // through the confirmation and post the test notification NOW, so
                    // the system prompt appears while the user is at the screen (on
                    // Windows the toast itself is the confirmation). Electron cannot
                    // read the OS's answer, so the toast says where to look if nothing
                    // appeared.
                    if (isDesktopApp()) {
                        const enableDesktop = () => {
                            try {
                                new Notification(getLabel('reminders.testNotificationTitle'), {
                                    body: getLabel('reminders.permissionGranted'), silent: true
                                });
                                browserNotificationsCheckbox.checked = true;
                                this.updateReminderSettings({ browserNotifications: true });
                                this.deps.showNotification(getLabel('reminders.permissionGrantedDesktop'), 'success', UI_TIMEOUTS.NOTIFICATION_EXTENDED);
                            } catch (testErr) {
                                console.warn('⚠️ Test notification failed:', testErr);
                                this.deps.showNotification(getLabel('reminders.permissionTestFailed'), 'warning', UI_TIMEOUTS.NOTIFICATION_SLOW);
                            }
                        };
                        const showConfirmDesktop = this.deps.showConfirmationModal;
                        if (showConfirmDesktop) {
                            showConfirmDesktop({
                                title: getLabel('reminders.browserNotifications'),
                                message: getLabel('reminders.browserNotificationsWarning'),
                                confirmText: getLabel('button.enable'),
                                cancelText: getLabel('button.cancel'),
                                callback: (confirmed) => { if (confirmed) enableDesktop(); }
                            });
                        } else {
                            enableDesktop();
                        }
                        return;
                    }

                    // Case 3: Permission already granted — skip confirmation, just enable
                    if (Notification.permission === 'granted') {
                        browserNotificationsCheckbox.checked = true;
                        // (the sync is the Chrome extension's: a no-op on the web)
                        this.updateReminderSettings({ browserNotifications: true })
                            .then(() => this.syncNativeReminderSeries());
                        this.deps.showNotification(getLabel('reminders.permissionGranted'), 'success', UI_TIMEOUTS.NOTIFICATION_MEDIUM);
                        return;
                    }

                    // Case 4: Permission is "default" — show privacy warning then request
                    const showConfirm = this.deps.showConfirmationModal;
                    if (!showConfirm) {
                        console.warn('⚠️ showConfirmationModal not available');
                        return;
                    }

                    showConfirm({
                        title: getLabel('reminders.browserNotifications'),
                        message: getLabel('reminders.browserNotificationsWarning'),
                        confirmText: getLabel('button.enable'),
                        cancelText: getLabel('button.cancel'),
                        callback: async (confirmed) => {
                            if (!confirmed) return;

                            try {
                                // The Chrome extension's pages are not a website:
                                // the web request has nothing to ask there. What
                                // decides it is the extension's own (optional)
                                // notifications permission, which Chrome asks for
                                // in its own dialog — from this click, while the
                                // user action still counts.
                                const permission = isExtensionApp()
                                    ? await requestExtensionNotificationPermission()
                                    : await Notification.requestPermission();
                                if (permission === 'granted') {
                                    // Verify with a test notification
                                    try {
                                        const test = new Notification(getLabel('reminders.testNotificationTitle'), { body: getLabel('reminders.permissionGranted'), silent: true });
                                        test.close();
                                        browserNotificationsCheckbox.checked = true;
                                        // Then hand the upcoming reminders to Chrome (the
                                        // extension only; a no-op on the web).
                                        this.updateReminderSettings({ browserNotifications: true })
                                            .then(() => this.syncNativeReminderSeries());
                                        this.deps.showNotification(getLabel('reminders.permissionGranted'), 'success', UI_TIMEOUTS.NOTIFICATION_MEDIUM);
                                    } catch (testErr) {
                                        console.warn('⚠️ Test notification failed:', testErr);
                                        this.deps.showNotification(getLabel('reminders.permissionTestFailed'), 'warning', UI_TIMEOUTS.NOTIFICATION_SLOW);
                                    }
                                } else if (permission === 'denied') {
                                    this.deps.showNotification(getLabel('reminders.permissionDenied'), 'info', UI_TIMEOUTS.NOTIFICATION_EXTENDED);
                                } else if (permission === 'unsupported') {
                                    this.deps.showNotification(getLabel('reminders.permissionUnsupported'), 'warning', UI_TIMEOUTS.NOTIFICATION_LONG);
                                } else {
                                    // "default" — user dismissed the prompt without choosing
                                    this.deps.showNotification(getLabel('reminders.permissionDenied'), 'info', UI_TIMEOUTS.NOTIFICATION_EXTENDED);
                                }
                            } catch (e) {
                                console.warn('⚠️ Notification permission request failed:', e);
                                this.deps.showNotification(getLabel('reminders.permissionUnsupported'), 'warning', UI_TIMEOUTS.NOTIFICATION_LONG);
                            }
                        }
                    });
                } else {
                    // Toggling OFF — save, then clear any OS-scheduled series
                    // (syncNativeReminderSeries reads the saved "off" state and
                    // cancels; no-op on the web).
                    this.updateReminderSettings({ browserNotifications: false })
                        .then(() => this.syncNativeReminderSeries());
                    this.deps.showNotification(getLabel('reminders.browserNotificationsDisabled'), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
                }
            });
        }

        // Privacy notice toggle — remember open/closed state
        const privacyNoticeDetails = this.deps.getElementById(DOM_IDS.PRIVACY_NOTICE_DETAILS);
        if (privacyNoticeDetails) {
            replaceStoredEventListener(privacyNoticeDetails, "toggle", "__miniCycleRemindersPrivacyToggleHandler", () => {
                // `toggle` also fires when loadRemindersSettings() sets `.open` during
                // hydration, so this is exactly where a rebuild-from-DOM save used to
                // land mid-hydration.
                if (this._hydratingSettings) return;
                this.updateReminderSettings({ privacyNoticeOpen: privacyNoticeDetails.open });
            });
        }

    }

    /**
     * Set up modal close listeners for reminders modal
     * (Extracted from orchestrator.js Phase 3c)
     */
    setupModalCloseListeners() {
        const remindersModal = this.deps.getModal('reminders');
        const closeRemindersBtn = this.deps.getElementById(DOM_IDS.CLOSE_REMINDERS_BTN);

        if (!remindersModal) {
            console.warn('⚠️ Reminders modal not found');
            return;
        }

        if (closeRemindersBtn) {
            replaceStoredEventListener(closeRemindersBtn, "click", "__miniCycleRemindersCloseClickHandler", () => {
                this.closeRemindersModal();
            });
        }

        // Close on outside click (overlay area of the dialog)
        replaceStoredEventListener(remindersModal, "click", "__miniCycleRemindersModalClickHandler", (event) => {
            if (event.target === remindersModal && !isClickOnNotification(event)) {
                this.closeRemindersModal();
            }
        });

        // Restore focus when dialog closes
        replaceStoredEventListener(remindersModal, "close", "__miniCycleRemindersModalCloseHandler", () => {
            this._stopSummaryRefresh();
            restoreFocusAfterClose(remindersModal, { fallbacks: [this.deps.getElementById(DOM_IDS.OPEN_REMINDERS_MODAL)] });
        });
        installDialogTabWrap(remindersModal);

    }

    /**
     * Wire the open-reminders-modal button listener
     * Moved from orchestrator.js for proper module ownership
     */
    wireOpenRemindersModalListener() {
        const openBtn = this.deps.getElementById(DOM_IDS.OPEN_REMINDERS_MODAL);
        // Say when reminders can arrive where the settings are, instead of
        // letting a closed tab's (or a closed desktop window's) silence look
        // like a bug. The wording is per shell: web, desktop app, extension.
        // It folds like the Privacy Notice: the summary names it, the text is
        // a tap away. The 🔔 note next to it stays open — it is the one thing a
        // user who sees no reminder needs to know.
        const webNote = this.deps.getElementById(DOM_IDS.REMINDERS_WEB_NOTE);
        if (webNote) {
            const summary = webNote.querySelector('summary');
            if (summary) summary.textContent = getLabel('reminders.webOnlySummary');
            const text = this.deps.getElementById(DOM_IDS.REMINDERS_WEB_NOTE_TEXT);
            if (text) text.textContent = getLabel('reminders.webOnlyNote');
            // The phone apps have nothing to explain: theirs arrive with the app closed.
            webNote.hidden = isNativeApp();
        }
        const bellNote = this.deps.getElementById(DOM_IDS.REMINDERS_BELL_NOTE);
        if (bellNote) bellNote.textContent = getLabel('reminders.bellNote');
        // "Browser" vs "System" notifications is a platform variant of the label;
        // the HTML carries the web wording as its fallback.
        const browserLabel = this.deps.getElementById(DOM_IDS.BROWSER_NOTIFICATIONS)?.closest('label');
        const labelText = browserLabel && [...browserLabel.childNodes].reverse().find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
        if (labelText) labelText.textContent = ` ${getLabel('reminders.browserNotifications')}\n`;
        const privacyText = this.deps.getElementById(DOM_IDS.PRIVACY_NOTICE_TEXT);
        if (privacyText) privacyText.textContent = getLabel('reminders.privacyNotice');
        const dueNote = this.deps.getElementById(DOM_IDS.DUE_DATES_NOTE);
        if (dueNote) {
            const summary = dueNote.querySelector('summary');
            if (summary) summary.textContent = getLabel('reminders.dueDatesNoteSummary');
            const text = this.deps.getElementById(DOM_IDS.DUE_DATES_NOTE_TEXT);
            if (text) text.textContent = getLabel('reminders.dueDatesNote');
        }
        if (!openBtn) {
            console.warn('⚠️ open-reminders-modal button not found');
            return;
        }

        replaceStoredEventListener(openBtn, "click", "__miniCycleRemindersOpenClickHandler", async () => {
            // Usage tracked by the delegated listener (actionUsage.js, OPEN_REMINDERS_MODAL).
            const opened = await this.openRemindersModal();
            if (opened && typeof this.deps.hideMainMenu === 'function') {
                this.deps.hideMainMenu();
            }
        });

    }

    // ============================================
    // FALLBACK METHODS
    // ============================================

    fallbackNotification(message, type) {
    }

    /**
     * Live state, or null while AppState is not ready (first run before the
     * routine choice). Replaces the legacy loadMiniCycleData wrapper
     * (STATE_TRUTH_MIGRATION #25): reminder settings are `state.customReminders`,
     * the routine is getActiveRoutine(state).
     * @returns {Object|null}
     * @private
     */
    _state() {
        const AppState = typeof this.deps.AppState === 'function' ? this.deps.AppState() : this.deps.AppState;
        return AppState?.isReady?.() ? AppState.get() : null;
    }

    fallbackAddEventListener(element, event, handler) {
        if (element && element.addEventListener) {
            element.removeEventListener(event, handler);
            element.addEventListener(event, handler);
        } else {
            console.warn('⚠️ Could not add event listener:', event);
        }
    }
}

// ============================================
// MODULE INITIALIZATION & GLOBAL EXPORTS
// ============================================

// DI-pure module (no window.* fallbacks for dependencies)

let reminderManager = null;

/**
 * Initialize the reminder manager with dependencies
 * @param {Object} dependencies - Dependency injection object
 * @returns {Promise<MiniCycleReminders>} The initialized reminder manager
 */
export async function initReminderManager(dependencies = {}) {

    if (reminderManager) {
        return reminderManager;
    }

    reminderManager = new MiniCycleReminders(dependencies);
    await reminderManager.init();

    // Phase 3 - No window.* exports (main script handles exposure)

    return reminderManager;
}

// Named exports only (class already exported at declaration)
