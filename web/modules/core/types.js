/**
 * @fileoverview Type definitions for miniCycle
 *
 * Central type definitions for the stored state (Schema 2.6 — see docs/reference/SCHEMA_2_6.md).
 * Import these types in other modules for IDE autocomplete and type checking.
 *
 * @module core/types
 * @version 1.0.0
 * @see {@link file://docs/reference/DATA_SCHEMA_GUIDE.md} - Full schema reference
 * @see {@link file://docs/working-on-code/DI_PATTERNS.md} - Dependency injection patterns
 */

// =============================================================================
// TASK TYPES
// =============================================================================

/**
 * A task within a cycle/routine
 * @typedef {Object} Task
 * @property {string} id - Unique identifier (e.g., "task-xyz789")
 * @property {string} text - Task description/name
 * @property {boolean} completed - Whether task is checked/complete
 * @property {('high'|'medium'|'low'|null)} [priority=null] - Priority LEVEL; the colour on screen is the active theme's swatch for it (utils/priorityLevel.js). No colour is stored.
 * @property {string|null} [dueDate=null] - Due date in ISO format or null
 * @property {string|null} [dueTime=null] - Due time "HH:MM" (24-hour, local), only beside a dueDate; absent in data written before Oct 2026
 * @property {boolean} [remindersEnabled=false] - Whether reminders are enabled
 * @property {boolean} [recurring=false] - Whether this is a recurring task
 * @property {RecurringSettings|Object} [recurringSettings={}] - Recurrence configuration
 * @property {number} [schemaVersion=2] - Per-task shape version (the code writes the number `2`; routineLoader repairs missing/invalid stamps to `2`). Distinct from the document's `schemaVersion` string `"2.5"`.
 * @property {string} [createdAt] - ISO timestamp of creation
 * @property {string|null} [completedAt=null] - ISO timestamp of completion or null
 * @property {Object<string, *>} [plugins] - Plugins' per-task values, each plugin its own key (utils/pluginData.js normalizeTaskPlugins; Task Timer: { countdownOn, countdownSeconds }); travels with the task (templates, .mcyc, duplicates); absent = none
 * @property {Object.<string, boolean>} [autoClear] - Clear on Reset / Marked for Clearing per mode: `{ cycle, todo, ...any later mode }`. One OPEN map; there is no derived mirror (utils/cycleMode.js)
 * @example
 * const task = {
 *     id: "task-xyz789",
 *     text: "Make coffee",
 *     completed: false,
 *     priority: null,
 *     dueDate: null,
 *     recurring: false,
 *     recurringSettings: {},
 *     createdAt: "2025-10-07T09:00:00.000Z"
 * };
 */

/**
 * Recurring task/template configuration — the shape normalizeRecurringSettings()
 * (recurring/recurringSettings.js) produces and every reader relies on.
 *
 * Until Nov 2026 this typedef named fields the app never read (repeatCount,
 * weekdays, dayOfMonth, nthWeekday, weekday, daily.time, a 'custom' frequency),
 * and the published .mcyc schema was written from it — a file built from that
 * spec lost its repeat limit, daily time and monthly pattern on import. Those
 * spellings are now accepted only at the import door
 * (acceptPublishedSchemaRecurring). Keep this in step with the normalizer.
 *
 * @typedef {Object} RecurringSettings
 * @property {'hourly'|'daily'|'weekly'|'biweekly'|'monthly'|'yearly'} frequency - Which sub-object below is read
 * @property {boolean} indefinitely - Repeat forever; when false, count or untilDate bounds it
 * @property {number|null} count - Number of occurrences when indefinitely is false
 * @property {string|null} untilDate - Last day to recur, "YYYY-MM-DD" (inclusive)
 * @property {TimeSettings|null} time - Time of day (not used by hourly)
 * @property {boolean} useSpecificTime - Whether `time` is set (the recurring panel shows the time only when true)
 * @property {boolean} [uncheckWhenDue=true] - When the next time comes and the task is still in the list, uncheck it (recurringWatcher, Dec 2026). Absent reads as true; false keeps the old behaviour (an instance in the list holds the schedule)
 * @property {{enabled: boolean, dates: string[]}} specificDates - Fixed dates; checked before frequency
 * @property {HourlySettings} hourly
 * @property {WeeklySettings} weekly
 * @property {BiweeklySettings} biweekly
 * @property {MonthlySettings} monthly
 * @property {YearlySettings} yearly
 * @example
 * // Daily at 9 AM
 * const dailySettings = {
 *     frequency: "daily",
 *     indefinitely: true,
 *     time: { hour: 9, minute: 0, meridiem: "AM" },
 *     useSpecificTime: true
 * };
 *
 * // Every Monday, Wednesday, Friday
 * const weeklySettings = {
 *     frequency: "weekly",
 *     indefinitely: true,
 *     weekly: { days: ["Mon", "Wed", "Fri"] }
 * };
 *
 * // First Monday of every month, 5 times
 * const monthlyNthSettings = {
 *     frequency: "monthly",
 *     indefinitely: false,
 *     count: 5,
 *     monthly: { useWeekOfMonth: true, weekOfMonth: { ordinal: "1", day: "Mon" } }
 * };
 */

