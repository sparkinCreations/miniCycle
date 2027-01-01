/**
 * ============================================================================
 * featureBoot.js - Feature Module DI Wiring Hub
 * ============================================================================
 * Location: modules/boot/featureBoot.js
 *
 * This is the DI WIRING HUB for miniCycle. All feature module loading and
 * dependency injection happens here. Zero window.* globals - modules
 * communicate via deps container and appContext.js.
 *
 * RESPONSIBILITIES:
 * - Load all feature modules via moduleLoader.js with declarative manifests
 * - Initialize module instances with proper dependency injection
 * - Register APIs in appContext.js for cross-module access
 * - Populate deps container for boot-time communication
 *
 * ARCHITECTURE (Dec 2025):
 * - orchestrator.js is a pure sequence controller (no DI writes)
 * - featureBoot.js is the DI wiring hub (this file)
 * - uiBoot.js handles all UI setup via initUIBoot()
 * - moduleLoader.js handles declarative module loading via manifests
 *
 * IMPORT RULES:
 * - This file imports from coreBoot.js
 * - This file must NOT import from uiBoot.js
 *
 * @module featureBoot
 * @version 3.0.0
 */

const HTML_EVENT_BRIDGE_KEY = '__miniCycleHtmlEventBridge';
const HTML_EVENT_LISTENERS_READY = 'featureBootHtmlListenersReady';

/**
 * Store boot-time HTML event bridges on the live document so retries can reuse
 * one listener set while refreshing the callable targets on each boot attempt.
 *
 * @returns {Object}
 */
function getHtmlEventBridge() {
  if (!Object.prototype.hasOwnProperty.call(document, HTML_EVENT_BRIDGE_KEY)) {
    Object.defineProperty(document, HTML_EVENT_BRIDGE_KEY, {
      value: {},
      configurable: true
    });
  }

  return document[HTML_EVENT_BRIDGE_KEY];
}

/**
 * Refresh the live bridge with the latest booted module functions.
 *
 * @param {Object} deps - Dependency container from boot
 */
function syncHtmlEventBridge(deps) {
  const bridge = getHtmlEventBridge();
  bridge.showNotification = (message, type, duration, options) =>
    deps.utils.showNotification?.(message, type, duration, options);
  bridge.showConfirmationModal = (options) =>
    deps.utils.showConfirmationModal?.(options);
  bridge.showStatsPanel = () => deps.ui.showStatsPanel?.();
  bridge.showHelpNotice = (kind) => deps.ui?.helpWindowManager?.showNotice?.(kind);
  bridge.closeStorageViewer = () => deps.testing?.closeStorageViewer?.();
}

/**
 * Register the HTML/service-worker bridge listeners once per document.
 * The handlers read from the mutable bridge so retries update behavior without
 * stacking duplicate listeners.
 *
 * @param {string} closeStorageViewerButtonId - Storage viewer close button ID
 */
function ensureHtmlEventListeners(closeStorageViewerButtonId) {
  const root = document.documentElement;
  if (root.dataset[HTML_EVENT_LISTENERS_READY] === 'true') {
    return;
  }

  const bridge = getHtmlEventBridge();

  document.addEventListener('app:showNotification', (e) => {
    const { message, type, duration, replay } = e.detail || {};
    // replay: false — boot-sw.js's "the app will refresh" notices are about the
    // reload itself, so they must not come back after it.
    bridge.showNotification?.(message, type, duration, replay === false ? { replay: false } : undefined);
  });

  document.addEventListener('app:showConfirmationModal', (e) => {
    bridge.showConfirmationModal?.(e.detail);
  });

  document.addEventListener('app:helpNotice', (e) => {
    bridge.showHelpNotice?.(e.detail?.kind);
  });

  document.addEventListener('app:showStatsPanel', () => {
    bridge.showStatsPanel?.();
  });

  document.addEventListener('app:closeStorageViewer', () => {
    bridge.closeStorageViewer?.();
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest(`#${closeStorageViewerButtonId}`)) {
      document.dispatchEvent(new CustomEvent('app:closeStorageViewer'));
    }
  });

  root.dataset[HTML_EVENT_LISTENERS_READY] = 'true';
}

