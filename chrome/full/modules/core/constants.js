/**
 * 🔧 miniCycle Core Constants
 * Application-wide constant values - Single source of truth for magic numbers
 *
 * @module modules/core/constants
 */

// ============================================================================
// BEHAVIOR SETTINGS
// ============================================================================

/**
 * Default deleteWhenComplete settings per mode
 * Single source of truth for mode-specific behavior
 *
 * Architecture:
 * - cycle: false (tasks reset to incomplete on auto-reset)
 * - todo: true (tasks are deleted when completed)
 *
 * @constant {Object}
 */
export const DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS = Object.freeze({
    cycle: false,  // Cycle mode default: keep tasks (reset to incomplete)
    todo: true     // To-Do mode default: delete tasks on complete
});

/**
 * Default deleteWhenComplete settings for recurring tasks/templates
 * Recurring tasks always delete in both modes
 *
 * @constant {Object}
 */
export const DEFAULT_RECURRING_DELETE_SETTINGS = Object.freeze({
    cycle: true,   // Recurring always deletes in Cycle mode
    todo: true     // Recurring always deletes in To-Do mode
});

/**
 * Default color values used as last-resort fallbacks
 * CSS equivalent lives in variables.css (--priority-color)
 * @constant {Object}
 */
export const COLORS = Object.freeze({
    PRIORITY_DEFAULT: '#dc3545', // Red — fallback when task.priorityColor and settings.priorityColor are both absent
    // The Complete Cycle and Clear buttons' own colours when the user picked
    // none: the values of --color-navy and --color-todo-btn (variables.css).
    // utils/readableText.js works out the buttons' text from them, in JS, so
    // they are repeated here; preferencesManager.tests.js fails if the two drift.
    ACTION_COMPLETE_DEFAULT: '#2c3270',
    ACTION_CLEAR_DEFAULT: '#3b82f6'
});

/**
 * Priority levels, highest first — this order IS the sort order.
 * Schema 2.6 stores the level itself (`task.priority`); Schema 2.5 stored a
 * `highPriority` flag + a `priorityColor` hex, and utils/priorityLevel.js still
 * reads that pair for the boot migration and the .mcyc importer.
 * @constant {ReadonlyArray<'high'|'medium'|'low'>}
 */
export const PRIORITY_LEVELS = Object.freeze(['high', 'medium', 'low']);

/**
 * Colour-family rule for a priority colour that is NOT one of the swatches (a
 * hand-written .mcyc can carry any hex). Tuning values for
 * utils/priorityLevel.js — see SCHEMA_2_6_PLAN.md "Priority levels":
 *   1. an exact swatch match wins (any theme, or the defaults)
 *   2. no clear colour (saturation or lightness outside the bounds) → high
 *   3. otherwise the nearest hue anchor within MAX_HUE_DISTANCE → its level
 *   4. farther than that from every anchor (blues, purples) → high
 * Hue anchors are degrees on the HSL wheel; saturation/lightness are 0–1.
 * Measured Sep 2026: pink/maroon → high, orange/gold/olive/lime → medium,
 * teal → low, blue/purple/navy/gray/black/white → high; every real swatch
 * classifies to its own level by hue alone.
 * @constant {Object}
 */
export const PRIORITY_COLOR_FAMILY = Object.freeze({
    HUE_ANCHORS: Object.freeze({ high: 0, medium: 50, low: 125 }),
    MAX_HUE_DISTANCE: 45,
    MIN_SATURATION: 0.25,
    MIN_LIGHTNESS: 0.10,
    MAX_LIGHTNESS: 0.92
});

/**
 * Priority picker swatches for themes that define none of their own (classic).
 * Every other theme's set lives in THEME_DEFINITIONS[id].priorityColors, with the
 * same `level` tags. Red = high, yellow = medium, green = low.
 * @constant {ReadonlyArray<{level: string, hex: string, labelKey: string}>}
 */
export const DEFAULT_PRIORITY_SWATCHES = Object.freeze([
    Object.freeze({ level: 'high',   hex: COLORS.PRIORITY_DEFAULT, labelKey: 'notify.priorityHigh' }),
    Object.freeze({ level: 'medium', hex: '#facc15',               labelKey: 'notify.priorityMedium' }),
    Object.freeze({ level: 'low',    hex: '#28a745',               labelKey: 'notify.priorityLow' })
]);

// ============================================================================
// TIMEOUTS (milliseconds)
// ============================================================================

/**
 * Boot phase timeouts for orchestrator.js
 * Controls how long each boot phase can take before timing out
 * @constant {Object}
 */
export const BOOT_TIMEOUTS = Object.freeze({
    MODULE_IMPORT: 10000,  // 10s for initial module imports
    PHASE_1: 15000,        // 15s for core boot (AppState, GlobalUtils, migration)
    PHASE_2: 30000,        // 30s for feature boot (largest phase - 40+ modules); raised
                           // from 20s for slow/old devices. Phases race independently,
                           // so worst case 15+30+15=60s stays at the HTML 60s lite cap.
    PHASE_3: 15000,        // 15s for UI boot (event listeners, DOM init)
    TOTAL: 60000,          // 60s — documentation-only (not enforced); matches the sum of
                           // raised phase budgets and the HTML load-timeout lite fallback
    RETRY_DELAY: 2000,     // 2s delay before boot retry (iOS needs time to restart killed SW)
    SW_SPINUP_GRACE: 2000, // 2s extra wait for iOS to spin up a killed SW when offline (waitForServiceWorker catch path)
    SW_READY_WAIT: 8000,   // Cap on waiting for navigator.serviceWorker.ready at boot — always the long value because navigator.onLine lies on iOS (was a dead 3s parameter floored to 8s)
    IDB_OPERATION: 3000,   // 3s timeout for IndexedDB ops during boot recovery; raised from
                           // 1s — old/slow devices were timing out test-mode/backup checks
    LOADER_FADE: 300,      // The boot splash's fade-out before it is removed and appLoaded flips — the same 300ms as --transition-normal, which paints the fade; it was a flat 500ms, 200ms of which was dead time on every open (Oct 2026)
    VERSION_GATE: 1500,    // 1.5s cap on the pre-boot server-version check (orchestrator
                           // gateOnServerVersion). Kicked off early so it overlaps Phase 1
                           // (≈free on a healthy network); fails open on timeout/offline so a
                           // slow/absent network never blocks boot.
    SLOW_BOOT_LITE_OFFER: 6000 // A boot that reaches the end of UI boot this long after
                           // navigation counts as slow for the Lite offer
                           // (deviceDetection.assessBootPerformance). Boots right after an
                           // update or in a hidden tab are not counted at all.
});

/**
 * Task operation timeouts
 * Controls timing for task-related operations in taskCore.js
 * @constant {Object}
 */
export const TASK_TIMEOUTS = Object.freeze({
    CORE_INIT: 1000,              // 1s - Core initialization timeout
    UI_FUNC_CHECK_INTERVAL: 50,   // 50ms - Interval for checking UI functions
    UI_FUNC_MAX_WAIT: 100,        // 100ms - Max wait for UI functions (short timeout)
    UI_FUNC_WAIT_TOTAL: 2000,     // 2s - Total wait time for UI functions (long timeout)
    // Auto Cycle: the pause between checking the last task and the reset, so the
    // finished list is seen before it clears. Undo inside it stops the reset
    // (checkMiniCycle re-checks completion when it ends).
    AUTO_RESET_DELAY: 1000,
    POST_RESET_CLEANUP: 500,      // 500ms - Cleanup delay after reset
    RESET_LOCK_RELEASE: 1500,     // 1.5s - Release reset lock
    DELETE_NOTIFICATION: 2500,    // 2.5s - Delete notification duration
    ANIMATION_FILL: 200,          // 200ms - Progress bar fill animation
    ANIMATION_EMPTY: 300,         // 300ms - Progress bar empty animation
    // How long a captured manual/button completion breakdown stays valid before
    // resetTasks discards it. The reset that consumes it is scheduled CORE_INIT
    // after the mass-complete and then awaits fill animations, so this must
    // comfortably exceed that — but stay short enough that a breakdown stranded
    // by a declined due-date modal can never attach to a LATER cycle.
    COMPLETION_SPLIT_TTL: 15000   // 15s
});

/**
 * UI transition timeouts
 * Controls timing for UI transitions and animations
 * @constant {Object}
 */
export const UI_TIMEOUTS = Object.freeze({
    DIAG_TAB_WATCH: 3000,                  // 3s - Full Diagnostic watches for other tabs' saves this long (testing/diagnosticChecks.js)
    RECREATE_LANDING_DELAY: 350,   // modal close animation + panel switch before scrolling to a recreated task
    RECREATE_FLASH: 2000,          // how long a recreated row keeps its highlight
    CYCLE_SWITCH_TRANSITION: 300,  // 300ms - Delay during cycle switch
    SWITCHER_DOUBLE_TAP: 300,      // 300ms - Open Routine: a second tap on the same row within this opens it. The row is highlighted at once; revealing its actions and preview (which moves the rows) waits this long so a double-tap's second tap still lands on it
    STATS_UPDATE_DELAY: 100,       // 100ms - Stats panel update delay
    WHEEL_RESET_DELAY: 200,        // 200ms - horizontal wheel/trackpad accumulation resets after this much silence. Was 15ms, SHORTER than a 60Hz trackpad's ~16.7ms event gap, so each event accumulated alone and flicks rarely reached the threshold
    WHEEL_NAVIGATE_LOCKOUT: 450,   // 450ms - after a wheel navigation, further horizontal wheel is ignored: one flick's momentum tail used to step a second panel on 120Hz input
    FOCUS_NEXT_TICK: 20,           // 20ms - Focus a control just after a dialog/modal renders
    MODAL_ENTER_ARM_DELAY: 100,    // 100ms - Arm the Enter-anywhere confirm handler after a modal opens (avoids catching the opening keypress)
    IDLE_CALLBACK_FALLBACK: 100,   // 100ms - setTimeout fallback where requestIdleCallback is unavailable
    STORAGE_QUOTA_DETECT_DELAY: 500, // 500ms - storage-bar quota probe waits this long before asking for idle time, so the routine switcher's list paints first
    TRANSITION_FALLBACK: 300,      // 300ms - Safety fallback when a CSS transitionend never fires (fast transitions)
    EDIT_OVERLAY_REMOVE: 500,      // 500ms - Edit-focus overlay removal fallback (matches its CSS transition)
    EXPORT_FALLBACK_SUCCESS: 3000, // 3000ms - Assume export saved if no focus/save-dialog signal arrives by then
    BLOB_URL_REVOKE: 5000,         // 5000ms - Revoke a download blob URL (generous grace for slow save dialogs)
    FOCUS_DELAY: 100,              // 100ms - Focus input after action
    FOCUS_DELAY_SHORT: 50,         // 50ms - Focus an element shortly after it appears (inputs/edit fields)
    SAVE_DEFER: 50,                // 50ms - Defer a state save to the next tick so DOM/state settles first
    RESIZE_DEBOUNCE: 150,          // 150ms - Window resize debounce
    TASK_DRAG_LONG_PRESS: 500,     // 500ms - Hold a task row this long on touch before it lifts for reordering. iOS's own long-press is 500ms, Android's 400ms; shorter buys a faster lift at the price of accidental drags mid-scroll, which move data
    LONG_PRESS_HINT: 500,          // 500ms - Hold an icon-only control this long before its label appears. Equal to TASK_DRAG_LONG_PRESS on purpose: one hold means the same thing everywhere
    LONG_PRESS_CLICK_GUARD: 300,   // 300ms - Window in which the synthetic click after a long-press is swallowed, so asking what an icon does never also does it
    HINT_DISMISS_ARM: 100,         // 100ms - Delay before a shown long-press hint starts listening for the touch that dismisses it, so the press that raised it cannot also close it
    LAYOUT_CLICK_SWALLOW: 50,      // 50ms - Task View Layout: window in which the synthesized click after a drag is swallowed
    LAYOUT_HANDLE_LEAVE_GRACE: 250, // 250ms - Task View Layout: how long a draggable stays "hovered" after the cursor leaves it, so a handle floating outside its edge can be reached across the gap (a hidden handle is not hit-testable, so without this the cursor could never arrive on it)
    MODE_SYNC_SECOND_PASS: 100,    // 100ms - after a mode switch, modeManager re-syncs task rows once more to catch rows rendered late
    FACTORY_RESET_SETTLE: 3000,    // 3s - factory reset: pause between the wipe and "Reset Complete" / the re-init and reload. A reload in the first moments after a reset was reported to bring the old routines back (Oct 2026; not reproduced in Chromium, suspected storage write-back timing elsewhere), so the reset only says it is done once the storage has had time to settle
    NOTIFICATION_EDGE_MARGIN: 8,   // px - the least gap between the notification panel and the window's edge: the whole panel stays on screen, when dragged, restored or resized
    NOTIFICATION_INPUT_GAP: 8,     // px - when a notification at its DEFAULT spot would cover the task input bar, it drops this far below the bar instead (notifications.setDefaultPosition)
    SW_VERSION_QUERY: 1500,        // 1500ms - give up asking a service worker for its version; the message may never be answered, and the caller falls back to a version-less notice
    LAYOUT_COALESCE_WINDOW: 500,   // 500ms - Task View Layout: merge position writes from rapid successive drags into ONE AppState.update (one undo entry per burst, not per drag)
    ANIMATION_SHORT: 200,          // 200ms - Short animation / transition delay
    NOTIFICATION_FADE: 300,        // 300ms - Notification removal animation
    MODAL_ANIMATION: 500,          // 500ms - Modal open/close animation
    CLEAR_ANIMATION: 600,          // 600ms - Cycle clear animation duration
    LOGO_FLASH: 300,               // 300ms - The task-check logo flash (uiEffects.triggerLogoBackground); header.css's glow runs for --transition-normal, the same 300ms
    BG_HIGHLIGHT_RESET: 800,       // 800ms - Background highlight reset
    PAGE_RELOAD: 1000,             // 1000ms - Page reload after data operation
    SESSION_BACKUP_DELAY: 1000,    // 1000ms - Session backup delay after boot
    POST_RESTORE_RELOAD: 2500,     // 2500ms - Page reload after backup restoration
    INDEXEDDB_DELETE_SAFETY: 2000, // 2000ms - Factory reset: give up waiting on a deleteDatabase that fires no success/blocked event (open connection with a prior pending delete) so the reset can't hang
    NOTIFICATION_BRIEF: 1500,      // 1500ms - Brief notification (undo, quick actions)
    NOTIFICATION_SHORT: 2000,      // 2000ms - Standard notification duration
    NOTIFICATION_MEDIUM: 2500,     // 2500ms - Medium notification (permissions, confirmations)
    NOTIFICATION_LONG: 3000,       // 3000ms - Long notification duration
    NOTIFICATION_EXTENDED: 4000,   // 4000ms - Extended notification (errors, important info)
    NOTIFICATION_SLOW: 5000,       // 5000ms - Slow notification (critical errors, init failures)
    NOTIFICATION_EXTRA_LONG: 6000, // 6000ms - Extra-long notification (migration, milestones)
    NOTIFICATION_PERSISTENT: 8000, // 8000ms - Near-persistent notification (data loss warnings)
    TASK_TIMER_START_NEXT_TIP: 10000, // 10000ms - Task Timer plugin: the one-time tip, the first time a Stopwatch is started with its own button, that Start the Next Task Automatically exists, with a Settings button. One long sentence, read once
    NOTICE_REPLAY: 10000,          // 10000ms - A notification a page reload cut off (an update reload, most often) shows again for this long once the app is back up (notifications.replayInterruptedNotices)
    NOTICE_REPLAY_WINDOW: 30000,   // 30000ms - How old a saved interrupted notification may be and still come back: the reload follows at once, so an older one is from an earlier visit in the same tab and is dropped
    TASK_TIMER_LINK_NOTE: 10000, // 10000ms - Task Timer plugin: the one-time notification the first time a Timer starts its Stopwatch (Timer Also Starts the Stopwatch), with a Settings button. Three short sentences, read once
    TASK_TIMER_NOTICE_HINT: 10000, // 10000ms - Task Timer plugin: the one-time notification when a Timer is started with System Notifications off, saying where to turn them on for a notice at 0:00, with a Reminders button to that switch. One long sentence, read once, and long enough to reach the button (as the other one-time tips with a button)
    TASK_TIMER_STOPWATCH_NOTE: 9000, // 9000ms - Task Timer plugin: the one-time notification to someone who had the timer before 1.1.0, saying its button is now the Stopwatch and that a Timer counts down. Two sentences, read once
    TASK_TIMER_ADDED: 6000,        // 6000ms - Task Timer plugin: "Timer added" after the hourglass gives a task its Timer, with a Change button that opens Edit timer. Its only sign the tap worked, and long enough to reach the button
    TASK_TIMER_TIMES_UP: 8000,     // 8000ms - Task Timer plugin: the "Time's up" notification when a countdown reaches 0:00. It says the timer keeps counting, so it stays as long as the mode note
    TASK_TIMER_MODE_NOTE: 8000,    // 8000ms - Task Timer plugin: the one-time notification saying To-Do mode and the cycle modes keep separate times. Two sentences (three when a To-Do task was stopped by the switch), read once, so it stays longer than an ordinary notification
    PLUGIN_ANNOUNCEMENT_DELAY: 1500, // 1500ms - After the app is on screen, how long ui/pluginAnnouncement.js waits before offering a new plugin to a returning user: launch notifications and dialogs (an update, a restore) get there first, and the routine is drawn before anything covers it
    NOTIFICATION_OVERLAY: 10000,   // 10000ms - Overlay/celebration auto-dismiss
    RECURRING_UNCHECK_INTRO: 12000, // 12000ms - the same notice the first time it unchecks for a returning user, with one or two lines under it saying this is new (and that a pin no longer pauses). Read once, with more to read
    RECURRING_SCHEDULE_NOTICE: 6000, // 6000ms - recurringWatcher: recurring tasks the schedule brought back and/or unchecked because they were due again (catch-up names both groups; the live watch only the unchecked ones). Two short named lists, read once
    HOME_VIEW_TOUR_OFFER_SETTLE: 600, // 600ms - …and how long no window must be open before the offer shows: one window often closes just before the next opens (the menu, then Create New Routine), and the offer must not land on the second
    HOME_VIEW_TOUR_OFFER_WINDOW_WAIT: 3000, // 3000ms - The Home View welcome's Create New Routine button: how long onboardingManager waits for the create window to open before offering the tour anyway (it opens at once; this only catches a create that opened no window)
    ROUTINE_BROWSER_WHEEL_QUIET: 250, // 250ms - Browse Routines: a wheel/trackpad gesture moves ONE routine; further wheel events are ignored until they pause this long (a trackpad flick fires dozens)
    ROUTINE_STEP_WALK_IDLE: 10000, // ms - Alt+Shift+[ / ]: presses this close together keep walking the recent order as it was at the first press; after a pause the walk starts again from the order as it is then
    // Deleting a routine (routineSwitcherActions.deleteRoutine, behind the list and Browse):
    ROUTINE_DELETE_RESELECT: 50,          // ms - the list: select the first routine left, once the redrawn list is in the DOM
    ROUTINE_DELETE_LAST_CLOSE: 300,       // ms - the last routine deleted: close the view after the confirm has gone
    ROUTINE_DELETE_LAST_CREATE: 500,      // ms - then open Create a Routine, once the view has closed
    ROUTINE_BROWSER_CARD_EXIT: 400,   // ms - Browse Routines: a card sliding out of the carousel is removed after this (its --transition-normal slide, plus margin) if no transitionend arrives
    ROUTINE_BROWSER_SWIPE_CLICK_GUARD: 350, // ms - Browse Routines: the click a browser sends after a swipe's touchend (or a mouse drag's mouseup) is ignored for this long, so ending a swipe on the routine does not open it
    FOCUS_EXIT_DOUBLE_ESCAPE: 1500, // 1500ms - In Focus View, a second Escape within this leaves the view; also how long the "press again" hint stays up
    NOTIFICATION_RESUME_MIN: 1000, // 1000ms - Minimum time after hover/interaction before auto-dismiss
    CELEBRATION_DELAY: 1800,       // 1800ms - Delay before showing celebration overlay (lets reset animation play first)
    FOCUS_TASK_CELEBRATION: 3000,  // 3000ms - Focus task panel cycle-complete card (title + the cycle's summary: number, tasks done, cleared) before showing task 1; a tap ends it sooner (FOCUS_TASK_VIEW_PLAN D5). Was 2000 for the title alone
    TOOLTIP_HIDE: 3000,            // 3000ms - Tooltip auto-hide delay
    HELP_TIP: 10000,               // 10s - A one-line Help-window tip (customizer, Focus View exit, a rotating tip) replaces the status line this long
    HELP_NOTICE: 6000,             // 6s - A first-use notice in the Help window ("works offline", "install") stays this long before the status line returns
    HELP_CUSTOMIZER_HOVER_GRACE: 10000, // 10s - For this long after a page load, hovering a task neither shows the Help window's +/- tip nor uses up the load's one hover tip: the pointer is often already resting on a task, and the welcome line holds the window then (MJ, Dec 2026)
    HELP_WELCOME: 2500,            // 2.5s - "Welcome to miniCycle!" stays this long, counted from when the Help window can actually be seen (MJ, Dec 2026: 2-3 seconds)
    HELP_MODE_DESCRIPTION: 10000,  // 10s - A mode's description after switching modes (was 30s until Dec 2026, and the task count stood still under it)
    CYCLE_CELEBRATION_BADGE: 1500, // 1500ms - The checkmark / clear badge over the routine card stays this long (its CSS animations run 1.5s; buttons.css)
    HELP_CELEBRATION: 2000,        // 2s - "Cycle Complete!" / "3 tasks cleared!" in the Help window
    HELP_ON_SCREEN_POLL: 400,      // 400ms - How often a Help-window message that is covered (loading screen, first-run screen, a dialog, the other panel) checks whether it can be seen yet; its clock starts then
    HELP_OFF_SCREEN_MAX_WAIT: 60000, // 60s - A message about the moment (mode description, a tip) that has waited this long unseen is dropped; the welcome line and first-use notices wait as long as it takes
    HELP_STATUS_AFTER_CHANGE: 50,  // 50ms - The Help window's status line re-reads the routine this long after a task checkbox changes or the state is saved
    HELP_STATUS_AFTER_CLICK: 100,  // 100ms - ...after a click on a task
    HELP_STATUS_AFTER_MUTATION: 200, // 200ms - ...after tasks are added to or removed from the list
    HELP_SIDE_LAYOUT_SETTLE: 500,  // 500ms - First check of the desktop side layout after boot (tasks may still be drawing)
    HELP_ROTATING_TIP_IDLE: 25000, // 25s - A rotating Help-window tip only appears after this long with no tap, click or key press
    HELP_ROTATING_TIP_GAP: 240000, // 4min - Least time between two rotating tips (the one shown on arrival, after the welcome line, does not wait for it)
    HOVER_TIP_DWELL: 600,          // 600ms - A pointer must rest on a control this long before the Help window shows its tip (focusMode exit button); a pass-through sweep never fires it
    FIRST_RUN_WELCOME_SLIDE_HOLD: 8000,    // 8000ms - How long each first-run welcome banner slide is visible before auto-advance
    TITLE_SCREEN_USECASE_HOLD: 2800,       // 2800ms - Welcome Screen use-case crossfade. Matches the first-run screen's inline rotator: it is the same line doing the same job, and the two screens are meant to feel identical.
    TIP_ARCHIVE_SLIDE_HOLD: 8000,          // 8000ms - How long one tip stays up in the tip archive before auto-advancing. Matches FIRST_RUN_WELCOME_SLIDE_HOLD: same job (read one short line, unhurried) so the two should not drift apart. Deliberately far slower than the 4s BOOT rotator, which the user is not expected to read completely.
    FIRST_RUN_ADD_TASK_FOCUS_WAIT: 8000,   // 8000ms - After a first-run landing, how long onboardingManager waits for the Add task bar to show before giving up on putting the cursor in it ("Create My First Routine"; the bar can show after Focus View does while the routine renders)
    FIRST_RUN_SPLASH_WATCHDOG: 12000,      // 12000ms - Hard ceiling on the typewriter splash. Its phase chain hangs off animationend, which never fires if the char animations are disabled or interrupted; this guarantees the splash always fades and its completion promise always resolves (the create/sample picks open their dialog on it)

    // Cycle-demo SVG choreography (slide 3) — relative offsets WITHIN one
    // iteration of the loop. Each iteration runs end-to-end then schedules
    // itself to start again, so the demo plays continuously while the slide
    // is visible (~3 cycles fit in an 8s slide hold).
    CYCLE_DEMO_TASK_1: 300,                // Task 1 ticks
    CYCLE_DEMO_TASK_2: 700,                // Task 2 ticks
    CYCLE_DEMO_TASK_3: 1100,               // Task 3 ticks
    CYCLE_DEMO_COMPLETE: 1500,             // Counter morphs → "Cycle Complete!"
    CYCLE_DEMO_COUNTER_UPDATE: 1900,       // Counter text increments (still hidden behind overlay)
    CYCLE_DEMO_RESET: 2000,                // Task checks clear (still under overlay)
    CYCLE_DEMO_RESTORE: 2300,              // Overlay fades, counter reappears with new number + pulses
    CYCLE_DEMO_LOOP: 2900,                 // Iteration ends, next iteration begins immediately

    // Onboarding "Start Tour" SVG button flow (interactive button on step 3)
    START_TOUR_AFTER_SAMPLE: 3000,        // 3000ms - Tour fires this long after sample loads (lets user read welcome toast / pick blank)
    START_TOUR_AFTER_BLANK: 1000,         // 1000ms - Tour fires this long after a blank routine becomes active
    START_TOUR_BLANK_WATCH_GIVEUP: 30000, // 30000ms - Give up the AppState subscription if user cancels create-routine modal

    // Guided tour prompt notification (the 10s "want to take a tour?" toast)
    TOUR_FIRST_RUN_DELAY: 17000,          // 17000ms - First-run delay before showing the tour prompt notification (lets the Home View welcome notification be read + auto-dismiss first)
    TOUR_RETURNING_USER_DELAY: 2000,      // 2000ms - Returning-user delay before showing the tour prompt
    TOUR_RESCHEDULE_DELAY: 3500,          // 3500ms - Delay before re-showing the tour prompt after user dismisses

    // Backup reminder notification (per-session prompt to back up data)
    REMINDERS_SUMMARY_REFRESH: 60000,     // 60000ms - While the reminders modal is open, re-render the "next reminder in N minutes" line this often so it does not go stale
    BACKUP_REMINDER_BOOT: 3000,           // 3000ms - Delay after boot before considering whether to show the backup reminder
    BACKUP_REMINDER_TRIGGER: 2000,        // 2000ms - Delay after trigger event before actually showing the reminder

    // Background image preference compression (large user-uploaded images)
    BG_IMAGE_COMPRESSION_TIMEOUT: 30000,  // 30000ms - Hard timeout for the bg-image compression worker

    // Undo/redo behavior tuning
    UNDO_REDO_GRACE_PERIOD: 2000,         // 2000ms - Wait this long after async render before allowing redo-stack clear (prevents race-condition wipes)
    UNDO_SESSION_LIFETIME: 600000         // 600000ms (10min) - Stored undo state expires after this; older snapshots are discarded on load
});