/**
 * Time settings for recurring tasks
 * @typedef {Object} TimeSettings
 * @property {number} hour - Hour in 12-hour format (1-12)
 * @property {number} minute - Minute (0-59)
 * @property {'AM'|'PM'} meridiem - AM or PM
 * @property {boolean} [military] - Written by older versions; false means 12-hour with meridiem
 * @example
 * const time = { hour: 9, minute: 30, meridiem: "AM" }; // 9:30 AM
 */

/**
 * Hourly recurrence settings
 * @typedef {Object} HourlySettings
 * @property {boolean} useSpecificMinute - Recur at `minute` past each hour
 * @property {number} minute - Minute past the hour (0-59)
 */

/**
 * Weekly recurrence settings
 * @typedef {Object} WeeklySettings
 * @property {string[]} days - Days of week ["Mon", "Tue", ...]
 */

/**
 * Biweekly recurrence settings (alternating weeks)
 * @typedef {Object} BiweeklySettings
 * @property {string[]} week1 - Days in week 1
 * @property {string[]} week2 - Days in week 2
 * @property {string|null} referenceDate - A date in week 1; weeks alternate from it
 */

/**
 * Monthly recurrence settings — specific days, or a week-of-month pattern
 * @typedef {Object} MonthlySettings
 * @property {boolean} useSpecificDays - Recur on `days` (and/or the last day)
 * @property {number[]} days - Days of the month (1-31)
 * @property {boolean} lastDay - Also recur on the last day of the month
 * @property {boolean} useWeekOfMonth - Recur on `weekOfMonth` instead (checked first)
 * @property {{ordinal: '1'|'2'|'3'|'4'|'last', day: string}|null} weekOfMonth - e.g. { ordinal: "2", day: "Tue" } = 2nd Tuesday
 */

/**
 * Yearly recurrence settings
 * @typedef {Object} YearlySettings
 * @property {number[]} months - Months (1-12)
 * @property {boolean} useSpecificDays - Restrict to the days in daysByMonth
 * @property {boolean} applyDaysToAll - Use daysByMonth.all for every month
 * @property {Object<string, number[]>} daysByMonth - { all: [days] } or { "1".."12": [days] }
 */

/**
 * Recurring template stored in cycle
 * @typedef {Object} RecurringTemplate
 * @property {string} taskText - Template task text
 * @property {('high'|'medium'|'low')} [defaultPriority='high'] - The level a newly flagged task starts at (the last pick)
 * @property {string|null} [dueDate=null] - Default due date
 * @property {boolean} [remindersEnabled=false] - Default reminders
 * @property {RecurringSettings} recurringSettings - Recurrence configuration
 * @property {number|null} [position=null] - Index in the routine's task list where a recreated instance is inserted; recorded when the previous instance was removed (cycle reset, To-Do clear), at activation and on import. null appends.
 * @property {string} [createdAt] - ISO timestamp of template creation
 */

// =============================================================================
// CYCLE TYPES
// =============================================================================

