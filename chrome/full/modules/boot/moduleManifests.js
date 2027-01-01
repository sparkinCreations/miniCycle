/**
 * @file moduleManifests.js
 * @description Declarative module definitions for miniCycle
 * @module modules/boot/moduleManifests
 *
 * This file defines all modules, their dependencies, and load order.
 * Instead of hardcoding 70+ dependency wirings in featureBoot.js,
 * modules declare their requirements here.
 *
 * BENEFITS:
 * - Single source of truth for module dependencies
 * - Automatic load order via topological sort
 * - Easy to add/remove modules
 * - Clear visualization of dependency graph
 *
 * USAGE:
 * ```javascript
 * import { MODULE_MANIFESTS, getLoadOrder, getModulesByPhase } from './moduleManifests.js';
 *
 * // Get modules in correct load order
 * const order = getLoadOrder();
 *
 * // Get modules for a specific phase
 * const phase1 = getModulesByPhase(1);
 * ```
 *
 * @version 1.0.0
 */

// ============================================================================
// LOAD PHASES
// ============================================================================

/**
 * Module load phases - defines when modules are loaded during boot
 */
export const PHASES = {
    CORE_UTILS: 1,      // Error handler, validation, notifications
    THEME_VISUAL: 2,    // Themes, games, onboarding
    TASK_MANAGEMENT: 3, // Task DOM, drag-drop, core task operations
    RECURRING: 4,       // Recurring tasks, due dates
    CYCLE: 5,           // Cycle management, mode manager
    UI_MANAGERS: 6,     // Menu, settings, modals, undo/redo
    FEATURES: 7,        // Stats, help, effects
    TESTING: 8          // Testing modal, backup (optional)
};

// ============================================================================
// MODULE MANIFESTS
// ============================================================================

/**
 * @typedef {Object} ModuleManifest
 * @property {string} path - Module path relative to modules/
 * @property {number} phase - Load phase (1-8)
 * @property {string[]} requires - Required dependencies (module names or API names)
 * @property {string[]} [provides] - APIs/functions this module provides
 * @property {string[]} [after] - Must load after these modules
 * @property {string[]} [before] - Must load before these modules
 * @property {boolean} [optional] - If true, failure doesn't stop boot
 * @property {boolean} [singleton] - If true, only one instance allowed
 * @property {string} [api] - Which grouped API this contributes to (state, task, cycle, ui, etc.)
 */

/**
 * All module manifests indexed by name
 * @type {Object.<string, ModuleManifest>}
 */