/**
 * Error handling timeouts
 * @constant {Object}
 */
export const ERROR_TIMEOUTS = Object.freeze({
    CRITICAL_ERROR_EXPORT: 2000    // 2s - Delay before exporting error log
});

/**
 * Preferences feature constants
 * @constant {Object}
 */
export const PREFERENCES = Object.freeze({
    MAX_UNDO_STEPS: 20             // Maximum undo history size
});

/**
 * Personalization's sections by their data-section name (modalTemplates.js),
 * for opening the modal on one (preferencesManager.openModal({ section })).
 * @constant {Object}
 */
export const PREFERENCES_SECTIONS = Object.freeze({
    LAYOUT: 'desktop-layout'       // Layout: Show Help Window and the plugins' switches (PLUGIN_SETTING_PLACES.LAYOUT)
});

/**
 * Settings' sections by their data-section name: every section's name, its
 * header's data-toggle and its content's id (settings-section-<name>) in
 * modalTemplates.js, the guided tour's Settings steps, and opening the modal
 * on one (settingsUIManager.openSettingsModal({ section })).
 * @constant {Object}
 */
// What the button of a notification that comes back after a reload does
// (notifications.replayInterruptedNotices). A button's own onClick cannot
// survive the reload, so a notice that wants its button back names one of
// these in options.replayAction ({ type, section }); a notice with a button
// and no replayAction does not come back (an Undo would undo the wrong thing).
export const NOTICE_REPLAY_ACTIONS = Object.freeze({
    OPEN_SETTINGS: 'openSettings', // open Settings on replayAction.section (a SETTINGS_SECTIONS value)
    OPEN_REMINDERS: 'openReminders' // open the Reminders window (where the System Notifications switch is)
});

export const SETTINGS_SECTIONS = Object.freeze({
    DISPLAY: 'display',            // Display
    ACCESSIBILITY: 'accessibility',// Accessibility
    BEHAVIOR: 'behavior',          // Behavior: the app's own behaviour switches
    PLUGINS: 'plugins',            // Plugins: the added plugins' settings (PLUGIN_SETTING_PLACES.SETTINGS); hidden while none is added
    DATA: 'data',                  // Data Management
    RESET: 'reset',                // Reset Options
    ADVANCED: 'advanced'           // Advanced
});

// ============================================================================
// DEBOUNCE / INTERVALS (milliseconds)
// ============================================================================

/**
 * Debounce timings for various operations
 * @constant {Object}
 */
export const DEBOUNCE = Object.freeze({
    STATE_SAVE: 600,               // 600ms - AppState save debounce
    STATE_SAVE_IDLE_TIMEOUT: 2000, // 2s - requestIdleCallback timeout for save
    STATE_SAVE_FALLBACK: 100,      // 100ms - Fallback timeout if no requestIdleCallback
    UNDO_DB_WRITE: 3000,           // 3s - IndexedDB write debounce for undo
    UNDO_MIN_INTERVAL: 300,        // 300ms - Minimum interval between undo snapshots
    CONCURRENT_MOD_CONFLICT: 1000, // 1s - Threshold for concurrent modification detection
    DUE_DATE_NOTIFY_SYNC: 250,     // 250ms - Coalesce a burst of state writes before re-planning the due-date system notifications
    SEARCH_RESULT_ANNOUNCE: 500,   // 500ms - Wait for typing to settle before announcing a result count. Announcing per keystroke makes a screen reader unusable while typing
    TASK_SEARCH_VIEW_SAVE: 400     // 400ms - Wait for typing to pause before saving the routine's search (taskSearch): one save per pause, not per letter
});

/**
 * Interval timings for recurring operations
 * @constant {Object}
 */
export const INTERVALS = Object.freeze({
    RECURRING_WATCHER: 15000,           // 15s - Recurring task watcher check interval (active)
    RECURRING_WATCHER_IDLE: 7200000,    // 2h - Recurring watcher interval when no templates exist
    BACKUP_DAILY: 86400000,             // 24h - Default daily auto-backup interval
    BACKUP_SESSION_MIN: 300000,         // 5min - Minimum gap between auto-backups within a single session
    BACKUP_TEST_MIN: 300000,            // 5min - Minimum gap before re-running backup integrity tests
    HELP_ROTATING_TIP_CHECK: 15000,     // 15s - How often the Help window checks whether a rotating tip may show (idle user, nothing else showing, UI_TIMEOUTS.HELP_ROTATING_TIP_GAP since the last)
    // Foreground cadence for the daily auto-uncheck. Only covers the app sitting
    // open ACROSS the scheduled minute — a backgrounded tab has its timers
    // throttled or suspended, and visibilitychange is the catch-up for that.
    DAILY_RESET_TICK: 30000,            // 30s - Daily auto-uncheck check interval (active: at least one routine has it enabled)
    TASK_TIMER_TICK: 1000,              // 1s - Task Timer plugin: how often the strip's displayed times are redrawn while a timer runs. Display only: elapsed time is always computed from stored timestamps
    TASK_TIMER_CHECKPOINT: 60000,       // 60s - Task Timer plugin: how often a running timer saves "the app is still open" (also saved when the page is hidden). An interrupted run is closed at the last one, so this bounds what a crash can lose
    DAILY_RESET_TICK_IDLE: 7200000      // 2h - Daily auto-uncheck interval when NO routine has it enabled. Mirrors RECURRING_WATCHER_IDLE. Correctness never rests on this tick — init() and visibilitychange both run the same idempotent catch-up check — so a slow idle poll costs nothing but wakeups
});

/**
 * Frequency unit to milliseconds conversion
 * Used by reminders system for scheduling intervals
 * @constant {Object}
 */
/**
 * The Repeat list's "On specific dates" choice (Dec 2026). Not a frequency:
 * picking it ticks the hidden #recur-specific-dates box, which the form's
 * builder and loader read, and the saved schedule keeps the last real
 * frequency (recurringPanelSetup.js, recurringPanelForm.js).
 */
export const RECUR_SPECIFIC_DATES_CHOICE = 'specific-dates';

export const FREQUENCY_MS = Object.freeze({
    minutes: 60000,
    hours: 3600000,
    days: 86400000
});

/**
 * System (OS / browser) notification assets and tags. A tag keeps one notice
 * of each kind in the notification centre (utils/systemNotifications.js clears
 * the earlier one before posting, so each still alerts).
 * @constant {Object}
 */
export const SYSTEM_NOTIFICATIONS = Object.freeze({
    ICON: './assets/images/logo/taskcycle_logo_blackandwhite_transparent.png',
    TAG_REMINDER: 'minicycle-reminder',
    TAG_DUE_DATE: 'minicycle-due-date',
    TAG_PLUGIN: 'minicycle-plugin',     // a plugin's scheduled notice (Task Timer's "Time's up")
    // A notice of the same kind posted this recently came from another open
    // tab firing for the same moment: leave it, rather than alert twice.
    SAME_MOMENT_MS: 5000
});

/**
 * The Chrome extension's scheduled notifications: the names the page
 * (platform/extensionBridge.js) and the extension's background worker agree
 * on. The worker is generated text, not a module, so
 * scripts/build-chrome-full.cjs reads this block at build time and writes the
 * values into background.js; until Dec 2026 each side spelled them out itself.
 *   alarm    <ALARM_PREFIX><kind>:<moment in epoch ms>
 *   storage  <STORAGE_PREFIX><kind>  →  { tag, items: [{ at, title, body }] }
 * Changing a name strands whatever an installed extension has already
 * scheduled under the old one until the app is next opened and re-plans.
 * @constant {Object}
 */
export const EXTENSION_NOTIFICATIONS = Object.freeze({
    // The sets of scheduled notifications. Each is replaced wholesale.
    // PLUGIN (Dec 2026): a plugin's one scheduled notice (Task Timer's "Time's up").
    KINDS: Object.freeze({ REMINDER: 'reminder', DUE_DATE: 'dueDate', PLUGIN: 'plugin' }),
    ALARM_PREFIX: 'minicycle:',
    STORAGE_PREFIX: 'minicycleNotify:',
    // How long a moment that has come due keeps its words through a re-plan by
    // the page, so the worker Chrome has just woken for it still finds them.
    DUE_HANDOVER_MS: 60 * 1000,
    // An alarm missed while Chrome was closed fires when it next starts. A
    // notice older than this is noise: the app's own banner covers what is
    // overdue when it is opened. Read by the worker only.
    TOO_LATE_MS: 12 * 60 * 60 * 1000
});

// ============================================================================
// FONT SIZE
// ============================================================================

/**
 * Base font size bounds, in pixels.
 *
 * DEFAULT_PX is the "no inline override" value: when the stored setting equals
 * it, consumers must REMOVE the inline --font-size-base rather than write it,
 * so the stylesheet's responsive default (the max-width:480px bump) can win.
 *
 * MIN_PX/MAX_PX bound what may reach setProperty. The <select> only offers
 * 14/16/18/20, but the stored value is just a string in state — the range is
 * the validation floor for anything that reads it back.
 * @constant {Object}
 */
export const FONT_SIZE = Object.freeze({
    DEFAULT_PX: 16,
    MIN_PX: 10,
    MAX_PX: 32
});

// ============================================================================
// SIZE LIMITS
// ============================================================================

/**
 * Size limits for various data structures
 * @constant {Object}
 */
/**
 * Schema versions. Two DIFFERENT shapes, easy to conflate:
 *   CURRENT      — top-level `metadata.schemaVersion`, the STRING "2.6"
 *   CURRENT_TASK — per-task/template `schemaVersion`, the NUMBER 2
 * Cycles carry NEITHER — a diagnostic that tested `cycle.schemaVersion` was
 * therefore dead and always reported "valid" (fixed Aug 2026).
 * @constant {Object}
 */
export const SCHEMA = Object.freeze({
    CURRENT: '2.6',
    // The oldest top-level version this build can still read — a restore or
    // import of anything between here and CURRENT is accepted (and, once a
    // migration exists, migrated at boot). Pre-2.5 was retired Sep 2026, so
    // this stays '2.5' when CURRENT moves to '2.6'.
    OLDEST_MIGRATABLE: '2.5',
    CURRENT_TASK: 2
});

/**
 * Default reminder settings — the single source of truth shared by the READER
 * (the reader in dataAccess.js substitutes this when `customReminders` is absent)
 * and every WRITER (reminders.updateReminderSettings merges onto it).
 *
 * Lives here rather than in dataAccess.js because this module is pure — it imports
 * nothing — so a writer can depend on the defaults without pulling in the legacy,
 * stateful data-access layer and its versioned/unversioned module-instance hazard.
 *
 * Frozen to prevent accidental mutation; spread when assigning to create a fresh copy.
 */
export const DEFAULT_REMINDERS = Object.freeze({
    enabled: false,
    indefinite: false,
    dueDatesReminders: false,
    repeatCount: 0,
    frequencyValue: 30,
    frequencyUnit: "minutes"
});

/**
 * Moments a one-time "this moved" notice is keyed to. A user whose data
 * predates the moment used the old layout and gets told once; data created
 * after it never does. Epoch ms, UTC.
 * @constant {Object}
 */
export const LAYOUT_CHANGES = Object.freeze({
    FOCUS_EXIT_MOVED_AT: Date.UTC(2026, 9, 10)  // v2.594: the × to leave Focus View moved from the top-left corner to under the routine list, bottom right (866ee77f)
});

/**
 * The task bar's one-time notifications (settings.taskInputNoticesSeen, the
 * owner's call Dec 2026): showing the bar is taught once, in whichever view it
 * happens first (Home and Focus say the same words), and hiding it once per
 * view, because the button that brings it back differs (+ / the ⋯ menu).
 * Turning Tour Prompts on clears them all. — modeManager, guidedTourManager
 */
export const TASK_INPUT_NOTICE = Object.freeze({
    SHOWN: 'shown',
    HIDDEN_HOME: 'hiddenHome',
    HIDDEN_FOCUS: 'hiddenFocus',
});

export const LIMITS = Object.freeze({
    PLUGIN_INTRO_MAX_SLIDES: 5,    // A plugin's introduction is short: at most this many slides (ui/pluginIntroRegistry.js)
    NEW_ROUTINE_MAX_AGE_MS: 60 * 1000, // A routine that first appears in a state change counts as just created (not restored) when its createdAt is this recent — pluginController shows a default-button plugin in it
    FEEDBACK_COOLDOWN_MS: 60 * 1000,               // A second feedback submission within this long of the last is held back ("please wait") — modalManager
    FEEDBACK_DUPLICATE_WINDOW_MS: 24 * 60 * 60 * 1000, // The same message + rating + email again within this long is not re-sent ("already received")
    MAX_TIMEOUT_MS: 2147483647,    // Largest setTimeout delay (~24.8 days). Above this the delay overflows a signed 32-bit int and the timer fires IMMEDIATELY — clamp and re-arm for anything longer (reminders.js scheduleNextReminder)
    UNDO_STACK: 20,                // Max items in undo/redo stack
    NOTICE_REPLAY_MAX: 3,          // At most this many notifications on screen at a reload come back after it (notifications.replayInterruptedNotices); the newest are kept
    TASK_INPUT_NOTICE_SHOWS: 4,    // LEGACY: until Dec 2026 the task bar's "shown / hidden" notification shared one count (settings.taskInputNoticeCount) and stopped at this many. Data at or past it reads as every TASK_INPUT_NOTICE already seen, so nobody is taught again after the update — modeManager
    HELP_CUSTOMIZER_TIP_RETIRE_USES: 2, // Times the customizer is opened from a task's +/- button before the Help window stops showing its "Press the +/- button" tip (settings.customizerOpenCount). Twice, not once: one open can be an accident (MJ, Dec 2026)
    HELP_ROTATING_TIP_RETIRE_USES: 2,  // A rotating Help-window tip about an action stops once that action has been used this many times (settings.quickActions.counts)
    HELP_ROTATING_TIP_MAX_SHOWS: 3,    // ...and any rotating tip stops after it has been shown this many times (settings.helpTipShows)
    HELP_QUEUE_MAX: 4,                 // Help-window messages that may wait their turn behind the one showing; beyond this the least important is dropped
    SLOW_BOOTS_BEFORE_LITE_OFFER: 2, // Slow boots in a row (BOOT_TIMEOUTS.SLOW_BOOT_LITE_OFFER) before the Lite version is offered; one is enough on a device with 2 or fewer cores. Asked once, the answer is kept (deviceDetection)
    UNDO_CACHE_MAX_BYTES: 1000000, // Byte cap on the localStorage undo cache (~1MB of the ~5MB quota shared with main state); oldest snapshots shed first. REAL bytes: consumers compare string length × 2 (UTF-16), matching storageUtils' quota metering
    TASKS_PER_CYCLE: 150,          // Max tasks per cycle/routine
    ROUTINE_BROWSER_TILE_TASKS: 4, // Browse Routines grid: tasks a tile shows before "+N more"
    ROUTINE_BROWSER_TILE_TASKS_PHONE: 3, // …on a phone (BREAKPOINTS.BROWSE_PHONE_MAX), where the tiles are narrow and a longer list made the grid too long (the user, Oct 2026)
    MAX_SPECIFIC_DATES: 366,       // Max specificDates entries per recurring task (a year of dailies). Shared by BOTH producers — the .mcyc importer (which truncates) and the panel's Add button (which refuses and notifies). Was import-only, so the panel had no cap at all and the two disagreed
    TASK_SEARCH_QUERY_MAX: 200,     // A routine's saved search text is kept to this many characters (taskSearch, appState.routineViews)
    TASK_SEARCH_MIN_TASKS: 3,       // The task search button shows once the open routine has this many tasks (taskSearch), and the Help window's search tip waits for the same
    RECURRING_SEARCH_THRESHOLD: 5,  // Show the recurring panel's search only once the list is long enough to scroll past. Below this a search box is chrome, not help — the whole list is already on screen
    DYNAMIC_CACHE_ENTRIES: 100,    // Max entries in service worker dynamic cache
    NORMALIZATION_CACHE: 50,       // Max entries in recurring settings normalization cache
    ERROR_LOG: 50,                 // Max errors to keep in error log
    MAX_ERRORS_BEFORE_SILENCE: 10, // Max error notifications before silencing
    TASK_CHARACTER: 500,           // Max characters for task text — the STORAGE ceiling, enforced by the .mcyc importer
    // Max characters accepted from the UI input. DELIBERATELY lower than
    // TASK_CHARACTER: the importer accepts up to the storage ceiling, so an
    // imported routine can legitimately hold longer text than a user can type.
    // These were the same hardcoded-100 vs 500 divergence with no name to tell
    // them apart (Aug 2026) — raise this to TASK_CHARACTER if the two should
    // ever agree, rather than re-hardcoding either.
    TASK_CHARACTER_INPUT: 100,
    CYCLE_NAME_CHARACTER: 100,     // Max characters for cycle name
    RATING_HISTORY: 10,            // Max entries kept in userProgress.uxRatingHistory
    CONSOLE_BUFFER_MAX: 500,       // Max console log entries kept in the in-memory buffer
    CONSOLE_BUFFER_TRIM_TARGET: 100, // After overflow, trim the buffer down to this size
    // Saves by OTHER tabs during one Full Diagnostic watch (UI_TIMEOUTS.DIAG_TAB_WATCH)
    // that read as tabs overwriting each other rather than another tab in use.
    // Measured Dec 2026: the cross-tab write loop rewrote storage ~15 times a second.
    DIAG_OTHER_TAB_WRITES: 5,
    STORAGE_WARNING_PERCENTAGE: 75,  // Show storage warning notification when localStorage usage exceeds this percentage
    BACKUP_REMINDER_EVERY_N_CYCLES: 25,  // Trigger backup reminder every N completed cycles
    BACKUP_REMINDER_EVERY_N_TASKS: 100,  // Trigger backup reminder every N cleared tasks (To-Do mode)
    BACKUP_REMINDER_DAYS: 14,            // Backup reminder on app open after this many days (features/backupReminder.js)
    BACKUP_REMINDER_DAYS_UNPROTECTED: 7, // …this many instead when the browser has NOT granted persistent storage (storagePersistence.protectionLevel): it may clear the data on its own
    MAX_CORRUPT_BACKUPS: 3,              // Max raw-corrupted-data snapshots kept in localStorage for manual recovery
    AUTO_BACKUPS_SHOWN: 8,               // Newest IndexedDB snapshots listed under Settings → Data Management → automatic backups
    BACKUP_FOLDER_KEEP: 7,               // Daily backup files kept in the device folder (storage/backupFolder.js) — one per day
    RESTORE_FOCUS_MAX_FRAMES: 30,        // Frames _returnFocusToRowButton waits for a re-shown row button's visibility transition before focusing it anyway (~0.5 s)
    RECURRING_NAMED_MAX: 3,              // Up to this many respawned recurring tasks are named in their announcement / catch-up notification; more are counted
    RECURRING_OVERSLEEP_FACTOR: 2,       // Watch tick counts as overslept when the gap since the last tick exceeds this multiple of the expected interval (device sleep / tab freeze) — the tick then delegates to catch-up
    // Max task names stored on ONE history event's completion breakdown (per
    // side). Names are user text, so this is a STORAGE cap, not a display one:
    // TASKS_PER_CYCLE (150) x TASK_CHARACTER (500) x MAX_EVENTS (100) is ~7.5MB
    // uncapped, against a ~5MB localStorage quota. Counts are always exact; only
    // the name list is truncated, and the renderer says "+N more".
    HISTORY_EVENT_TASK_NAMES: 12,
    HISTORY_MAX_EVENTS: 100,              // events kept per routine in History → Events; the oldest go first (utils/historyEvents.js)
    LAYOUT_DRAG_THRESHOLD: 5,             // px - Task View Layout: pointer travel before drag starts (forgive hover jitter)
    LAYOUT_DOCK_GAP: 20,                  // px - Task View Layout: vertical gap between an anchor element and its docked dependent
    LAYOUT_KEY_STEP: 10,                  // px - Task View Layout: how far one arrow key press moves a draggable (Shift = 1px)
    LAYOUT_MIN_VISIBLE_OVERLAP: 40,       // px - Task View Layout: how much of a restored element must stay inside #task-view, so a layout saved on a wider display can never strand it (and its drag handle) out of reach
    DUE_DATE_NOTIFY_HOUR: 9,              // Local hour on the due day at which a dated task's system notification fires when the task has no due time
    DUE_DATE_WEEKDAY_SPAN: 6,             // days - A due date up to this many days ahead is shown as its weekday ("Fri"); further out as a short date
    NATIVE_DUE_DATE_SCHEDULE_MAX: 30,     // Max due-day notifications pre-scheduled natively (one per day that has due tasks); also the cancel range
    TASK_TIMER_HISTORY_PAGE: 20,          // Task Timer plugin: cycle timings listed in the History modal's Times tab before "Show older"
    TASK_TIMER_MAX_SEGMENT_MS: 86400000,  // 24h - Task Timer plugin: the longest time one run may record. Guards against a device clock that jumped forward; a longer run is saved as this
    TASK_TIMER_COUNT_FOLLOWS_RESET_MS: 5000,  // 5s - Task Timer plugin: how long after a reset a raised cycle count still belongs to it. The app writes the two a few milliseconds apart; this allows for a slow device and no more
    TASK_TIMER_TASK_NAME_MAX: 80,         // chars - Task Timer plugin: longest task name kept in a timing record
    TASK_TIMER_COUNTDOWN_DEFAULT_S: 300,  // 5 min - Task Timer plugin: the Default Timer Length setting until the user changes it: the length a task's Timer starts at when the hourglass adds it
    TASK_TIMER_COUNTDOWN_MAX_S: 86399,    // 23:59:59 - Task Timer plugin: the longest countdown the Edit timer dialog accepts (its Hours box goes to 23)
    TASK_TIMER_DING_LATE_MS: 5000,        // 5s - Task Timer plugin: past 0:00 by more than this when the app sees it (it was in the background), the notice still shows but the ding is left out: the system notification already alerted
    TASK_TIMER_TODO_HISTORY_MAX: 200,     // Task Timer plugin: To-Do times kept per routine for tasks that left the list (History → Times, To-Do section); the oldest go first
    NATIVE_REMINDER_SCHEDULE_MAX: 24      // Max future reminder occurrences pre-scheduled as native notifications (iOS caps pending local notifications at 64 app-wide)
});

/**
 * Inset rectangle for the Task View Layout drag bounds. Defines the
 * "play area" — the region a user can drag elements into. Values are
 * pixels measured inward from each viewport edge so dragged elements
 * can't slide under the header, footer, or off-screen.
 * @constant {Object}
 */
/**
 * Snap-back ("dock") zone geometry per Task View draggable, keyed to the
 * `key` of each entry in taskViewLayoutManager's DRAGGABLES registry.
 *
 * `tolerancePx`   — vertical depth of the snap band. Drop an element with its
 *                   centre inside and it re-docks instead of staying free.
 * `widthFraction` — horizontal width of that band as a fraction of the anchor's
 *                   current width (0..1, centred on the anchor).
 *
 * These are feel knobs — how forgiving the snap is — so they live here with the
 * other tunables rather than inline in the registry.
 *
 * Deliberately NOT de-duplicated: two pairs share values today (90/0.8 and
 * 80/0.7), but they describe unrelated elements. Collapsing them into shared
 * entries would mean tuning the status bubble silently re-tunes Quick Actions.
 * @constant {Object}
 */
export const LAYOUT_DOCK_ZONES = Object.freeze({
    // Big, forgiving band — the task card is the anchor everything else docks to,
    // so homing it should not require precision.
    TASK_CARD_GROUP:     Object.freeze({ tolerancePx: 160, widthFraction: 0.5 }),
    ADD_TASK_INPUT:      Object.freeze({ tolerancePx: 80,  widthFraction: 0.7 }),
    QUICK_ACTIONS_PANEL: Object.freeze({ tolerancePx: 90,  widthFraction: 0.8 }),
    STATUS_BUBBLE:       Object.freeze({ tolerancePx: 90,  widthFraction: 0.8 }),
    COMPLETE_BELOW_CARD: Object.freeze({ tolerancePx: 90,  widthFraction: 0.6 }),   // the optional second dock, under the card
    COMPLETE_CYCLE_BTN:  Object.freeze({ tolerancePx: 80,  widthFraction: 0.7 })   // self-homing since Nov 2026: its zone is its spot under the status bubble
});

/**
 * Task View Layout: which coordinate frame saved positions were measured in.
 * Positions are stored as pixels relative to #task-view. Until Oct 2026 that
 * box hugged its in-flow content and was centred on the band, so its origin
 * moved every time an element floated out of it or a routine changed length —
 * a saved position meant something different on every reload. Frame 2 is the
 * band itself (app-container.css ≥769px: a fixed-height box). Positions with
 * no frame, or an older one, are discarded on apply rather than restored into
 * the wrong place.
 */
export const LAYOUT_FRAME_VERSION = 2;

export const LAYOUT_PLAY_AREA_INSETS = Object.freeze({
    top: 90,        // header + mode pill clearance
    bottom: 90,     // nav-dots + footer clearance
    left: 20,       // edge gutter
    right: 20       // edge gutter
});