/**
 * A routine cycle containing tasks
 * @typedef {Object} Cycle
 * @property {string} id - Unique identifier (e.g., "cycle-abc123")
 * @property {string} name - Display name
 * @property {string} [title] - Alternative title field (legacy)
 * @property {Task[]} tasks - Array of tasks in this cycle
 * @property {number} cycleCount - Number of times this cycle has been completed
 * @property {boolean} autoReset - Whether to auto-reset tasks on cycle completion
 * @property {boolean} deleteCheckedTasks - Whether to delete checked tasks
 * @property {Object.<string, RecurringTemplate>} [recurringTemplates={}] - Recurring task templates
 * @property {TaskOptionButtons} [taskOptionButtons] - Per-cycle button visibility settings
 * @property {number} [createdAt] - Creation timestamp
 * @property {number} [lastModified] - Last modification timestamp (set when switching away from this cycle)
 * @property {RoutineHistory} [history] - History events for this routine (per-routine)
 * @property {RoutineClearedTasks} [clearedTasks] - Cleared tasks tracking for To-Do mode (per-routine)
 * @example
 * const cycle = {
 *     id: "cycle-abc123",
 *     name: "Morning Routine",
 *     tasks: [],
 *     cycleCount: 42,
 *     autoReset: true,
 *     deleteCheckedTasks: false,
 *     recurringTemplates: {}
 * };
 */

/**
 * Per-cycle task option button visibility settings
 * @typedef {Object} TaskOptionButtons
 * @property {boolean} [customize=true] - Show customize button
 * @property {boolean} [moveArrows=false] - Show move arrows (global setting)
 * @property {boolean} [threeDots=false] - Show three dots menu (global setting)
 * @property {boolean} [highPriority=true] - Show high priority toggle
 * @property {boolean} [rename=true] - Show rename option
 * @property {boolean} [delete=true] - Show delete option
 * @property {boolean} [recurring=false] - Show recurring option
 * @property {boolean} [dueDate=false] - Show due date option
 * @property {boolean} [reminders=false] - Show reminders option
 * @property {boolean} [deleteWhenComplete=false] - Show delete when complete option
 */

// =============================================================================
// STATE TYPES (Schema 2.6)
// =============================================================================

/**
 * Complete application state following Schema 2.6. (The typedef keeps its 2.5 name:
 * ~40 JSDoc references across the codebase; the shape is 2.6.)
 * @typedef {Object} Schema25Data
 * @property {string} schemaVersion - Schema version, SCHEMA.CURRENT ("2.6")
 * @property {Metadata} metadata - Application metadata
 * @property {Settings} settings - User preferences and settings
 * @property {DataContainer} data - Cycle and task data
 * @property {AppStateData} appState - Runtime application state
 * @property {UserProgress} userProgress - Gamification and progress tracking
 * @property {Achievements} [achievements] - Global achievements (app-wide, NOT exported with .mcyc)
 * @property {CustomReminders} [customReminders] - Custom reminder configuration
 * @property {UIState} [ui] - UI state
 * @see {@link file://docs/reference/DATA_SCHEMA_GUIDE.md}
 */

/**
 * Data container holding routines
 * @typedef {Object} DataContainer
 * @property {Object.<string, Cycle>} routine - Map of routine id (generated, `GlobalUtils.generateId('routine')`) to routine object; `title` is the name
 */

/**
 * Application metadata
 * @typedef {Object} Metadata
 * @property {number} [createdAt] - Creation timestamp
 * @property {number} lastModified - Last modification timestamp
 * @property {string} [appVersion] - Application version string
 * @property {string[]} [migrationHistory] - Migration path history
 * @property {string} [migratedFrom] - Previous schema version
 * @property {string} [migrationDate] - Migration date
 * @property {string} [schemaVersion] - Schema version (duplicate for compatibility)
 * @property {number} [totalRoutinesCreated=0] - Total routines ever created
 * @property {number} [totalCyclesCompleted=0] - Sum of cycleCount across migrated legacy cycles (write-only migration stat)
 */