export const MODULE_MANIFESTS = {
    // =========================================================================
    // PHASE 1: CORE UTILITIES
    // =========================================================================
    errorHandler: {
        path: '../utils/errorHandler.js',
        phase: PHASES.CORE_UTILS,
        requires: [],
        optionalDeps: ['showNotification'],  // guarded, opportunistic — errorHandler must work before notifications exists
        provides: ['errorHandler'],
        api: 'utils',
        optional: false,
        singleton: true
    },

    dataValidator: {
        path: '../utils/dataValidator.js',
        phase: PHASES.CORE_UTILS,
        requires: ['sanitizeInput'],
        provides: ['DataValidator'],
        api: 'utils'
    },

    consoleCapture: {
        path: '../utils/consoleCapture.js',
        phase: PHASES.CORE_UTILS,
        requires: [],
        optionalDeps: ['showNotification'],
        provides: ['consoleCapture'],
        api: 'utils',
        optional: true
    },

    labelResolver: {
        path: '../labels/labelResolver.js',
        phase: PHASES.CORE_UTILS,
        requires: [],
        // getActiveLens/getRoutineLens were removed (April 2026): they're injection
        // hooks set externally (not from depMappings) and the unified
        // vocabThemeManager handles lens resolution internally now.
        //
        // isTouchDevice IS a depMappings dep — an optional override for isTouchPrimary(),
        // which picks the touch vs pointer wording of device-variant labels ("tap" vs
        // "click"). Undeclared it still arrives today via the broad depMappings assign,
        // so the override is live; under ENFORCE_REQUIRES it would silently stop
        // arriving and every such label would quietly fall back to the `(pointer: coarse)`
        // media query instead. Declaring it keeps the shipped behaviour identical.
        optionalDeps: ['isTouchDevice'],
        provides: ['getLabel', 'getLabelOrFallback', 'hasLabel', 'isLensSensitive', 'getLabels', 'getCategoryLabels', 'getLensSensitiveKeys', 'getLabelDiagnostics'],
        api: 'labels',
        optional: false,
        singleton: true
    },

    notifications: {
        path: '../utils/notifications.js',
        phase: PHASES.CORE_UTILS,
        requires: ['appInit', 'GlobalUtils'],
        // openSettingsModal / openRemindersModal: the button of a notice that
        // came back after a reload (NOTICE_REPLAY_ACTIONS). Both load later, so
        // featureBoot hands over wrappers read only when that button is pressed.
        optionalDeps: ['applyRecurringToTask', 'openRecurringSettingsPanelForTask', 'updateRecurringPanel', 'vocabThemeManager', 'openSettingsModal', 'openRemindersModal'],
        provides: ['showNotification', 'showConfirmationModal', 'showPromptModal'],
        api: 'utils'
    },

    iconInit: {
        path: '../utils/iconInit.js',
        phase: PHASES.CORE_UTILS,
        requires: [],
        provides: ['initIcons', 'iconHTML', 'createIcon', 'replaceFAIcon'],
        api: 'utils',
        optional: true
    },

    // =========================================================================
    // PHASE 2: THEME & VISUAL
    // =========================================================================
    themeManager: {
        path: '../features/themeManager.js',
        phase: PHASES.THEME_VISUAL,
        requires: ['appInit', 'showNotification', 'getModal'],
        optionalDeps: ['vocabThemeManager', 'checkCompleteAllButton', 'updateStatsPanel', 'updateMainMenuHeader', 'updateHelpWindow', 'refreshFocusActionButton', 'refreshTaskPriorityColors', 'applyCustomColors', 'logHistoryEvent', 'hideMainMenu', 'updateRecurringInfoLink'],
        provides: ['updateThemeColor', 'setupDarkModeToggle', 'setupQuickDarkToggle', 'setupThemesPanel', 'renderVocabThemes'],
        provideInstance: 'themeManager',
        api: 'features',
        after: ['notifications']
    },

    vocabThemes: {
        path: '../labels/themes.js',
        phase: PHASES.THEME_VISUAL,
        requires: ['AppState'],
        provides: ['vocabThemeManager', 'THEME_DEFINITIONS'],
        provideInstance: 'vocabThemeManager',
        api: 'features',
        after: ['labelResolver']
    },

    gamesManager: {
        path: '../ui/gamesManager.js',
        phase: PHASES.THEME_VISUAL,
        requires: ['appInit', 'AppState', 'AppMeta', 'safeAddEventListener', 'getModal'],
        provides: [],
        provideInstance: 'gamesManager',
        api: 'ui',
        // Deferred: games are menu-gated. Loaded on first main-menu open (stub in
        // uiBoot.setupDeferredFeatureTriggers), whose init() runs checkGamesUnlock
        // to reveal #games-menu-option (default display:none) if unlocked. The
        // unlockMiniGame depMapping auto-loads it when a cycle milestone fires.
        deferred: true,
        // Resilience: a stale client whose deploy renamed/removed this module would
        // 404 on the post-boot on-demand load. optional=true makes loadModule return
        // null (graceful no-op) instead of throwing an uncaught rejection in the
        // menu-trigger handler — matching the other deferred modules (testing group).
        // The games feature simply stays hidden until verifyVersionFresh() reloads.
        optional: true,
        after: ['notifications']
    },

    onboardingManager: {
        path: '../ui/onboardingManager.js',
        phase: PHASES.THEME_VISUAL,
        requires: ['appInit', 'AppState', 'showNotification', 'safeAddEventListenerById', 'safeAddEventListener'],
        optionalDeps: ['preloadGettingStartedCycle', 'preloadInitialRunCycle', 'createNewMiniCycle', 'completeInitialSetup', 'showCycleCreationModal', 'activateFocusMode'],
        // Cross-phase: startGuidedTour + markTourWelcomeShown come from
        // guidedTourManager (Phase 6, UI_MANAGERS). Only called from user
        // interactions (SVG "Start Tour" button on step 3, and the merged
        // Home View welcome notification's action buttons + onDismiss).
        lazyRequires: ['startGuidedTour', 'markTourWelcomeShown'],
        provides: [],
        provideInstance: 'onboardingManager',
        api: 'ui',
        after: ['notifications']
    },

    modalRegistry: {
        path: '../ui/modalRegistry.js',
        phase: PHASES.THEME_VISUAL,
        requires: [],
        provides: ['getModal', 'invalidateModal', 'clearModalCache'],
        api: 'ui',
        before: ['modalManager']
    },

    modalManager: {
        path: '../ui/modalManager.js',
        phase: PHASES.THEME_VISUAL,
        requires: ['appInit', 'showNotification', 'safeAddEventListener', 'getModal'],
        optionalDeps: ['hideMainMenu', 'waitForCore', 'AppState'],
        provides: ['hasActiveNotifications'],
        provideInstance: 'modalManager',
        api: 'ui'
    },

    notificationDialogHost: {
        path: '../ui/notificationDialogHost.js',
        phase: PHASES.THEME_VISUAL,
        requires: [],
        optionalDeps: ['getBody', 'waitForCore'],
        provides: [],
        provideInstance: 'notificationDialogHost',
        api: 'ui',
        after: ['notifications', 'modalManager']
    },

    // =========================================================================
    // PHASE 3: TASK MANAGEMENT
    // =========================================================================
    // NOTE: taskValidation, taskUtils, taskRenderer, and taskEvents are
    // loaded as sub-modules inside taskDOM.init() - do NOT list them here
    // to avoid duplicate initialization and event listener conflicts.

    dragDropManager: {
        path: '../task/dragDropManager.js',
        phase: PHASES.TASK_MANAGEMENT,
        requires: ['appInit', 'AppState', 'showNotification'],
        optionalDeps: ['captureStateSnapshot', 'checkCompleteAllButton', 'enableUndoSystemOnFirstInteraction', 'hideTaskButtons', 'refreshUIFromState', 'revealTaskButtons', 'updateProgressBar', 'updateStatsPanel', 'updateUndoRedoButtons'],
        provides: ['enableDragAndDropOnTask', 'updateMoveArrowsVisibility', 'updateArrowsInDOM', 'setArrowsEnabled', 'updateFirstLastMarkers'],
        api: 'task'
    },

    deviceDetection: {
        path: '../utils/deviceDetection.js',
        phase: PHASES.TASK_MANAGEMENT,
        requires: ['appInit', 'AppState', 'showNotification', 'showConfirmationModal'],
        provides: ['deviceDetectionManager', 'isTouchDevice'],
        api: 'utils'
    },

    statsPanel: {
        path: '../features/statsPanel.js',
        phase: PHASES.TASK_MANAGEMENT,
        requires: ['showNotification', 'AppState', 'appInit', 'getModal'],
        optionalDeps: ['historyManager', 'clearedTasksManager', 'achievementsManager', 'gesturePanelManager', 'vocabThemeManager', 'focusTaskPanel', 'hideMainMenu', 'isDraggingNotification', 'isOverlayActive', 'setupDarkModeToggle', 'updateThemeColor', 'showStatsTourNotification'],
        // openHistoryModal / openClearedTasksModal / openAchievementsModal are NOT
        // listed here. The facade defines methods by those names, but they are
        // launchers it calls on itself -- the DI names belong to historyManager /
        // clearedTasksManager / achievementsManager, which declare them in their own
        // `provides` and which the loader's depMappings actually route to. Claiming
        // them here registered a second, unreachable copy under deps.ui (no ui API
        // allow-list entry, no consumer) and left a `provides` contract that lies to
        // the next person splitting this module. Removed Aug 2026.
        provides: ['showStatsPanel', 'showTaskView', 'navigatePanels', 'updateStatsPanel'],
        provideInstance: 'statsPanelManager',
        api: 'ui'
    },

    taskDOM: {
        path: '../task/taskDOM.js',
        phase: PHASES.TASK_MANAGEMENT,
        // vocabThemeManager: priority colours are the task's LEVEL under the active
        // theme (utils/priorityLevel.js); Phase 2, so safe to require here.
        requires: ['appInit', 'AppState', 'generateId', 'sanitizeInput', 'TaskOptionsVisibilityController', 'showTaskOptions', 'hideTaskOptions', 'attachKeyboardTaskOptionToggle', 'triggerLogoBackground', 'vocabThemeManager'],
        // FORWARD-THROUGH deps. taskDOM does not call most of these itself — it hands
        // them to its dynamically-imported sub-modules (taskRenderer / taskEvents /
        // taskValidation / taskUtils), which are deliberately absent from this manifest
        // (facade pattern; adding them would double-initialise).
        //
        // They live here because the loader only routes what a manifest declares once
        // ENFORCE_REQUIRES is on. Until then the broad `Object.assign(result, depMappings)`
        // hands every module the whole catalogue, which hides the gap: flipping the flag
        // stalled boot outright, with TaskRenderer reporting eight missing deps
        // (validate:di's amber FACADE FORWARD-THROUGH bucket predicted exactly this).
        //
        // optionalDeps, not requires, on purpose: most resolve LATER than this phase
        // (taskCore, cycleCompletion, undoRedoManager, routineLoader, menuManager are
        // Phase 5-6 against taskDOM's Phase 3) and arrive by post-init injection, which
        // propagates into the renderer via injectDependency(). The construction site
        // guards them with `|| null` for exactly that reason — declaring them `requires`
        // would assert an availability that does not hold when the sub-modules are built.
        optionalDeps: [
            'saveRoutineToState', 'showNotification', 'taskCore',
            'DEFAULT_TASK_OPTION_BUTTONS', 'addTask', 'checkCompleteAllButton',
            'checkMiniCycle', 'checkOverdueTasks', 'createDueDateInput',
            'enableDragAndDropOnTask', 'enableUndoSystemOnFirstInteraction',
            'handleRecurringTaskActivation', 'handleRecurringTaskDeactivation',
            'handleTaskCompletionChange', 'helpWindowManager', 'loadMiniCycle',
            'recurringPanel', 'setupReminderButtonHandler', 'taskOptionsCustomizer',
            'updateArrowsInDOM', 'updateMainMenuHeader',
            'updateMoveArrowsVisibility', 'updateProgressBar', 'updateRecurringInfoLink',
            'updateRecurringPanelButtonVisibility', 'updateStatsPanel', 'updateUndoRedoButtons',
            // These three taskDOM both PROVIDES and consumes: it forwards them to its
            // sub-modules, and the loader routes them back in from the task api bucket.
            // Self-referential, but safe — all three depMappings entries are late-binding
            // wrappers (`(...args) => deps.task?.X?.(...args)`), so nothing dereferences
            // the taskDOM instance at its own wire time; they resolve on first call.
            // setupRecurringButtonHandler is the load-bearing one: undeclared, the
            // recurring button's listener is never attached, so clicking it does nothing
            // at all — no template, no error, no warning. That was the last of the five
            // journeys failing under ENFORCE_REQUIRES.
            'handleTaskButtonClick', 'revealTaskButtons', 'setupRecurringButtonHandler',
            // Also forwarded (surfaced once validate:di learned taskDOM's resolvedDeps
            // alias). None broke a journey, but they are the same latent class.
            //
            // `dueDates` is deliberately NOT here. taskDOM reads it
            // (`resolvedDeps.dueDates || this._warnMissingOptional('dueDates')`) but it is
            // only a provideInstance — it reaches the api bucket as deps.features.dueDates
            // and is not a top-level depMappings key, so declaring it fails the diWiring
            // suite's "every optionalDep has a real route" check. validate:di counts
            // provideInstance names as routes and so accepts it; the runtime test is the
            // stricter, more truthful one. Giving it an actual route is its own change.
            'captureStateSnapshot', 'incrementCycleCount', 'showCompletionAnimation',
            // Forwarded to taskUtils so templates created on the add-task path
            // carry nextScheduledOccurrence — without it recurringWatcher reads
            // the template as exhausted and it never fires.
            'calculateNextOccurrence'
        ],
        provides: [
            'createTaskDOMElements', 'setupTaskInteractions', 'refreshUIFromState',
            'loadTaskContext', 'createOrUpdateTaskData', 'finalizeTaskCreation',
            'validateAndSanitizeTaskInput', 'buildTaskContext',
            'renderTasks', 'refreshTaskListUI', 'createTaskButtonContainer', 'handleTaskButtonClick',
            'setupRecurringButtonHandler', 'revealTaskButtons', 'taskToAddTaskOptions',
            'patchTask', 'removeTask', 'applyTaskOrder', 'syncBoundaryMarkers',
            'syncRecurringStateToDOM', 'toggleHoverTaskOptions', 'refreshTaskPriorityColors'
        ],
        provideInstance: 'taskDOMManager',
        api: 'task',
        after: ['dragDropManager', 'taskUI', 'taskInteractions', 'uiEffects']
    },

    taskOptionsCustomizer: {
        path: '../ui/taskOptionsCustomizer.js',
        phase: PHASES.TASK_MANAGEMENT,
        requires: ['appInit', 'AppState', 'showNotification', 'renderTaskList', 'updateMoveArrowsVisibility', 'startReminders', 'stopReminders', 'DEFAULT_TASK_OPTION_BUTTONS', 'safeAddEventListener', 'getModal'],
        // modeManager is Phase 5 (CYCLE) but taskOptionsCustomizer is Phase 3 - must be lazy.
        // pluginController is Phase 7 and only read when the modal opens.
        lazyRequires: ['modeManager', 'pluginController'],
        optionalDeps: ['showTaskOptionsTourNotification', 'hideMainMenu'],
        provides: [],
        provideInstance: 'taskOptionsCustomizer',
        api: 'ui',
        after: ['taskDOM', 'reminders', 'dragDropManager']  // dragDropManager provides updateMoveArrowsVisibility
    },

    reminders: {
        path: '../features/reminders.js',
        phase: PHASES.TASK_MANAGEMENT,
        requires: ['appInit', 'AppState', 'showNotification', 'showConfirmationModal', 'getModal'],
        optionalDeps: ['hideMainMenu', 'refreshTaskListUI', 'trackAction', 'updateUndoRedoButtons', 'showRemindersTourNotification'],
        // pluginController is Phase 7 and only read when the modal opens
        // (the Task Timer line under the notifications switch).
        lazyRequires: ['pluginController'],
        provides: ['startReminders', 'stopReminders', 'updateReminderButtons', 'setupReminderButtonHandler', 'loadRemindersSettings'],
        api: 'features',
        provideInstance: 'reminderManager',
        after: ['taskDOM']
    },

    // =========================================================================
    // PHASE 4: RECURRING
    // =========================================================================
    recurringIntegration: {
        path: '../recurring/recurringIntegration.js',
        phase: PHASES.RECURRING,
        requires: ['appInit', 'AppState', 'showNotification', 'showNotificationWithTip', 'notifications', 'FeatureFlags', 'GlobalUtils', 'refreshUIFromState', 'getModal'],
        optionalDeps: ['isOverlayActive', 'refreshTaskButtonsForModeChange', 'showRecurringListTourNotification', 'showRecurringSettingsTourNotification', 'syncRecurringStateToDOM'],
        // Cross-phase lazy deps: these are from later phases but only called after user interaction
        lazyRequires: ['updateProgressBar'],  // From cycleCompletion (Phase 6)
        provides: ['panel', 'core'],
        api: 'recurring',
        after: ['taskDOM', 'reminders']
    },

    dueDates: {
        path: '../features/dueDates.js',
        phase: PHASES.RECURRING,
        requires: ['appInit', 'AppState', 'showNotification'],
        optionalDeps: ['checkCompleteAllButton', 'updateProgressBar', 'updateStatsPanel'],  // UI refresh after a due-date edit
        provides: ['checkOverdueTasks', 'createDueDateInput'],
        provideInstance: 'dueDates',
        api: 'features',
        after: ['taskDOM']
    },

    dailyResetManager: {
        path: '../task/dailyResetManager.js',
        phase: PHASES.RECURRING,
        requires: ['AppState', 'showNotification'],
        optionalDeps: ['safeAddEventListener', 'loadMiniCycle'],
        provides: ['dailyResetManager'],
        provideInstance: 'dailyResetManager',
        api: 'task',
        after: ['notifications']
    },

    // =========================================================================
    // PHASE 5: CYCLE MANAGEMENT
    // =========================================================================
    modeManager: {
        path: '../routine/modeManager.js',
        phase: PHASES.CYCLE,
        requires: ['appInit', 'AppState', 'showNotification', 'switchMiniCycle', 'createNewMiniCycle'],
        optionalDeps: ['checkCompleteAllButton', 'checkMiniCycle', 'captureStateSnapshot', 'isPerformingUndoRedo', 'createTaskButtonContainer', 'helpWindowManager', 'recurringCore', 'showTaskView', 'statsPanelManager', 'syncAllTasksWithMode'],
        provides: ['setupModeSelector', 'refreshTaskButtonsForModeChange', 'updateCycleModeDescription', 'syncModeFromToggles'],
        api: 'cycle',
        provideInstance: 'modeManager',
        after: ['recurringIntegration', 'routineSwitcher', 'routineManager']
    },

    routineSwitcher: {
        path: '../routine/routineSwitcher.js',
        phase: PHASES.CYCLE,
        requires: ['appInit', 'AppState', 'showNotification', 'showPromptModal', 'showCycleCreationModal', 'getModal'],
        // checkCompleteAllButton + updateStatsPanel removed Aug 2026: the module
        // declared them and never called them. The post-switch refresh runs in
        // routineLoader.updateDependentComponents(), reached via loadMiniCycle().
        optionalDeps: ['onCycleDeleted', 'onCycleSwitched', 'vocabThemeManager', 'updateMainMenuHeader', 'refreshThemeLabels', 'logHistoryEvent', 'exportMiniCycleData', 'hideMainMenu', 'showRoutineSwitcherTourNotification', 'showRoutineBrowserTourNotification', 'hasActiveNotifications', 'isTouchDevice', 'loadMiniCycle', 'showConfirmationModal', 'updateReminderButtons'],
        provides: ['switchMiniCycle', 'stepRecentRoutine', 'renameMiniCycle', 'deleteMiniCycle'],
        api: 'cycle',
        after: ['routineManager', 'onboardingManager']
    },

    routineManager: {
        path: '../routine/routineManager.js',
        phase: PHASES.CYCLE,
        requires: ['appInit', 'AppState', 'showNotification', 'showPromptModal', 'updateMainMenuHeader'],
        optionalDeps: ['helpWindowManager', 'refreshThemeLabels', 'vocabThemeManager', 'onCycleCreated', 'syncModeFromToggles', 'updateRecurringInfoLink', 'loadMiniCycle', 'DEFAULT_TASK_OPTION_BUTTONS', 'checkCompleteAllButton', 'completeInitialSetup', 'hideMainMenu', 'updateProgressBar'],
        lazyRequires: ['showTaskView', 'statsPanelManager'],  // statsPanel is a later phase; used only once the user creates a routine
        provides: ['showCycleCreationModal', 'createNewMiniCycle', 'preloadGettingStartedCycle', 'preloadInitialRunCycle'],
        api: 'cycle',
        after: ['menuManager']  // Needs hideMainMenu and updateMainMenuHeader from menuManager
    },

    // =========================================================================
    // PHASE 6: UI MANAGERS
    // =========================================================================
    uiOrchestrator: {
        path: '../ui/uiOrchestrator.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'TaskDOMManager', 'renderTasks', 'updateProgressBar', 'updateStatsPanel', 'checkCompleteAllButton', 'setArrowsEnabled', 'updateFirstLastMarkers'],
        optionalDeps: ['TaskRenderer', 'checkOverdueTasks', 'showNotification', 'updateMainMenuHeader'],
        provides: ['requestUIUpdate', 'flushUIUpdates', 'initUIOrchestrator', 'getUIOrchestrator', 'ui'],
        api: 'ui',
        after: ['taskDOM', 'cycleCompletion', 'statsPanel', 'dragDropManager']
    },

    undoRedoManager: {
        path: '../ui/undoRedoManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'showNotification', 'safeAddEventListener', 'refreshUIFromState', 'UIOrchestrator', 'requestUIUpdate'],
        optionalDeps: ['logHistoryEvent', 'organizeCompletedTasks', 'refreshHistoryIfOpen', 'updateRecurringInfoLink', 'updateHelpWindow', 'syncModeFromToggles', 'refreshThemeLabels', 'updateRecurringPanel', 'refreshTaskViewLayout', 'AppGlobalState', 'checkMiniCycle'],
        provides: ['performStateBasedUndo', 'performStateBasedRedo', 'captureStateSnapshot', 'updateUndoRedoButtons', 'enableUndoSystemOnFirstInteraction', 'wrapAppStateForUndo', 'setupStateBasedUndoRedo', 'initUndoSystemForApp', 'onCycleCreated', 'onCycleRenamed', 'onCycleDeleted', 'onCycleSwitched', 'clearAllUndoHistory', 'closeUndoIndexedDB', 'initUndoIndexedDB'],
        api: 'undo',
        after: ['taskDOM', 'uiOrchestrator']
    },

    menuManager: {
        path: '../ui/menuManager.js',
        phase: PHASES.CYCLE,  // Phase 5 (not Phase 6 UI_MANAGERS) because routineManager needs it in same phase
        requires: ['appInit', 'AppState', 'showNotification'],
        optionalDeps: ['activateFocusMode', 'checkCompleteAllButton', 'checkGamesUnlock', 'createNewMiniCycle', 'enableUndoSystemOnFirstInteraction', 'loadMiniCycle', 'onCycleCreated', 'organizeCompletedTasks', 'recurringPanel', 'showConfirmationModal', 'showPromptModal', 'switchMiniCycle', 'trackAction', 'updateCycleData', 'updateCycleModeDescription', 'updateHelpWindow', 'updateProgressBar', 'updateStatsPanel', 'updateUndoRedoButtons'],
        provides: ['hideMainMenu', 'updateMainMenuHeader', 'clearAllTasks', 'deleteAllTasks', 'applyMenuSectionOpenState'],
        api: 'ui',            // Exports to deps.ui — api category != phase
        singleton: true
    },

    settingsManager: {
        path: '../ui/settingsManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'showNotification', 'getModal'],
        // vocabThemeManager is also FORWARD-THROUGH → cycleImportManager, which uses
        // it to tell "theme the user hasn't unlocked yet" apart from "theme that does
        // not exist". Dead since v2.418, an unlocked-theme import silently resolved to
        // 'classic' instead of the user's own defaultTheme, and the notification
        // explaining why never fired. Same restore as showChoiceModal below.
        //
        // showChoiceModal is FORWARD-THROUGH, not used by the facade itself: it is
        // handed to cycleImportManager (Template vs With-Progress import) and
        // shareManager (Routine-only vs With-history share). Both guard with
        // `typeof _deps.showChoiceModal === 'function'` and fall back silently, so
        // when ENFORCE_REQUIRES stopped routing undeclared deps in v2.418 the two
        // modals simply stopped appearing — import always took 'template', share
        // always excluded history — with no error anywhere. Restored Aug 2026 after
        // the undeclared-dep access audit named it. It has no manifest `provides`
        // entry because featureBoot assigns it directly
        // (`deps.utils.showChoiceModal = …`) during the early notifications init,
        // which is why the depMappings route resolves but nothing declares it.
        optionalDeps: ['clearAllUndoHistory', 'closeUndoIndexedDB', 'initUndoIndexedDB', 'loadMiniCycle', 'showLoader', 'hideLoader', 'closeAllModals', 'hasActiveNotifications', 'hideMainMenu', 'BackupManager', 'BackupFolder', 'StoragePersistence', 'DataValidator', 'calculateNextOccurrence', 'disableDebug', 'enableDebug', 'isDebug', 'handleTaskListMovement', 'organizeCompletedTasks', 'onCycleCreated', 'refreshTaskListUI', 'resetDefaultRecurringSettings', 'setupDarkModeToggle', 'setupQuickDarkToggle', 'showChoiceModal', 'showConfirmationModal', 'showPromptModal', 'showSettingsTourNotification', 'startGuidedTour', 'enableTourPrompts', 'toggleHoverTaskOptions', 'updateCompletedTasksCount', 'updateHelpWindow', 'updateMoveArrowsVisibility', 'updateProgressBar', 'updateStatsPanel', 'vocabThemeManager'],
        // pluginController is Phase 7 and only read when the modal opens
        // (added plugins' switches in Settings → Plugins).
        lazyRequires: ['pluginController'],
        provides: ['syncCurrentSettingsToStorage', 'exportMiniCycleData', 'downloadBackupFile', 'saveBackupFileAs', 'shareCurrentRoutine', 'openSettingsModal'],
        provideInstance: 'settingsManager',
        api: 'ui',
        after: ['menuManager', 'themeManager', 'undoRedoManager']
    },

    guidedTourManager: {
        path: '../ui/guidedTourManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'getElementById', 'querySelector', 'getBody', 'getRootElement', 'getActiveElement', 'showNotification', 'safeAddEventListener'],
        optionalDeps: ['isModalOpen'],
        provides: ['startGuidedTour', 'markTourWelcomeShown', 'enableTourPrompts', 'showStatsTourNotification', 'showPersonalizationTourNotification', 'showTaskOptionsTourNotification', 'showRemindersTourNotification', 'showMenuTourNotification', 'showSettingsTourNotification', 'showRoutineSwitcherTourNotification', 'showRoutineBrowserTourNotification', 'showRecurringListTourNotification', 'showRecurringSettingsTourNotification', 'showHistoryTourNotification', 'showClearedTasksTourNotification', 'showAchievementsTourNotification'],
        provideInstance: 'guidedTourManager',
        api: 'ui',
        after: ['onboardingManager']
    },

    // NOTE: preferencesBgImage and preferencesPresets are loaded as
    // sub-modules inside preferencesManager.init() - do NOT list them here
    // to avoid duplicate initialization.
    preferencesManager: {
        path: '../ui/preferencesManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'showNotification', 'showPromptModal', 'showConfirmationModal', 'safeAddEventListener', 'hideMainMenu', 'getModal'],
        optionalDeps: ['renderVocabThemes', 'showPersonalizationTourNotification', 'hasActiveNotifications'],
        // pluginController is Phase 7 and only read when the modal opens
        // (added plugins' switches in Layout).
        lazyRequires: ['pluginController'],
        provides: ['applyCustomColors', 'removeCustomColors'],
        provideInstance: 'preferencesManager',
        api: 'ui',
        after: ['menuManager', 'themeManager']
    },

    titleManager: {
        path: '../ui/titleManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'GlobalUtils', 'AppState', 'showNotification', 'updateMainMenuHeader', 'updateUndoRedoButtons', 'captureStateSnapshot', 'enableUndoSystemOnFirstInteraction'],
        provides: ['setupMiniCycleTitleListener', 'handleMiniCycleTitleBlur'],
        api: 'ui',
        after: ['undoRedoManager']  // undoRedoManager provides updateUndoRedoButtons, captureStateSnapshot
    },

    completedTasksManager: {
        path: '../ui/completedTasksManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'GlobalUtils', 'safeAddEventListener'],
        provides: [],
        provideInstance: 'completedTasksManager',
        api: 'ui'
    },

    cycleCompletion: {
        path: '../progress/cycleCompletion.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'showNotification'],
        // playSound: features/soundEffects (later phase), called only when a cycle
        // resets or To-Do clears — long after boot.
        optionalDeps: ['logHistoryEvent', 'checkAchievements', 'checkBackupReminderOnCycleComplete', 'playSound', 'vocabThemeManager', 'renderVocabThemes', 'showConfirmationModal', 'resetTasks', 'unlockMiniGame', 'updateStatsPanel'],
        provides: ['checkMiniCycle', 'updateProgressBar', 'incrementCycleCount', 'showCompletionAnimation', 'showClearAnimation', 'animateProgressBarFill', 'animateProgressBarEmpty', 'showMilestoneCelebrationOverlay'],
        api: 'progress'
    },

    taskUI: {
        path: '../ui/taskUI.js',
        phase: PHASES.THEME_VISUAL, // Must load before TASK_MANAGEMENT so TaskOptionsVisibilityController is available
        requires: ['appInit'],
        optionalDeps: ['showCustomizerTip', 'addTask', 'isTouchDevice', 'taskToAddTaskOptions'],
        // NOTE: taskUI also exports refreshTaskListUI (tested directly), but the DI
        // mapping reads taskDOM's deps.task copy — declaring it here would mask
        // taskDOM as the provider in buildProviderMap (last-writer-wins).
        provides: ['showTaskOptions', 'hideTaskOptions', 'checkCompleteAllButton', 'TaskOptionsVisibilityController', 'hideTaskButtons'],
        api: 'ui'
    },

    taskInteractions: {
        path: '../ui/taskInteractions.js',
        phase: PHASES.THEME_VISUAL, // Must load before TASK_MANAGEMENT so attachKeyboardTaskOptionToggle is available
        requires: ['safeAddEventListener', 'TaskOptionsVisibilityController'],
        provides: ['attachKeyboardTaskOptionToggle'],
        api: 'ui',
        after: ['taskUI']  // TaskOptionsVisibilityController comes from taskUI
    },

    uiEffects: {
        path: '../ui/uiEffects.js',
        phase: PHASES.THEME_VISUAL, // Must load before TASK_MANAGEMENT so triggerLogoBackground is available
        requires: [],
        // No optionalDeps. The flash's timer is the module's own (Dec 2026); the
        // getLogoTimeoutId/setLogoTimeoutId hooks it used before were removed
        // from here in April 2026 but kept as no-op defaults, so the timer was
        // never cleared and a quick second check cut the flash short.
        optionalDeps: [],
        provides: ['triggerLogoBackground', 'triggerLogoScan'],
        api: 'ui'
    },

    // Requests durable (non-evictable) origin storage. Dependency-free side-effect
    // module: its init() checks/requests persistence and arms a one-shot gesture
    // retry. provideInstance exposes the instance as StoragePersistence (depMappings):
    // Settings shows its protectionLevel(), backupReminder shortens its cadence by it.
    storagePersistence: {
        path: '../storage/storagePersistence.js',
        phase: PHASES.FEATURES,
        requires: [],
        optionalDeps: [],
        provideInstance: 'storagePersistence',
        api: 'storage'
    },

    taskSearch: {
        path: '../ui/taskSearch.js',
        phase: PHASES.UI_MANAGERS,
        // AppState: the Priority chip and sort read the level from state (utils/routineView.js)
        requires: ['appInit', 'AppState'],
        provides: ['initTaskSearch', 'updateSearchVisibility', 'resetSearch', 'reapplyActiveFilter'],
        api: 'ui',
        after: ['taskDOM']
    },

    quickActionsManager: {
        path: '../ui/quickActionsManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'showNotification', 'getModal'],
        optionalDeps: ['hideMainMenu', 'isDebug', 'recurringPanel', 'showStatsPanel', 'showTaskView', 'switchMiniCycle', 'shareCurrentRoutine'],
        provides: ['trackAction'],
        provideInstance: 'quickActionsManager',
        api: 'ui',
        after: ['menuManager', 'statsPanel']
    },

    titleScreen: {
        path: '../ui/titleScreen.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['AppState', 'safeAddEventListener'],
        // replayOnboarding: onboardingManager is Phase 2, earlier than this one.
        optionalDeps: ['showNotification', 'hideMainMenu', 'replayOnboarding'],
        // tipArchive is Phase 7 (FEATURES) — later than this module. Only reached
        // when the user clicks the rotating tip, so it is a lazy cross-phase dep.
        lazyRequires: ['openTipArchive'],
        provides: [],
        provideInstance: 'titleScreen',
        api: 'ui'
    },

    helpWindowManager: {
        path: '../ui/helpWindowManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState', 'safeAddEventListener', 'getModal'],
        optionalDeps: ['showNotification'],
        provides: [],
        provideInstance: 'helpWindowManager',
        api: 'ui'
    },

    focusTaskPanel: {
        path: '../ui/focusTaskPanel.js',
        phase: PHASES.UI_MANAGERS,
        // vocabThemeManager: the card's priority accent is the task's level under the active theme
        requires: ['appInit', 'AppState', 'vocabThemeManager'],
        // Completion-path companions — same trio the task-list tap uses
        optionalDeps: ['checkMiniCycle', 'enableUndoSystemOnFirstInteraction', 'safeAddEventListener'],
        provides: [],
        provideInstance: 'focusTaskPanel',
        api: 'ui',
        optional: true,
        // Deferred: focus-view-only panel (FOCUS_TASK_VIEW_PLAN). Loaded
        // on-demand when focus mode activates (Phase 2 wires
        // ensureModuleLoaded('focusTaskPanel')) — keeps it off the boot path.
        deferred: true,
        after: ['statsPanel']
    },

    gesturePanelManager: {
        path: '../ui/gesturePanelManager.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['safeAddEventListener', 'showNotification'],
        optionalDeps: ['isOverlayActive', 'isDraggingNotification', 'onNavigate', 'onShowStatsPanel', 'onShowTaskView'],
        provides: [],
        provideInstance: 'gesturePanelManager',
        api: 'ui',
        after: ['statsPanel']
    },

    taskCore: {
        path: '../task/taskCore.js',
        phase: PHASES.UI_MANAGERS,
        // vocabThemeManager is FORWARD-THROUGH → taskCRUD (the priority toggle
        // stores a level as the active theme's swatch).
        requires: ['appInit', 'AppState', 'showNotification', 'sanitizeInput', 'removeRecurringTasksFromCycle', 'vocabThemeManager'],
        // The tail of this list is FORWARD-THROUGH: taskCore does not call these, it
        // hands them to its taskCRUD / taskCompletion / taskCycleReset sub-modules
        // (taskCore.js, `resolvedDeps.…`), which are absent from this manifest by
        // design (facade pattern). Undeclared, they arrive null under ENFORCE_REQUIRES.
        //
        // The task-creation chain is the load-bearing part: validateAndSanitizeTaskInput
        // → loadTaskContext → createOrUpdateTaskData → createTaskDOMElements →
        // setupTaskInteractions → finalizeTaskCreation. Each is an early-return guard,
        // so a single missing link kills every add — and surfaces only as a 10s
        // waitForFunction timeout in the journeys, because a starved dep warns rather
        // than throwing and `pageerror` never fires.
        //
        // taskDOM provides most of them and taskCore is Phase 6 with `after: ['taskDOM']`,
        // so they are available by then — they simply were not routed. Note validate:di
        // could not see this gap: its facade detection knows `this.deps` / `_deps` /
        // `this.m.dependencies` / `this._rawDeps`, but taskCore reads a local
        // `resolvedDeps` alias 41 times.
        optionalDeps: ['AppGlobalState', 'showCompletionAnimation', 'showClearAnimation', 'handleTaskListMovement', 'logHistoryEvent', 'showMilestoneCelebrationOverlay', 'recordMultipleClearedTasks', 'triggerLogoScan', 'checkAchievements', 'startReminders', 'checkBackupReminderOnTaskClear', 'DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS', 'DEFAULT_TASK_OPTION_BUTTONS', 'animateProgressBarEmpty', 'animateProgressBarFill', 'checkCompleteAllButton', 'checkMiniCycle', 'checkOverdueTasks', 'enableDragAndDropOnTask', 'incrementCycleCount', 'isPerformingUndoRedo', 'isTouchDevice', 'recurringPanel', 'updateArrowsInDOM', 'updateMainMenuHeader', 'updateMoveArrowsVisibility', 'updateProgressBar', 'updateRecurringPanelButtonVisibility', 'updateStatsPanel', 'updateCompletedTasksCount', 'requestUIUpdate',
            'validateAndSanitizeTaskInput', 'loadTaskContext', 'createOrUpdateTaskData',
            'createTaskDOMElements', 'setupTaskInteractions', 'finalizeTaskCreation',
            'captureStateSnapshot', 'enableUndoSystemOnFirstInteraction', 'updateUndoRedoButtons',
            'refreshUIFromState', 'helpWindowManager', 'recurringCore',
            'showConfirmationModal', 'showPromptModal', 'updateRecurringInfoLink',
            // FORWARD-THROUGH → taskCompletion: the immediate respawn check after a
            // recurring task is completed. Undeclared until Dec 2026, so it was null
            // and the respawn waited for the watcher's next interval (a journey's
            // DI-access warning found it).
            'watchRecurringTasks'],
        provides: ['addTask', 'editTask', 'deleteTask', 'toggleTaskPriority', 'handleTaskCompletionChange', 'resetTasks', 'saveRoutineToState', 'handleCompleteAllTasks'],
        provideInstance: 'taskCore',
        api: 'task',
        after: ['taskDOM', 'cycleCompletion', 'recurringIntegration']
    },

    routineLoader: {
        path: '../routine/routineLoader.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['appInit', 'AppState'],
        optionalDeps: ['helpWindowManager', 'refreshThemeLabels', 'syncModeFromToggles', 'updateRecurringInfoLink', 'addTask', 'catchUpMissedRecurringTasks', 'checkCompleteAllButton', 'checkMiniCycle', 'completedTasksManager', 'createInitialSchemaData', 'startReminders', 'syncAllTasksWithMode', 'taskToAddTaskOptions', 'TaskRenderer', 'updateMainMenuHeader', 'updateProgressBar', 'updateSearchVisibility', 'updateStatsPanel', 'updateThemeColor'],
        provides: ['loadMiniCycle'],
        api: 'cycle',
        after: ['taskCore']
    },

    // "Check for Updates" (Settings + main menu). Owns the behaviour the inline
    // handler in miniCycle.html used to delegate to two window.* functions that
    // never existed (Sep 2026): SW update on the web, live-version compare with a
    // store hint in the Chrome / iOS / Android builds.
    updateCheck: {
        path: '../utils/updateCheck.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['showNotification', 'AppMeta', 'safeAddEventListener'],
        provides: ['checkForUpdates'],
        api: 'utils',
        optional: true
    },

    pullToRefresh: {
        path: '../ui/pullToRefresh.js',
        phase: PHASES.UI_MANAGERS,
        requires: ['showNotification'],
        optionalDeps: ['refreshUIFromState', 'loadMiniCycle', 'watchRecurringTasks', 'isModalOpen'],
        provides: ['pullToRefresh'],
        api: 'ui',
        optional: true
    },

    focusMode: {
        path: '../ui/focusMode.js',
        phase: PHASES.UI_MANAGERS,
        optionalDeps: ['showNotification', 'safeAddEventListener', 'AppState', 'clearAllTasks', 'deleteAllTasks', 'switchMiniCycle', 'createNewMiniCycle', 'ensureModuleLoaded', 'showTaskView', 'showFocusExitTip', 'vocabThemeManager'],
        provides: ['activateFocusMode'],
        provideInstance: 'focusMode',
        api: 'ui',
        optional: true
    },

    taskViewLayoutManager: {
        path: '../ui/taskViewLayoutManager.js',
        phase: PHASES.UI_MANAGERS,
        optionalDeps: ['AppState', 'appInit', 'enableUndoSystemOnFirstInteraction', 'showNotification'],
        provides: ['resetTaskViewLayout', 'refreshTaskViewLayout'],
        provideInstance: 'taskViewLayoutManager',
        api: 'ui',
        optional: true,
        after: ['focusMode', 'undoRedoManager']
    },

    // =========================================================================
    // PHASE 7: FEATURES - History, Achievements
    // =========================================================================
    historyManager: {
        path: '../features/historyManager.js',
        phase: PHASES.FEATURES,
        requires: ['appInit', 'AppState', 'showNotification'],
        optionalDeps: ['safeAddEventListener', 'showConfirmationModal', 'updateStatsPanel', 'updateHelpWindow', 'clearedTasksManager', 'addTask', 'showTaskView', 'showHistoryTourNotification', 'showClearedTasksTourNotification'],
        provides: ['logHistoryEvent', 'getHistory', 'clearHistory', 'openHistoryModal'],
        provideInstance: 'historyManager',
        api: 'features',
        after: ['statsPanel']
    },

    tipArchive: {
        path: '../features/tipArchive.js',
        phase: PHASES.FEATURES,
        requires: [],
        optionalDeps: ['showNotification', 'hideMainMenu'],
        provides: [],
        provideInstance: 'tipArchive',
        api: 'features'
    },

    clearedTasksManager: {
        path: '../features/clearedTasksManager.js',
        phase: PHASES.FEATURES,
        requires: ['appInit', 'AppState', 'showNotification'],
        optionalDeps: ['addTask', 'showConfirmationModal', 'showTaskView'],
        provides: ['recordClearedTask', 'getClearedTasks', 'clearClearedTasks', 'openClearedTasksModal'],
        provideInstance: 'clearedTasksManager',
        api: 'features',
        after: ['historyManager']
    },

    achievementsManager: {
        path: '../features/achievementsManager.js',
        phase: PHASES.FEATURES,
        requires: ['appInit', 'AppState', 'showNotification'],
        optionalDeps: ['unlockMiniGame', 'safeAddEventListener', 'vocabThemeManager', 'logHistoryEvent', 'showAchievementsTourNotification'],
        provides: ['checkAchievements', 'getAchievements', 'isAchievementUnlocked', 'openAchievementsModal', 'initBadgeTooltips', 'showBadgeDetail', 'hideBadgeDetail', 'updateBadges'],
        provideInstance: 'achievementsManager',
        api: 'features',
        after: ['clearedTasksManager', 'themeManager', 'gamesManager', 'vocabThemes']
    },

    uxRatings: {
        path: '../features/uxRatings.js',
        phase: PHASES.FEATURES,
        requires: ['appInit', 'AppState', 'safeAddEventListener'],
        // getModal: the feedback dialog is looked up through modalRegistry rather
        // than by id, so the registry stays the single definition of how it is
        // found. Optional — a leaf feature must not hard-require the registry.
        optionalDeps: ['AppMeta', 'getModal'],
        provides: [],
        provideInstance: 'uxRatings',
        api: 'features'
    },

    // Short sounds when a cycle resets and when To-Do clears (settings.soundEffects).
    // cycleCompletion plays them from its two animations through `playSound`;
    // the plugin host plays Task Timer's ding (and readies it, `prepareSound`).
    soundEffects: {
        path: '../features/soundEffects.js',
        phase: PHASES.FEATURES,
        requires: ['AppState'],
        provides: ['playSound', 'prepareSound'],
        api: 'features',
        optional: true
    },

    backupReminder: {
        path: '../features/backupReminder.js',
        phase: PHASES.FEATURES,
        requires: ['AppState', 'showConfirmationModal'],
        // StoragePersistence: reminders come every 7 days instead of 14 while the
        // browser may clear the data, with a Home Screen tip on iPhone / iPad.
        optionalDeps: ['showNotification', 'saveBackupFileAs', 'downloadBackupFile', 'StoragePersistence'],
        provides: ['checkBackupReminderOnBoot', 'checkBackupReminderOnCycleComplete', 'checkBackupReminderOnTaskClear'],
        api: 'features',
        optional: true,
        after: ['achievementsManager']
    },

    // =========================================================================
    // PHASE 8: TESTING & BACKUP
    // =========================================================================
    // backupManager must load FIRST so testingModal and testingModalIntegration can use it
    backupManager: {
        path: '../storage/backupManager.js',
        phase: PHASES.TESTING,
        requires: ['AppState'],
        provides: ['backupManager'],
        api: 'storage',
        optional: true,
        singleton: true
    },

    backupFolder: {
        path: '../storage/backupFolder.js',
        phase: PHASES.TESTING,
        requires: ['AppState'],
        provides: ['backupFolder'],
        api: 'storage',
        optional: true,
        singleton: true,
        after: ['backupManager']
    },

    testingModal: {
        path: '../testing/testing-modal.js',
        phase: PHASES.TESTING,
        requires: ['AppState', 'showNotification', 'notifications', 'safeAddEventListener', 'safeAddEventListenerById', 'safeLocalStorageGet', 'safeLocalStorageSet', 'safeJSONParse', 'safeJSONStringify', 'consoleCapture', 'backupManager', 'getModal'],
        // The IndexedDB restore clears undo before writing: per-routine snapshots
        // cannot undo a whole-document restore (same rule as the Settings restore).
        optionalDeps: ['clearAllUndoHistory'],
        provides: ['openStorageViewer', 'closeStorageViewer'],
        api: 'testing',
        optional: true,
        // Deferred: loaded on-demand when #open-testing-modal is clicked (stub in
        // uiBoot.setupDeferredFeatureTriggers). Dev/diagnostic UI most users never open.
        deferred: true,
        after: ['backupManager']  // backupManager (eager) loads first
    },

    testingModalIntegration: {
        path: '../testing/testing-modal-integration.js',
        phase: PHASES.TESTING,
        // Hermetic runner: embeds the suite from a separate origin, so no AppState/backup deps.
        requires: ['safeAddEventListenerById', 'showNotification'],
        provides: ['runAllAutomatedTests'],
        api: 'testing',
        optional: true,
        // Deferred: loaded alongside testingModal via the #open-testing-modal stub.
        deferred: true
    },

    pluginController: {
        path: '../other/pluginController.js',
        phase: PHASES.FEATURES,
        requires: ['appInit', 'AppState', 'ensureModuleLoaded', 'renderTaskList'],
        provides: [],
        provideInstance: 'pluginController',
        api: 'plugins',
        // The always-loaded half of the plugin feature: reads the catalog
        // (other/pluginCatalog.js) and the stored choices, and loads the two
        // deferred modules below only when a plugin is turned on. With no
        // plugin requested its whole boot cost is one read of state.plugins.
        // optional: a failure here must cost the plugins section, not the boot.
        optional: true
    },

    // Main menu → Rewards & Extras → Plugins: the same plugin choices as
    // Customize Task Buttons' Plugins section, as a window of its own
    // (ui/pluginsWindow.js; shared logic in ui/pluginActions.js).
    pluginsWindow: {
        path: '../ui/pluginsWindow.js',
        phase: PHASES.FEATURES,
        requires: ['AppState', 'showNotification', 'safeAddEventListener'],
        // openSettingsModal / preferencesManager: a card's Settings and Layout
        // buttons open the place its plugin's switches are (PLUGIN_SETTING_PLACES).
        optionalDeps: ['pluginController', 'preferencesManager', 'openSettingsModal', 'hideMainMenu'],
        provides: [],
        provideInstance: 'pluginsWindow',
        api: 'ui',
        after: ['pluginController', 'preferencesManager', 'menuManager'],
        // optional: a failure here must cost the menu item, not the boot.
        optional: true
    },

    // Offers a plugin once, a moment after launch, to a returning user who
    // has not added it (ui/pluginAnnouncement.js): the plugin's introduction
    // with Add and Not now. Which plugins: catalog entries with `announce`.
    pluginAnnouncement: {
        path: '../ui/pluginAnnouncement.js',
        phase: PHASES.FEATURES,
        requires: ['AppState', 'showNotification'],
        optionalDeps: ['appInit', 'pluginController', 'isModalOpen'],
        provides: [],
        provideInstance: 'pluginAnnouncement',
        api: 'ui',
        after: ['pluginController'],
        // optional: a failure here must cost the announcement, not the boot.
        optional: true
    },

    taskTimerPlugin: {
        path: '../other/taskTimerPlugin.js',
        phase: PHASES.TESTING,
        provides: [],
        api: 'plugins',
        optional: true,
        // Deferred: the Task Timer catalog plugin (pluginCatalog.js). Loaded by
        // pluginController when the user adds it, or at boot when they already
        // have; never for anyone else. No deps on purpose: a plugin reaches the
        // app only through the host PluginManager hands it. Its rules live in
        // other/taskTimerModel.js, a static import of this module only.
        deferred: true
    },

    sampleButtonPlugin: {
        path: '../other/sampleButtonPlugin.js',
        phase: PHASES.TESTING,
        provides: [],
        api: 'plugins',
        optional: true,
        // Deferred: a catalog plugin (dev-only — pluginCatalog.js). Loaded by
        // pluginController when the user adds it; never at boot. It declares
        // no deps on purpose: a plugin reaches the app only through the host
        // object the plugin system hands it.
        deferred: true
    },

    basicPluginSystem: {
        path: '../other/basicPluginSystem.js',
        phase: PHASES.TESTING,
        requires: ['appInit', 'AppState', 'showNotification'],
        optionalDeps: ['AppGlobalState', 'showConfirmationModal', 'showChoiceModal', 'openHistoryModal', 'openSettingsModal', 'openRemindersModal', 'playSound', 'prepareSound'],
        provides: ['pluginManager'],
        api: 'plugins',
        optional: true,
        // Deferred: nothing loads it at boot, so an install with no plugin
        // enabled never parses it (zero behavior change). Enabling a plugin
        // loads it via ensureModuleLoaded('basicPluginSystem'). No core module
        // calls into it: the plugin host derives lifecycle events from
        // AppState changes (pluginEvents.js) while a plugin is enabled.
        deferred: true
    }
};