// RESPONSIVE BREAKPOINTS — keep in sync with styles/base media queries.
// Convention: mobile check = `innerWidth <= BREAKPOINTS.MOBILE_MAX`,
// desktop check = `innerWidth >= BREAKPOINTS.DESKTOP_MIN` (negate for not-desktop).
export const BREAKPOINTS = Object.freeze({
    MOBILE_MAX: 768,    // ≤ 768px → mobile layout
    DESKTOP_MIN: 1024,  // ≥ 1024px → desktop layout
    SHORT_WINDOW_MAX_HEIGHT: 480, // ≤ 480px tall (a phone on its side) → the compact layouts: same height as the max-height: 480px rules in menu.css, focus-mode.css and task-view-layout.css
    SHORT_WINDOW_ICON_ACTIONS_MAX_WIDTH: 700, // ≤ 700px wide on a short window → the main menu's Welcome Screen / Focus View go icon-only; same width as menu.css
    BROWSE_PHONE_MAX: 600 // ≤ 600px → Browse Routines' phone layout; same width as routine-switcher.css §BROWSE ROUTINES' `max-width: 600px`
});

// ============================================================================
// MEDIA QUERIES — the input conditions the stylesheets key on, for JS that has
// to agree with them
// ============================================================================

export const MEDIA_QUERIES = Object.freeze({
    // A mouse or trackpad that can hover: task buttons show on hover (when the
    // three dots are off) only here — the same condition as task-options.css.
    HOVER_POINTER: '(hover: hover) and (pointer: fine)'
});

// ============================================================================
// ROUTINE VIEWS — the stored values of the routine-view settings
// ============================================================================

/**
 * Settings → Display → Time Format. The stored values of `settings.timeFormat`
 * (absent = Automatic). Read through utils/timeFormat.js, which every time the
 * app shows or takes goes through: Automatic follows the phone or computer,
 * the other two set it for the whole app (Dec 2026).
 */
export const TIME_FORMAT = Object.freeze({
    AUTO: 'auto',   // the device's own 12- or 24-hour clock
    H12:  '12h',    // 1:30 PM
    H24:  '24h'     // 13:30
});

/**
 * Where a bound label lives on its element (labels/labelBinding.js). For each
 * thing a label can be — the text, the accessible name, the tooltip, the
 * placeholder, a progress bar's spoken value — the dataset key of its label
 * key, of its options (JSON: count, vars, labelVars, themeWords) and the
 * attribute it is written to (none: the text). The key names are the ones
 * miniCycle.html's static markup has carried since Nov 2026 (data-label-key,
 * data-label-aria-key, …), so those elements are bound already.
 */
export const LABEL_BINDING = Object.freeze({
    TEXT:        Object.freeze({ key: 'labelKey', args: 'labelArgs', attr: null }),
    ARIA:        Object.freeze({ key: 'labelAriaKey', args: 'labelAriaArgs', attr: 'aria-label' }),
    TITLE:       Object.freeze({ key: 'labelTitleKey', args: 'labelTitleArgs', attr: 'title' }),
    PLACEHOLDER: Object.freeze({ key: 'labelPlaceholderKey', args: 'labelPlaceholderArgs', attr: 'placeholder' }),
    VALUETEXT:   Object.freeze({ key: 'labelValuetextKey', args: 'labelValuetextArgs', attr: 'aria-valuetext' })
});

/** document.documentElement.dataset key that carries the applied TIME_FORMAT (pre-paint reader + settingsUIManager). */
export const TIME_FORMAT_DATASET_KEY = 'timeFormat';

/**
 * Settings → "When you open routines, show". The stored values of
 * `settings.routineOpenView`; read it through cycleMode.getRoutineOpenView(),
 * which also decides what an absent value means (the list).
 */
export const ROUTINE_OPEN_VIEW = Object.freeze({
    LIST:   'list',     // the Open Routine list (routineSwitcher)
    BROWSE: 'browse'    // Browse Routines, one at a time (routineBrowser)
});

/**
 * Browse Routines' two orders — the stored values of `settings.routineBrowserSort`;
 * read through cycleMode.getRoutineBrowserSort().
 */
export const ROUTINE_BROWSER_SORT = Object.freeze({
    RECENT: 'recent',   // last used first (the default)
    ALPHA:  'alpha'     // A-Z by title
});

/**
 * Browse Routines' two layouts — the stored values of `settings.routineBrowserLayout`;
 * read through cycleMode.getRoutineBrowserLayout().
 */
export const ROUTINE_BROWSER_LAYOUT = Object.freeze({
    CARDS: 'cards',   // one routine, its neighbours peeking at the sides (the default)
    GRID:  'grid'     // every routine as a tile
});

// ============================================================================
// KEYBOARD SHORTCUTS
// ============================================================================

/**
 * App-wide keyboard shortcuts: Alt+Shift+<key> (Option+Shift on a Mac).
 * Values are KeyboardEvent.code — the PHYSICAL key — because on a Mac
 * Option+Shift+N reports event.key as "˜", not "N".
 *
 * Why Alt+Shift and not Ctrl/Cmd or single letters: Ctrl/Cmd+N and +O belong
 * to the browser (Chrome never hands Ctrl+N to a page); single letters collide
 * with screen-reader quick navigation (H = next heading, B = next button) and
 * WCAG 2.1.4 would require a way to turn them off. NVDA, JAWS and VoiceOver do
 * not use Alt+Shift+letter, and the app declares no accesskey (Firefox's
 * accesskey modifier is Alt+Shift). Handled in uiBoot.handleAppShortcut;
 * documented in legal/user-manual.html#keyboard-shortcuts — keep the two in step.
 */
export const KEYBOARD_SHORTCUTS = Object.freeze({
    NEW_ROUTINE:      'KeyN',   // create a new routine
    OPEN_ROUTINE:     'KeyO',   // open the routine switcher
    NEXT_MODE:        'KeyM',   // Auto Cycle → Manual Cycle → To-Do → Auto Cycle
    FOCUS_VIEW:       'KeyF',   // Focus View on / off
    TOGGLE_INPUT_BAR: 'KeyI',   // Add Tasks: opens the bar (Focus View: show / hide)
    USER_MANUAL:      'KeyU',   // open the user manual
    PREVIOUS_ROUTINE: 'BracketLeft',    // the routine used before this one (Recent order)
    NEXT_ROUTINE:     'BracketRight',   // the other way, wrapping from the newest to the oldest
    OPEN_SETTINGS:    'KeyS',   // open Settings
    OPEN_MENU:        'Period', // open the view's menu: ☰ in Home View, ⋯ in Focus View — one key for both
    SHOW_SHORTCUTS:   'Slash'   // the Keyboard Shortcuts list: Alt+? (? is Shift+/ on most keyboards)
});

/**
 * How a KEYBOARD_SHORTCUTS code is shown and announced: KeyN → "N",
 * BracketLeft → "[". The shortcuts list and aria-keyshortcuts both use it.
 * @param {string} code - a KeyboardEvent.code
 * @returns {string}
 */
/**
 * Opt-in single-key shortcuts: Settings → Behavior → "Single-Key Shortcuts"
 * (`settings.singleKeyShortcuts`, OFF unless the user turns it on — the
 * user's call, Oct 2026). Opt-in because of the reasons above: screen readers
 * use single letters to move around a page, speech input types letters, and
 * WCAG 2.1.4 requires a one-character shortcut to be possible to turn off.
 * The Alt+Shift versions always work, on or off.
 *
 * Keyed by KeyboardEvent.key, lower-cased: with no modifier held the key is
 * the character typed (Alt+Shift needs .code because a Mac's Option changes
 * it). Each value is a KEYBOARD_SHORTCUTS action. Handled in
 * uiBoot.handleAppShortcut.
 */
export const SINGLE_KEY_SHORTCUTS = Object.freeze({
    'm': 'OPEN_MENU',          // the view's menu (☰ / ⋯)
    's': 'OPEN_SETTINGS',
    '[': 'PREVIOUS_ROUTINE',
    ']': 'NEXT_ROUTINE',
    '?': 'SHOW_SHORTCUTS'      // the Keyboard Shortcuts list
});

// Slash shows as "?": with Shift held the key types ?, so Alt+Shift+/ is the
// Alt+? the shortcut is known by.
const SHORTCUT_KEY_SYMBOLS = Object.freeze({ BracketLeft: '[', BracketRight: ']', Period: '.', Slash: '?' });

export function shortcutKeyName(code) {
    return Object.prototype.hasOwnProperty.call(SHORTCUT_KEY_SYMBOLS, code)
        ? SHORTCUT_KEY_SYMBOLS[code]
        : code.replace(/^Key/, '');
}

// ============================================================================
// GESTURE THRESHOLDS (pixels)
// ============================================================================

/**
 * Touch and mouse gesture thresholds
 * @constant {Object}
 */
export const GESTURE = Object.freeze({
    SWIPE_THRESHOLD: 400,          // Minimum distance for swipe recognition
    MOUSE_DRAG_THRESHOLD: 400,     // Minimum distance for mouse drag
    MOUSE_DRAG_START: 20,          // Minimum distance to start mouse drag
    TOUCH_SWIPE: 50,               // Minimum distance for touch swipe
    VERTICAL_SWIPE: 60,            // Minimum vertical distance for the focus task panel's swipe-to-skip (higher than TOUCH_SWIPE to avoid scroll-intent misfires)
    TAP_SLOP: 10,                  // px, per axis - How far a touch may travel between pointerdown and pointerup and still be a TAP. Further is a scroll or a drag. Used where a tap must be recognised without a click (WebKit sends none for a tap on non-interactive background)
    TASK_HOLD_SLOP: 15,            // px, per axis - How far a finger may drift during the TASK_DRAG_LONG_PRESS hold before it is read as a scroll and the hold is cancelled. Wider than the platforms' 8-10px on purpose: a thumb trembles while it waits, and a real scroll clears 15px long before the hold is up
    WHEEL_SCROLL_MIN: 10,          // Minimum wheel scroll to trigger action
    AXIS_DOMINANCE_RATIO: 1.5      // A swipe must exceed the OTHER axis by this factor to count — without it, a thumb arcing during a scroll reads as a sideways swipe
});

// ============================================================================
// ACHIEVEMENT MILESTONES
// ============================================================================

/**
 * Cycle completion milestones for unlocking features
 * @constant {Object}
 */
/**
 * Achievement milestone thresholds - SINGLE SOURCE OF TRUTH
 * Used by: cycleCompletion.js (reward unlocks), achievementsManager.js (achievement tracking)
 *
 * To change thresholds, edit ONLY this file.
 */
export const MILESTONES = Object.freeze({
    TASK_ORDER_GAME: 100,       // global cycles → unlock Task Order game
    // Global cycle counts that get the "N cycles completed across all your
    // routines!" message (cycleCompletion.checkForMilestone). Not the badge
    // tiers: 10, 200, 500 and 1000 have a message and no badge.
    ANNOUNCED_CYCLE_COUNTS: Object.freeze([10, 25, 50, 100, 200, 500, 1000]),

    // One-time celebration overlay thresholds (>= so backup restores past
    // the threshold still trigger once — see cycleCompletion/taskCycleReset)
    CELEBRATE_CYCLES_100: 100,  // global cycles completed
    CELEBRATE_CYCLES_500: 500,  // global cycles completed
    CELEBRATE_TASKS_500: 500,   // total tasks completed

    // Full milestone definitions (5 tiers: 5, 25, 50, 75, 100)
    // Emojis match vocab theme celebrate icons: 🔥 💪 📚 🧹 👑. `icon` is the
    // drawn badge (icons.js), shown wherever there is room for markup; the
    // emoji stays for plain text (🧹 included only where an icon cannot go).
    TIERS: Object.freeze([
        {
            id: 'milestone-5',
            name: 'Habit Tracker',
            emoji: '🔥',
            icon: 'badge-habit',
            cycles: 5,
            tasks: 5,
            reward: 'habit-tracker',
            rewardType: 'vocab-theme',
            rewardLabel: 'Habit Tracker Theme'
        },
        {
            id: 'milestone-25',
            name: 'Fitness',
            emoji: '💪',
            icon: 'badge-fitness',
            cycles: 25,
            tasks: 125,
            reward: 'fitness',
            rewardType: 'vocab-theme',
            rewardLabel: 'Fitness Theme'
        },
        {
            id: 'milestone-50',
            name: 'Scholar',
            emoji: '📚',
            icon: 'badge-scholar',
            cycles: 50,
            tasks: 250,
            reward: 'scholar',
            rewardType: 'vocab-theme',
            rewardLabel: 'Scholar Theme'
        },
        {
            id: 'milestone-75',
            name: 'Cleaning',
            emoji: '🧹',
            icon: 'badge-cleaning',
            cycles: 75,
            tasks: 375,
            reward: 'cleaning',
            rewardType: 'vocab-theme',
            rewardLabel: 'Cleaning Theme'
        },
        {
            id: 'milestone-100',
            name: 'Crowned',
            emoji: '👑',
            icon: 'badge-crowned',
            cycles: 100,
            tasks: 500,
            reward: 'whack-a-order',
            rewardType: 'game',
            rewardLabel: 'Whack-a-Order Game'
        }
    ])
});

// ============================================================================
// CHART / SVG DIMENSIONS
// ============================================================================

/**
 * SVG chart dimensions for stats panel doughnut chart
 * @constant {Object}
 */
export const CHART = Object.freeze({
    DOUGHNUT_CIRCUMFERENCE: 251.2, // SVG circle circumference (2 * PI * radius)
    DOUGHNUT_RADIUS: 40            // SVG circle radius
});

// ============================================================================
// CACHE CONFIGURATION
// ============================================================================

/**
 * Service worker cache configuration
 * Note: These are duplicated in service-worker.js for ES5 compatibility
 * @constant {Object}
 */
export const CACHE_CONFIG = Object.freeze({
    MAX_AGE_DAYS: 7,                           // Cache expiration in days
    MAX_AGE_MS: 7 * 24 * 60 * 60 * 1000        // Cache expiration in milliseconds
});

// ============================================================================
// Z-INDEX LAYERS
// ============================================================================

/**
 * Z-index stacking layers — single source of truth for JS usage.
 * Values mirror CSS custom properties in styles/base/variables.css.
 * @constant {Object}
 */
export const Z_INDEX = Object.freeze({
    BACKGROUND: -2,          // Background patterns
    BASE: 0,                 // Normal document flow
    CONTENT: 1,              // Minor elevation within components
    ELEVATED: 5,             // Progress bars, internal stacking
    EDIT_FOCUS: 50,          // Edit focus overlay (below header)
    HEADER: 100,             // Fixed header
    MENU: 500,               // Main menu overlay
    MODAL_BACKDROP: 999,     // Modal backdrops
    MODAL: 1000,             // Standard modals
    MODAL_HIGH: 2000,        // High-priority modals (storage, onboarding)
    OVERLAY_CRITICAL: 10000, // Import error overlays and the testing modal
    LONG_PRESS_HINT: 1001,   // Long-press label bubble — one above MODAL, matching .quick-actions-tooltip's calc(var(--z-modal) + 1). Inside a showModal() dialog the top layer decides instead; see longPressHint._ensureHintElement
    TOUR_OVERLAY: 10500,     // Guided tour overlay
    TOUR_TOOLTIP: 10501,     // Guided tour tooltip
    DEBUG: 99999,            // Debug utilities
    TASK_VIEW_HANDLE: 10,    // Task View Layout: drag handle — above task-search (5) and mini-cycle-title (1) so it doesn't get covered when card content shifts
    TASK_VIEW_DRAGGING: 20,  // Task View Layout: element being dragged — above other draggables' handles so it stays on top during drag
    TASK_VIEW_DOCK_MARKER: 21, // Task View Layout: "Drop to dock" marker — one above TASK_VIEW_DRAGGING. At CONTENT (1) the dragged element covered its own dock marker during a mouse drag (Dec 2026). Set in CSS (.tvl-snap-target); mirrored here
    NOTIFICATION: 100000,    // Notification container (above all overlays)
    NOTIFICATION_ACTIVE: 100001, // Dragging notification
    NOTIFICATION_BTN: 100002,    // Notification interactive buttons
    CRITICAL: 999999         // Boot critical errors only
});

// ============================================================================
// TIME CONSTANTS
// ============================================================================

/**
 * Standard time unit constants for date calculations
 * @constant {Object}
 */
export const TIME_UNITS = Object.freeze({
    MS_PER_SECOND: 1000,
    SECONDS_PER_MINUTE: 60,
    MINUTES_PER_HOUR: 60,
    HOURS_PER_DAY: 24,
    DAYS_PER_WEEK: 7,
    MS_PER_MINUTE: 60 * 1000,
    MS_PER_HOUR: 60 * 60 * 1000,
    MS_PER_DAY: 24 * 60 * 60 * 1000
});

// ============================================================================
// STORAGE KEYS — Single source of truth for localStorage key strings
// ============================================================================

/**
 * localStorage key constants
 * Prevents typos and enables find-all-references
 * @constant {Object}
 */
export const STORAGE_KEYS = Object.freeze({
    DATA: 'miniCycleData',
    MILESTONE_UNLOCKS: 'milestoneUnlocks',
    DARK_MODE: 'darkModeEnabled',
    CURRENT_THEME: 'currentTheme',
    LITE_DATA: 'miniCycleLite',
    LITE_MODE: 'miniCycleLiteMode',
    LITE_THEME: 'miniCycleLiteTheme',
    LITE_CYCLES: 'miniCycleLiteCycles',
    LITE_LIFETIME_COMPLETED: 'miniCycleLiteLifetimeCompleted',
    LITE_TODO_DELETED: 'miniCycleLiteToDoDeleted',
    LITE_CELEBRATED_BADGES: 'miniCycleLite_celebratedBadges',
    LITE_CELEBRATED_CLEARED_BADGES: 'miniCycleLite_celebratedClearedBadges',
    LITE_NOTIFICATIONS: 'miniCycleLiteNotifications',
    // 'on' | 'off'. Lite's collapsed/expanded view preference — the one Lite key
    // that was written but never listed here, so backups silently dropped it
    // (Sep 2026). Lite's autoSave() also READS a "...LiteCount" key that nothing
    // ever writes — a dead read that always yields 0 — so that one is NOT a key.
    LITE_FOCUS_MODE: 'miniCycleLiteFocusMode',
    FORCE_FULL_VERSION: 'miniCycleForceFullVersion',
    // First-run choice screen. Written by the static handler in miniCycle.html
    // and re-written when a factory reset raises that screen again in place.
    FIRST_RUN_CHOICE_SESSION: 'miniCycle_firstRunChoice',
    FIRST_RUN_CHOICE_MADE: 'miniCycle_firstRunChoiceMade',
    // sessionStorage: the "Backup restored" notice, carried across the page reload
    // that finishes a restore (backupRestoreManager.finishRestore), shown once the
    // reloaded app is up. Session-only, so it can never surface in a later visit.
    RESTORE_NOTICE_SESSION: 'miniCycle_restoreNotice',
    // sessionStorage: the notifications on screen when the page went away
    // (pagehide), shown again once the reloaded app is up, then dropped
    // (notifications.replayInterruptedNotices). Session-only and aged out after
    // UI_TIMEOUTS.NOTICE_REPLAY_WINDOW, so a later visit never sees them.
    NOTICE_REPLAY_SESSION: 'miniCycle_noticeReplay',
    // Flag of the retired one-time "miniCycle moved to /app" redirect (2.663–2.687,
    // removed at MJ's request). Nothing writes it now; uiBoot deletes it at boot.
    MOVED_TO_APP_NOTICE: 'miniCycle_movedToAppNotice',
    CONSOLE_CAPTURE_ENABLED: 'miniCycle_enableAutoConsoleCapture',
    CONSOLE_CAPTURE_BUFFER: 'miniCycle_capturedConsoleBuffer',
    // Whack-a-Order bests, per difficulty. Written by the self-contained game
    // page (games/miniCycle-taskOrder.js, which spells the literal itself), kept
    // apart from DATA so the game never rewrites the app's document (Oct 2026).
    TASK_ORDER_GAME_STATS: 'miniCycleTaskOrderStats',
    // Written by the example tracker plugin that was removed in Dec 2026. Kept
    // so the factory reset still sweeps it on a device that ran the example;
    // plugin data now lives in the document's `plugins` section.
    TIME_TRACKER: 'timeTrackerData'
});

/**
 * Task Timer's Edit timer dialog: the quick choices above its Hours / Minutes /
 * Seconds boxes, in seconds (5, 10, 15, 25, 45 minutes and 1 hour).
 * ui/countdownDialog.js. The default length is LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S.
 * @constant {ReadonlyArray<number>}
 */
export const TASK_TIMER_COUNTDOWN_PRESETS = Object.freeze([300, 600, 900, 1500, 2700, 3600]);

/**
 * Limits for plugin-owned data — the optional `plugins` section of the state
 * document (utils/pluginData.js, SCHEMA_2_6.md "Plugins"). Checked when a
 * plugin writes and when a backup's section is restored; never used to trim
 * what a user already has.
 */
export const PLUGIN_STORAGE = Object.freeze({
    MAX_NAMESPACES: 50,            // Plugin ids accepted in one document
    MAX_DEPTH: 32,                 // Nesting depth allowed inside one plugin's data
    MAX_SETTINGS: 20,              // Settings kept for one plugin (its `settings` map; pluginCatalog.js lists the ones a plugin offers)
    MAX_SETTING_NUMBER: 604800,    // 7 days in seconds - the largest number a plugin setting may store (a length: Task Timer's Default Timer Length is at most 23:59:59); each setting's own range is the catalog's
    MAX_BYTES: 1024 * 1024,        // Serialized size of the whole section. Every AppState save rewrites the document, so this bounds what plugins add to each save; also keeps it well inside the ~5 MB localStorage quota
    MAX_TASK_BYTES: 2048           // Serialized size of one task's `plugins` section (every plugin's per-task values together; Task Timer's countdown length). A task is copied into templates, .mcyc files and undo snapshots, so this stays small
});

/**
 * Where AppState keeps the raw stored document, byte for byte, before migrating it
 * to a newer schema: `<DATA>_pre-migration_<timestamp>` (appState._migrateIfOlder),
 * beside the `<DATA>_corrupted_<ts>` copies dataRecovery keeps. Settings → Data
 * Management lets the user download, restore or delete it (backupRestoreManager).
 * Only the newest copy is kept: writing one removes the older ones
 * (appState._removeOlderPreMigrationCopies). Not a STORAGE_KEYS entry: the key is dynamic, and the factory reset sweeps it by
 * the name-matching rule.
 * @constant {string}
 */
export const PRE_MIGRATION_BACKUP_PREFIX = `${STORAGE_KEYS.DATA}_pre-migration_`;

/**
 * Why a session snapshot was taken (stored on the record as metadata.trigger):
 * on app open, or when the app was hidden (tab switched, window minimised, app
 * backgrounded). backupManager writes it; Settings → automatic backups reads it.
 */
export const BACKUP_TRIGGERS = Object.freeze({ OPEN: 'open', HIDE: 'hide' });

/**
 * Web Locks names (navigator.locks), shared by every tab of the app.
 * RECURRING_SPAWN: held while the recurring watcher decides which tasks are due
 * and saves them (recurringWatcher.js), so two tabs never spawn at once — the
 * second one waits, then sees the first one's save.
 */
export const LOCK_NAMES = Object.freeze({ RECURRING_SPAWN: 'minicycle:recurring-spawn' });

/**
 * Sound effects (features/soundEffects.js), played when Settings → Behavior →
 * Sound effects is on (`settings.soundEffects`: on for new users since Nov 2026;
 * older data has no value and reads as off). Name → file, relative to the app
 * page. MP3 only: every browser the feature gate admits plays it, at a fifth of
 * the WAV size. The WAV / MIDI sources live outside web/ so they never ship.
 */
export const SOUNDS = Object.freeze({
    CLEAR: 'clear',   // To-Do mode clears: the Clear button (cycleCompletion.showClearAnimation), or the last task checked (showCompletionAnimation in To-Do mode)
    RESET: 'reset',   // a cycle completes and the routine resets (cycleCompletion.showCompletionAnimation, cycle modes)
    TIMER: 'timer'    // a Task Timer countdown reaches 0:00 (other/taskTimerPlugin.js, through the plugin host's playSound)
});
export const SOUND_FILES = Object.freeze({
    [SOUNDS.CLEAR]: 'assets/sounds/clear.mp3',
    [SOUNDS.RESET]: 'assets/sounds/reset.mp3',
    [SOUNDS.TIMER]: 'assets/sounds/timer.mp3'
});

/**
 * The daily backup FILE the native shells write to a folder on the device
 * (storage/backupFolder.js): desktop → Documents/<DESKTOP_DIR> through the
 * shell's IPC (the folder name is also spelled in desktop/src/backupFiles.js —
 * the shell is a separate package); Android → the public Documents/<ANDROID_DIR>
 * folder through the Filesystem plugin; iPhone → <IOS_DIR> inside the app's own
 * Documents folder, which the two Files keys in Info.plist make visible under
 * On My iPhone → miniCycle (and which is deleted with the app). One file per
 * local day.
 */
export const BACKUP_FOLDER = Object.freeze({
    DESKTOP_DIR: 'miniCycle Backups',
    ANDROID_DIR: 'miniCycle',
    IOS_DIR: 'Backups',
    FILE_PREFIX: 'miniCycle-auto-backup-',
    FILE_PATTERN: /^miniCycle-auto-backup-\d{4}-\d{2}-\d{2}\.json$/
});

// ============================================================================
// CUSTOM EVENT NAMES — Single source of truth for document.dispatchEvent
// ============================================================================

/**
 * Custom event names dispatched on `document` for cross-module coordination.
 * Use these instead of string literals so callers and listeners stay in sync.
 * @constant {Object}
 */