/**
 * User settings and preferences
 * @typedef {Object} Settings
 * @property {string} [theme='default'] - Current theme name
 * @property {boolean} [darkMode=false] - Dark mode enabled
 * @property {boolean} [autoSave=true] - Auto-save enabled
 * @property {boolean} [showThreeDots=false] - Show three dots menu globally
 * @property {boolean} [threeDotsAtStart] - showThreeDots as the document was first made; Default in Customize Task Buttons returns to it. Absent in documents made before Dec 2026: Default then asks the device (isTouchCapable)
 * @property {boolean} [showTaskInput=true] - Show task input bar
 * @property {'list'|'browse'} [routineOpenView] - What opening routines shows: the Open Routine list or Browse Routines; absent = list
 * @property {'12h'|'24h'} [timeFormat] - Settings → Display → Time Format: how every time is shown and typed (utils/timeFormat.js); absent = Automatic, the device's own clock
 * @property {boolean} [singleKeyShortcuts] - Opt-in single-key shortcuts (M, S, [, ], ?) besides the Alt+Shift ones; absent = off
 * @property {number} [customizerOpenCount] - Times the customizer was opened from a task's +/- button; the Help window's customizer tip stops at LIMITS.HELP_CUSTOMIZER_TIP_RETIRE_USES, and counting stops there too
 * @property {Object<string, number>} [helpTipShows] - Rotating Help-window tips: times each (by id) has been shown; a tip stops at LIMITS.HELP_ROTATING_TIP_MAX_SHOWS
 * @property {boolean} [newRoutineInputBarHome] - A routine created in Home View starts with its Add Task bar open (Settings → Behavior); absent = on
 * @property {boolean} [newRoutineInputBarFocus] - ...and one created in Focus View; absent = on
 * @property {boolean} [modeSwitched] - The user has switched a routine's mode at least once (modeManager), or created one in Manual Cycle or To-Do; Create New Routine then offers the mode. Absent = not yet
 * @property {boolean} [taskTabIntroduced] - The Help window has said once that Focus View's Task tab exists (or the user opened it first); absent = not yet
 * @property {boolean} [helpTipsEnabled] - false turns the rotating Help-window tips off. NOT FOR PUBLIC USE YET: nothing sets it and there is no switch for it (Dec 2026)
 * @property {Object<string, boolean>} [taskInputNoticesSeen] - The task bar's one-time notifications already shown, keyed by TASK_INPUT_NOTICE (shown / hiddenHome / hiddenFocus); turning Tour Prompts on clears it (Dec 2026)
 * @property {number} [taskInputNoticeCount] - LEGACY (before Dec 2026): one count for every task bar notification. At or past LIMITS.TASK_INPUT_NOTICE_SHOWS, with no taskInputNoticesSeen, every notice reads as seen; turning Tour Prompts on sets it to 0
 * @property {boolean} [confirmUncheckedCycle] - Manual Cycle: Complete Cycle asks first when tasks are unchecked (on for data created since Nov 2026; older data without the field reads as off)
 * @property {boolean} [soundEffects] - Sounds when a cycle resets and when To-Do clears (features/soundEffects; on for data created since Nov 2026; older data without the field reads as off)
 * @property {'recent'|'alpha'} [routineBrowserSort='recent'] - Browse Routines' order
 * @property {'cards'|'grid'} [routineBrowserLayout='cards'] - Browse Routines' layout
 * @property {boolean} [onboardingCompleted=false] - User completed onboarding
 * @property {boolean} [onboardingResetRequested=false] - Set by Reset Onboarding; the boot gate shows the refresher modal once for it, then clears it
 * @property {number|'done'|null} [guidedTourStep=null] - Guided tour progress state
 * @property {Object.<string, boolean>} [dismissedEducationalTips={}] - Dismissed tips
 * @property {RecurringSettings} [defaultRecurringSettings] - Default recurring task settings
 * @property {string[]} [unlockedThemes=[]] - Unlocked theme names
 * @property {string[]} [unlockedFeatures=[]] - Unlocked feature names
 * @property {{x: number, y: number}} [notificationPosition] - Notification position
 * @property {boolean} [notificationPositionModified=false] - User moved notifications
 * @property {boolean} [showCompletedDropdown=false] - Show completed tasks dropdown
 * @property {boolean} [completedTasksExpanded=false] - Completed section expanded
 * @property {boolean} [reducedMotion=false] - Reduce animations
 * @property {boolean} [highContrast=false] - High contrast mode
 * @property {string} [fontSize='16'] - Base font size in px
 * @property {boolean} [debugMode=false] - Debug mode enabled
 * @property {boolean} [oneMenuSectionAtATime=true] - Accordion behaviour for the main menu, settings modal and personalization modal: one section open at a time, and each surface opens fully collapsed. Absent reads as true. When false, the three *CollapsedSections maps below are applied on open instead
 * @property {Object.<string, boolean>} [menuCollapsedSections={}] - Main menu section name → collapsed. Written on every toggle in both modes; only READ when oneMenuSectionAtATime is false
 * @property {Object.<string, boolean>} [settingsCollapsedSections={}] - Settings modal section name → collapsed. Same write-always/read-conditionally rule as above
 * @property {Object.<string, boolean>} [preferencesCollapsedSections={}] - Personalization modal section name → collapsed. Same rule; includes the 'live-preview' key, which is never part of the accordion
 */