// ============================================================================
// DEPENDENCY RESOLUTION CONSTANTS
// ============================================================================
// These are the single source of truth - moduleLoader.js imports them from here
// via the versioned dynamic import to avoid cache mismatches.

/**
 * Core dependencies provided by coreBoot (not by manifest modules).
 * These are always available before any manifest modules load.
 * Used to:
 * - Exclude from circular dependency detection
 * - Exclude from effective after computation
 */
export const CORE_DEPS = new Set([
    'AppState',
    'AppGlobalState',  // Injected via coreResult in moduleLoader (not depMappings)
    'appInit',
    'GlobalUtils',
    'FeatureFlags',
    'AppMeta',
    'DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS',  // Constant from coreBoot (deps.core); also a depMappings key
    'autoSave',
    'sanitizeInput',
    'generateId',
    'generateHashId',
    'escapeHtml',
    'safeAddEventListener',
    'safeAddEventListenerById',
    'safeLocalStorageGet',
    'safeLocalStorageSet',
    'safeJSONParse',
    'safeJSONStringify',
    // DOM helpers — always available, framework-level (direct document calls in depMappings)
    'getElementById',
    'querySelector',
    'querySelectorAll',
    'getBody',
    'getRootElement',
    'getActiveElement',
    'getTaskList',
    'getProgressBar',
]);