export const EVENTS = Object.freeze({
    /** Dispatched on body (bubbles) by taskSearch whenever the sort chip
     *  changes, including reset. body.dataset.taskSort carries the new value;
     *  focusTaskPanel re-renders so the Task tab browses the same order. */
    TASK_SORT_CHANGED: 'app:taskSortChanged',
    /** Dispatched on document by taskCycleReset.deleteCompletedTasksImpl after
     *  To-Do mode's Clear removed tasks: detail = { routineId, count }.
     *  Focus View's Task card shows the clear (focusTaskPanel), as it shows a
     *  finished cycle; the To-Do mode list never clears by itself. */
    TASKS_CLEARED: 'tasks:cleared',
    FOCUS_MODE_ACTIVATED: 'focusMode:activated',
    FOCUS_MODE_DEACTIVATED: 'focusMode:deactivated',
    /** Dispatched on document by panelCarousel after a panel becomes active:
        detail = { id, previousId, index, changed }. */
    PANEL_CAROUSEL_CHANGED: 'panelCarousel:changed',
    /** Dispatched on document by uiBoot when Escape was pressed and nothing
        was closing (no open dialog, no open menu, no text field focused):
        every module that holds transient UI state — a tooltip, a hover
        reveal, an open dropdown — drops it. The generic sweep (task option
        reveals, drag marks, body classes, long-press hints) runs before the
        event; this is for state only its owner can see. */
    UI_ESCAPE_RESET: 'ui:escapeReset',
    ROUTINE_BROWSER_CLOSED: 'routines:browserClosed', // routineBrowser's dialog closed: notifications held while Browse was on screen show now
    TIME_FORMAT_CHANGED: 'app:timeFormatChanged', // on document, by utils/timeFormat.applyTimeFormat when the applied Time Format changes (detail.format): time boxes swap and shown times redraw
    ROUTINE_OPEN_VIEW_CHANGED: 'routines:openViewChanged', // routineSwitcher when settings.routineOpenView changes (detail.view 'list' | 'browse'): Quick Actions and the Focus View menu relabel their open-routines entry
    /** Dispatched on document by the undo wrapper just before it captures the
        pre-write snapshot for a user action. A module holding coalesced writes
        of its own (taskViewLayoutManager's drag positions) flushes them on this,
        so its entry lands on the undo stack BEFORE the action that followed
        it — the order the user performed them. */
    UNDO_SNAPSHOT_PENDING: 'undo:snapshotPending',
    /** Dispatched on document by storagePersistence when the browser's answer
        to the persistent-storage request changes (e.g. granted on the first
        tap): detail = { persisted, level, homeScreen } — protectionLevel() and
        suggestsHomeScreen() at that moment. Settings redraws its storage line. */
    STORAGE_PERSISTENCE_CHANGED: 'storage:persistenceChanged',
    /** Dispatched on document after settings.soundEffects is saved — by the
        Settings switch and by the 'sound-effects' quick action: detail =
        { enabled }. Quick Actions redraws so the action shows the new state. */
    SOUND_EFFECTS_CHANGED: 'sound:effectsChanged',
    FIRST_RUN_REARM: 'firstrun:rearm',          // backupRestoreManager after an IN-PLACE factory reset: the choice screen is back, the origin is empty again (inline rotators and the + shimmer re-arm on it)
    ADD_TASK_DISCOVERED: 'ui:addTaskDiscovered', // uiBoot when a task is added through the input bar: modeManager clears the + button's first-time shimmer and records the discovery
    TASK_INLINE_EDIT_ENDED: 'task:inlineEditEnded' // taskCRUD when an inline task edit closes (saved, unchanged or cancelled): TaskRenderer runs the refresh it held back while the edit was open
});

// ============================================================================
// DOM CSS CLASSES — Single source of truth for classList operations
// ============================================================================

/**
 * CSS class name constants for classList.add/remove/toggle/contains
 * Prevents typos and enables find-all-references
 * @constant {Object}
 */