/**
 * Boot early dependencies needed before AppState initialization
 * This loads only notifications (and its prerequisites) so showNotification
 * is available for initAppState and early error messages.
 *
 * @param {Object} deps - Dependency container from main script
 * @param {Object} coreResult - Results from coreBoot.js initCoreBoot()
 * @returns {Object} { showNotification, notifications }
 */
export async function bootEarlyDeps(deps, coreResult) {
  const { GlobalUtils, appInit, AppGlobalState, withV } = coreResult;

  // ========== Error Handler (needed for notifications error handling) ==========
  try {
    const errorHandlerMod = await import(withV('../utils/errorHandler.js'));
    deps.utils.setErrorHandlerDependencies = errorHandlerMod.setErrorHandlerDependencies;
  } catch (error) {
    console.error('❌ Failed to load ErrorHandler:', error);
  }

  // ========== Console Capture (needed for diagnostics) ==========
  try {
    const consoleCaptureMod = await import(withV('../utils/consoleCapture.js'));
    deps.utils.consoleCapture = consoleCaptureMod.consoleCapture;
  } catch (error) {
    console.error('❌ Failed to load ConsoleCapture:', error);
  }

  // ========== Notifications ==========
  let showNotification = null;
  let notifications = null;

  try {
    const notificationsMod = await import(withV('../utils/notifications.js'));

    notificationsMod.setNotificationsDependencies({
      AppState: null, // Set later after AppState is created
      appInit: appInit,
      generateHashId: (...args) => deps.utils.generateHashId?.(...args),
      GlobalUtils: GlobalUtils,
      escapeHtml: (...args) => deps.utils.escapeHtml?.(...args),
      safeAddEventListener: GlobalUtils.safeAddEventListener,
      // Settings (settingsManager, api 'ui') loads later in this phase; it is
      // read when a notice that came back after a reload has its button pressed.
      openSettingsModal: (options) => deps.ui?.openSettingsModal?.(options),
      openRemindersModal: () => deps.features?.reminderManager?.openRemindersModal?.()
    });

    notifications = new notificationsMod.MiniCycleNotifications();
    // What a reload cut off comes back once the app is up (it waits for that).
    notifications.replayInterruptedNotices();

    // Store in deps container
    deps.utils.notifications = notifications;
    deps.utils.showNotification = (message, type, duration, options) => notifications.show(message, type, duration, options);
    deps.utils.showNotificationWithTip = (content, type, duration, tipId, options) => notifications.showWithTip(content, type, duration, tipId, options);
    deps.utils.showApplyConfirmation = (targetElement) => notifications.showApplyConfirmation(targetElement);
    deps.utils.showConfirmationModal = (options) => notifications.showConfirmationModal(options);
    deps.utils.showChoiceModal = (options) => notifications.showChoiceModal(options);
    deps.utils.showPromptModal = (options) => notifications.showPromptModal(options);
    deps.utils.setupNotificationDragging = (container) => notifications.setupNotificationDragging(container);
    deps.utils.resetNotificationPosition = () => notifications.resetPosition();
    deps.utils.setNotificationsDependencies = notificationsMod.setNotificationsDependencies;

    showNotification = deps.utils.showNotification;
    deps.earlyDeps = { notificationsMod, notifications }; // Store for bootFeatures to skip

    // Show deferred cache notification if needed
    if (AppGlobalState.pendingCacheNotification) {
      // labelResolver is imported BARE on purpose — every static importer
      // (notifications.js included) resolves it without ?v=, so this joins
      // the same shared instance instead of creating a versioned split.
      const [{ getLabel }, { UI_TIMEOUTS }] = await Promise.all([
        import('../labels/labelResolver.js'),
        import(withV('../core/constants.js'))
      ]);
      notifications.show(getLabel('boot.appUpdated'), 'info', UI_TIMEOUTS.NOTIFICATION_SLOW);
      AppGlobalState.pendingCacheNotification = false;
    }
  } catch (error) {
    console.error('❌ Failed to load Notifications:', error);
  }

  // ========== Wire ErrorHandler (needs showNotification) ==========
  if (deps.utils.setErrorHandlerDependencies) {
    deps.utils.setErrorHandlerDependencies({
      showNotification: deps.utils.showNotification
    });
  }

  // ========== Wire GlobalUtils (needs showNotification) ==========
  if (deps.utils.setGlobalUtilsDependencies) {
    deps.utils.setGlobalUtilsDependencies({
      showNotification: deps.utils.showNotification
    });
  }

  // ========== Register showNotification with appContext ==========
  // ✅ Use version param for cache-busting (like appInit pattern)
  const { setContextValue } = await import(withV('../core/appContext.js'));
  setContextValue('showNotification', deps.utils.showNotification);

  return { showNotification, notifications };
}