/**
 * Alias map for depMappings entries that don't match provides names.
 * Key: alias name used in `requires`
 * Value: canonical name from `provides`
 *
 * IMPORTANT: Only add TRUE aliases here - where the alias and canonical name
 * refer to the exact same functionality. Do NOT add entries where two names
 * are distinct APIs that happen to be provided by the same module.
 */
export const ALIAS_MAP = new Map([
    // Cycle/mode aliases (true alias - same function, different name)
    ['initializeModeSelector', 'setupModeSelector'],   // modeManager provides setupModeSelector

    // renderTaskList is a depMappings wrapper that calls refreshTaskListUI
    // This is a true alias - same underlying function
    ['renderTaskList', 'refreshTaskListUI'],

    // NOTE: renderTasks is NOT an alias of refreshTaskListUI - they are distinct APIs.
    // renderTasks is accessed via deps.task?.renderTasks and is not in any provides.
    // Do NOT add ['renderTasks', 'refreshTaskListUI'] here.
]);

/**
 * Resolve an API name to its canonical provides name
 * @param {string} apiName - The name from requires (may be alias)
 * @returns {string} - Canonical name from provides
 */
export function resolveAlias(apiName) {
    return ALIAS_MAP.get(apiName) || apiName;
}

// ============================================================================
// LOAD ORDER UTILITIES
// ============================================================================