export const DOM_CLASSES = Object.freeze({
    // Routine switcher: a routine is selected, so a phone trades the storage bar for its actions and preview
    ROUTINE_HAS_SELECTION: 'has-routine-selection',
    // Focus View: Home <-> Focus layout change in progress; the card's own transitions are off
    VIEW_SWITCHING: 'view-switching',
    // Routine switcher: the theme picker is open, and takes the desktop preview's place
    THEME_PICKER_OPEN: 'theme-picker-open',

    // Stats panel: the second half of the progress line ("this cycle"), its own line when narrow
    STATS_PROGRESS_ROUND: 'stats-progress-round',

    // Full-screen start-up notices (appInit) — styles in components/modals.css
    CRITICAL_NOTICE: 'critical-notice',
    CRITICAL_NOTICE_PANEL: 'critical-notice-panel',
    CRITICAL_NOTICE_TITLE: 'critical-notice-title',
    CRITICAL_NOTICE_TEXT: 'critical-notice-text',
    CRITICAL_NOTICE_PREVIEW: 'critical-notice-preview',
    CRITICAL_NOTICE_ACTIONS: 'critical-notice-actions',
    CRITICAL_NOTICE_BTN: 'critical-notice-btn',
    CRITICAL_NOTICE_BTN_PRIMARY: 'critical-notice-btn-primary',

    // Browse Routines (routine/routineBrowser.js). Own classes on purpose — NOT
    // .task / .task-text: app code queries those page-wide (clearTransientTaskState,
    // drag, counts) and would sweep up the read-only preview's copies.
    KEYBOARD_ONLY: 'keyboard-only',   // hidden on phones, which have no keyboard (modals.css, with the Keyboard Shortcuts items)
    ROUTINE_SWITCHER_BTN_LABEL: 'routine-switcher-btn-label',   // "Routines" beside the Home View routine button's icon (folder or cards)
    ROUTINE_LIST_EXPANDED: 'routine-list-expanded',   // on .mini-cycle-switch-modal-content: the routine list has the window
    RB_TOP: 'rb-top',
    RB_CORNER_BTN: 'rb-corner-btn',
    RB_CLOSE_BTN: 'rb-close-btn',
    RB_SORT: 'rb-sort',
    RB_SORT_BTN: 'rb-sort-btn',
    RB_SEARCH_BTN: 'rb-search-btn',
    RB_IMPORT_BTN: 'rb-import-btn',     // Browse's top bar: import a routine from a file (the menu's Import)
    RB_SEARCH: 'rb-search',
    RB_SEARCH_INPUT: 'rb-search-input',
    RB_SEARCH_CLOSE: 'rb-search-close',
    RB_LAYOUT: 'rb-layout',
    RB_LAYOUT_BTN: 'rb-layout-btn',
    RB_STAGE: 'rb-stage',
    RB_TRACK: 'rb-track',
    RB_NAV_BTN: 'rb-nav-btn',
    RB_CARD: 'rb-card',
    RB_GRID: 'rb-grid',
    RB_TILE: 'rb-tile',
    RB_TILE_HEAD: 'rb-tile-head',
    RB_TILE_NAME: 'rb-tile-name',
    RB_TILE_MORE: 'rb-tile-more',
    RB_PANEL: 'rb-panel',
    RB_PANEL_TITLE: 'rb-panel-title',
    RB_CURRENT_TAG: 'rb-current-tag',
    RB_TASKS: 'rb-tasks',
    RB_TASK: 'rb-task',
    RB_TASK_DONE: 'rb-task--done',
    RB_CHECK: 'rb-check',
    RB_EMPTY: 'rb-empty',
    RB_INFO: 'rb-info',
    RB_TITLE_ROW: 'rb-title-row',
    RB_TITLE: 'rb-title',
    RB_META: 'rb-meta',
    RB_ACTIONS: 'rb-actions',
    RB_OPEN_BTN: 'rb-open-btn',
    RB_CREATE_BTN: 'rb-create-btn',
    RB_DELETE_BTN: 'rb-delete-btn',     // Browse: delete the routine shown (the list's delete and confirm)
    RB_ACTION_BTN: 'rb-action-btn',     // Browse: the icon-and-text buttons either side of Open
    SHORTCUTS_INTRO: 'shortcuts-intro',     // Keyboard Shortcuts dialog: intro line
    SHORTCUTS_ROW: 'shortcuts-row',         // Keyboard Shortcuts dialog: one key + description pair
    SHORTCUTS_START: 'shortcuts-start',     // Keyboard Shortcuts dialog: "Start with these", the view's five keys
    SHORTCUTS_MORE: 'shortcuts-more',       // Keyboard Shortcuts dialog: the link to the user manual's complete list
    SHORTCUTS_NOTE: 'shortcuts-note',       // Keyboard Shortcuts dialog: the line on turning single keys on
    // ---- Visibility ----
    HIDDEN: 'hidden',
    VISIBLE: 'visible',
    LONG_PRESS_HINT: 'long-press-hint',
    SHOW: 'show',
    HIDE: 'hide',
    HIDE_LEFT: 'hide-left',    // panel carousel: hidden panel sits left of the active one
    HIDE_RIGHT: 'hide-right',  // panel carousel: hidden panel sits right of the active one
    COLLAPSED: 'collapsed',

    // ---- State ----
    ACTIVE: 'active',
    SELECTED: 'selected',
    CURRENT_ROUTINE: 'current-routine',
    CHECKED: 'checked',
    DISABLED: 'disabled',

    // ---- Task ----
    TASK: 'task',
    TASK_CONTENT: 'task-content',
    TASK_TEXT: 'task-text',
    TASK_NOTE: 'task-note',   // a plugin's short note on a task row (task/taskNoteRegistry.js)
    TASK_NOTES: 'task-notes', // the line under a task's name that holds its plugin notes (task/taskNoteRegistry.js)
    FOCUS_TASK_PLUGIN_BTN: 'focus-task-plugin-btn', // a plugin's task button on the Focus View Task panel card, drawn with its label (task/taskOptionRegistry.js)
    FOCUS_TASK_PLUGIN_ACTIONS_SEVERAL: 'focus-task-plugin-actions--several', // that row holding two buttons with times (Task Timer's Stopwatch and Timer): drawn smaller, to share one line
    FOCUS_TASK_PLUGIN_ITEM: 'focus-task-plugin-item', // one plugin button on that card, with the slot for its note when it has one (ui/focusTaskPanel.js)
    FOCUS_TASK_PLUGIN_NOTE: 'focus-task-plugin-note', // that slot: the button's note is drawn here, beside it, instead of under the task's name
    PLUGIN_OPTION_LABEL: 'plugin-option-label',   // the visible label of a labelled plugin task button (task/taskOptionRegistry.js)
    // A plugin's introduction (ui/pluginIntroDialog.js; styles in task-options.css, its diagrams with their plugin's CSS)
    PLUGIN_INTRO_CONTENT: 'plugin-intro-content',
    PLUGIN_INTRO_KICKER: 'plugin-intro-kicker',
    PLUGIN_INTRO_STAGE: 'plugin-intro-stage',
    PLUGIN_INTRO_DIAGRAM: 'plugin-intro-diagram',
    PLUGIN_INTRO_SLIDE_TITLE: 'plugin-intro-slide-title',
    PLUGIN_INTRO_SLIDE_BODY: 'plugin-intro-slide-body',
    PLUGIN_INTRO_DOTS: 'plugin-intro-dots',
    PLUGIN_INTRO_DOT: 'plugin-intro-dot',
    PLUGIN_INTRO_POSITION: 'plugin-intro-position',
    PLUGIN_INTRO_ACTIONS: 'plugin-intro-actions',
    PLUGIN_INTRO_OFFER: 'plugin-intro-offer',       // the Add button when the introduction is an offer (ui/pluginAnnouncement.js)
    // The Plugins window (ui/pluginsWindow.js; styles in task-options.css)
    PLUGINS_WINDOW_CONTENT: 'plugins-window-content',
    PLUGINS_WINDOW_INTRO: 'plugins-window-intro',
    PLUGINS_WINDOW_LIST: 'plugins-window-list',
    PLUGINS_WINDOW_CARD: 'plugins-window-card',
    PLUGINS_WINDOW_HEAD: 'plugins-window-head',
    PLUGINS_WINDOW_NAME: 'plugins-window-name',
    PLUGINS_WINDOW_STATUS: 'plugins-window-status',
    PLUGINS_WINDOW_STATUS_ADDED: 'plugins-window-status--added',
    PLUGINS_WINDOW_DESC: 'plugins-window-desc',
    PLUGINS_WINDOW_SHOW: 'plugins-window-show',   /* the "Show in this routine" switch row */
    PLUGINS_WINDOW_ACTIONS: 'plugins-window-actions',
    TOGGLE_SWITCH: 'toggle-switch',
    SPECIFIC_DATE_ENTRY: 'specific-date-entry',   // one date row in the recurring form (its date, its remove button); the class forms.css, recurring.css and accessibility.css style
    TOGGLE_SLIDER: 'toggle-slider',
    BTN_COMPACT: 'btn-compact',
    THREE_DOTS_BTN: 'three-dots-btn',
    HOVER_ENABLED: 'hover-enabled',

    // ---- Task State ----
    RECURRING: 'recurring',
    VISUALLY_HIDDEN: 'visually-hidden',  // on screen for assistive tech only (helpers.css)
    ROUTINE_CREATION_MODES: 'routine-creation-modes',   // the creation dialog's Auto Cycle / Manual Cycle / To-Do radios (shown once a routine exists)
    ROUTINE_CREATION_MODE: 'routine-creation-mode',     // one of those radios with its name
    ROUTINE_CREATION_THEME: 'routine-creation-theme',   // the creation dialog's theme choice: palette button + chips (once a theme is unlocked)
    ROUTINE_CREATION_THEME_BTN: 'routine-creation-theme-btn',
    LOAD_SAMPLE_BTN: 'load-sample-btn',               // the creation dialog's Load Sample (under Cancel / Create; placement only, .btn.btn-secondary draws it)
    SAMPLE_LIST_MORE: 'sample-list--more',            // the sample list has more below: its bottom edge fades, the cue that it scrolls (routineManager)
    SAMPLE_BACK_BTN: 'sample-back-btn',               // the sample list's Back, in its header's corner (placement only, .btn.btn-secondary draws it)
    ANNOUNCE_REGION: 'announce-region', // the hidden live region announce() keeps inside an open modal dialog
    HIGH_PRIORITY: 'high-priority',
    KEPT_TASK: 'kept-task',
    SHOW_DELETE_INDICATOR: 'show-delete-indicator',
    DELETE_WHEN_COMPLETE_ACTIVE: 'delete-when-complete-active',
    REMINDER_ACTIVE: 'reminder-active',
    OVERDUE_TASK: 'overdue-task',
    DUE_DATE: 'due-date',                 // The due-date line under a task (a button that opens the picker)
    DUE_DATE_TEXT: 'due-date-text',
    DUE_DATE_ICON: 'due-date-icon',
    DUE_DATE_OVERDUE: 'due-date-overdue',
    DUE_DATE_PICKER: 'due-date-picker',
    DUE_DATE_PICKER_OVERLAY: 'due-date-picker-overlay',
    DUE_DATE_PICKER_FIELD: 'due-date-picker-field',
    DUE_DATE_PICKER_ACTIONS: 'due-date-picker-actions',
    DUE_DATE_PICKER_CLEAR: 'due-date-picker-clear',

    // ---- Drag & Drop ----
    DRAGGING: 'dragging',
    DRAGGABLE: 'draggable',
    LONG_PRESSED: 'long-pressed',
    REARRANGING: 'rearranging',
    DROP_TARGET: 'drop-target',
    RECURRING_PAUSED: 'recurring-paused',     // Recurring panel row whose template is paused
    MOVE_UP: 'move-up',
    MOVE_DOWN: 'move-down',

    // ---- Task Options Mode ----
    SHOW_THREE_DOTS_ENABLED: 'show-three-dots-enabled',

    // ---- Edit Focus ----
    EDIT_FOCUS_OVERLAY: 'edit-focus-overlay',
    EDIT_FOCUS_INNER: 'edit-focus-inner',
    EDIT_FOCUS_RAISED: 'edit-focus-raised',
    EDIT_FOCUS_TARGET: 'edit-focus-target',
    EDIT_FOCUS_ACTIVE: 'active',
    CYCLE_ITEM_EDIT_INPUT: 'cycle-item-edit-input',  // routine switcher's inline rename box
    TOUR_PROMPTS_BTN_LABEL: 'tour-prompts-btn-label', // text of the Enable/Disable Tour Prompts buttons (Settings + menu)
    SEARCH_PAGE_OVERLAY: 'search-page-overlay',

    // ---- Theme ----
    DARK_MODE: 'dark-mode',

    // ---- Boot / Loader ----
    APP_LOADING: 'app-loading',
    FADE_OUT: 'fade-out',

    // ---- Device Mode ----
    DESKTOP_MODE: 'desktop-mode',
    TOUCH_MODE: 'touch-mode',

    // ---- Animation ----
    LOGO_SPIN: 'logo-spin',
    LOGO_FLASH: 'logo-flash',                 // the task-check flash: a glowing disc of the checkbox colour behind the logo (uiEffects.triggerLogoBackground, header.css)
    COMPLETE_ANIMATION: 'mini-cycle-complete-animation',
    CLEAR_ANIMATION: 'mini-cycle-clear-animation',
    MILESTONE_ANIMATION: 'mini-cycle-milestone',

    // ---- Layout ----
    TASK_CARD_GROUP: 'task-card-group',
    TVL_DRAGGABLE: 'tvl-draggable',          // Task View Layout: an element registered as draggable
    TVL_HANDLE: 'tvl-handle',                // Task View Layout: drag handle button injected into a draggable
    TVL_HANDLE_HOST: 'tvl-handle-host',      // Task View Layout: child element that visually hosts the handle (positioned ancestor for the handle)
    TVL_HOVERED: 'tvl-hovered',              // Task View Layout: JS-tracked hover state on a draggable (replaces :hover so reveal is deterministic)
    TVL_DRAGGING: 'tvl-dragging',            // Task View Layout: applied to element while drag is in progress
    COMPLETE_BELOW_CARD: 'complete-below-card',  // Desktop Home: the user docked Complete Cycle under the routine card (body)
    TVL_CUSTOMIZED: 'tvl-customized',        // Task View Layout: element has been moved from its default position
    TVL_SNAP_HOVER: 'tvl-snap-hover',        // Task View Layout: dragged element is inside its snap-back zone
    TVL_SNAP_TARGET: 'tvl-snap-target',      // Task View Layout: visual indicator showing the snap-back zone
    TVL_SNAP_TARGET_VISIBLE: 'tvl-snap-target--visible',  // Task View Layout: indicator is shown (drag in progress)
    TVL_SNAP_TARGET_ACTIVE: 'tvl-snap-target--active',    // Task View Layout: dragged element is currently inside this indicator's zone
    TVL_SNAP_TARGET_LABEL: 'tvl-snap-target__label',      // Task View Layout: text label inside the snap-target indicator
    MODE_DESCRIPTION_VISIBLE: 'mode-description-visible',
    MODE_RADIO_ROW: 'mode-radio-row',
    MODE_RADIO_OPTION: 'mode-radio-option',
    HELP_WINDOW_SIDE: 'help-window-side',
    HELP_WINDOW_CONTENT: 'help-window-content',      // the Help window's message area (helpWindowManager rewrites only this; the drag handle and the recall button beside it stay put)
    HELP_WINDOW_FADE: 'help-window-fade',            // on the message area for one fade-in when the kind of message changes
    HELP_WINDOW_ICON: 'help-window-icon',            // a line's leading icon; Focus View hides it (focus-mode.css)
    HELP_WINDOW_RECALL: 'help-window-recall',        // the keyboard / screen-reader button for "show the last message again" (a tap on the window does the same)
    HELP_WINDOW_ACTIONABLE: 'help-window--actionable', // on the Help window while a tap would do something (dismiss the message showing, bring the last one back, or step on from a plugin's line)
    ONBOARDING_ACTIVE: 'onboarding-active',
    FOCUS_MODE: 'focus-mode',
    // On <body> while the task search's sort chip is anything but Default.
    // The sorted view has no meaningful "up"/"down", and a reorder written
    // through it silently rewrote the real routine order (measured Oct 2026),
    // so drag-and-drop and the move arrows pause while it is set.
    TASKS_SORTED: 'tasks-sorted',
    // Focus task card, empty routine (no tasks at all) — drops the card's
    // chrome so the message sits on the background rather than inside a card
    // wrapped around nothing. NOT the all-done state, which keeps its card.
    FOCUS_TASK_EMPTY: 'focus-task-empty',
    FIRST_RUN_WELCOME: 'first-run-welcome',
    FIRST_RUN_WELCOME_VISIBLE: 'first-run-welcome--visible',
    FIRST_RUN_WELCOME_ACTIVE: 'first-run-welcome-active',
    FOCUS_FIRST_RUN_NOTICE: 'focus-first-run-notice',   // the one Focus View notice every first run shows (onboardingManager); the Help window's Task tab tip waits while it is up
    FIRST_RUN_WELCOME_MESSAGE: 'first-run-welcome__message',
    FIRST_RUN_WELCOME_MESSAGE_FADING: 'first-run-welcome__message--fading',
    FIRST_RUN_WELCOME_TITLE_FADING: 'first-run-welcome__title--fading',
    FIRST_RUN_WELCOME_TOGGLE: 'first-run-welcome__toggle',
    FIRST_RUN_WELCOME_PAUSED: 'first-run-welcome--paused',
    FIRST_RUN_WELCOME_NAV: 'first-run-welcome__nav',
    FIRST_RUN_WELCOME_NAV_PREV: 'first-run-welcome__nav--prev',
    FIRST_RUN_WELCOME_NAV_NEXT: 'first-run-welcome__nav--next',
    FIRST_RUN_WELCOME_NAV_HIDDEN: 'first-run-welcome__nav--hidden',
    FIRST_RUN_WELCOME_LOGO: 'first-run-welcome__logo',
    // Cycle-demo SVG (slide 3 of the welcome carousel — animated demonstration
    // of three tasks completing and the cycle counter advancing).
    CYCLE_DEMO: 'cycle-demo',
    CYCLE_DEMO_TASK: 'cycle-demo__task',
    CYCLE_DEMO_TASK_DONE: 'cycle-demo__task--done',
    CYCLE_DEMO_CIRCLE: 'cycle-demo__circle',
    CYCLE_DEMO_CHECK: 'cycle-demo__check',
    CYCLE_DEMO_LABEL: 'cycle-demo__label',
    CYCLE_DEMO_STRIKE: 'cycle-demo__strike',
    CYCLE_DEMO_COUNTER: 'cycle-demo__counter',
    CYCLE_DEMO_COUNT: 'cycle-demo__count',
    CYCLE_DEMO_COMPLETE_TEXT: 'cycle-demo__complete',
    CYCLE_DEMO_COMPLETE_VISIBLE: 'cycle-demo--complete',
    CYCLE_DEMO_COUNTER_PULSE: 'cycle-demo--counter-pulse',
    CYCLE_DEMO_DIVIDER: 'cycle-demo__divider',
    CYCLE_DEMO_SUBTITLE: 'cycle-demo__subtitle',
    CYCLE_DEMO_ARROW: 'cycle-demo__arrow',
    FIRST_RUN_MODE: 'first-run-mode',       // on #app-loader while the choice screen is up
    MC_FIRST_RUN: 'mc-first-run',           // on <html>; critical.css lays the screen out from it
    FIRST_RUN_PICKING: 'first-run-picking', // on <body> from a first-run Create / Sample pick until its routine exists (appInit): hides the empty state, which would otherwise flash "Your routine is empty" before the dialog / the sample
    FIRST_RUN_BTN: 'first-run-btn',
    FIRST_RUN_BTN_CHOSEN: 'is-chosen',
    FIRST_RUN_SPLASH: 'first-run-splash',
    FIRST_RUN_SPLASH_VISIBLE: 'first-run-splash--visible',
    FIRST_RUN_SPLASH_FADING: 'first-run-splash--fading',
    FIRST_RUN_SPLASH_CHAR: 'first-run-splash__char',
    FIRST_RUN_SPLASH_TITLE: 'first-run-splash__title',
    FIRST_RUN_SPLASH_LINE: 'first-run-splash__line',
    FIRST_RUN_SPLASH_WORD: 'first-run-splash__word',
    FIRST_RUN_SPLASH_WORD_LANDING: 'first-run-splash__word--landing',
    FIRST_RUN_WELCOME_TITLE: 'first-run-welcome__title',
    FIXED_HEADER_CONTAINER: 'fixed-header-container',
    DROPDOWN_OPEN: 'dropdown-open',
    REFRESHING: 'refreshing',

    // ---- Modals (generic) ----
    // The shared dialog shell from styles/components/modals.css. Reusable by any
    // modal that needs no bespoke chrome — see features/tipArchive.js.
    MODAL: 'modal',
    MODAL_CONTENT: 'modal-content',

    // ---- Tip Archive ----
    // Label span inside a menu button. iconInit.js wraps the icon in its OWN
    // <span class="icon">, so a module setting button text MUST target this
    // class — a bare querySelector('span') hits the icon wrapper and wipes the SVG.
    MENU_ITEM_LABEL: 'menu-item-label',
    // Bespoke shell + has-corner-logo: the house pattern every other modal uses
    // (themes / preferences / settings / feedback). Bare .modal-content is a
    // different visual language and reads as foreign beside them.
    TIP_ARCHIVE_MODAL_CONTENT: 'tip-archive-modal-content',
    TIP_ARCHIVE_BODY: 'tip-archive-body',
    HAS_CORNER_LOGO: 'has-corner-logo',
    MODAL_SUBTITLE: 'modal-subtitle',     // the one-line description under a modal's title (modals.css)
    ICON: 'icon',                         // the wrapper span an SVG icon sits in (styles/components/icons.css)
    // The button system (buttons.css): .btn plus one role, or .close-bar.
    BTN: 'btn',
    BTN_PRIMARY: 'btn-primary',
    BTN_SECONDARY: 'btn-secondary',
    BTN_DANGER: 'btn-danger',
    BTN_SM: 'btn-sm',                     // size modifier: a compact button inside a strip or a toolbar row
    BTN_ICON: 'btn-icon',                 // shape modifier: a round, icon-only button the size of the touch target; its .btn-label (if any) is hidden, so it needs an aria-label
    BTN_LABEL: 'btn-label',               // a button's visible text, the part .btn-icon hides
    CLOSE_BAR: 'close-bar',
    MODAL_CLOSE_BAR: 'modal-close-bar',   // a .close-bar flush along a padded modal's bottom (modals.css)
    // Hooks that ride alongside a system class on the same button
    MINI_CYCLE_BTN_CANCEL: 'miniCycle-btn-cancel',
    MINI_CYCLE_BTN_CONFIRM: 'miniCycle-btn-confirm',
    CHANGE_RECURRING_BTN: 'change-recurring-btn',
    HISTORY_BACK_BTN: 'history-back-btn',
    HISTORY_TAB: 'history-tab',   // a tab in the History modal: Events, Cleared Tasks, and a plugin's (features/historyTabRegistry.js)
    ACHIEVEMENTS_BACK_BTN: 'achievements-back-btn',
    // Settings' full-width row layout; the look comes from .btn + a role.
    SETTINGS_BTN: 'settings-btn',
    // A number box you type in or pick from a list (ui/numberCombo.js), and the
    // time of day made of them (ui/timeField.js) when Time Format is 12- or 24-hour.
    // The question-dialog frame (utils/notifications.js showChoiceModal, styles/components/modals.css)
    MINI_MODAL_DIALOG: 'mini-modal-dialog',
    MINI_MODAL_BOX: 'mini-modal-box',
    MINI_MODAL_HEADER: 'mini-modal-header',
    MINI_MODAL_BODY: 'mini-modal-body',
    MINI_MODAL_BUTTONS: 'mini-modal-buttons',
    // Task Timer's Edit timer dialog (ui/countdownDialog.js, styles/components/task-timer.css)
    COUNTDOWN_DIALOG: 'countdown-dialog',
    COUNTDOWN_TASK: 'countdown-task',               // the task's name under the title
    COUNTDOWN_CHIPS: 'countdown-chips',             // the quick choices
    COUNTDOWN_CHIP: 'countdown-chip',
    COUNTDOWN_FIELDS: 'countdown-fields',           // Hours / Minutes / Seconds
    COUNTDOWN_FIELD: 'countdown-field',
    COUNTDOWN_FIELD_LABEL: 'countdown-field-label',
    COUNTDOWN_ERROR: 'countdown-error',             // "Choose a length longer than 0:00."
    COUNTDOWN_HINT: 'countdown-hint',               // when the timer goes back to this length
    NUMBER_COMBO: 'number-combo',
    NUMBER_COMBO_INPUT: 'number-combo-input',
    NUMBER_COMBO_TOGGLE: 'number-combo-toggle',
    NUMBER_COMBO_LIST: 'number-combo-list',
    NUMBER_COMBO_LIST_UP: 'number-combo-list--up',     // opened above the box: no room below
    NUMBER_COMBO_OPTION: 'number-combo-option',
    TIME_FIELD: 'time-field',
    TIME_FIELD_SEPARATOR: 'time-field-separator',
    PLUGIN_OPTION_BOX: 'plugin-option-box',     // Customize Task Buttons: a plugin's box holding a row per button it offers
    SETTINGS_OPTION: 'settings-option',         // a setting's row: its switch, then its name and line
    SETTINGS_OPTION_TEXT: 'settings-option-text',   // …the name and the line, stacked
    SETTINGS_OPTION_LENGTH: 'settings-option--length', // …a plugin's length setting: a button showing the length (it opens Edit timer), then the name and line
    SETTINGS_DESC: 'settings-desc',             // a setting's explanation line
    SETTINGS_BTN_DESC: 'settings-btn-desc',     // …under a Settings button (Reset Options)
    PLUGIN_RESET_OPTIONS: 'plugin-reset-options',   // Reset Options: where the plugins' own resets are drawn
    SETTINGS_BTN_GHOST: 'settings-btn-ghost',
    AUTO_BACKUPS_TOGGLE_LABEL: 'auto-backups-toggle-label',
    AUTO_BACKUPS_LIST: 'auto-backups-list',
    AUTO_BACKUP_ITEM: 'auto-backup-item',
    AUTO_BACKUP_META: 'auto-backup-meta',
    AUTO_BACKUP_KIND: 'auto-backup-kind',
    AUTO_BACKUP_WHEN: 'auto-backup-when',
    AUTO_BACKUP_RESTORE: 'auto-backup-restore',
    // ---- Welcome Screen (modules/ui/titleScreen.js) ----
    // NOTE: deliberately NOT reusing .first-run-choice. critical.css hides it
    // with `html:not(.mc-first-run) .first-run-choice { display: none }`, and a
    // returning user never carries that class — the surface would be invisible
    // to exactly the audience it is built for, with nothing thrown.
    TITLE_SCREEN: 'title-screen',
    TITLE_SCREEN_STAGE: 'title-screen-stage',   // plays #app-loader's part; critical.css twins target its id
    TITLE_SCREEN_INNER: 'title-screen-inner',
    TITLE_SCREEN_LOGO: 'title-screen-logo',
    TITLE_SCREEN_TIP: 'title-screen-tip',
    TITLE_SCREEN_TAGLINE: 'title-screen-tagline',
    TITLE_SCREEN_CREDIT: 'title-screen-credit',
    TITLE_SCREEN_FOOTER: 'title-screen-footer',
    // Crossfade state on .first-run-usecase-text (critical.css). Not the same as
    // ACTIVE ('active') above — that one is unrelated task/panel state.
    IS_ACTIVE: 'is-active',
    TITLE_SCREEN_ACTIONS: 'title-screen-actions',
    TITLE_SCREEN_LINKS: 'title-screen-links',   // the quiet text links under the buttons
    TITLE_SCREEN_LEGAL: 'title-screen-legal',
    // The tip's text line, shared with the first-run screen (critical.css).
    FIRST_RUN_TIP_TEXT: 'first-run-tip-text',
    TIP_ARCHIVE_STAGE: 'tip-archive-stage',
    TIP_ARCHIVE_TEXT: 'tip-archive-text',
    TIP_ARCHIVE_KICKER: 'tip-archive-kicker',
    TIP_ARCHIVE_NAV: 'tip-archive-nav',
    TIP_ARCHIVE_NAV_BTN: 'tip-archive-nav-btn',
    TIP_ARCHIVE_PAUSE_BTN: 'tip-archive-pause-btn',
    TIP_ARCHIVE_POSITION: 'tip-archive-position',
    TIP_ARCHIVE_FADING: 'tip-archive-fading',

    // ---- Empty State ----
    // The empty-state hint varies across TWO axes: which view is active
    // (home vs focus) and whether the task input bar is currently showing.
    // That's 4 messages; CSS picks one using `body.focus-mode` ×
    // `body.input-bar-visible`. Each hint names the affordance that actually
    // works in its state, so we never tell the user to reveal a bar that is
    // already open (which would in fact hide it).
    EMPTY_STATE_HINT_FOCUS: 'empty-state-hint-focus',
    EMPTY_STATE_HINT_VISIBLE: 'empty-state-hint-visible',
    EMPTY_STATE_HINT_FOCUS_VISIBLE: 'empty-state-hint-focus-visible',
    // The word "Actions" inside the empty-state hint's "+ Actions" chip
    // (plusButtonHintHtml). Hidden whenever the header button shows the + alone,
    // so the hint names the button the user can actually see.
    HINT_ACTIONS_WORD: 'hint-actions-word',
    // The drawn badge inside a Stats panel milestone badge (statsPanelRewards; stats-panel.css)
    BADGE_ART: 'badge-art',
    // A theme's or milestone's drawn icon beside its name (utils/themeIcon.js; icons.css .icon.theme-icon)
    THEME_ICON: 'theme-icon',
    // ...in a theme picker chip (routineSwitcherThemePicker; routine-switcher.css)
    THEME_CHIP_ICON: 'theme-chip-icon',
    THEME_CHIP: 'theme-chip',                 // one theme to pick (themeIcon.themeChipElement): the switcher's picker, the Create New Routine window
    THEME_CHIP_NAME: 'theme-chip-name',
    THEME_PICKER_CHIPS: 'theme-picker-chips',  // the bordered row the chips sit in
    // On .focus-task-card while it celebrates a finished cycle: the green glow
    // (focus-task-panel.css; a still green edge under reduced motion).
    FOCUS_TASK_CARD_CELEBRATING: 'focus-task-card--celebrating',
    // ...and when what it celebrates is a To-Do clear: the clear badge's broom and blue (on the card and its mark)
    FOCUS_TASK_CELEBRATION_CLEAR: 'focus-task-celebration--clear',
    // The "+ Actions" chip in Home View's empty-state hint is a real button: it
    // opens the header's + Actions menu (modeManager.setupQuickActionsButton).
    EMPTY_HINT_PLUS_BTN: 'empty-hint-plus-btn',
    // Set on <html> by headerLayoutManager while the header's "+ Actions" button
    // shows its icon alone (its label is hidden by a container query that
    // depends on the header's width AND the Font Size setting, so CSS elsewhere
    // cannot test the same condition).
    CHROME_LABELS_HIDDEN: 'chrome-labels-hidden',
    // Set on <body> whenever the task input bar is showing (see modeManager's
    // _updateTaskInputVisibility — the single choke point for that state).
    INPUT_BAR_VISIBLE: 'input-bar-visible',
    // Set on <body> when the ACTIVE ROUTINE HAS TASKS AND EVERY ONE IS COMPLETE.
    // Read from AppState, never from the DOM: with the completed-tasks dropdown
    // enabled the finished tasks are moved OUT of #taskList, so the list is
    // literally :empty and the DOM cannot tell "just finished everything" apart
    // from "brand new routine". CSS uses this to swap the empty state's
    // onboarding copy for a completion message (task-list.css).
    // Choke point: completedTasksManager.updateCount().
    ALL_TASKS_COMPLETE: 'all-tasks-complete',

    // ---- Main Menu section headers (icon + label grouping) ----
    MENU_SECTION_LABEL: 'menu-section-label',
    MENU_SECTION_ICON: 'menu-section-icon',
    MAIN_MENU_BACKDROP: 'main-menu-backdrop',

    // ---- Body-level open-state flags (PWA-reliable alternative to :has()) ----
    MAIN_MENU_OPEN: 'main-menu-open',
    QUICK_ACTIONS_OPEN: 'quick-actions-open',
    MODE_PICKER_OPEN: 'mode-picker-open',   /* the header's mode menu is open: same dim and blur as the + menu */
    FOCUS_MODE_MENU_OPEN: 'focus-mode-menu-open',

    // ---- Focus Mode (component classes used in JS for createElement.className) ----
    FOCUS_MODE_BTN: 'focus-mode-btn',
    FOCUS_MODE_EXIT_BTN: 'focus-mode-exit-btn',
    FOCUS_ACTION_BTN: 'focus-action-btn',   /* Focus View's fixed Complete Cycle / Clear button (its own element since Oct 2026) */
    /* The enter / exit Focus View control's (eye / ×) slot BENEATH a carousel
       panel, hanging off its lower-right corner like the routine card's
       .progress-focus-row. The Task and Stats panels get it appended by
       focusMode; the control moves to whichever panel is active. */
    PANEL_ACTION_SLOT: 'panel-action-slot',
    FOCUS_MODE_MENU: 'focus-mode-menu',
    FOCUS_MODE_MENU_BTN: 'focus-mode-menu-btn',
    FOCUS_MODE_MENU_ITEM: 'focus-mode-menu-item',
    FOCUS_MODE_MENU_ITEM_DESTRUCTIVE: 'focus-mode-menu-item--destructive',
    FOCUS_MODE_MENU_SEPARATOR: 'focus-mode-menu-separator',
    FOCUS_MODE_MODE_MODAL_CONTENT: 'focus-mode-mode-modal-content',   /* the Switch Mode dialog's box, on the modal frame (Dec 2026) */
    FOCUS_MODE_MODE_MODAL_TITLE: 'focus-mode-mode-modal-title',
    FOCUS_MODE_MODE_OPTIONS: 'focus-mode-mode-options',   /* the radiogroup holding the three mode rows */
    FOCUS_MODE_MODE_OPTION: 'focus-mode-mode-option',
    FOCUS_MODE_MODE_OPTION_TEXT: 'focus-mode-mode-option-text',
    FOCUS_MODE_MODE_OPTION_NAME: 'focus-mode-mode-option-name',
    FOCUS_MODE_MODE_OPTION_DESC: 'focus-mode-mode-option-desc',

    // ---- Routine Switcher ----
    MINI_CYCLE_SWITCH_ITEM: 'mini-cycle-switch-item',
    RECENT_ROUTINES_SECTION: 'recent-routines-section',
    MINICYCLE_INPUT_ERROR: 'miniCycle-input-error',

    // ---- Task Boundary Markers ----
    IS_FIRST_TASK: 'is-first-task',
    IS_LAST_TASK: 'is-last-task',
    TASK_RECREATED: 'task-recreated',   // flash on a row just recreated from History / Cleared Tasks

    // ---- Task Options Visibility ----
    TASK_OPTIONS_FORCE_HIDDEN: 'task-options-force-hidden',
    TASK_OPTIONS_VISIBLE: 'task-options-visible',

    // ---- Task Buttons ----
    TASK_OPTIONS: 'task-options',
    TASK_BTN: 'task-btn',
    CUSTOMIZE_BTN: 'customize-btn',
    ROUTINE_FOOTER_SLOT: 'routine-footer-slot',   /* holds plugin strips at the bottom of the routine card (ui/routineFooterRegistry.js) */
    RECURRING_ITEM_ACTIONS: 'recurring-item-actions',   /* a Recurring panel row's badge and buttons, kept together (recurring.css) */
    TASK_SEARCH_BTN_FILTERING: 'task-search-btn--filtering',   /* the search button while a collapsed search, filter or sort is still on (ui/taskSearch.js) */
    TASK_SEARCH_COUNT: 'task-search-count',                    /* its "6 of 12", shown while it is a pill (task-list.css) */
    TASK_SEARCH_EMPTY_TEXT: 'task-search-empty-text',          /* the list's "No tasks match" line (DOM_IDS.TASK_SEARCH_EMPTY) */
    TASK_SEARCH_EMPTY_CLEAR: 'task-search-empty-clear',        /* …and its Clear search / Show all button */
    TASK_TIMER_STRIP: 'task-timer-strip',          /* Task Timer plugin: its strip in the routine footer */
    TASK_TIMER_STRIP_RUNNING: 'task-timer-strip--running',
    TASK_TIMER_STRIP_ASKING: 'task-timer-strip--asking',   /* …while it asks what to do with an interrupted run */
    TASK_TIMER_LINE: 'task-timer-line',            /* Task Timer plugin: its line in the Help window (the running cycle time and Stop) */
    TASK_TIMER_LINE_ASKING: 'task-timer-line--asking',   /* …while it asks what to do with an interrupted run */
    TASK_TIMER_NOTE: 'task-timer-note',            /* Task Timer plugin: a task's elapsed time on its row */
    TASK_TIMER_NOTE_RUNNING: 'task-timer-note--running',   /* …while that task is the one being timed */
    TASK_TIMER_COUNTDOWN: 'task-timer-countdown',          /* …the Timer's countdown note: time left, play / pause, then Edit timer / Reset */
    TASK_TIMER_COUNTDOWN_OVER: 'task-timer-countdown--over',   /* …past zero ("+0:42") */
    TASK_TIMER_COUNTDOWN_BTN: 'task-timer-countdown-btn',  /* its Reset button, shown once the Timer has started */
    TASK_TIMER_COUNTDOWN_EDIT: 'task-timer-countdown-edit', /* its time while not started: the button that edits it (dotted underline) */
    TASK_TIMER_COUNTDOWN_PLAY: 'task-timer-countdown-play', /* …and its play / pause button (the hourglass only adds or removes the Timer) */
    // Task Timer plugin: the parts of its strip, its Help window line and its
    // Times tab in the History modal (other/taskTimerPlugin.js builds them;
    // styles/components/task-timer.css).
    TASK_TIMER_ICON: 'task-timer-icon',   /* the clock at the left of the strip */
    TASK_TIMER_READOUT: 'task-timer-readout',   /* the times and the running task */
    TASK_TIMER_LABEL: 'task-timer-label',   /* "Cycle time" / "Last cycle" */
    TASK_TIMER_TIME: 'task-timer-time',   /* an elapsed time (tabular figures), in the strip and in the Times tab */
    TASK_TIMER_TASK: 'task-timer-task',   /* the running task: its name and its time */
    TASK_TIMER_TASK_NAME: 'task-timer-task-name',   /* a task name, in the strip and in the Times tab */
    TASK_TIMER_STATUS: 'task-timer-status',   /* "Stopped" */
    TASK_TIMER_MESSAGE: 'task-timer-message',   /* the question after an interrupted run */
    TASK_TIMER_ACTIONS: 'task-timer-actions',   /* the strip's buttons */
    TASK_TIMER_HISTORY: 'task-timer-history',   /* the Times tab's content: the list and its tools */
    TASK_TIMER_HISTORY_LIST: 'task-timer-history-list',   /* the list of cycle timings */
    TASK_TIMER_HISTORY_EMPTY: 'task-timer-history-empty',
    TASK_TIMER_HISTORY_TOOLS: 'task-timer-history-tools',   /* Show older and Delete history */
    TASK_TIMER_HISTORY_NOTE: 'task-timer-history-note',
    TASK_TIMER_HISTORY_ICON: 'task-timer-history-icon',   /* History: the clock (Stopwatch) or hourglass (Timer) beside a time */
    TASK_TIMER_HISTORY_TIME: 'task-timer-history-time',   /* History: a Stopwatch time with its clock icon */
    SETTINGS_PLUGIN_SUBHEADING: 'settings-plugin-subheading',   /* Settings → Plugins: the heading over one part's settings (Task Timer's Timer) */
    TASK_TIMER_TASK_COUNTDOWN: 'task-timer-task-countdown',   /* History: under a task's name, how its Timer went ("Timer 5:00 · 1:12 left") */   /* under the To-Do section's title: what Time on your list counts */
    TASK_TIMER_HISTORY_HINT: 'task-timer-history-hint',   /* "Tap a cycle to see each task's time", over the list */
    TASK_TIMER_HISTORY_SECTION: 'task-timer-history-section',   /* "Cycles" / "To-Do tasks", once the tab has both kinds of time */
    TASK_TIMER_TODO_LIST: 'task-timer-todo-list',   /* the To-Do section's task times */
    TASK_TIMER_CLEAR_CYCLE: 'task-timer-clear-cycle',   /* "Clear this cycle's time", inside the cycle in progress */
    TASK_TIMER_CYCLE: 'task-timer-cycle',   /* one cycle timing (a <details>) */
    TASK_TIMER_CYCLE_SUMMARY: 'task-timer-cycle-summary',
    TASK_TIMER_CYCLE_HEADING: 'task-timer-cycle-heading',
    TASK_TIMER_CYCLE_TITLE: 'task-timer-cycle-title',
    TASK_TIMER_CYCLE_WHEN: 'task-timer-cycle-when',
    TASK_TIMER_CYCLE_COVERAGE: 'task-timer-cycle-coverage',   // "1 of 2 tasks timed" under a cycle's title (History → Times)
    TASK_TIMER_CYCLE_TOTAL: 'task-timer-cycle-total',
    TASK_TIMER_CYCLE_NOTE: 'task-timer-cycle-note',   /* why the timing ended, when it was not a completed cycle */
    TASK_TIMER_CYCLE_EMPTY: 'task-timer-cycle-empty',   /* a cycle with no task times */
    TASK_TIMER_TASK_LIST: 'task-timer-task-list',   /* a cycle's task times */
    TASK_TIMER_TASK_ROW: 'task-timer-task-row',
    TASK_TIMER_TASK_REASON: 'task-timer-task-reason',
    TASK_TIMER_TASK_UNTIMED: 'task-timer-task-untimed',       // a task the cycle did with no timer running ("Not timed")
    // Task Timer's introduction diagrams (mock-ups of the real parts, drawn with theme tokens; task-timer.css)
    TASK_TIMER_INTRO_TASK: 'task-timer-intro-task',   /* a task with its buttons open: the bar above, the row below */
    TASK_TIMER_INTRO_BAR: 'task-timer-intro-bar',   /* the task's button bar, the pause button marked */
    TASK_TIMER_INTRO_ROW: 'task-timer-intro-row',   /* a task row with its time under the name */
    TASK_TIMER_INTRO_CHECK: 'task-timer-intro-check',
    TASK_TIMER_INTRO_NAME: 'task-timer-intro-name',
    TASK_TIMER_INTRO_BUTTON: 'task-timer-intro-button',   /* one button in that bar */
    TASK_TIMER_INTRO_LINE: 'task-timer-intro-line',   /* the Help window with the cycle time and Stop */
    TASK_TIMER_INTRO_STOP: 'task-timer-intro-stop',
    TASK_TIMER_INTRO_TIMES: 'task-timer-intro-times',   /* a finished cycle in the Times tab */
    PLUGIN_TASK_BTN: 'plugin-task-btn',   /* a task option drawn from a plugin's definition (task/taskOptionRegistry.js) */
    PLUGIN_TASK_BTN_MARKED: 'plugin-task-btn--marked',   /* …that draws its markIcon before its icon (the two-icon standard; unused since Dec 2026) */
    PLUGIN_TASK_BTN_MARK: 'plugin-task-btn-mark',        /* that small icon */
    PRIORITY_ACTIVE: 'priority-active',

    // ---- Mode Buttons ----
    AUTO_CYCLE_MODE: 'auto-cycle-mode',
    MANUAL_CYCLE_MODE: 'manual-cycle-mode',
    TODO_MODE_MODE: 'todo-mode-mode',
    FOCUS_TASK_ALLDONE_ACTION: 'focus-task-alldone-action',   /* that button: placed by focus-task-panel.css, drawn by .btn.btn-primary, its glyph sized with Home View's (buttons.css) */
    ACTION_PLAYING: 'is-acting',   /* Complete Cycle / Clear button: its glyph's press animation is running */
    ACTION_GLYPH: 'action-glyph',   /* the Complete Cycle / Clear button's glyph (ui/completeAllButton.js); the press animation targets it */
    ACTION_GLYPH_BROOM: 'action-glyph-broom',   /* …the To-Do 🧹 */
    ACTION_GLYPH_CYCLE: 'action-glyph-cycle',   /* …the cycle-mode arrows (SVG) */
    MODE_PICKER_LABEL: 'mode-picker-label',   /* routine/modePicker.js: the button's text */
    MODE_PICKER_ITEM: 'mode-picker-item',   /* …one menu item (also QUICK_ACTION_ITEM, for the shared menu look) */
    MODE_PICKER_ICON: 'mode-picker-icon',
    MODE_PICKER_CHECK: 'mode-picker-check',   /* …the ✓ on the checked item */
    QUICK_ACTION_ITEM: 'quick-action-item',   /* a row in the light-blue header menus */
    QUICK_ACTION_TEXT: 'quick-action-text',
    SOLID_ACTION_BUTTONS: 'solid-action-buttons',   /* body: the user chose filled Complete Cycle / Clear buttons (Personalization) */
    STATS_TEXT_LIGHT: 'stats-text-light',           /* body + the Personalization preview: the Stats text colour is light, so the stats cards wear a dark frost */
    TITLE_BG_DARK: 'title-bg-dark',                 /* body: the title bar colour picked in Personalization is a dark one, so the bar drops its white sheen */
    CORNER_BTNS_SOLID: 'corner-btns-solid',   /* body: Personalization → Buttons & Progress → Corner Button Style "Solid" (filled circles) */
    CORNER_BTNS_EMOJI: 'corner-btns-emoji',   /* body: Corner Button Style "Emoji" (🎨 / 🌙 ☀️ in place of the SVGs) */
    CORNER_BTNS_NO_LABELS: 'corner-btns-no-labels',   /* body: desktop captions under the corner buttons turned off */
    HIDE_DARK_MODE_BTN: 'hide-dark-mode-btn',   /* body: the dark-mode corner button is hidden (Settings and Themes still toggle it) */
    TODO_MODE_BTN: 'todo-mode-btn',
    CYCLE_MODE_BTN: 'cycle-mode-btn',
    COMPLETE_BTN_VISIBLE: 'complete-btn-visible',

    // ---- Background / Pattern ----
    NO_BG_PATTERN: 'no-bg-pattern',
    CUSTOM_PATTERN: 'custom-pattern',
    CUSTOM_APP_BG: 'custom-app-bg',       // body: the app background is a colour the user picked (not a preset) — the footer links get their backing strip
    HAS_BG_IMAGE: 'has-bg-image',
    BG_MODE_COVER: 'bg-mode-cover',
    BG_MODE_CENTER: 'bg-mode-center',
    BG_MODE_TILE: 'bg-mode-tile',

    // ---- Panel Visibility ----
    HIDE_HELP_WINDOW: 'hide-help-window',
    HIDE_QUICK_ACTIONS: 'hide-quick-actions',

    // ---- Accessibility ----
    REDUCED_MOTION: 'reduced-motion',
    HIGH_CONTRAST: 'high-contrast',

    // ---- Checkmark Styles ----
    CHECKMARK_FITTED: 'checkmark-fitted',
    CHECKMARK_MINIMAL: 'checkmark-minimal',
    CHECKMARK_CIRCLE: 'checkmark-circle',

    // ---- Notifications ----
    TIP_CLOSE: 'tip-close',
    TIP_TOGGLE: 'tip-toggle',
    TIP_TOGGLE_BTN: 'tip-toggle-btn',
    HAS_NOTIFICATIONS: 'has-notifications',
    NOTIFICATION_ERROR: 'error',
    NOTIFICATION_SUCCESS: 'success',
    NOTIFICATION_INFO: 'info',
    NOTIFICATION_WARNING: 'warning',
    SHOW_QUICK_ACTIONS: 'show-quick-actions',
    APPLY_QUICK_RECURRING: 'apply-quick-recurring',
    OPEN_RECURRING_SETTINGS: 'open-recurring-settings',

    // ---- Achievements / Badges ----
    UNLOCKED: 'unlocked',
    UNLOCKED_MESSAGE: 'unlocked-message',
    THEME_UNLOCK_ITEM: 'theme-unlock-item',   // one unlocked theme in the Stats Milestones list (statsPanelRewards; stats-panel.css)
    GAME_UNLOCKED: 'game-unlocked',
    HAS_CONTENT: 'has-content',
    INFO_BTN: 'info-btn',                 // the shared ⓘ toggle (buttons.css): Stats panel, recurring popup
    RECURRING_INFO_BTN: 'recurring-info-btn',   // the recurring popup's ⓘ
    RECURRING_INFO_NOTE: 'recurring-info-note', // the explanation it shows
    STATS_INFO_BTN: 'stats-info-btn',     // small ⓘ toggle in the stats panel
    STATS_INFO_NOTE: 'stats-info-note',   // the explanation it shows

    // ---- Task Cycle Reset ----
    TASK_RESETTING: 'task-resetting',
    TASK_CLEARING: 'task-clearing',

    // ---- Completed dropdown moves (completedTasksManager; keyframes in animations.css) ----
    TASK_COMPLETING: 'task-completing',      /* checked row: holds its checkmark, then folds out of #taskList */
    TASK_UNCOMPLETING: 'task-uncompleting',  /* unchecked row: folds out of the completed list */
    TASK_ARRIVING: 'task-arriving',          /* row unfolds into whichever list it just landed in */
    COUNT_BUMP: 'count-bump',                /* #completed-count pops when a task lands in the collapsed dropdown */
    COMPLETED: 'completed',
    PROGRESS_COMPLETE: 'complete',   /* .progress-bar at 100%: the sheen plays once (progress-bar.css) */

    // ---- Pull to Refresh ----
    OPEN: 'open',
    READY: 'ready',

    // ---- Onboarding ----
    FIRST_TIME_SHIMMER: 'first-time-shimmer',
    TASKS_EMPTY: 'tasks-empty',

    // ---- Recurring Panel ----
    FIRST_SPECIFIC_DATE: 'first-specific-date',
    TWO_COL_ACTIVE: 'two-col-active',
    RECURRING_SETTINGS_TITLE: 'recurring-settings-title',
    OPTION_CHECKBOX: 'option-checkbox',

    // ---- Task Option Buttons (individual) ----
    EDIT_BTN: 'edit-btn',
    DELETE_BTN: 'delete-btn',
    PRIORITY_BTN: 'priority-btn',
    SET_DUE_DATE: 'set-due-date',
    CLOSE_BTN: 'close-btn'
});