/**
 * Boot all feature modules using moduleLoader.js with declarative manifests
 *
 * @param {Object} deps - Dependency container from main script
 * @param {Object} coreResult - Results from coreBoot.js initCoreBoot()
 * @returns {Object} Initialized feature module references
 */
export async function bootFeatures(deps, coreResult) {
  const { GlobalUtils, appInit, withV } = coreResult;

  // Import moduleLoader (which re-exports moduleManifests to avoid duplicate loading)
  const [
    { loadAllModules, loadPhase, PHASES, MODULE_MANIFESTS, getLoadOrder, ensureModuleLoaded },
    appContextMod,
    { DOM_IDS }
  ] = await Promise.all([
    import(withV('./moduleLoader.js')),
    import(withV('../core/appContext.js')),
    import(withV('../core/constants.js'))
  ]);

  // Container for initialized modules
  const features = {
    managers: {},
    modules: {},
    apis: {}
  };

  try {
    // Log load order for debugging
    const loadOrder = getLoadOrder();

    // Expose the on-demand loader (from THIS versioned moduleLoader instance) so
    // later phases (uiBoot) can lazy-load deferred modules. Must come from the
    // versioned import — a static import would be a separate instance with no
    // captured boot context.
    //
    // Wired BEFORE loadAllModules: modules that restore persisted state during
    // their own init may need it MID-Phase-2 (e.g. focusMode restoring a saved
    // focus session calls ensureModuleLoaded('focusTaskPanel')). loadAllModules
    // captures the boot context (_bootDeps) as its first step, so the loader is
    // fully functional by the time any module init runs; anything earlier hits
    // its own "called before boot captured context" guard.
    deps.core.ensureModuleLoaded = ensureModuleLoaded;

    // Load all modules using moduleLoader
    const result = await loadAllModules(deps, coreResult);

    // Copy loaded modules to features container
    for (const [name, mod] of result.modules) {
      features.modules[name] = mod;
    }
    for (const [name, instance] of result.instances) {
      features.managers[name] = instance;
    }
    features.apis = result.apis;

    // Register grouped APIs with appContext
    registerGroupedApisFromLoader(deps, appContextMod, coreResult);

    // =========================================================================
    // INITIALISE VOCABULARY THEME SYSTEM
    // =========================================================================
    if (deps.features?.vocabThemeManager) {
      deps.features.vocabThemeManager.init();
    }

    // =========================================================================
    // INJECT RECURRING FUNCTIONS INTO NOTIFICATIONS
    // =========================================================================
    // Notifications was loaded early (pre-recurring), now inject recurring functions
    if (deps.utils?.setNotificationsDependencies && deps.recurring?.panel) {
      deps.utils.setNotificationsDependencies({
        openRecurringSettingsPanelForTask: (taskId) => deps.recurring?.panel?.openRecurringSettingsPanelForTask?.(taskId),
        updateRecurringPanel: () => deps.recurring?.panel?.updateRecurringPanel?.(),
        applyRecurringToTask: (...args) => deps.recurring?.core?.applyRecurringToTask?.(...args)
      });
    }

    // =========================================================================
    // HTML EVENT LISTENERS (zero window.* globals)
    // =========================================================================
    // These listeners allow HTML inline scripts (like service worker update UI)
    // to communicate with the app via CustomEvents instead of window.* globals.

    syncHtmlEventBridge(deps);
    ensureHtmlEventListeners(DOM_IDS.CLOSE_STORAGE_VIEWER_BTN);

    // =========================================================================
    // LOAD TASK SEARCH MODULE
    // =========================================================================
    let taskSearchMod = null;
    try {
      taskSearchMod = await import(withV('../ui/taskSearch.js'));
      deps.ui.initTaskSearch = taskSearchMod.initTaskSearch;
      deps.ui.updateSearchVisibility = taskSearchMod.updateSearchVisibility;
      deps.ui.resetSearch = taskSearchMod.resetSearch;
      deps.ui.reapplyActiveFilter = taskSearchMod.reapplyActiveFilter;

      // Inject into TaskRenderer for visibility updates on render
      if (deps.task?.taskDOMManager?.renderer?.injectDependency) {
        deps.task.taskDOMManager.renderer.injectDependency('updateSearchVisibility', taskSearchMod.updateSearchVisibility);
        deps.task.taskDOMManager.renderer.injectDependency('reapplyActiveFilter', taskSearchMod.reapplyActiveFilter);
      }

      // Also inject into routineLoader for boot-time rendering
      if (features.modules.routineLoader?.setRoutineLoaderDependencies) {
        features.modules.routineLoader.setRoutineLoaderDependencies({
          updateSearchVisibility: taskSearchMod.updateSearchVisibility,
          completedTasksManager: deps.ui?.completedTasksManager
        });
      }
    } catch (err) {
      console.warn('⚠️ TaskSearch module failed to load:', err);
    }

    // =========================================================================
    // WIRE TASK CRUD
    // =========================================================================
    // Deliberately OUTSIDE the taskSearch try/catch: a taskSearch import
    // failure must not silently strip notifications/history-logging/reminders
    // from task CRUD. Search deps are optional (undefined when search failed).
    try {
      const { setTaskCRUDDependencies, initTaskCRUD } = await import(withV('../task/taskCRUD.js'));
      await initTaskCRUD(); // Load utilities with version cache-busting
      setTaskCRUDDependencies({
        updateSearchVisibility: taskSearchMod?.updateSearchVisibility,
        getTaskCount: taskSearchMod?.getTaskCount,
        reapplyActiveFilter: taskSearchMod?.reapplyActiveFilter,
        startReminders: deps.features?.startReminders,
        notifications: deps.utils?.notifications,
        logHistoryEvent: (...args) => deps.features?.historyManager?.logEvent?.(...args)
      });
    } catch (err) {
      console.error('❌ taskCRUD wiring failed:', err);
    }

    // =========================================================================
    // VALIDATE CRITICAL DI WIRING
    // =========================================================================
    validateCriticalDIWiring(deps);

    return features;

  } catch (error) {
    console.error('❌ bootFeatures failed:', error);
    throw error;
  }
}