/**
 * Perform topological sort on modules based on effective dependencies.
 * Uses computeEffectiveAfterConstraints() to include derived `after` from `requires`.
 * @returns {string[]} Module names in load order
 */
export function getLoadOrder() {
    // Ensure effective after is computed
    const effectiveAfter = computeEffectiveAfterConstraints();

    const visited = new Set();
    const result = [];
    const visiting = new Set(); // For cycle detection

    function visit(name) {
        if (visited.has(name)) return;
        if (visiting.has(name)) {
            console.warn(`⚠️ Circular dependency detected involving: ${name}`);
            return;
        }

        const manifest = MODULE_MANIFESTS[name];
        if (!manifest) return;

        visiting.add(name);

        // Visit dependencies first (using effective after, not just explicit)
        const deps = effectiveAfter.get(name) || new Set();
        for (const dep of deps) {
            visit(dep);
        }

        visiting.delete(name);
        visited.add(name);
        result.push(name);
    }

    // Sort by phase first, then by dependencies
    const modulesByPhase = Object.entries(MODULE_MANIFESTS)
        .sort((a, b) => a[1].phase - b[1].phase);

    for (const [name] of modulesByPhase) {
        visit(name);
    }

    return result;
}

// ============================================================================
// EFFECTIVE AFTER COMPUTATION
// ============================================================================

