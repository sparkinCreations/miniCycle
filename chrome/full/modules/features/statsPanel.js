/**
 * miniCycle Stats Panel Facade (DI-Pure)
 *
 * Orchestrates the stats panel: real-time stats calculation and display,
 * milestone tracking, and collapsible section preferences (persisted in
 * AppState). Gesture/view mechanics and unlock-reward messaging live in
 * facade-style sub-modules loaded via dynamic versioned imports in init()
 * (D-03 split, Aug 2026) — do NOT add them to moduleManifests.js:
 * - statsPanelGestures.js — swipe/drag/wheel/keyboard handling, PanelCarousel,
 *   Task↔Stats view switching, nav dots, a11y view announcements
 * - statsPanelRewards.js — theme/game unlock messaging, milestone toggle,
 *   themes dialog
 * Sub-modules reach this manager's deps via a back-reference (`this.m`):
 * `this.m.dependencies` / `this.m.rawDeps` (scanned by validate:di through
 * FACADE_SUB_FILES). `initPromise` resolves once sub-modules are live.
 *
 * @module features/statsPanel
 * @pattern Facade
 * @version 1.395
 * @see {@link module:core/appState} - State management for preferences
 */

/**
 * @typedef {import('../core/types.js').MiniCycleState} MiniCycleState
 * @typedef {import('../core/types.js').Schema25Data} Schema25Data
 */

import { createDIModule, optional } from '../core/diBase.js';
import { UI_TIMEOUTS, CHART, DOM_IDS, DOM_SELECTORS, DOM_CLASSES, APP_VERSION } from '../core/constants.js';
import { getLabel, getIcon } from '../labels/labelResolver.js';
import { ICONS, createIconElement } from '../utils/icons.js';
import { getActiveRoutineId, getRoutine, getActiveRoutine, getCycleMode } from '../utils/cycleMode.js';
// Pure utility class (no side effects/module state) — safe static import.
// Owns the ordered panel registry; statsPanel registers its panels into it.
// See docs/archive/FOCUS_TASK_VIEW_PLAN.md Phase 0.
// PanelCarousel is now imported by statsPanelGestures.js (D-03 split).

// ============================================================================
// DYNAMIC IMPORTS (loaded at init time with version cache-busting)
// ============================================================================

// MILESTONES configuration - dynamically loaded to avoid ES module cache issues
let MILESTONES = null;

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('StatsPanel', {
    showNotification: optional(null),
    isOverlayActive: optional(null),
    isDraggingNotification: optional(null),
    updateThemeColor: optional(null),
    hideMainMenu: optional(null),
    setupDarkModeToggle: optional(null),
    AppState: optional(null),
    appInit: optional(null),
    safeAddEventListener: optional(null),
    // History & Achievements managers (Phase 7 features)
    historyManager: optional(null),
    clearedTasksManager: optional(null),
    achievementsManager: optional(null),
    getModal: optional(null),
    gesturePanelManager: optional(null),
    // Vocabulary theme system (Phase 2)
    vocabThemeManager: optional(null),
    showStatsTourNotification: optional(null),
    // DOM query helpers (testable, avoids direct document access)
    getElementById: optional((id) => document.getElementById(id)),
    querySelector: optional((sel) => document.querySelector(sel)),
    querySelectorAll: optional((sel) => document.querySelectorAll(sel)),
    getBody: optional(() => document.body),
    getActiveElement: optional(() => document.activeElement),
});

// Late-binding deps via Proxy
/** @type {{showNotification: Function|null, isOverlayActive: Function|null, isDraggingNotification: Function|null, updateThemeColor: Function|null, hideMainMenu: Function|null, setupDarkModeToggle: Function|null, AppState: Object|null, appInit: Object|null, safeAddEventListener: Function|null}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Set dependencies for StatsPanelManager (call before creating instance)
 * @param {Object} dependencies - { showNotification, AppState, appInit, etc. }
 * @returns {void}
 */
/**
 * Which badge tier is next, and how far along the CURRENT mode's axis the user is.
 *
 * Badges unlock on an OR: achievementsManager.updateBadges() treats a tier as
 * earned when `cyclesMet || tasksMet`. The progress readout did not honour that.
 * It scanned only the active mode's axis, so a tier already earned on the OTHER
 * axis was still advertised as the next one to earn.
 *
 * Measured example (tiers are cycles 5/25/50/75/100, tasks 5/125/250/375/500):
 * clear 5 tasks in To-Do mode → milestone-5 unlocks via tasksMet. Switch to
 * Cycle mode with 0 cycles → the old code picked the first CYCLE threshold above
 * 0, which is 5, and said "Next badge: 5 more cycles" for a badge the user
 * already had. It should name milestone-25.
 *
 * So the next tier is the first one unearned on EITHER axis, and the distance to
 * it is measured on the axis the user is currently working.
 *
 * Progress is clamped to 0-100 on purpose: cross-axis unlocking means the
 * current-axis count can sit BELOW the previous tier's threshold (5 tasks
 * cleared, 0 cycles completed), which would otherwise produce a negative bar.
 *
 * @param {Object} args
 * @param {number} args.cycles - lifetime cycles completed
 * @param {number} args.cleared - lifetime tasks cleared
 * @param {boolean} args.isToDoMode - whether To-Do mode is active
 * @param {Array} args.tiers - MILESTONES.TIERS (ascending)
 * @returns {{nextMilestone: number, previousMilestone: number, milestoneProgress: number, allUnlocked: boolean, nextTier: (Object|undefined)}}
 */
export function resolveNextBadgeTier({ cycles = 0, cleared = 0, isToDoMode = false, tiers = [] }) {
    const axis = (t) => (isToDoMode ? t.tasks : t.cycles);
    const current = isToDoMode ? cleared : cycles;
    const earned = (t) => cycles >= t.cycles || cleared >= t.tasks;

    const nextTier = tiers.find(t => !earned(t));
    const lastTier = tiers.length ? tiers[tiers.length - 1] : null;

    if (!nextTier) {
        return {
            nextMilestone: lastTier ? axis(lastTier) : 0,
            previousMilestone: lastTier ? axis(lastTier) : 0,
            milestoneProgress: 100,
            allUnlocked: true
        };
    }

    const nextMilestone = axis(nextTier);
    // Baseline is the highest EARNED tier's threshold on this axis. Using the
    // earned set (not the axis count) keeps the bar consistent with the tier the
    // user actually just passed, whichever axis they passed it on.
    const earnedOnAxis = tiers.filter(earned).map(axis);
    const previousMilestone = earnedOnAxis.length ? Math.max(...earnedOnAxis) : 0;

    const span = nextMilestone - previousMilestone;
    const raw = span > 0 ? ((current - previousMilestone) / span) * 100 : 100;
    // The lower clamp is load-bearing, not boilerplate: because tiers unlock on
    // an OR, `current` can sit BELOW previousMilestone. Earn tier 5 with 5
    // cleared tasks, then read the bar in cycle mode with 0 cycles and the
    // baseline is still 5 — (0 - 5) / (25 - 5) = -25%, a negative bar width.
    // Removing Math.max(0, …) reintroduces that; it is reachable in normal use,
    // not just from bad data.
    const milestoneProgress = Math.min(100, Math.max(0, raw));

    return { nextMilestone, previousMilestone, milestoneProgress, allUnlocked: false, nextTier };
}