/**
 * Get the deps container structure for initialization
 */
export function createDepsContainer() {
  return {
    utils: {},
    labels: {},
    features: {},
    ui: {},
    core: {},
    task: {},
    cycle: {},
    recurring: {},
    progress: {},
    storage: {},
    testing: {},
    plugins: {}
  };
}

/**
 * Register grouped APIs from moduleLoader results
 */
function registerGroupedApisFromLoader(deps, appContextMod, coreResult) {
  const { GlobalUtils } = coreResult;

  // State API
  const stateApiObj = {
    AppState: deps.core?.AppState,
    AppGlobalState: deps.core?.AppGlobalState,
    AppMeta: deps.core?.AppMeta,
    // loadMiniCycleData was dropped from this API (STATE_TRUTH_MIGRATION #25): no
    // reader used it, and new code reads AppState directly.
    autoSave: deps.core?.autoSave
  };
  appContextMod.setContextValue('stateApi', stateApiObj);
  appContextMod.registerApi('state', stateApiObj);

  // Task API
  const taskApiObj = {
    add: deps.task?.addTask,
    delete: deps.task?.deleteTask,
    handleCompletionChange: deps.task?.handleTaskCompletionChange,
    handleCompleteAll: deps.task?.handleCompleteAllTasks,
    loadContext: deps.task?.loadTaskContext,
    createDOM: deps.task?.createTaskDOMElements,
    updateMoveArrows: deps.task?.updateMoveArrowsVisibility,
    refresh: deps.task?.refreshTaskListUI,
    checkCompleteAllButton: deps.ui?.checkCompleteAllButton
  };
  appContextMod.setContextValue('taskApi', taskApiObj);
  appContextMod.registerApi('task', taskApiObj);

  // Cycle API
  const cycleApiObj = {
    load: deps.cycle?.loadMiniCycle,
    create: deps.cycle?.showCycleCreationModal,
    switch: deps.cycle?.switchMiniCycle,
    stepRecent: deps.cycle?.stepRecentRoutine,   // Alt+Shift+[ / ] (uiBoot.handleAppShortcut)
    rename: deps.cycle?.renameMiniCycle,
    delete: deps.cycle?.deleteMiniCycle,
    check: deps.progress?.checkMiniCycle,
    updateProgress: deps.progress?.updateProgressBar,
    incrementCount: deps.progress?.incrementCycleCount,
    initializeModeSelector: deps.cycle?.setupModeSelector,
    modeManager: deps.cycle?.modeManager,
    syncModeFromToggles: deps.cycle?.syncModeFromToggles
  };
  appContextMod.setContextValue('cycleApi', cycleApiObj);
  appContextMod.registerApi('cycle', cycleApiObj);

  // UI API
  const uiApiObj = {
    showNotification: deps.utils?.showNotification,
    showConfirmationModal: deps.utils?.showConfirmationModal,
    showPromptModal: deps.utils?.showPromptModal,
    hideMainMenu: deps.ui?.hideMainMenu,
    updateMainMenuHeader: deps.ui?.updateMainMenuHeader,
    closeAllModals: deps.ui?.closeAllModals,
    resetNotificationPosition: deps.utils?.resetNotificationPosition,
    resetTaskViewLayout: deps.ui?.resetTaskViewLayout,
    syncCurrentSettingsToStorage: deps.ui?.syncCurrentSettingsToStorage,
    // Additional UI functions
    onboardingManager: deps.ui?.onboardingManager,
    // From deps.utils: the deviceDetection manifest is api: 'utils'. Read from
    // deps.ui (until Nov 2026) it was always undefined, so uiBoot's boot-time
    // device check never ran.
    deviceDetectionManager: deps.utils?.deviceDetectionManager,
    updateDueDateVisibility: deps.features?.updateDueDateVisibility,
    organizeCompletedTasks: deps.features?.organizeCompletedTasks,
    updateThemeColor: deps.features?.updateThemeColor,
    trackAction: deps.ui?.trackAction,
    getModal: deps.ui?.getModal,
    titleScreen: deps.ui?.titleScreen,
    initCompletedTasksSection: () => deps.ui?.completedTasksManager?.init?.(),
    showMenuTourNotification: deps.ui?.showMenuTourNotification,
    // Forwarded explicitly. This object is an allow-list, so a method the
    // manifest DOES deliver on deps.ui is still dropped unless it is named
    // here — and nothing warns, because the manifest side succeeded. uiBoot's
    // menu-open handler calls this to re-collapse sections on every open.
    applyMenuSectionOpenState: deps.ui?.applyMenuSectionOpenState,
    // Lazy wrappers (call-time resolve) so the menu's "Enable Tour Prompts →
    // Start Tour" action reaches guidedTourManager regardless of boot order.
    startGuidedTour: (...args) => deps.ui?.startGuidedTour?.(...args),
    enableTourPrompts: (...args) => deps.ui?.enableTourPrompts?.(...args)
  };
  appContextMod.setContextValue('uiApi', uiApiObj);
  appContextMod.registerApi('ui', uiApiObj);

  // Undo API
  const undoApiObj = {
    capture: deps.ui?.captureStateSnapshot,
    undo: deps.ui?.performStateBasedUndo,
    redo: deps.ui?.performStateBasedRedo,
    updateButtons: deps.ui?.updateUndoRedoButtons,
    enableOnFirstInteraction: deps.ui?.enableUndoSystemOnFirstInteraction
  };
  appContextMod.setContextValue('undoApi', undoApiObj);
  appContextMod.registerApi('undo', undoApiObj);

  // Reminder API
  const reminderApiObj = {
    manager: deps.features?.reminderManager,
    start: deps.features?.startReminders,
    stop: deps.features?.stopReminders,
    updateButtons: deps.features?.updateReminderButtons,
    loadSettings: deps.features?.loadRemindersSettings,
    checkOverdue: deps.features?.checkOverdueTasks
  };
  appContextMod.setContextValue('reminderApi', reminderApiObj);
  appContextMod.registerApi('reminder', reminderApiObj);

  // Recurring API
  const recurringApiObj = {
    panel: deps.recurring?.panel,
    core: deps.recurring?.core,
    openSettingsForTask: (taskId) => deps.recurring?.panel?.openRecurringSettingsPanelForTask?.(taskId)
  };
  appContextMod.setContextValue('recurringApi', recurringApiObj);
  appContextMod.registerApi('recurring', recurringApiObj);

  // Utils API
  const utilsApiObj = {
    GlobalUtils: GlobalUtils,
    DataValidator: deps.utils?.DataValidator,
    sanitizeInput: deps.utils?.sanitizeInput,
    generateId: deps.utils?.generateId,
    generateHashId: deps.utils?.generateHashId,
    safeAddEventListener: GlobalUtils?.safeAddEventListener,
    isTouchDevice: deps.utils?.isTouchDevice
  };
  appContextMod.setContextValue('utilsApi', utilsApiObj);
  appContextMod.registerApi('utils', utilsApiObj);

  // Labels API (pure module, no DI needed - loads synchronously from defaultLabels)
  const labelsApiObj = {
    getLabel: deps.labels?.getLabel,
    getLabelOrFallback: deps.labels?.getLabelOrFallback,
    hasLabel: deps.labels?.hasLabel,
    isLensSensitive: deps.labels?.isLensSensitive,
    getLabels: deps.labels?.getLabels,
    getCategoryLabels: deps.labels?.getCategoryLabels,
    getLensSensitiveKeys: deps.labels?.getLensSensitiveKeys,
    getLabelDiagnostics: deps.labels?.getLabelDiagnostics
  };
  appContextMod.setContextValue('labelsApi', labelsApiObj);
  appContextMod.registerApi('labels', labelsApiObj);

  // Register legacy context values needed by appInit and other modules
  // onboardingManager has api: 'ui' so it's in deps.ui
  appContextMod.setContextValue('onboardingManager', deps.ui?.onboardingManager);
  appContextMod.setContextValue('showCycleCreationModal', deps.cycle?.showCycleCreationModal);
  appContextMod.setContextValue('hideMainMenu', deps.ui?.hideMainMenu);

  // Task operations used by menu buttons
  appContextMod.setContextValue('resetTasks', deps.task?.resetTasks);
  appContextMod.setContextValue('handleCompleteAllTasks', deps.task?.handleCompleteAllTasks);
  appContextMod.setContextValue('handleTaskCompletionChange', deps.task?.handleTaskCompletionChange);
  appContextMod.setContextValue('addTask', deps.task?.addTask);
  appContextMod.setContextValue('updateMoveArrowsVisibility', deps.task?.updateMoveArrowsVisibility);

  // UI operations used by uiBoot
  // initCompletedTasksSection is a wrapper around completedTasksManager.init()
  appContextMod.setContextValue('initCompletedTasksSection', () => deps.ui?.completedTasksManager?.init?.());
  appContextMod.setContextValue('initializeModeSelector', deps.cycle?.setupModeSelector);

  // Recurring panel
  appContextMod.setContextValue('recurringPanel', deps.recurring?.panel);

  // Device detection
  appContextMod.setContextValue('deviceDetectionManager', deps.utils?.deviceDetectionManager);

  // Utility functions that may be accessed via legacy getters
  appContextMod.setContextValue('showNotification', deps.utils?.showNotification);
  appContextMod.setContextValue('showConfirmationModal', deps.utils?.showConfirmationModal);
  appContextMod.setContextValue('showPromptModal', deps.utils?.showPromptModal);
  appContextMod.setContextValue('sanitizeInput', deps.utils?.sanitizeInput);
  appContextMod.setContextValue('generateId', deps.utils?.generateId);

  // Undo/redo functions (api: 'undo' maps to deps.ui via apiToCategory)
  appContextMod.setContextValue('performStateBasedUndo', deps.ui?.performStateBasedUndo);
  appContextMod.setContextValue('performStateBasedRedo', deps.ui?.performStateBasedRedo);
  appContextMod.setContextValue('updateUndoRedoButtons', deps.ui?.updateUndoRedoButtons);
  appContextMod.setContextValue('captureStateSnapshot', deps.ui?.captureStateSnapshot);
  appContextMod.setContextValue('enableUndoSystemOnFirstInteraction', deps.ui?.enableUndoSystemOnFirstInteraction);

}