// ============================================================================
// DOM ELEMENT IDS — Single source of truth for getElementById calls
// ============================================================================

/**
 * DOM element ID constants for getElementById calls.
 * Includes factory functions for parameterized IDs (e.g., freqSpecificTime, notificationCurrentSettings).
 * @constant {Object<string, string|Function>}
 */
export const DOM_IDS = Object.freeze({
    // ---- Task ----
    TASK_LIST: 'taskList',
    // Developer diagnostic overlay, rendered only when the URL carries
    // ?layoutdebug=1. See focusMode._renderLayoutDebug().
    LAYOUT_DEBUG_OVERLAY: 'layout-debug-overlay',
    TASK_INPUT: 'taskInput',
    ADD_TASK_BTN: 'addTaskBtn',
    COMPLETE_ALL: 'completeAll',
    COMPLETED_TASK_LIST: 'completedTaskList',
    EMPTY_STATE: 'empty-state',
    RECURRING_INFO_LINK: 'recurring-info-link',
    COMPLETED_TASKS_SECTION: 'completed-tasks-section',
    COMPLETED_TASKS_HEADER: 'completed-tasks-header',
    COMPLETED_COUNT: 'completed-count',

    // ---- Task Search ----
    TASK_SEARCH_CONTAINER: 'task-search-container',
    TASK_SEARCH_BTN: 'task-search-btn',
    TASK_SEARCH_INPUT: 'task-search-input',
    TASK_SEARCH_CLEAR: 'task-search-clear',
    TASK_SEARCH_INPUT_ROW: 'task-search-input-row',
    TASK_FILTER_SORT_ROW: 'task-filter-sort-row',
    TASK_SEARCH_EMPTY: 'task-search-empty',          // the list's "No tasks match" message while a search or filter hides every row

    // ---- Menu ----
    MENU_BUTTON: 'menu-button',   // the ☰ in the header (also class .menu-button — DOM_SELECTORS.MENU_BUTTON)
    APP_CONTAINER: 'app-container',       // <main tabindex=-1>: the last-resort focus target after a dialog closes
    CLOSE_MAIN_MENU: 'close-main-menu',
    MAIN_MENU_TITLE: 'main-menu-mini-cycle-title',
    MAIN_MENU: 'main-menu',                       // <nav> the main menu (.menu-container)
    MAIN_MENU_HEADER_ROW: 'main-menu-header-row', // its first row: routine title, date, About — a tour prompt goes below it
    CURRENT_DATE: 'current-date',
    MENU_TASK_OPTIONS: 'menu-task-options',
    MENU_ENTER_FOCUS_VIEW: 'menu-enter-focus-view',
    OPEN_USER_MANUAL: 'open-user-manual',
    OPEN_SHORTCUTS_MODAL: 'open-shortcuts-modal',   // main menu → Keyboard Shortcuts
    ROUTINE_BROWSER: 'routine-browser',              // Browse Routines — one routine at a time (routineBrowser.js)
    ROUTINE_BROWSER_HEADING: 'routine-browser-heading',
    ROUTINE_BROWSER_GRID: 'routine-browser-grid',
    ROUTINE_BROWSER_SEARCH: 'routine-browser-search',
    ROUTINE_PREVIEW_EXPAND_BTN: 'routine-preview-expand-btn', // Open Routine: the desktop preview heading's Expand
    SWITCH_PREVIEW_EXPAND_BTN: 'switch-preview-expand-btn',   // the same button on the phone's inline preview
    ROUTINE_LIST_EXPAND_BTN: 'routine-list-expand-btn', // Open Routine: the list heading's Expand / Collapse
    SWITCH_BROWSE_BTN: 'switch-browse-btn',          // Open Routine's top-right corner → Browse Routines
    ROUTINE_OPEN_VIEW_GROUP: 'routine-open-view-group', // Settings → When you open routines, show: List / Browse (radios)
    TIME_FORMAT_SELECT: 'time-format-select',           // Settings → Display → Time Format: Automatic / 12-hour / 24-hour (a dropdown, like Font Size)
    SHORTCUTS_MODAL: 'shortcuts-modal',
    SHORTCUTS_MODAL_TITLE: 'shortcuts-modal-title',
    CLOSE_SHORTCUTS_BTN: 'close-shortcuts-btn',     // the Shortcuts modal's Close bar
    SHORTCUTS_LIST: 'shortcuts-list',
    OPEN_TIP_ARCHIVE: 'open-tip-archive',
    MENU_OPEN_TITLE_SCREEN: 'menu-open-title-screen',
    TITLE_SCREEN: 'title-screen',
    TITLE_SCREEN_STAGE: 'title-screen-stage',
    TITLE_SCREEN_CLOSE: 'title-screen-close',
    TITLE_SCREEN_CREATE_ROUTINE: 'title-screen-create-routine',
    TITLE_SCREEN_OPEN_ROUTINE: 'title-screen-open-routine',
    TITLE_SCREEN_RESTORE_BACKUP: 'title-screen-restore-backup',
    TITLE_SCREEN_HOW_CYCLES_WORK: 'title-screen-how-cycles-work',
    TITLE_SCREEN_USER_MANUAL: 'title-screen-user-manual',
    TITLE_SCREEN_WEBSITE: 'title-screen-website',
    TITLE_SCREEN_TIP_BTN: 'title-screen-tip-btn',
    TITLE_SCREEN_USECASE_A: 'title-screen-usecase-a',
    TITLE_SCREEN_USECASE_B: 'title-screen-usecase-b',
    TIP_ARCHIVE_MODAL: 'tip-archive-modal',
    TIP_ARCHIVE_CLOSE: 'tip-archive-close',
    TIP_ARCHIVE_TEXT: 'tip-archive-text',
    TIP_ARCHIVE_PREV: 'tip-archive-prev',
    TIP_ARCHIVE_NEXT: 'tip-archive-next',
    TIP_ARCHIVE_PLAYPAUSE: 'tip-archive-playpause',
    TIP_ARCHIVE_POSITION: 'tip-archive-position',
    SAVE_AS_MINI_CYCLE: 'save-as-mini-cycle',
    OPEN_MINI_CYCLE: 'open-mini-cycle',
    // Wired by cycleImportManager (which still matches it by literal string).
    IMPORT_MINI_CYCLE: 'import-mini-cycle',
    // Wired by cycleImportManager (which still matches it by literal string).
    CLEAR_MINI_CYCLE_TASKS: 'clear-mini-cycle-tasks',
    DELETE_ALL_MINI_CYCLE_TASKS: 'delete-all-mini-cycle-tasks',
    AUTO_UNCHECK_DAILY_TOGGLE: 'auto-uncheck-daily-toggle',
    AUTO_UNCHECK_DAILY_TIME_BTN: 'auto-uncheck-daily-time-btn',
    AUTO_UNCHECK_DAILY_TIME_LABEL: 'auto-uncheck-daily-time-label',
    AUTO_UNCHECK_BANNER: 'auto-uncheck-banner',
    AUTO_UNCHECK_BANNER_TEXT: 'auto-uncheck-banner-text',
    NEW_MINI_CYCLE: 'new-mini-cycle',
    EXPORT_MINI_CYCLE: 'export-mini-cycle',
    SHARE_ROUTINE: 'share-routine',
    SHARE_APP: 'share-app',

    // ---- Settings ----
    OPEN_SETTINGS: 'open-settings',
    CLOSE_SETTINGS: 'close-settings',
    SETTINGS_VERSION_DISPLAY: 'settings-version-display',
    DARK_MODE_TOGGLE: 'darkModeToggle',
    DARK_MODE_TOGGLE_THEMES: 'darkModeToggleThemes',
    TOGGLE_MOVE_ARROWS: 'toggle-move-arrows',
    TOGGLE_THREE_DOTS: 'toggle-three-dots',
    TOGGLE_COMPLETED_DROPDOWN: 'toggle-completed-dropdown',
    TOGGLE_SCROLL_TO_NEW_TASK: 'toggle-scroll-to-new-task',
    TOGGLE_SCROLL_ON_LOAD: 'toggle-scroll-on-load',
    // Settings → Behavior: whether a routine created in Home View / Focus View starts with its Add Task bar open (settings.newRoutineInputBarHome / ...Focus)
    TOGGLE_NEW_ROUTINE_BAR_HOME: 'toggle-new-routine-bar-home',
    TOGGLE_NEW_ROUTINE_BAR_FOCUS: 'toggle-new-routine-bar-focus',
    TOGGLE_SINGLE_KEY_SHORTCUTS: 'toggle-single-key-shortcuts',   // Settings → Behavior → Single-Key Shortcuts
    TOGGLE_CONFIRM_UNCHECKED_CYCLE: 'toggle-confirm-unchecked-cycle',   // Settings → Behavior → Ask before completing with unchecked tasks
    TOGGLE_SOUND_EFFECTS: 'toggle-sound-effects',   // Settings → Behavior → Sound effects (settings.soundEffects)
    TOGGLE_DEBUG_MODE: 'toggle-debug-mode',
    RESET_RECURRING_DEFAULT: 'reset-recurring-default',
    RESET_ACHIEVEMENT_PROGRESS: 'reset-achievement-progress',
    CLEAR_UNDO_HISTORY: 'clear-undo-history',
    RETAKE_GUIDED_TOUR: 'retake-guided-tour',
    MENU_RETAKE_TOURS: 'menu-retake-tours',
    TOGGLE_CHECKBOX_FILL: 'toggle-checkbox-fill',
    TOGGLE_CHECKBOX_INCOMPLETE: 'toggle-checkbox-incomplete',
    TOGGLE_BG_PATTERN: 'toggle-bg-pattern',
    TOGGLE_BG_IMAGE_VISIBLE: 'toggle-bg-image-visible',
    TOGGLE_HELP_WINDOW: 'toggle-help-window',
    TOGGLE_QUICK_ACTIONS: 'toggle-quick-actions',
    PREF_PLUGIN_SETTINGS_LAYOUT: 'pref-plugin-settings-layout',   // Personalization → Layout: added plugins' switches (PLUGIN_SETTING_PLACES.LAYOUT), under Show Help Window
    SETTINGS_TOGGLE_HELP_WINDOW: 'settings-toggle-help-window',
    SETTINGS_TOGGLE_QUICK_ACTIONS: 'settings-toggle-quick-actions',
    SETTINGS_TOGGLE_ONE_SECTION: 'settings-toggle-one-section',

    // ---- Accessibility Settings ----
    TOGGLE_REDUCED_MOTION: 'toggle-reduced-motion',
    TOGGLE_HIGH_CONTRAST: 'toggle-high-contrast',
    FONT_SIZE_SELECT: 'font-size-select',

    // ---- Behavior Settings ----
    TOGGLE_NOTIFICATIONS: 'toggle-notifications',
    RESET_NOTIFICATION_POSITION: 'reset-notification-position',
    RESET_TASK_VIEW_LAYOUT: 'reset-task-view-layout',
    // Settings → Reset Options: the resets plugins register (ui/pluginResetRegistry.js)
    PLUGIN_RESET_OPTIONS: 'plugin-reset-options',
    // Settings → Plugins: added plugins' switches (PLUGIN_SETTING_PLACES.SETTINGS), and the section around them (hidden while none is added)
    SETTINGS_PLUGIN_SETTINGS: 'settings-plugin-settings',
    SETTINGS_PLUGIN_GROUP: 'settings-plugin-group',

    // ---- Lite Version ----
    TRY_LITE_VERSION: 'try-lite-version',
    MENU_LITE_VERSION: 'menu-lite-version',
    // "Check for Updates" — Settings → Advanced, and the main menu (utils/updateCheck.js)
    CHECK_FOR_UPDATES: 'check-for-updates',
    MENU_CHECK_UPDATES: 'menu-check-updates',

    // ---- Backup & Recovery ----
    BACKUP_MINI_CYCLES: 'backup-mini-cycles',
    RESTORE_MINI_CYCLES: 'restore-mini-cycles',
    // The copy AppState kept before a schema migration (Settings → Data Management)
    PRE_MIGRATION_COPY: 'pre-migration-copy',
    PRE_MIGRATION_COPY_DESC: 'pre-migration-copy-desc',
    PRE_MIGRATION_DOWNLOAD: 'pre-migration-download',
    PRE_MIGRATION_RESTORE: 'pre-migration-restore',
    PRE_MIGRATION_DELETE: 'pre-migration-delete',
    // Automatic backups (Settings → Data Management): the disclosure button and
    // the list of IndexedDB snapshots BackupManager keeps (backupRestoreManager).
    AUTO_BACKUPS_TOGGLE: 'auto-backups-toggle',
    AUTO_BACKUPS: 'auto-backups',
    AUTO_BACKUPS_LIST: 'auto-backups-list',
    AUTO_BACKUPS_EMPTY: 'auto-backups-empty',
    AUTO_BACKUPS_FOLDER_NOTE: 'auto-backups-folder-note',
    // Settings → Data Management: whether the browser granted persistent storage
    // (backupRestoreManager.refreshStorageStatus, from storagePersistence).
    STORAGE_STATUS: 'storage-status',
    FACTORY_RESET: 'factory-reset',
    DATA_CORRUPTION_MODAL: 'data-corruption-modal',   // appInit.showDataCorruptionRecovery
    RECOVERY_FRESH_START: 'recovery-fresh-start',
    RECOVERY_LOAD_SAMPLE: 'recovery-load-sample',
    RECOVERY_DOWNLOAD_BACKUP: 'recovery-download-backup',

    // ---- Modals ----
    REMINDERS_MODAL: 'reminders-modal',
    REMINDERS_WEB_NOTE: 'reminders-web-note',
    REMINDERS_WEB_NOTE_TEXT: 'reminders-web-note-text',
    REMINDERS_BELL_NOTE: 'reminders-bell-note',
    REMINDERS_TIMER_NOTE: 'reminders-timer-note',   // under the notifications switch: what else it covers (Task Timer)
    DUE_DATES_BUTTON_NOTE: 'due-dates-button-note', // under the due-date switch: it also adds the due-date button to the routine's tasks
    DUE_DATES_NOTE: 'due-dates-note',
    DUE_DATES_NOTE_TEXT: 'due-dates-note-text',
    REMINDERS_NEXT_SUMMARY: 'reminders-next-summary',
    TEST_RUNNER_IFRAME: 'test-runner-iframe',    // the cross-origin test runner frame in the testing modal      // the "web reminders need the app open" line in the reminders modal
    CLOSE_REMINDERS_BTN: 'close-reminders-btn',
    OPEN_REMINDERS_MODAL: 'open-reminders-modal',
    FEEDBACK_MODAL: 'feedback-modal',
    OPEN_FEEDBACK_MODAL: 'open-feedback-modal',
    OPEN_FEEDBACK_MODAL_FOOTER: 'open-feedback-modal-footer',
    FEEDBACK_FORM: 'feedback-form',
    FEEDBACK_MODAL_TITLE: 'feedback-modal-title',
    FEEDBACK_TEXT: 'feedback-text',
    FEEDBACK_EMAIL: 'feedback-email',
    SUBMIT_FEEDBACK: 'submit-feedback',
    THANK_YOU_MESSAGE: 'thank-you-message',
    FEEDBACK_RATING_SECTION: 'feedback-rating-section',
    FEEDBACK_RATING_LABEL: 'feedback-rating-label',
    FEEDBACK_STAR_ROW: 'feedback-star-row',
    FEEDBACK_RATING_PROMPT: 'feedback-rating-prompt',
    FEEDBACK_TAGS_LABEL: 'feedback-tags-label',
    FEEDBACK_TAGS_ROW: 'feedback-tags-row',
    FEEDBACK_PREVIOUS_RATING: 'feedback-previous-rating',
    FEEDBACK_RATING_VALUE: 'feedback-rating-value',
    FEEDBACK_RATING_TAGS_VALUE: 'feedback-rating-tags-value',
    ABOUT_MODAL: 'about-modal',
    OPEN_ABOUT_MODAL: 'open-about-modal',
    CLOSE_ABOUT_BTN: 'close-about-btn',             // the About modal's Close bar
    ABOUT_VERSION: 'about-version',
    ABOUT_SW_VERSION: 'about-sw-version',
    ABOUT_NEW_TAB_NOTE: 'about-new-tab-note',      // the About links' shared "Opens in a new tab" description
    TASK_OPTIONS_CUSTOMIZER_MODAL: 'task-options-customizer-modal',
    OPEN_TASK_OPTIONS_CUSTOMIZER: 'open-task-options-customizer',
    CLOSE_TASK_OPTIONS_BTN: 'close-task-options-btn',
    RESET_TASK_OPTIONS_BTN: 'reset-task-options-btn',
    OPTION_PREVIEW_CONTENT: 'option-preview-content',
    TASK_OPTIONS_PLUGINS: 'task-options-plugins',   /* holds the customizer's Plugins section (redrawn on add / remove) */
    ROUTINE_FOOTER_SLOT: 'routine-footer-slot',     /* created on demand in the routine card by ui/routineFooterRegistry.js; absent when no plugin shows a strip */

    // ---- Preferences ----
    PREFERENCES_MODAL: 'preferences-modal',
    OPEN_PREFERENCES: 'open-preferences',
    CLOSE_PREFERENCES_BTN: 'close-preferences-btn',
    PERSONALIZATION_BTN: 'personalization-btn',
    PREFERENCES_OPEN_THEMES: 'preferences-open-themes',
    PREFERENCES_LIGHT_MODE_BTN: 'preferences-light-mode-btn',   // in the theme notice while dark mode hides the colours
    PREFERENCES_PREVIEW: 'preferences-preview',
    PREFERENCES_NO_PRESETS: 'preferences-no-presets',
    PREFERENCES_PRESETS_LIST: 'preferences-presets-list',
    PREFERENCES_RESET_ALL: 'preferences-reset-all',
    PREF_SAVE_PRESET: 'pref-save-preset',
    PREF_IMPORT_PRESET: 'pref-import-preset',
    PREFERENCES_UNDO: 'preferences-undo',
    PREF_QUICK_PRESETS_GRID: 'pref-section-quick-themes',
    PREFERENCES_THEME_NOTICE: 'preferences-theme-notice',
    PREF_PATTERN_COLOR: 'pref-pattern-color',
    PREF_PATTERN_OPACITY: 'pref-pattern-opacity',
    PREF_CHECKBOX_BG: 'pref-checkbox-bg',
    PREF_CHECKBOX_INCOMPLETE_BG: 'pref-checkbox-incomplete-bg',
    BG_IMAGE_OPTIONS: 'bg-image-options',
    BG_IMAGE_REMOVE_BTN: 'bg-image-remove-btn',
    BG_IMAGE_PREVIEW: 'bg-image-preview',
    BG_IMAGE_MODE: 'bg-image-mode',
    BG_IMAGE_UPLOAD_BTN: 'bg-image-upload-btn',
    BG_IMAGE_UPLOAD: 'bg-image-upload',
    PREF_STATS_PROGRESS: 'pref-stats-progress',
    PREF_STATS_DOUGHNUT: 'pref-stats-doughnut',
    TOGGLE_SOLID_LIST_BG: 'toggle-solid-list-bg',
    TOGGLE_SOLID_STATS_BG: 'toggle-solid-stats-bg',
    TOGGLE_SOLID_ACTION_BUTTONS: 'toggle-solid-action-buttons',   // Personalization: filled Complete Cycle / Clear buttons instead of glass
    PREF_CORNER_BTN: 'pref-corner-btn',   // Personalization → Buttons & Progress → Corner Button Color: the paintbrush / dark-mode buttons
    PREF_CORNER_BTN_STYLE: 'pref-corner-btn-style',   // Corner Button Style: Frosted / Solid / Emoji
    TOGGLE_CORNER_BTN_LABELS: 'toggle-corner-btn-labels',   // Corner Button Labels: desktop captions on/off
    TOGGLE_DARK_MODE_BTN: 'toggle-dark-mode-btn',   // Dark Mode Button: show the dark-mode corner button
    CHECKMARK_STYLE_OPTIONS: 'checkmark-style-options',

    // ---- Cycle Completion ----
    PREF_RESET_FLASH_COLOR: 'pref-reset-flash-color',
    PREF_CELEBRATION_COLOR: 'pref-celebration-color',
    PREF_TOAST_SELECT: 'pref-toast-select',
    TOGGLE_COMPLETION_ANIMATION: 'toggle-completion-animation',
    TOGGLE_COMPLETION_TOAST: 'toggle-completion-toast',

    // ---- Reminders Form ----
    ENABLE_REMINDERS: 'enableReminders',
    INDEFINITE_CHECKBOX: 'indefiniteCheckbox',
    DUE_DATES_REMINDERS: 'dueDatesReminders',
    REPEAT_COUNT: 'repeatCount',
    FREQUENCY_VALUE: 'frequencyValue',
    FREQUENCY_UNIT: 'frequencyUnit',
    FREQUENCY_SECTION: 'frequency-section',
    REPEAT_COUNT_ROW: 'repeat-count-row',
    BROWSER_NOTIFICATIONS: 'browserNotifications',
    BROWSER_NOTIFICATIONS_NAME: 'browser-notifications-name', // its name beside the switch: platform wording (Browser vs System)
    PRIVACY_NOTICE_DETAILS: 'privacyNoticeDetails',
    PRIVACY_NOTICE_TEXT: 'privacy-notice-text',   // its text: platform wording (browser vs app)

    // ---- Routine / Cycle ----
    MINI_CYCLE_TITLE: 'mini-cycle-title',
    MODE_SELECTOR: 'mode-selector',   /* hidden native <select>: the mode's source of truth */
    MODE_PICKER_BTN: 'mode-picker-btn',   /* the visible Home View mode control (routine/modePicker.js) */
    MODE_PICKER_MENU: 'mode-picker-menu',
    TOGGLE_AUTO_RESET: 'toggleAutoReset',
    DELETE_CHECKED_TASKS: 'deleteCheckedTasks',
    DELETE_CHECKED_TASKS_CONTAINER: 'deleteCheckedTasksContainer',
    AUTO_RESET_CONTAINER: 'autoResetContainer',
    MODE_DESCRIPTION: 'mode-description',
    MODE_DESCRIPTION_TOGGLE: 'mode-description-toggle',
    ROUTINE_SWITCHER_BTN: 'routine-switcher-btn',

    // ---- Routine Switcher ----
    MINI_CYCLE_LIST: 'miniCycleList',
    ROUTINE_SEARCH_INPUT: 'routine-search-input',
    ROUTINE_SEARCH_CLEAR: 'routine-search-clear',
    ROUTINE_SEARCH_EMPTY: 'routine-search-empty',
    SWITCH_ITEMS_ROW: 'switch-items-row',
    SORT_ALPHA: 'sort-alpha',
    SORT_RECENT: 'sort-recent',
    SORT_SIZE: 'sort-size',
    ROUTINE_FILTER_SELECT: 'routine-filter-select',   /* hidden native <select>: the filter's source of truth */
    ROUTINE_FILTER_BTN: 'routine-filter-btn',   /* the visible filter control (routine/modePicker.js) */
    ROUTINE_FILTER_MENU: 'routine-filter-menu',
    SWITCH_DUPLICATE: 'switch-duplicate',
    SWITCH_RENAME: 'switch-rename',
    SWITCH_DELETE: 'switch-delete',
    SWITCH_DOWNLOAD: 'switch-download',
    SWITCH_NEW_ROUTINE: 'switch-new-routine',       // the list's bottom row: New, beside Import and Open
    SWITCH_THEME_BTN: 'switch-theme',
    THEME_PICKER_ROW: 'theme-picker-row',
    MINI_CYCLE_SWITCH_CONFIRM: 'miniCycleSwitchConfirm',
    MINI_CYCLE_SWITCH_CANCEL: 'miniCycleSwitchCancel',
    MINI_CYCLE_SWITCH_CLOSE: 'miniCycleSwitchClose',
    STORAGE_BAR_FILL: 'storage-bar-fill',
    STORAGE_BAR_TEXT: 'storage-bar-text',
    SWITCH_PREVIEW_WINDOW: 'switch-preview-window',
    SWITCH_PREVIEW_DATE: 'switch-preview-date',
    DESKTOP_PREVIEW_WINDOW: 'desktop-preview-window',
    DESKTOP_PREVIEW_TITLE: 'desktop-preview-title',
    DESKTOP_PREVIEW_HINT: 'desktop-preview-hint',
    ROUTINE_LIST_HINT: 'routine-list-hint',
    STORAGE_REFRESH_BTN: 'storage-refresh-btn',
    PREVIEW_REVIEW_OVERLAY: 'preview-review-overlay',

    // ---- Stats & Navigation ----
    STATS_PANEL: 'stats-panel',
    TASK_VIEW: 'task-view',
    TASK_CARD_GROUP: 'task-card-group',
    TASK_INPUT_ROW: 'task-input-row',
    FIRST_RUN_WELCOME: 'first-run-welcome',
    FIRST_RUN_WELCOME_DISMISS: 'first-run-welcome-dismiss',
    FIRST_RUN_WELCOME_TOGGLE: 'first-run-welcome-toggle',
    FIRST_RUN_WELCOME_PREV: 'first-run-welcome-prev',
    FIRST_RUN_WELCOME_NEXT: 'first-run-welcome-next',
    FIRST_RUN_SPLASH: 'first-run-splash',
    FIRST_RUN_SPLASH_TITLE: 'first-run-splash-title',
    // Static first-run choice screen (create / sample / learn). Lives in
    // miniCycle.html and is re-shown in place after a factory reset.
    FIRST_RUN_CHOICE: 'first-run-choice',
    LIVE_REGION: 'live-region',
    SLIDE_LEFT: 'slide-left',
    SLIDE_RIGHT: 'slide-right',
    NAV_DOTS: 'nav-dots',
    TOTAL_TASKS: 'total-tasks',
    COMPLETED_TASKS: 'completed-tasks',
    COMPLETION_RATE: 'completion-rate',
    MINI_CYCLE_COUNT: 'mini-cycle-count',
    ALL_ROUTINES_COUNT: 'all-routines-count',
    ALL_ROUTINES_INFO_BTN: 'all-routines-info-btn',   // ⓘ after the All Routines line (statsPanel)
    ALL_ROUTINES_INFO: 'all-routines-info',           // the note it toggles: what counts toward badges
    PER_CYCLE_COUNT: 'per-cycle-count',
    MILESTONE_PROGRESS_TEXT: 'milestone-progress-text',
    STATS_PROGRESS_BAR: 'stats-progress-bar',
    CURRENT_ROUTINE_STATUS: 'current-routine-status',
    CURRENT_ROUTINE_NAME: 'current-routine-name',
    CURRENT_CYCLE_DOUGHNUT_CONTAINER: 'current-cycle-doughnut-container',
    CURRENT_CYCLE_DOUGHNUT_PROGRESS: 'current-cycle-doughnut-progress',
    CURRENT_CYCLE_DOUGHNUT_TEXT: 'current-cycle-doughnut-text',
    CURRENT_CYCLE_PROGRESS_TEXT: 'current-cycle-progress-text',
    CURRENT_ROUTINE_CYCLE_COUNT: 'current-routine-cycle-count',
    CURRENT_ROUTINE_CLEARED_COUNT: 'current-routine-cleared-count',
    HISTORY_BTN: 'history-btn',
    HISTORY_MODAL_DIALOG: 'history-modal-dialog',
    HISTORY_TAB: 'history-tab',                 // prefix: a History tab's id is this, "-", and its data-tab value (history-tab-events)
    HISTORY_TABPANEL: 'history-tabpanel',       // the History modal's one tab panel; every tab's aria-controls
    ACHIEVEMENTS_MODAL_DIALOG: 'achievements-modal-dialog',
    PER_ROUTINE_CLEARED: 'per-routine-cleared',
    THEME_UNLOCK_MESSAGE: 'theme-unlock-message',
    GOLDEN_UNLOCK_MESSAGE: 'golden-unlock-message',
    GAME_UNLOCK_MESSAGE: 'game-unlock-message',
    THEME_UNLOCK_STATUS: 'theme-unlock-status',

    // ---- Themes ----
    OPEN_THEMES_PANEL: 'open-themes-panel',
    THEMES_MODAL: 'themes-modal',
    CLOSE_THEMES_BTN: 'close-themes-btn',
    QUICK_DARK_TOGGLE: 'quick-dark-toggle',
    THEME_COLOR_META: 'theme-color-meta',
    STATUS_BAR_STYLE_META: 'status-bar-style-meta',
    VOCAB_THEME_SECTION: 'vocab-theme-section',

    // ---- Recurring Panel ----
    RECURRING_PANEL_OVERLAY: 'recurring-panel-overlay',
    RECURRING_PANEL: 'recurring-panel',
    RECURRING_TASK_LIST: 'recurring-task-list',
    RECURRING_SEARCH_ROW: 'recurring-search-row',
    RECURRING_SEARCH_INPUT: 'recurring-search-input',
    RECURRING_NO_MATCHES: 'recurring-no-matches',
    RECURRING_SEARCH_STATUS: 'recurring-search-status',
    RECURRING_SETTINGS_PANEL: 'recurring-settings-panel',
    RECURRING_SUMMARY_PREVIEW: 'recurring-summary-preview',
    CLOSE_RECURRING_PANEL: 'close-recurring-panel',
    OPEN_RECURRING_PANEL: 'open-recurring-panel',
    CHANGE_RECURRING_SETTINGS: 'change-recurring-settings',
    RECUR_FREQUENCY: 'recur-frequency',   // hidden native <select>: the Repeat value's source of truth
    RECUR_FREQUENCY_BTN: 'recur-frequency-btn',   // the visible Repeat control (routine/modePicker.js)
    RECUR_FREQUENCY_MENU: 'recur-frequency-menu',
    RECUR_FREQUENCY_CONTAINER: 'recur-frequency-container',
    SET_DEFAULT_RECURRING_CONTAINER: 'set-default-recurring-container',
    RECUR_UNCHECK_WHEN_DUE_CONTAINER: 'recur-uncheck-when-due-container', // More options: its switch, shown with the other options under that fold
    RECUR_UNCHECK_WHEN_DUE: 'recur-uncheck-when-due',   // recurringSettings.uncheckWhenDue: a task still in the list is unchecked when due
    SET_DEFAULT_RECURRING: 'set-default-recurring',
    TOGGLE_CHECK_ALL: 'toggle-check-all',
    TOGGLE_ADVANCED_SETTINGS: 'toggle-advanced-settings',   // the "More options" line (was Show Advanced Options)
    RECUR_MORE_OPTIONS: 'recur-more-options',               // …what it opens: ends, uncheck when due, set as default
    APPLY_RECURRING_SETTINGS: 'apply-recurring-settings',
    CANCEL_RECURRING_SETTINGS: 'cancel-recurring-settings',
    RECURRING_TOGGLE_ACTIONS: 'recurring-toggle-actions',
    RECURRING_EMPTY_STATE: 'recurring-empty-state',
    RECURRING_PREVIEW_TEXT: 'recurring-preview-text',
    RECURRING_SUMMARY: 'recurring-summary',
    ADD_RECURRING_TASK_SECTION: 'add-recurring-task-section',
    ADD_RECURRING_TASK_BTN: 'add-recurring-task-btn',
    AVAILABLE_TASKS_LIST: 'available-tasks-list',
    CONFIRM_ADD_RECURRING: 'confirm-add-recurring',
    NON_RECURRING_TASKS: 'non-recurring-tasks',
    SELECT_ALL_ADD_RECURRING: 'select-all-add-recurring',
    NO_AVAILABLE_TASKS: 'no-available-tasks',
    RECUR_INDEFINITELY: 'recur-indefinitely',
    RECUR_LIMITED_CONTAINER: 'recur-limited-container',
    RECUR_COUNT_RADIO: 'recur-count-radio',
    RECUR_UNTIL_RADIO: 'recur-until-radio',
    RECUR_COUNT_CONTAINER: 'recur-count-container',
    RECUR_UNTIL_CONTAINER: 'recur-until-container',
    RECUR_COUNT_INPUT: 'recur-count-input',
    RECUR_UNTIL_DATE: 'recur-until-date',
    ADD_SPECIFIC_DATE: 'add-specific-date',
    SPECIFIC_DATE_LIST: 'specific-date-list',
    RECUR_SPECIFIC_DATES: 'recur-specific-dates',
    SPECIFIC_DATES_PANEL: 'specific-dates-panel',
    SPECIFIC_DATE_TIME_OPTIONS: 'specific-date-time-options',
    SPECIFIC_DATE_SPECIFIC_TIME: 'specific-date-specific-time',
    SPECIFIC_DATE_TIME_CONTAINER: 'specific-date-time-container',
    SPECIFIC_DATE_TIME: 'specific-date-time',
    HOURLY_OPTIONS: 'hourly-options',
    DAILY_OPTIONS: 'daily-options',
    WEEKLY_OPTIONS: 'weekly-options',
    BIWEEKLY_OPTIONS: 'biweekly-options',
    MONTHLY_OPTIONS: 'monthly-options',
    YEARLY_OPTIONS: 'yearly-options',
    HOURLY_MINUTE: 'hourly-minute',
    HOURLY_MINUTE_CONTAINER: 'hourly-minute-container',
    HOURLY_SPECIFIC_TIME: 'hourly-specific-time',
    MONTHLY_SPECIFIC_DAYS: 'monthly-specific-days',
    MONTHLY_WEEK_OF_MONTH: 'monthly-week-of-month',
    MONTHLY_WEEK_CONTAINER: 'monthly-week-container',
    MONTHLY_DAY_CONTAINER: 'monthly-day-container',
    MONTHLY_LAST_DAY: 'monthly-last-day',
    MONTHLY_WEEK_ORDINAL: 'monthly-week-ordinal',
    MONTHLY_WEEK_DAY: 'monthly-week-day',
    YEARLY_MONTH_SELECT: 'yearly-month-select',
    YEARLY_APPLY_DAYS_TO_ALL: 'yearly-apply-days-to-all',
    YEARLY_SPECIFIC_DAYS: 'yearly-specific-days',
    YEARLY_DAY_CONTAINER: 'yearly-day-container',
    YEARLY_SPECIFIC_MONTHS: 'yearly-specific-months',
    YEARLY_SPECIFIC_DAYS_LABEL: 'yearly-specific-days-label',
    YEARLY_DAYS_FOR_MONTH_LABEL: 'yearly-days-for-month-label',
    YEARLY_APPLY_ALL_LABEL: 'yearly-apply-all-label',
    BIWEEKLY_SPECIFIC_DAYS: 'biweekly-specific-days',
    BIWEEKLY_DAY_CONTAINER: 'biweekly-day-container',
    WEEKLY_SPECIFIC_DAYS: 'weekly-specific-days',
    WEEKLY_DAY_CONTAINER: 'weekly-day-container',
    YEARLY_MONTH_CONTAINER: 'yearly-month-container',

    // ---- Frequency Time Inputs (parametric by frequency name) ----
    freqSpecificTime: (freq) => `${freq}-specific-time`,
    freqTime: (freq) => `${freq}-time`,
    freqTimeContainer: (freq) => `${freq}-time-container`,

    // ---- Time Picker Sections (surfaced outside advanced) ----
    TIME_PICKER_SECTION: 'time-picker-section',
    DAILY_TIME_SECTION: 'daily-time-section',
    HOURLY_TIME_SECTION: 'hourly-time-section',
    WEEKLY_TIME_SECTION: 'weekly-time-section',
    BIWEEKLY_TIME_SECTION: 'biweekly-time-section',
    MONTHLY_TIME_SECTION: 'monthly-time-section',
    YEARLY_TIME_SECTION: 'yearly-time-section',

    // ---- Games & Achievements ----
    OPEN_GAMES_PANEL: 'open-games-panel',
    GAMES_MENU_OPTION: 'games-menu-option',
    GAMES_PANEL: 'games-panel',
    CLOSE_GAMES_PANEL: 'close-games-panel',
    OPEN_TASK_ORDER_GAME: 'open-task-order-game',
    BADGE_SPIN_AREA: 'badge-spin-area',
    BADGE_COIN: 'badge-coin',
    BADGE_DETAIL_OVERLAY: 'badge-detail-overlay',
    ACHIEVEMENT_BADGES_BTN: 'achievement-badges-btn',
    ACHIEVEMENT_COUNT_BADGE: 'achievement-count-badge',

    // ---- Undo/Redo ----
    UNDO_BTN: 'undo-btn',
    REDO_BTN: 'redo-btn',
    UNDO_REDO_BUTTONS: 'undo-redo-buttons',
    MENU_TOGGLE_INPUT_BAR: 'menu-toggle-input-bar',
    MENU_TOGGLE_INPUT_BAR_TEXT: 'menu-toggle-input-bar-text',
    MODE_RADIO_GROUP: 'mode-radio-group',

    // ---- Quick Actions ----
    QUICK_ACTIONS_WINDOW: 'quick-actions-window',
    QUICK_ACTIONS_SLOTS: 'quick-actions-slots',
    QUICK_ACTIONS_MENU_SLOTS: 'quick-actions-menu-slots',
    QUICK_ACTIONS_PICKER_OVERLAY: 'quick-actions-picker-overlay',

    // ---- Due date picker (one shared dialog, dueDates.js) ----
    DUE_DATE_PICKER: 'due-date-picker',
    DUE_DATE_PICKER_TITLE: 'due-date-picker-title',
    DUE_DATE_PICKER_TASK: 'due-date-picker-task',
    DUE_DATE_PICKER_DATE: 'due-date-picker-date',
    DUE_DATE_PICKER_TIME: 'due-date-picker-time',
    QUICK_ACTIONS_TOOLTIP: 'quick-actions-tooltip',
    LONG_PRESS_HINT: 'long-press-hint',
    QUICK_ACTIONS_BTN: 'quick-actions-btn',
    // Focus task panel (one task at a time — FOCUS_TASK_VIEW_PLAN Phase 1)
    FOCUS_TASK_PANEL: 'focus-task-panel',
    FOCUS_TASK_POSITION: 'focus-task-position',
    FOCUS_TASK_TEXT: 'focus-task-text',
    FOCUS_TASK_RECURRING_INDICATOR: 'focus-task-recurring-indicator',
    FOCUS_TASK_DUE_INDICATOR: 'focus-task-due-indicator',
    // One element for both reset states — they are mutually exclusive by
    // construction (see getTaskResetIndicator), so a single slot enforces that.
    FOCUS_TASK_RESET_INDICATOR: 'focus-task-reset-indicator',
    FOCUS_TASK_COMPLETE_BTN: 'focus-task-complete-btn',
    // Plugins' task buttons for the shown task, labelled, below the arrows (Task Timer's Start timer; an icon beside its time once the task has one)
    FOCUS_TASK_PLUGIN_ACTIONS: 'focus-task-plugin-actions',
    PLUGIN_INTRO_MODAL: 'plugin-intro-modal',       // a plugin's introduction (ui/pluginIntroDialog.js)
    PLUGIN_INTRO_TITLE: 'plugin-intro-title',
    PLUGINS_MODAL: 'plugins-modal',                 // the Plugins window (ui/pluginsWindow.js)
    PLUGINS_MODAL_TITLE: 'plugins-modal-title',
    OPEN_PLUGINS_WINDOW: 'open-plugins-window',     // main menu → Rewards & Extras → Plugins
    FOCUS_TASK_PREV_BTN: 'focus-task-prev-btn',
    FOCUS_TASK_NEXT_BTN: 'focus-task-next-btn',
    FOCUS_TASK_ALLDONE: 'focus-task-alldone',
    FOCUS_TASK_ALLDONE_TEXT: 'focus-task-alldone-text',
    FOCUS_TASK_ALLDONE_HINT: 'focus-task-alldone-hint',
    FOCUS_TASK_ALLDONE_ACTION: 'focus-task-alldone-action',   // the finished card's Complete Cycle / Clear Completed Tasks button (Manual Cycle, To-Do)
    FOCUS_TASK_CELEBRATION: 'focus-task-celebration',
    FOCUS_TASK_CELEBRATION_TEXT: 'focus-task-celebration-text',
    FOCUS_TASK_CELEBRATION_MARK: 'focus-task-celebration-mark',         // the green check (or the theme's mark) above it, as the Home View badge draws it
    FOCUS_TASK_CELEBRATION_SUMMARY: 'focus-task-celebration-summary',   // the cycle's summary under the title (focusTaskPanel._celebrate)
    QUICK_ACTIONS_MENU: 'quick-actions-menu',
    TOGGLE_TASK_INPUT_BTN: 'toggle-task-input-btn',
    HIDE_TASK_INPUT_BTN: 'hide-task-input-btn',     // the × inside the add-task bar
    CREATE_ROUTINE_BTN: 'create-routine-btn',
    TOGGLE_TASK_INPUT_TEXT: 'toggle-task-input-text',
    APP_SUBTITLE: 'app-subtitle',

    // ---- Onboarding ----
    ONBOARDING_MODAL: 'onboarding-modal',
    ONBOARDING_STEP_CONTENT: 'onboarding-step-content',
    ONBOARDING_NEXT: 'onboarding-next',
    ONBOARDING_PREV: 'onboarding-prev',
    ONBOARDING_SKIP: 'onboarding-skip',
    ONBOARDING_START_TOUR_BTN: 'onboarding-start-tour-btn',
    RESET_ONBOARDING: 'reset-onboarding',

    // ---- Loading & UI ----
    APP_LOADER: 'app-loader',
    NEWER_DATA_NOTICE: 'newer-data-notice',   // appInit.showNewerDataNotice — storage written by a newer build
    LOADER_TIP: 'loader-tip',
    PROGRESS_BAR: 'progressBar',
    LOADING_OVERLAY: 'loading-overlay',
    CLEAR_CACHE_BTN: 'clear-cache-btn',
    HELP_WINDOW: 'help-window',
    MAIN_MENU_BACKDROP: 'main-menu-backdrop',
    FOCUS_MODE_BTN: 'focus-mode-btn',
    FOCUS_MODE_EXIT_BTN: 'focus-mode-exit-btn',
    FOCUS_ACTION_BTN: 'focus-action-btn',   /* Focus View's fixed Complete Cycle / Clear button (its own element since Oct 2026) */
    FOCUS_MODE_MENU_BTN: 'focus-mode-menu-btn',
    FOCUS_MODE_MENU: 'focus-mode-menu',
    FOCUS_MODE_MODE_ITEM: 'focus-mode-mode-item',
    FOCUS_MODE_MODE_MODAL: 'focus-mode-mode-modal',
    FOCUS_MODE_MODE_DONE_BTN: 'focus-mode-mode-done-btn',
    FOOTER_CONTAINER: 'footer-container',
    COMPLETE_ALL_CONTAINER: 'complete-all-and-help-window-container',
    NOTIFICATION_CONTAINER: 'notification-container',
    notificationCurrentSettings: (taskId) => `current-settings-${taskId}`,
    NEW_TASK_INPUT: 'new-task-input',
    PULL_REFRESH_INDICATOR: 'pull-refresh-indicator',
    SAVING_INDICATOR: 'saving-indicator',

    // ---- Testing ----
    TESTING_MODAL: 'testing-modal',
    OPEN_TESTING_MODAL: 'open-testing-modal',
    CLOSE_TESTING_MODAL: 'close-testing-modal',
    AUTOMATED_TEST_OUTPUT: 'automated-test-output',
    TESTING_OUTPUT: 'testing-output',
    SHOW_ROUTINE_KEYS: 'show-routine-keys', // Diagnostics: each routine's key -> title -> task count
    TEST_PROGRESS_BAR: 'test-progress-bar',
    TEST_STATUS_TEXT: 'test-status-text',
    TEST_TIME_ESTIMATE: 'test-time-estimate',
    TEST_RUNNER_TITLE: 'test-runner-title',
    OPEN_TEST_SUITE_LINK: 'open-test-suite-link',
    QUICK_TEST_HINT: 'quick-test-hint',
    SEARCH_TEST_RESULTS: 'search-test-results',
    STORAGE_VIEWER_OVERLAY: 'storage-viewer-overlay',
    CLOSE_STORAGE_VIEWER_BTN: 'close-storage-viewer-btn',
    STORAGE_CONTENT: 'storage-content',
    STAY_OPEN_TOGGLE: 'stay-open-toggle',

    // ---- Testing Results Modal ----
    CLOSE_RESULTS_MODAL: 'close-results-modal',
    COPY_RESULTS: 'copy-results',
    SAVE_RESULTS: 'save-results',
    PRINT_RESULTS: 'print-results',
    SEARCH_RESULTS: 'search-results',
    SEARCH_BAR: 'search-bar',
    SEARCH_INPUT: 'search-input',
    SEARCH_INFO: 'search-info',
    MODAL_RESULTS_CONTENT: 'modal-results-content',
    CLEAR_SELECTION: 'clear-selection',

    // ---- Modal Root IDs (used by modalRegistry) ----
    ROUTINE_SWITCHER_MODAL: 'routine-switcher-modal',
    SETTINGS_MODAL: 'settings-modal',

    // ---- Sample Creation Dialog ----
    SAMPLE_CREATION_INPUT: 'sample-creation-input',
    ROUTINE_CREATION_TITLE: 'routine-creation-title',   // <h2> naming the creation dialog's name view (aria-labelledby)
    ROUTINE_CREATION_MODE_LEGEND: 'routine-creation-mode-legend',
    ROUTINE_CREATION_THEMES: 'routine-creation-themes',   // the creation dialog's row of theme chips (its palette button's aria-controls)   // the creation dialog's hidden "Mode" name for its mode radios
    SAMPLE_CREATION_TITLE: 'sample-creation-title',     // <h2> naming the sample-picker view; the dialog's label follows the active view
    SAMPLE_CREATION_GRID: 'sample-creation-grid',

    // ---- Dialog titles (each dialog's aria-labelledby; Nov 2026 audit found
    //      these dialogs announced only as "dialog") ----
    PROMPT_TITLE: 'miniCycle-prompt-title',             // showPromptModal's <h2>
    MINI_MODAL_TITLE: 'mini-modal-title',               // prefix: showConfirmationModal / showChoiceModal add a per-dialog number
    COUNTDOWN_DIALOG_TITLE: 'countdown-dialog-title',   // Task Timer's Edit timer dialog title (ui/countdownDialog.js); one open at a time
    TASK_TIMER_TODO_INFO: 'task-timer-todo-info',   // History → Times: the To-Do section's ⓘ note (what Time on your list counts)
    EDIT_TASK_TITLE: 'edit-task-title',                 // Rename Task prompt (taskCRUD)
    EDIT_TASK_INPUT: 'edit-task-input',
    RENAME_ROUTINE_TITLE: 'rename-routine-title',       // Rename Routine prompt (routineSwitcherActions)
    AUTO_UNCHECK_TIME_TITLE: 'auto-uncheck-time-title'  // auto-uncheck time prompt (dailyResetManager)
});