/**
 * The Badges card's next-badge line, also the progress bar's accessible name
 * so the two never disagree (Dec 2026: the bar's name counted from zero —
 * "5 of 25 cycles" — while the bar fills from the last badge earned, so it
 * read 0% beside it).
 *
 * The path the user is working (cycles; cleared tasks in To-Do mode) comes
 * first. Badges unlock on an OR, so the other path is added after "or" — but
 * only once the user has made progress on it: someone who never clears tasks
 * is not pointed at a path they do not use.
 *
 * @param {Object} args
 * @param {number} args.cycles - lifetime cycles completed
 * @param {number} args.cleared - lifetime tasks cleared
 * @param {boolean} args.isToDoMode
 * @param {Array} args.tiers - MILESTONES.TIERS (ascending)
 * @returns {{text: string, allUnlocked: boolean}}
 */
export function describeNextBadge({ cycles = 0, cleared = 0, isToDoMode = false, tiers = [] }) {
    const { nextMilestone, nextTier, allUnlocked } = resolveNextBadgeTier({ cycles, cleared, isToDoMode, tiers });
    if (allUnlocked) return { text: getLabel('stats.allBadgesUnlocked'), allUnlocked: true };

    const moreCycles = (count) => ({ count, word: getLabel('noun.cycle', { count }) });
    const moreCleared = (count) => ({ count, word: getLabel('noun.task', { count }) });
    const remaining = Math.max(0, nextMilestone - (isToDoMode ? cleared : cycles));
    const otherSoFar = isToDoMode ? cycles : cleared;
    const otherRemaining = nextTier && otherSoFar > 0
        ? Math.max(0, (isToDoMode ? nextTier.cycles : nextTier.tasks) - otherSoFar)
        : null;

    if (isToDoMode) {
        const own = moreCleared(remaining);
        if (otherRemaining === null) {
            return { text: getLabel('stats.clearedToMilestone', { vars: { remaining: own.count, taskWord: own.word } }), allUnlocked: false };
        }
        const other = moreCycles(otherRemaining);
        return {
            text: getLabel('stats.clearedOrCyclesToMilestone', { vars: { remaining: own.count, taskWord: own.word, other: other.count, cycleWord: other.word } }),
            allUnlocked: false
        };
    }
    const own = moreCycles(remaining);
    if (otherRemaining === null) {
        return { text: getLabel('stats.cyclesToMilestone', { vars: { remaining: own.count, cycleWord: own.word } }), allUnlocked: false };
    }
    const other = moreCleared(otherRemaining);
    return {
        text: getLabel('stats.cyclesOrClearedToMilestone', { vars: { remaining: own.count, cycleWord: own.word, other: other.count, taskWord: other.word } }),
        allUnlocked: false
    };
}

export function setStatsPanelDependencies(dependencies) {
    di.setDependencies(dependencies);
    // Invalidate cached deps if manager already exists
    if (statsPanelManager?._cachedDeps) {
        statsPanelManager._cachedDeps = null;
    }
}

export class StatsPanelManager {
    constructor(dependencies = {}) {
        // Store constructor-only deps (these don't change after construction)
        this._constructorDeps = {
            // Fallback functions bound to this instance
            fallbackNotification: this.fallbackNotification.bind(this),
            fallbackOverlayCheck: this.fallbackOverlayCheck.bind(this)
        };

        // State management.
        //
        // Only which panel is showing lives here. The swipe/drag/wheel
        // bookkeeping (startX, isSwiping, mouseStartX, wheelDeltaX, …) and the
        // gesture thresholds used to be duplicated here too, feeding a second
        // copy of the handlers that was never attached to anything —
        // gesturePanelManager owns both the listeners and their own state and
        // config. Do not re-add them here; a second set of thresholds is a
        // second set to forget when one changes.
        this.state = {
            isStatsVisible: false
        };

        // Collapsible section state

        // DOM elements cache
        this.elements = {};

        // Timers
        this._gestures = null;   // statsPanelGestures.js instance (D-03 split)
        this._rewards = null;    // statsPanelRewards.js instance (D-03 split)
        this._pendingTimers = [];

        // Task stats cache (performance optimization)

        // Event handler bindings (for proper removal)
        this.boundHandlers = {};

        // ✅ Cache DOM elements synchronously (needed for tests)
        this.cacheElements();

        // NOTE (D-03 split): the panel carousel is now built by the gestures
        // sub-module right after it loads in init() — see _loadSubModules().
        // It is no longer synchronous in the constructor.

        // ✅ Start async initialization (waits for core). The promise is
        // exposed so tests (and any eager caller) can await sub-module load —
        // gesture/reward methods are live only after it resolves (D-03 split).
        this.initPromise = this.init();
    }

    /**
     * Resolve and cache dependencies - avoids repeated Proxy/resolve overhead
     * Call this after dependencies are set via setStatsPanelDependencies()
     */
    _resolveAndCacheDeps() {
        this._cachedDeps = {
            showNotification: _deps.showNotification || this._constructorDeps.fallbackNotification,
            isOverlayActive: _deps.isOverlayActive || this._constructorDeps.fallbackOverlayCheck,
            isDraggingNotification: _deps.isDraggingNotification || (() => false),
            updateThemeColor: _deps.updateThemeColor || (() => {}),
            hideMainMenu: _deps.hideMainMenu || (() => {}),
            setupDarkModeToggle: _deps.setupDarkModeToggle || (() => {}),
            AppState: _deps.AppState,
            appInit: _deps.appInit,
            // History & Achievements managers (lazy resolution)
            historyManager: _deps.historyManager,
            clearedTasksManager: _deps.clearedTasksManager,
            achievementsManager: _deps.achievementsManager,
            // Vocabulary theme system
            vocabThemeManager: _deps.vocabThemeManager
        };
    }

    /**
     * Getter for dependencies - returns cached deps for performance
     */
    get dependencies() {
        // Resolve on first access or if not cached
        if (!this._cachedDeps) {
            this._resolveAndCacheDeps();
        }
        return this._cachedDeps;
    }

    /**
     * Initialize the stats panel manager
     */
    /**
     * Raw module-scope DI proxy — bridge for the D-03 sub-modules, whose code
     * used `_deps.X` when it lived in this file. The cached `this.dependencies`
     * is a curated subset and deliberately NOT a substitute (consumer-surface
     * rule: the proxy resolves every declared dep, the cache only some).
     */
    get rawDeps() { return _deps; }

    /** Dynamically-loaded MILESTONES config (module-scope) for sub-modules. */
    get MILESTONES() { return MILESTONES; }

    /**
     * Load the facade-style sub-modules (D-03 split). Dynamic import with
     * ?v= cache-busting — same pattern as settingsManager/taskDOM. These are
     * deliberately NOT in moduleManifests.js.
     */
    async _loadSubModules() {
        if (this._gestures) return;
        const [gMod, rMod] = await Promise.all([
            import(`./statsPanelGestures.js?v=${APP_VERSION}`),
            import(`./statsPanelRewards.js?v=${APP_VERSION}`)
        ]);
        this._gestures = new gMod.StatsPanelGestures(this);
        this._rewards = new rMod.StatsPanelRewards(this);
        // Build the panel carousel as soon as its owner exists (this used to
        // be synchronous in the constructor, pre-split).
        this._gestures._setupCarousel();
    }