/**
 * Validate that critical DI wiring is complete after boot
 * Warns about missing dependencies that could cause runtime issues
 *
 * @param {Object} deps - The deps container
 */
function validateCriticalDIWiring(deps) {

  const warnings = [];

  // Define critical wiring checks
  const checks = [
    // Notifications should have recurring functions
    {
      name: 'notifications → recurring',
      check: () => deps.recurring?.panel?.openRecurringSettingsPanelForTask,
      fix: 'Ensure recurring panel is loaded and openRecurringSettingsPanelForTask is injected into notifications'
    },
    // Core should have AppState
    {
      name: 'core → AppState',
      check: () => deps.core?.AppState,
      fix: 'Ensure AppState is created in coreBoot and stored in deps.core.AppState'
    },
    // Recurring panel should exist if recurring is enabled
    {
      name: 'recurring → panel',
      check: () => deps.recurring?.panel,
      fix: 'Ensure recurringIntegration module is loaded and panel is registered'
    },
    // Task module should exist
    {
      name: 'task → taskCore',
      check: () => deps.task?.taskCore || deps.task?.addTask,
      fix: 'Ensure taskCore module is loaded'
    },
    // Utils should have notifications
    {
      name: 'utils → notifications',
      check: () => deps.utils?.showNotification,
      fix: 'Ensure notifications is loaded in bootEarlyDeps'
    }
  ];

  // Run checks
  for (const { name, check, fix } of checks) {
    try {
      if (!check()) {
        warnings.push({ name, fix });
      }
    } catch (e) {
      warnings.push({ name, fix, error: e.message });
    }
  }

  // Report warnings
  if (warnings.length > 0) {
    console.warn('⚠️ DI Wiring Issues Detected:');
    for (const { name, fix, error } of warnings) {
      console.warn(`  ❌ ${name}: ${fix}${error ? ` (Error: ${error})` : ''}`);
    }
  }
}
