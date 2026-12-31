/**
 * Mode Manager - Manages Auto Cycle, Manual Cycle, and To-Do Mode (DI-Pure)
 * @module modules/cycle/modeManager
 * @pattern Resilient Constructor 🛡️
 *
 * Handles three cycling modes:
 * - Auto Cycle 🔄: Tasks auto-reset when all completed
 * - Manual Cycle ✋: Tasks reset only on manual button click
 * - To-Do Mode 📋: Tasks are deleted instead of reset
 * (Their icons are the 'mode-auto' / 'mode-manual' / 'mode-todo' SVGs — getModeIcon().)
 *
 * Mode changes refresh UI in-place without page reload.
 *
 * Note: document.*, sessionStorage are browser APIs, not dependencies.
 */

import { createDIModule, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_SELECTORS, DOM_CLASSES, UI_TIMEOUTS, EVENTS, LIMITS, TASK_INPUT_NOTICE } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createIconElement } from '../utils/icons.js';
import { ModePicker, MODE_PICKER_ICONS } from './modePicker.js';
import { themeWordVars, addTasksLabel } from '../labels/themeWords.js';
import { getActiveRoutine, getActiveRoutineId, getRoutine, getRoutines, syncTaskAutoClear, getCycleMode, offersRoutineMode } from '../utils/cycleMode.js';

const MODE_LABEL_KEYS = Object.freeze({ 'auto-cycle': 'mode.auto', 'manual-cycle': 'mode.manual', 'todo-mode': 'mode.todo' });
// The mode menu's item tooltips: each mode's one-line explanation (the help window's).
const MODE_HELP_KEYS = Object.freeze({ 'auto-cycle': 'help.modeAutoShort', 'manual-cycle': 'help.modeManualShort', 'todo-mode': 'help.modeTodoShort' });

/** AppState subscription key for the + button's first-time shimmer. */
const MODE_MANAGER_SHIMMER_SUBSCRIBER = 'modeManager:firstTimeShimmer';

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('ModeManager', {
    appInit: optional(null),
    AppState: optional(null),
    createTaskButtonContainer: optional(null),
    checkCompleteAllButton: optional(null),
    showNotification: optional(null),
    helpWindowManager: optional(null),
    recurringCore: optional(null),
    getElementById: optional((id) => document.getElementById(id)),
    querySelectorAll: optional((sel) => document.querySelectorAll(sel)),
    getBody: optional(() => document.body),
    safeAddEventListener: optional(null),
    checkMiniCycle: optional(() => {}),
    captureStateSnapshot: optional(null),  // Gesture-boundary undo snapshot before a mode switch triggers auto-reset
    isPerformingUndoRedo: optional(() => false),
    refreshTaskListUI: optional(null),
    updateRecurringButtonVisibility: optional(() => {}),
    syncAllTasksWithMode: optional(null),
    switchMiniCycle: optional(null),
    createNewMiniCycle: optional(null),
    DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS: optional({ cycle: false, todo: true }),
    // Used by the + button items (Add Task / Create New Routine) to flip back
    // to task view when invoked from stats view, so the user lands where they
    // can act on the action they just took.
    showTaskView: optional(null),
    statsPanelManager: optional(null)
});

/**
 * Set dependencies for ModeManager (call before creating instance)
 * @param {Object} dependencies - { AppState, showNotification, etc. }
 */
export function setModeManagerDependencies(dependencies) {
    di.setDependencies(dependencies);
}

/**
 * Manages app mode switching (cycle/todo) and mode-specific UI behavior
 */
/**
 * Which one-time task bar notification a show or hide is (TASK_INPUT_NOTICE):
 * showing it is one, wherever it happens (Home and Focus say the same words);
 * hiding it is one per view, because what brings the bar back differs.
 * @param {boolean} visible - the bar is being shown
 * @param {boolean} inFocusMode
 * @returns {string} a TASK_INPUT_NOTICE value
 */
export function taskInputNoticeKey(visible, inFocusMode) {
    if (visible) return TASK_INPUT_NOTICE.SHOWN;
    return inFocusMode ? TASK_INPUT_NOTICE.HIDDEN_FOCUS : TASK_INPUT_NOTICE.HIDDEN_HOME;
}

/**
 * Whether that notification has already been shown. Data from before Dec 2026
 * kept one shared count instead: at or past LIMITS.TASK_INPUT_NOTICE_SHOWS, and
 * with no per-notice record yet, every notice reads as seen.
 * @param {Object} [settings] - state.settings
 * @param {string} key - a TASK_INPUT_NOTICE value
 * @returns {boolean}
 */
export function hasSeenTaskInputNotice(settings, key) {
    const seen = settings?.taskInputNoticesSeen;
    if (seen && typeof seen === 'object') return Object.prototype.hasOwnProperty.call(seen, key) && seen[key] === true;
    return (Number(settings?.taskInputNoticeCount) || 0) >= LIMITS.TASK_INPUT_NOTICE_SHOWS;
}

export class ModeManager {
    constructor(_dependencies = {}) {
        // Dependencies arg accepted for API parity but ignored — instance reads
        // from the live `di.resolve()` via the `deps` getter below.
        this.refreshDebounceTimer = null;
        this._initialized = false;
        // Set while syncTogglesFromMode() is driving the toggles programmatically.
        // See _refreshModeHelp() for why the toggle handlers must stand down then.
        this._syncingTogglesFromMode = false;
    }

    /**
     * Late-binding dependency accessor — returns the live `di.resolve()` so any
     * dep declared in the manifest is reachable via this.deps.X. Matches the
     * standard pattern used across the rest of the codebase (dailyResetManager,
     * dueDates, etc.). Cheap: di.resolve() is cached when called without overrides.
     */
    get deps() {
        return di.resolve();
    }

    /**
     * Capture a gesture-boundary undo snapshot, then invoke checkMiniCycle.
     * Switching to auto-cycle can trigger a reset (all tasks already complete);
     * the reset executor no longer captures (v2.362), so the mode-switch gesture
     * must take its own snapshot at this boundary — otherwise the reset it
     * triggers would land in undo history with nothing to revert it. The
     * snapshot represents pre-reset state (tasks complete), which is exactly
     * the correct Undo target.
     * @private
     */
    _checkCycleWithSnapshot() {
        const { captureStateSnapshot, isPerformingUndoRedo, AppState, checkMiniCycle } = this.deps;
        if (typeof captureStateSnapshot === 'function' && !(isPerformingUndoRedo?.() ?? false)) {
            const state = AppState?.get?.();
            if (state) captureStateSnapshot(state);
        }
        if (typeof checkMiniCycle === 'function') checkMiniCycle();
    }

    /**
     * Initialize mode manager
     * Waits for core systems to be ready, then sets up mode selector with delay
     */
    async init() {

        // Wait for core systems to be ready
        await this.deps.appInit?.waitForCore();

        setTimeout(() => {
            this.setupModeSelector();
            // ✅ Also set up the mode listener that syncs visual indicators
            this.setupDeleteCheckedTasksModeListener();
        }, 200);

        // ✅ Setup visibility change listener for mode validation on app resume
        this.setupVisibilityChangeListener();

        this._initialized = true;
    }

    /**
     * The mode's name alone ("Manual Cycle"); unknown modes read as Auto.
     * @param {string} mode - Mode identifier (auto-cycle, manual-cycle, todo-mode)
     * @returns {string}
     */
    getModeLabel(mode) {
        return getLabel(MODE_LABEL_KEYS[mode] || MODE_LABEL_KEYS['auto-cycle']);
    }

    /**
     * The mode's icon: a NAME in the ICONS registry (utils/icons.js) — the
     * SVG drawn everywhere a mode is shown.
     * @param {string} mode - Mode identifier
     * @returns {string}
     */
    getModeIcon(mode) {
        return MODE_PICKER_ICONS[mode] || MODE_PICKER_ICONS['auto-cycle'];
    }

    /**
     * Get friendly name for a mode ("Manual Cycle"). Text only: it labels the
     * native <select>'s options, which cannot draw the SVG icon.
     * @param {string} mode - Mode identifier (auto-cycle, manual-cycle, todo-mode)
     * @returns {string} Friendly mode name
     */
    getModeName(mode) {
        return this.getModeLabel(mode);
    }

    /**
     * "Switched to Manual Cycle" — the name alone. The notification draws its
     * own SVG type icon; the mode emoji stays in the picker and help window.
     * @param {string} mode - Mode identifier
     * @returns {string}
     */
    _modeSwitchedMessage(mode) {
        return getLabel('notify.modeSwitched', { vars: { mode: this.getModeLabel(mode) } });
    }