    async init() {
        // ✅ Wait for core systems to be ready (AppState + data) - DI-pure
        const appInitModule = this.dependencies.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        // Load facade-style sub-modules BEFORE anything binds their handlers.
        await this._loadSubModules();

        this.setupEventListeners();
        this.initView();

        // ✅ FIX: Listen for data-ready events to update stats on session load
        this.setupDataReadyListener();

        // ✅ Inject feature buttons FIRST (before restoring preferences)
        this.injectFeatureButtons();

        // ✅ Restore collapsible section preferences (applies to injected buttons too)
        this.showStatsSections();
        this.setupStatsTabs();

        // NOTE: Badge tooltips are now initialized by achievementsManager during its init (Phase 7)
        // This ensures badges are clickable after achievementsManager loads

    }

    /**
     * Inject feature buttons and setup clickable elements in stats panel
     * - History button: inside Current Routine dropdown (per-routine data)
     * - Achievement Badges header: clickable to open achievements modal
     */
    injectFeatureButtons() {
        const statsPanel = this.elements.statsPanel;
        if (!statsPanel) {
            console.warn('⚠️ Stats panel not found - cannot inject feature buttons');
            return;
        }

        // === HISTORY BUTTON (in the Current Routine card) ===
        // Note: Cleared Tasks is now a tab within the History modal
        const currentRoutineCycleCount = statsPanel.querySelector(`#${DOM_IDS.CURRENT_ROUTINE_CYCLE_COUNT}`);
        const currentRoutineClearedCount = statsPanel.querySelector(`#${DOM_IDS.CURRENT_ROUTINE_CLEARED_COUNT}`);
        if (currentRoutineCycleCount) {
            const routineButtonsContainer = document.createElement('div');
            // The 'visible' class is added by showStatsSections().
            routineButtonsContainer.className = 'routine-buttons-container';
            routineButtonsContainer.innerHTML = `
                <button class="stats-feature-btn history-btn" id="${DOM_IDS.HISTORY_BTN}">
                    <span class="icon" aria-hidden="true">${ICONS.history}</span> ${getLabel('stats.history')}
                </button>
            `;
            // Insert after cleared count (if exists) so order is: Cycles > Cleared Tasks > History
            const insertAfterElement = currentRoutineClearedCount || currentRoutineCycleCount;
            insertAfterElement.insertAdjacentElement('afterend', routineButtonsContainer);
            this.elements.historyBtn = routineButtonsContainer.querySelector(`#${DOM_IDS.HISTORY_BTN}`);
            this.elements.routineButtonsContainer = routineButtonsContainer;
        }

        // === ACHIEVEMENT BADGES BUTTON (clickable to open modal) ===
        const achievementBadgesBtn = statsPanel.querySelector(`#${DOM_IDS.ACHIEVEMENT_BADGES_BTN}`);
        if (achievementBadgesBtn) {
            this.elements.achievementBadgesBtn = achievementBadgesBtn;
            this.elements.achievementCountBadge = achievementBadgesBtn.querySelector(`#${DOM_IDS.ACHIEVEMENT_COUNT_BADGE}`);
        }

        // === "WHAT COUNTS TOWARD BADGES" (ⓘ after the All Routines line) ===
        // A real button, not a `title`: touch has no hover, so a tap toggles the
        // note under the line (aria-expanded), and the title still serves hover.
        const allRoutinesLine = statsPanel.querySelector(`#${DOM_IDS.ALL_ROUTINES_COUNT}`);
        if (allRoutinesLine && !statsPanel.querySelector(`#${DOM_IDS.ALL_ROUTINES_INFO_BTN}`)) {
            const infoLabel = getLabel('stats.allRoutinesInfoAria');
            const infoBtn = document.createElement('button');
            infoBtn.type = 'button';
            infoBtn.id = DOM_IDS.ALL_ROUTINES_INFO_BTN;
            infoBtn.className = `${DOM_CLASSES.STATS_INFO_BTN} ${DOM_CLASSES.INFO_BTN}`;
            infoBtn.setAttribute('aria-label', infoLabel);
            infoBtn.title = infoLabel;
            infoBtn.setAttribute('aria-expanded', 'false');
            infoBtn.setAttribute('aria-controls', DOM_IDS.ALL_ROUTINES_INFO);
            // eslint-disable-next-line no-restricted-syntax -- static ICONS SVG only, no user text
            infoBtn.innerHTML = `<span class="icon" aria-hidden="true">${ICONS['info-circle']}</span>`;
            allRoutinesLine.appendChild(infoBtn);

            const infoNote = document.createElement('p');
            infoNote.id = DOM_IDS.ALL_ROUTINES_INFO;
            infoNote.className = DOM_CLASSES.STATS_INFO_NOTE;
            infoNote.hidden = true;
            infoNote.textContent = getLabel('stats.allRoutinesInfo');
            allRoutinesLine.insertAdjacentElement('afterend', infoNote);

            this.elements.allRoutinesInfoBtn = infoBtn;
            this.elements.allRoutinesInfo = infoNote;
        }

        // Setup click handlers
        this.setupFeatureButtonHandlers();

        // Initial update
        this.updateFeatureButtons();

    }

    /**
     * Setup click handlers for feature buttons
     */
    setupFeatureButtonHandlers() {
        const safeAdd = _deps.safeAddEventListener;

        // Store handler references for cleanup
        // stopPropagation prevents click from bubbling to the currentRoutineStatus
        // collapsible toggle, which would collapse the dropdown when opening a modal
        this._historyClickHandler = (e) => { e.stopPropagation(); this.openHistoryModal(); };
        this._achievementsClickHandler = (e) => { e.stopPropagation(); this.openAchievementsModal(); };

        if (this.elements.historyBtn && safeAdd) {
            safeAdd(this.elements.historyBtn, 'click', this._historyClickHandler);
        }

        if (this.elements.achievementBadgesBtn && safeAdd) {
            safeAdd(this.elements.achievementBadgesBtn, 'click', this._achievementsClickHandler);
        }

        // stopPropagation: the stats panel's own tap/swipe handling must not see it.
        this._allRoutinesInfoClickHandler = (e) => {
            e.stopPropagation();
            const note = this.elements.allRoutinesInfo;
            if (!note) return;
            note.hidden = !note.hidden;
            this.elements.allRoutinesInfoBtn.setAttribute('aria-expanded', String(!note.hidden));
        };
        if (this.elements.allRoutinesInfoBtn && safeAdd) {
            safeAdd(this.elements.allRoutinesInfoBtn, 'click', this._allRoutinesInfoClickHandler);
        }
    }

    /**
     * Update feature button visibility and counts
     * Called during updateStatsPanel and when data changes
     */
    updateFeatureButtons() {
        const visibility = this.getFeatureButtonsVisibility();

        // History button (inside Current Routine dropdown)
        // Note: History button includes Cleared Tasks tab when available
        if (this.elements.historyBtn) {
            this.elements.historyBtn.style.display = visibility.showHistory ? 'flex' : 'none';
        }

        // Achievement Badges button count
        if (this.elements.achievementCountBadge) {
            this.elements.achievementCountBadge.textContent = visibility.achievementCount;
        }
    }