/** Cached effective after constraints (computed once on first use) */
let _effectiveAfter = null;
let _providerMap = null;

/**
 * Build a map of API name → module name from provides/provideInstance
 * @returns {Map<string, string>}
 */
function buildProviderMap() {
    if (_providerMap) return _providerMap;

    _providerMap = new Map();
    for (const [moduleName, manifest] of Object.entries(MODULE_MANIFESTS)) {
        for (const api of manifest.provides || []) {
            _providerMap.set(api, moduleName);
        }
        if (manifest.provideInstance) {
            _providerMap.set(manifest.provideInstance, moduleName);
        }
    }
    return _providerMap;
}

/**
 * Compute effective 'after' constraints by analyzing requires → provides relationships.
 * This makes `requires` actually affect load order within a phase.
 *
 * @returns {Map<string, Set<string>>} Map of module name → Set of modules it must load after
 */
export function computeEffectiveAfterConstraints() {
    if (_effectiveAfter) return _effectiveAfter;

    _effectiveAfter = new Map();
    const providerMap = buildProviderMap();

    for (const [moduleName, manifest] of Object.entries(MODULE_MANIFESTS)) {
        // Start with explicit 'after' constraints
        const afterSet = new Set(manifest.after || []);

        // Add constraints derived from 'requires'
        for (const req of manifest.requires || []) {
            // Skip core deps (always available from coreBoot)
            if (CORE_DEPS.has(req)) continue;

            // Skip lazyRequires (intentionally cross-phase, loaded lazily)
            if (manifest.lazyRequires?.includes(req)) continue;

            // Resolve alias to canonical name
            const canonical = resolveAlias(req);
            const provider = providerMap.get(canonical);

            if (provider && provider !== moduleName) {
                // Only add same-phase constraints
                // Cross-phase deps are handled by phase ordering
                const providerPhase = MODULE_MANIFESTS[provider]?.phase;
                const myPhase = manifest.phase;

                if (providerPhase === myPhase) {
                    afterSet.add(provider);
                }
            }
        }

        _effectiveAfter.set(moduleName, afterSet);
    }

    return _effectiveAfter;
}

