/**
 * Help Window Manager Module (DI-Pure)
 *
 * The help window is the pill under the routine (beside it on desktop). It does
 * two jobs:
 *
 *   1. THE STATUS LINE. "6 tasks remaining • 3 cycles completed • ~6 KB", read
 *      from state and redrawn whenever the routine changes.
 *
 *   2. TEMPORARY MESSAGES, one at a time, each for a set time:
 *      the welcome line, "Cycle Complete!", "3 tasks cleared!", a mode's
 *      description, a tip about what the user just touched, a first-use notice,
 *      and now and then a rotating tip. They go through ONE queue (_enqueue):
 *      a more important message takes the window at once, a less important one
 *      waits its turn or is dropped, and nothing overwrites anything else.
 *
 * Three rules every temporary message follows (Dec 2026 audit; before it each
 * message wrote the window directly on its own timer):
 *
 *   - ITS CLOCK STARTS WHEN IT CAN BE SEEN. Behind the loading screen, the
 *     first-run screen, a dialog or the other panel it waits (_isOnScreen).
 *     Measured before: the welcome line lasted 0.1s, and "works offline" played
 *     to the back of the first-run screen.
 *   - THE TASK COUNT IS NEVER STALE UNDER IT. Checking, adding or removing a
 *     task ends it and the status line returns. Only the welcome line and the
 *     two celebrations hold their time.
 *   - THE LAST ONE CAN BE BROUGHT BACK. A tap on the window (or the recall
 *     button, for keyboard and screen readers) dismisses the message showing,
 *     or shows the last informational one again.
 *
 * A PLUGIN MAY OFFER A LINE TO REST ON (ui/helpLineRegistry.js; Task Timer's
 * running cycle time). While it does, the window rests on that line instead of
 * the status line. Temporary messages are unchanged: they take the window for
 * their time and the plugin's line returns after them. A tap then steps on —
 * the plugin's line → the status line → the last message → the plugin's line.
 * The line's element belongs to the plugin, which updates it in place; the
 * window never announces it (a ticking time is not read out every second).
 *
 * @module ui/helpWindowManager
 */