    /**
     * Cache DOM elements for performance
     */
    cacheElements() {
        const getById = _deps.getElementById;
        const queryAll = _deps.querySelectorAll;

        this.elements = {
            statsPanel: getById(DOM_IDS.STATS_PANEL),
            taskView: getById(DOM_IDS.TASK_VIEW),
            focusTaskPanel: getById(DOM_IDS.FOCUS_TASK_PANEL),
            liveRegion: getById(DOM_IDS.LIVE_REGION),
            slideLeft: getById(DOM_IDS.SLIDE_LEFT),
            slideRight: getById(DOM_IDS.SLIDE_RIGHT),
            navDotsContainer: getById(DOM_IDS.NAV_DOTS),
            dots: queryAll(DOM_SELECTORS.DOT),
            taskList: getById(DOM_IDS.TASK_LIST),
            addTaskButton: getById(DOM_IDS.ADD_TASK_BTN),
            // Stats display elements
            totalTasks: getById(DOM_IDS.TOTAL_TASKS),
            completedTasks: getById(DOM_IDS.COMPLETED_TASKS),
            completionRate: getById(DOM_IDS.COMPLETION_RATE),
            miniCycleCount: getById(DOM_IDS.MINI_CYCLE_COUNT),
            perCycleCount: getById(DOM_IDS.PER_CYCLE_COUNT),
            milestoneProgressText: getById(DOM_IDS.MILESTONE_PROGRESS_TEXT),
            statsProgressBar: getById(DOM_IDS.STATS_PROGRESS_BAR),
            // Current Routine collapsible elements
            currentRoutineStatus: getById(DOM_IDS.CURRENT_ROUTINE_STATUS),
            currentRoutineName: getById(DOM_IDS.CURRENT_ROUTINE_NAME),
            currentCycleDoughnutContainer: getById(DOM_IDS.CURRENT_CYCLE_DOUGHNUT_CONTAINER),
            currentCycleDoughnutProgress: getById(DOM_IDS.CURRENT_CYCLE_DOUGHNUT_PROGRESS),
            currentCycleDoughnutText: getById(DOM_IDS.CURRENT_CYCLE_DOUGHNUT_TEXT),
            currentCycleProgressText: getById(DOM_IDS.CURRENT_CYCLE_PROGRESS_TEXT),
            currentRoutineCycleCount: getById(DOM_IDS.CURRENT_ROUTINE_CYCLE_COUNT),
            currentRoutineClearedCount: getById(DOM_IDS.CURRENT_ROUTINE_CLEARED_COUNT),
            perRoutineCleared: getById(DOM_IDS.PER_ROUTINE_CLEARED),
            // Theme elements
            themeUnlockMessage: getById(DOM_IDS.THEME_UNLOCK_MESSAGE),
            goldenUnlockMessage: getById(DOM_IDS.GOLDEN_UNLOCK_MESSAGE),
            gameUnlockMessage: getById(DOM_IDS.GAME_UNLOCK_MESSAGE),
            themeUnlockStatus: getById(DOM_IDS.THEME_UNLOCK_STATUS),
            // Theme panel elements. The open/close BUTTONS are deliberately absent —
            // themeManager binds them; see setupUIEvents.
            get themesModal() { return _deps.getModal('themes'); },
            quickDarkToggle: getById(DOM_IDS.QUICK_DARK_TOGGLE)
        };

        // Validate critical elements
        const criticalElements = ['statsPanel', 'taskView'];
        const missingElements = criticalElements.filter(key => !this.elements[key]);
        
        if (missingElements.length > 0) {
            console.warn('⚠️ Missing critical elements:', missingElements);
        }
    }

    /**
     * Set up all event listeners for swipe detection and UI interactions
     */
    setupEventListeners() {
        // ✅ Idempotency guard
        if (this._eventListenersInitialized) {
            return;
        }
        this._eventListenersInitialized = true;

        // Bind methods to preserve 'this' context.
        //
        // NOTE: the touch/mouse/pointer/wheel/keydown gesture handlers are NOT
        // bound here. gesturePanelManager owns every document-level gesture
        // listener (touchstart/move/end, mousedown/move/up, wheel,
        // pointerdown/move/up, keydown) and is the only copy that receives real
        // events. Binding a second, unattached set here made it look wired.
        this.boundHandlers = {
            handleTaskListChange: this.handleTaskListChange.bind(this),
            handleAddTaskClick: this.handleAddTaskClick.bind(this),
            handleDotClick: this._gestures.handleDotClick.bind(this._gestures),
            handleNavPillClick: this._gestures.handleNavPillClick.bind(this._gestures),
            // UI event handlers
            handleSlideLeftClick: () => this.showTaskView(),
            // Usage is recorded in statsPanelGestures._onStatsPanelShown, which
            // every entry point reaches. Recording here too would double-count
            // this one path in `counts`.
            handleSlideRightClick: () => this.showStatsPanel(),
            handleSlideArrowKeydown: (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.target.click();
                }
            },
            // Theme event handlers
            handleQuickDarkToggle: () => this.handleQuickDarkToggle()
        };