// ============================================================================
// DOM CSS SELECTORS — Single source of truth for querySelector calls
// ============================================================================

/**
 * CSS selector constants for querySelector/querySelectorAll calls.
 * @constant {Object<string, string>}
 */
export const DOM_SELECTORS = Object.freeze({
    // ---- Menus ----
    MENU_ITEM_RADIO: '[role="menuitemradio"]',   // routine/modePicker.js items
    // ---- Task ----
    TASK: '.task',
    TASK_TEXT: '.task-text',
    TASK_EDIT_INPUT: '.task-edit-input',
    TASK_OPTIONS: '.task-options',
    TASK_OPTIONS_LIST: '.task-options-list',
    TASK_OPTIONS_GLOBAL_SECTION: '.task-options-container .options-section:last-child',
    TASK_OPTIONS_MODAL_BODY: '.modal-body',
    TASK_BTN: '.task-btn',
    TASK_CHECKBOX: 'input[type="checkbox"]',
    TASK_INPUT: '.task-input',
    TASK_LIST_CONTAINER: '.task-list-container',
    TASK_CARD: '.task-card',
    ROUTINE_FOOTER_FOCUS: '[data-footer-focus]',   // a control in a plugin's routine footer that gets focus back after a redraw (ui/routineFooterRegistry.js)
    TITLE_ROW: '.title-row',
    // Fixed header + mode-selector wrapper — measured by headerLayoutManager to
    // publish --header-total-height (note: this is a CLASS, not an id).
    FIXED_HEADER_CONTAINER: '.fixed-header-container',
    // The band that actually PAINTS at the top (backdrop-filter: blur(5px)).
    // Not the same as FIXED_HEADER_CONTAINER, which is transparent and also
    // spans the mode-selector wrapper that focus mode hides. Measured by
    // headerLayoutManager to publish --focus-chrome-bottom.
    MINI_CYCLE_HEADER_ROW: '.mini-cycle-header-row',
    COMPLETE_ALL_BTN: '.complete-all-btn',
    EMPTY_STATE_TEXT: '.empty-state-text',
    // Home-view hint shown while the input bar is HIDDEN. The variant classes
    // below are separate tokens (never stacked on the same element), so this
    // selector keeps matching exactly one node — existing callers are unaffected.
    // The vocabulary-neutral "what is this app" line above the hints. Always
    // shown alongside whichever hint CSS picks; blacked out in all-tasks-complete.
    EMPTY_STATE_PITCH: '.empty-state-pitch',
    EMPTY_STATE_HINT: '.empty-state-hint',
    FOCUS_FIRST_RUN_NOTICE: '.notification.focus-first-run-notice',   // that notice on screen (helpWindowManager._maybeIntroduceTaskTab)
    FOCUS_TASK_DOT: '.focus-task-dot',   // Focus View's Task tab in the Task | Routine | Stats switcher (the Help window's Task tab tips open it)
    EMPTY_STATE_HINT_VISIBLE: '.empty-state-hint-visible',
    // Shown INSTEAD of the text/hint pair above when body carries
    // DOM_CLASSES.ALL_TASKS_COMPLETE — see task-list.css.
    EMPTY_STATE_ALLDONE_TEXT: '.empty-state-alldone-text',
    EMPTY_STATE_ALLDONE_HINT: '.empty-state-alldone-hint',
    TASK_NOT_FOUND: '.task-not-found',
    TASK_BY_ID: '.task[data-task-id]',
    IS_FIRST_TASK: '.is-first-task',
    IS_LAST_TASK: '.is-last-task',

    // ---- Task Content ----
    TASK_CONTENT: '.task-content',
    TASK_NOTE: '.task-note',                 // a plugin's note on a task row (task/taskNoteRegistry.js)
    TASK_NOTES: '.task-notes',               // the notes line under a task's name (task/taskNoteRegistry.js)
    // Where plugin notes are drawn: every task row, and the Focus View Task panel card while it shows a task
    TASK_NOTE_HOST: '.task[data-task-id], .focus-task-card[data-task-id]',
    TASK_TIMER_COUNTDOWN_ACTION: '[data-task-timer-countdown]',   // Task Timer: a countdown's buttons: play / pause, Edit timer / Reset (their data-task-timer-countdown says which)
    TASK_NOTE_SLOT: '[data-task-note-slot]',   // in a note host, the element the notes line goes INTO (the card's indicators row under the name); rows put it after .task-content
    TASK_NOTE_SLOT_FOR: '[data-task-note-slot-for]', // in a note host, a slot for ONE note (dataset.taskNoteSlotFor = its id): the note goes there on its own, not into the notes line
    FOCUS_TASK_CARD: '#focus-task-panel .focus-task-card',
    TASK_ROW_WITH_ID: '.task[data-task-id]',   // every task row on screen that carries its task's id
    HELP_LINE_CONTROL: '[data-help-line] button',   // a plugin's own button inside its Help window line: not a tap on the window (ui/helpLineRegistry.js)

    // ---- Task Options & Buttons ----
    ENABLE_TASK_REMINDERS: '.enable-task-reminders',
    REMINDER_ACTIVE: '.reminder-active',
    PRIORITY_BTN: '.priority-btn',
    SET_DUE_DATE: '.set-due-date',
    DUE_DATE: '.due-date',
    DELETE_WHEN_COMPLETE_BTN: '.delete-when-complete-btn',
    RECURRING_BTN: '.recurring-btn',
    RECURRING_INDICATOR: '.recurring-indicator',
    THREE_DOTS_BTN: '.three-dots-btn',
    CUSTOMIZE_BTN: '.customize-btn',   /* a task's +/- button (opens the task options customizer) */
    FOCUS_MODE_MENU_ITEM: '.focus-mode-menu-item',
    FOCUS_MODE_MODE_RADIO: '.focus-mode-mode-option input[type="radio"]',
    MODE_RADIO: '#mode-radio-group input[type="radio"]',
    // Single-key shortcuts stay out of controls that read typed letters
    // themselves (a <select>'s type-to-pick, listboxes, menus, sliders).
    SINGLE_KEY_SKIP: 'select, [role="listbox"], [role="menu"], [role="menubar"], [role="combobox"], [role="slider"], [role="spinbutton"]',
    ROUTINE_OPEN_VIEW_RADIO: '#routine-open-view-group input[type="radio"]',   // Settings → When you open routines, show
    TIME_INPUT: 'input[type="time"]',                                          // a native time box (ui/timeField.js makes it follow Time Format)
    MODE_RADIO_OPTION: '.mode-radio-option',
    MODE_RADIO_LABEL: '.mode-radio-label',
    MODE_RADIO_INPUT: 'input[type="radio"]',
    AUTO_UNCHECK_ROW: '.auto-uncheck-row',
    AUTO_UNCHECK_ROW_TEXT: '.auto-uncheck-row-text',
    FOCUS_MODE_MODE_OPTION: '.focus-mode-mode-option',
    MOVE_UP: '.move-up',
    MOVE_DOWN: '.move-down',
    MOVE_ARROWS: '.move-up, .move-down',

    // ---- Menu & Settings ----
    MENU_LINK_BUTTON: '.menu-link-button',
    MENU_SECTION: '.menu-section',
    MENU_SECTIONS: '.menu-sections',
    MENU_PRIMARY_ACTION_TEXT: ':scope > span:last-child',   // a main-menu primary action's label: last, because a Font Awesome <i> becomes a <span class="icon"> before it
    MENU_CONTAINER: '.menu-container',
    MENU_CONTAINER_VISIBLE: '.menu-container.visible',
    MENU_BUTTON: '.menu-button',
    HAMBURGER_MENU: '.hamburger-menu',
    MAIN_MENU: '.main-menu',
    MENU_SECTION_HEADER: '.menu-section-header',
    MENU_SECTION_HEADER_COLLAPSIBLE: '.menu-section-header.collapsible',
    MENU_SECTION_BY_DATA: '.menu-section[data-section]',
    TOGGLE_SWITCH: '.toggle-switch',
    SETTINGS_MODAL: '.settings-modal',
    SETTINGS_MODAL_CONTENT: '.settings-modal-content',
    SETTINGS_SECTION: '.settings-section',
    SETTINGS_SECTION_HEADER: '.settings-section-header',
    SETTINGS_SECTION_COLLAPSIBLE: '.settings-section.collapsible[data-section]',

    // ---- Modals (general) ----
    DATA_MODAL: '[data-modal]',
    // Every element whose text is just the current copyright year. Markup carries
    // a literal year as the no-JS fallback; uiBoot overwrites it at boot.
    COPYRIGHT_YEAR: '[data-copyright-year]',
    CLOSE_MODAL: '.close-modal',

    // ---- Routine Switcher ----
    MINI_CYCLE_SWITCH_MODAL: '.mini-cycle-switch-modal',
    MINI_CYCLE_SWITCH_MODAL_CONTENT: '.mini-cycle-switch-modal-content',
    MINI_CYCLE_SWITCH_TITLE: '.mini-cycle-switch-title',
    MINI_CYCLE_SWITCH_ITEM: '.mini-cycle-switch-item',
    MINI_CYCLE_SWITCH_ITEM_SELECTED: '.mini-cycle-switch-item.selected',
    RECENT_ROUTINES_SECTION: '.recent-routines-section',
    ROUTINE_SWITCHER_BODY: '.routine-switcher-body',
    CYCLE_ITEM_TITLE: '.cycle-item-title',
    MINI_CYCLE_OVERLAY: '.miniCycle-prompt-dialog',
    MINI_MODAL_OVERLAY: '.mini-modal-dialog',
    SWITCH_PREVIEW_WINDOW: '.switch-preview-window',
    DESKTOP_PREVIEW_WINDOW: '.desktop-preview-window',
    ROUTINE_SWITCHER_LEFT: '.routine-switcher-left',
    ROUTINE_SWITCHER_RIGHT: '.routine-switcher-right',
    SWITCH_BUTTONS: '.switch-buttons',
    PREVIEW_REVIEW_CLOSE: '.preview-review-close',
    PREVIEW_REVIEW_META: '.preview-review-meta',   // the enlarged routine preview's count line (textContent, routineSwitcherPreview.js)

    // ---- Progress ----
    PROGRESS_CONTAINER: '.progress-container',

    // ---- Task View Layout ----
    TVL_HANDLE: '.tvl-handle',                       // the drag handles (taskViewLayoutManager); the theme sweep re-titles them

    // ---- Stats ----
    STATS_PANEL: '.stats-panel',
    STATS_TAB: '.stats-tab',
    STATS_TABS: '.stats-tabs',                       // the Stats panel's Badges / Milestones tab row
    CLICKABLE: '.clickable',
    TASK_INPUT_CHECKED: '.task input:checked',
    DOT: '.dot',
    BADGE_CONTAINER: '.badge-container',
    GLOBAL_STATS_CONTAINER: '.global-stats-container',

    // ---- Themes ----
    THEME_CONTAINER: '.theme-container',
    THEMES_MODAL_CONTENT: '.themes-modal-content',

    // ---- Completed Tasks ----
    COMPLETED_TASKS_SECTION: '.completed-tasks-section',
    TOGGLE_ICON: '.toggle-icon',

    // ---- Recurring ----
    FREQUENCY_OPTIONS: '.frequency-options',
    FREQUENCY_TIME_SECTION: '.frequency-time-section',
    RECURRING_PANEL_HINT: '.recurring-panel-hint',
    RECURRING_TASK_ITEM: '.recurring-task-item',
    RECURRING_CHECK: '.recurring-check',
    RECURRING_CHECK_VISIBLE: '.recurring-check:not(.hidden)',
    RECURRING_CHECK_CHECKED: '.recurring-check:checked',
    CHANGE_RECURRING_BTN: '.change-recurring-btn',
    RECURRING_TASK_ITEM_SELECTED: '.recurring-task-item.selected',
    RECURRING_TASK_ITEM_CHECKED: '.recurring-task-item.checked',
    BIWEEKLY_DAYS: '.biweekly-days',
    BIWEEKLY_DAY_BOX: '.biweekly-day-box',
    BIWEEKLY_DAY_BOX_SELECTED: '.biweekly-day-box.selected',
    MONTHLY_DAYS: '.monthly-days',
    MONTHLY_DAY_BOX: '.monthly-day-box',
    MONTHLY_DAY_BOX_SELECTED: '.monthly-day-box.selected',
    WEEKLY_DAYS: '.weekly-days',
    WEEKLY_DAY_BOX: '.weekly-day-box',
    WEEKLY_DAY_BOX_SELECTED: '.weekly-day-box.selected',
    YEARLY_MONTHS: '.yearly-months',
    YEARLY_MONTH_BOX: '.yearly-month-box',
    YEARLY_MONTH_BOX_SELECTED: '.yearly-month-box.selected',
    YEARLY_DAYS: '.yearly-days',
    YEARLY_DAY_BOX: '.yearly-day-box',
    RECURRING_REMOVE_BTN: '.recurring-remove-btn',
    RECURRING_PAUSE_BTN: '.recurring-pause-btn',     // Recurring panel row: pause / resume toggle
    RECURRING_TASK_TEXT: '.recurring-task-text',
    NON_RECURRING_SELECTED: '#non-recurring-tasks li.selected',
    OPEN_RECURRING_SETTINGS: '.open-recurring-settings',
    NON_RECURRING_CHECKBOX: '#non-recurring-tasks input[type="checkbox"]',
    BIWEEKLY_WEEK1_SELECTED: '.biweekly-day-box.selected[data-week="1"]',
    BIWEEKLY_WEEK2_SELECTED: '.biweekly-day-box.selected[data-week="2"]',
    SPECIFIC_DATE_INPUT: `#specific-date-list input[type="date"]`,
    FOCUSABLE_ELEMENTS: 'button, input, select, [tabindex="0"]',
    NATIVE_CONTROL: 'button, select, input, textarea, a',   // elements that act on Enter themselves (Browse Routines leaves them alone)

    // ---- Task Search ----
    FILTER_CHIP_GROUP: '.filter-chip-group',
    FILTER_CHIP: '.filter-chip',
    SORT_CHIP: '.sort-chip',

    // ---- Onboarding ----
    ONBOARDING_STEP_INDICATOR: '.onboarding-step-indicator',
    ONBOARDING_TRY_BTN: '.onboarding-try-btn',
    ONBOARDING_CYCLE_ANIMATION: '.onboarding-cycle-animation',
    ONBOARDING_CHOICE_HINT: '.onboarding-choice-hint',
    CYCLE_DEMO_TASK: '.cycle-demo-task',
    CYCLE_DEMO_TASK_TEXT: '.cycle-demo-task-text',
    CYCLE_DEMO_CHECKBOX: '.cycle-demo-checkbox',

    // ---- Preferences ----
    PREFERENCES_SECTION: '.preferences-section',
    PREFERENCES_SECTION_HEADER: '.preferences-section-header',
    PREVIEW_HELP_WINDOW: '.preview-help-window',
    PREVIEW_QUICK_ACTIONS: '.preview-quick-actions',
    PREFERENCES_MODAL: '.preferences-modal',
    PREFERENCES_MODAL_CONTENT: '.preferences-modal-content',
    PREFERENCES_SCROLL_AREA: '.preferences-scroll-area',
    REMINDERS_MODAL_CONTENT: '.reminders-modal-content',
    PREFERENCES_SECTION_HEADER_COLLAPSIBLE: '.preferences-section-header.collapsible',
    PREFERENCES_SECTION_BY_DATA: '.preferences-section[data-section], .preferences-preview-section[data-section]',
    PREFERENCES_RESET_BTN: '.preferences-reset-btn',
    QUICK_PRESET_BTN: '.quick-preset-btn',
    PREFERENCES_PRESET_ITEM: '.preferences-preset-item',
    PREFERENCES_PRESET_NAME: '.preferences-preset-name',
    PREFERENCES_PREVIEW_SECTION: '.preferences-preview-section',
    LOAD_BTN: '.load-btn',
    EXPORT_BTN: '.export-btn',
    DELETE_BTN: '.delete-btn',

    // ---- Feedback ----
    FEEDBACK_MODAL: '.feedback-modal',
    CLOSE_FEEDBACK_MODAL: '.close-feedback-modal',
    FEEDBACK_STAR: '.feedback-star',
    FEEDBACK_TAG: '.feedback-tag',

    // ---- Notifications ----
    SHOW_QUICK_ACTIONS: '.show-quick-actions',
    QUICK_OPTION: '.quick-option',
    QUICK_RECURRING_OPTIONS: '.quick-recurring-options',
    PRIORITY_COLOR_PICKER: '.priority-color-picker',
    PRIORITY_COLOR_BTN: '.priority-color-btn',
    PRIORITY_RADIO_DOT: '.priority-radio-dot',
    PRIORITY_SWATCH: '.priority-swatch',
    BTN_CHOICE: '.btn-choice',
    NOTIFICATION: '.notification',
    NOTIFICATION_SHOW: '.notification.show',
    NOTIFICATION_RECURRING_SHOW: '.notification.recurring.show',
    CLOSE_BTN: '.close-btn',
    NOTIFICATION_CLOSE: '.notification-close',
    TIP_CLOSE: '.tip-close',
    TIP_TOGGLE: '.tip-toggle',
    NOTIFICATION_CONTENT: '.notification-content',
    EDUCATIONAL_TIP: '.educational-tip',
    QUICK_RECURRING_CONTAINER: '.quick-recurring-container',
    RADIO_CIRCLE: '.radio-circle',
    RADIO_CIRCLE_SELECTED: '.radio-circle.selected',
    APPLY_QUICK_RECURRING: '.apply-quick-recurring',

    // ---- Native Dialogs ----
    OPEN_DIALOG: 'dialog[open]',
    // Every element with a bound label (LABEL_BINDING, labels/labelBinding.js)
    BOUND_LABEL: '[data-label-key], [data-label-aria-key], [data-label-title-key], [data-label-placeholder-key], [data-label-valuetext-key]',
    THEME_CHIP: '.theme-chip',   // a theme chip (themeIcon.themeChipElement)

    // ---- Confirmation Dialogs ----
    BTN_CONFIRM: '.btn-confirm',
    BTN_CANCEL: '.btn-cancel',
    MINI_MODAL_CHECKBOX_INPUT: '.mini-modal-checkbox-input',  // optional checkbox row in showConfirmationModal
    MINI_MODAL_HEADER: '.mini-modal-header',
    MINI_MODAL_BODY: '.mini-modal-body',
    MINI_CYCLE_PROMPT_INPUT: '.miniCycle-prompt-input',
    MINI_CYCLE_BTN_CANCEL: '.miniCycle-btn-cancel',
    MINI_CYCLE_BTN_CONFIRM: '.miniCycle-btn-confirm',

    // ---- History & Cleared Tasks ----
    HISTORY_MODAL: '.history-modal',
    HISTORY_MODAL_CONTENT: '.history-modal-content',
    HISTORY_BACK_BTN: '.history-back-btn',
    HISTORY_ACTION_BTN: '.history-action-btn',
    HISTORY_TAB: '.history-tab',
    HISTORY_CANCEL_BTN: '.history-cancel-btn',
    HISTORY_CONFIRM_BTN: '.history-confirm-btn',
    HISTORY_RESET_PROGRESS_BTN: '.history-reset-progress-btn',
    HISTORY_FOOTER: '.history-footer',
    HISTORY_TABS: '.history-tabs',
    HISTORY_EVENT: '.history-event',
    CLEARED_VIEW_RECURRING: '.cleared-view-recurring',
    CLEARED_ENTRY: '.cleared-entry',
    CLEARED_TASKS_MODAL: '.cleared-tasks-modal',
    CLEARED_TASKS_MODAL_CONTENT: '.cleared-tasks-modal-content',
    CLEARED_BACK_BTN: '.cleared-back-btn',
    CLEARED_RECREATE_BTN: '.cleared-recreate-btn',
    CLEARED_CANCEL_BTN: '.cleared-cancel-btn',
    CLEARED_CONFIRM_BTN: '.cleared-confirm-btn',
    CLEARED_TASKS_FOOTER: '.cleared-tasks-footer',
    CLEARED_TASKS_SUMMARY: '.cleared-tasks-summary',

    // ---- Drag & Drop ----
    DROP_TARGET: '.drop-target',
    REARRANGING: '.rearranging',

    // ---- Achievements ----
    ACHIEVEMENTS_MODAL: '.achievements-modal',
    ACHIEVEMENTS_MODAL_CONTENT: '.achievements-modal-content',
    ACHIEVEMENTS_BACK_BTN: '.achievements-back-btn',
    ACHIEVEMENTS_SUMMARY: '.achievements-summary',
    ACHIEVEMENTS_UNLOCKED: '.achievements-unlocked',
    ACHIEVEMENTS_UPCOMING: '.achievements-upcoming',

    // ---- Games ----
    GAMES_MODAL_CONTENT: '.games-modal-content',
    BADGE: '.badge',
    BADGES_CONTAINER: '.badges',

    // ---- Quick Actions ----
    QUICK_ACTIONS_MENU_ROW: '.quick-actions-menu-row',
    QUICK_ACTIONS_HEADER: '.quick-actions-header',
    QUICK_ACTIONS_TABS: '.quick-actions-tabs',     // the views' tablist (Pinned · Recent · Frequent; ◀ title ▶ until Dec 2026)
    QUICK_ACTIONS_TAB: '.quick-actions-tab',       // one view's tab; data-qa-view names it
    QUICK_ACTIONS_PICKER: '.quick-actions-picker',
    QUICK_ACTIONS_PICKER_GRID: '.quick-actions-picker-grid',
    QUICK_ACTIONS_SLOT: '.quick-actions-slot',
    QUICK_ACTIONS_SLOTS: '.quick-actions-slots',
    QUICK_ACTIONS_PANEL: '.quick-actions-panel',
    TOOLTIP_REMOVE: 'tooltip-remove',

    // ---- Edit Focus ----
    EDIT_FOCUS_OVERLAY: '.edit-focus-overlay',
    EDIT_FOCUS_TARGET: '.edit-focus-target',
    CYCLE_ITEM_EDIT_INPUT: '.cycle-item-edit-input',
    TOUR_PROMPTS_BTN_LABEL: '.tour-prompts-btn-label',
    FOCUS_SAFE: '.focus-safe',

    // ---- Loading & UI ----
    LOADER_TEXT: '.loader-text',
    LOADER_BAR: '.loader-bar',
    LOADING_SPINNER_TEXT: '.loading-spinner-text',
    HEADER_BRANDING: '.header-branding',
    // Focus view hides the header's chrome children individually rather than the
    // whole .fixed-header-container, so the branding lockup can stay visible.
    MODE_SELECTOR_WRAPPER: '.mode-selector-wrapper',
    QUICK_ACTIONS_BTN_LABEL: '.quick-actions-btn-label',
    HEADER_BRANDING_LOGO: '.header-branding .header-logo',
    HEADER_LOGO: '.header-logo',
    PULL_REFRESH_ICON: '.pull-refresh-icon',
    PULL_REFRESH_TEXT: '.pull-refresh-text',

    // ---- Import/Export ----
    MCYC_DROP_CONTENT: '.mcyc-drop-content',
    MCYC_DROP_ICON: '.mcyc-drop-icon',
    MCYC_DROP_TEXT: '.mcyc-drop-text',

    // ---- Task Options Customizer ----
    TASK_OPTIONS_MODAL: '.task-options-modal',
    TASK_OPTION_ITEM: '.task-option-item',
    TASK_OPTION_ITEM_SELECTED: '.task-option-item.selected',
    PLUGIN_OPTION_ITEM: '.task-option-item.plugin-option-item',   /* a plugin's row in the customizer */
    PLUGIN_CHOICE_ITEM: '.task-option-item.plugin-choice-item',   /* one of a plugin's buttons, a row in its box (Task Timer's Stopwatch / Timer) */
    PLUGIN_WINDOW_ACTION: '[data-plugin-action]',   /* a button on a Plugins window card (ui/pluginsWindow.js) */
    PLUGIN_WINDOW_TOGGLE: '[data-plugin-toggle]',   /* a card's "Show in this routine" switch */
    PLUGIN_WINDOW_CONTROL: 'button, input',         /* a card's first control, for focus after a redraw */
    PLUGIN_RESET_BUTTON: '[data-plugin-reset]',     /* a plugin's button in Settings → Reset Options (settingsUIManager) */
    PLUGIN_SETTING_INPUT: 'input[data-plugin-setting]',           /* a plugin setting's switch (Personalization → Layout, Settings → Plugins) */
    PLUGIN_SETTING_LENGTH_BUTTON: 'button[data-plugin-setting-length]', /* a plugin's length setting's button (Settings → Plugins): shows the length, opens Edit timer */
    TASK_OPTION_PREVIEW: '.task-option-preview',
    OPTION_CHECKBOX: '.option-checkbox',
    OPTION_CHECKBOX_CONTAINER: '.option-checkbox-container',
    OPTION_LABEL: '.option-label',

    // ---- Icons ----
    ICON_FONTAWESOME: 'i.fas, i.far, i.fab, i.fa',

    // ---- Storage Viewer ----
    STORAGE_MODAL_BOX: '.storage-modal-box',

    // ---- Testing ----
    TESTING_MODAL: '.testing-modal',
    TESTING_MODAL_CONTENT: '.testing-modal-content',
    TESTING_MODAL_HEADER: '.testing-modal-header',
    TESTING_MODAL_BODY: '.testing-modal-body',
    TESTING_MODAL_DRAG_HANDLE: '.testing-modal-drag-handle',
    TESTING_RESULTS_AREA: '.testing-results-area',
    TESTING_RESULTS_HEADER: '.testing-results-header',
    TESTING_RESULTS_CONTROLS: '.testing-results-controls',
    TEST_RESULTS_HINT: '.test-results-hint',
    TESTING_TAB: '.testing-tab',
    TESTING_TAB_CONTENT: '.testing-tab-content',
    TESTING_TAB_CONTENT_ACTIVE: '.testing-tab-content.active',
    CLOSE_TESTING_MODAL: '.close-testing-modal',
    BACKUP_ITEM: '.backup-item',

    // ---- Guided Tour ----
    TOUR_BACK: '.tour-back',
    TOUR_SKIP: '.tour-skip',
    TOUR_NEXT: '.tour-next',

    // ---- Onboarding ----
    ONBOARDING_MODAL: '.onboarding-modal',

    // ---- Settings (collapsible header within section) ----
    SETTINGS_SECTION_HEADER_COLLAPSIBLE: '.settings-section-header.collapsible'
});