    /**
     * Refresh task buttons when mode changes
     * Updates button visibility based on current mode settings
     * Debounced to prevent performance issues during rapid mode changes
     */
    /**
     * The ACTIVE routine's tasks keyed by id, read from AppState now.
     *
     * syncAllTasksWithMode treats any task row it cannot find in the map it is
     * given as an orphan and removes it from the DOM. Every caller here used to
     * build that map once and reuse it, including the delayed second pass 100ms
     * after a mode switch, so a task added inside that window (switch modes,
     * type, press Enter) was missing from the map and its row was deleted. The
     * task stayed saved, reappeared on reload, and in Auto mode its unchecked
     * hidden copy kept the cycle from completing (reported and measured Oct
     * 2026: 4 of 4 runs). Building the map at the moment of each sync means it
     * always describes the rows actually on screen.
     *
     * @returns {Object<string, Object>|null} null when there is no active routine
     */
    _currentTasksDataMap() {
        const routine = getActiveRoutine(this.deps.AppState?.get?.());
        if (!Array.isArray(routine?.tasks)) return null;
        const map = {};
        routine.tasks.forEach(task => { map[task.id] = task; });
        return map;
    }

    async refreshTaskButtonsForModeChange() {
        // Clear any pending refresh
        if (this.refreshDebounceTimer) {
            clearTimeout(this.refreshDebounceTimer);
        }

        // Debounce the refresh to prevent forced reflows
        this.refreshDebounceTimer = setTimeout(async () => {

            // Wait for core if needed
            await this.deps.appInit?.waitForCore();

            const tasks = this.deps.querySelectorAll(DOM_SELECTORS.TASK);
            if (tasks.length === 0) {
                return;
            }

        // Track failures for summary logging
        let failureCount = 0;
        let successCount = 0;

        // Get current mode settings
        const toggleAutoReset = this.deps.getElementById(DOM_IDS.TOGGLE_AUTO_RESET);
        const deleteCheckedTasks = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);
        const autoResetEnabled = toggleAutoReset?.checked || false;
        const deleteCheckedEnabled = deleteCheckedTasks?.checked || false;

        // Get settings for button visibility
        const AppState = this.deps.AppState;
        const currentState = AppState?.get();
        const settings = currentState?.settings || {};
        const remindersEnabledGlobal = currentState?.reminders?.enabled || false;

        // ✅ Get currentCycle - required for recurring button handler
        const activeCycleId = getActiveRoutineId(currentState);
        const currentCycle = getActiveRoutine(currentState);

        if (!currentCycle) {
            console.warn('⚠️ ModeManager: No active cycle found, cannot refresh task buttons');
            return;
        }

        tasks.forEach(task => {
            const taskId = task.dataset.taskId;
            const oldButtonContainer = task.querySelector(DOM_SELECTORS.TASK_OPTIONS);

            if (!oldButtonContainer) {
                // Task buttons not yet rendered - this is normal during initial load
                // Don't count as failure, just skip silently
                return;
            }

            // Get task data
            const recurringSettings = task.dataset.recurringSettings
                ? JSON.parse(task.dataset.recurringSettings)
                : null;

            const taskContext = {
                autoResetEnabled,
                deleteCheckedEnabled,
                settings,
                remindersEnabled: task.querySelector(DOM_SELECTORS.ENABLE_TASK_REMINDERS)?.classList.contains(DOM_CLASSES.REMINDER_ACTIVE) || false,
                remindersEnabledGlobal,
                assignedTaskId: taskId,
                currentCycle, // ✅ Required for recurring button handler
                activeCycle: activeCycleId, // ✅ Also include activeCycleId
                recurring: task.classList.contains(DOM_CLASSES.RECURRING),
                hasPriority: task.classList.contains(DOM_CLASSES.HIGH_PRIORITY)
            };

            // Create new button container
            const createTaskButtonContainer = this.deps.createTaskButtonContainer;
            if (!createTaskButtonContainer) {
                console.warn('⚠️ ModeManager: createTaskButtonContainer not available');
                return;
            }

            const newButtonContainer = createTaskButtonContainer(taskContext);

            // Check if newButtonContainer was created successfully
            if (!newButtonContainer) {
                failureCount++;
                return;
            }

            // Preserve visibility state
            const wasVisible = oldButtonContainer.classList.contains(DOM_CLASSES.TASK_OPTIONS_VISIBLE);
            if (wasVisible) {
                newButtonContainer.classList.add(DOM_CLASSES.TASK_OPTIONS_VISIBLE);
                newButtonContainer.classList.remove(DOM_CLASSES.TASK_OPTIONS_FORCE_HIDDEN);
            }

            // Replace old container with new one
            oldButtonContainer.replaceWith(newButtonContainer);

            // The new due-date button needs no listener of its own: dueDates.js
            // opens the picker for it from one document listener.

            successCount++;
        });

            // Summary logging instead of per-task spam
            if (successCount > 0) {

                // ✅ Sync delete-when-complete button visual states after buttons are recreated
                // Map read fresh, not from currentCycle captured above: see _currentTasksDataMap.
                const tasksData = this._currentTasksDataMap();
                if (this.deps.syncAllTasksWithMode && tasksData) {
                    // Determine current mode from toggle states (already captured above)
                    const currentMode = deleteCheckedEnabled ? 'todo' : 'cycle';
                    const constants = {
                        DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS: this.deps.DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS
                    };
                    this.deps.syncAllTasksWithMode(currentMode, tasksData, constants);
                }
            } else if (tasks.length > 0) {
                // Only log if there were tasks but none had buttons yet (initial load)
            }
        }, 150); // 150ms debounce delay - prevents multiple rapid reflows
    }

    /**
     * Show the current mode's help description, the same way a mode-selector
     * switch does.
     *
     * The selector is not the only way to change mode — the settings toggles are
     * a second path, and they used to leave the help window alone entirely. That
     * matters more than a missing description, because a mode's description
     * holds the help window for UI_TIMEOUTS.HELP_MODE_DESCRIPTION: switch mode
     * by selector, then switch again by toggle inside that time, and the window
     * kept showing the FIRST mode's description. Measured: the selector path
     * itself is not stale — help, body class and selector value all land in the
     * same animation frame.
     *
     * Reads the mode from the selector rather than recomputing it: syncModeFromToggles()
     * has already written the canonical mode there, so this cannot disagree with
     * the rest of the UI.
     *
     * Callers must skip this when syncTogglesFromMode() is driving. That function
     * flips the two toggles one at a time and each flip fires the toggle handler,
     * so unguarded a single selector switch renders up to three descriptions —
     * including the transient mode the half-applied toggles spell out (auto →
     * to-do passes through manual-cycle). It calls showModeDescription() itself
     * once the toggles agree.
     * @returns {void}
     */
    _refreshModeHelp() {
        const modeSelector = this.deps.getElementById(DOM_IDS.MODE_SELECTOR);
        if (!modeSelector) return;

        const helpMgr = this.deps.helpWindowManager?.();
        if (helpMgr && typeof helpMgr.showModeDescription === 'function') {
            helpMgr.showModeDescription(modeSelector.value);
        }
    }

    /**
     * Sync mode from toggle states
     * Updates mode selector and UI based on current toggle settings
     */
    async syncModeFromToggles() {

        // Wait for core
        await this.deps.appInit?.waitForCore();

        const AppState = this.deps.AppState;
        const currentState = AppState?.get();
        if (!currentState) {
            // ✅ Normal during Phase 2 - data loads in Phase 3, syncModeFromToggles will be called again
            return;
        }

        const currentCycle = getActiveRoutine(currentState);

        const toggleAutoReset = this.deps.getElementById(DOM_IDS.TOGGLE_AUTO_RESET);
        const deleteCheckedTasks = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);
        const modeSelector = this.deps.getElementById(DOM_IDS.MODE_SELECTOR);

        if (!toggleAutoReset || !deleteCheckedTasks || !modeSelector) {
            console.warn('⚠️ ModeManager: Required DOM elements not found');
            return;
        }

        let autoReset = false;
        let deleteChecked = false;

        if (currentCycle) {
            autoReset = currentCycle.autoReset || false;
            deleteChecked = currentCycle.deleteCheckedTasks || false;

            // ✅ CRITICAL FIX: Update DOM to match data
            toggleAutoReset.checked = autoReset;
            deleteCheckedTasks.checked = deleteChecked;

            // Sync task input bar visibility with routine's saved preference,
            // except on an empty routine — see _shouldShowTaskInput().
            if (this._updateTaskInputVisibility) {
                this._updateTaskInputVisibility(this._shouldShowTaskInput(currentCycle));
            }
        } else {
            // ✅ Normal during Phase 2 - data loads in Phase 3
            // ✅ Fallback to DOM state only if no saved data exists
            autoReset = toggleAutoReset.checked;
            deleteChecked = deleteCheckedTasks.checked;
        }

        let mode = 'auto-cycle';

        // ✅ FIXED: Check deleteChecked FIRST before other conditions
        if (deleteChecked) {
            mode = 'todo-mode';
        } else if (autoReset && !deleteChecked) {
            mode = 'auto-cycle';
        } else if (!autoReset && !deleteChecked) {
            mode = 'manual-cycle';
        }

        // Update selector
        modeSelector.value = mode;

        // Update body classes
        const body = this.deps.getBody();
        // todo-mode-mode FIRST, as routineManager has it: `\b` matches at a hyphen,
        // so `todo-mode` alone stripped half of `todo-mode-mode` and left a stray
        // `-mode` class on <body> after every To-Do switch (Oct 2026).
        body.className = body.className.replace(/\b(auto-cycle-mode|manual-cycle-mode|todo-mode-mode|todo-mode)\b/g, '');
        body.classList.add(mode + '-mode');

        // ✅ FIXED: Update container visibility based on mode, not just autoReset
        const deleteContainer = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS_CONTAINER);
        const autoResetContainer = this.deps.getElementById(DOM_IDS.AUTO_RESET_CONTAINER);

        // Hide both individual toggle containers since mode selector controls this functionality
        if (deleteContainer) {
            deleteContainer.style.display = 'none';
        }
        if (autoResetContainer) {
            autoResetContainer.style.display = 'none';
        }

    }

    /**
     * Point every task's active `deleteWhenComplete` at the given mode's stored
     * setting. Call this INSIDE an AppState producer — it mutates `cycle` in place.
     *
     * `deleteWhenComplete` is derived (`deleteWhenCompleteSettings[mode]`), so it
     * must move in the SAME transaction as `cycle.deleteCheckedTasks`. When the two
     * were split across separate writes, one mode switch produced two undo steps,
     * and the first Undo left To-Do mode showing while every task carried the
     * cycle-mode value.
     *
     * Idempotent: re-running for the mode already in effect changes nothing, so
     * callers that only touched the autoReset toggle pay no cost.
     *
     * @param {Object} cycle - the cycle draft from inside the producer
     * @param {'cycle'|'todo'} currentMode
     */
    syncTasksToMode(cycle, currentMode) {
        if (!cycle?.tasks) return;
        const DEFAULTS = this.deps.DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS;
        // Per-key repair lives in utils/cycleMode.js — routineLoader and taskButtons
        // need the identical semantics on load and on un-recurring. Since 2.6 there
        // is no derived value to re-derive: the map is read per mode at use time.
        cycle.tasks.forEach(task => {
            syncTaskAutoClear(task, currentMode, DEFAULTS);
        });
    }

    /**
     * True when `cycle` already carries this exact mode transition — the flag,
     * with every task's autoClear map already valid. Used to skip a redundant
     * persist+notify when the mode-selector path has already written the same
     * transition.
     *
     * @param {Object} cycle          the live cycle (read-only here)
     * @param {boolean} isToDoMode    the mode being applied
     * @param {'cycle'|'todo'} currentMode
     * @returns {boolean}
     */
    isModeAlreadyApplied(cycle, isToDoMode, currentMode) {
        if (!cycle || cycle.deleteCheckedTasks !== isToDoMode) return false;
        // Probe a shallow copy: the sync helper reports whether it would have to
        // write anything, and the live cycle stays untouched.
        const defaults = this.deps.DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS;
        return (cycle.tasks || []).every(task =>
            !syncTaskAutoClear({ ...task }, currentMode, defaults).changed
        );
    }

    /**
     * Update storage from toggle states
     * Persists current toggle states to AppState
     */
    async updateStorageFromToggles() {

        // Wait for core
        await this.deps.appInit?.waitForCore();

        const AppState = this.deps.AppState;
        const currentState = AppState?.get();
        if (!currentState) {
            console.error('❌ ModeManager: No state data available for updateStorageFromToggles');
            return;
        }

        const activeCycle = getActiveRoutineId(currentState);

        if (!activeCycle) {
            console.warn('⚠️ ModeManager: No active cycle found for storage update');
            return;
        }

        const toggleAutoReset = this.deps.getElementById(DOM_IDS.TOGGLE_AUTO_RESET);
        const deleteCheckedTasks = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);

        // ✅ Update through state system — mode flags AND the per-task values they
        // derive, in ONE producer, so the whole switch is a single undo step.
        AppState.update(state => {
            const cycle = getRoutine(state, activeCycle);
            if (cycle) {
                const before = getCycleMode(cycle);
                cycle.autoReset = toggleAutoReset.checked;
                cycle.deleteCheckedTasks = deleteCheckedTasks.checked;
                this.syncTasksToMode(cycle, deleteCheckedTasks.checked ? 'todo' : 'cycle');
                // The user has switched a mode (Home View's menu and Focus
                // View's picker both come through here): from now on Create
                // New Routine offers the mode (routineManager, Dec 2026). In
                // the switch's own write, so it adds no Undo step, and Undo
                // (which restores routine fields) leaves it.
                if (getCycleMode(cycle) !== before) {
                    if (!state.settings) state.settings = {};
                    state.settings.modeSwitched = true;
                }
            }
        }, true); // immediate save

    }

    /**
     * Update cycle mode description text
     * Updates the mode description box with current mode information
     */
    async updateCycleModeDescription() {

        // Wait for core
        await this.deps.appInit?.waitForCore();

        // Read from state, not the legacy loadMiniCycleData wrapper (STATE_TRUTH_MIGRATION #25)
        const AppState = this.deps.AppState;
        if (!AppState) {
            console.warn('⚠️ ModeManager: AppState not available');
            return;
        }

        const state = AppState.get?.();
        if (!state) {
            console.error('❌ ModeManager: State data required for updateCycleModeDescription');
            throw new Error('State data not found');
        }

        const currentCycle = getActiveRoutine(state);

        let autoReset = false;
        let deleteChecked = false;

        if (currentCycle) {
            autoReset = currentCycle.autoReset || false;
            deleteChecked = currentCycle.deleteCheckedTasks || false;
        }

        const descriptionBox = this.deps.getElementById(DOM_IDS.MODE_DESCRIPTION);
        if (!descriptionBox) {
            console.warn('⚠️ ModeManager: Mode description box not found');
            return;
        }

        let modeTitle = "";
        let modeDetail = "";
        let currentMode = "";

        if (deleteChecked) {
            currentMode = "todo-mode";
            modeTitle = getLabel('mode.todoTitle');
            modeDetail = getLabel('mode.todoDetail', { vars: themeWordVars() });
        } else if (autoReset) {
            currentMode = "auto-cycle";
            modeTitle = getLabel('mode.autoTitle');
            modeDetail = getLabel('mode.autoDetail', { vars: themeWordVars() });
        } else {
            currentMode = "manual-cycle";
            modeTitle = getLabel('mode.manualTitle');
            modeDetail = getLabel('mode.manualDetail', { vars: themeWordVars() });
        }

        // Built with createElement/textContent, not innerHTML: every mode.*Title/
        // *Detail key used here is in LENS_SENSITIVE_KEYS, so vocabulary themes
        // can override this text. Theme content is hardcoded today, but if themes
        // ever become shareable/importable (like .mcyc routines), an interpolated
        // innerHTML here would turn imported theme text into an XSS sink. Inert
        // construction now means that roadmap item can't create one.
        descriptionBox.textContent = '';
        const modeTitleEl = document.createElement('strong');
        modeTitleEl.textContent = `${modeTitle}:`;
        descriptionBox.append(modeTitleEl, document.createElement('br'), modeDetail);

        // Sync the mode-radio-group's checked state with the current mode
        // so the radios reflect mode changes from any source (header dropdown,
        // focus-mode modal, or this radio group itself).
        const radios = document.querySelectorAll(DOM_SELECTORS.MODE_RADIO);
        radios.forEach(radio => {
            radio.checked = (radio.value === currentMode);
        });

        // Update the mode badge on the toggle button (visible when collapsed)
        const toggleBtn = this.deps.getElementById(DOM_IDS.MODE_DESCRIPTION_TOGGLE);
        if (toggleBtn) {
            const badge = toggleBtn.querySelector('.mode-badge');
            if (badge) {
                badge.replaceChildren(createIconElement(this.getModeIcon(currentMode)), ` ${this.getModeLabel(currentMode)}`);
            }
        }

    }

    /**
     * Set up mode selector UI and event listeners
     * Main setup function that configures all mode-related UI elements
     */
    async setupModeSelector() {
        // ✅ Guard against duplicate setup - prevents double notifications
        if (this._modeSelectorSetupComplete) {
            return;
        }

        // Wait for core
        await this.deps.appInit?.waitForCore();

        const modeSelector = this.deps.getElementById(DOM_IDS.MODE_SELECTOR);
        const toggleAutoReset = this.deps.getElementById(DOM_IDS.TOGGLE_AUTO_RESET);
        const deleteCheckedTasks = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);

        if (!modeSelector || !toggleAutoReset || !deleteCheckedTasks) {
            console.warn('⚠️ ModeManager: Mode selector elements not found');
            return;
        }

        // Mark setup as complete
        this._modeSelectorSetupComplete = true;

        // Option text from the labels (the HTML carries the same text as a
        // fallback), then the visible menu button that draws over the select.
        for (const option of modeSelector.options) {
            option.textContent = this.getModeName(option.value);
        }
        const pickerBtn = this.deps.getElementById(DOM_IDS.MODE_PICKER_BTN);
        const pickerMenu = this.deps.getElementById(DOM_IDS.MODE_PICKER_MENU);
        if (pickerBtn && pickerMenu) {
            this._modePicker?.destroy();
            this._modePicker = new ModePicker({
                select: modeSelector,
                button: pickerBtn,
                menu: pickerMenu,
                getModeLabel: (mode) => this.getModeLabel(mode),
                // The label, not its text: the picker binds it, so a theme
                // switch re-resolves the tooltip (labels/labelBinding.js).
                getItemTitleLabel: (mode) => ({ key: MODE_HELP_KEYS[mode] || MODE_HELP_KEYS['auto-cycle'], themeWords: true }),
                // The page dims and blurs behind it, as behind the + menu beside it.
                onOpenChange: (open) => document.body.classList.toggle(DOM_CLASSES.MODE_PICKER_OPEN, open)
            });
            pickerBtn.title = getLabel('mode.pickerTitle');
        }

        // ✅ Function to sync toggles from either selector (NESTED FUNCTION - stays inside)
        // ✅ FIXED: Made async to properly await storage update before UI sync
        const syncTogglesFromMode = async (selectedMode) => {
            // Hold off the toggle handlers' own help refresh until the toggles
            // agree — see _refreshModeHelp(). try/finally so an await that
            // rejects can't strand the flag and mute the toggle path for good.
            this._syncingTogglesFromMode = true;
            try {

                switch(selectedMode) {
                    case 'auto-cycle':
                        toggleAutoReset.checked = true;
                        deleteCheckedTasks.checked = false;
                        break;
                    case 'manual-cycle':
                        toggleAutoReset.checked = false;
                        deleteCheckedTasks.checked = false;
                        break;
                    case 'todo-mode':
                        toggleAutoReset.checked = false;
                        deleteCheckedTasks.checked = true;
                        break;
                }

                // Update selector value
                modeSelector.value = selectedMode;

                // ✅ UPDATE STORAGE FIRST - must await to ensure data is saved before UI sync
                await this.updateStorageFromToggles();

                // ✅ THEN trigger change events (but prevent them from updating storage again)
                toggleAutoReset.dispatchEvent(new Event('change'));
                deleteCheckedTasks.dispatchEvent(new Event('change'));

                // Update UI - now storage has correct values (MUST await to ensure body class is set)
                await this.syncModeFromToggles();

                // Check complete all button
                if (this.deps.checkCompleteAllButton) {
                    this.deps.checkCompleteAllButton();
                }

                // ✅ Update recurring button visibility via module (DI-pure)
                if (this.deps.recurringCore?.updateRecurringButtonVisibility) {
                    this.deps.recurringCore.updateRecurringButtonVisibility();
                }

            } finally {
                this._syncingTogglesFromMode = false;
            }

            // ✅ Show mode description in help window
            const helpMgr = this.deps.helpWindowManager?.();
            if (helpMgr && typeof helpMgr.showModeDescription === 'function') {
                helpMgr.showModeDescription(selectedMode);
            }

        };

        // ✅ Set up event listeners for both selectors using safeAddEventListener
        const safeAdd = this.deps.safeAddEventListener;

        modeSelector._changeHandler = async (e) => {
            // Whether this switch is the one that makes Create New Routine
            // offer the mode (offersRoutineMode): judged before and after it.
            const offeredBefore = offersRoutineMode(this.deps.AppState?.get?.());
            await syncTogglesFromMode(e.target.value);
            const offerJustOpened = !offeredBefore && offersRoutineMode(this.deps.AppState?.get?.());
            this.updateCycleModeDescription();

            if (this.deps.checkCompleteAllButton) {
                this.deps.checkCompleteAllButton();
            }

            // ✅ Refresh task buttons to apply mode-specific button visibility
            this.refreshTaskButtonsForModeChange();

            // ✅ Update recurring button visibility for mode change (DI-pure)
            if (this.deps.recurringCore?.updateRecurringButtonVisibility) {
                setTimeout(() => {
                    this.deps.recurringCore.updateRecurringButtonVisibility();
                }, 100);
            }

            // ✅ If switching to auto-cycle mode, check if cycle should complete
            if (e.target.value === 'auto-cycle' && this.deps.checkMiniCycle) {
                setTimeout(() => {
                    this._checkCycleWithSnapshot();
                }, 150); // Small delay to ensure UI is updated first
            }

            if (this.deps.showNotification) {
                // The first switch says, once, that new routines can now start
                // in any mode: a line under the usual notice, not a second one.
                if (offerJustOpened) {
                    this.deps.showNotification(this._modeSwitchedMessage(e.target.value), 'success', UI_TIMEOUTS.NOTIFICATION_EXTENDED, {
                        hint: { message: getLabel('notify.modeChoiceOffered'), icon: 'sparkles' }
                    });
                } else {
                    this.deps.showNotification(this._modeSwitchedMessage(e.target.value), 'success', UI_TIMEOUTS.NOTIFICATION_SHORT);
                }
            }

        };
        safeAdd(modeSelector, 'change', modeSelector._changeHandler);

        // Allow Enter key to open the mode selector dropdown
        safeAdd(modeSelector, 'keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                modeSelector.showPicker?.();
            }
        });

        toggleAutoReset._modeChangeHandler = async (e) => {
            // Read the guard NOW, not after the await. dispatchEvent runs this
            // handler synchronously only as far as its first await; by the time
            // it resumes, syncTogglesFromMode()'s finally has already cleared the
            // flag, so checking it later would always say "not driving".
            const drivenBySelector = this._syncingTogglesFromMode;

            // Awaited: syncModeFromToggles() is what writes the canonical mode to
            // the selector, and _refreshModeHelp() reads it back from there.
            await this.syncModeFromToggles();
            this.updateCycleModeDescription();
            if (!drivenBySelector) this._refreshModeHelp();

            if (this.deps.checkCompleteAllButton) {
                this.deps.checkCompleteAllButton();
            }

            // ✅ Refresh task buttons to show/hide buttons based on new mode
            this.refreshTaskButtonsForModeChange();
        };
        safeAdd(toggleAutoReset, 'change', toggleAutoReset._modeChangeHandler);

        deleteCheckedTasks._modeChangeHandler = async (e) => {
            // Guard captured synchronously — see the toggleAutoReset handler above.
            const drivenBySelector = this._syncingTogglesFromMode;

            await this.syncModeFromToggles();
            this.updateCycleModeDescription();
            if (!drivenBySelector) this._refreshModeHelp();

            if (this.deps.checkCompleteAllButton) {
                this.deps.checkCompleteAllButton();
            }

            // ✅ Refresh task buttons to show/hide recurring button based on new mode
            this.refreshTaskButtonsForModeChange();

            // ✅ Update recurring button visibility when switching to/from to-do mode (DI-pure)
            if (this.deps.recurringCore?.updateRecurringButtonVisibility) {
                setTimeout(() => {
                    this.deps.recurringCore.updateRecurringButtonVisibility();
                }, 100); // Small delay to ensure DOM updates complete
            }
        };
        safeAdd(deleteCheckedTasks, 'change', deleteCheckedTasks._modeChangeHandler);

        // ✅ Mode sync happens via routineLoader when data is loaded (Phase 3)
        // No need to call syncModeFromToggles() here - data doesn't exist yet

        // ✅ Check if we need to restore mode after reload
        const modeToRestore = sessionStorage.getItem('restoreModeAfterReload');
        if (modeToRestore) {
            sessionStorage.removeItem('restoreModeAfterReload');

            // Small delay to ensure DOM is ready
            setTimeout(() => {
                const freshModeSelector = this.deps.getElementById(DOM_IDS.MODE_SELECTOR);
                if (freshModeSelector) freshModeSelector.value = modeToRestore;
                this.syncModeFromToggles();
                this.updateCycleModeDescription();

                if (this.deps.showNotification) {
                    this.deps.showNotification(this._modeSwitchedMessage(modeToRestore), 'success', UI_TIMEOUTS.NOTIFICATION_LONG);
                }
            }, 500);
        }

        // ✅ Setup routine switcher button (folder icon in mode selector banner)
        const routineSwitcherBtn = this.deps.getElementById(DOM_IDS.ROUTINE_SWITCHER_BTN);
        if (routineSwitcherBtn && this.deps.switchMiniCycle) {
            this.deps.safeAddEventListener(routineSwitcherBtn, 'click', () => {
                this.deps.switchMiniCycle();
            });
        }

        // ✅ Setup quick actions button (plus icon in mode selector banner)
        this.setupQuickActionsButton();

        // ✅ Setup mode description toggle (collapsible)
        this.setupModeDescriptionToggle();

        // ✅ Setup mode radio group (horizontal switcher under description)
        this.setupModeRadioGroup();

    }

    /**
     * Setup mode description toggle (collapsible)
     * Allows users to collapse/expand the mode description with persistence
     */
    setupModeDescriptionToggle() {
        const toggleBtn = this.deps.getElementById(DOM_IDS.MODE_DESCRIPTION_TOGGLE);
        const modeDescription = this.deps.getElementById(DOM_IDS.MODE_DESCRIPTION);

        if (!toggleBtn || !modeDescription) {
            console.warn('⚠️ ModeManager: Mode description toggle elements not found');
            return;
        }

        // ✅ Load initial collapsed state from AppState
        const AppState = this.deps.AppState;
        const currentState = AppState?.get();
        // Default-collapsed across all viewports — Mode Info takes vertical
        // space that pushes the "Enter Focus View" primary action down. On
        // mobile the menu is already taller (Quick Actions panel adds ~120px)
        // so compaction matters more there, not less. Saved preference still
        // wins, so users who actively switch modes can expand it once and
        // their choice persists.
        const savedCollapsed = currentState?.settings?.modeDescriptionCollapsed;
        const isCollapsed = savedCollapsed ?? true;

        // Apply initial state
        if (isCollapsed) {
            modeDescription.classList.add(DOM_CLASSES.COLLAPSED);
            toggleBtn.setAttribute('aria-expanded', 'false');
        } else {
            modeDescription.classList.remove(DOM_CLASSES.COLLAPSED);
            toggleBtn.setAttribute('aria-expanded', 'true');
        }

        // ✅ Setup click handler
        this.deps.safeAddEventListener(toggleBtn, 'click', async () => {
            const currentlyCollapsed = modeDescription.classList.contains(DOM_CLASSES.COLLAPSED);
            const newCollapsed = !currentlyCollapsed;

            // Update UI
            if (newCollapsed) {
                modeDescription.classList.add(DOM_CLASSES.COLLAPSED);
                toggleBtn.setAttribute('aria-expanded', 'false');
            } else {
                modeDescription.classList.remove(DOM_CLASSES.COLLAPSED);
                toggleBtn.setAttribute('aria-expanded', 'true');
            }

            // ✅ Persist to AppState
            if (AppState?.isReady?.()) {
                await AppState.update(state => {
                    state.settings.modeDescriptionCollapsed = newCollapsed;
                }, false, { system: true });
            }
        });

    }

    /**
     * Setup the mode radio group inside #mode-description-wrapper.
     * Each radio's change drives the existing #mode-selector — same synthetic
     * event pattern used by the focus-mode mode-switch modal — so we don't
     * duplicate any mode-switch logic. Initial checked state is set by
     * updateCycleModeDescription() on its first run.
     */
    setupModeRadioGroup() {
        if (this._modeRadioGroupSetupComplete) return;

        const radios = document.querySelectorAll(DOM_SELECTORS.MODE_RADIO);
        if (radios.length === 0) {
            // The radio group HTML may not be present in older builds;
            // fail soft so this doesn't break mode functionality.
            return;
        }

        const modeSelector = this.deps.getElementById(DOM_IDS.MODE_SELECTOR);
        if (!modeSelector) {
            console.warn('⚠️ ModeManager: mode-selector not found — radio group will not switch modes');
            return;
        }

        const safeAdd = this.deps.safeAddEventListener;
        radios.forEach(radio => {
            const handler = () => {
                if (!radio.checked) return;
                if (modeSelector.value === radio.value) return;
                modeSelector.value = radio.value;
                modeSelector.dispatchEvent(new Event('change', { bubbles: true }));
            };
            if (safeAdd) {
                safeAdd(radio, 'change', handler);
            } else {
                radio.addEventListener('change', handler);
            }
        });

        this._modeRadioGroupSetupComplete = true;
    }

    /**
     * Should the task-input bar be showing for this routine?
     *
     * The routine's own `showTaskInput` preference decides, full stop. Hiding
     * the bar by default is not an oversight, it is the teaching mechanism:
     * miniCycle is a routine manager, not a to-do list. You build a routine
     * once and then run it, so the input bar is scaffolding you put away when
     * the routine is built. A bar that starts open is a bar users never learn
     * to close.
     *
     * v2.522 added an "empty routine always shows the bar" override, on the
     * belief that Focus View had no other way in. Measured Sep 2026, that was
     * wrong: with the bar hidden, an empty routine in Focus View renders
     * `.empty-state-hint-focus` — "Open the ⋯ menu at the top and tap
     * Add tasks" — and the ⋯ button is on screen. Guidance existed;
     * the override only defeated the default the guidance was teaching. It is
     * gone. Home view needs even less help: `+` toggles the bar, which is the
     * gesture users already expect for adding a task.
     *
     * @param {Object|null} cycle - the active cycle, or null when there is none
     * @returns {boolean} whether the input bar should be visible
     */
    _shouldShowTaskInput(cycle) {
        return cycle?.showTaskInput === true;
    }

    /**
     * Is the + button's first-time shimmer owed, from state alone? New user =
     * discovery not recorded, no completed cycle, a single routine (sample
     * routine tasks do not count). While the origin is empty (choice screen)
     * the answer is yes.
     * @returns {{ show: boolean, returning: boolean, discovered: boolean }}
     */
    _firstTimeShimmerVerdict() {
        const state = this.deps.AppState?.get?.() || null;
        const active = getActiveRoutine(state);
        const returning = (active?.cycleCount > 0) || Object.keys(getRoutines(state) || {}).length > 1;
        const discovered = !!state?.settings?.addTaskDiscovered || this._shimmerDismissed === true;
        return { show: !discovered && !returning, returning, discovered };
    }

    /**
     * Put the + button in the state the data says it should be in, and record
     * the discovery when the data lacks it but the user has plainly made it
     * (a returning user, or a press earlier in this session that could not be
     * saved at the time — e.g. on the choice screen, where update() refuses).
     * Idempotent; safe on every state change.
     * @returns {void}
     */
    _syncFirstTimeShimmer() {
        const btn = this.deps.getElementById(DOM_IDS.QUICK_ACTIONS_BTN);
        if (!btn) return;
        const { show, returning, discovered } = this._firstTimeShimmerVerdict();
        btn.classList.toggle(DOM_CLASSES.FIRST_TIME_SHIMMER, show);
        const state = this.deps.AppState?.get?.();
        const flagMissing = !!state && !state.settings?.addTaskDiscovered;
        if (flagMissing && (returning || discovered) && this.deps.AppState?.isReady?.()) {
            // Written off the current turn: this may be running inside a state
            // change notification, and the write itself notifies.
            setTimeout(() => this._recordAddTaskDiscovered(), 0);
        }
    }

    /** Persist settings.addTaskDiscovered = true if state can take it now. */
    _recordAddTaskDiscovered() {
        const AppState = this.deps.AppState;
        if (!AppState?.isReady?.()) return false;
        if (AppState.get?.()?.settings?.addTaskDiscovered) return true;
        AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.addTaskDiscovered = true;
        }, true, { system: true });
        return true;
    }

    /**
     * The user has discovered the add action (pressed +, or added a task through
     * the input bar). Clears the shimmer now and records it; if state cannot
     * take the write yet, _syncFirstTimeShimmer records it as soon as it can.
     * @returns {void}
     */
    dismissFirstTimeShimmer() {
        this._shimmerDismissed = true;
        this.deps.getElementById(DOM_IDS.QUICK_ACTIONS_BTN)?.classList.remove(DOM_CLASSES.FIRST_TIME_SHIMMER);
        this._recordAddTaskDiscovered();
    }

    /** Listeners that keep the shimmer in step with state; wired once. */
    _wireFirstTimeShimmer() {
        if (this._shimmerWired) return;
        this._shimmerWired = true;
        this._onStateForShimmer = () => this._syncFirstTimeShimmer();
        this.deps.AppState?.subscribe?.(MODE_MANAGER_SHIMMER_SUBSCRIBER, this._onStateForShimmer);
        // After each app (re)init the data may be brand new (first-run pick,
        // in-place restore or import): re-derive.
        this.deps.appInit?.addHook?.('afterApp', this._onStateForShimmer);
        // In-place factory reset: the origin is empty again and whoever picks
        // next is a new user — forget this session's press.
        this._onFirstRunRearm = () => { this._shimmerDismissed = false; this._syncFirstTimeShimmer(); };
        document.addEventListener(EVENTS.FIRST_RUN_REARM, this._onFirstRunRearm);
        // A task added through the input bar is a discovery too (uiBoot).
        this._onAddTaskDiscovered = () => this.dismissFirstTimeShimmer();
        document.addEventListener(EVENTS.ADD_TASK_DISCOVERED, this._onAddTaskDiscovered);
    }

    /** Remove the mode picker's and the shimmer's listeners (tests and teardown). */
    destroy() {
        this._modePicker?.destroy();
        this._modePicker = null;
        if (!this._shimmerWired) return;
        this.deps.AppState?.unsubscribe?.(MODE_MANAGER_SHIMMER_SUBSCRIBER, this._onStateForShimmer);
        document.removeEventListener(EVENTS.FIRST_RUN_REARM, this._onFirstRunRearm);
        document.removeEventListener(EVENTS.ADD_TASK_DISCOVERED, this._onAddTaskDiscovered);
        this._shimmerWired = false;
    }

    /**
     * Setup quick actions button and dropdown menu
     * Handles toggle task input and create new routine actions
     */
    setupQuickActionsButton() {
        const quickActionsBtn = this.deps.getElementById(DOM_IDS.QUICK_ACTIONS_BTN);
        const quickActionsMenu = this.deps.getElementById(DOM_IDS.QUICK_ACTIONS_MENU);
        const toggleTaskInputBtn = this.deps.getElementById(DOM_IDS.TOGGLE_TASK_INPUT_BTN);
        const createRoutineBtn = this.deps.getElementById(DOM_IDS.CREATE_ROUTINE_BTN);
        const taskInput = this.deps.querySelectorAll(DOM_SELECTORS.TASK_INPUT)[0];

        if (!quickActionsBtn || !quickActionsMenu) {
            console.warn('⚠️ ModeManager: Quick actions elements not found');
            return;
        }

        // First-time shimmer: derived from STATE, re-derived on every state
        // change, after each app (re)init, and on an in-place factory reset —
        // not decided once here. Deciding once left the button out of step
        // after any in-place re-init (factory reset, restore, import): the
        // shimmer was not re-applied for the now-new user, so the next + press
        // found no class, skipped the save, and the shimmer came back on the
        // next launch — "I have to reopen the app for it to go away" (Oct 2026).
        this._wireFirstTimeShimmer();
        this._syncFirstTimeShimmer();

        // Single source of truth for quick-actions-menu visibility.
        // Class-only (no inline style) so CSS controls display, plus a body
        // class so the page-level backdrop blur can react. Body class is the
        // PWA-reliable alternative to :has() — see CSS comment in menu.css.
        const setQuickActionsVisible = (visible) => {
            quickActionsMenu.classList.toggle(DOM_CLASSES.VISIBLE, visible);
            document.body.classList.toggle(DOM_CLASSES.QUICK_ACTIONS_OPEN, visible);
        };

        // Toggle menu on button click
        this.deps.safeAddEventListener(quickActionsBtn, 'click', (e) => {
            e.stopPropagation();
            const isVisible = quickActionsMenu.classList.contains(DOM_CLASSES.VISIBLE);
            setQuickActionsVisible(!isVisible);

            // The press is the discovery, whether or not the class happens to be
            // on the button right now.
            this.dismissFirstTimeShimmer();
        });

        // Close menu on outside click
        this.deps.safeAddEventListener(document, 'click', (e) => {
            if (!quickActionsBtn.contains(e.target) && !quickActionsMenu.contains(e.target)) {
                setQuickActionsVisible(false);
            }
        });

        // Escape with nothing to close (uiBoot) closes the dropdown too.
        this.deps.safeAddEventListener(document, EVENTS.UI_ESCAPE_RESET, () => setQuickActionsVisible(false));
        // Expose closer for inline-action handlers below (toggle-task-input, create-routine)
        this._closeQuickActionsMenu = () => setQuickActionsVisible(false);

        // The empty state's "+ Actions" chip opens this menu, as the hint says
        // (plusButtonHintHtml rebuilds the chip, so listen on the empty state).
        // Stopped here so the outside-click handler above does not close it
        // again. A keyboard press (detail 0) moves focus into the menu.
        const emptyState = this.deps.getElementById(DOM_IDS.EMPTY_STATE);
        if (emptyState) {
            this.deps.safeAddEventListener(emptyState, 'click', (e) => {
                const chip = e.target.closest?.(`.${DOM_CLASSES.EMPTY_HINT_PLUS_BTN}`);
                if (!chip) return;
                e.stopPropagation();
                setQuickActionsVisible(true);
                this.dismissFirstTimeShimmer();
                // Its first item, the one the hint names (open the task bar).
                if (e.detail === 0) this.deps.getElementById(DOM_IDS.TOGGLE_TASK_INPUT_BTN)?.focus();
            });
        }

        // Toggle task input visibility
        if (toggleTaskInputBtn && taskInput) {
            const toggleText = this.deps.getElementById(DOM_IDS.TOGGLE_TASK_INPUT_TEXT);

            // Update button text and visibility based on state
            // Use CSS class toggle (visibility:hidden) instead of display:none to prevent CLS
            this._updateTaskInputVisibility = (isVisible) => {
                // Home View's items always add (the × hides the bar there);
                // Focus View's ⋯ item names the switch itself (focusMode).
                if (toggleText) toggleText.textContent = addTasksLabel();
                const menuText = this.deps.getElementById(DOM_IDS.MENU_TOGGLE_INPUT_BAR_TEXT);
                if (menuText) menuText.textContent = addTasksLabel();
                // Remove inline display style if present (from initial HTML)
                if (taskInput.style.display) {
                    taskInput.style.display = '';
                }
                taskInput.classList.toggle(DOM_CLASSES.HIDDEN, !isVisible);

                // Signal input-bar state to CSS so the empty-state hint can name
                // the affordance that actually works right now (see focus-mode.css).
                // This is the single choke point for bar visibility — init, the
                // toggle button, and per-cycle refresh all land here.
                this.deps.getBody()?.classList.toggle(DOM_CLASSES.INPUT_BAR_VISIBLE, isVisible);

                // Fix tab order: remove hidden inputs from focus sequence
                const focusableChildren = taskInput.querySelectorAll('input, button');
                focusableChildren.forEach(el => {
                    el.tabIndex = isVisible ? 0 : -1;
                });
            };

            // Set initial state from the per-routine setting (default: false =
            // hidden), overridden for an empty routine — see _shouldShowTaskInput().
            const state = this.deps.AppState?.get();
            const activeCycle = getActiveRoutine(state);
            const initialVisible = this._shouldShowTaskInput(activeCycle);
            this._updateTaskInputVisibility(initialVisible);

            // Every way in presses this button: the + menu's item, the main
            // menu's, Quick Actions, Alt+Shift+I and Focus View's ⋯ menu. In
            // Home View it ADDS — shows the bar if it is hidden and puts the
            // cursor in it — and only the × hides the bar; Focus View, which
            // has no + button, keeps it a switch (the user's call, Dec 2026).
            this.deps.safeAddEventListener(toggleTaskInputBtn, 'click', async () => {
                const currentVisible = !taskInput.classList.contains(DOM_CLASSES.HIDDEN);
                const inFocusMode = document.body.classList.contains(DOM_CLASSES.FOCUS_MODE);
                const newVisible = inFocusMode ? !currentVisible : true;
                if (newVisible === currentVisible) {
                    // Home View with the bar already up: just go to it.
                    this._closeQuickActionsMenu?.();
                    this._switchToRoutineViewIfElsewhere();
                    this._focusTaskTextInput();
                    return;
                }
                await this._setTaskInputShown(newVisible);
            });

            // Shows or hides the bar and saves it on the routine — the one path
            // for the button above and the × below, so the saved setting and
            // the teaching notice cannot drift between them.
            this._setTaskInputShown = async (newVisible) => {
                // Update UI immediately
                this._updateTaskInputVisibility(newVisible);
                this._closeQuickActionsMenu?.();
                // Showing it: go to the routine view, where the bar is, from
                // Stats or Focus View's Task view — it was shown on a view
                // nobody was looking at, with the cursor in it (the user's
                // call, Nov 2026). Hiding it leaves the user where they are.
                if (newVisible) this._switchToRoutineViewIfElsewhere();

                // Cursor in the bar, before any await (see _focusTaskTextInput).
                if (newVisible) this._focusTaskTextInput();

                // The "Task input shown / hidden" notification is a teaching
                // message, each kind shown once (TASK_INPUT_NOTICE; the owner's
                // call, Dec 2026). Turning Tour Prompts on brings them back
                // (guidedTourManager.enableTourPrompts).
                const inFocusMode = document.body.classList.contains(DOM_CLASSES.FOCUS_MODE);
                const noticeKey = taskInputNoticeKey(newVisible, inFocusMode);
                const showNotice = !hasSeenTaskInputNotice(this.deps.AppState?.get?.()?.settings, noticeKey);

                // Persist to active routine (per-routine setting)
                if (this.deps.AppState) {
                    await this.deps.AppState.update(state => {
                        const routine = getActiveRoutine(state);
                        if (routine) {
                            routine.showTaskInput = newVisible;
                        }
                        if (showNotice) {
                            if (!state.settings) state.settings = {};
                            state.settings.taskInputNoticesSeen = Object.assign(
                                {}, state.settings.taskInputNoticesSeen, { [noticeKey]: true });
                        }
                    });
                }

                if (showNotice && this.deps.showNotification) {
                    // Focus mode hides the + button, so its variant of the
                    // notification points to the ⋯ menu instead.
                    const labelKey = newVisible
                        ? (inFocusMode ? 'notify.taskInputShownFocus' : 'notify.taskInputShown')
                        : (inFocusMode ? 'notify.taskInputHiddenFocus' : 'notify.taskInputHidden');
                    this.deps.showNotification(
                        getLabel(labelKey),
                        'info',
                        UI_TIMEOUTS.NOTIFICATION_EXTENDED
                    );
                }
            };

            // The × inside the bar hides it (Dec 2026) — in Home View the only
            // way to. It does not press the button above (that one adds in
            // Home View, and its Quick Actions count is for the menus' item).
            // Focus then moves to the button that brings the bar back: the ×
            // is hidden with the bar, and focus left on it drops to the page.
            const hideBtn = this.deps.getElementById(DOM_IDS.HIDE_TASK_INPUT_BTN);
            if (hideBtn) {
                this.deps.safeAddEventListener(hideBtn, 'click', () => {
                    if (taskInput.classList.contains(DOM_CLASSES.HIDDEN)) return;
                    this._setTaskInputShown(false);
                    const inFocusMode = document.body.classList.contains(DOM_CLASSES.FOCUS_MODE);
                    const reopenId = inFocusMode ? DOM_IDS.FOCUS_MODE_MENU_BTN : DOM_IDS.QUICK_ACTIONS_BTN;
                    this.deps.getElementById(reopenId)?.focus();
                });
            }
        }

        // Create new routine
        if (createRoutineBtn) {
            this.deps.safeAddEventListener(createRoutineBtn, 'click', () => {
                this._closeQuickActionsMenu?.();
                this._switchToTaskViewIfInStats();

                if (this.deps.createNewMiniCycle) {
                    this.deps.createNewMiniCycle();
                } else {
                    console.warn('⚠️ ModeManager: createNewMiniCycle not available');
                    if (this.deps.showNotification) {
                        this.deps.showNotification(getLabel('notify.createRoutineUnavailable'), 'warning', UI_TIMEOUTS.NOTIFICATION_SHORT);
                    }
                }
            });
        }

    }

    /**
     * Put the cursor in the add-task bar — in the tap itself: iOS opens the
     * keyboard only for a focus() made inside the user's gesture, and the
     * frame-later focus left the bar shown but not focused there (Nov 2026 QA
     * report). The frame-later try stays as a fallback for a bar still hidden.
     * @private
     */
    _focusTaskTextInput() {
        const textInput = this.deps.getElementById(DOM_IDS.TASK_INPUT);
        textInput?.focus();
        if (textInput && document.activeElement !== textInput) {
            requestAnimationFrame(() => textInput.focus());
        }
    }

    /**
     * Go to the routine view (the task list) from whichever view is on screen:
     * Stats, or Focus View's Task view. No-op when already there.
     * @private
     */
    _switchToRoutineViewIfElsewhere() {
        const manager = typeof this.deps.statsPanelManager === 'function'
            ? this.deps.statsPanelManager()
            : this.deps.statsPanelManager;
        const active = manager?.getActivePanelId?.();
        if (active && active !== DOM_IDS.TASK_VIEW && typeof this.deps.showTaskView === 'function') {
            this.deps.showTaskView();
        }
    }

    /**
     * If the user is currently viewing the stats panel, swap back to the task
     * view. Used by the + button items so a user who triggers Add Task or
     * Create New Routine while in stats lands where the action will visibly
     * happen. No-op when already in task view (avoids redundant a11y announces).
     * @private
     */
    _switchToTaskViewIfInStats() {
        // depMappings exposes statsPanelManager as a nullary function that returns
        // the instance ("returns instance when called as function" — see moduleLoader.js).
        const manager = typeof this.deps.statsPanelManager === 'function'
            ? this.deps.statsPanelManager()
            : this.deps.statsPanelManager;
        const inStats = manager?.state?.isStatsVisible === true;
        if (inStats && typeof this.deps.showTaskView === 'function') {
            this.deps.showTaskView();
        }
    }

    /**
     * Setup toggle auto reset functionality
     * Handles auto-reset toggle, delete-checked-tasks toggle, and their event handlers
     */
    setupToggleAutoReset() {

        const toggleAutoReset = this.deps.getElementById(DOM_IDS.TOGGLE_AUTO_RESET);
        const deleteCheckedTasksContainer = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS_CONTAINER);
        const deleteCheckedTasks = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);

        if (!toggleAutoReset || !deleteCheckedTasks) {
            console.warn('⚠️ ModeManager: Toggle elements not found for setupToggleAutoReset');
            return;
        }

        // ✅ Use state-based data access
        const AppState = this.deps.AppState;
        if (!AppState?.isReady?.()) {
            console.error('❌ ModeManager: AppState not ready for setupToggleAutoReset');
            return;
        }

        const currentState = AppState.get();
        if (!currentState) {
            console.error('❌ ModeManager: No state data available for setupToggleAutoReset');
            return;
        }

        const activeCycle = getActiveRoutineId(currentState);
        const currentCycle = getActiveRoutine(currentState);

        // ✅ Ensure AutoReset reflects the correct state from state system
        if (activeCycle && currentCycle) {
            toggleAutoReset.checked = currentCycle.autoReset || false;
            deleteCheckedTasks.checked = currentCycle.deleteCheckedTasks || false;
        } else {
            console.warn('⚠️ No active cycle found, defaulting to false');
            toggleAutoReset.checked = false;
            deleteCheckedTasks.checked = false;
        }

        // ✅ Hide "Delete Checked Tasks" - always hidden regardless of Auto Reset state
        if (deleteCheckedTasksContainer) {
            deleteCheckedTasksContainer.style.display = "none";
        }

        // Store references for event handlers
        const self = this;

        // ✅ Define event listener functions for state-based system
        function handleAutoResetChange(event) {

            // Fix #34: Read current activeCycleId inside handler, not from closure
            const currentState = AppState?.get?.();
            const currentActiveCycle = getActiveRoutineId(currentState);
            const currentCycleData = getActiveRoutine(currentState);

            if (!currentActiveCycle || !currentCycleData) {
                console.warn('⚠️ No active cycle available for auto reset change');
                return;
            }

            // ✅ Update through state system
            AppState.update(state => {
                const cycle = getRoutine(state, currentActiveCycle);
                if (cycle) {
                    cycle.autoReset = event.target.checked;

                    // ✅ If Auto Reset is turned ON, automatically uncheck "Delete Checked Tasks"
                    if (event.target.checked) {
                        cycle.deleteCheckedTasks = false;
                        deleteCheckedTasks.checked = false; // ✅ Update UI
                    }
                }
            }, true); // immediate save

            // ✅ Keep "Delete Checked Tasks" always hidden regardless of Auto Reset state
            if (deleteCheckedTasksContainer) {
                deleteCheckedTasksContainer.style.display = "none";
            }

            // ✅ Only trigger miniCycle reset if AutoReset is enabled
            if (event.target.checked) {
                self._checkCycleWithSnapshot();
            }

            // ✅ Only refresh UI on real user interactions, not programmatic mode switches
            // event.isTrusted is false when dispatched programmatically by syncTogglesFromMode()
            if (event.isTrusted) {
                const refreshTaskListUI = self.deps.refreshTaskListUI;
                if (typeof refreshTaskListUI === 'function') {
                    refreshTaskListUI();
                }
            }
            self.deps.updateRecurringButtonVisibility();

        }

        function handleDeleteCheckedTasksChange(event) {

            if (!activeCycle || !currentCycle) {
                console.warn('⚠️ No active cycle available for delete checked tasks change');
                return;
            }

            // ✅ Update through state system
            AppState.update(state => {
                const cycle = getRoutine(state, activeCycle);
                if (cycle) {
                    cycle.deleteCheckedTasks = event.target.checked;
                }
            }, true); // immediate save

            // ✅ Update recurring button visibility when setting changes
            self.deps.updateRecurringButtonVisibility();

            // ✅ FIX: Refresh task buttons to show/hide delete-when-complete button
            self.refreshTaskButtonsForModeChange();

        }

        // ✅ Use safeAddEventListener to prevent duplicate listeners
        const safeAdd = this.deps.safeAddEventListener;

        // Store references to handlers
        toggleAutoReset._handleAutoResetChange = handleAutoResetChange;
        deleteCheckedTasks._handleDeleteCheckedTasksChange = handleDeleteCheckedTasksChange;

        // ✅ Add event listeners using safeAdd
        safeAdd(toggleAutoReset, "change", handleAutoResetChange);
        safeAdd(deleteCheckedTasks, "change", handleDeleteCheckedTasksChange);

    }

    /**
     * Setup delete checked tasks mode change listener
     * Handles mode-specific behavior when toggling between cycle and todo mode
     */
    setupDeleteCheckedTasksModeListener() {
        const deleteCheckedTasks = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);
        if (!deleteCheckedTasks) {
            console.warn('⚠️ ModeManager: deleteCheckedTasks element not found');
            return;
        }

        // ✅ Idempotency guard
        if (this._setupDeleteCheckedTasksModeListenerInitialized) {
            return;
        }
        this._setupDeleteCheckedTasksModeListenerInitialized = true;

        const self = this;
        const safeAdd = this.deps.safeAddEventListener;

        deleteCheckedTasks._deleteCheckedTasksModeHandler = async (event) => {
            // ✅ Reads the state document only

            const state = self.deps.AppState?.get?.();
            if (!state) {
                console.error('❌ State data required for deleteCheckedTasks toggle');
                throw new Error('State data not found');
            }

            const activeCycle = getActiveRoutineId(state);
            const currentCycle = getActiveRoutine(state);

            if (!activeCycle || !currentCycle) {
                console.warn('⚠️ No active cycle found for delete checked tasks toggle');
                return;
            }

            const isToDoMode = event.target.checked;
            const currentMode = isToDoMode ? 'todo' : 'cycle';
            const DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS = self.deps.DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS;

            // ✅ Update via AppState instead of direct localStorage manipulation
            const AppState = self.deps.AppState;
            if (AppState?.isReady?.()) {
                // Store updated state to avoid race condition
                let updatedCycle = null;

                // The mode-selector path (syncTogglesFromMode) persists this exact
                // transition and THEN dispatches a synthetic `change` that lands here.
                // Re-running the producer changes nothing but still saves and notifies
                // every subscriber, so detect that and skip straight to the UI sync.
                // Detection is stateless on purpose: a suppression flag set around the
                // dispatch would stick if anything threw in between, and a stuck flag
                // means the real checkbox silently stops persisting — a far worse
                // failure than one redundant write.
                if (self.isModeAlreadyApplied(currentCycle, isToDoMode, currentMode)) {
                    updatedCycle = currentCycle;
                } else {
                    await AppState.update(state => {
                        const cycle = getRoutine(state, activeCycle);

                        // Update mode
                        cycle.deleteCheckedTasks = isToDoMode;

                        // ✅ Sync all tasks' deleteWhenComplete with mode-specific
                        // settings. Shared with updateStorageFromToggles() — one
                        // helper, one copy.
                        self.syncTasksToMode(cycle, currentMode);

                        // ✅ Capture updated cycle to avoid race condition
                        updatedCycle = cycle;
                    }, true); // Immediate save
                }

                // ✅ Update UI using centralized DOM sync. Each pass reads the
                // tasks fresh (see _currentTasksDataMap): the delayed pass used to
                // reuse a map built here and deleted rows added in between.
                const syncAllTasksWithMode = self.deps.syncAllTasksWithMode;
                if (updatedCycle?.tasks && typeof syncAllTasksWithMode === 'function') {
                    const syncNow = () => {
                        const tasksDataMap = self._currentTasksDataMap();
                        if (!tasksDataMap) return;
                        syncAllTasksWithMode(currentMode, tasksDataMap, {
                            DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS
                        });
                    };

                    // Sync immediately AND after a small delay to catch any late DOM updates
                    syncNow();

                    // Second sync after delay to catch any stragglers
                    setTimeout(syncNow, UI_TIMEOUTS.MODE_SYNC_SECOND_PASS);
                } else if (typeof syncAllTasksWithMode !== 'function') {
                    console.error('❌ syncAllTasksWithMode not available - GlobalUtils may not be loaded');
                } else if (!updatedCycle?.tasks) {
                    console.warn('⚠️ No tasks to sync');
                }
            }

            // ✅ Update recurring button visibility in real-time
            self.deps.updateRecurringButtonVisibility();

            // ✅ FIX: Refresh task buttons to show/hide delete-when-complete button
            // syncAllTasksWithMode only updates EXISTING buttons - it doesn't create them
            // This re-renders task buttons so the delete-when-complete button appears
            self.refreshTaskButtonsForModeChange();

        };
        safeAdd(deleteCheckedTasks, "change", deleteCheckedTasks._deleteCheckedTasksModeHandler);
    }

    /**
     * Validate and enforce mode settings on app resume
     * Checks if DOM toggles match AppState and fixes any discrepancies
     * This is a safety net to catch stale state issues
     */
    validateModeEnforcement() {

        const AppState = this.deps.AppState;
        if (!AppState?.isReady?.()) {
            return;
        }

        const currentState = AppState.get();
        if (!currentState) {
            console.warn('⚠️ ModeManager: No state data for validation');
            return;
        }

        const currentCycle = getActiveRoutine(currentState);

        if (!currentCycle) {
            console.warn('⚠️ ModeManager: No active cycle for validation');
            return;
        }

        // Get DOM elements
        const toggleAutoReset = this.deps.getElementById(DOM_IDS.TOGGLE_AUTO_RESET);
        const deleteCheckedTasks = this.deps.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);
        const modeSelector = this.deps.getElementById(DOM_IDS.MODE_SELECTOR);

        if (!toggleAutoReset || !deleteCheckedTasks) {
            console.warn('⚠️ ModeManager: Toggle elements not found for validation');
            return;
        }

        // Get expected values from AppState (source of truth)
        const expectedAutoReset = currentCycle.autoReset || false;
        const expectedDeleteChecked = currentCycle.deleteCheckedTasks || false;

        // Get current DOM values
        const domAutoReset = toggleAutoReset.checked;
        const domDeleteChecked = deleteCheckedTasks.checked;

        // Check for mismatches
        const autoResetMismatch = domAutoReset !== expectedAutoReset;
        const deleteCheckedMismatch = domDeleteChecked !== expectedDeleteChecked;

        if (autoResetMismatch || deleteCheckedMismatch) {
            console.warn('⚠️ ModeManager: Mode mismatch detected!', {
                expected: { autoReset: expectedAutoReset, deleteChecked: expectedDeleteChecked },
                dom: { autoReset: domAutoReset, deleteChecked: domDeleteChecked }
            });

            // Fix DOM to match AppState
            toggleAutoReset.checked = expectedAutoReset;
            deleteCheckedTasks.checked = expectedDeleteChecked;

            // Determine correct mode
            let correctMode = 'auto-cycle';
            if (expectedDeleteChecked) {
                correctMode = 'todo-mode';
            } else if (!expectedAutoReset) {
                correctMode = 'manual-cycle';
            }

            // Update mode selector
            if (modeSelector) modeSelector.value = correctMode;

            // Update body class
            const body = this.deps.getBody();
            body.className = body.className.replace(/\b(auto-cycle-mode|manual-cycle-mode|todo-mode-mode|todo-mode)\b/g, ''); // see the note above in the mode sync
            body.classList.add(correctMode + '-mode');

            // Refresh UI to reflect correct mode
            this.refreshTaskButtonsForModeChange();
        }
    }

    /**
     * Setup visibility change listener for mode validation
     * Validates mode enforcement when user returns to the app
     */
    setupVisibilityChangeListener() {
        // ✅ FIX: Idempotency guard to prevent duplicate listeners
        if (this._visibilityListenerInitialized) {
            return;
        }
        this._visibilityListenerInitialized = true;

        // Store reference for potential cleanup
        this._visibilityHandler = () => {
            if (document.visibilityState === 'visible') {
                // Small delay to ensure app state is fully restored
                setTimeout(() => {
                    this.validateModeEnforcement();
                    // Check if auto-reset should trigger (all tasks completed in auto-cycle mode)
                    this._checkCycleWithSnapshot();
                }, 100);
            }
        };

        document.addEventListener('visibilitychange', this._visibilityHandler);
    }

    /**
     * Fallback for safeAddEventListener
     */
    fallbackAddListener(element, event, handler, options) {
        if (element) {
            element.removeEventListener(event, handler, options);
            element.addEventListener(event, handler, options);
        }
    }
}

// DI-pure module (no window.* fallbacks for dependencies)

/**
 * Initialize and configure the mode manager
 * @param {Object} dependencies - Dependency injection object
 * @returns {Promise<ModeManager>} Initialized mode manager instance
 */
export async function initModeManager(dependencies = {}) {

    const manager = new ModeManager(dependencies);
    await manager.init();

    return manager;
}