        // NOTE: Gesture events (touch, mouse, wheel, pointer, keyboard) are now
        // handled by GesturePanelManager module for better separation of concerns
        this.setupUIEvents();
        this.setupThemeEvents();
    }

    // NOTE: setupTouchEvents, setupMouseEvents, setupWheelEvents, setupPointerEvents,
    // and setupKeyboardEvents were removed — gesture registration is now handled by
    // GesturePanelManager. Handler methods are kept for the cleanup path.

    /**
     * Setup UI interaction event listeners
     */
    setupUIEvents() {
        const safeAdd = _deps.safeAddEventListener;
        if (!safeAdd) return; // Guard: dependency not injected (e.g., in tests)

        // Slide buttons (click + keyboard Enter/Space for a11y)
        if (this.elements.slideLeft) {
            safeAdd(this.elements.slideLeft, "click", this.boundHandlers.handleSlideLeftClick);
            safeAdd(this.elements.slideLeft, "keydown", this.boundHandlers.handleSlideArrowKeydown);
        }
        if (this.elements.slideRight) {
            safeAdd(this.elements.slideRight, "click", this.boundHandlers.handleSlideRightClick);
            safeAdd(this.elements.slideRight, "keydown", this.boundHandlers.handleSlideArrowKeydown);
        }

        // Navigation pill container - click anywhere to toggle views
        if (this.elements.navDotsContainer) {
            safeAdd(this.elements.navDotsContainer, "click", this.boundHandlers.handleNavPillClick);
        }

        // Navigation dots — DIRECT navigation to the dot's own panel
        // (aria-controls), not "toggle to whatever's next". In focus view the
        // dots are restyled into labeled Task | Routine | Stats targets, so a
        // click is an intentional destination choice; toggling cycled the
        // three views instead of honoring it. goTo() respects the isEnabled
        // gates (e.g. the Task panel outside focus view) and returns null when
        // blocked — fall back to the legacy pill toggle in that case.
        // stopPropagation prevents double-firing with container
        if (!this.boundHandlers.handleDotClickWithStop) {
            this.boundHandlers.handleDotClickWithStop = (event) => {
                event.stopPropagation();
                const panelId = event.currentTarget?.getAttribute('aria-controls');
                if (panelId && this._gestures?.carousel?.goTo(panelId)) return;
                this._gestures.handleNavPillClick();
            };
        }
        this.elements.dots.forEach((dot) => {
            safeAdd(dot, "click", this.boundHandlers.handleDotClickWithStop);
        });

        // Task list changes
        if (this.elements.taskList) {
            safeAdd(this.elements.taskList, "change", this.boundHandlers.handleTaskListChange);
        }
        if (this.elements.addTaskButton) {
            safeAdd(this.elements.addTaskButton, "click", this.boundHandlers.handleAddTaskClick);
        }
    }

    /**
     * Setup theme-related event listeners
     */
    setupThemeEvents() {
        const safeAdd = _deps.safeAddEventListener;
        if (!safeAdd) return; // Guard: dependency not injected (e.g., in tests)

        /* Quick dark toggle
        if (this.elements.quickDarkToggle) {
            safeAdd(this.elements.quickDarkToggle, "click", this.boundHandlers.handleQuickDarkToggle);
        }
            */

        // The themes modal's open/close buttons are NOT bound here. themeManager owns
        // them (setupThemesPanelWithData), and binding a second handler to the same
        // elements made two things depend on listener registration order:
        //   - themeManager hydrates the modal (renderVocabThemes) only inside its
        //     `if (!open)` branch, so whichever handler opened the dialog first
        //     decided whether the content was refreshed at all;
        //   - this module set `_previousFocus` UNconditionally, so running second it
        //     overwrote themeManager's capture with an element inside the now-open
        //     dialog, sending focus into a closed dialog on restore.
        // Neither surfaced, because renderVocabThemes is also driven centrally by
        // refreshThemeLabels. One owner per control removes the coin-flip. (Aug 2026
        // seam audit.)
    }

    /**
     * FIX: Setup data-ready listener to update stats when session loads
     */
    setupDataReadyListener() {
        const safeAdd = _deps.safeAddEventListener;
        if (!safeAdd) return; // Guard: dependency not injected (e.g., in tests)

        // Create bound handler for cycle:ready if not already created
        if (!this.boundHandlers.handleCycleReady) {
            this.boundHandlers.handleCycleReady = () => {
                // Delay slightly to ensure DOM is fully updated
                this._pendingTimers.push(setTimeout(() => this.updateStatsPanel(), UI_TIMEOUTS.STATS_UPDATE_DELAY));
            };
        }

        // Listen for the cycle:ready event
        safeAdd(document, 'cycle:ready', this.boundHandlers.handleCycleReady);

        // Also listen for AppInit ready if available (DI-pure)
        const appInitModule = this.dependencies.appInit;
        if (appInitModule && typeof appInitModule.onReady === 'function') {
            appInitModule.onReady(() => {
                this._pendingTimers.push(setTimeout(() => this.updateStatsPanel(), UI_TIMEOUTS.STATS_UPDATE_DELAY));
            });
        }

        // Listen for mode changes to update milestone text dynamically
        this._modeSelectorEl = _deps.getElementById(DOM_IDS.MODE_SELECTOR);
        if (this._modeSelectorEl) {
            this.boundHandlers.handleModeSelectorChange = () => {
                this._pendingTimers.push(setTimeout(() => this.updateStatsPanel(), UI_TIMEOUTS.STATS_UPDATE_DELAY));
            };
            safeAdd(this._modeSelectorEl, 'change', this.boundHandlers.handleModeSelectorChange);
        }
    }

    // ==========================================
    // 📱 TOUCH EVENT HANDLERS
    // ==========================================

    // ═══════════════════════════════════════════════════════════════════════
    // SUB-MODULES (D-03 split, Aug 2026) — facade-style, loaded in init().
    // View navigation/gestures → statsPanelGestures.js (this._gestures)
    // Theme/milestone rewards  → statsPanelRewards.js  (this._rewards)
    // Public API delegates below; everything else is called on the sub-module.
    // ═══════════════════════════════════════════════════════════════════════

    showTaskView() { return this._gestures?.showTaskView(); }

    showStatsPanel() { return this._gestures?.showStatsPanel(); }

    /**
     * The view on screen: DOM_IDS.TASK_VIEW (the routine), DOM_IDS.STATS_PANEL,
     * or Focus View's DOM_IDS.FOCUS_TASK_PANEL. Null before the carousel exists.
     * @returns {string|null}
     */
    getActivePanelId() { return this._gestures?.carousel?.getActiveId() ?? null; }

    /**
     * Indexed carousel navigation (+1 next / -1 previous).
     *
     * moduleLoader wires gesturePanelManager's onNavigate to
     * `statsPanelManager.navigatePanels(...)`, and the manifest has always
     * declared it in this module's `provides` — but the delegate was missing
     * here, so the optional call resolved to `undefined`. gesturePanelManager
     * reads undefined as "carousel not available" and falls back to its legacy
     * BINARY task↔stats path, which silently disabled every three-panel
     * gesture: you could not swipe into the focus task panel at all (only the
     * button opened it), and swiping out of it jumped straight to stats
     * instead of stepping back to the task view.
     *
     * The fallback is why this never threw — it degraded to the old two-panel
     * behavior, which looks correct until a third panel exists.
     *
     * Returning undefined when _gestures is absent is deliberate and matches
     * that contract: no sub-module means no carousel, so the legacy path is
     * the right behavior.
     *
     * @param {number} direction
     * @returns {{id:string, index:number}|null|undefined}
     */
    navigatePanels(direction) { return this._gestures?.navigatePanels(direction); }

    initView() {
        // Start with task view visible, stats panel hidden from tab order.
        // initTo() writes ONLY inert + dot state (no SHOW/HIDE classes, no
        // callbacks) — boot markup already renders the initial view, and
        // writing classes here would change first-paint CSS selector matches.
        if (this._gestures?.carousel) {
            this._gestures.carousel.initTo('task-view');
        } else if (this.elements.statsPanel) {
            this.elements.statsPanel.inert = true;
        }
        if (this.elements.slideLeft) {
            this.elements.slideLeft.classList.add(DOM_CLASSES.HIDE);
            this.elements.slideLeft.classList.remove(DOM_CLASSES.SHOW);
            this.elements.slideLeft.tabIndex = -1;
        }

        this._gestures?.updateNavDots();
    }

    // ==========================================
    // 📊 STATS MANAGEMENT  
    // ==========================================

    /**
     * The routine card's progress line, under the doughnut.
     *
     * "this cycle" separates this round from the all-time cycle count printed
     * under it, so it is never dropped in the cycle modes: CSS only moves it to
     * its own line where the card is narrow. To-Do mode has no cycle: "6 of 10
     * tasks completed", one line. An empty list says so instead of "0 of 0
     * tasks", which beside "2 tasks cleared" read as if the clear had lost them
     * (Dec 2026 review): remaining after a clear, yet before any.
     * @param {{completedTasks: number, totalTasks: number, isToDoMode: boolean, cleared: number}} args
     * @private
     */
    _renderProgressLine({ completedTasks, totalTasks, isToDoMode, cleared }) {
        const progressText = this.elements.currentCycleProgressText;
        if (!progressText) return;
        if (totalTasks === 0) {
            progressText.textContent = getLabel(cleared > 0 ? 'stats.noTasksRemaining' : 'stats.noTasksYet', {
                vars: { taskWord: getLabel('noun.task', { count: 2 }) }
            });
            return;
        }
        const progressVars = { completed: completedTasks, total: totalTasks, taskWord: getLabel('noun.task', { count: totalTasks }), cycleWord: getLabel('noun.cycle', { count: 1 }) };
        if (isToDoMode) {
            progressText.textContent = getLabel('stats.completionTodo', { vars: progressVars });
            return;
        }
        const progressRound = document.createElement('span');
        progressRound.className = DOM_CLASSES.STATS_PROGRESS_ROUND;
        progressRound.textContent = getLabel('stats.completionRound', { vars: progressVars });
        progressText.textContent = `${getLabel('stats.completion', { vars: progressVars })} `;
        progressText.appendChild(progressRound);
    }

    /**
     * Update stats panel with current data
     */
    async updateStatsPanel() {

        // ✅ Wait for core systems (AppState + data) to be ready - DI-pure
        const appInitModule = this.dependencies.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        // ✅ Defensive check for test environment (AppState may be deleted during cleanup) - DI-pure
        const AppState = this.dependencies.AppState;
        if (!AppState) {
            console.warn('⚠️ AppState not available (test cleanup race condition)');
            return;
        }

        // ✅ Ensure MILESTONES is loaded before using it
        if (!MILESTONES) {
            console.warn('⚠️ MILESTONES not loaded yet - skipping milestone calculations');
            // Early return or load it now
            const version = APP_VERSION;
            const constantsMod = await import(`../core/constants.js?v=${version}`);
            MILESTONES = constantsMod.MILESTONES;
        }

        let perCycleCount = 0;
        let globalCyclesCompleted = 0;
        let globalTasksCleared = 0;
        let activeCycleData = null;

        // ✅ Safe to access AppState - core is guaranteed ready - DI-pure
        const currentState = AppState.get();
        if (currentState) {
            const { userProgress } = currentState;
            const activeCycleId = getActiveRoutineId(currentState);
            activeCycleData = getActiveRoutine(currentState);

            if (activeCycleId && activeCycleData) {
                perCycleCount = activeCycleData.cycleCount || 0;
            }

            // ✅ Get global cycles completed across all cycles
            globalCyclesCompleted = userProgress?.cyclesCompleted || 0;
            // ✅ Get global tasks cleared (in To-Do mode) across all routines
            globalTasksCleared = userProgress?.totalTasksCompleted || 0;
        }

        // Task counts come from STATE, not the DOM. The DOM held only the
        // active routine's currently rendered tasks (silently wrong counts
        // mid-render or when filtered), and its TTL cache was invalidated
        // only from inside this module (features-review finding, Aug 2026).
        const stateTasks = Array.isArray(activeCycleData?.tasks) ? activeCycleData.tasks : [];
        const totalTasks = stateTasks.length;
        const completedTasks = stateTasks.filter(t => t?.completed === true).length;
        const taskCompletionRate = totalTasks > 0 ? ((completedTasks / totalTasks) * 100).toFixed(1) + "%" : "0%";

        // To-Do mode: finished tasks are cleared, there are no cycles.
        const isToDoMode = getCycleMode(activeCycleData) === 'todo';

        // ✅ Calculate progress to next milestone badge (mode-aware)
        // Badges unlock on an OR (cyclesMet || tasksMet), so the next target has
        // to be the first tier unearned on EITHER axis — not the first threshold
        // above the active axis's count, which re-advertised badges the user had
        // already earned the other way. See resolveNextBadgeTier().
        // Only the bar's fill is needed here; the words come from
        // describeNextBadge(), which asks the same resolver.
        const { milestoneProgress } = resolveNextBadgeTier({
            cycles: globalCyclesCompleted,
            cleared: globalTasksCleared,
            isToDoMode,
            tiers: MILESTONES.TIERS
        });

        const milestoneProgressPercent = milestoneProgress.toFixed(1) + "%";

        // Update display elements
        if (this.elements.totalTasks) this.elements.totalTasks.textContent = totalTasks;
        if (this.elements.completedTasks) this.elements.completedTasks.textContent = completedTasks;
        if (this.elements.completionRate) this.elements.completionRate.textContent = taskCompletionRate;

        // ✅ Update routine name above the doughnut chart
        if (this.elements.currentRoutineName) {
            const routineTitle = activeCycleData?.title || '';
            this.elements.currentRoutineName.textContent = routineTitle;
        }

        // ✅ Update current cycle doughnut chart (always visible)
        const completionPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

        if (this.elements.currentCycleDoughnutProgress) {
            // SVG circle circumference = 2 * π * radius = 2 * π * 40 ≈ 251.2
            const circumference = CHART.DOUGHNUT_CIRCUMFERENCE;
            // Calculate offset: full circumference - (percentage * circumference)
            const offset = circumference - (completionPercentage / 100) * circumference;
            this.elements.currentCycleDoughnutProgress.style.strokeDashoffset = offset;
        }

        // ✅ Update doughnut center text (percentage)
        if (this.elements.currentCycleDoughnutText) {
            this.elements.currentCycleDoughnutText.textContent = `${Math.round(completionPercentage)}%`;
        }

        // ✅ This routine's progress line ("3 of 10 tasks this cycle")
        this._renderProgressLine({ completedTasks, totalTasks, isToDoMode, cleared: activeCycleData?.clearedTasks?.totalCleared || 0 });

        // ✅ Show global cycles count (primary metric for rewards) with proper singular/plural
        // Also show cleared tasks if user has cleared any in To-Do mode
        if (this.elements.miniCycleCount) {
            const cycleText = getLabel('noun.cycle', { count: globalCyclesCompleted });
            if (globalTasksCleared > 0) {
                this.elements.miniCycleCount.textContent =
                    getLabel('stats.globalDisplay', { vars: { cycles: globalCyclesCompleted, cycleText, cleared: globalTasksCleared } });
            } else {
                this.elements.miniCycleCount.textContent = `${globalCyclesCompleted} ${cycleText}`;
            }
        }

        // ✅ This routine's counts, each shown from 1: "0 cycles completed" under
        // "0 of 10 tasks this cycle" only repeated it (the user's call, Dec 2026).
        // Not in To-Do mode, which has no cycles: its count is the cleared line below.
        if (this.elements.perCycleCount) {
            this.elements.perCycleCount.textContent =
                getLabel('stats.cyclesCompleted', { vars: { count: perCycleCount, cycleWord: getLabel('noun.cycle', { count: perCycleCount }) } });
        }
        this.elements.currentRoutineCycleCount?.classList.toggle(DOM_CLASSES.HIDDEN, isToDoMode || perCycleCount === 0);

        // ✅ Per-routine cleared tasks count, in any mode, once at least one was cleared.
        const perRoutineCleared = activeCycleData?.clearedTasks?.totalCleared || 0;
        if (this.elements.currentRoutineClearedCount && this.elements.perRoutineCleared) {
            if (perRoutineCleared > 0) {
                this.elements.perRoutineCleared.textContent =
                    getLabel('stats.clearedTasks', { vars: { count: perRoutineCleared, taskWord: getLabel('noun.task', { count: perRoutineCleared }) } });
                // Mark as having content; shown whenever it has some.
                this.elements.currentRoutineClearedCount.classList.add(DOM_CLASSES.HAS_CONTENT);
                this.elements.currentRoutineClearedCount.classList.add(DOM_CLASSES.VISIBLE);
            } else {
                // No content - always hide
                this.elements.currentRoutineClearedCount.classList.remove(DOM_CLASSES.HAS_CONTENT, DOM_CLASSES.VISIBLE);
            }
        }

        // ✅ The next badge, in words: the line under the bar and the bar's
        // accessible name are the same text (describeNextBadge).
        const nextBadge = describeNextBadge({
            cycles: globalCyclesCompleted,
            cleared: globalTasksCleared,
            isToDoMode,
            tiers: MILESTONES.TIERS
        });

        // ✅ Progress bar: from the last badge earned to the next (mode-aware)
        if (this.elements.statsProgressBar) {
            this.elements.statsProgressBar.style.transform = `scaleX(${milestoneProgress / 100})`;
            this.elements.statsProgressBar.setAttribute('aria-label', nextBadge.text);
            this.elements.statsProgressBar.setAttribute('aria-valuenow', Math.round(milestoneProgress));
        }

        // ✅ Update progress text label - the same words as the bar's name
        if (this.elements.milestoneProgressText) {
            this.elements.milestoneProgressText.textContent = nextBadge.allUnlocked
                ? `${getIcon('celebrate')} ${nextBadge.text}`
                : nextBadge.text;
            this.elements.milestoneProgressText.style.color = "";
            this.elements.milestoneProgressText.style.fontWeight = nextBadge.allUnlocked ? "bold" : "";
        }

        // Update badges via achievementsManager with both cycles and cleared tasks
        const achievementsManager = this.dependencies.achievementsManager;
        if (achievementsManager?.updateBadges) {
            achievementsManager.updateBadges(globalCyclesCompleted, globalTasksCleared);
        }
        this._rewards?.updateThemeUnlockStatus(globalCyclesCompleted);
        this._rewards?.updateBadgeLabels(isToDoMode);

        // Update feature buttons (History, Cleared Tasks, Achievements)
        this.updateFeatureButtons();

    }
    /**
     * Announce view changes for screen readers
     */
    handleTaskListChange() {
        this.updateStatsPanel();
    }

    /**
     * Handle add task button clicks
     */
    handleAddTaskClick() {
        // Small delay so the add-task flow's state update lands first
        this._pendingTimers.push(setTimeout(() => {
            this.updateStatsPanel();
        }, UI_TIMEOUTS.STATS_UPDATE_DELAY));
    }

    // ==========================================
    // 🎨 THEME MANAGEMENT
    // ==========================================

    /**
     * Show every section of the panel. They were collapsible dropdowns until
     * Nov 2026; any saved expanded/collapsed preference is now ignored.
     * Cleared Tasks is left to updateStatsPanel, which knows if it has content.
     * @returns {void}
     */
    showStatsSections() {
        const { currentRoutineName, currentCycleDoughnutContainer, currentCycleProgressText,
                currentRoutineCycleCount, routineButtonsContainer } = this.elements;
        [currentRoutineName, currentCycleDoughnutContainer, currentCycleProgressText,
         currentRoutineCycleCount, routineButtonsContainer]
            .forEach(el => el?.classList.add(DOM_CLASSES.VISIBLE));
    }

    /**
     * The Badges / Milestones tabs. Both panels always occupy the same space
     * (stats-panel.css), so switching never resizes the panel; [data-inactive]
     * hides one with visibility, which also takes it out of the tab order and
     * the accessibility tree. Arrow keys, Home and End move between tabs. The
     * choice is kept in settings.statsPanel.tab.
     * @returns {void}
     */
    setupStatsTabs() {
        const tablist = document.querySelector(DOM_SELECTORS.STATS_TABS);
        if (!tablist) return;
        const tabs = [...tablist.querySelectorAll(DOM_SELECTORS.STATS_TAB)];
        const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

        const select = (tab, { focus = false, save = false } = {}) => {
            tabs.forEach(t => {
                const on = t === tab;
                t.setAttribute('aria-selected', String(on));
                t.tabIndex = on ? 0 : -1;
                panelOf(t)?.toggleAttribute('data-inactive', !on);
            });
            if (focus) tab.focus();
            if (save) this.saveStatsPanelPreference('tab', tab.dataset.tab);
        };

        const AppState = this.dependencies.AppState;
        const savedTab = AppState?.isReady?.() ? AppState.get()?.settings?.statsPanel?.tab : null;
        select(tabs.find(t => t.dataset.tab === savedTab) || tabs[0]);

        this._statsTabsCleanup?.();
        const onClick = (e) => {
            const tab = e.target.closest(DOM_SELECTORS.STATS_TAB);
            if (tab) select(tab, { save: true });
        };
        const onKeydown = (e) => {
            const i = tabs.indexOf(document.activeElement);
            if (i < 0) return;
            const next = { ArrowRight: tabs[(i + 1) % tabs.length], ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length], Home: tabs[0], End: tabs[tabs.length - 1] }[e.key];
            if (!next) return;
            e.preventDefault();
            select(next, { focus: true, save: true });
        };
        tablist.addEventListener('click', onClick);
        tablist.addEventListener('keydown', onKeydown);
        this._statsTabsCleanup = () => {
            tablist.removeEventListener('click', onClick);
            tablist.removeEventListener('keydown', onKeydown);
            this._statsTabsCleanup = null;
        };
    }

    /**
     * Save one Stats panel preference to settings.statsPanel.
     * @param {string} key
     * @param {*} value
     * @returns {void}
     */
    saveStatsPanelPreference(key, value) {
        try {
            const AppState = this.dependencies.AppState;
            if (AppState?.isReady?.()) {
                AppState.update(state => {
                    if (!state.settings.statsPanel) state.settings.statsPanel = {};
                    state.settings.statsPanel[key] = value;
                }, false, { system: true }); // Debounced save; system: not undo history
            }
        } catch (error) {
            console.warn('⚠️ Failed to save Stats panel preference:', error);
        }
    }

    /**
     * Handle quick dark mode toggle
     */
    async handleQuickDarkToggle() {
        const body = _deps.getBody();
        const isDark = body.classList.toggle(DOM_CLASSES.DARK_MODE);

        // ✅ Use AppState only (no localStorage fallback) - DI-pure
        const AppState = this.dependencies.AppState;
        if (!AppState?.isReady?.()) {
            console.error('❌ AppState not ready for quick dark toggle');
            body.classList.toggle(DOM_CLASSES.DARK_MODE); // Revert
            return;
        }

        await AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.darkMode = isDark;
        }, true);

        // Update theme color
        this.dependencies.updateThemeColor();

        // Sync toggle states in settings panel
        const settingsToggle = _deps.getElementById(DOM_IDS.DARK_MODE_TOGGLE);
        const themeToggle = _deps.getElementById(DOM_IDS.DARK_MODE_TOGGLE_THEMES);
        if (settingsToggle) settingsToggle.checked = isDark;
        if (themeToggle) themeToggle.checked = isDark;

        // Update icon
        if (this.elements.quickDarkToggle) {
            this.elements.quickDarkToggle.replaceChildren(createIconElement(isDark ? 'sun' : 'moon'));
            this.elements.quickDarkToggle.title = getLabel(isDark ? 'nav.darkModeHintOff' : 'nav.darkModeHintOn');
        }
        
    }

    /**
     * Open themes panel
     */
    openHistoryModal() {
        const historyManager = this.dependencies.historyManager;
        if (historyManager?.openModal) {
            historyManager.openModal();
        } else {
            console.warn('HistoryManager not available');
            this.dependencies.showNotification(getLabel('notify.historyNotAvailable'), 'warning');
        }
    }

    /**
     * Open the cleared tasks modal
     */
    openClearedTasksModal() {
        // Cleared Tasks is now a tab within the History modal
        const historyManager = this.dependencies.historyManager;
        if (historyManager?.openModal) {
            historyManager.openModal('cleared');
        } else {
            console.warn('HistoryManager not available');
            this.dependencies.showNotification(getLabel('notify.clearedTasksNotAvailable'), 'warning');
        }
    }

    /**
     * Open the achievements modal
     */
    openAchievementsModal() {
        const achievementsManager = this.dependencies.achievementsManager;
        if (achievementsManager?.openModal) {
            achievementsManager.openModal();
        } else {
            console.warn('AchievementsManager not available');
            this.dependencies.showNotification(getLabel('notify.achievementsNotAvailable'), 'warning');
        }
    }

    /**
     * Get visibility status for history/achievements buttons
     * @returns {Object} { showHistory, showAchievements, achievementCount }
     */
    getFeatureButtonsVisibility() {
        const AppState = this.dependencies.AppState;
        if (!AppState?.isReady?.()) {
            return { showHistory: false, showAchievements: true, achievementCount: 0 };
        }

        const state = AppState.get();
        const activeCycleId = getActiveRoutineId(state);
        const cycle = activeCycleId ? getRoutine(state, activeCycleId) : null;

        // History button: show if there are any events OR any cleared tasks
        // (Cleared Tasks is now a tab within the History modal)
        const historyEvents = cycle?.history?.events || [];
        const clearedEntries = cycle?.clearedTasks?.entries || [];
        const showHistory = historyEvents.length > 0 || clearedEntries.length > 0;

        // Achievements button: always show, with count
        const achievements = state.achievements?.unlocked || [];
        const achievementCount = achievements.length;

        return {
            showHistory,
            showAchievements: true,
            achievementCount
        };
    }

    // ==========================================
    // 🛠️ UTILITY METHODS
    // ==========================================

    /**
     * Get current state
     */
    getState() {
        return { ...this.state };
    }

    /**
     * Check if stats panel is visible
     */
    isStatsVisible() {
        return this.state.isStatsVisible;
    }

    /**
     * Cleanup event listeners
     */
    destroy() {

        // Release gesture-owned resources (carousel + wheel timeout) — D-03 split
        this._gestures?.destroy();

        // Remove feature button listeners
        if (this._historyClickHandler && this.elements.historyBtn) {
            this.elements.historyBtn.removeEventListener('click', this._historyClickHandler);
            this._historyClickHandler = null;
        }
        if (this._achievementsClickHandler && this.elements.achievementBadgesBtn) {
            this.elements.achievementBadgesBtn.removeEventListener('click', this._achievementsClickHandler);
            this._achievementsClickHandler = null;
        }
        if (this._allRoutinesInfoClickHandler && this.elements.allRoutinesInfoBtn) {
            this.elements.allRoutinesInfoBtn.removeEventListener('click', this._allRoutinesInfoClickHandler);
            this._allRoutinesInfoClickHandler = null;
        }

        // Remove setupUIEvents listeners
        if (this.elements.slideLeft) {
            this.elements.slideLeft.removeEventListener("click", this.boundHandlers.handleSlideLeftClick);
            this.elements.slideLeft.removeEventListener("keydown", this.boundHandlers.handleSlideArrowKeydown);
        }
        if (this.elements.slideRight) {
            this.elements.slideRight.removeEventListener("click", this.boundHandlers.handleSlideRightClick);
            this.elements.slideRight.removeEventListener("keydown", this.boundHandlers.handleSlideArrowKeydown);
        }
        if (this.elements.navDotsContainer) {
            this.elements.navDotsContainer.removeEventListener("click", this.boundHandlers.handleNavPillClick);
        }
        if (this.boundHandlers.handleDotClickWithStop) {
            this.elements.dots.forEach((dot) => {
                dot.removeEventListener("click", this.boundHandlers.handleDotClickWithStop);
            });
        }
        if (this.elements.taskList) {
            this.elements.taskList.removeEventListener("change", this.boundHandlers.handleTaskListChange);
        }
        if (this.elements.addTaskButton) {
            this.elements.addTaskButton.removeEventListener("click", this.boundHandlers.handleAddTaskClick);
        }

        // Remove setupThemeEvents listeners
        this._statsTabsCleanup?.();
        // Remove setupDataReadyListener listeners
        if (this.boundHandlers.handleCycleReady) {
            document.removeEventListener('cycle:ready', this.boundHandlers.handleCycleReady);
        }
        if (this._modeSelectorEl && this.boundHandlers.handleModeSelectorChange) {
            this._modeSelectorEl.removeEventListener('change', this.boundHandlers.handleModeSelectorChange);
            this._modeSelectorEl = null;
        }

        // Clear timers

        for (const id of this._pendingTimers) {
            clearTimeout(id);
        }
        this._pendingTimers = [];

    }

    // ==========================================
    // 🚫 FALLBACK METHODS
    // ==========================================

    fallbackNotification(message, type, duration) {
    }

    fallbackOverlayCheck() {
        // Basic overlay check
        const overlaySelectors = [
            DOM_SELECTORS.MENU_CONTAINER_VISIBLE,
            'dialog.modal[open]',
            `#${DOM_IDS.NOTIFICATION_CONTAINER} ${DOM_SELECTORS.NOTIFICATION}`
        ];
        return overlaySelectors.some(selector => _deps.querySelector(selector));
    }

    /**
     * Get module information
     */
    getModuleInfo() {
        return {
            name: 'StatsPanelManager',
            version: '1.395',
            state: this.getState(),
            elements: Object.keys(this.elements).filter(key => this.elements[key])
        };
    }
}