// ============================================================================
// DOM DATA SELECTORS — Factory functions for parameterized selectors
// ============================================================================

/**
 * Selector factory functions for data-attribute queries
 * Replaces magic template literal selectors scattered across modules
 * @constant {Object}
 */
/**
 * The order theme chips are drawn in, wherever a routine's theme is picked
 * (the routine switcher, the Create New Routine window): a fixed order, not
 * however getUnlockedThemeIds() returns them. Only unlocked ones are drawn.
 * @constant {string[]}
 */
export const THEME_PICKER_ORDER = Object.freeze(['classic', 'habit-tracker', 'fitness', 'scholar', 'cleaning']);

export const DATA_SELECTORS = Object.freeze({
    // CSS.escape like cycleByKey below: task ids can originate from imported
    // .mcyc files and legacy-data repairs, and an unescaped quote or bracket
    // in an id turns querySelector into a thrown DOMException at every call site.
    taskById: (id) => `.task[data-task-id="${CSS.escape(id)}"]`,
    recurringTaskById: (id) => `.recurring-task-item[data-task-id="${CSS.escape(id)}"]`,
    // ANY element with the id: the Focus View task card carries it too and comes
    // first in the document. For a task row use taskById; use this only inside a
    // container that holds just one kind (a list's own querySelector).
    elementByTaskId: (id) => `[data-task-id="${CSS.escape(id)}"]`,
    // A built-in button's checkbox in the task-options customizer (taskOptionsCustomizer data-option).
    taskOptionCheckbox: (key) => `input[type="checkbox"][data-option="${CSS.escape(key)}"]`,
    // A plugin-supplied task option button, by its registered option id
    // (task/taskOptionRegistry.js). Escaped for the same reason as the ids above.
    // A plugin task button anywhere: the task rows' icon buttons and the Focus View Task panel's labelled one
    pluginTaskOptionById: (id) => `[data-plugin-option="${CSS.escape(id)}"]`,
    taskNoteSlotFor: (noteId) => `[data-task-note-slot-for="${CSS.escape(noteId)}"]`,
    taskNoteHostById: (id) => `.task[data-task-id="${CSS.escape(id)}"], .focus-task-card[data-task-id="${CSS.escape(id)}"]`,
    TASK_ID_ELEMENT: '[data-task-id]',
    menuSectionByName: (name) => `.menu-section[data-section="${name}"]`,
    settingsSectionByName: (name) => `.settings-section[data-section="${name}"]`,
    preferencesSectionByName: (name) => `.preferences-section[data-section="${name}"], .preferences-preview-section[data-section="${name}"]`,
    cycleByKey: (key) => `[data-cycle-key="${CSS.escape(key)}"]`,
    // Educational tips are addressed by element id, not a data attribute.
    // CSS.escape for the same reason as the builders above: tip ids are author-
    // supplied strings, and an id starting with a digit or containing a colon is
    // a thrown DOMException rather than a miss.
    tipById: (id) => `#tip-${CSS.escape(id)}`,
    // Data attribute names (for setAttribute/removeAttribute/getAttribute)
    ATTR_RECURRING_SETTINGS: 'data-recurring-settings'
});

// ============================================================================
// VERSION
// ============================================================================

/**
 * Centralized application version string, derived from version.js via globalThis.
 * @type {string}
 */
export const APP_VERSION = globalThis.APP_VERSION || 'dev-local';

/**
 * Relative path to the lite version HTML file for legacy device redirect.
 * @type {string}
 */
export const LITE_VERSION_PATH = './lite/miniCycle-lite.html';

/**
 * Canonical application URL used for share links.
 * @type {string}
 */
export const APP_URL = 'https://minicycle.app';

/**
 * Resolve the ORIGIN that serves the in-app test runner.
 *
 * The runner must live on a *separate* origin from the live app so the browser
 * keeps its localStorage/IndexedDB physically isolated from real user data —
 * isolation by construction, no backup/restore needed.
 *
 *  - Production (minicycle.app)      → https://test.minicycle.app
 *  - Local dev / LAN (localhost, IP) → same host on port 8081 (run a 2nd server there)
 *  - Anything else                   → same origin (fallback; no isolation, but no breakage)
 *
 * @returns {string} absolute origin, e.g. "https://test.minicycle.app"
 */
export function getTestOrigin() {
    const { protocol, hostname, origin } = window.location;
    if (hostname.includes('minicycle.app')) {
        return 'https://test.minicycle.app';
    }
    // localhost, 127.0.0.1, or a LAN IP (e.g. 192.168.x for phone testing)
    if (hostname === 'localhost' || /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
        return `${protocol}//${hostname}:8081`;
    }
    return origin;
}

/**
 * Version marker for cache debugging, derived from the single source of truth in version.js.
 * @type {string}
 */
export const CONSTANTS_VERSION = globalThis.APP_VERSION;

// Phase 2 Step 6 - Clean exports (no window.* pollution)