/**
 * Runtime application state
 * @typedef {Object} AppStateData
 * @property {string|null} activeRoutineId - Currently active routine id
 * @property {'auto-cycle'|'manual-cycle'|'todo-mode'} [currentMode='auto-cycle'] - Current app mode
 * @property {Object.<string, boolean>} [overdueTaskStates={}] - Overdue task tracking
 * @property {Object.<string, {query: string, filter: string, sort: string, direction: 'asc'|'desc', open: boolean}>} [routineViews]
 *   - Each routine's search, filter and sort, keyed by routine id (ui/taskSearch.js). Only
 *   routines with something on are listed; absent means none. A system write (no Undo step).
 */

/**
 * UI state
 * @typedef {Object} UIState
 * @property {boolean} [moveArrowsVisible=false] - Move arrows currently visible
 * @property {string} [statsView='tasks'] - Current stats view
 */

/**
 * User progress for gamification
 * @typedef {Object} UserProgress
 * @property {number} cyclesCompleted - Total cycles completed
 * @property {number} [totalTasksCompleted=0] - Total tasks completed
 * @property {string[]} [rewardMilestones=[]] - Reached milestones
 *
 * Deliberately NOT declared here (both were, and neither is a field any code
 * path writes — the schema docs inherited the error from this typedef):
 *  - `achievementsUnlocked` was superseded by the top-level `achievements`
 *    object ({ unlocked: [], seen: {} }), which achievementsManager owns.
 *  - `streaks` was never implemented; its typedef was removed here too, since
 *    it typed nothing. The habit-tracker vocab theme used to rename "cycle" to
 *    "streak" in UI labels, which made that absence read as a bug: a streak
 *    implies consecutive days, and nothing counts those. The theme now says
 *    "check-in" — one completed run of the routine, which is what cycleCount
 *    actually holds.
 */

/**
 * Custom reminder configuration
 * @typedef {Object} CustomReminders
 * @property {boolean} [enabled=false] - Reminders enabled
 * @property {boolean} [indefinite=false] - Remind indefinitely
 * @property {boolean} [dueDatesReminders=false] - Remind about due dates
 * @property {number} [repeatCount=0] - Number of times to remind
 * @property {number} [frequencyValue=30] - Frequency value
 * @property {'minutes'|'hours'} [frequencyUnit='minutes'] - Frequency unit
 * @property {string[]} [customMessages=[]] - Custom reminder messages
 */

// =============================================================================
// DEPENDENCY INJECTION TYPES
// =============================================================================

/**
 * Common dependencies passed to modules via DI
 * @typedef {Object} ModuleDependencies
 * @property {MiniCycleState} [AppState] - Central state manager
 * @property {Function} [showNotification] - Show notification function
 * @property {Object} [AppMeta] - Application metadata (version, etc.)
 * @property {Object} [AppGlobalState] - Runtime mutable state
 * @property {Storage} [storage] - Storage interface (localStorage)
 * @see {@link file://docs/working-on-code/DI_PATTERNS.md}
 */

/**
 * State manager instance interface
 * @typedef {Object} MiniCycleState
 * @property {function(): boolean} isReady - Check if state is initialized
 * @property {function(): Schema25Data} get - Get current state
 * @property {function(function(Schema25Data): void, boolean=): Promise<void>} update - Update state
 * @property {function(function(Schema25Data, Schema25Data): void): function(): void} subscribe - Subscribe to changes
 * @property {function(): Promise<Schema25Data>} init - Initialize state
 * @property {function(): Schema25Data|null} reload - Reload from storage
 */