// ============================================================================
// MODULE INITIALIZATION (for moduleLoader)
// ============================================================================

let statsPanelManager = null;

/**
 * Initialize the stats panel manager (called by moduleLoader)
 * Dynamically loads MILESTONES from constants.js with version cache-busting
 * @param {Object} dependencies - Injected dependencies
 * @returns {Promise<StatsPanelManager>} The initialized instance
 */
export async function initStatsPanel(dependencies = {}) {
    // Load MILESTONES from constants.js dynamically on first init
    if (!MILESTONES) {
        const version = APP_VERSION;

        const constantsMod = await import(`../core/constants.js?v=${version}`);
        MILESTONES = constantsMod.MILESTONES;

    }

    if (statsPanelManager) {
        console.warn('⚠️ StatsPanelManager already initialized');
        return statsPanelManager;
    }

    // Set module-level dependencies first
    setStatsPanelDependencies(dependencies);

    // Create and initialize the manager
    statsPanelManager = new StatsPanelManager(dependencies);

    return statsPanelManager;
}

// ============================================================================
// WRAPPER FUNCTIONS (for moduleLoader provides registration)
// ============================================================================

/**
 * Show the stats panel
 */
export function showStatsPanel() {
    if (!statsPanelManager) {
        console.warn('⚠️ StatsPanelManager not initialized');
        return;
    }
    return statsPanelManager.showStatsPanel();
}