/**
 * Topological sort of modules within a phase using effective after constraints
 * @param {Array<[string, Object]>} modules - Module entries to sort
 * @param {Map<string, Set<string>>} effectiveAfter - Computed after constraints
 * @returns {Array<[string, Object]>} Sorted modules
 */
function topologicalSortWithinPhase(modules, effectiveAfter) {
    const moduleMap = new Map(modules);
    const moduleNames = new Set(modules.map(([name]) => name));
    const sorted = [];
    const visited = new Set();
    const visiting = new Set(); // For cycle detection

    function visit(name) {
        if (visited.has(name)) return;
        if (visiting.has(name)) {
            console.error(`🔄 Circular dependency detected within phase: ${name}`);
            return; // Break cycle
        }

        visiting.add(name);

        // Visit dependencies first (only those in this phase)
        const deps = effectiveAfter.get(name) || new Set();
        for (const dep of deps) {
            if (moduleNames.has(dep)) {
                visit(dep);
            }
        }

        visiting.delete(name);
        visited.add(name);
        sorted.push([name, moduleMap.get(name)]);
    }

    for (const [name] of modules) {
        visit(name);
    }

    return sorted;
}

/**
 * Get all modules for a specific phase, sorted by effective dependencies.
 * This now respects both explicit 'after' AND derived constraints from 'requires'.
 *
 * @param {number} phase - Phase number
 * @returns {Array<[string, ModuleManifest]>} Module name and manifest pairs
 */