// =============================================================================
// UI ORCHESTRATOR TYPES
// =============================================================================

/**
 * UI update intent for batched DOM updates
 * @typedef {Object} UIIntent
 * @property {TaskUpdateIntent} [tasks] - Task-related DOM updates
 * @property {boolean} [progress] - Update progress bar
 * @property {boolean} [stats] - Update stats panel
 * @property {boolean} [completeAllButton] - Check complete all button state
 * @property {boolean} [arrows] - Sync arrow visibility/markers
 * @property {boolean} [overdue] - Check overdue tasks
 * @property {boolean} [mainMenuHeader] - Update main menu header
 * @see {@link file://docs/working-on-code/ASYNC_UI_PATTERNS.md}
 * @example
 * // Request multiple UI updates (coalesced into single frame)
 * requestUIUpdate({
 *     tasks: { type: 'patch', taskIds: ['task-1'], changedFields: ['completed'] },
 *     progress: true,
 *     stats: true
 * });
 */

/**
 * Task update intent specifying what DOM updates are needed
 * @typedef {Object} TaskUpdateIntent
 * @property {'full'|'patch'|'remove'|'reorder'} type - Type of update
 * @property {string[]} [taskIds] - Affected task IDs (for patch/remove)
 * @property {string[]} [changedFields] - Changed fields (for patch optimization)
 */

// =============================================================================
// EVENT & CALLBACK TYPES
// =============================================================================

/**
 * State change callback function
 * @callback StateChangeCallback
 * @param {Schema25Data} newState - The new state after change
 * @param {Schema25Data} oldState - The state before change
 * @returns {void}
 */

/**
 * UI Orchestrator flush callback
 * @callback FlushCallback
 * @param {Object} stats - Flush statistics
 * @param {UIIntent} stats.intent - The intent that was flushed
 * @param {number} stats.duration - Flush duration in milliseconds
 * @returns {void}
 */

/**
 * Notification function signature
 * @callback ShowNotificationFn
 * @param {string} message - Message to display
 * @param {'info'|'success'|'warning'|'error'} [type='info'] - Notification type
 * @param {number} [duration=3000] - Display duration in ms
 * @returns {void}
 */

/**
 * Plugin hook callback
 * @callback PluginHookCallback
 * @returns {void|Promise<void>}
 */

// =============================================================================
// BOOT & INITIALIZATION TYPES
// =============================================================================

/**
 * Boot phase result from coreBoot
 * @typedef {Object} CoreBootResult
 * @property {MiniCycleState} AppState - Initialized state manager
 * @property {Object} AppGlobalState - Runtime mutable state
 * @property {Object} appInit - Initialization coordinator
 * @property {boolean} success - Whether boot succeeded
 */

/**
 * Feature boot dependencies container
 * @typedef {Object} FeatureBootDeps
 * @property {Object} utils - Utility functions
 * @property {Object} ui - UI manager instances
 * @property {Object} task - Task-related instances
 * @property {Object} routine - Routine management instances
 * @property {Object} features - Optional feature instances
 */

/**
 * AppInit phase hooks
 * @typedef {Object} PluginHooks
 * @property {PluginHookCallback[]} beforeCore - Run before core ready
 * @property {PluginHookCallback[]} afterCore - Run after core ready
 * @property {PluginHookCallback[]} beforeApp - Run before app ready
 * @property {PluginHookCallback[]} afterApp - Run after app ready
 */

// =============================================================================
// BACKUP & STORAGE TYPES
// =============================================================================

/**
 * Backup entry stored in IndexedDB
 * @typedef {Object} BackupEntry
 * @property {number} timestamp - Backup timestamp (used as key)
 * @property {Schema25Data} data - Full state snapshot
 * @property {string} [name] - User-provided name (for manual backups)
 * @property {string} [id] - Unique ID (for manual backups)
 * @property {'auto'|'manual'} type - Backup type
 */

// =============================================================================
// HISTORY & ACHIEVEMENTS TYPES
// =============================================================================