import { createDIModule, optional } from '../core/diBase.js';
import { UI_TIMEOUTS, INTERVALS, LIMITS, DOM_IDS, DOM_SELECTORS, DOM_CLASSES, APP_VERSION, BREAKPOINTS, MEDIA_QUERIES, EVENTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { getIcon as getSvgIcon } from '../utils/icons.js';
import { runsAsInstalledApp } from '../utils/userManualLink.js';
import { getActiveRoutineId, getRoutine, getCycleMode } from '../utils/cycleMode.js';
import { themeWordVars } from '../labels/themeWords.js';
import { announce } from '../utils/announce.js';
import { appShortcutText, undoShortcutText } from '../utils/keyboardNav.js';
import { getHelpLine, setHelpLineListener, isHelpWindowOn } from './helpLineRegistry.js';

// Vertical chrome above/below the task view — MUST match task-list.css
// `max-height: calc(100vh - 385px)` (header + 200px bottom padding). The
// side-layout hysteresis compares content height against the same budget.
const VIEWPORT_CHROME_PX = 385;

// First-use notices (showNotice): label + ICONS name.
const HELP_NOTICES = Object.freeze({
    'offline-ready': { labelKey: 'help.noticeOfflineReady', icon: 'check-circle' },
    'install': { labelKey: 'help.noticeInstall', icon: 'download' }
});

/** Only a plain browser tab needs telling it works offline / can be installed. */
function noticeApplies() {
    if (runsAsInstalledApp()) return false;   // PWA, iOS / Android, desktop
    return !/-extension:$/.test(location.protocol);   // chrome- / moz-extension
}

// Toast message label map for cycle completion
const TOAST_LABEL_MAP = {
    'default': 'help.cycleComplete',
    'greatJob': 'prefs.toastGreatJob',
    'nailed': 'prefs.toastNailed',
    'finished': 'prefs.toastFinished',
};

// Who gets the window when two messages want it: the lower number wins. A
// message that loses either waits its turn (`waits`) or is dropped.
// Messages that give way when a plugin's line ARRIVES while they show (the user
// pressed Play on a task and expects the time, not the rest of a tip). They can
// be brought back with a tap. The welcome line, celebrations and first-use
// notices keep their time: a line that arrives under them shows afterwards.
const YIELDS_TO_NEW_PLUGIN_LINE = Object.freeze(['tip', 'rotating-tip', 'mode']);

const MESSAGE_RANK = Object.freeze({
    celebration: 0,   // "Cycle Complete!", "3 tasks cleared!"
    welcome: 1,       // "Welcome to miniCycle!" ("Welcome back to miniCycle!" for a returning user)
    followUp: 2,      // "Recurring tasks removed", right after a celebration
    mode: 3,          // a mode's description
    tip: 4,           // about what the user just touched (customizer, Focus View exit)
    notice: 5,        // first-use notices ("works offline", "install")
    rotatingTip: 6    // now-and-then tips, only when nothing else is going on
});

// The rotating tips that are not in loading-tips.json: they need the device's
// wording ("Tap" / "Click"), or a condition, or something to do when tapped.
const LABEL_ROTATING_TIPS = Object.freeze([
    {
        id: 'recall',
        labelKey: 'help.tipRecall',
        when: (manager) => manager.hasRecallableMessage,   // only true once there is one
        onTap: (manager) => manager.recallLastMessage(),   // "tap here" does what it says
        recallable: false                                  // or it would become "the last message"
    },
    { id: 'drag-notifications', labelKey: 'help.tipDragNotifications' },
    // How to open a task's buttons depends on the device and on Settings:
    // the three dots when they are on, else hover with a mouse, else a long
    // press (the same three ways the Task Timer's introduction names).
    { id: 'task-buttons', view: 'home', labelKey: () => taskButtonsTipKey() },
    // Press and hold shows an icon's name on a touch screen only.
    { id: 'icon-names', labelKey: 'help.tipIconNames', when: () => !hasHoverPointer() },
    // The search button only exists once the routine has enough tasks.
    {
        id: 'search',
        view: 'home',
        action: 'search',
        labelKey: 'help.tipSearch',
        when: (manager, state) => activeTaskCount(state) >= LIMITS.TASK_SEARCH_MIN_TASKS
    },
    // Not once the Task Timer has been added (requestedEnabled, pluginController).
    {
        id: 'task-timer',
        labelKey: 'help.tipTaskTimer',
        when: (manager, state) => state?.plugins?.taskTimer?.requestedEnabled !== true
    },
    // Keyboard shortcuts, where there is a mouse (and so most likely a keyboard).
    {
        id: 'focus-shortcut',
        view: 'home',
        labelKey: 'help.tipFocusShortcut',
        vars: () => ({ focusKeys: appShortcutText('F') }),
        when: () => hasHoverPointer()
    },
    {
        id: 'undo-shortcuts',
        labelKey: 'help.tipUndoShortcuts',
        vars: () => ({ undoKeys: undoShortcutText('undo'), redoKeys: undoShortcutText('redo'), steps: LIMITS.UNDO_STACK }),
        when: () => hasHoverPointer()
    },
    // Focus View's own tips. The Help window shows on its Routine tab.
    { id: 'focus-move', view: 'focus', labelKey: 'help.tipFocusMove' },
    { id: 'focus-leave', view: 'focus', labelKey: 'help.tipFocusLeave' },
    { id: 'focus-menu', view: 'focus', labelKey: 'help.tipFocusMenu' },
    { id: 'focus-task-tab', view: 'focus', labelKey: 'help.tipFocusTaskTab', onTap: () => openTaskTab() }
]);

/** Open Focus View's Task tab, as a tap on its tab in the switcher does. */
function openTaskTab() {
    document.querySelector(DOM_SELECTORS.FOCUS_TASK_DOT)?.click();
}

/** The ids of the tips kept here, so the tips file cannot reuse one (tests). */
export const LABEL_ROTATING_TIP_IDS = Object.freeze(LABEL_ROTATING_TIPS.map((tip) => tip.id));

/** A mouse or trackpad that can hover (task buttons show on hover then). */
function hasHoverPointer() {
    return typeof window.matchMedia === 'function' && window.matchMedia(MEDIA_QUERIES.HOVER_POINTER).matches;
}

/**
 * The label for "how to open a task's buttons" on this device.
 * @returns {string}
 */
function taskButtonsTipKey() {
    const settings = _deps.AppState?.get?.()?.settings || {};
    if (settings.showThreeDots === true) return 'help.tipTaskButtonsThreeDots';
    return hasHoverPointer() ? 'help.tipTaskButtonsHover' : 'help.tipTaskButtonsLongPress';
}

/**
 * How many tasks the open routine has (from state, never the DOM).
 * @param {Object|null} state
 * @returns {number}
 */
function activeTaskCount(state) {
    if (!state) return 0;
    const routine = getRoutine(state, getActiveRoutineId(state));
    return Array.isArray(routine?.tasks) ? routine.tasks.length : 0;
}

// Same file the loading screen and the Tips archive read (features/tipArchive.js
// explains why it is root-absolute and outside the label system). Its
// "helpWindow" list names the inApp lines this window also shows.
const TIPS_URL = '/modules/labels/loading-tips.json';

// The Task tab's one-time introduction (_maybeIntroduceTaskTab).
const TASK_TAB_NOTICE_KEY = 'notice:task-tab';
let rotatingTipPool = null;      // [{ id, tip, action? }] once loaded; [] if the file could not be read
let rotatingTipPoolLoading = null;

// Storage utilities - dynamically loaded to avoid ES module cache issues
let getObjectSizeBytes, formatBytes;

function escapeHtml(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/\//g, '&#x2F;');
}

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('HelpWindowManager', {
    AppState: optional(null),
    safeAddEventListener: optional(null),
    getModal: optional(null),
    showNotification: optional(null)
});

// Late-binding deps via Proxy (standard: _deps with underscore prefix)
/** @type {{AppState: Object|null, safeAddEventListener: Function|null, getModal: Function|null, showNotification: Function|null}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Set dependencies for HelpWindowManager.
 * @param {Object} dependencies - Injected dependencies
 * @returns {void}
 */
export function setHelpWindowManagerDependencies(dependencies) {
    di.setDependencies(dependencies);
}

/**
 * A temporary message, as _enqueue() takes it.
 * @typedef {Object} HelpMessage
 * @property {string} kind - what it is ('welcome', 'celebration', 'mode', …); see activeMessageKind
 * @property {string} key - the same message asked for twice has the same key (the second ask is ignored)
 * @property {number} rank - a MESSAGE_RANK value
 * @property {number} durationMs - how long it stays once it can be seen
 * @property {Function} render - () => trusted HTML for the message area (called again when labels change)
 * @property {boolean} [sticky] - holds its time even when the task count changes (welcome, celebrations)
 * @property {boolean} [waitsToBeSeen=true] - false: its clock starts at once (celebrations belong to the moment)
 * @property {number} [maxWaitMs] - dropped after waiting this long unseen; absent = waits as long as it takes
 * @property {boolean} [waits] - queues behind a more important message; absent = dropped
 * @property {boolean} [replacesSameRank] - takes the window from a different message of its own rank
 * @property {boolean} [requeue] - if a more important message takes the window, it comes back afterwards
 * @property {boolean} [routineBound] - about the open routine: gone when the routine is switched
 * @property {boolean} [recallable] - can be brought back with a tap after it has gone
 * @property {boolean} [announce] - spoken to screen readers when it is seen
 * @property {boolean} [marksTaskView] - puts MODE_DESCRIPTION_VISIBLE on #task-view while it shows
 * @property {Function} [toastFallback] - () => text for a notification when the Help window is switched off
 * @property {Function} [onSeen] - runs once, when its clock starts (not for a recalled copy)
 * @property {Function} [onTap] - what a tap on the window does while it shows; absent = dismiss it
 */

/**
 * Manages the help window UI component.
 */
export class HelpWindowManager {
    constructor() {
        this.helpWindow = _deps.getModal('help');
        this.currentMessage = null;
        this._currentPartsKey = null;
        this.initialized = false;
        this.sideLayoutEnabled = false;
        this._pendingTimeouts = [];
        this._customizerTipShownOnHover = false;
        this._focusExitTipShownOnHover = false;
        this._startedAt = Date.now();   // page load, for UI_TIMEOUTS.HELP_CUSTOMIZER_HOVER_GRACE

        // Temporary messages: the one showing, the ones waiting, and the last
        // informational one (for recall).
        /** @type {HelpMessage|null} */
        this._active = null;
        /** @type {HelpMessage[]} */
        this._queue = [];
        /** @type {HelpMessage|null} */
        this._last = null;
        this._activeTimer = null;
        this._onScreenPoll = null;

        // A plugin's line to rest on instead of the status line (Task Timer's
        // running cycle time; ui/helpLineRegistry.js), and whether the user
        // tapped across to the status line while it is offered.
        /** @type {{def: Object, element: HTMLElement}|null} */
        this._pluginLine = null;
        this._restOnStatus = false;

        // Rotating tips
        this._lastInputAt = Date.now();
        this._lastRotatingTipAt = 0;
        this._rotatingTipInterval = null;
        this._rotatingTipStart = Math.floor(Math.random() * 100);   // where this visit starts in the pool
        this._unsavedTipShows = {};   // showings not yet written to settings.helpTipShows
        this._taskTabIntroState = null;   // null | 'queued' | 'found' (not saved yet) | 'saved'

        this.init();
    }

    /**
     * Check if help window should be in side layout (desktop only, task list overflowing)
     * When task list reaches max height and starts scrolling, move help window to side
     * to give more vertical space to the task list
     */
    updateSideLayout() {
        const taskView = document.getElementById(DOM_IDS.TASK_VIEW);
        const taskListContainer = document.querySelector(DOM_SELECTORS.TASK_LIST_CONTAINER);

        if (!taskView || !taskListContainer) return;

        // Only apply on desktop (1024px+)
        const isDesktop = window.innerWidth >= BREAKPOINTS.DESKTOP_MIN;

        if (!isDesktop) {
            // On mobile/tablet, always use bottom layout
            if (this.sideLayoutEnabled) {
                this.sideLayoutEnabled = false;
                taskView.classList.remove(DOM_CLASSES.HELP_WINDOW_SIDE);
            }
            return;
        }

        // Calculate if content would overflow at the normal (smaller) max-height
        // Normal max-height is calc(100vh - 385px), side layout is calc(100vh - 250px)
        // Difference is 135px - so if content exceeds visible + 135px buffer, keep side layout
        const scrollHeight = taskListContainer.scrollHeight;
        const clientHeight = taskListContainer.clientHeight;
        const isOverflowing = scrollHeight > clientHeight;

        // Use hysteresis to prevent flip-flopping:
        // - Enable when overflowing
        // - Disable only when content fits comfortably (with buffer)
        const bufferPx = 100; // Buffer to prevent rapid toggling

        let shouldEnableSideLayout;
        if (this.sideLayoutEnabled) {
            // Currently in side layout - only disable if content fits with buffer
            // Check against the smaller max-height threshold
            const normalMaxHeight = window.innerHeight - VIEWPORT_CHROME_PX;
            shouldEnableSideLayout = scrollHeight > (normalMaxHeight - bufferPx);
        } else {
            // Currently in bottom layout - enable if overflowing
            shouldEnableSideLayout = isOverflowing;
        }

        if (shouldEnableSideLayout !== this.sideLayoutEnabled) {
            this.sideLayoutEnabled = shouldEnableSideLayout;
            taskView.classList.toggle(DOM_CLASSES.HELP_WINDOW_SIDE, shouldEnableSideLayout);
        }
    }

    init() {
        if (this.initialized) {
            console.warn('⚠️ HelpWindowManager already initialized');
            return;
        }
        if (!this.helpWindow) return;

        this.initialized = true;

        this._ensureStructure();
        this.helpWindow.classList.add(DOM_CLASSES.SHOW);
        this.setupEventListeners();

        // The welcome line holds the window until it has been ON SCREEN for
        // UI_TIMEOUTS.HELP_WELCOME; the status line is drawn when it ends.
        // (Until Dec 2026 its 3s ran from boot, behind the loading screen, and
        // the first task to draw replaced it: measured 0.06-0.13s on screen.)
        // A returning user is greeted "Welcome back": the app opened on saved
        // data, which a first run has not got yet (AppState is ready only once
        // the first-run screen saves a routine). The owner's call, Dec 2026.
        const welcomeKey = _deps.AppState?.isReady?.() === true ? 'help.welcomeBack' : 'help.welcome';
        this.currentMessage = getLabel(welcomeKey);
        const welcomed = this._enqueue({
            kind: 'welcome',
            key: 'welcome',
            rank: MESSAGE_RANK.welcome,
            durationMs: UI_TIMEOUTS.HELP_WELCOME,
            sticky: true,
            render: () => `<p>${escapeHtml(getLabel(welcomeKey))}</p>`
        });
        if (!welcomed) this._restoreConstantMessage();   // the window is switched off: keep its status line current underneath

        this._loadRotatingTips();
    }

    /**
     * The window's fixed parts: the message area this module rewrites, and the
     * recall button. Until Dec 2026 every message replaced the window's whole
     * innerHTML, which also threw out the drag handle taskViewLayoutManager
     * keeps in here (it re-added it each time; a keyboard user on it lost focus).
     * @returns {HTMLElement|null} the message area
     * @private
     */
    _ensureStructure() {
        const el = this.helpWindow;
        if (!el) return null;

        const own = (cls) => Array.from(el.children).find((child) => child.classList.contains(cls)) || null;
        let content = own(DOM_CLASSES.HELP_WINDOW_CONTENT);
        let recall = own(DOM_CLASSES.HELP_WINDOW_RECALL);
        const handle = own(DOM_CLASSES.TVL_HANDLE);

        if (!content) {
            // First run, or something replaced the window's markup: keep the
            // handle and the recall button, drop the rest.
            Array.from(el.childNodes).forEach((node) => {
                if (node !== recall && node !== handle) node.remove();
            });
            content = document.createElement('div');
            content.className = DOM_CLASSES.HELP_WINDOW_CONTENT;
            el.insertBefore(content, el.firstChild);
        }
        if (!recall) {
            recall = document.createElement('button');
            recall.type = 'button';
            recall.className = DOM_CLASSES.HELP_WINDOW_RECALL;
            recall.hidden = true;
            recall.innerHTML = `<span class="icon" aria-hidden="true">${getSvgIcon('history')}</span>`;
            content.after(recall);
        }

        this._content = content;
        this._recallBtn = recall;
        return content;
    }

    /**
     * Write the message area.
     * @param {string} html - trusted markup (labels, ICONS, escaped text)
     * @param {{fade?: boolean}} [opts] - fade the new message in: only when the
     *   KIND of message changes, never for the status line recounting
     * @returns {void}
     * @private
     */
    _setContent(html, { fade = false } = {}) {
        if (!this.helpWindow) return;
        let content = this._content;
        if (!content || content.parentElement !== this.helpWindow) content = this._ensureStructure();
        if (!content) return;

        content.innerHTML = html;
        this._fadeContent(content, fade);
    }

    /**
     * Put a plugin's own element in the message area (ui/helpLineRegistry.js).
     * The element is the plugin's: it is moved in, never copied or rewritten,
     * so the plugin keeps updating it in place.
     * @param {HTMLElement} element
     * @param {{fade?: boolean}} [opts]
     * @returns {void}
     * @private
     */
    _setContentElement(element, { fade = false } = {}) {
        if (!this.helpWindow) return;
        let content = this._content;
        if (!content || content.parentElement !== this.helpWindow) content = this._ensureStructure();
        if (!content) return;

        content.replaceChildren(element);
        this._fadeContent(content, fade);
    }

    /** One fade-in of the message area, or none. @private */
    _fadeContent(content, fade) {
        content.classList.remove(DOM_CLASSES.HELP_WINDOW_FADE);
        if (fade) {
            // Reading a layout value between the two class writes restarts the
            // animation; its length is --transition-normal, so it is 0 under
            // reduced motion.
            void content.offsetWidth;
            content.classList.add(DOM_CLASSES.HELP_WINDOW_FADE);
        }
    }

    setupEventListeners() {
        // ✅ FIX: Only set up handlers once - idempotency guard to prevent accumulation
        if (this._eventListenersInitialized) {
            return;
        }
        this._eventListenersInitialized = true;

        // Use injected safeAddEventListener (strict DI - no fallback)
        const safeAdd = _deps.safeAddEventListener;

        // Listen for checkbox changes on tasks
        this._changeHandler = (e) => {
            // Guard: e.target may not have closest() if event dispatched on document
            if (e.target?.type === 'checkbox' && e.target?.closest?.(DOM_SELECTORS.TASK)) {
                this._pendingTimeouts.push(setTimeout(() => {
                    this.updateConstantMessage();
                }, UI_TIMEOUTS.HELP_STATUS_AFTER_CHANGE));
            }
        };
        safeAdd(document, 'change', this._changeHandler);

        // Listen for click events on tasks
        this._clickHandler = (e) => {
            // Guard: e.target may not have closest() if event dispatched on document
            if (e.target?.closest?.(DOM_SELECTORS.TASK)) {
                this._pendingTimeouts.push(setTimeout(() => {
                    this.updateConstantMessage();
                }, UI_TIMEOUTS.HELP_STATUS_AFTER_CLICK));
            }
        };
        safeAdd(document, 'click', this._clickHandler);

        // A task's +/- button opens the customizer: that is what the customizer
        // tip teaches, so its uses are what retire the tip. In the CAPTURE
        // phase: the button's own handler stops the click from bubbling
        // (taskButtons.js), so a listener like the one above never hears it.
        this._customizeClickHandler = (e) => {
            const button = e.target?.closest?.(DOM_SELECTORS.CUSTOMIZE_BTN);
            if (button && button.closest(DOM_SELECTORS.TASK)) this._recordCustomizerOpen();
        };
        document.addEventListener('click', this._customizeClickHandler, true);

        // Listen for task list mutations (task additions/deletions)
        const taskList = document.getElementById(DOM_IDS.TASK_LIST);
        if (taskList) {
            // Disconnect previous observer if re-initialized
            if (this._taskListObserver) {
                this._taskListObserver.disconnect();
            }

            this._taskListObserver = new MutationObserver((mutations) => {
                let shouldUpdate = false;

                mutations.forEach(mutation => {
                    if (mutation.type === 'childList' &&
                        (mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0)) {
                        shouldUpdate = true;
                    }
                });

                if (shouldUpdate) {
                    this._pendingTimeouts.push(setTimeout(() => {
                        this.updateConstantMessage();
                        this.updateSideLayout();
                    }, UI_TIMEOUTS.HELP_STATUS_AFTER_MUTATION));
                }
            });

            this._taskListObserver.observe(taskList, {
                childList: true,
                subtree: true
            });
        }

        // Listen for window resize to update side layout
        this._resizeHandler = () => {
            this.updateSideLayout();
        };
        // Debounce resize handler — stored as instance property for cleanup
        this._debouncedResizeHandler = () => {
            clearTimeout(this._resizeTimeout);
            this._resizeTimeout = setTimeout(this._resizeHandler, UI_TIMEOUTS.RESIZE_DEBOUNCE);
        };
        window.addEventListener('resize', this._debouncedResizeHandler);

        // Initial side layout check after a delay (tasks may still be loading)
        this._pendingTimeouts.push(setTimeout(() => {
            this.updateSideLayout();
        }, UI_TIMEOUTS.HELP_SIDE_LAYOUT_SETTLE));

        // Listen for custom events
        this._taskCompletedHandler = () => {
            this.updateConstantMessage();
        };
        safeAdd(document, 'taskCompleted', this._taskCompletedHandler);

        this._tasksResetHandler = () => {
            this.updateConstantMessage();
        };
        safeAdd(document, 'tasksReset', this._tasksResetHandler);

        // The status line is read from state, so a change to state is the one
        // trigger that cannot be missed (an undo, an import, a recurring task
        // arriving). One re-read per burst of saves.
        this._stateHandler = () => {
            if (this._stateUpdateTimer) return;
            this._stateUpdateTimer = setTimeout(() => {
                this._stateUpdateTimer = null;
                this.updateConstantMessage();
            }, UI_TIMEOUTS.HELP_STATUS_AFTER_CHANGE);
        };
        const appState = _deps.AppState;
        if (appState && typeof appState.subscribe === 'function') {
            appState.subscribe('helpWindowManager', this._stateHandler);
            this._subscribedTo = appState;
        }

        // A plugin's line came, went or changed kind: look again now rather
        // than at the next state change (ui/helpLineRegistry.js).
        setHelpLineListener(() => this.updateConstantMessage());

        // A tap on the window dismisses the message showing, or brings the last
        // one back. The recall button (keyboard, screen readers) is inside the
        // window, so its click arrives here too. Not the drag handle: that is
        // taskViewLayoutManager's, and it swallows the click that ends a drag.
        // Not a button inside a plugin's line either: that is the plugin's.
        this._activateHandler = (e) => {
            if (e.target?.closest?.(`.${DOM_CLASSES.TVL_HANDLE}`)) return;
            if (e.target?.closest?.(DOM_SELECTORS.HELP_LINE_CONTROL)) return;
            this._activate();
        };
        this.helpWindow.addEventListener('click', this._activateHandler);

        // Rotating tips wait for the user to pause: any tap, click or key
        // press restarts the wait.
        this._inputHandler = () => {
            this._lastInputAt = Date.now();
            this._saveRotatingTipShows();
            this._saveTaskTabIntroduced();
        };
        document.addEventListener('pointerdown', this._inputHandler, true);
        document.addEventListener('keydown', this._inputHandler, true);
        this._rotatingTipInterval = setInterval(() => {
            this._maybeIntroduceTaskTab();
            this._maybeShowRotatingTip();
        }, INTERVALS.HELP_ROTATING_TIP_CHECK);

        // The Task tab's one-time introduction: offered when Focus View opens
        // or the view changes, and settled when the user opens the tab.
        this._carouselHandler = (e) => {
            if (e.detail?.id === DOM_IDS.FOCUS_TASK_PANEL) this._taskTabFound();
            else this._maybeIntroduceTaskTab();
        };
        this._focusOnHandler = () => this._maybeIntroduceTaskTab();
        document.addEventListener(EVENTS.PANEL_CAROUSEL_CHANGED, this._carouselHandler);
        document.addEventListener(EVENTS.FOCUS_MODE_ACTIVATED, this._focusOnHandler);
        // The status line names the button to press, which differs between the
        // views (_allCompleteNextStep): redraw it when the view changes.
        this._viewChangeHandler = () => this.updateConstantMessage();
        document.addEventListener(EVENTS.FOCUS_MODE_ACTIVATED, this._viewChangeHandler);
        document.addEventListener(EVENTS.FOCUS_MODE_DEACTIVATED, this._viewChangeHandler);
    }

    // ── the status line ──────────────────────────────────────────────────────

    /**
     * Redraw the status line from scratch (also after a temporary message).
     *
     * Dropping `_currentPartsKey` is the point: updateConstantMessage() skips
     * the redraw when the recomputed key matches, and a temporary message
     * leaves the key describing the status line from BEFORE it. Measured Oct
     * 2026: the customizer tip was still up 25s after its 10s ran out, because
     * pressing three-dots changes nothing the status line reports.
     * @param {{fade?: boolean}} [opts]
     * @returns {void}
     */
    _restoreConstantMessage({ fade = false } = {}) {
        this.currentMessage = null;
        this._currentPartsKey = null;
        this._fadeNextStatus = fade;
        this.updateConstantMessage();
        this._fadeNextStatus = false;
    }

    /**
     * Re-read the routine. With the status line showing, redraw it if anything
     * it reports changed. With a temporary message showing, end that message
     * if the task count moved (so the count is never stale under it) — unless
     * it is one that holds its time (the welcome line, a celebration). A tip
     * or a mode description also ends when a plugin's line arrives under it
     * (YIELDS_TO_NEW_PLUGIN_LINE).
     *
     * While a plugin offers a line (ui/helpLineRegistry.js) the window rests
     * on that instead, unless the user tapped across to the status line.
     * @returns {void}
     */
    updateConstantMessage() {
        if (this._active) {
            const countMoved = !this._active.sticky && this._active.countsAtShow !== this._countsKey();
            const lineArrived = !this._active.lineAtShow
                && YIELDS_TO_NEW_PLUGIN_LINE.includes(this._active.kind)
                && !!this._findPluginLine();
            if (countMoved || lineArrived) this._finishActive();
            return;
        }

        const wasOffered = !!this._pluginLine;
        this._pluginLine = this._findPluginLine();
        // Nothing to step back to: the next line a plugin offers shows itself.
        if (!this._pluginLine) this._restOnStatus = false;
        // Also while one stays offered: what a tap on it does can change
        // (Task Timer's line turns into a question).
        if (wasOffered || this._pluginLine) this._syncRecallControl();

        if (this._pluginLine && !this._restOnStatus) {
            const { def, element } = this._pluginLine;
            const lineKey = `plugin-line|${def.id}`;
            // The element check matters: a plugin may hand back a new one.
            if (lineKey !== this._currentPartsKey || element.parentElement !== this._content) {
                this._currentPartsKey = lineKey;
                this.currentMessage = null;
                this._setContentElement(element, { fade: this._fadeNextStatus === true });
            }
            return;
        }

        const parts = this.getCurrentStatusMessage();
        const partsKey = `${parts.icon}|${parts.body}|${parts.cta}|${parts.ctaIcon}|${parts.size}`;

        if (partsKey !== this._currentPartsKey) {
            this._currentPartsKey = partsKey;
            this.currentMessage = parts;
            this._renderStatusContent(parts, { fade: this._fadeNextStatus === true });
        }
    }

    /**
     * Re-render the current help window content with fresh labels.
     * Called when the vocabulary theme changes so themed labels update
     * whichever message is showing. A temporary message keeps its clock.
     */
    refreshLabels() {
        if (!this.helpWindow) return;

        if (this._active) {
            this._setContent(this._active.render());
            return;
        }

        // Force re-evaluation of the constant message by clearing the cache
        this._restoreConstantMessage();
    }

    /**
     * What the status line reports, read from state (never from the page: the
     * page holds only what is drawn right now). Before state is ready every
     * figure is zero.
     * @returns {{total: number, completed: number, cycleCount: number, cleared: number, isToDo: boolean, mode: string, size: string}}
     * @private
     */
    _statusFacts() {
        const facts = { total: 0, completed: 0, cycleCount: 0, cleared: 0, isToDo: false, mode: 'auto', size: '' };
        const routine = this._openRoutine();
        if (!routine) return facts;

        Object.assign(facts, this._taskCounts(routine));
        facts.cycleCount = routine.cycleCount || 0;
        facts.cleared = routine.clearedTasks?.totalCleared || 0;
        facts.isToDo = routine.deleteCheckedTasks === true;
        facts.mode = getCycleMode(routine);
        // Routine size = routine data only (~ indicates estimate).
        // Undo cache deliberately excluded — it's a separate transient
        // store, and including it made this figure disagree with the
        // manual's 1–5 KB claim (drift-review C-09).
        facts.size = `~${formatBytes(getObjectSizeBytes(routine))}`;
        return facts;
    }

    /**
     * The plugin line to rest on for the open routine, or null: none is
     * registered, the plugin has nothing to show now, or the window is off.
     * @returns {{def: Object, element: HTMLElement}|null}
     * @private
     */
    _findPluginLine() {
        const appState = _deps.AppState;
        if (!appState || typeof appState.isReady !== 'function' || !appState.isReady()) return null;
        const state = appState.get();
        if (!isHelpWindowOn(state)) return null;
        return getHelpLine(state, getActiveRoutineId(state));
    }

    /** The open routine as state has it, or null before state is ready. @private */
    _openRoutine() {
        const appState = _deps.AppState;
        if (!appState || typeof appState.isReady !== 'function' || !appState.isReady()) return null;
        const state = appState.get();
        return (state && getRoutine(state, getActiveRoutineId(state))) || null;
    }

    /** @private */
    _taskCounts(routine) {
        const tasks = routine && Array.isArray(routine.tasks) ? routine.tasks : [];
        return { total: tasks.length, completed: tasks.filter((task) => task && task.completed === true).length };
    }

    /** The task count a temporary message was shown against. @private */
    _countsKey() {
        const counts = this._taskCounts(this._openRoutine());
        return `${counts.total}|${counts.completed}`;
    }

    /**
     * What to press when every task is checked, naming the button on screen:
     * Home View's Complete Cycle / Clear Completed Tasks, or in Focus View its
     * round button by its caption (one line, as its Switch Mode dialog does —
     * focusMode._bindModeDescription). null in Auto Cycle, which resets itself.
     * @param {string} mode - getCycleMode()
     * @returns {string|null}
     * @private
     */
    _allCompleteNextStep(mode) {
        if (mode !== 'manual' && mode !== 'todo') return null;
        const isToDo = mode === 'todo';
        const inFocusView = document.body.classList.contains(DOM_CLASSES.FOCUS_MODE);
        const buttonKey = inFocusView
            ? (isToDo ? 'focusMode.clearActionLabel' : 'focusMode.cycleActionLabel')
            : (isToDo ? 'action.clearCompletedTasks' : 'action.completeCycle');
        const button = getLabel(buttonKey).replace(/\s*\n\s*/g, ' ');
        return getLabel(isToDo ? 'help.allCompleteNextTodo' : 'help.allCompleteNextCycle', { vars: themeWordVars({ button }) });
    }

    /**
     * Build the parts of the current status message.
     * Returns a structured object so the renderer can wrap the leading
     * icon and the storage-size suffix in their own spans (used by
     * focus mode to hide them via CSS).
     * @returns {{icon: string, body: string, cta: string, ctaIcon?: string, size: string}}
     */
    getCurrentStatusMessage() {
        const { total: totalTasks, completed: completedTasks, cycleCount, cleared: clearedTasksCount, isToDo: isToDoMode, mode, size: routineSize } = this._statusFacts();
        const remaining = totalTasks - completedTasks;

        // Mode-aware progress text: show cleared tasks in To-Do mode, cycles in other modes
        const progressText = isToDoMode
            ? getLabel('help.progressCleared', { vars: { count: clearedTasksCount, taskWord: getLabel('noun.task', { count: clearedTasksCount }) } })
            : getLabel('help.progressCycles', { vars: { count: cycleCount, cycleWord: getLabel('noun.cycle', { count: cycleCount }) } });

        // The progress phrase's icon: the cycle arrows for "N cycles completed",
        // the broom for To-Do's "N tasks cleared". Only when the CTA IS that
        // phrase — the first-time prompts ("Complete your first cycle!") have none.
        const progressIcon = isToDoMode ? 'broom' : 'mode-auto';

        // Return parts for different constant messages based on state.
        // `icon` is a NAME in the ICONS registry (utils/icons.js); the
        // renderer looks it up, so only the trusted SVG set reaches innerHTML.
        // `body` is the preamble (e.g. "3 tasks remaining"); `cta` is the
        // post-bullet phrase (e.g. "Complete your first cycle!"). The
        // renderer joins them with " • " and keeps `cta` together so when the
        // line wraps it breaks at the bullet rather than splitting the
        // call-to-action mid-phrase.
        if (totalTasks === 0) {
            return { icon: 'edit', body: getLabel('help.addFirstTask'), cta: progressText, ctaIcon: progressIcon, size: routineSize };
        }

        if (remaining === 0 && totalTasks > 0) {
            // Manual Cycle and To-Do wait for a press: say which, in place of
            // the progress count (Dec 2026 review: "All tasks complete! • 3
            // cycles completed" left the next step to be found). Auto Cycle
            // resets by itself and keeps the count.
            const nextStep = this._allCompleteNextStep(mode);
            return {
                icon: 'trophy',
                body: getLabel('help.allComplete', { vars: themeWordVars() }),
                cta: nextStep || progressText,
                ctaIcon: nextStep ? (mode === 'todo' ? 'broom' : 'mode-auto') : progressIcon,
                size: routineSize
            };
        }

        const remainingText = getLabel('help.tasksRemaining', { vars: { remaining, taskWord: getLabel('noun.task', { count: remaining }) } });

        // First-time message for either mode
        if (isToDoMode && clearedTasksCount === 0) {
            return { icon: 'list', body: remainingText, cta: getLabel('help.clearFirst', { vars: themeWordVars() }), size: routineSize };
        }
        if (!isToDoMode && cycleCount === 0) {
            return { icon: 'list', body: remainingText, cta: getLabel('help.completeFirst', { vars: themeWordVars() }), size: routineSize };
        }

        // Show progress and cycle count or cleared tasks
        return { icon: 'list', body: remainingText, cta: progressText, ctaIcon: progressIcon, size: routineSize };
    }

    /**
     * Render structured status parts inside the help window.
     * Wraps the leading icon and storage-size in dedicated spans so
     * focus mode can strip them via CSS (.help-window-icon / .help-window-size).
     * Each dynamic part is escaped individually for XSS safety (Fix #40);
     * the icon is an ICONS name, looked up rather than escaped — a name not
     * in the registry draws nothing.
     * @param {{icon: string, body: string, cta?: string, ctaIcon?: string, size: string}} parts
     * @param {{fade?: boolean}} [opts]
     * @returns {void}
     */
    _renderStatusContent(parts, { fade = false } = {}) {
        if (!this.helpWindow) return;

        const iconSvg = parts.icon ? getSvgIcon(parts.icon) : '';
        const iconHtml = iconSvg
            ? `<span class="icon help-window-icon" aria-hidden="true">${iconSvg}</span> `
            : '';
        // Preamble, CTA and size each get their own span. The CTA and the
        // size are single units for line breaking (buttons.css), so a line
        // that wraps breaks BEFORE one of them, at its bullet, never inside
        // it: "~6" and "KB" used to land on different lines (Dec 2026). The
        // space before each is OUTSIDE its span — that space is the break
        // opportunity — and the bullet is inside, so it travels with it.
        // The preamble itself may wrap: in the 230px desktop column a long
        // one has no other break opportunity and used to run past the box.
        const bodyHtml = `<span class="help-window-body">${escapeHtml(parts.body)}</span>`;
        const ctaSvg = parts.ctaIcon ? getSvgIcon(parts.ctaIcon) : '';
        const ctaIconHtml = ctaSvg ? `<span class="icon help-window-cta-icon" aria-hidden="true">${ctaSvg}</span> ` : '';
        const ctaHtml = parts.cta
            ? ` <span class="help-window-cta">• ${ctaIconHtml}${escapeHtml(parts.cta)}</span>`
            : '';
        const sizeHtml = parts.size
            ? ` <span class="help-window-size">• <span class="icon" aria-hidden="true">${getSvgIcon('save')}</span> ${escapeHtml(parts.size)}</span>`
            : '';

        this._setContent(`<p>${iconHtml}${bodyHtml}${ctaHtml}${sizeHtml}</p>`, { fade });
    }

    /**
     * Put one plain line in the window.
     * @param {string} message - plain text (escaped here)
     * @returns {void}
     */
    updateContent(message) {
        if (!this.helpWindow) return;
        this._setContent(`<p>${escapeHtml(message)}</p>`);
    }

    // ── temporary messages: the queue ────────────────────────────────────────

    /** What kind of temporary message is showing, or null for the status line. */
    get activeMessageKind() {
        return this._active ? this._active.kind : null;
    }

    /** Is there a message a tap would bring back? */
    get hasRecallableMessage() {
        return !!this._last;
    }

    /**
     * Ask for a temporary message. The single way in: every show*() below
     * builds a HelpMessage and hands it here.
     * @param {HelpMessage} message
     * @returns {boolean} true if it is showing or waiting its turn
     * @private
     */
    _enqueue(message) {
        if (!this.helpWindow) return false;

        if (!this._windowEnabled()) {
            // The user turned the Help window off. A first-use notice still
            // has to reach them; everything else has no other home (a mode
            // switch already raises its own notification).
            if (message.toastFallback && typeof _deps.showNotification === 'function') {
                _deps.showNotification(message.toastFallback(), 'info', message.durationMs);
            }
            return false;
        }

        const active = this._active;
        if (!active) {
            this._show(message);
            return true;
        }
        if (message.key === active.key) return false;   // already showing: it keeps its clock

        const takesOver = message.rank < active.rank ||
            (message.rank === active.rank && message.replacesSameRank === true);
        if (takesOver) {
            this._clearActiveTimers();
            this._unmarkTaskView(active);
            if (active.requeue && message.rank < active.rank) this._queueInsert(active);
            this._show(message);
            return true;
        }

        if (!message.waits) return false;
        this._queueInsert(message);
        return true;
    }

    /** @private */
    _queueInsert(message) {
        const others = this._queue.filter((queued) => queued.key !== message.key);
        others.push(message);
        // Stable: the more important first, and the order they arrived within a rank.
        others.sort((a, b) => a.rank - b.rank);
        this._queue = others.slice(0, LIMITS.HELP_QUEUE_MAX);
    }

    /** @private */
    _show(message) {
        this._active = message;
        message.seen = false;
        message.shownAt = Date.now();
        message.countsAtShow = this._countsKey();
        message.lineAtShow = !!this._findPluginLine();
        if (message.marksTaskView) {
            document.getElementById(DOM_IDS.TASK_VIEW)?.classList.add(DOM_CLASSES.MODE_DESCRIPTION_VISIBLE);
        }
        this._setContent(message.render(), { fade: true });
        this._syncRecallControl();
        this._armClock();
    }

    /**
     * Start the showing message's clock once it can be seen; until then look
     * again every UI_TIMEOUTS.HELP_ON_SCREEN_POLL.
     * @returns {void}
     * @private
     */
    _armClock() {
        const message = this._active;
        if (!message) return;
        clearTimeout(this._onScreenPoll);
        this._onScreenPoll = null;

        if (message.waitsToBeSeen === false || this._isOnScreen()) {
            message.seen = true;
            if (message.announce) this._announceContent();
            if (message.recallable && !message.recalled) this._last = message;
            if (message.onSeen && !message.recalled) message.onSeen();
            this._syncRecallControl();
            this._activeTimer = setTimeout(() => this._finishActive(), message.durationMs);
            return;
        }
        if (message.maxWaitMs && Date.now() - message.shownAt > message.maxWaitMs) {
            this._finishActive();   // its moment has passed
            return;
        }
        this._onScreenPoll = setTimeout(() => this._armClock(), UI_TIMEOUTS.HELP_ON_SCREEN_POLL);
    }

    /**
     * Can the user see the window right now? Not while the page is in the
     * background, the window is switched off or has no size, it is off the
     * edge (the other panel is open), or something lies on top of its middle:
     * the loading screen, the first-run screen, a dialog and its backdrop.
     * @returns {boolean}
     * @private
     */
    _isOnScreen() {
        const el = this.helpWindow;
        if (!el || !el.isConnected) return false;
        if (document.visibilityState === 'hidden') return false;

        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;

        const top = document.elementFromPoint(x, y);
        return !!top && el.contains(top);
    }

    /** @private */
    _clearActiveTimers() {
        clearTimeout(this._activeTimer);
        clearTimeout(this._onScreenPoll);
        this._activeTimer = null;
        this._onScreenPoll = null;
    }

    /** @private */
    _unmarkTaskView(message) {
        if (message && message.marksTaskView) {
            document.getElementById(DOM_IDS.TASK_VIEW)?.classList.remove(DOM_CLASSES.MODE_DESCRIPTION_VISIBLE);
        }
    }

    /**
     * The showing message is over (its time ran out, the task count moved, the
     * user tapped it): show the next one waiting, or the status line.
     * @returns {void}
     * @private
     */
    _finishActive() {
        const done = this._active;
        this._clearActiveTimers();
        this._active = null;
        this._unmarkTaskView(done);

        const next = this._queue.shift();
        if (next) {
            this._show(next);
            return;
        }

        this._restoreConstantMessage({ fade: true });
        this._syncRecallControl();

        // The one rotating tip that does not wait for a pause: on arriving,
        // right after the welcome line.
        if (done && done.kind === 'welcome') this._maybeShowRotatingTip({ arrival: true });
    }

    /**
     * Drop what belongs to the routine that was open, and re-render for the
     * one that is now. Called on routine switch. Measured Oct 2026: the
     * customizer tip survived a switch, because nothing ended it.
     *
     * The welcome line, a first-use notice and a rotating tip are not about a
     * routine and stay. Safe at any time: with the status line showing and
     * nothing waiting it changes nothing on screen.
     * @returns {void}
     */
    clearTemporaryMessage() {
        this._last = null;
        this._restOnStatus = false;   // a tap across to the status line was about the routine that was open
        this._queue = this._queue.filter((message) => !message.routineBound);
        if (this._active && this._active.routineBound) {
            this._finishActive();
            return;
        }
        this._syncRecallControl();
    }

    /**
     * End the message showing (a tap on it, or the recall button).
     * @returns {boolean} true if there was one
     */
    dismissMessage() {
        if (!this._active) return false;
        this._finishActive();
        return true;
    }

    /**
     * Show the last informational message again, for its normal time.
     * @returns {boolean} true if there was one to show
     */
    recallLastMessage() {
        if (!this._last || this._active) return false;
        // A copy: it must not count as a new showing, and tapping it dismisses.
        return this._enqueue(Object.assign({}, this._last, { recalled: true, onTap: null }));
    }

    /**
     * A tap on the window, or the recall button.
     *
     * A message that is showing is dismissed (or does its own onTap). Without
     * one, a tap brings the last message back. While a plugin offers a line a
     * tap steps on instead: the plugin's line → the status line → the last
     * message (when there is one) → the plugin's line again. The plugin may
     * take the tap on its own line for itself (Task Timer's "the timer was
     * interrupted" line opens its question).
     * @private
     */
    _activate() {
        if (this._active) {
            if (this._active.onTap) this._active.onTap();
            else this.dismissMessage();
            return;
        }

        const line = this._pluginLine;
        if (!line) {
            this.recallLastMessage();
            return;
        }

        if (!this._restOnStatus) {
            if (this._pluginLineTakesTap(line)) return;
            this._restOnStatus = true;
            this._restoreConstantMessage({ fade: true });
            this._syncRecallControl();
            return;
        }

        // From the status line: on to the last message, which ends back on the
        // plugin's line; with no message to show, straight back to it.
        this._restOnStatus = false;
        if (this.recallLastMessage()) return;
        this._restoreConstantMessage({ fade: true });
        this._syncRecallControl();
    }

    /**
     * Let the plugin handle a tap on its own line. A plugin that throws has
     * not handled it.
     * @param {{def: Object}} line
     * @returns {boolean}
     * @private
     */
    _pluginLineTakesTap(line) {
        if (typeof line.def.onTap !== 'function') return false;
        try {
            return line.def.onTap({ routineId: getActiveRoutineId(_deps.AppState.get()) }) === true;
        } catch (error) {
            console.error(`Help line '${line.def.id}' failed to handle a tap`, error);
            return false;
        }
    }

    /**
     * What the recall button says a tap would do right now.
     * @returns {string} A label key
     * @private
     */
    _tapActionLabelKey() {
        if (this._active) return this._active.onTap ? 'help.recallAction' : 'help.dismissAction';
        if (!this._pluginLine) return 'help.recallAction';
        if (this._restOnStatus) return this._last ? 'help.recallAction' : 'help.showPluginLineAction';
        // On the plugin's line: the plugin may take the tap, and then it names it.
        const { def } = this._pluginLine;
        if (typeof def.tapLabelKey === 'function') {
            try {
                const key = def.tapLabelKey({ routineId: getActiveRoutineId(_deps.AppState.get()) });
                if (typeof key === 'string' && key) return key;
            } catch (error) {
                console.error(`Help line '${def.id}' failed to name its tap`, error);
            }
        }
        return 'help.showStatusAction';
    }

    /**
     * Keep the recall button and the window's "a tap does something" look in
     * step with what a tap would do. A message whose clock has not started is
     * behind something (the first-run screen, the loading screen): the button
     * stays hidden until it can be seen, or Tab would reach a control under
     * the screen on top (caught by the first-run journey, Dec 2026).
     * @returns {void}
     * @private
     */
    _syncRecallControl() {
        if (!this.helpWindow) return;
        // With a plugin's line offered a tap always does something: it steps on.
        const actionable = (!!this._active && this._active.seen === true) || !!this._last
            || (!this._active && !!this._pluginLine);
        this.helpWindow.classList.toggle(DOM_CLASSES.HELP_WINDOW_ACTIONABLE, actionable);
        if (this._recallBtn) {
            this._recallBtn.hidden = !actionable;
            this._recallBtn.setAttribute('aria-label', getLabel(this._tapActionLabelKey()));
        }
    }

    /** Has the user left the Help window on? (Settings / Personalization switch.) @private */
    _windowEnabled() {
        return isHelpWindowOn(_deps.AppState?.get?.());
    }

    // ── temporary messages: what can be shown ────────────────────────────────

    /** @private */
    _modeDescriptionHtml(mode) {
        // The active theme's words ("Habits", "Complete Check-in"). Vars are
        // label / theme text only, never user text, so innerHTML-safe below.
        const vars = themeWordVars();
        const modeDescriptions = {
            'auto-cycle': {
                icon: 'mode-auto',
                title: getLabel('mode.autoTitle'),
                description: getLabel('help.modeAutoShort', { vars })
            },
            'manual-cycle': {
                icon: 'mode-manual',
                title: getLabel('mode.manualTitle'),
                description: getLabel('help.modeManualShort', { vars })
            },
            'todo-mode': {
                icon: 'mode-todo',
                title: getLabel('mode.todoTitle'),
                description: getLabel('help.modeTodoShort', { vars })
            }
        };
        const modeInfo = modeDescriptions[mode] || modeDescriptions['auto-cycle'];

        // Under 1024px the title is not drawn (buttons.css): the mode menu
        // right above already names the mode, and without it the description
        // fits the two lines the pill keeps, so the list does not jump. The
        // mode's icon moves in front of the sentence there.
        return `
            <div class="mode-help-content">
                <h4><span class="icon" aria-hidden="true">${getSvgIcon(modeInfo.icon)}</span> ${modeInfo.title}</h4>
                <p><span class="icon help-window-mode-icon" aria-hidden="true">${getSvgIcon(modeInfo.icon)}</span> ${modeInfo.description}</p>
            </div>
        `;
    }

    /**
     * Shows mode description temporarily.
     * @param {string} mode - The mode to describe
     * @returns {void}
     */
    showModeDescription(mode) {
        this._enqueue({
            kind: 'mode',
            key: `mode:${mode}`,
            rank: MESSAGE_RANK.mode,
            durationMs: UI_TIMEOUTS.HELP_MODE_DESCRIPTION,
            maxWaitMs: UI_TIMEOUTS.HELP_OFF_SCREEN_MAX_WAIT,
            waits: true,
            replacesSameRank: true,    // switching again describes the new mode
            routineBound: true,
            recallable: true,
            announce: true,
            marksTaskView: true,
            render: () => this._modeDescriptionHtml(mode)
        });
    }

    /**
     * Shows cycle completion message.
     */
    showCycleCompleteMessage() {
        // Check if toast is disabled
        const state = _deps.AppState?.get?.();
        if (state?.settings?.disableCompletionToast) return;

        this._enqueue({
            kind: 'celebration',
            key: 'cycle-complete',
            rank: MESSAGE_RANK.celebration,
            durationMs: UI_TIMEOUTS.HELP_CELEBRATION,
            sticky: true,              // the reset itself moves the count
            waitsToBeSeen: false,      // belongs to the moment
            replacesSameRank: true,
            routineBound: true,
            render: () => {
                // Use selected toast message
                const toastKey = _deps.AppState?.get?.()?.settings?.cycleCompletionToast || 'default';
                const toastMessage = getLabel(TOAST_LABEL_MAP[toastKey] || 'help.cycleComplete');
                return `<p><span class="icon help-window-icon" aria-hidden="true">${getSvgIcon('check-circle')}</span> ${toastMessage}</p>`;
            }
        });
    }

    /**
     * Shows tasks cleared message (for To-Do mode).
     *
     * A Clear that took recurring tasks too says so in the same line: "1 task
     * cleared · 1 recurring task will return on schedule" (or "is paused", for
     * one paused in the Recurring panel, which will not come back by itself).
     * `count` is then the non-recurring tasks only, the number Stats counts.
     * That line is announced; a plain "2 tasks cleared!" is not
     * (cycleCompletion announces the clear).
     * @param {number} count - Number of tasks cleared (without the recurring ones when those are given)
     * @param {Object} [recurring]
     * @param {number} [recurring.returning=0] - Recurring tasks cleared that will return on schedule
     * @param {number} [recurring.paused=0] - Recurring tasks cleared whose schedule is paused
     * @returns {void}
     */
    showTasksClearedMessage(count = 0, { returning = 0, paused = 0 } = {}) {
        const withRecurring = returning > 0 || paused > 0;
        this._enqueue({
            kind: 'celebration',
            key: 'tasks-cleared',
            rank: MESSAGE_RANK.celebration,
            durationMs: UI_TIMEOUTS.HELP_CELEBRATION,
            sticky: true,
            waitsToBeSeen: false,
            replacesSameRank: true,
            routineBound: true,
            announce: withRecurring,
            render: () => {
                const icon = `<span class="icon help-window-icon" aria-hidden="true">${getSvgIcon('broom')}</span>`;
                if (!withRecurring) {
                    const taskWord = getLabel('noun.task', { count });
                    return `<p>${icon} ${getLabel('help.tasksCleared', { vars: { count, taskWord } })}</p>`;
                }
                // Labels and counts only: safe for innerHTML (no user text).
                const parts = [];
                if (count > 0) parts.push(getLabel('help.tasksClearedPart', { count }));
                if (returning > 0) parts.push(getLabel('help.recurringReturnPart', { count: returning }));
                if (paused > 0) parts.push(getLabel('help.recurringPausedPart', { count: paused }));
                return `<p>${icon} ${parts.join(` ${getLabel('help.clearedPartSeparator')} `)}</p>`;
            }
        });
    }

    /**
     * Shows a contextual tip about the task options customizer.
     * Not once the user has opened the customizer from a task's +/- button
     * LIMITS.HELP_CUSTOMIZER_TIP_RETIRE_USES times: by then they know the
     * button. Until then it shows whenever the options open, however many
     * times that is (MJ, Dec 2026: someone who has never pressed +/- still
     * needs it).
     * @param {'three-dots'|'hover'} trigger - What triggered the tip
     *   - 'three-dots': show every time (user pressed three-dots button)
     *   - 'hover': show once per page reload, on the first desktop hover
     *     after UI_TIMEOUTS.HELP_CUSTOMIZER_HOVER_GRACE. A hover before then
     *     does not count: the pointer is often already resting on a task as
     *     the page loads. Only a tip that actually appears uses up the
     *     reload's one: until Dec 2026 a hover under the welcome line (which
     *     a tip cannot replace) marked it shown, so it never appeared at all.
     * @returns {void}
     */
    showCustomizerTip(trigger) {
        if (!this.helpWindow) return;
        if (this._customizerTipRetired()) return;

        if (trigger === 'hover') {
            if (this._customizerTipShownOnHover) return;
            if (Date.now() - this._startedAt < UI_TIMEOUTS.HELP_CUSTOMIZER_HOVER_GRACE) return;
            this._customizerTipShownOnHover = this._showTransientTip('help.customizerTip');
            return;
        }

        this._showTransientTip('help.customizerTip');
    }

    /** @private */
    _customizerTipRetired() {
        const opens = _deps.AppState?.get?.()?.settings?.customizerOpenCount || 0;
        return opens >= LIMITS.HELP_CUSTOMIZER_TIP_RETIRE_USES;
    }

    /**
     * Count one open of the customizer from a task's +/- button, until the
     * tip retires (nothing reads the count past that).
     * @returns {void}
     * @private
     */
    _recordCustomizerOpen() {
        const appState = _deps.AppState;
        if (!appState || typeof appState.update !== 'function' || this._customizerTipRetired()) return;
        appState.update((state) => {
            if (!state.settings) return;
            state.settings.customizerOpenCount = (state.settings.customizerOpenCount || 0) + 1;
        }, false, { system: true });
    }

    /**
     * Shows a tip naming what the Focus View exit button does. Fired by
     * focusMode when the pointer rests on the button (UI_TIMEOUTS.HOVER_TIP_DWELL),
     * once per page load — the glyph changed from × to inward brackets in
     * Oct 2026 and the one-time "moved" notice does not re-fire for users who
     * already saw it, so this is where they learn the new icon.
     * @param {'hover'} trigger - Only 'hover' today; shown once per page reload
     * @returns {void}
     */
    showFocusExitTip(trigger) {
        if (!this.helpWindow) return;

        if (trigger === 'hover') {
            if (this._focusExitTipShownOnHover) return;
            // Only a tip that appeared uses up the reload's one (see showCustomizerTip).
            this._focusExitTipShownOnHover = this._showTransientTip('help.focusExitTip');
            return;
        }

        this._showTransientTip('help.focusExitTip');
    }

    /**
     * A first-use notice — "miniCycle now works offline", "Install miniCycle"
     * — in the Help window for a few seconds (Nov 2026; they were toasts).
     * Raised by boot-sw.js through the app:helpNotice event. Only in a plain
     * browser tab: an installed PWA, the iOS / Android / desktop apps and the
     * browser extension work offline already and cannot be installed again.
     *
     * It waits its turn behind whatever is showing, its clock starts when the
     * window can be seen (the first visit's "works offline" arrives under the
     * first-run screen), and with the Help window switched off it is a
     * notification instead.
     * @param {'offline-ready'|'install'} kind
     * @returns {void}
     */
    showNotice(kind) {
        const notice = Object.prototype.hasOwnProperty.call(HELP_NOTICES, kind) ? HELP_NOTICES[kind] : null;
        if (!notice || !noticeApplies()) return;

        this._enqueue(Object.assign(this._tipMessage(notice.labelKey, { icon: notice.icon }), {
            kind: 'notice',
            key: `notice:${kind}`,
            rank: MESSAGE_RANK.notice,
            durationMs: UI_TIMEOUTS.HELP_NOTICE,
            maxWaitMs: 0,              // a one-time event: it waits as long as it takes
            waits: true,
            replacesSameRank: false,   // two notices take turns
            requeue: true,             // and comes back if something takes the window from it
            routineBound: false,
            toastFallback: () => getLabel(notice.labelKey)
        }));
    }

    /**
     * The shape shared by one-line tips: an optional icon, the label's text.
     * @param {string} labelKey - getLabel() key of the tip text
     * @param {{icon?: string|null, text?: string|null, vars?: Object|null}} [opts] - an ICONS name
     *   in front of the text; plain text to show instead of a label (escaped);
     *   more label vars (app text and numbers only, never user text)
     * @returns {HelpMessage}
     * @private
     */
    _tipMessage(labelKey, { icon = null, text = null, vars = null } = {}) {
        return {
            kind: 'tip',
            key: `tip:${labelKey || text}`,
            rank: MESSAGE_RANK.tip,
            durationMs: UI_TIMEOUTS.HELP_TIP,
            maxWaitMs: UI_TIMEOUTS.HELP_OFF_SCREEN_MAX_WAIT,
            replacesSameRank: true,
            routineBound: true,
            recallable: true,
            announce: true,
            render: () => {
                // Tips may name the theme's words; those vars are label / theme
                // text, never user text. Text from the tips file is escaped.
                // `vars` are key names and numbers from the app, never user text.
                const tipText = text !== null ? escapeHtml(text) : getLabel(labelKey, { vars: themeWordVars(vars || {}) });
                const iconSvg = icon ? getSvgIcon(icon) : '';
                const iconHtml = iconSvg ? `<span class="icon help-window-icon" aria-hidden="true">${iconSvg}</span> ` : '';
                return `
            <div class="mode-help-content">
                <p>${iconHtml}${tipText}</p>
            </div>
        `;
            }
        };
    }

    /**
     * Replace the status line with a one-line tip (UI_TIMEOUTS.HELP_TIP), then restore it.
     * Shared by showCustomizerTip() and showFocusExitTip(). A tip is about
     * what the user is touching right now, so it does not wait: if something
     * more important has the window it is simply not shown this time.
     * @param {string} labelKey - getLabel() key of the tip text
     * @param {{icon?: string}} [opts] - an ICONS name in front of the text
     * @returns {boolean} true if the tip is showing (a tip never waits)
     * @private
     */
    _showTransientTip(labelKey, { icon = null } = {}) {
        return this._enqueue(this._tipMessage(labelKey, { icon }));
    }

    /**
     * Shows a message about recurring tasks being removed after cycle reset or task clearing.
     * Called right after showCycleCompleteMessage() / showTasksClearedMessage():
     * it waits behind the celebration and follows it.
     */
    showRecurringRemovedMessage() {
        this._enqueue({
            kind: 'follow-up',
            key: 'recurring-removed',
            rank: MESSAGE_RANK.followUp,
            durationMs: UI_TIMEOUTS.HELP_TIP,
            maxWaitMs: UI_TIMEOUTS.HELP_OFF_SCREEN_MAX_WAIT,
            waits: true,
            routineBound: true,
            recallable: true,
            announce: true,
            render: () => `
            <div class="mode-help-content">
                <p>${getLabel('help.recurringRemoved', { vars: themeWordVars() })}</p>
            </div>
        `
        });
    }

    /**
     * Speak what the window now shows. The window is role="note", not a live
     * region (Nov 2026): as role="status" it re-spoke its status line after
     * nearly every action. The one-off messages — a mode's description, a tip
     * or notice, "recurring tasks were removed" — are announced here instead,
     * when they can be seen. Cycle-complete and tasks-cleared are not:
     * cycleCompletion announces them.
     * @returns {void}
     * @private
     */
    _announceContent() {
        const text = (this._content?.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) announce(text);
    }

    // ── rotating tips ────────────────────────────────────────────────────────

    /**
     * Read the rotating-tip pool once: the "helpWindow" list in
     * loading-tips.json, each entry naming an inApp line word for word (an
     * entry that does not is skipped here and fails helpWindowManager's
     * tests). Failure is silent on purpose, as for the other readers of that
     * file: the tips kept in labels still rotate.
     * @returns {Promise<void>}
     * @private
     */
    _loadRotatingTips() {
        if (rotatingTipPool) return Promise.resolve();
        if (!rotatingTipPoolLoading) {
            rotatingTipPoolLoading = fetch(TIPS_URL)
                .then((response) => response.json())
                .then((data) => {
                    const inApp = new Set(Array.isArray(data?.inApp) ? data.inApp : []);
                    const listed = Array.isArray(data?.helpWindow) ? data.helpWindow : [];
                    rotatingTipPool = listed.filter((entry) => entry && typeof entry.id === 'string' &&
                        typeof entry.tip === 'string' && inApp.has(entry.tip));
                })
                .catch(() => { rotatingTipPool = []; });
        }
        return rotatingTipPoolLoading;
    }

    /**
     * May a rotating tip show at all right now?
     *
     * `settings.helpTipsEnabled === false` turns them off. NOT FOR PUBLIC USE
     * YET (MJ, Dec 2026): nothing in the app sets it and there is no switch
     * for it; it exists so one can be added later without touching this file.
     * @returns {boolean}
     * @private
     */
    _rotatingTipsAllowed() {
        const appState = _deps.AppState;
        if (!appState || typeof appState.isReady !== 'function' || !appState.isReady()) return false;
        const settings = appState.get()?.settings || {};
        if (settings.helpTipsEnabled === false) return false;
        if (!this._windowEnabled()) return false;
        // Not while the app is still introducing itself.
        const body = document.body.classList;
        if (body.contains(DOM_CLASSES.FIRST_RUN_WELCOME_ACTIVE) || body.contains(DOM_CLASSES.ONBOARDING_ACTIVE)) return false;
        return this._isOnScreen();
    }

    /**
     * The tips that may still show: not shown LIMITS.HELP_ROTATING_TIP_MAX_SHOWS
     * times yet, and — for a tip about an action — the action not yet used
     * LIMITS.HELP_ROTATING_TIP_RETIRE_USES times. The tips from the file
     * describe Home View's buttons, so they stay out of Focus View.
     * @returns {Array<Object>} least-shown first
     * @private
     */
    _rotatingTipCandidates() {
        const settings = _deps.AppState?.get?.()?.settings || {};
        const saved = settings.helpTipShows || {};
        const unsaved = this._unsavedTipShows;
        const uses = settings.quickActions?.counts || {};
        const count = (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? Number(map[key]) || 0 : 0);
        const shown = (id) => count(saved, id) + count(unsaved, id);
        const inFocusView = document.body.classList.contains(DOM_CLASSES.FOCUS_MODE);

        // A tip with a `view` shows only there; one with none, in both views.
        const state = _deps.AppState?.get?.() || null;
        const view = inFocusView ? 'focus' : 'home';
        const all = LABEL_ROTATING_TIPS.filter((tip) => (!tip.view || tip.view === view) && (!tip.when || tip.when(this, state)))
            .concat(inFocusView ? [] : (rotatingTipPool || []));
        const open = all.filter((tip) => shown(tip.id) < LIMITS.HELP_ROTATING_TIP_MAX_SHOWS &&
            !(tip.action && count(uses, tip.action) >= LIMITS.HELP_ROTATING_TIP_RETIRE_USES));

        // Least shown first; among equals, start somewhere different each visit.
        const start = open.length ? this._rotatingTipStart % open.length : 0;
        const rotated = open.slice(start).concat(open.slice(0, start));
        return rotated.sort((a, b) => shown(a.id) - shown(b.id));
    }

    /**
     * Show a rotating tip if this is a good moment: nothing else showing or
     * waiting, tips allowed, and (unless this is the one on arrival) the user
     * has paused for UI_TIMEOUTS.HELP_ROTATING_TIP_IDLE and the last tip was
     * UI_TIMEOUTS.HELP_ROTATING_TIP_GAP ago.
     * @param {{arrival?: boolean}} [opts]
     * @returns {boolean} true if one was shown
     * @private
     */
    _maybeShowRotatingTip({ arrival = false } = {}) {
        if (!this.helpWindow || this._active || this._queue.length) return false;
        if (!this._rotatingTipsAllowed()) return false;

        const now = Date.now();
        if (!arrival) {
            if (now - this._lastInputAt < UI_TIMEOUTS.HELP_ROTATING_TIP_IDLE) return false;
            if (now - this._lastRotatingTipAt < UI_TIMEOUTS.HELP_ROTATING_TIP_GAP) return false;
        }

        const tip = this._rotatingTipCandidates()[0];
        if (!tip) return false;

        this._lastRotatingTipAt = now;
        // A label tip may pick its label for this device, and fill in keys.
        const labelKey = typeof tip.labelKey === 'function' ? tip.labelKey(this) : (tip.labelKey || null);
        const message = this._tipMessage(labelKey, {
            icon: 'lightbulb',
            text: labelKey ? null : tip.tip,
            vars: typeof tip.vars === 'function' ? tip.vars() : null
        });
        return this._enqueue(Object.assign(message, {
            kind: 'rotating-tip',
            key: `rotating:${tip.id}`,
            rank: MESSAGE_RANK.rotatingTip,
            replacesSameRank: false,
            routineBound: false,
            recallable: tip.recallable !== false,
            onSeen: () => this._recordRotatingTipShown(tip.id),
            onTap: tip.onTap ? () => { this.dismissMessage(); tip.onTap(this); } : null
        }));
    }

    /**
     * Count one showing of a rotating tip. Only in memory: a tip shows while
     * the app sits idle, and an idle app must not save (a save moves the
     * data's lastModified and wakes every other open tab; the "two idle tabs
     * settle" journey caught the first version doing exactly that, Dec 2026).
     * _saveRotatingTipShows() writes it the next time the user does something.
     * @param {string} id
     * @returns {void}
     * @private
     */
    _recordRotatingTipShown(id) {
        const unsaved = this._unsavedTipShows;
        unsaved[id] = (Object.prototype.hasOwnProperty.call(unsaved, id) ? unsaved[id] : 0) + 1;
    }

    /**
     * Write the showings counted since the last save into
     * settings.helpTipShows. Called on the user's next tap or key press; if
     * there is none this visit they are not kept, and a tip may show once more
     * than its limit.
     * @returns {void}
     * @private
     */
    _saveRotatingTipShows() {
        const unsaved = this._unsavedTipShows;
        const ids = Object.keys(unsaved);
        if (ids.length === 0) return;
        const appState = _deps.AppState;
        if (!appState || typeof appState.update !== 'function' ||
            typeof appState.isReady !== 'function' || !appState.isReady()) return;

        this._unsavedTipShows = {};
        appState.update((state) => {
            if (!state.settings) return;
            const shows = Object.assign({}, state.settings.helpTipShows || {});
            ids.forEach((id) => {
                const before = Object.prototype.hasOwnProperty.call(shows, id) ? Number(shows[id]) || 0 : 0;
                shows[id] = before + unsaved[id];
            });
            state.settings.helpTipShows = shows;
        }, false, { system: true });
    }

    // ── the Task tab's introduction ──────────────────────────────────────────

    /**
     * Say once that Focus View's Task tab exists. Nothing pointed at it: it
     * appears only after the first-run introduction, whose slides cannot name
     * a tab that is not there yet (Dec 2026). Offered the first time the tab
     * is there (Focus View, the introduction over) and never again once seen,
     * or once the user has opened the tab themselves. A tap opens the tab.
     * @returns {boolean} true if it was queued
     * @private
     */
    _maybeIntroduceTaskTab() {
        if (this._taskTabIntroState) return false;   // queued, or settled this visit
        const appState = _deps.AppState;
        if (!appState || typeof appState.isReady !== 'function' || !appState.isReady()) return false;
        if (appState.get()?.settings?.taskTabIntroduced === true) return false;
        const body = document.body.classList;
        if (!body.contains(DOM_CLASSES.FOCUS_MODE)) return false;
        if (body.contains(DOM_CLASSES.FIRST_RUN_WELCOME_ACTIVE) || body.contains(DOM_CLASSES.ONBOARDING_ACTIVE)) return false;
        // The first run's Focus View notice is still up: one thing talking at a
        // time (Dec 2026, the owner's call). Not settled — the periodic check
        // offers it again once the notice has gone.
        if (document.querySelector(DOM_SELECTORS.FOCUS_FIRST_RUN_NOTICE)) return false;
        if (!document.querySelector(DOM_SELECTORS.FOCUS_TASK_DOT)) return false;

        this._taskTabIntroState = 'queued';
        return this._enqueue(Object.assign(this._tipMessage('help.noticeTaskTab', { icon: 'lightbulb' }), {
            kind: 'notice',
            key: TASK_TAB_NOTICE_KEY,
            rank: MESSAGE_RANK.notice,
            durationMs: UI_TIMEOUTS.HELP_NOTICE,
            maxWaitMs: 0,              // waits as long as it takes to be seen
            waits: true,
            replacesSameRank: false,
            requeue: true,
            routineBound: false,
            toastFallback: () => getLabel('help.noticeTaskTab', { vars: themeWordVars() }),
            onSeen: () => this._taskTabFound(),
            onTap: () => { this.dismissMessage(); openTaskTab(); }
        }));
    }

    /**
     * The Task tab no longer needs introducing: the notice was seen, or the
     * user opened the tab. Drops a notice still waiting. The flag is saved on
     * the user's next tap or key press, not now: this can happen while the app
     * sits idle, and an idle app must not save (see _recordRotatingTipShown).
     * @returns {void}
     * @private
     */
    _taskTabFound() {
        if (this._taskTabIntroState === 'found' || this._taskTabIntroState === 'saved') return;
        const wasQueued = this._taskTabIntroState === 'queued';
        this._taskTabIntroState = 'found';
        if (!wasQueued) return;
        this._queue = this._queue.filter((message) => message.key !== TASK_TAB_NOTICE_KEY);
        if (this._active?.key === TASK_TAB_NOTICE_KEY && this._active.seen !== true) this.dismissMessage();
    }

    /** Write settings.taskTabIntroduced once it has been found (system write). @private */
    _saveTaskTabIntroduced() {
        if (this._taskTabIntroState !== 'found') return;
        const appState = _deps.AppState;
        if (!appState || typeof appState.update !== 'function' ||
            typeof appState.isReady !== 'function' || !appState.isReady()) return;
        this._taskTabIntroState = 'saved';
        if (appState.get()?.settings?.taskTabIntroduced === true) return;
        appState.update((state) => {
            if (state.settings) state.settings.taskTabIntroduced = true;
        }, false, { system: true });
    }

    // ── teardown ─────────────────────────────────────────────────────────────

    destroy() {
        // Clear any active timeouts
        this._clearActiveTimers();
        this._active = null;
        this._queue = [];
        this._last = null;
        if (this._resizeTimeout) {
            clearTimeout(this._resizeTimeout);
            this._resizeTimeout = null;
        }
        if (this._stateUpdateTimer) {
            clearTimeout(this._stateUpdateTimer);
            this._stateUpdateTimer = null;
        }
        if (this._rotatingTipInterval) {
            clearInterval(this._rotatingTipInterval);
            this._rotatingTipInterval = null;
        }
        for (const id of this._pendingTimeouts) {
            clearTimeout(id);
        }
        this._pendingTimeouts = [];

        // Remove event listeners
        if (this._debouncedResizeHandler) {
            window.removeEventListener('resize', this._debouncedResizeHandler);
            this._debouncedResizeHandler = null;
        }
        if (this._changeHandler) {
            document.removeEventListener('change', this._changeHandler);
            this._changeHandler = null;
        }
        if (this._clickHandler) {
            document.removeEventListener('click', this._clickHandler);
            this._clickHandler = null;
        }
        if (this._customizeClickHandler) {
            document.removeEventListener('click', this._customizeClickHandler, true);
            this._customizeClickHandler = null;
        }
        if (this._taskCompletedHandler) {
            document.removeEventListener('taskCompleted', this._taskCompletedHandler);
            this._taskCompletedHandler = null;
        }
        if (this._tasksResetHandler) {
            document.removeEventListener('tasksReset', this._tasksResetHandler);
            this._tasksResetHandler = null;
        }
        if (this._inputHandler) {
            document.removeEventListener('pointerdown', this._inputHandler, true);
            document.removeEventListener('keydown', this._inputHandler, true);
            this._inputHandler = null;
        }
        if (this._carouselHandler) {
            document.removeEventListener(EVENTS.PANEL_CAROUSEL_CHANGED, this._carouselHandler);
            this._carouselHandler = null;
        }
        if (this._viewChangeHandler) {
            document.removeEventListener(EVENTS.FOCUS_MODE_ACTIVATED, this._viewChangeHandler);
            document.removeEventListener(EVENTS.FOCUS_MODE_DEACTIVATED, this._viewChangeHandler);
            this._viewChangeHandler = null;
        }
        if (this._focusOnHandler) {
            document.removeEventListener(EVENTS.FOCUS_MODE_ACTIVATED, this._focusOnHandler);
            this._focusOnHandler = null;
        }
        if (this._activateHandler) {
            this.helpWindow?.removeEventListener('click', this._activateHandler);
            this._activateHandler = null;
        }
        setHelpLineListener(null);
        this._pluginLine = null;
        this._restOnStatus = false;
        if (this._subscribedTo && this._stateHandler) {
            this._subscribedTo.unsubscribe('helpWindowManager', this._stateHandler);
        }
        this._subscribedTo = null;
        this._stateHandler = null;

        // Disconnect mutation observer
        if (this._taskListObserver) {
            this._taskListObserver.disconnect();
            this._taskListObserver = null;
        }

        // Remove layout classes from task-view
        const taskView = document.getElementById(DOM_IDS.TASK_VIEW);
        if (taskView) {
            taskView.classList.remove(DOM_CLASSES.MODE_DESCRIPTION_VISIBLE);
            taskView.classList.remove(DOM_CLASSES.HELP_WINDOW_SIDE);
        }
        this.helpWindow?.classList.remove(DOM_CLASSES.HELP_WINDOW_ACTIONABLE);
        if (this._recallBtn) this._recallBtn.hidden = true;

        this.sideLayoutEnabled = false;
        this._eventListenersInitialized = false;
    }
}

// Singleton instance
let helpWindowManagerInstance = null;

/**
 * Initialize and get the HelpWindowManager instance.
 * Dynamically imports utilities with version cache-busting before creating instance.
 * @param {Object} [dependencies={}] - Optional dependencies to inject
 * @returns {Promise<HelpWindowManager>} The manager instance
 */
export async function initHelpWindowManager(dependencies = {}) {
    // Dynamically import utilities with version for cache-busting
    const version = APP_VERSION;

    // Import storage utilities
    const storageUtils = await import(`../utils/storageUtils.js?v=${version}`);
    getObjectSizeBytes = storageUtils.getObjectSizeBytes;
    formatBytes = storageUtils.formatBytes;

    // Set dependencies
    if (dependencies && Object.keys(dependencies).length > 0) {
        setHelpWindowManagerDependencies(dependencies);
    }

    // Create singleton instance
    if (!helpWindowManagerInstance) {
        helpWindowManagerInstance = new HelpWindowManager();
    }

    return helpWindowManagerInstance;
}

/**
 * Get the current HelpWindowManager instance (may be null if not initialized).
 * @returns {HelpWindowManager|null}
 */
export function getHelpWindowManager() {
    return helpWindowManagerInstance;
}