export function getModulesByPhase(phase) {
    const modules = Object.entries(MODULE_MANIFESTS)
        .filter(([_, manifest]) => manifest.phase === phase);

    // Compute effective after constraints (cached after first call)
    const effectiveAfter = computeEffectiveAfterConstraints();

    // Use topological sort for correct ordering
    return topologicalSortWithinPhase(modules, effectiveAfter);
}

/**
 * Get all modules that provide a specific API
 * @param {string} apiName - API name (state, task, cycle, ui, etc.)
 * @returns {Array<[string, ModuleManifest]>}
 */
export function getModulesForApi(apiName) {
    return Object.entries(MODULE_MANIFESTS)
        .filter(([_, manifest]) => manifest.api === apiName);
}

/**
 * Validate cross-phase dependencies.
 * Warns if a module requires an API from a later phase without declaring it in lazyRequires.
 *
 * @returns {{ valid: boolean, warnings: string[] }}
 */
export function validateCrossPhaseDeps() {
    const warnings = [];
    const providerMap = buildProviderMap();

    for (const [moduleName, manifest] of Object.entries(MODULE_MANIFESTS)) {
        const myPhase = manifest.phase;

        for (const req of manifest.requires || []) {
            // Skip core deps
            if (CORE_DEPS.has(req)) continue;

            // Resolve alias
            const canonical = resolveAlias(req);
            const provider = providerMap.get(canonical);

            if (!provider) continue; // Unknown provider, handled elsewhere

            const providerPhase = MODULE_MANIFESTS[provider]?.phase;

            // Check for forward cross-phase reference (requires something from a later phase)
            if (providerPhase && providerPhase > myPhase) {
                if (!manifest.lazyRequires?.includes(req)) {
                    warnings.push(
                        `${moduleName} (Phase ${myPhase}) requires '${req}' from ${provider} (Phase ${providerPhase}) ` +
                        `but '${req}' is not in lazyRequires. This dep must be lazy-only or move to lazyRequires.`
                    );
                }
            }
        }
    }

    if (warnings.length > 0) {
        console.warn('⚠️ Cross-phase dependency warnings:');
        warnings.forEach(w => console.warn(`   ${w}`));
    }

    return {
        valid: warnings.length === 0,
        warnings
    };
}

/**
 * Validate that all dependencies exist
 * @returns {Object} { valid: boolean, errors: string[] }
 */
export function validateManifests() {
    const errors = [];
    const moduleNames = new Set(Object.keys(MODULE_MANIFESTS));

    for (const [name, manifest] of Object.entries(MODULE_MANIFESTS)) {
        // Check 'after' references exist
        if (manifest.after) {
            for (const dep of manifest.after) {
                if (!moduleNames.has(dep)) {
                    errors.push(`${name}: 'after' references unknown module '${dep}'`);
                }
            }
        }

        // Check 'before' references exist
        if (manifest.before) {
            for (const dep of manifest.before) {
                if (!moduleNames.has(dep)) {
                    errors.push(`${name}: 'before' references unknown module '${dep}'`);
                }
            }
        }
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

/**
 * Get dependency graph for visualization
 * @returns {Object} { nodes: string[], edges: [string, string][] }
 */
export function getDependencyGraph() {
    const nodes = Object.keys(MODULE_MANIFESTS);
    const edges = [];

    for (const [name, manifest] of Object.entries(MODULE_MANIFESTS)) {
        if (manifest.after) {
            for (const dep of manifest.after) {
                edges.push([dep, name]); // dep -> name (dep must load before name)
            }
        }
    }

    return { nodes, edges };
}

/**
 * Print load order for debugging
 */
export function printLoadOrder() {
    const order = getLoadOrder();
    order.forEach((name, i) => {
        const manifest = MODULE_MANIFESTS[name];
    });
}