/**
 * A history event logged in a routine
 * @typedef {Object} HistoryEvent
 * @property {string} id - Unique event ID (e.g., "evt-1704567890123")
 * @property {'cycle_completed'|'tasks_cleared'|'cycle_reset'|'achievement_unlocked'} type - Event type
 * @property {number} timestamp - Unix timestamp of event
 * @property {Object} [details] - Additional event-specific details
 * @property {number} [details.cycleCount] - Cycle count at time of event
 * @property {number} [details.tasksCleared] - Number of tasks cleared
 * @property {string} [details.achievementId] - Achievement that was unlocked
 * @example
 * const event = {
 *     id: "evt-1704567890123",
 *     type: "cycle_completed",
 *     timestamp: 1704567890123,
 *     details: { cycleCount: 42 }
 * };
 */

/**
 * History container for a routine (per-routine, stored in cycle)
 * @typedef {Object} RoutineHistory
 * @property {HistoryEvent[]} events - Array of history events
 * @property {number} [maxEvents=100] - Maximum events to retain
 */

/**
 * A cleared task entry (for To-Do mode tracking)
 * @typedef {Object} ClearedTaskEntry
 * @property {string} id - Unique entry ID
 * @property {string} taskText - Original task text
 * @property {number} clearedAt - Unix timestamp when cleared
 * @property {boolean} [wasHighPriority=false] - Whether task was high priority
 * @property {boolean} [hadDueDate=false] - Whether task had a due date
 * @example
 * const entry = {
 *     id: "clr-1704567890123",
 *     taskText: "Buy groceries",
 *     clearedAt: 1704567890123,
 *     wasHighPriority: false
 * };
 */

/**
 * Cleared tasks container for a routine (per-routine, stored in cycle)
 * @typedef {Object} RoutineClearedTasks
 * @property {ClearedTaskEntry[]} entries - Array of cleared task entries
 * @property {number} totalCleared - Total tasks ever cleared in this routine
 * @property {boolean} [autoPruneEnabled=true] - Auto-prune entries older than 90 days
 */

/**
 * Achievement milestone definition
 * @typedef {Object} AchievementMilestone
 * @property {string} id - Milestone ID (e.g., "cycles-5", "tasks-100")
 * @property {string} name - Display name
 * @property {string} description - Description of how to earn
 * @property {'cycles'|'tasks'} type - What triggers this milestone
 * @property {number} threshold - Number required to unlock
 * @property {string} [reward] - Reward unlocked (theme name, game name, etc.)
 * @property {string} [rewardType] - Type of reward ('vocab-theme', 'game')
 * @example
 * const milestone = {
 *     id: "cycles-50",
 *     name: "Dedicated",
 *     description: "Complete 50 cycles",
 *     type: "cycles",
 *     threshold: 50,
 *     reward: "scholar",
 *     rewardType: "vocab-theme"
 * };
 */

/**
 * A single achievement entry (when user unlocks a milestone)
 * @typedef {Object} AchievementEntry
 * @property {string} milestoneId - Reference to AchievementMilestone.id
 * @property {number} unlockedAt - Unix timestamp when unlocked
 * @property {'cycles'|'tasks'} unlockedVia - Which path triggered unlock
 * @property {number} valueAtUnlock - The count that triggered unlock
 */

/**
 * Global achievements container (app-wide, NOT exported with .mcyc)
 * @typedef {Object} Achievements
 * @property {AchievementEntry[]} unlocked - Array of unlocked achievements
 * @property {Object.<string, boolean>} [seen={}] - Achievements user has seen the notification for
 */

// =============================================================================
// MCYC FILE FORMAT TYPES
// =============================================================================

/**
 * .mcyc file format for cycle sharing
 * @typedef {Object} MCYCFile
 * @property {string} formatVersion - File format version
 * @property {string} exportedAt - ISO timestamp
 * @property {string} [exportedFrom] - App version
 * @property {Cycle} cycle - The exported cycle data
 * @see {@link file://docs/reference/MCYC_FILE_FORMAT.md}
 */

// =============================================================================
// EXPORTS (for documentation purposes)
// =============================================================================

// This file contains only JSDoc typedefs - no runtime exports needed
// Types are available via: @typedef {import('./types.js').TypeName} TypeName