/**
 * Show the task view
 */
export function showTaskView() {
    if (!statsPanelManager) {
        console.warn('⚠️ StatsPanelManager not initialized');
        return;
    }
    return statsPanelManager.showTaskView();
}

/**
 * Update the stats panel
 */
export function updateStatsPanel() {
    if (!statsPanelManager) {
        console.warn('⚠️ StatsPanelManager not initialized');
        return;
    }
    return statsPanelManager.updateStatsPanel();
}

/**
 * Open the history modal
 */
export function openHistoryModal() {
    if (!statsPanelManager) {
        console.warn('⚠️ StatsPanelManager not initialized');
        return;
    }
    return statsPanelManager.openHistoryModal();
}

/**
 * Open the cleared tasks modal
 */
export function openClearedTasksModal() {
    if (!statsPanelManager) {
        console.warn('⚠️ StatsPanelManager not initialized');
        return;
    }
    return statsPanelManager.openClearedTasksModal();
}

/**
 * Open the achievements modal
 */
export function openAchievementsModal() {
    if (!statsPanelManager) {
        console.warn('⚠️ StatsPanelManager not initialized');
        return;
    }
    return statsPanelManager.openAchievementsModal();
}

/**
 * Get feature buttons visibility status
 */
export function getFeatureButtonsVisibility() {
    if (!statsPanelManager) {
        return { showHistory: false, showAchievements: true, achievementCount: 0 };
    }
    return statsPanelManager.getFeatureButtonsVisibility();
}

// DI-pure module (no window.* fallbacks)

// Note: StatsPanelManager class is already exported at declaration
export { statsPanelManager };