/**
 * @file defaultLabels.js
 * @description Default Labels Registry — single source of truth for all user-facing strings
 * @module labels/defaultLabels
 *
 * This module provides the canonical label registry for miniCycle.
 * Every user-facing string in the app should be represented here.
 *
 * STRUCTURE:
 * - 32 category objects, each frozen
 * - Nouns use { one, other } for pluralization
 * - Everything else is a flat string
 * - Template variables use {varName} syntax
 *
 * FUTURE:
 * - labelResolver.js will consume this as the default fallback
 * - Contextual lenses override specific keys (see LENS_SENSITIVE_KEYS)
 * - See docs/archive/CONTEXTUAL_THEME_SYSTEM_PLAN.md
 */

// ============================================================================
// PRIVATE HELPER
// ============================================================================

/**
 * Deep freeze an object and all nested objects
 * @param {Object} obj - Object to freeze
 * @returns {Object} The frozen object
 */
function deepFreeze(obj) {
    if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
        Object.freeze(obj);
        Object.values(obj).forEach(deepFreeze);
    }
    return obj;
}

// ============================================================================
// DEFAULT LABELS
// ============================================================================

/** @type {Readonly<Object>} Frozen lookup of all default label strings, organized by category */
export const DEFAULT_LABELS = deepFreeze({

    // ========================================================================
    // 1. CORE NOUNS
    // ========================================================================

    noun: {
        // Update sources named by Check for Updates
        chromeWebStore:  'the Chrome Web Store',
        appStore:        'the App Store',
        googlePlay:      'Google Play',
        desktopDownloadSite: 'minicycleapp.com',
        backupFileType:  'miniCycle backup',   // file-type description in the native Save dialog
        task:      { one: 'task',    other: 'tasks' },
        // "a task" with its article, for sentences: a theme's noun can need
        // "an" ("an exercise"), which no rule picks safely. Read as {aTask}.
        aTask:     'a task',
        cycle:     { one: 'cycle',   other: 'cycles' },
        routine:   { one: 'routine', other: 'routines' },
        miniCycle: 'miniCycle',
        untitledTask: 'Untitled Task'
    },

    // ========================================================================
    // 2. MODE LABELS
    // ========================================================================

    mode: {
        auto:               'Auto Cycle',
        pickerTitle:        'Switch mode',   // tooltip on the Home View mode menu button
        autoDescription:    'Automatically cycle tasks',
        manual:             'Manual Cycle',
        manualDescription:  'Manually cycle through tasks',
        todo:               'To-Do Mode',
        todoDescription:    'Simple To-Do list mode',
        autoTitle:          'Auto Cycle Mode',
        // *Detail: the theme's words via labels/themeWords.js ({tasks}, {taskWord}, {cycleWord}, {completeButton}, {clearButton})
        autoDetail:         '{tasks} will automatically reset to incomplete when all are completed. This is the traditional miniCycle experience.',
        manualTitle:        'Manual Cycle Mode',
        manualDetail:       '{tasks} will only reset when you manually press the {completeButton} button. The {completeButton} button will complete any remaining {taskWord} and then reset all {taskWord} to incomplete.',
        todoTitle:          'To-Do Mode',
        todoDetail:         'This mode will not complete any {cycleWord}. Instead, it will remove completed {taskWord} when you hit the {clearButton} button.',
        autoToggle:         'Auto Reset',
        deleteChecked:      'Delete Checked Tasks after Complete',
        info:               'Mode Info'
    },

    // ========================================================================
    // 3. TASK ACTIONS
    // ========================================================================

    action: {
        // Static buttons in miniCycle.html (data-label-*-key; themeManager's label sweep)
        filterAllTitle: 'Show every {taskOne}',
        filterIncompleteTitle: 'Only {taskWord} not yet checked',
        filterCompletedTitle: 'Only checked {taskWord}',
        filterPriorityTitle: 'Only {taskWord} with a priority',
        filterDueDateTitle: 'Only {taskWord} with a due date',
        filterRecurringTitle: 'Only recurring {taskWord}',
        toggleCompletedAria: 'Toggle completed {taskWord}',
        addTask:              'Add task',
        addTaskButton:        'Add',
        addTaskPlaceholder:   'Enter {aTask}...',
        addTaskTitle:         'Type {aTask} and press Add or Enter',
        // The add box's accessible name (its visually hidden <label>).
        addTaskInputLabel:    'Add a new {taskOne}',
        addTaskMenu:          'Add Task',
        editTaskTitle:        'Rename Task',
        editTaskMessage:      'Rename this task:',
        editTaskPlaceholder:  'Enter new task name',
        deleteTaskTitle:      'Delete Task',
        deleteTaskMessage:    'Are you sure you want to delete "{name}"?',
        completeAll:          'Complete',
        completeCycle:        'Complete Cycle',
        // #completeAll's tooltip, by mode (ui/completeAllButton.js)
        completeCycleTitle:   'Finish this {cycleOne}: count it and reset the {taskWord}',
        clearCompletedTitle:  'Clear completed {taskWord} from the list',
        clearAllMenu:         'Uncheck All',
        clearAllTitle:        'Uncheck all tasks in this routine',
        deleteAllMenu:        'Delete All',
        deleteAllTitle:       'Delete all tasks in this routine',
        clearCompletedTasks:  'Clear Completed Tasks',
        markTaskComplete:     'Mark {taskOne} "{name}" as complete',   // theme nouns: a screen reader said "task" under Habit Tracker until Dec 2026
        taskItemLabel:        '{name}, {status}',
        taskItemRecurring:    '{name}, {status}, recurring',
        searchTasks:          'Search {taskWord}',
        // The search button while a collapsed search hides tasks (ui/taskSearch.js):
        // its pill shows searchShowingCount and it is named searchTasksFiltering.
        searchTasksFiltering: 'Search {taskWord}, showing {shown} of {total}',
        searchShowingCount:   '{shown} of {total}',
        searchTasksPlaceholder: 'Search {taskWord}...',
        // The task list and its filter / sort chip groups, for screen readers.
        taskListAria:         '{taskTitle} list',
        filterGroupAria:      'Filter {taskWord}',
        sortGroupAria:        'Sort {taskWord}',
        clearSearch:          'Clear search',
        filterAll:            'All',
        filterIncomplete:     'Incomplete',
        filterCompleted:      'Completed',
        filterPriority:       'Priority',
        filterDueDate:        'Due Date',
        filterRecurring:      'Recurring',
        sortDefault:          'Default',
        sortAZ:               'A\u2013Z',
        sortPriority:         'Priority',
        sortDueDate:          'Due Date',
        // Sort chip tooltips; the active chip's tip names the direction another tap gives.
        sortTipDefault:       'Routine order, as you arranged it',
        sortTipAZ:            'A to Z by {taskOne} name \u2014 tap again for Z to A',
        sortTipZA:            'Z to A by {taskOne} name \u2014 tap again for A to Z',
        sortTipPriorityHigh:  'High priority first \u2014 tap again for low first',
        sortTipPriorityLow:   'Low priority first \u2014 tap again for high first',
        sortTipDueSoonest:    'Soonest due date first \u2014 tap again for latest first',
        sortTipDueLatest:     'Latest due date first \u2014 tap again for soonest first',
        openThemesModal:      'Open Themes',
        openGamesModal:       'Open Games'
    },

    // ========================================================================
    // 4. TASK OPTION BUTTONS
    // ========================================================================

    taskOption: {
        moveUp:           'Move task up',
        moveDown:         'Move task down',
        recurring:        'Toggle recurring task',
        dueDate:          'Set due date',
        reminders:        'Toggle reminders for this task',
        priority:         'Toggle task priority',
        edit:             'Rename task',
        delete:           'Delete task',
        // A toggle: the name stays put and aria-pressed carries on/off, so the text
        // must be true in BOTH states. "(removes task when cleared)" read as a fact
        // while the option was off and the task pinned (Oct 2026).
        clearOnReset:     'Clear on Reset (when on, the task is removed when the cycle resets)',
        markedForClearing: 'Marked for Clearing (when on, the task is removed when completed tasks are cleared)',
        showOptions:      'Show task options',
        customize:        'Add or remove task buttons',
        customizeAria:    'Add or remove which task option buttons are visible'
    },

    // ========================================================================
    // 5. TASK OPTIONS CUSTOMIZER MODAL
    // ========================================================================

    taskOptions: {
        title:                    'Add or Remove Task Buttons',
        subtitle:                 'Choose which buttons appear for tasks in "{name}"',
        thisCycle:                'This Routine',
        coreActions:              'Core Actions',
        scheduling:               'Scheduling',
        cleanup:                  'Cleanup',
        optionDetails:            'Option Details',
        highPriority:             'Priority Toggle',
        renameTask:               'Rename Task',
        deleteTask:               'Delete Task',
        recurringTask:            'Recurring Task',
        setDueDate:               'Set Due Date',
        taskReminders:            'Task Reminders',
        changesApply:             { touch: 'Changes apply immediately when checked or double-tapped', pointer: 'Changes apply immediately when checked or double-clicked' },
        resetDefault:             'Reset to Default',
        customizeLabel:           'Add/Remove Buttons',
        customizeDescription:     'Always visible — opens this panel',
        moveArrowsLabel:          'Move Task Arrows',
        moveArrowsDescription:    'Arrow buttons on each task move it up or down.',
        threeDotsLabel:           'Three Dots Menu',
        threeDotsDescription:     'A ⋮ button on each task opens its options. Without it, long-press a task on mobile.',
        highPriorityDescription:  'Flag task as priority',
        renameDescription:        'Rename task text',
        deleteDescription:        'Remove task from list',
        recurringDescription:     'Schedule task to repeat automatically',
        dueDateDescription:       'Add deadline to task',
        remindersDescription:     'Set notification reminders',
        clearOnReset:             'Clear on Reset',
        clearOnResetDescription:  'When enabled, removes this task when the cycle resets',
        markedForClearing:        'Marked for Clearing',
        markedForClearingDescription: 'When enabled, removes this task when completed tasks are cleared',
        achievementNote:          'Only cleared tasks in To-Do mode count towards achievements',
        global:                   'Global',
        previewHover:             'Hover or select',
        previewTap:               'Tap',
        previewInstruction:       'an option to see details',
        alwaysBadge:              'Always',
        // Plugins section (first-party plugins from other/pluginCatalog.js). A
        // plugin is ADDED to the device once, then shown per routine; "Add",
        // never "Install" — the code already shipped with the app (plan §11 #8).
        plugins:                  'Plugins',
        pluginAdd:                'Add',
        pluginRemove:             'Remove',
        pluginAddAria:            'Add {name}',
        pluginRemoveAria:         'Remove {name}',
        // A plugin's introduction (ui/pluginIntroDialog.js) and the row button that opens it again.
        pluginIntroKicker:        'How it works',
        pluginIntroAria:          'How {name} works',
        // The Plugins window (main menu → Rewards & Extras; ui/pluginsWindow.js).
        pluginsWindowTitle:       'Plugins',
        pluginsWindowIntro:       'Plugins add features to miniCycle. Adding one turns it on for this device, and you choose which routines show it.',
        pluginAdded:              'Added',
        pluginNotAdded:           'Not added',
        pluginShowInRoutine:      'Show in this routine',
        pluginHowItWorks:         'How it works',
        // A plugin's settings live where the app's own of their kind are:
        // Settings for what it does, Personalization → Layout for what shows.
        pluginSettings:           'Settings',
        pluginSettingsAria:       'Open {name} settings in Settings',
        pluginLayout:             'Layout',
        pluginLayoutAria:         'Open {name} layout settings in Personalization',
        pluginIntroPosition:      '{current} of {total}',
        // The introduction as an offer, shown once to a returning user who has
        // not added the plugin (ui/pluginAnnouncement.js): the line under the
        // title, the primary button, and the Close bar.
        pluginAnnounceKicker:     'New in miniCycle',
        pluginAnnounceAdd:        'Add {name}',
        pluginAnnounceDismiss:    'Not now'
    },

    // ========================================================================
    // 5b. PLUGINS — names and button labels of catalog plugins
    // ========================================================================
    plugin: {
        // Dev-only sample (other/sampleButtonPlugin.js); never listed in a release.
        sampleButtonName:         'Sample Button',
        sampleButtonDescription:  'A test plugin, shown on the dev server only. Adds a star button to each task.',
        sampleButtonStar:         'Star task',
        sampleButtonUnstar:       'Remove star',

        // Task Timer (other/taskTimerPlugin.js).
        taskTimerName:            'Task Timer',
        // Labels about the open routine name its words through the theme tokens
        // ({cycleTitle}, {cycleOne}, {taskWord}, …; labelResolver themeNounVars), so
        // Fitness reads "Workout time". Labels for every routine (Clear Timer
        // History, the Timer Strip setting) keep the plain words (Dec 2026).
        taskTimerDescription:     'Track elapsed time for your routine and individual {taskWord}.',
        // The task button.
        // The Stopwatch (Dec 2026: the timer's one button until the countdown
        // Timer came; it said "Start timer").
        taskTimerStart:           'Start stopwatch',
        taskTimerPause:           'Pause stopwatch',
        // The timer's task buttons as Customize Task Buttons lists them, per routine.
        taskTimerStopwatch:       'Stopwatch',
        taskTimerStopwatchDescription: 'Times a {taskOne} as you do it: press play and it counts up.',
        taskTimerTimer:           'Timer',
        taskTimerTimerDescription: 'Press the hourglass on a {taskOne} to give it a countdown with its own play button, and get told when time is up.',
        taskTimerAddTimer:        'Add timer',
        taskTimerRemoveTimer:     'Remove timer',
        // With it, how to change it later: the time itself edits it (Dec 2026).
        taskTimerAdded:           { touch: 'Timer added to \u201C{name}\u201D: {time}. Tap the time to change it.', pointer: 'Timer added to \u201C{name}\u201D: {time}. Click the time to change it.' },
        taskTimerAddedChange:     'Change timer settings',
        taskTimerRemoveTitle:     'Remove the timer?',
        taskTimerRemoveMessage:   'The timer on \u201C{name}\u201D has started. Remove it? Its length is kept if you add it again.',
        taskTimerRemoveConfirm:   'Remove',
        taskTimerDefaultLength:   'Default Timer Length',
        taskTimerDefaultLengthDescription: 'The length a Timer starts at when you add it. Each {taskOne} can have its own.',
        taskTimerDefaultLengthHint: 'Timers you add from now on start at this length. The ones you already added keep theirs.',
        // The Timer's task button, and its time under the task's name ("Time left on
        // this task, 4:12"); past zero it counts on ("+0:42", "Over time on this task").
        taskTimerCountdownStart:  'Start timer',
        taskTimerCountdownPause:  'Pause timer',
        taskTimerCountdownLeft:   'Time left on this {taskOne}',
        taskTimerCountdownOver:   'Over time on this {taskOne}',
        // Its time edits it at full length (the button that did, Edit timer,
        // went in Dec 2026, the owner's call; the name stays for the dialog,
        // the time's tooltip and its aria-label), Reset once it has
        // started — running or paused.
        taskTimerEditTimer:       'Edit timer',
        taskTimerEditTimerAria:   'Edit timer: {time}',   // the countdown's time, the control that edits it before it starts
        taskTimerReset:           'Reset',
        taskTimerResetAria:       'Reset the timer to {time}',
        // The Edit timer dialog. Quick choices, then Hours / Minutes / Seconds boxes
        // (type, or pick from the list).
        taskTimerSetTitle:        'Edit timer',
        taskTimerSetQuick:        'Quick choices',
        taskTimerMinutesShort:    '{n} min',
        taskTimerHourShort:       '1 hr',
        taskTimerHours:           'Hours',
        taskTimerMinutes:         'Minutes',
        taskTimerSeconds:         'Seconds',
        taskTimerSetSave:         'Set',
        taskTimerSetTooShort:     'Choose a length longer than 0:00.',
        // Under the boxes: when the timer goes back to this length.
        taskTimerSetHintCycle:    'The timer goes back to this length when the {cycleOne} resets, or when you press Reset.',
        taskTimerSetHintTodo:     'The timer goes back to this length when you press Reset.',
        // At 0:00 (once): the notice in the app, and the system notification that
        // reaches a locked phone or a closed app. The timer counts on past zero.
        taskTimerTimesUp:         'Time\'s up for "{name}" ({time}). The timer keeps counting until you check it off or pause it.',
        taskTimerTimesUpTitle:    'Time\'s up',
        // Once, to someone who had the timer before it had two buttons (version 1.1.0).
        // Once, the first time a Timer starts with System Notifications off
        // (taskTimerPlugin.hintAtSystemNotices). The switch's name is a
        // platform variant (reminders.browserNotifications).
        taskTimerNoticeHint: {
            browser:   'To get a notification when a Timer reaches 0:00 while miniCycle is in the background, turn on Browser Notifications in Reminders.',
            app:       'To get a notification when a Timer reaches 0:00 while your phone is locked, turn on System Notifications in Reminders.',
            desktop:   'To get a notification when a Timer reaches 0:00 while miniCycle is in the background, turn on System Notifications in Reminders.'
        },
        // Its button (Dec 2026): opens the Reminders window, where the switch is.
        taskTimerNoticeHintReminders: 'Reminders',
        taskTimerStopwatchNote:   'Task Timer\'s play button is now called the Stopwatch. There is also a Timer that counts down for each {taskOne}: turn it on in Customize Task Buttons.',
        taskTimerTimesUpBody:     '"{name}": your {time} timer is up.',
        // The strip at the bottom of the routine card.
        taskTimerStripAria:       'Task Timer',
        taskTimerCycleTime:       '{cycleTitle} time',
        // The strip between cycles: how long the last TIMED one took. "timed" because a
        // cycle finished without the timer leaves the strip on the one before; "Last
        // cycle took" read as the one just finished (review, Dec 2026).
        taskTimerLastCycleTook:   'Last timed {cycleOne} took {time}',
        taskTimerCelebrationTime: '{time} timed',   // the cycle-complete card's summary, beside "2 tasks done"
        taskTimerPaused:          'Paused',
        taskTimerStop:            'Stop',
        taskTimerStopAria:        'Stop the routine timer',
        taskTimerStopTaskAria:    'Stop timing this {taskOne}',
        taskTimerResume:          'Resume',
        taskTimerResumeAria:      'Resume the {cycleOne} time',
        // To-Do mode has no cycle clock: the time on the tasks still in the list.
        // To-Do mode's running time (Help window, Timer Strip): the {taskWord}
        // in the list. It was "Total" until Dec 2026; the owner found that did
        // not say what it counts (taskTimerTodoExplain says it in History).
        taskTimerTotal:           'Time on your list',
        taskTimerHistory:         'History',
        taskTimerHistoryAria:     'Open timer history',
        taskTimerInterrupted:     'The timer was still running when miniCycle closed.',
        taskTimerKeepRunning:     'Keep running',
        taskTimerStopAt:          'Stop at {time}',
        // The Help window line while it asks (a tap opens the two answers), and the dialog.
        taskTimerInterruptedLine:   { touch: 'The timer was interrupted. Tap to choose what to keep.', pointer: 'The timer was interrupted. Click to choose what to keep.' },
        taskTimerInterruptedAction: 'Choose what to do with the interrupted timer',
        taskTimerInterruptedTitle:  'Keep the timer running?',
        taskTimerKeepRunningDetail: 'Count the time since miniCycle closed.',
        taskTimerStopAtDetail:      'Leave out the time since miniCycle closed.',
        taskTimerDecideLater:       'Not now',
        // A task's time on its row (screen readers: "Time on this task, 2:05").
        taskTimerTaskTime:        'Time on this {taskOne}',
        // The timer's on/off setting, in Personalization → Layout (catalog place),
        // named for the thing like its neighbours there (Help Window, Quick Actions).
        taskTimerShowStrip:            'Timer Strip',
        taskTimerShowStripDescription: 'Show the cycle time in a strip under your tasks instead of in the Help window.',
        // Settings → Plugins (Dec 2026). Off by default.
        // Settings → Plugins: headings over Task Timer's settings by part.
        taskTimerGroupTimer:               'Timer',
        taskTimerGroupBoth:                'Stopwatch and Timer',
        taskTimerLinkStopwatch:            'Timer Also Starts the Stopwatch',
        // Once, the first time a Timer starts its Stopwatch (the notice and its button).
        taskTimerLinkNote:                 'By default, the Timer\'s buttons also start and pause the Stopwatch, but the Stopwatch\'s buttons don\'t affect the Timer. Change this in Settings → Plugins.',
        taskTimerLinkNoteSettings:         'Settings',
        // {setting} is taskTimerStartNext, the switch's own name; {taskOne} the theme's word.
        taskTimerStartNextTip:             'Tip: to start the next {taskOne} by itself when you check this one off, turn on {setting} in Settings → Plugins.',
        taskTimerStartNextTipSettings:     'Settings',
        taskTimerLinkStopwatchDescription: 'The Timer\'s buttons also start and pause the Stopwatch, so the time is saved in History. The Stopwatch\'s buttons don\'t affect the Timer.',
        taskTimerStartNext:            'Start the Next Task Automatically',
        taskTimerStartNextDescription: 'When you check off the {taskOne} being timed, the next unchecked {taskOne} starts: its Stopwatch, and its Timer if it has one. A Timer on its own skips to the next {taskOne} with a Timer.',
        // Its introduction (ui/pluginIntroRegistry.js), shown once when it is added and
        // from its How it works button. The diagrams' sample tasks are illustrations.
        taskTimerIntroTimeTitle:  'Time a step',
        // The first slide says how THIS user opens a task's buttons (taskTimerPlugin
        // introOpenButtonsKey): the three dots when they are on, else hover with a
        // mouse, else a long press. A tap on a task completes it, so never "tap the task".
        // Short since Dec 2026 (the owner: "not so wordy"): what to press and
        // what happens. The details (Default Timer Length, Timer Also Starts the
        // Stopwatch, where each setting is) are in the user manual.
        taskTimerIntroTimeBodyThreeDots: { touch: 'Tap ⋮ on a {taskOne} and press play. Its time shows under its name; pause stops it, and starting another {taskOne} switches to it. In Focus View, use the clock button below the arrows.', pointer: 'Click ⋮ on a {taskOne} and press play. Its time shows under its name; pause stops it, and starting another {taskOne} switches to it. In Focus View, use the clock button below the arrows.' },
        taskTimerIntroTimeBodyHover:     'Hover over a {taskOne} and press play. Its time shows under its name; pause stops it, and starting another {taskOne} switches to it. In Focus View, use the clock button below the arrows.',
        taskTimerIntroTimeBodyLongPress: 'Long-press a {taskOne} and press play. Its time shows under its name; pause stops it, and starting another {taskOne} switches to it. In Focus View, use the clock button below the arrows.',
        // The Timer's slide (the countdown). Cycle modes start it again every cycle;
        // To-Do mode has no cycle, so only Reset does.
        taskTimerIntroTimerTitle: 'Count down with the Timer',
        taskTimerIntroTimerBody:  'Turn on the Timer in Customize Task Buttons, then press the hourglass on a {taskOne}. Press play to start it, or its time to change it. At 0:00 it dings, then keeps counting until you check the {taskOne} off. It starts over each {cycleOne}.',
        taskTimerIntroTimerBodyTodo: 'Turn on the Timer in Customize Task Buttons, then press the hourglass on a {taskOne}. Press play to start it, or its time to change it. At 0:00 it dings, then keeps counting until you check the {taskOne} off. Reset starts it over.',
        // The second slide follows the open routine's mode (taskTimerPlugin introCycleKeys).
        taskTimerIntroCycleTitle: 'The {cycleOne} clock',
        // "Your first Start" until Dec 2026: no button is called Start.
        taskTimerIntroCycleBody:  'Your first Stopwatch also starts the {cycleOne} clock. It pauses when you press Stop, check off the last {taskOne}, or switch modes, and Resume continues it. It shows in the Help window, or under your routine with Timer Strip (Personalization → Layout).',
        taskTimerIntroTodoTitle:  '{taskTitle} times in To-Do',
        taskTimerIntroTodoBody:   'To-Do mode has no {cycleOne} clock. Each {taskOne} keeps its own time, and the Help window shows Time on your list. A cleared {taskOne}\'s time moves to History.',
        taskTimerIntroTimesTitle: 'Your times',
        taskTimerIntroTimesBody:  'Each finished {cycleOne} is saved with its total and every {taskOne}\'s time. See them in History → Times.',
        taskTimerIntroTimesBodyTodo: 'Your To-Do {taskOne} times are saved in History → Times: the {taskWord} in your list, then the ones you cleared.',
        taskTimerIntroSampleTask:  'Morning stretch',
        taskTimerIntroSampleTask2: 'Make coffee',
        taskTimerIntroSampleCycle: '{cycleTitle} 3',
        // The Times tab in the History modal.
        taskTimerTab:             'Times',
        // Over the list, while it has a cycle to open (each is a <details>).
        taskTimerHistoryHint:     { touch: 'Tap a {cycleOne} to see each {taskOne}\'s time.', pointer: 'Click a {cycleOne} to see each {taskOne}\'s time.' },
        taskTimerHistoryEmpty:    'No finished {cycleWord} have been timed yet.',
        taskTimerThisCycle:       'This {cycleOne}',
        taskTimerInProgress:      'In progress',
        taskTimerCycleNumber:     '{cycleTitle} {number}',
        taskTimerUntitledCycle:   '{cycleTitle}',
        taskTimerUnnamedTask:     '{taskTitle}',
        taskTimerNoTaskTimes:     'No {taskOne} was timed.',
        taskTimerShowOlder:       'Show older',
        taskTimerDeleteHistory:   'Delete timer history',
        taskTimerDeleteTitle:     'Delete timer history?',
        taskTimerDeleteMessage:   'This deletes the saved {cycleOne} times, and the times of To-Do {taskWord} that were cleared, for this routine. It cannot be undone.',
        taskTimerCyclesSection:   '{cycles}',
        taskTimerTodoSection:     'To-Do {taskWord}',
        // History: how a task's Timer went ({length} its length, {time} left or over).
        taskTimerResultLeft:      'Timer {length} \u00B7 {time} left',
        taskTimerResultOver:      'Timer {length} \u00B7 {time} over',
        taskTimerTimersOnly:      'Timers only',
        taskTimerTodoInfoAria:    'What Time on your list counts',
        taskTimerTodoExplain:     'Time on your list adds up the time of the {taskWord} still in your list, timed by the Stopwatch or by a Timer that starts it. A {taskOne} you clear or delete stays here with its time, but no longer counts toward it.',
        taskTimerClearCycle:      'Clear this {cycleOne}\'s time',
        taskTimerClearCycleTitle: 'Clear this {cycleOne}\'s time?',
        taskTimerClearCycleMessage: 'This sets this {cycleOne}\'s time and its {taskOne} times back to zero. Finished {cycleWord} and To-Do times are kept. It cannot be undone.',
        taskTimerCycleCleared:    'This {cycleOne}\'s time was cleared.',
        taskTimerClearConfirm:    'Clear',
        taskTimerInList:          'In your list',
        // Settings → Reset Options (registered by the plugin: ui/pluginResetRegistry.js).
        taskTimerClearAll:        'Clear Timer History',
        taskTimerClearAllDesc:    'Deletes the Task Timer\'s saved times for every routine, including the times in progress. This cannot be undone.',
        taskTimerClearAllTitle:   'Clear all timer history?',
        taskTimerClearAllMessage: 'Every routine\'s cycle times and task times are deleted, and a running timer stops. This cannot be undone.',
        taskTimerClearedAll:      'Timer history cleared.',
        // Why a timing ended (taskTimerModel.js END_REASON).
        // A task row's reason is what the TIMER did, not the task: a checked
        // task beside a bare "Paused" read as unfinished (Dec 2026 feedback).
        taskTimerReasonManualPause:     'Stopwatch paused',
        taskTimerReasonTaskCompleted:   'Completed',
        taskTimerReasonSwitchedTask:    'Stopwatch moved to another {taskOne}',
        taskTimerReasonTaskDeleted:     '{taskTitle} deleted',
        taskTimerReasonRoutineStopped:  'Stopwatch stopped',
        taskTimerReasonRoutineSwitched: 'Switched routine',
        taskTimerReasonRoutineReset:    'Reset',
        taskTimerReasonRoutineDeleted:  'Routine deleted',
        taskTimerReasonCycleCompleted:  '{cycleTitle} completed',
        taskTimerReasonPluginDisabled:  'Task Timer turned off',
        taskTimerReasonInterrupted:     'App closed',
        taskTimerReasonAllTasksCompleted: 'All {taskWord} done',
        taskTimerReasonModeChanged:     'Mode changed',
        taskTimerReasonCycleUndone:     '{cycleTitle} undone',
        taskTimerReasonRoutineReplaced: 'Routine replaced',
        // Timing coverage in History → Times: a finished cycle that did tasks
        // with no timer running says how many were timed, and lists the rest.
        taskTimerCoverage:              '{timed} of {total} {noun} timed',
        taskTimerNotTimed:              'Not timed',
        taskTimerReasonTaskCleared:     'Cleared',
        // Notifications.
        taskTimerTaskDone:        'That {taskOne} is already checked off.',
        taskTimerStoppedOnSwitch: 'Timer stopped. Press Play on a {taskOne} to continue when you come back.',
        taskTimerPausedOnModeChange: 'Switching modes paused the timer. Start it again when you are ready.',
        // Shown once, on the first switch between To-Do mode and a cycle mode of a routine that has times.
        taskTimerModeNoteToTodo:  'To-Do mode keeps its own times. Your {cycleOne} time is paused and comes back when you switch to a cycle mode.',
        taskTimerModeNoteToCycle: 'Cycle modes keep their own times. Your To-Do times are saved and come back when you switch to To-Do mode.',
        taskTimerNotSaved:        'The timer could not save. Its history may be full: open History, then Times, and delete timer history.',
        taskTimerHistoryDeleted:  'Timer history deleted.'
    },

    // ========================================================================
    // 6. ROUTINE ACTIONS
    // ========================================================================

    routine: {
        create:          'Create New Routine',
        createTitle:     'Create a new routine',
        createMenu:      'New',
        download:        'Download',
        downloadTitle:   'Download the current routine as a file',
        // The menu's routine button names the view Settings chose (Behavior →
        // "When you open routines, show"); one word each, to fit a menu cell.
        menuSwitch:      'Switch',
        menuBrowse:      'Browse',
        switchTitle:     'Switch routines',
        import:          'Import',
        importTitle:     'Import a routine from a file',
        duplicate:       'Duplicate',
        duplicateTitle:  'Duplicate the current routine',
        switchAria:      'Switch routines',   // contains the visible word below (WCAG 2.5.3)
        browseAria:      'Browse routines',   // the same button when Settings → routines open in Browse
        browseShort:     'Routines',          // the routine button's visible text in the header group, beside the folder or cards (both names above contain it)
        expandList:      'Expand the routine list',
        collapseList:    'Collapse the routine list',
        expandPreview:   'Expand the preview',
        untitled:        'Untitled Routine',
        untitledCycle:   'Untitled Cycle',
        noSelected:      'No Routine Selected'
    },

    // ========================================================================
    // 6b. SHARE
    // ========================================================================

    share: {
        routine:      'Share',
        routineTitle: 'Share the current routine as a file',
        app:          'Share App',
        appTitle:     'Share miniCycle with someone',
        appShareTitle:'miniCycle',
        appShareText: 'Check out miniCycle — turn your routine into progress!',
    },

    // ========================================================================
    // 7. ROUTINE SWITCHER MODAL
    // ========================================================================

    switcher: {
        // Static buttons in miniCycle.html (data-label-*-key; themeManager's label sweep)
        rename: 'Rename',
        themeButton: 'Theme',
        changeThemeAria: 'Change theme',
        title:              'Switch Routine',
        search:             'Search routines...',
        filterAll:          'All Modes',
        filterAuto:         'Auto Cycle',
        filterManual:       'Manual Cycle',
        filterTodo:         'To-Do',
        filterAria:         'Filter routines by mode: {mode}',
        // Tooltips on the filter menu button and its options
        filterTitle:        'Filter routines by mode',
        refreshStorage:     'Refresh storage usage',   // the ↻ beside Routine Storage in Open Routine
        filterAllTitle:     'Show routines in every mode',
        filterAutoTitle:    'Show only Auto Cycle routines',
        filterManualTitle:  'Show only Manual Cycle routines',
        filterTodoTitle:    'Show only To-Do routines',
        sort:               'Sort:',
        sortAlpha:          'A-Z',
        sortAlphaTitle:     'Sort alphabetically',
        sortZA:             'Z-A',
        sortRecent:         'Recent',
        sortRecentTitle:    'Sort by recently used',
        sortOldest:         'Oldest',
        sortSize:           'Size',
        sortSizeTitle:      'Sort by file size',
        sortLargest:        'Largest',
        sortSmallest:       'Smallest',
        duplicateRoutine:   'Duplicate routine',
        renameRoutine:      'Rename routine',
        renameRoutineMessage: 'Enter a new name for this routine:',
        deleteRoutine:      'Delete routine',
        downloadRoutine:    'Download routine',
        changeRoutineTheme: 'Change routine theme',
        preview:            'Preview',
        importExternal:     'Import',
        newRoutine:         'New',
        newRoutineAria:     'Create a new routine',
        storage:            'Routine Storage',
        storageHint:        'Space used by your saved routines on this device',
        calculating:        'Calculating...',
        deleteTitle:        'Delete Routine',
        deleteMessage:      'Are you sure you want to delete "{name}"? This action cannot be undone.',
        downloadConfirmTitle:   'Download Routine',
        downloadConfirmMessage: 'Download "{name}" as a .mcyc file?',
        noSaved:            'No saved routines found.',
        noSelectedForDelete:'No routine selected for deletion.',
        routineListTitle:   'Routines',
        selectPreview:      'Select a routine to preview',
        doubleClickEnlarge: 'Double click to enlarge',
        doubleTapEnlarge:   'Double tap to expand',
        tapToOpen:          { touch: 'Double-tap a routine to open it immediately', pointer: 'Double-click a routine to open it immediately' },
        themePickerTitle:   'Themes',
        selectFirst:        'Select a routine first to change its theme.',
        modified:            'Modified',
        created:             'Created',
        // The enlarged preview's line under the routine name. Built in English in
        // the template until Dec 2026, so it ignored the routine's theme words.
        previewMeta:         { one: '{count} {taskOne} · {completed} completed', other: '{count} {taskWord} · {completed} completed' },
        previewMetaDated:    { one: '{count} {taskOne} · {completed} completed · {dateLabel}: {date}', other: '{count} {taskWord} · {completed} completed · {dateLabel}: {date}' },
        tasksPreviewLabel:   'Tasks',
        noCyclesFound:       'No routines found',
        noModeRoutinesFound: 'No {mode} routines found',
        completed:           'completed',
    },

    // ========================================================================
    // 8. STATS & PROGRESS
    // ========================================================================

    stats: {
        // Static buttons in miniCycle.html (data-label-*-key; themeManager's label sweep)
        milestoneBadgeAria: '{count} {cycleWord} milestone',
        milestoneBadgeAriaCleared: '{count} cleared {taskWord} milestone',   // To-Do mode (statsPanelRewards.updateBadgeLabels)
        title:              'Stats',
        currentRoutine:     'Current Routine',
        completion:         '{completed} of {total} {taskWord}',
        completionRound:    'this {cycleWord}',   // follows stats.completion: on its own line on narrow cards
        // To-Do mode has no cycles: finished tasks are cleared, not reset, so
        // the count says what was done, and the routine line under it counts
        // the clears (statsPanel.updateStatsPanel).
        completionTodo:     '{completed} of {total} {taskWord} completed',
        noTasksRemaining:   'No {taskWord} remaining',   // an empty list after a clear (any mode), in place of "0 of 0"
        noTasksYet:         'No {taskWord} yet',         // an empty list that never had a clear
        cyclesCompleted:    '{count} {cycleWord} completed',
        clearedTasks:       '{count} {taskWord} cleared',   // worded like cyclesCompleted (was "{count} Cleared {taskWord}" until Dec 2026)
        // ── REWARD VOCABULARY — keep these three distinct ──────────────────
        // Measured Aug 2026, because the words had drifted into each other and
        // the panel read like two competing answers to "what unlocks next?":
        //
        //   BADGE  — achievementsManager.updateBadges(): unlocked by
        //            `cyclesMet || tasksMet`, so EITHER counter earns it.
        //   THEME  — themes.js checkThemeUnlocks(): `progress >=
        //            unlockAt.cycles` where progress is cyclesCompleted, so
        //            ONLY cycles earn it. A To-Do-only user earns badges and
        //            never themes — which is exactly why the two lines must
        //            name their category rather than both starting "Next:".
        //   MILESTONE — the numeric threshold itself (MILESTONES.TIERS), an
        //            internal measure. Prefer naming what the user GETS in
        //            user-facing text; "milestone" here leaked into the
        //            progress-bar aria-label while the visible text beside it
        //            said "badge" for the same number.
        //
        // Both systems are correct as implemented; only the wording was wrong.
        milestoneRewards:   'Milestone Rewards',
        achievementBadges:  'Achievement Badges',
        viewAllAchievements: 'View all achievements',   // the link's accessible name
        viewAll:            'View all',
        rewardsTabsAria:    'Rewards',
        tabBadges:          'Badges',
        tabMilestones:      'Milestones',
        allRoutines:        'All Routines:',
        allRoutinesValue:   '{count} {cycleWord}',
        progressToNext:     'Progress to next badge',
        // The cleared figure is the BADGE counter (userProgress.totalTasksCompleted),
        // not every clear: since v2.626 only To-Do clears add to it, while each
        // routine's own "Cleared tasks" line counts clears in every mode. Saying so
        // here is what keeps the two numbers from looking contradictory.
        globalDisplay:      '{cycles} {cycleText} / {cleared} cleared toward badges',
        allRoutinesInfoAria: 'What counts toward badges',
        allRoutinesInfo:    'Badges count completed cycles in every routine, plus tasks cleared in To-Do mode. Each routine\'s own cleared count also includes tasks cleared in Auto and Manual Cycle mode, which do not count toward badges.',
        progressCircleAria: 'Current {cycleWord} {taskWord} completion',
        allBadgesUnlocked:  'All badges unlocked!',
        clearedToMilestone: 'Next badge: {remaining} more cleared {taskWord}',
        cyclesToMilestone:  'Next badge: {remaining} more {cycleWord}',
        // Badges unlock on an OR: the other path too, once the user has used it.
        clearedOrCyclesToMilestone: 'Next badge: {remaining} more cleared {taskWord} or {other} more {cycleWord}',
        cyclesOrClearedToMilestone: 'Next badge: {remaining} more {cycleWord} or {other} more cleared {taskWord}',
        history:            'History'
    },

    // ========================================================================
    // 9. ACHIEVEMENTS
    // ========================================================================

    achievement: {
        title:           'Achievements',
        statCycles:      'Cycles',
        statCleared:     'Cleared Tasks',
        statUnlocked:    'Unlocked',
        sectionUnlocked: 'Unlocked',
        sectionUpcoming: 'Upcoming',
        noAchievements:  'No achievements available',
        unlockedOn:      'Unlocked {date} via {via}',
        reward:          'Reward: {label}',
        rewardLabel:     'Reward:',
        cyclesNeeded:    '{count} cycles',
        tasksNeeded:     '{count} cleared tasks',
        remainingToUnlock: 'Remaining to unlock',
        dragToSpin:      'drag to spin',
        badgeTooltip:    '{name}: {cycles} cycles OR {tasks} cleared tasks',
        badgeUnlocks:    'Unlocks {reward}',
        // The two joined, for a badge with a reward. Its parts are label-valued
        // vars (labels/labelBinding.js): the tooltip is bound to the badge, so
        // a theme switch re-resolves badgeTooltip's nouns (Dec 2026).
        badgeTooltipWithReward: '{tooltip} - {unlocks}',
        badgeTapHint:    { touch: 'Tap a badge to see more info', pointer: 'Click a badge to see more info' },
        threshold:       '{cycles} cycles or {tasks} cleared tasks',
        description:     'Complete {cycles} cycles or {tasks} cleared tasks',
        progressNote:    'Only completed cycles and cleared tasks in To-Do mode count towards achievements',
    },

    // ========================================================================
    // 9c. NOTIFICATIONS
    // ========================================================================

    notify: {
        // A plugin's reset in Settings → Reset Options did not work (settingsUIManager).
        pluginResetFailed:      'That could not be reset. Please try again.',
        // Task notifications
        taskRenamed:            'Task renamed to "{name}"',
        taskDeleteCancelled:    '"{name}" has not been deleted.',
        taskDeleted:            'Task "{name}" deleted.',
        taskUpdateFailed:       'Could not update task',
        taskOrderFailed:        'Could not save task order',
        taskAddFailed:          'Could not add task - please try again',
        taskEditFailed:         'Could not rename task',
        taskDeleteFailed:       'Could not delete task',
        taskPriorityFailed:     'Could not toggle priority',
        taskResetFailed:        'Could not reset tasks',
        completeAllFailed:      'Could not complete all tasks',
        noCompletedToDelete:    'No completed tasks to clear.',
        // Clear Completed found completed tasks, but every one is pinned (Marked
        // for Clearing off) — "no completed tasks" was untrue there.
        completedTasksPinned:   'The completed tasks are pinned to your list, so nothing was cleared. Turn on Marked for Clearing on a task to clear it.',
        taskLimitReached:       'Cannot add task - limit of {limit} tasks reached.\nComplete or delete tasks to add more.',
        priorityEnabled:        'Priority enabled.',
        priorityRemoved:        'Priority removed.',
        priorityColorPicker:    'Choose priority level:',
        priorityHigh:           'High',
        priorityMedium:         'Medium',
        priorityLow:            'Low',
        priorityColorSaved:     'Priority color saved',
        taskInputShown:         'Add tasks using the input bar. Press × on the bar to hide it when you\'re done.',
        taskInputHidden:        'Task input hidden. Press + to show it again.',
        // Focus-mode variants — the + button is hidden in focus mode, so a
        // hidden bar comes back through the ⋯ menu in the top-right corner.
        // Both "shown" variants name the × on the bar itself (Dec 2026).
        taskInputShownFocus:    'Add tasks using the input bar. Press × on the bar to hide it when you\'re done.',
        taskInputHiddenFocus:   'Task input hidden. Press the ⋯ menu above to show it again.',
        // Shown once when a first-run user lands in Focus View after choosing
        // "Create My First Routine" / "Load a Sample Routine". Says what the screen is
        // and why they are on it; until Nov 2026 it was a bare "You're in Focus
        // View" that read as abrupt. The ⋯ button is in view beside it.
        focusViewFirstRun:      'We\'ve started you in Focus View, a simpler screen with fewer distractions.',
        // The same tip on Done at the end of Show How Cycles Work, whose slides
        // already said why the app opened here: just where they are.
        // The second half of that tip, shown under a divider with the drag-handle
        // icon (onboardingManager passes it as the notification's `hint`): toasts
        // are draggable and the position persists. It was one sentence of the
        // label above; splitting it lets the orientation read at a glance and
        // the drag tip read as an optional extra. Device-variant: the touch
        // gesture starts with a press-and-hold, the pointer gesture is a drag.
        // Under that tip, first: the exit button's icon and what it does — the
        // tip told a new user where they were but not how to leave (Nov 2026).
        focusViewExitHint:      {
            touch:   'Tap this button to go back to Home View.',
            pointer: 'Click this button to go back to Home View.'
        },
        focusViewDragHint:      {
            touch:   'Press and hold to move this message.',
            pointer: 'Drag to move this message.'
        },
        taskSystemLimited:      'Task system initialized with limited functionality',
        taskDisplayLimited:     'Task display may not work properly',
        featureUnavailable:     'Feature temporarily unavailable',
        editUnavailable:        'Edit feature temporarily unavailable',
        deleteUnavailable:      'Delete feature temporarily unavailable',
        priorityUnavailable:    'Priority toggle feature temporarily unavailable',
        dataCorruptedReset:     'Data was corrupted and has been reset. Your previous data could not be recovered.',
        dataRepaired:           'Recovered {count} {routines} from unreadable data. A backup of the original was saved in case anything is missing.',
        clearTasksFailed:       'Failed to clear tasks. Please try again.',
        deleteTasksFailed:      'Failed to delete tasks. Please try again.',
        deletionCancelled:      'Deletion cancelled.',
        saveCancelled:          'Save cancelled.',
        noRoutineToSave:        'No routine found to save.',
        // {clearOption}: the option that unpins it in this mode (themeWords.clearOptionName).
        // A recurring task's Clear on Reset / Marked for Clearing switched off
        // (pinned: its schedule stops) and back on.
        recurringPausedPinned:  'Recurring paused. This {taskOne} stays on your list until you turn {clearOption} back on.',
        recurringResumedUnpinned: 'Recurring resumed. This {taskOne} clears on reset and comes back on its schedule.',
        recurringResumedUnpinnedTodo: 'Recurring resumed. This {taskOne} is cleared when you press Clear, then comes back on its schedule.',
        // Dec 2026: with Uncheck when due on (recurringSettings.uncheckWhenDue,
        // the default) a pin no longer pauses the schedule. The three above are
        // for a task with it off, where the pin still holds it.
        recurringPinnedUnchecks: 'This {taskOne} stays on your list, and is unchecked each time it is due again.',
        recurringUnpinned:       'This {taskOne} clears on reset, and comes back on its schedule.',
        recurringUnpinnedTodo:   'This {taskOne} is cleared when you press Clear, then comes back on its schedule.',
        taskRemovedOnReset:     'Task will be removed on reset',
        taskKeptOnComplete:     'Task will be kept on complete (pinned)',
        taskRemainOnReset:      'Task will remain in list on reset',

        // Mode notifications
        modeSwitched:           'Switched to {mode}',
        // Under the first mode switch's notice (modeManager): from then on
        // Create New Routine offers the mode (offersRoutineMode).
        modeChoiceOffered:       'New routines can now start in any mode: pick it in Create New Routine.',
        createRoutineUnavailable: 'Create routine not available',

        // Cycle/routine notifications
        firstCycleCompleted:    'Congratulations on completing your first cycle!',
        firstCycleSubtitle:     'Unlock badges and achievements by completing more cycles.',
        milestone100Cycles:         'You\'ve completed 100 cycles!',
        milestone100CyclesSubtitle: 'Your dedication is truly impressive. Keep building those habits!',
        milestone500Tasks:          'You\'ve cleared 500 tasks!',
        milestone500TasksSubtitle:  'Half a thousand tasks conquered — nothing can stop you!',
        milestone500Cycles:         'You\'ve completed 500 cycles!',
        milestone500CyclesSubtitle: 'A legendary milestone. You\'re a routine master!',
        cycleComplete:          'Cycle complete!',
        cycleDeletedSwitch:     '"{deleted}" deleted. "{active}" is now active.',
        cycleDeleted:           '"{name}" has been deleted.',
        routineCreated:         'Created new routine "{name}"',
        routineDuplicated:      'Duplicated as "{name}"',
        routineRenamed:         'Renamed to "{name}"',
        routineSwitched:        'Switched to "{name}"',
        onlyOneRoutineToStep:   'Only one routine so far: create another to switch between them',

        // Recurring notifications
        recurringDisabled:      'Recurring disabled for this {taskOne}',
        recurringTurnedOff:     'Recurring turned off for this {taskOne}.',
        recurringPaused:        'Recurring paused for this {taskOne}.',
        recurringResumed:       'Recurring resumed — the next occurrence is scheduled from now.',
        recurringUnpinToResume: 'Pinned to your list, so it will not recur. Turn {clearOption} back on to resume.',
        recurringRemoveFailed:  'Failed to remove {taskOne}',
        recurringNoTasksSelected: 'No {taskWord} selected',
        recurringNoActiveCycle: 'No active routine',
        recurringAdded:         'Added {count} {taskWord} to recurring (daily by default)',
        recurringMissedAdded:   'Added {count} missed recurring {taskWord}',
        // The same, naming them when there are few enough to read out (LIMITS.RECURRING_NAMED_MAX).
        recurringMissedAddedNamed: 'Added missed recurring {taskWord}: {names}',
        // A recurring task still in the list when its next time came, unchecked
        // (recurringSettings.uncheckWhenDue, Dec 2026): named when few, counted
        // when many. Catch-up names both groups in one notice (recurringScheduleBoth).
        // "unchecked" after the noun reads as what the app did, not as "not done
        // yet", and "as scheduled" says why (the owner's wording, Dec 2026).
        recurringUncheckedNamed: 'Recurring {taskWord} unchecked as scheduled: {names}',
        recurringUnchecked:     '{count} recurring {taskWord} unchecked as scheduled',
        recurringScheduleBoth:  '{first} · {second}',
        // Once, to a returning user (recurringUncheckIntro): under the first such
        // notice, or in the ⓘ note of the next task they make recurring.
        // {moreOptions} is the recurring form's fold button (recurring.showAdvanced),
        // passed in so the notice names the button as it is labelled.
        recurringUncheckIntro:  'New: recurring {taskWord} still in your list are now unchecked when they are due again. To turn this off for one, open its recurring settings and look under {moreOptions}.',
        // …and, if they had pinned one to hold it, that a pin no longer does.
        recurringPinIntro:      'Pinning a recurring {taskOne} no longer pauses it. To pause one, use its pause switch in the Recurring panel.',
        // The same news in the recurring notification's ⓘ note, after its explanation.
        recurringUncheckIntroOff: 'This is new. To turn it off for a {taskOne}, open its recurring settings and look under {moreOptions}.',
        recurringTipWithUncheckIntro: '{explanation} {intro}',
        recurringCountFinished: '"{taskName}" has completed all {count} scheduled occurrences',
        recurringEndDateFinished: '"{taskName}" reached its end date — final occurrence delivered',
        recurringLimitBlocked:  '{count} recurring {taskWord} couldn\'t spawn — task list full ({limit} limit). Complete or delete tasks to allow more.',
        recurringAddFailed:     'Failed to add {taskWord}',
        specificDatesLimit:     'You can add up to {limit} specific dates.',
        recurringDefaultSaved:  'Default recurring settings saved!',
        recurringNoActiveFound: 'No active routine found.',
        recurringDataNotFound:  'Active routine data not found.',
        recurringNoChecked:     'No {taskWord} checked to apply settings.',

        // History & progress notifications
        historyCleared:         'History cleared',
        progressReset:          'Routine progress reset to 0',
        clearedTasksEmptied:    'Cleared tasks list emptied',
        clearedNoSelected:      'No tasks selected',
        clearedRecreateFailed:  'Failed to recreate tasks - check console for details',

        // Preferences notifications
        patternColorReset:      'Pattern color reset to default',
        colorReset:             'Color reset to default',
        allColorsReset:         'All colors reset to defaults',
        themeApplied:           'Applied "{name}" theme',
        // Dark mode paints its own colours, so a theme or colours of the user's
        // own are hidden while it is on (utils/darkModeLook.js). Said when dark
        // mode is switched on over them, and when one is picked in dark mode.
        darkModeHidesTheme:     'Dark mode is on, so the {name} theme\'s colors are hidden. They come back in light mode.',
        darkModeHidesColors:    'Dark mode is on, so your custom colors are hidden. They come back in light mode.',
        themeAppliedInDark:     'Applied "{name}" theme. Dark mode is on, so you\'ll see it in light mode.',
        vocabThemeAppliedInDark: '{name} applied. Dark mode is on, so its colors show in light mode.',
        undone:                 'Undone',
        presetSaved:            'Preset "{name}" saved',
        presetNotFound:         'Preset not found',
        presetLoaded:           'Loaded "{name}"',
        presetImported:         'Imported "{name}"',
        presetRenamed:          'Preset renamed',
        presetDeleted:          'Preset deleted',
        presetCopied:           'Preset code copied to clipboard!',
        invalidPreset:          'Invalid preset code',
        bgImageRemoved:         'Background image removed',
        bgImageRemoveFailed:    'Failed to remove background image',
        // Personalization's Undo could not store the picture again (storage full, Dec 2026).
        bgImageUndoFailed:      'Undo could not bring the background image back — storage may be full. Your other settings were put back.',
        bgImageSet:             'Background image set',
        selectCycleFirst:       'Please select a routine first',
        selectRoutineFirst:     'Please select a routine first',

        // Import/export notifications
        imported:               '"{name}" imported with {count} recurring task(s)!',

        // Storage notifications
        storageExceeded:        'Storage quota exceeded. Please export your data and clear some space.',
        saveFailed:             'Failed to save data. Your changes may not be preserved.',

        // Drag & drop notifications
        reorderFailed:          'Unable to reorder tasks right now',
        reorderError:           'Failed to reorder task',
        reorderPausedWhileSorted: 'Reordering is paused while sorted. Switch sort to Default to move tasks.',

        // Title notifications
        titleEmpty:             'Title cannot be empty. Reverting to previous title.',
        titleSaveFailed:        'Failed to save title change',
        titleTruncated:         'Title truncated to {limit} characters.',
        renamedTo:              'Renamed to "{name}"',
        routineNameEmpty:       'Routine name cannot be empty.',

        // Validation notifications
        taskCharLimit:          'Task must be {limit} characters or less.',
        taskTruncated:          'Task truncated to {limit} characters.',
        taskTextEmpty:          'Task cannot be empty.',

        // Quick action notifications
        actionUnavailable:      'Action unavailable. Please try again later.',
        actionFailed:           'Action failed. Please try again.',

        // Notification UI
        closeNotification:      'Close notification',
        dismissTip:             'Dismiss tip',
        showTip:                'Show educational tip',
        unknownNotification:    'Unknown notification',

        // Recurring notification
        recurringTipExplanation: 'Recurring {taskWord} are removed when a {cycleOne} resets and come back on their schedule. One still in the list is unchecked when it is due again.',
        recurringInfoAria:      'How recurring {taskWord} work',   // the recurring popup's ⓘ
        recurringStatus:         'Recurring set to {frequency} ({pattern})',
        changeSettings:          'Change Settings',
        moreOptions:             'More Options',
        applied:                 'Applied!',

        // Modal defaults
        confirmAction:           'Confirm Action',
        areYouSure:              'Are you sure?',
        enterValue:              'Enter a value',

        // Settings notifications
        settingSaveFailed:       'Failed to save setting',
        debugEnabled:            'Debug mode enabled - diagnostic snapshot in console',
        debugDisabled:           'Debug mode disabled - console.log output suppressed',
        reducedMotionEnabled:    'Reduced motion enabled',
        reducedMotionDisabled:   'Reduced motion disabled',
        highContrastEnabled:     'High contrast mode enabled',
        highContrastDisabled:    'High contrast mode disabled',
        fontSizeChanged:         'Font size changed to {size}',
        notificationsEnabled:    'Notifications enabled',
        notificationsDisabled:   'Notifications muted',
        recurringDefaultReset:   'Recurring default reset to Daily Indefinitely.',
        resetDefaultsFailed:     'Failed to reset defaults.',
        achievementUnlocked:     'Achievement Unlocked: {name}!',
        achievementReset:        'Achievement progress reset. Badges are now locked.',
        achievementResetFailed:  'Failed to reset achievements.',
        achievementResetCancelled: 'Achievement reset cancelled.',
        undoHistoryCleared:      'Undo history cleared.',
        undoAction:              'Undone: {description} ({steps})',
        redoAction:              'Redone: {description} ({steps})',
        // Undo counts what is left to UNDO, redo what is left to REDO. One shared
        // "no steps left" after a redo read as "nothing can be undone" (Oct 2026).
        undoStepsNone:           'nothing left to undo',
        undoStepsLeft:           '{count} more to undo',
        redoStepsNone:           'nothing left to redo',
        redoStepsLeft:           '{count} more to redo',

        // Undo/redo change descriptions. Each names the STEP the user took (undo
        // describes it restored → current, redo current → next), in the app's own
        // words: an option by its name, a mode by its name, a cycle as completed.
        changeCycleRenamed:      'Routine renamed',
        changeModeSwitched:      'Switched to {mode}',
        changeTaskAdded:         'Task added',
        changeTaskAddedNamed:    'Task added: {name}',
        changeTasksAdded:        '{count} tasks added',
        changeTaskDeleted:       'Task deleted',
        changeTaskDeletedNamed:  'Task deleted: {name}',
        changeTasksDeleted:      '{count} tasks deleted',
        changeTaskEdited:        'Task renamed',
        changeTaskCompleted:     'Task completed',
        changeTaskCompletedNamed: 'Task completed: {name}',
        changeTasksCompleted:    '{count} tasks completed',
        changeTaskUncompleted:   'Task uncompleted',
        changeTaskUncompletedNamed: 'Task uncompleted: {name}',
        changeTasksUncompleted:  '{count} tasks uncompleted',
        changeTasksReordered:    'Tasks reordered',
        changePrioritySet:       'Priority set',
        changePriorityRemoved:   'Priority removed',
        changePriorityColor:     'Priority changed',
        changeRecurringEnabled:  'Recurring enabled',
        changeRecurringDisabled: 'Recurring disabled',
        changeRemindersEnabled:  'Reminders enabled',
        changeRemindersDisabled: 'Reminders disabled',
        changeDueDateSet:        'Due date set',
        changeDueDateRemoved:    'Due date removed',
        changeDueDateChanged:    'Due date changed',
        // {option} is taskOptions.clearOnReset or taskOptions.markedForClearing,
        // whichever the routine's mode shows.
        changeOptionOn:          '{option} turned on',
        changeOptionOff:         '{option} turned off',
        changeClearToggled:      'Clearing option changed',
        changeThemeChanged:      'Theme changed',
        changeCycleCompleted:    'Cycle completed',
        changeCycleCount:        'Cycle count changed',
        changeTaskCleared:       'Task cleared',
        changeTasksCleared:      '{count} tasks cleared',
        changeClearedTasks:      'Cleared tasks changed',
        changeLayout:            'Layout changed',
        changeMultiple:          { one: '{count} change', other: '{count} changes' },
        changeGeneric:           'Last change',
        undoStorageFull:         'Storage full - undo history not saved. Consider exporting your data.',
        taskOptionsUpdated:      'Task options updated',
        taskOptionEnabled:       '{option} enabled',
        taskOptionDisabled:      '{option} disabled',
        taskOptionsReset:        'Task options reset to defaults',
        // Plugins (Customize Task Buttons → Plugins). {name} is the
        // plugin's catalog name, never user text.
        pluginAdded:             '{name} added. Its button now shows on tasks in this routine.',
        pluginRemoved:           '{name} removed. Its data was kept.',
        // After "Not now" on the announcement (ui/pluginAnnouncement.js): where it can be added later.
        pluginAnnounceLater:     'You can add {name} later from the main menu: Rewards & Extras, then Plugins.',
        pluginStartFailed:       '{name} could not be started. Nothing was changed.',
        pluginNotSaved:          'That change could not be saved.',
        pluginNewerData:         '{name} has data saved by a newer version of miniCycle. Update the app to use it. The data is kept.',
        threeDotsDisabledTip:    'Long press a task to access options',
        menuSectionsTip:         { touch: 'Tap any section header to expand it', pointer: 'Click any section header to expand it' },
        routinePreviewTip:       { touch: 'Double-tap to expand', pointer: 'Double-click to expand' },
        appStateNotReady:        'AppState not ready.',
        onboardingReset:         'Onboarding will show again next time you open the app.',

        // Theme notifications
        themeUnlocked:           '{name} theme unlocked!',
        // {fallback} is the theme actually applied — the user's own defaultTheme, not
        // necessarily Classic. This said "Using Classic for now" unconditionally while
        // the code resolved to settings.defaultTheme, so a user whose default was, say,
        // Habit Tracker was told the wrong thing. Only observable once the import path's
        // vocabThemeManager dep was restored (Aug 2026) — with it dead the message
        // never fired at all.
        themeLockedOnImport:     'This routine uses the {name} theme — keep cycling to unlock it! Using {fallback} for now.',

        // Boot/init notifications
        noRoutinesFound:         'No routines found. Create one or load a sample.',
        noActiveRoutine:         'No active routine found. Create one or load a sample.',
        recoveredRoutine:        'Recovered: Activated "{name}"',
        positionReset:           'Notification position reset.',
        positionResetFailed:     'Unable to reset position.',
        taskViewLayoutReset:     'Home view layout reset.',
        taskViewLayoutMigrated:  'This update reset your home view layout. Drag the elements to arrange them again.',
        taskViewLayoutResetFailed: 'Unable to reset home view layout.',
        uiUpdateFailed:          'UI update failed',

        // Routine notifications
        storageRefreshed:        'Storage refreshed',
        storageRefreshFailed:    'Failed to refresh storage',

        // Menu notifications
        appNotReady:             'App not ready. Please try again.',
        featuresUnavailable:     'Some features are unavailable: {features}. The app will continue with reduced functionality.',
        dataNotAvailable:        'Data not available. Please try again.',
        invalidName:             'Please enter a valid name.',
        nameExists:              'Name already exists. Using "{name}" instead.',
        routineCopied:           '"{original}" was copied as "{copy}"!',
        allTasksUnchecked:       'All tasks unchecked for "{name}"',
        allTasksDeleted:         'All tasks deleted from "{name}"',
        noActiveCycleClear:      'No active routine to clear tasks.',
        noActiveCycleDelete:     'No active routine to delete tasks from.',
        menuLimited:             'Menu may have limited functionality',
        settingsLimited:         'Settings may have limited functionality',
        patternOpacityReset:     'Pattern opacity reset to default',

        // Backup/restore notifications
        backupNoData:            'No data found. Cannot create backup.',
        backupNamePrompt:        'Name your backup',
        backupNamePlaceholder:   'My Backup',
        backupReminderTitle:     'Back up your routines?',
        // { browser, app }: in the iOS, Android and desktop apps there is no
        // browser to speak of (Nov 2026, the user: "reads oddly in an iPhone app").
        backupReminderMessage:   {
            browser: 'Your routines are stored on this device only. A backup keeps them safe if your browser data is cleared.',
            app:     'Your routines are stored on this device only. A backup keeps them safe if the app is deleted or its data is cleared.'
        },
        // iPhone / iPad browser tab without persistent storage (backupReminder.backupReminderMessage).
        // A Home Screen app starts with its own, empty storage — hence "restore it there".
        backupReminderMessageHomeScreen: 'Your routines are stored on this device only, and Safari can clear a website\'s data after seven days of browsing without a visit. A backup keeps them safe. Adding miniCycle to your Home Screen also avoids this; it starts empty there, so restore your backup in it.',
        backupReminderConfirm:   'Backup All Routines',
        backupReminderDismiss:   'Not Now',
        backupCreated:           'Backup created successfully!',
        backupSavedToDocuments:  'Backup saved to Documents/{name}',
        backupRestoreError:      'Error restoring backup - file may be corrupted.',
        backupRestored:          'Backup restored successfully!',
        backupReloading:         'Reloading app to apply changes...',
        backupCorruptData:       'Backup data is corrupt.',
        restoreStorageFailed:    'The restore could not be saved — storage is full. Nothing was changed. Export a backup, free some space, then try again.',
        restorePartialSettings:  'Your routines were restored, but some display settings could not be saved — storage is nearly full. Free some space and restore the file again to bring them back.',
        restorePluginDataSkipped: 'Your routines were restored. Some plugin data in this backup could not be read, so it was left out — plugin data already on this device was kept.',
        factoryResetComplete:    'Factory Reset Complete. Reloading...',
        factoryResetFinishing:   'Finishing the reset...',
        factoryResetCancelled:   'Factory reset cancelled.',
        factoryResetPartial:     'Factory reset finished, but some stored data could not be removed. Close other miniCycle tabs and try again.',
        // Both name the way forward: try again, or tick the confirmation's
        // "Skip the backup" (modal.factoryResetSkipBackup) — Oct 2026 review.
        factoryResetBackupFailed: 'Could not save a backup, so nothing was deleted. Check that downloads are allowed and try again, or tick "Skip the backup" when you confirm.',
        factoryResetBackupCancelled: 'The save window was closed before the backup was saved, so nothing was deleted. Try again and save the file, or tick "Skip the backup" when you confirm.',
        restoreCancelled:        'Restore cancelled.',
        // Restore All Routines (Settings, the Welcome screen) refusing a file.
        // One plain message for every unusable file; "not valid JSON" was
        // developer language. The startup screen bakes the same two strings
        // into its inline script (miniCycle.html) — keep them in sync.
        restoreNotABackup:       'That file isn\'t a miniCycle backup.',
        // A .mcyc routine export picked by mistake — the likeliest mix-up, so
        // it names the feature that does take it: Import, in the main menu.
        restoreRoutineFile:      'That\'s a single routine file, not a backup. Use Import in the menu to add it.',
        preMigrationRestored:    'Restored the copy from before the update.',
        preMigrationRestoreFailed: 'The copy could not be written back. Nothing was changed.',
        preMigrationDeleted:     'The copy from before the update was deleted.',
        preMigrationDownloaded:  'Downloaded the copy from before the update.',
        preMigrationUnreadable:  'The saved copy could not be read.',
        autoBackupUnreadable:    'That automatic backup could not be read. Nothing was changed.',
        autoBackupsListFailed:   'The automatic backups could not be listed.',
        autoBackupsUnavailable:  'Automatic backups are not available on this device.',
        autoBackupFileUnreadable: 'That backup file could not be read. Nothing was changed.',

        // Import/export notifications
        fileTooLarge:            'File too large. Maximum size is 10MB.',
        // Import (one routine) refusing a file — the counterpart of
        // restoreNotABackup / restoreRoutineFile above. Replaced "Invalid file —
        // not valid JSON." and "Invalid file format" (Dec 2026).
        importNotARoutine:       'That file isn\'t a miniCycle routine file.',
        // A whole backup picked for Import: name the control that takes it.
        importBackupFile:        'That\'s a full backup, not a single routine. To restore it, use Restore All Routines in Settings.',
        tcycNotSupported:        'miniCycle does not support .tcyc files.\nPlease save your Task Cycle as .MCYC to import.',
        importOneFileOnly:       'Only one file can be imported at a time.',
        importDropMcyc:          'Please drop a .mcyc or .json file to import.',
        importDropFile:          'Drop .mcyc or .json file to import',
        importReadError:         'Error reading file.',
        importError:             'Error importing routine.',
        importAppNotReady:       'Cannot import - app not ready. Please try again.',
        importNoStorage:         'Not enough storage space to import this routine.',
        exportSuccess:           '"{name}" exported successfully!',
        exportFailed:            'Export failed. Please try again.',
        exportNoData:            'No data found. Cannot export.',
        exportNoActiveCycle:     'No active routine to export.',
        importSuccess:           '"{name}" imported successfully!',
        importTruncated:         '"{name}" imported but exceeded {limit} task limit. {count} task(s) not imported.',
        importNameCollision:     'Name "{original}" already exists. Imported as "{name}".',
        importReplaced:          '"{name}" was replaced by the imported routine. The one before is in Settings → Automatic Backups.',
        importReplaceBackupFailed: 'A backup could not be saved first, so "{name}" was not replaced.',
        importWithRecurring:     '"{name}" imported with {count} recurring {taskWord}!',
        importOfflineReopen:     'Close and reopen the app to see your changes',
        importLoading:           'Loading routines...',

        // Storage (additional)
        storageAccessError:      'Storage access error. Some data may not load.',
        storageFull:             'Storage full — recent changes exist only in memory and will be lost when this tab closes. Export a backup now, then remove unused routines.',

        // State/data notifications
        dataCorrupted:           'Data was corrupted and has been reset. Your previous data could not be recovered.',
        // Storage holds a document from a NEWER app version; this build refuses to
        // adopt or overwrite it. {version} is the stored schemaVersion.
        dataFromNewerVersion:    'Your data was saved by a newer version of miniCycle (data version {version}). Changes are not being saved. Reload to update the app.',
        damagedDataHeld:         'Your saved data was damaged, and storage was too full to keep a copy before repairing it. Changes are not being saved until you save a copy of the damaged data.',
        damagedDataSaved:        'Copy saved. Your changes are being saved again.',
        multiTabConflict:        'Data updated from another tab. Your unsaved changes were overwritten.',
        multiTabOverwritten:     'Another tab saved at the same moment, so your last change was replaced. Make it again if you still need it.',
        dataClearedElsewhere:    'All data was cleared in another tab. Refresh this tab to continue.',
        stateUpdateFailed:       'State update failed',

        // Task system notifications
        taskSystemInitFailed:    'Task system failed to initialize',
        dragDropWarning:         'Drag & drop may not work properly',
        arrowToggleFailed:       'Failed to toggle arrow visibility',

        // Recurring (additional)
        taskSetRecurring:        '{taskTitle} set to recurring ({frequency})',
        recurringInitFailed:     'Recurring feature initialization failed',

        // Reminder notifications
        reminderNotificationTitle: 'miniCycle Reminder',
        reminderTasksToComplete: 'You have tasks to complete:',
        reminderBackgroundBody: 'You have unfinished tasks in your routine',
        reminderEnabledWithSettings: 'Reminder enabled: {settings}',
        // Shown when turning a task's 🔔 on also switched the global "Enable
        // Reminders" on (it was off, so nothing would have fired). Names the
        // schedule that is now really running.
        reminderAutoEnabled:     'Reminders turned on: {settings}',
        // Shown instead of the line above when the task's reminder is turned on
        // while the global "Enable Reminders" switch is still off and could not
        // be switched on for it (state not ready). The schedule
        // must NOT be quoted here: startReminders() returns immediately when
        // customReminders.enabled is false, so nothing would ever fire and
        // naming a frequency promises a notification that cannot arrive.
        reminderSelectedGlobalOff: 'Task reminder selected — turn on Enable Reminders to receive notifications',
        reminderTurnOnReminders: 'Enable Reminders',
        reminderCustomSettings:  'Custom settings',
        reminderEveryFrequency:  'Every {freq} {unit}',
        reminderOpenSettings:    'Reminder Settings',

        // Error notifications
        errorMultipleSuppressed: 'Multiple errors detected. Further error notifications will be suppressed. Check the console for details.',
        errorUnexpected:         'An unexpected error occurred.',
        errorUnexpectedContinue: 'An unexpected error occurred. The app will try to continue.',
        errorStorageQuota:       'Storage quota exceeded. Please export your data and clear some space.',
        errorNetwork:            'Network error. Please check your connection.',
        errorDataCorruption:     'Data corruption detected. Your data may need to be restored from backup.',
        errorPermission:         { browser: 'Permission denied. Please check your browser settings.', app: 'Permission denied. Please check your device settings.' },
        errorCriticalExport:     'Critical error detected. We recommend exporting your data as backup. Go to Settings \u2192 Import/Export.',

        // Storage warnings
        storageTight:            'Storage is getting tight. Export old routines to free up space.',

        // Background image notifications
        compressingImage:        'Compressing {size}MB image...',

        // Migration (additional)

        // Device detection (additional)
        deviceStatusVersion:     'Version: {version}',
        deviceStatusSchema:      'Schema: {schema}',
        deviceStatusLastCheck:   'Last Check: {lastCheck}',
        deviceStatusSlowBoots:   'Slow starts in a row: {count}',
        deviceNeverChecked:      'Never',

        // Milestone/unlock notifications
        milestoneAchieved:       '{count} {cycleWord} completed across all your routines! Keep going!',   // the all-routines total; names no routine
        gameUnlocked:            'Game Unlocked! \'Whack-a-Order\' is now available in the Games menu.',

        // Keyboard shortcut notifications
        keyboardStatsOpened:     'Keyboard shortcut - Stats Panel opened',
        keyboardTaskOpened:      'Keyboard shortcut - Routine View opened',
        keyboardFocusTaskOpened: 'Keyboard shortcut - Task View opened',
        quickToggleTask:         'Quick toggle - Routine View',
        quickToggleStats:        'Quick toggle - Stats Panel',
        quickToggleFocusTask:    'Quick toggle - Task View',

        // Migration notifications

        // Device detection notifications
        reportRequiresSchema:    'Cannot generate report - state data required',
        deviceConfiguredLite:    'Device configured for lite version',
        deviceConfiguredFull:    'Device configured for full version',
        noDevicePreference:      'No device preference stored',
        startingDetectionTest:   'Starting manual device detection test...',
        detectionTestFailed:     'Cannot test - state data required',

        // Recurring panel notifications
        taskLoadFailed:          'Unable to load tasks. Please try again.',
        noRoutineLoaded:         'No routine loaded.',
        allTasksRecurring:       'All {taskWord} are already recurring.',
        taskLoadError:           'Error loading tasks.',

        // History panel notifications
        recreateUnavailable:     'Cannot recreate tasks - addTask not available',
        tasksRecreated:          'Recreated {count} task(s)',

        // Testing panel notifications
        resultsCleared:          'Test results cleared',
        noResultsToExport:       'No test results to export',
        resultsExported:         'Test results exported to downloads',
        noResultsToCopy:         'No test results to copy',
        resultsCopied:           'Test results copied to clipboard',
        copyFailed:              'Failed to copy test results',
        testingPanelClosed:      'Testing panel closed',
        consoleCaptureDisplayed: 'Displayed {count} console messages with enhanced migration logging',
        logsCleared:             'Console logs cleared - ready for new capture',
        migrationErrorsFound:    'Found {count} migration messages including {errorCount} critical errors',
        migrationWarningsFound:  'Found {count} migration messages with {warningCount} warnings',
        migrationNoErrors:       'Found {count} migration messages - no critical errors',
        noBackupsAvailable:      'No backups available',
        backupsFoundCount:       'Found {count} backups',
        noBackupsRestore:        'No backups available to restore',
        selectBackupRestore:     'Found {count} backups - select one to restore',
        backupSystemNotLoaded:   'Backup system not loaded',
        backupCancelled:         'Backup cancelled',
        testBackupCreated:       'Backup created: "{name}"',
        testBackupFailed:        'Failed to create backup',
        testRestoreSuccess:      'Backup restored successfully! Reloading...',
        testRestoreFailed:       'Failed to restore backup',
        backupsCleaned:          'Cleaned {count} old backups',

        // Testing modal UI notifications
        testingModalRepositioned: 'Testing modal repositioned',
        testingModalCentered:     'Testing modal centered',
        noTestResults:            'No test results to display',
        testResultsExpanded:      'Test results opened in expanded view',
        testResultsCopied:        'Results copied to clipboard!',
        testResultsSaved:         'Results saved to downloads',
        selectionCleared:         'Text selection cleared',
        testingPanelNotAvailable: 'Testing panel not available',

        // Testing debug notifications
        debugAutoCaptureEnabled:  'Auto-capture enabled for migrations',
        debugAutoCaptureDisabled: 'Auto-capture disabled',
        debugReportGenerating:    'Generating comprehensive debug report...',
        debugReportGenerated:     'Debug report generated successfully',
        debugBrowserInfo:         { browser: 'Browser info displayed', app: 'Device info displayed' },
        debugSwInfo:              'Service Worker info displayed',
        debugSwTesting:           'Testing service worker update functionality',
        debugSwNotSupported:      'Service Workers not supported',
        debugSwNotFound:          'No Service Worker found',
        debugSwTestComplete:      'Service Worker update test complete',
        debugSwUpdateAvailable:   'Service Worker update available!',
        debugSwUpToDate:          'Service Worker is up to date',
        debugSwCheckFailed:       'Service Worker update check failed',
        debugSwAccessError:       'Service Worker access error',

        // Testing diagnostics notifications
        diagHealthCheck:          'Running full diagnostic health check',
        diagNoAppState:           'AppState not available',
        diagNoData:               'No data available',
        diagHealthCheckDone:      'Health check completed successfully!',
        diagIntegrityCheck:       'Checking data integrity...',
        diagIntegrityPassed:      'Data integrity check passed!',
        diagSchemaValidating:     'Validating schema versions...',
        diagSchemaValid:          'All tasks using current schema v2',
        diagMigrationDryRunOk:    'Migration dry run passed every check',
        diagMigrationDryRunProblems: 'Migration dry run found {count} problem(s)',
        diagMigrationDryRunFailed: 'Migration dry run threw - see the results',
        diagRoutineKeysOk:        'Routine keys displayed - every routine is keyed by its id',
        diagRoutineKeysMismatch:  '{count} routine(s) not keyed by id - repaired on the next launch',
        diagAppInfo:              'App information displayed',
        diagPerfInfo:             'Performance info displayed',
        diagBootTiming:           'Boot timing displayed',

        // Testing analysis notifications
        analysisRunning:          'Running full data analysis...',
        analysisComplete:         'Summary ready: {routineCount} routines, {taskCount} tasks',
        analysisRepairing:        'Attempting to repair data issues...',
        analysisNoRepairs:        'No repairs needed',
        analysisRepairCancelled:  'Repair cancelled — nothing was changed',
        analysisBackupFailed:     'Could not save a backup — repair aborted to protect your data',
        debugPackageExported:     'Debug package exported to downloads',

        // Stats panel notifications
        historyNotAvailable:     'History not available',
        clearedTasksNotAvailable:'Cleared tasks not available',
        achievementsNotAvailable:'Achievements not available',

        // Recurring panel notifications (additional)
        panelSetupFailed:        'Panel setup failed - using degraded mode',
        panelOpenFailed:         'Failed to open panel',
        panelUpdateFailed:       'Panel update failed',

        // Share notifications
        shareRoutineSuccess:       'Routine shared!',
        shareRoutineFallback:      'Routine file downloaded!',
        shareRoutineFailed:        'Share failed. Please try again.',
        shareRoutineNoActiveCycle: 'No active routine to share.',
        shareRoutineUnsupportedTitle:   'Sharing not supported',
        shareRoutineUnsupportedMessage: {
            browser: 'This browser does not support sharing files directly. Would you like to download your routine as an .mcyc file instead? You can then share it manually.',
            app:     'This device does not support sharing files directly. Would you like to download your routine as an .mcyc file instead? You can then share it manually.'
        },
        shareAppSuccess:           'App link shared!',
        shareAppCopied:            'App link copied to clipboard!',
        shareAppFailed:            'Share failed. Please try again.',

        // Due date notifications
        dueDateUpdated:          'Due date set for "{name}"',
        dueDateCleared:          'Due date cleared for "{name}"',
        dueDateOverdue:          'Overdue Tasks:',
        dueDateDueSoon:          'Task "{name}" is due soon!',
        dueDateUnnamed:          'Unnamed task',
        // System notification posted at DUE_DATE_NOTIFY_HOUR on a due day
        // (dueDates.js syncDueDateNotifications); one per day, listing the tasks.
        dueDateNotificationTitle: { one: '1 task due today', other: '{count} tasks due today' },
        // Same notification for a slot whose tasks all have a due time: it
        // fires at that time, so "today" would undersell it.
        dueDateNotificationTitleTimed: { one: '1 task due now', other: '{count} tasks due now' },
        dueDateNotificationLine:  '~ {name}',

        // Routine management notifications
        noRoutineSelected:       'No routine selected for deletion.',
        sampleLoadFailed:        'Failed to load sample routine. Creating a basic routine instead.',
        creationCancelled:       'Creation canceled.',
        reminderLimited:         'Reminder system initialized with limited functionality',

        // Pull-to-refresh notifications
        refreshFailed:           'Refresh failed',
        updateAvailableReload:   'App update available! Reload to update.',
        // Same "which version am I moving to" answer the boot overlay and the
        // pre-boot updating screen give. Used when the waiting service worker
        // reports its version; the plain string above is the fallback for when
        // it cannot be asked (no message channel, timeout, identical versions).
        updateAvailableFromTo:   'Update available: version {from} → {to}. Reload to update.',
        // Check for Updates (utils/updateCheck.js)
        checkingUpdates:         'Checking for updates…',
        updateUpToDate:          'You are on the latest version ({version}).',
        updateAvailableStore:    'Version {to} is available (you have {from}). Get it from {store}.',
        updateCheckFailed:       'Could not check for updates right now. You are on version {version}.',
        refreshed:               'Refreshed',

        // Undo/redo notifications
        undoFailed:              'Undo failed — state restored',
        redoFailed:              'Redo failed — state restored',
        undoHistoryUnavailableCycle: 'Undo history unavailable for this routine',
        undoHistoryUnavailable:  'Undo history unavailable',

        // Reminder notifications
        // Reminders and due-date notices are separate switches in one window,
        // and a new user may know only one of them: each notice says what it
        // turned on, which button it put on the tasks, and that the other
        // does not depend on it (Dec 2026).
        reminderEnabled:         'Reminders on. Turn on the bell button on each {taskOne} you want reminded about.',
        testsAllPassed:          'All {count} tests passed!',
        testsModulesFailed:      '{count} module(s) have failures',
        testsModulesTimedOut:    '{count} module(s) timed out (incomplete) — re-run',
        testsBackgrounded:       'Run was backgrounded — re-run with the tab focused',
        testsRequireNetwork:     'Tests require a network connection — test files are always fetched fresh. Reconnect and try again.',
        reminderDisabled:        'Reminders off. Due dates and their notices are not affected.',
        dueDateNoticesOnButtonAdded: 'Due-date notices on. Your {taskWord} now have a due-date button: give one a date, and miniCycle tells you when it is due soon or overdue. No reminder needed.',
        dueDateNoticesOn:        'Due-date notices on: miniCycle tells you when a {taskOne} with a due date is due soon or overdue. No reminder needed.',
        dueDateNoticesOff:       'Due-date notices off. Your due dates and the due-date button stay.',
        taskReminderDisabled:    'Reminder disabled for task.',

        // Recurring settings notifications
        recurringApplied:        'Recurring settings applied!',
        recurringApplyFailed:    'Failed to apply settings. Please try again.',

        // Routine management (additional)
        samplePreloaded:         'A sample routine has been preloaded to help you get started!',
        sampleLoaded:            'Loaded "{name}" sample routine',
        checkmarkStyleChanged:   'Checkmark style updated',
        welcomeSampleLoaded:     'Welcome to miniCycle! A sample routine has been loaded to get you started',
        startBlankRoutine:       'Create New Routine',
        failedToCreateCycle:     'Failed to create routine. Please refresh.',
        selectToRename:          'Please select a routine to rename.',
        invalidCycleSelection:   'Invalid routine selection.',
        selectToDuplicate:       'Please select a routine to duplicate.',
        selectFirst:             'Please select a routine first.',
        failedToSwitch:          'Failed to switch routine. Please try again.',

        // Auto-uncheck daily (per-routine soft reset — does NOT complete a cycle)
        autoUncheckEnabled:      '"{name}" auto-unchecks daily at {time}. (Won’t complete a cycle.)',
        autoUncheckDisabled:     'Auto-uncheck turned off for "{name}"',
        autoUncheckTimeUpdated:  '"{name}" auto-uncheck time updated to {time}',
        autoUncheckPending:      '"{name}" was auto-unchecked at {time}',
    },

    // ========================================================================
    // 10. CONFIRMATION MODALS
    // ========================================================================

    modal: {
        repairDataTitle:    'Remove Test Data?',
        repairDataMessage:  'This will permanently remove {count} routine(s):\n\n{names}\n\nA backup is saved first, so this can be undone from Settings → Restore.',
        repairDataConfirm:  'Remove',
        resetTasksTitle:    'Complete Cycle with Due Dates',
        resetTasksMessage:  'Completing all tasks will reset them to incomplete status.\n\nAll assigned due dates will be cleared.\n\nProceed?',
        resetTasksConfirm:  'Complete Cycle',
        // Settings → Behavior → "Ask before completing with unchecked tasks".
        // A count rather than a sentence about it: "{count} of {total}" reads
        // correctly for one task or many, and in every theme's words.
        uncheckedCycleTitle:      'Not Everything Is Checked',
        uncheckedCycleMessage:    'Still unchecked: {count} of {total}.\n\nComplete this {cycleOne} anyway?',
        uncheckedCycleMessageDue: 'Still unchecked: {count} of {total}.\n\nAll assigned due dates will be cleared.\n\nComplete this {cycleOne} anyway?',
        // The same messages when the reset will REMOVE tasks set to Clear on
        // Reset (themeWords.cycleCompletionMessage): that line comes first.
        cycleRemovesTasks:        { one: '{count} {taskOne} marked {clearOption} will be removed.', other: '{count} {taskWord} marked {clearOption} will be removed.' },
        resetTasksMessageRemoves: '{removal}\n\nThe rest will reset to incomplete, and all assigned due dates will be cleared.\n\nProceed?',
        uncheckedCycleMessageRemoves:    'Still unchecked: {count} of {total}.\n\n{removal}\n\nComplete this {cycleOne} anyway?',
        uncheckedCycleMessageDueRemoves: 'Still unchecked: {count} of {total}.\n\n{removal}\n\nAll assigned due dates will be cleared.\n\nComplete this {cycleOne} anyway?',
        resetProgressTitle: 'Reset Routine Progress',
        resetProgressConfirm: 'Reset',
        clearHistoryTitle:  'Clear History',
        clearHistoryConfirm: 'Clear',
        removeRecurringTitle: 'Remove Recurring Task',
        removeRecurringConfirm: 'Remove',
        liteVersionTitle:   'Switch to Lite Version',
        liteOfferTitle:     'This device seems slow',
        liteOfferMessage:   'miniCycle took about {seconds} seconds to open on this device. The Lite version is lighter and opens faster on older devices.\n\nLite keeps its own separate list: nothing here moves over, and nothing here is lost. You can come back any time from the Lite menu → Try Full Version.',
        liteOfferKeepFull:  'Keep Full Version',
        liteVersionConfirm: 'Try Lite Version',
        // Start-up screen for saved data that could not be read at all (appInit).
        corruptionTitle:        'Your saved data could not be read',
        corruptionMessage:      'miniCycle found your saved data damaged and could not repair it. You can start fresh or load the sample routine.',
        corruptionCopyKept:     'A copy of the damaged data has been kept on this device, so starting over does not lose it. You can also download it.',
        corruptionDownloadFirst: 'There was no room on this device to keep a copy of the damaged data. Download it first — starting over replaces it.',
        corruptionPreview:      'Starts with: {preview}',
        corruptionStartFresh:   'Start Fresh',
        corruptionLoadSample:   'Load Sample Routine',
        corruptionDownload:     'Download the Damaged Data',
        newerDataTitle:     'Saved by a Newer Version',
        newerDataMessage:   'Your routines were saved by a newer version of miniCycle (data version {version}), which this version of the app cannot read yet.\n\nNothing has been changed. Reload to update the app and pick up where you left off.',
        liteVersionCancel:  'Stay Here',
        resetAchievementsTitle:   'Reset Achievement Progress',
        resetAchievementsMessage: 'This will reset all achievement badges and global progress to 0. Your individual routine stats and history will NOT be affected. Are you sure?',
        resetAchievementsConfirm: 'Reset Achievements',
        clearUndoHistoryTitle:   'Clear Undo History?',
        clearUndoHistoryMessage: 'This will permanently clear all undo and redo history for every routine. You won\'t be able to undo recent changes.',
        clearUndoHistoryConfirm: 'Clear History',
        resetTaskViewLayoutTitle:   'Reset Home View Layout?',
        resetTaskViewLayoutMessage: 'All your customized element positions on the home view will be cleared. Elements will return to their default places.',
        resetTaskViewLayoutConfirm: 'Reset Layout',
        duplicateRoutine:         'Duplicate Routine',
        duplicateMessage:         'Enter a new name for your copy of "{name}":',
        duplicatePlaceholder:     'e.g., My Custom Routine',
        saveCopy:                 'Save Copy',
        deleteAllTasks:           'Delete All Tasks',
        deleteAllMessage:         'Are you sure you want to delete all tasks in "{name}"?',
        restoreBackupTitle:       'Restore Backup',
        restoreBackupMessage:     'This will replace all your current routines, settings, and progress with the backup data. A safety backup will be saved first.',
        // Added to a restore question when the backup holds plugin data: one
        // {list} entry per plugin, each built from a restorePlugin* label below.
        restorePluginsFound:      'Plugins in this backup: {list}.',
        restorePluginRestores:    '{name} (will be restored)',
        restorePluginNotAdded:    '{name} (data kept; add the plugin to use it)',
        restorePluginNewer:       '{name} (data kept, but it needs a newer miniCycle)',
        restorePluginUnknown:     '{name} (data kept; not available in this version)',
        restorePluginUnreadable:  '{name} (cannot be read and will be left out)',
        restoreBackupConfirm:     'Restore',
        preMigrationRestoreTitle:   'Restore the copy from before the update',
        preMigrationRestoreMessage: 'Your current routines, settings and progress will be replaced by the copy saved on {date}. Anything changed since then will be lost. A safety backup is saved first.',
        preMigrationRestoreConfirm: 'Restore',
        preMigrationDeleteTitle:    'Delete the copy from before the update',
        preMigrationDeleteMessage:  'This removes the copy saved on {date}. You will not be able to go back to it.',
        preMigrationDeleteConfirm:  'Delete',
        autoBackupRestoreTitle:     'Restore an automatic backup',
        autoBackupRestoreMessage:   'Your current routines, settings and progress will be replaced by the automatic backup miniCycle saved on {date}. Anything changed since then will be lost. A safety copy is saved first.',
        autoBackupFileRestoreTitle:   'Restore a backup file',
        autoBackupFileRestoreMessage: 'Your current routines, settings and progress will be replaced by the backup file miniCycle saved on {date} in {folder}. Anything changed since then will be lost. A safety copy is saved first.',
        restoreNoSafetyBackupTitle:   'No Safety Backup',
        restoreNoSafetyBackupMessage: 'A safety backup of your current data could not be created. If you restore now, your current routines will be replaced with no way to get them back. Restore anyway?',
        restoreNoSafetyBackupConfirm: 'Restore Anyway',
        factoryResetTitle:        'Factory Reset',
        factoryResetMessage:      'This will DELETE ALL data, settings, and progress. A backup file will be saved first. Are you sure?',
        // Shown instead when a plugin has saved data on this device (backupRestoreManager.buildFactoryResetMessage).
        factoryResetMessageWithPlugins: 'This will DELETE ALL data, settings, and progress, including everything your plugins have saved. A backup file will be saved first. Are you sure?',
        factoryResetConfirm:      'Delete Everything',
        factoryResetSkipBackup:   'Skip the backup. I understand my data cannot be recovered.',
        // Shown only when miniCycle Lite has data on this device; ticked by
        // default. Unticked, Lite's own list and progress outlive the reset.
        factoryResetDeleteLite:   'Also delete miniCycle Lite data on this device',
        resetProgressMessage:     'This will reset this routine\'s cycle count and cleared tasks count to 0. History and cleared task entries will NOT be deleted. Global achievement progress will NOT be affected.',
        clearHistoryMessage:      'Are you sure you want to clear all history for this routine?',
        removeRecurringMessage:   'Are you sure you want to remove "{name}" from recurring tasks?',
        removeRecurringRestoreTask: 'Put the task back in the list as a normal task',
        savePresetTitle:          'Save Preset',
        savePresetMessage:        'Enter a name for this color preset:',
        savePresetPlaceholder:    'My Custom Theme',
        deletePresetTitle:        'Delete Preset',
        confirmDeletePreset:      'Are you sure you want to delete "{name}"?',
        exportPresetTitle:        'Export Preset',
        exportPresetMessage:      'Copy this code to share your preset:',
        importPresetTitle:        'Import Color Preset',
        importPresetMessage:      'Paste a color preset code shared by another user or exported from your saved presets:',
        importPresetPlaceholder:  'Paste preset code here...',
        createRoutineTitle:       'Create a Routine',
        createRoutineMessage:     'Enter a name to get started:',
        createRoutinePlaceholder: 'e.g., Morning Routine',
        firstRoutineName:         'My First Routine',
        // Filled in (and selected) every time a routine is created, so Create
        // works straight away; " (2)" is added when the name is taken.
        newRoutineName:           'New Routine',
        newRoutineTitle:          'Create New Routine',
        // The mode radios under the name (shown once the user has a routine;
        // a first routine is always Auto Cycle). Named for screen readers only.
        newRoutineModeLegend:     'Mode',
        // The palette button for the new routine's theme (once one is
        // unlocked): names the theme chosen, Classic until another is picked.
        newRoutineThemeButton:    'Theme: {name}',
        newRoutineMessage:        'What would you like to name it?',
        newRoutinePlaceholder:    'e.g., Daily Routine',
        liteVersionMessage:       'Try the Lite version? It works great on older devices and slower connections.',
        importModeTitle:          'Import Routine',
        importModeMessage:        '"{name}" — {taskCount} tasks',
        importAsTemplate:         'Use as Template',
        importAsTemplateDesc:     'Start fresh — all progress reset',
        importWithProgress:       'Import with Progress',
        importWithProgressDesc:   'Keep cycle count, completed tasks, and due dates',
        // An import named like a routine the user has (cycleImportManager): keep
        // both, as before (the import gets a numbered name), or replace that one.
        importSameNameTitle:      'Routine already exists',
        importSameNameMessage:    'You already have a routine named "{name}".',
        importKeepBoth:           'Keep both',
        importKeepBothDesc:       'Import it as "{name}"',
        importReplace:            'Replace "{name}"',
        importReplaceDesc:        'Its tasks, progress and history are replaced by the file\'s',
        importReplaceConfirmTitle: 'Replace "{name}"?',
        importReplaceConfirmMessage: 'Its tasks, cycle count and history are replaced by the file\'s. Your routines as they are now are saved first, in Settings → Data Management → Automatic Backups.',
        importReplaceConfirm:     'Replace',
        // The name of the backup taken just before (Settings → Automatic Backups).
        importReplaceBackupName:  'Before replacing "{name}"',
        // Share-side mirror of the import pair (C-06 follow-up): the SENDER
        // chooses what leaves the device.
        shareModeTitle:           'Share Routine',
        shareModeMessage:         'How do you want to share "{name}"?',
        shareRoutineOnly:         'Routine Only',
        shareRoutineOnlyDesc:     'Tasks and settings — no history or cleared-task records. Best for sharing with others.',
        shareWithHistory:         'Include Full History',
        shareWithHistoryDesc:     'Also sends this routine\'s cycle history and cleared-task records from your device',
        orStartFromSample:        'or start from a sample',
        chooseSample:             'Choose a Sample',
        autoUncheckTimeTitle:     'Auto-uncheck time for "{name}"',
        autoUncheckTimeMessage:   'All tasks will uncheck at this time daily.'
    },

    // ========================================================================
    // 11. EMPTY STATES
    // ========================================================================

    banner: {
        autoUncheckDaily:        'All tasks auto-uncheck daily at {time}',
        autoUncheckDailyAria:    { touch: 'Auto-uncheck enabled. Tap to change time.', pointer: 'Auto-uncheck enabled. Click to change time.' }
    },

    empty: {
        // Says what is empty (the routine), not what is missing (tasks) — this
        // is a routine manager, and the headline is the first place that reads
        // as one. Carries no task noun, so vocab themes need no override.
        noTasks:              'Your routine is empty',
        // The one-line "what is this app" under the headline. Deliberately
        // carries NO task/habit noun: it reads true under every vocab theme, so
        // themes.js does not override it and the four hints below stay purely
        // about the affordance instead of repeating this sentence four times.
        routinePitch:         'Build your routine once — then run it as many times as you like.',
        // Four hints, one per (view × input-bar) state. The *Visible variants run
        // when the input bar is already on screen — pointing at the + button or
        // the ⋯ menu there would tell the user to HIDE the very bar they need.
        noTasksHint:          'Press the + button to open the task bar and add your first task',
        noTasksHintVisible:   'Type your first task in the bar above and press Add',
        noTasksHintFocus:     { touch: 'Open the {menuIcon} menu at the top and tap {showHide} to show the task bar', pointer: 'Open the {menuIcon} menu at the top and click {showHide} to show the task bar' },
        noTasksHintFocusVisible: 'Type your first task in the bar above and press Add',
        // The focus TASK panel only. The input bar lives inside #task-view (the
        // Routine panel), so on the Task panel it is slid off-screen with its
        // container — measured: elementFromPoint at the bar's own rect returns
        // nothing there. Telling someone to toggle the bar from here opens it on
        // a panel they are not looking at, so this points at the panel that owns
        // it instead. Building belongs on Routine; Task is the run surface.
        noTasksHintSwipe:     { touch: 'Swipe to Routine to add your first task', pointer: 'Open Routine to add your first task' },
        // Shown once, right after a brand-new user picks "Create My First Routine"
        // and names an empty routine — friendlier than the generic hint above.
        // That flow reveals the input bar (appInit sets showTaskInput), so the
        // Visible variant is the one a first-run user actually sees.
        firstStepHint:        'Add the first step of your routine — press the + button to begin',
        firstStepHintVisible: 'Add the first step of your routine — type it in the bar above to begin',
        createFirst:          'Create your first routine',
        orTrySample:          'or try a sample',
        noRecurringTasks:     'Add {aTask} from this routine to make it recurring',
        noRecurringSettings:  'No recurring settings configured',
        noTasksPreview:       'No tasks found.',
        noRoutineTasks:       'No tasks in this routine. Add tasks first!',
        noSavedPresets:       'No saved presets yet',
        loadingTasks:         'Loading tasks...',
        noRecentActions:      'No recent actions',
        noFrequentActions:    'No frequent actions yet',
        recurringScheduled:   '{count} {taskWord} set to recurring',
        recurringScheduledOne: '1 {taskOne} set to recurring',
        viewRecurring:        'View recurring settings',
        // In the list while a search or filter hides every row (Dec 2026):
        // until then the list was just blank and read as an empty routine.
        // {query} is the user's own text: set with textContent, never innerHTML.
        searchNoMatch:        'No {taskWord} match \u201C{query}\u201D',
        filterNoMatch:        'No {taskWord} match this filter',
        // Every match is checked off and in the Completed list below.
        searchOnlyCompleted:  'Only completed {taskWord} match \u2014 see Completed below',
        // The message's button: a search clears its text and the filter with
        // it; a filter alone goes back to All.
        searchNoMatchClear:   'Clear search',
        filterNoMatchClear:   'Show all {taskWord}'
    },

    // ========================================================================
    // 12. RECURRING PANEL
    // ========================================================================

    recurring: {
        title:                'Recurring {tasks}',
        checkAll:             'Check All',
        uncheckAll:           'Uncheck All',
        addToRecurring:       'Add {taskTitle} to Recurring',
        addToRecurringShort:  'Add to Recurring',
        changeSettings:       'Change Recurring Settings',
        // The quiet line that opens / closes the secondary options (Dec 2026:
        // was a "Show / Hide Advanced Options" button; the chevron is CSS).
        showAdvanced:         'More options',
        hideAdvanced:         'Fewer options',
        // Monthly's one choice (was two checkboxes), and what an empty pick means.
        monthlyRepeatOn:      'Repeat on',
        monthlyOnDays:        'Day(s) of the month',
        monthlyOnPattern:     'A weekday pattern, like the 2nd Tuesday',
        hintNoWeekday:        'Pick no day to repeat every week from today.',
        hintNoWeekdayBiweekly: 'Pick no day to repeat every two weeks from today.',
        hintNoMonthDay:       'Pick no day to repeat on the same date each month.',
        hintNoMonth:          'Pick no month to repeat once a year from today.',
        specificDates:        'Specific date(s)',
        specificTime:         'Choose specific time',
        indefinitely:         'Recur indefinitely',
        specificCount:        'Specific number of times',
        occurrences:          'Number of occurrences:',
        untilDate:            'Until specific date',
        endDate:              'End date:',
        repeat:               'Repeat:',
        setAsDefault:         'Set these recurring settings as default',
        // Under More options (Dec 2026, the owner's wording): a task still in the list when
        // its next time comes is unchecked (recurringSettings.uncheckWhenDue, on
        // unless turned off; Set as Default carries it to new recurring tasks).
        uncheckWhenDue:       'Uncheck recurring {taskWord} still in the list when due',
        removeFromRecurring:  'Remove from Recurring',
        pauseRecurring:       'Pause recurring',
        resumeRecurring:      'Resume recurring',
        pausedBadge:          'Paused',
        pausedSummary:        'Paused — will not recur until resumed',
        // Pinned to the list (Clear on Reset / Marked for Clearing switched off)
        // without a pause of the user's own: the pin holds it, so the panel says
        // so and the resume control is inactive (getRecurringPauseState).
        pausedPinnedBadge:    'Paused · pinned',
        // {clearOption}: the control that unpins it, named as the task's buttons
        // name it in this mode (themeWords.clearOptionName). "Unpin it" until Dec
        // 2026: a reviewer had to work out that unpinning meant Clear on Reset.
        pausedPinnedSummary:  'Paused while pinned to your list — turn {clearOption} back on to resume',
        unpinToResume:        'Pinned to your list — turn {clearOption} back on to resume',
        selectTask:           'Select {name} to make recurring',
        markTaskTemporarily:  'Mark this {taskOne} temporarily',
        firstSpecificDate:    'First specific date',
        specificDate:         'Specific date {index}',
        removeDate:           'Remove this date',
        addTasksToRecurring:  'Add {count} {tasks} to Recurring',
        selectAll:            'Select All',
        deselectAll:          'Deselect All',
        panelHint:            { touch: 'Tap a recurring {taskOne} to see its schedule or change settings', pointer: 'Click a recurring {taskOne} to see its schedule or change settings' },
        settingsTitle:        'Recurring Settings',
        specificTimeOfDay:    'Choose specific time of day',
        specificMinute:       'Choose specific minute of each hour',
        use24HourFormat:      'Check box to use 24-hour format',
        placeholderHours:     'Hours',
        placeholderMinutes:   'Minutes',
        placeholderMinute:    'Minute',
        ariaHour:             'Hour',
        ariaMinute:           'Minute',
        ariaAmPm:             'AM or PM',
        ariaTaskList:         'List of recurring {taskWord}',
        ariaAvailableTasks:   'Available {taskWord} to make recurring',
        ariaDurationType:     'Duration type',
        ariaSelectDays:       'Select days',
        ariaWeek1Days:        'Week 1 days',
        ariaWeek2Days:        'Week 2 days',
        ariaSelectDaysOfMonth: 'Select days of the month',
        ariaSpecificDaysOfMonth: 'Specific days of selected month',
        ariaYearlyOptions:    'Yearly recurrence options',
        ariaYearlyMonthOptions: 'Yearly month options',
        ariaMonthForDays:     'Month to assign specific days to',
        ariaTimeOfDay:        'Time of day',
        ariaUse24HourFormat:  'Use 24-hour time format',
        emptyState:           'No recurring {taskWord} yet.',
        searchPlaceholder:    'Search recurring {taskWord}',
        searchAriaLabel:      'Search recurring {taskWord}',
        noMatches:            'No recurring {taskWord} match \u201C{query}\u201D',
        searchResults:        '{count} of {total} recurring {taskWord} match',
        searchResultsOne:     '1 of {total} recurring {taskWord} matches',
        searchCleared:        'Showing all {total} recurring {taskWord}',
        addTaskTitle:         'Add {aTask} from this routine to make it recurring',
        selectTasksHeader:    'Select {taskWord} to make recurring:',
        noAvailableTasks:     'All {taskWord} are already recurring, or no {taskWord} exist in this routine.',
        specificDatesDesc:    'Allows you to pick specific calendar dates for the {taskOne} to recur.',
        addAnotherDate:       'Add Another Date',
        am:                   'AM',
        pm:                   'PM',
        chooseSpecificDaysOfWeek: 'Choose specific day(s) of the week',
        selectDays:           'Select days:',
        week1:                'Week 1:',
        week2:                'Week 2:',
        chooseSpecificDaysOfMonth: 'Choose specific day(s) of the month',
        selectDays1to31:      'Select days (1-31):',
        lastDayOfMonth:       'Last day of month',
        useWeekOfMonthPattern: 'Use week of month pattern',
        selectPattern:        'Select pattern:',
        ordinal1st:           '1st',
        ordinal2nd:           '2nd',
        ordinal3rd:           '3rd',
        ordinal4th:           '4th',
        ordinalLast:          'Last',
        daySun:               'Sun',
        dayMon:               'Mon',
        dayTue:               'Tue',
        dayWed:               'Wed',
        dayThu:               'Thu',
        dayFri:               'Fri',
        daySat:               'Sat',
        daySunday:            'Sunday',
        dayMonday:            'Monday',
        dayTuesday:           'Tuesday',
        dayWednesday:         'Wednesday',
        dayThursday:          'Thursday',
        dayFriday:            'Friday',
        daySaturday:          'Saturday',
        chooseSpecificMonths: 'Choose specific month(s)',
        selectMonths:         'Select months:',
        monthJanuary:         'January',
        monthFebruary:        'February',
        monthMarch:           'March',
        monthApril:           'April',
        monthMay:             'May',
        monthJune:            'June',
        monthJuly:            'July',
        monthAugust:          'August',
        monthSeptember:       'September',
        monthOctober:         'October',
        monthNovember:        'November',
        monthDecember:        'December',
        ariaDay:              'Day {day}',
        applyDaysToAllMonths: 'Apply selected days to all selected months',
        applyDaysToAllMonthsDesc: 'When checked, all selected days will apply to every selected month.',
        selectMonthForDays:   'Select which month to choose days for:',
        selectDaysForMonth:   'Select days for {month}:',
        selectDaysForAllMonths: 'Select days for all selected months:',
        patternIndefinitely:  'Indefinitely',
        patternLimited:       'Limited',
        summarySpecificDates: 'Specific dates: {dates}',
        summaryRepeats:       'Repeats {freq}',
        summaryIndefinitely:  'indefinitely',
        summaryForCount:      'for {count} {timeWord}',
        summaryUntil:         'until {date}',
        summaryAtTime:        'at {time}',
        summaryAtMinute:      'at the :{minute} minute',
        summaryOnDays:        'on {days}',
        summaryWeekN:         'Week {week}: {days}',
        summaryWeekThis:      'Week {week} (this week): {days}',
        summaryNoDays:        'no days',
        summaryOnOrdinalDay:  'on {ordinal} {day}',
        summaryDayCount:      { one: 'day', other: 'days' },
        summaryTimeCount:     { one: 'time', other: 'times' },
        summaryLastDay:       'last day',
        summaryAnd:           'and',
        summaryInMonths:      'in {months}',
        summaryOnDayNumbers:  'on {dayLabel} {days}',

        // Next occurrence display (formatNextOccurrence)
        nextNone:             'No upcoming occurrences',
        nextOverdue:          'Overdue',
        nextUnderMinute:      'Appears in less than 1 minute',
        nextMinutes:          'Appears in {count} {unit}',
        nextHours:            'Appears in {count} {unit}',
        nextMinuteUnit:       { one: 'minute', other: 'minutes' },
        nextHourUnit:         { one: 'hour', other: 'hours' },
        nextTomorrow:         'Next: Tomorrow at {time}',
        nextWeekday:          'Next: {weekday} at {time}',
        nextDate:             'Next: {date} at {time}'
    },

    // ========================================================================
    // 13. FREQUENCY LABELS
    // ========================================================================

    freq: {
        frequency: 'Frequency',
        repeatAria: 'Repeat: {frequency}',   // the recurring panel's Repeat dropdown button (accessible name)
        hourly:   'Hourly',
        daily:    'Daily',
        weekly:   'Weekly',
        biweekly: 'Biweekly',
        monthly:  'Monthly',
        yearly:   'Yearly',
        specificDates: 'On specific dates'   // the Repeat list's last choice (Dec 2026)
    },

    // ========================================================================
    // 14. MENU SECTIONS
    // ========================================================================

    // ========================================================================
    // TIP ARCHIVE
    // Chrome only. The TIPS THEMSELVES live in modules/labels/loading-tips.json
    // and are deliberately NOT here: the pre-boot rotator in miniCycle.html runs
    // before the label system exists, so the JSON is the one place both readers
    // can reach. Two copies is exactly the drift validate:labels cannot see.
    // ========================================================================

    // ========================================================================
    // WELCOME SCREEN  (code name: titleScreen)
    // The identifier is `titleScreen` because `welcome` is already the
    // codebase's word for first-run onboarding (20 FIRST_RUN_WELCOME_* classes,
    // first-run-welcome.css, onboardingCarousel). The user-facing name is
    // "Welcome Screen": to a user this is the branded screen they met on day one
    // and can return to. See docs/archive/WELCOME_SCREEN_PLAN.md.
    // ========================================================================

    titleScreen: {
        name:            'Welcome Screen',
        menuItem:        'Welcome Screen',
        menuItemTitle:   'Return to the Welcome Screen',
        wordmark:        'miniCycle',
        descriptor:      'Routine Checklist Manager',
        createRoutine:   'Create a new routine',
        openRoutine:     'Switch routine',
        restoreBackup:   'Restore from a backup file',
        // Replays the onboarding of the current view (Focus View banner or Home
        // View modal) for a returning user.
        // Same idea as the first-run screen's "Show How Cycles Work", but it
        // changes nothing: no routine is created, no setting written.
        howCyclesWork:   'How cycles work',
        userManual:      'User Manual',
        // Footer-style credit line, mirroring #copyright in miniCycle.html.
        // Year is computed, not baked, so it cannot go stale.
        copyright:       '\u00A9 {year}',
        company:         'sparkinCreations',
        companyTitle:    'Visit the sparkinCreations website',
        product:         'miniCycle',
        productTitle:    'Open the miniCycle product page',
        privacy:         'Privacy',
        terms:           'Terms',
        accessibility:   'Accessibility',
        security:        'Security',
        // Vocabulary-NEUTRAL: 'noun.routine' is lens-sensitive
        // (defaultLabels.js LENS_SENSITIVE_KEYS), so "Back to your routine" would
        // read differently under each of the 5 vocab themes.
        close:           'Close',
        closeAria:       'Close the Welcome Screen',
        openAria:        'Open the Welcome Screen',
        // Same line as the first-run screen (firstRun.headline, baked in miniCycle.html).
        headline:        'Complete. Cycle. Repeat.',
        tagline:         'Reusable checklists that reset on completion.',
        tipHeader:       'Tip',
        tipAria:         'Open all tips',
        legalAria:       'Legal pages',
        actionFailed:    'That option is unavailable right now.',
    },

    tipArchive: {
        menuItem:         'Tips',
        menuItemTitle:    'Browse every loading tip',
        title:            'Tips',
        prev:             'Previous tip',
        next:             'Next tip',
        pause:            'Pause',
        play:             'Play',
        pauseAria:        'Pause the tip rotation',
        playAria:         'Resume the tip rotation',
        position:         '{current} of {total}',
        firstRunHeading:  'Getting started',
        inAppHeading:     'Using the app',
        close:            'Close',
        loadFailed:       'Could not load the tips.',
    },

    menu: {
        // Static buttons in miniCycle.html (data-label-*-key; themeManager's label sweep)
        openTitle: 'Open menu',
        routineActionsAria: 'Toggle Routine Actions section',
        routineActionsTitle: 'Create, open, import, export, and share routines',
        taskActionsAria: 'Toggle Task Actions section',
        taskActionsTitle: 'Manage tasks, reminders, recurring schedules, and task options',
        rewardsAria: 'Toggle Rewards section',
        rewardsTitle: 'Unlock themes and mini-games as you complete cycles',
        helpAria: 'Toggle Help section',
        helpTitle: 'User manual, feedback, updates, and sharing',
        legalInfo: 'Legal & Info',
        legalAria: 'Toggle Legal section',
        legalTitle: 'Privacy policy, terms of service, accessibility, and security',
        settingsAria: 'Toggle Settings section',
        settingsTitle: 'Customize colors, accessibility, and app preferences',
        autoUncheckTimeTitle: 'Change auto-uncheck time',
        themesTitle: 'Open Themes Panel',
        userManualTitle: 'Open the user manual',
        liteVersion: 'Lite Version',
        liteVersionTitle: 'Switch to the lightweight version',
        checkUpdatesTitle: 'Check for app updates',
        personalizationTitle: 'Customize task list colors',
        settingsOpenTitle: 'Open settings',
        enterFocusViewAria: 'Enter Focus View',
        routineActions:          'Routine Actions',
        taskActions:             'Task Actions & Features',
        rewardsExtras:           'Rewards & Extras',
        helpSupport:             'Help & Support',
        settingsPersonalization: 'Settings & Personalization',
        reminders:               'Reminders',
        remindersTitle:          'Configure reminders and notifications',
        taskOptions:             'Task Options',
        taskOptionsTitle:        'Add or remove task option buttons',
        recurring:               'Recurring',
        recurringTitle:          'Manage recurring tasks',
        inputBarTitle:           'Open the add-task bar and start typing',
        enterFocusView:          'Focus View',
        enterFocusViewTitle:     'Hide chrome and focus on the task list',
        modeRadioGroupAria:      'Switch routine mode',
        themes:                  'Themes',
        games:                   'Games',
        plugins:                 'Plugins',
        pluginsTitle:            'Add plugins and choose where they show',
        userManual:              'User Manual',
        feedback:                'Feedback',
        personalization:         'Personalization',
        settings:                'Settings',
        aria:                    'Menu',
        close:                   'Close Main Menu',
        autoUncheckDaily:        'Auto-uncheck daily',
        autoUncheckDailyTitle:   'Automatically uncheck all tasks in this routine at a set time each day',
        autoUncheckDailyAt:      'Daily at {time}',
        changeTime:              'Change Time'
    },

    // ========================================================================
    // 15. SETTINGS MODAL
    // ========================================================================

    settings: {
        title:                'Settings',
        pluginLengthAria:     '{name}: {time}. Change',
        display:              'Display',
        showCompleted:        'Show Completed in Dropdown',
        darkMode:             'Dark Mode',
        behavior:             'Behavior',
        plugins:              'Plugins',   // the section with the added plugins' settings; hidden while none is added
        scrollToNew:          'Scroll to New Task',
        scrollToLast:         'Scroll to Last Task on Load',
        dataManagement:       'Data Management',
        backupAll:            'Backup All Routines',
        restoreAll:           'Restore All Routines',
        // The copy AppState kept before a schema migration (Settings → Data Management)
        preMigrationCopyDesc: 'A copy of your data from before the update on {date} is kept on this device.',
        // Automatic backups: the IndexedDB snapshots BackupManager keeps on this
        // device. Every string says they are automatic, not files the user saved.
        autoBackupsShow:        'Show Automatic Backups',
        autoBackupsHide:        'Hide Automatic Backups',
        autoBackupsNote:        'miniCycle saves a snapshot of your data on this device each time you open or leave the app, plus one copy a day, and keeps the newest few here. They are automatic backups, not files you saved, and they go with the app if its storage is cleared. Restoring one replaces your current data; a safety copy is saved first.',
        autoBackupsEmpty:       'No automatic backups yet. One is saved the next time you open the app.',
        autoBackupsListLabel:   'Automatic backups',
        autoBackupKindSession:  'Automatic backup, saved when the app opened',
        autoBackupKindSessionHide: 'Automatic backup, saved when you left the app',
        autoBackupKindManual:   'Safety copy, saved before a restore, reset or replace',
        autoBackupKindAuto:     'Automatic backup, daily',
        autoBackupKindFile:     'Backup file in {folder}',
        autoBackupFileMeta:     '{date} · {size} KB',
        // Persistent-storage line at the top of Data Management (backupRestoreManager.refreshStorageStatus).
        // { browser, app }: the apps keep their data with the app, not a site.
        storageProtected:       {
            browser: 'Storage is protected: your browser has agreed not to clear miniCycle\'s data on its own.',
            app:     'Storage is protected: miniCycle\'s data is not cleared on its own.'
        },
        storageUnprotected:     {
            browser: 'Storage is not protected: your browser may clear miniCycle\'s data if the device runs low on space or the site goes unused. Back up regularly to keep a copy.',
            app:     'Storage is not protected: your device may clear miniCycle\'s data if it runs low on space. Back up regularly to keep a copy.'
        },
        storageUnprotectedHomeScreen: 'Storage is not protected: Safari can clear a website\'s data after seven days of browsing without a visit. Adding miniCycle to your Home Screen avoids that. It starts empty there, so back up here first and restore the file in the Home Screen app.',
        autoBackupsFolderNote:  'A backup file is also written once a day to {folder} on this device. Those files stay even if the app is removed or its storage is cleared, and nothing leaves the device.',
        autoBackupsFolderNoteIos: 'A backup file is also written once a day to {folder}, which you can open in the Files app. Those files stay if the app\'s storage is cleared but are removed with the app, and nothing leaves the device.',
        autoBackupMeta:         '{date} · {count} {routines} · {size} KB',
        autoBackupRestore:      'Restore',
        autoBackupRestoreAria:  'Restore the automatic backup from {date}',
        preMigrationDownload: 'Download the Copy',
        preMigrationRestore:  'Restore the Copy',
        preMigrationDelete:   'Delete the Copy',
        resetOptions:         'Reset Options',
        resetOnboarding:      'Reset Onboarding',
        resetNotifPosition:   'Reset Notification Position',
        resetRecurringDefault: 'Reset Recurring Default',
        resetAchievements:    'Reset Achievements',
        resetTaskViewLayout:  'Reset Home View Layout',
        resetTaskViewLayoutDesc: 'Moves everything you rearranged back to its default place on the home view.',
        advanced:             'Advanced',
        debugMode:            'Debug Mode',
        diagnostics:          'App Diagnostics',
        checkUpdates:         'Check for Updates',
        tryLite:              'Try Lite Version',
        factoryReset:         'Factory Reset',
        accessibility:        'Accessibility',
        reducedMotion:        'Reduced Motion',
        highContrast:         'High Contrast',
        fontSize:             'Font Size',
        fontSizeSmall:        'Small',
        fontSizeDefault:      'Default',
        fontSizeLarge:        'Large',
        fontSizeExtraLarge:   'Extra Large',
        // Which view the routine button (and every other way to open routines)
        // shows. New users get Browse when touch is their main input, the List
        // otherwise (createInitialSchemaData); everyone else keeps the List.
        // Display → Time Format (Dec 2026): how every time in the app is written and typed.
        timeFormat:           'Time Format',
        timeFormatAuto:       'Automatic',
        timeFormat12:         '12-hour',
        timeFormat24:         '24-hour',
        timeFormatDesc:       'How times are shown and typed everywhere in miniCycle. Automatic follows your phone or computer.',
        routineOpenView:      'When you open routines, show',
        routineOpenViewDesc:  'The list for searching and managing routines, or Browse to flip through them one at a time. The other is always one tap away.',
        routineOpenViewList:  'List',
        routineOpenViewBrowse: 'Browse',
        // One name per switch: Personalization → Layout shows these same two
        // switches and reads these keys (Dec 2026; it had its own shorter pair).
        showHelpWindow:       'Help Window',
        showQuickActions:     'Quick Actions',
        oneSectionAtATime:    'Open One Menu Section at a Time',
        addRemoveTaskButtons: 'Add or Remove Task Buttons',
        enableNotifications:  'Enable Notifications',
        singleKeyShortcuts:   'Single-Key Shortcuts',
        confirmUncheckedCycle: 'Ask Before Completing with Unchecked Tasks',
        soundEffects:         'Sound Effects',
        clearUndoHistory:     'Clear Undo History',
        // One line under each control in Settings, saying what it does (and, for
        // the resets, whether it can be undone). Oct 2026: there were none.
        showCompletedDesc:      'Checked tasks move into a list below the routine that you can open and close.',
        darkModeDesc:           'Dark colors throughout the app.',
        showHelpWindowDesc:     'The line under your list with tasks remaining, cycles completed and tips.',
        showQuickActionsDesc:   'A row of shortcut buttons: your pinned, recent and most-used actions.',
        oneSectionAtATimeDesc:  'Opening a section of the main menu closes the one that was open.',
        reducedMotionDesc:      'Turns off most animations and movement.',
        highContrastDesc:       'Stronger colors and borders, for easier reading.',
        scrollToNewDesc:        'After you add a task, the list scrolls to show it.',
        // The descriptions under the buttons and the Font Size list, which had
        // none (Dec 2026); every other Settings control already had one.
        addRemoveTaskButtonsDesc: 'Choose which buttons the tasks in this routine show, such as priority, due date and reminders.',
        fontSizeDesc:           'Makes the text throughout the app smaller or larger.',
        backupAllDesc:          'Saves every routine, your settings, progress and achievements in one file. Keep it somewhere safe; it is also how you move to a new device.',
        restoreAllDesc:         'Replaces everything here with a backup file you saved. A safety backup is saved first.',
        autoBackupsDesc:        'miniCycle also saves a copy on this device by itself. See the newest copies and put one back.',
        diagnosticsDesc:        'Checks the app and your data, repairs problems, and builds a report to send if you need help.',
        checkUpdatesDesc:       'Looks for a newer version of miniCycle and loads it.',
        tryLiteDesc:            'A simpler version for older devices and slow connections. It keeps its own routines.',
        factoryResetDesc:       'Deletes every routine, setting, achievement and backup on this device and starts fresh. This cannot be undone.',
        // A new routine's Add Task bar, per view (Dec 2026), on in both by
        // default. Home View opens it later from + Actions; Focus View from ⋯.
        // One item, a switch per view (named by homeView.name / focusMode.enter).
        newRoutineBar:          'Open the Add Task Bar on New Routines',
        newRoutineBarDesc:      'A routine you create in that view starts with its bar open. Off, open it with Add Tasks in + Actions in Home View, or from the ⋯ menu in Focus View.',
        // Headings inside Behavior (Dec 2026: nine items in one run).
        groupRoutines:          'Routines',
        groupTaskList:          'Task List',
        groupSoundsMessages:    'Sounds & Messages',
        groupKeyboard:          'Keyboard',
        // The plugins' own switches that change what they do (Task Timer's
        // Start the Next Task Automatically), shown once a plugin is added.
        scrollToLastDesc:       'Opening a routine scrolls its list to the last task.',
        enableNotificationsDesc: 'The short messages that confirm what you did. Error messages always show.',
        singleKeyShortcutsDesc: 'When you are not typing: M menu, S Settings, [ ] previous or next routine, ? shortcut list. Off by default because screen readers and voice control use single keys.',
        confirmUncheckedCycleDesc: 'In Manual Cycle, Complete Cycle asks first if any task is still unchecked.',
        soundEffectsDesc:     'Play a short sound when a cycle resets and when To-Do clears its completed tasks.',
        resetOnboardingDesc:    'Shows the welcome screens again the next time you open the app.',
        tourPromptsDesc:        'Offers a short tour the first time you open each feature.',
        resetNotifPositionDesc: 'Moves notifications back to their usual place if you dragged them.',
        resetRecurringDefaultDesc: 'New recurring tasks start as Daily, repeating indefinitely, again.',
        resetAchievementsDesc:  'Locks every badge and sets progress toward them back to zero. Your routines and their own stats stay. This cannot be undone.',
        clearUndoHistoryDesc:   'Deletes the undo steps saved for every routine. This cannot be undone.',
        debugModeDesc:          {
            browser: 'Writes the app\'s detailed log to the browser console and shows App Diagnostics, for troubleshooting.',
            app:     'Writes the app\'s detailed log to the developer console and shows App Diagnostics, for troubleshooting.'
        },
        ariaToggleDisplay:    'Toggle Display settings',
        ariaToggleAccessibility: 'Toggle Accessibility settings',
        ariaToggleBehavior:   'Toggle Behavior settings',
        ariaTogglePlugins:    'Toggle Plugins settings',
        ariaToggleData:       'Toggle Data Management settings',
        ariaToggleReset:      'Toggle Reset Options settings',
        ariaToggleAdvanced:   'Toggle Advanced settings'
    },

    // ========================================================================
    // 15b. GUIDED TOUR
    // ========================================================================

    tour: {
        welcomeMessage:  'Want a quick tour of Home View?',
        resumeMessage:   'Welcome back! Continue where you left off?',
        startButton:     'Take a Quick Tour',
        resumeButton:    'Resume Tour',
        next:            'Next',
        back:            'Back',
        skip:            'Skip Tour',
        done:            'Done',
        stepOf:          '{current} of {total}',
        step1:           'Switch between Auto Cycle, Manual, and To-Do modes to match your workflow.',
        step2:           'Minimize distractions — Focus View hides everything except your tasks.',
        step3:           'Your at-a-glance status — shows the current mode, tasks remaining, and tips.',
        step4:           'Customize colors, backgrounds, and themes here. The moon button on the opposite side switches light and dark mode.',
        step5:           'Switch between your routines — each has its own tasks and cycle count. Settings → Behavior chooses whether this opens the list or Browse, to flip through them one at a time.',
        step6:           'Everything else lives in this menu. Want prompts like this for other features? Turn on Enable Tour Prompts under Help & Support.',
        complete:        'You\'re all set! Enjoy building your routines.',
        retakeTour:      'Enable Tour Prompts',
        // The same button reads this while prompts are on, and turns them off.
        disableTourPrompts: 'Disable Tour Prompts',
        enablePromptsHint:  'Offer a tour the first time you open each feature',
        disablePromptsHint: 'Stop offering tours when you open a feature',
        promptsDisabled:    'Tour prompts are off. You will not be offered tours when you open a feature.',
        // Prompts are opt-in (Sep 2026), so this fires on ENABLING them, not on a
        // bare reset. Kept as a separate key from the old toursReset wording so a
        // stale translation cannot claim tours were merely "reset".
        promptsEnabled:  'Tour prompts are on. You will be offered a tour the first time you open each feature. Press the same button to turn them off.',
        startTourAction: 'Start Tour',
        closeDialogHint: 'Close the open dialog to start the tour'
    },

    statsTour: {
        welcomeMessage:  'Welcome to Stats! Take a quick tour of your progress dashboard?',
        startButton:     'Start Stats Tour',
        step1:           'Your routine at a glance — cycle completion, cycle count, and cleared tasks.',
        step2:           'View a timeline of completed cycles and cleared tasks.',
        step3:           'Track your achievement badges and milestones as you build consistency.',
        step4:           'Your total cycles across all routines and progress toward the next milestone.',
        complete:        { touch: 'That\'s your Stats Panel! Swipe right or tap the arrow to return to your tasks.', pointer: 'That\'s your Stats Panel! Drag right or press Shift+← to return to your tasks.' }
    },

    prefsTour: {
        welcomeMessage:  'First time here? Take a quick tour of the personalization options!',
        startButton:     'Start Tour',
        step1:           'See your changes in real time as you customize colors and styles.',
        step2:           { touch: 'Try a preset theme with one tap — or save your own custom presets.', pointer: 'Try a preset theme with one click — or save your own custom presets.' },
        step3:           'Expand any section to fine-tune individual colors and options.',
        step4:           'Made a mistake? Undo your last change or reset everything to defaults.',
        complete:        'You\'re all set to personalize! Explore the sections at your own pace.'
    },

    taskOptionsTour: {
        welcomeMessage:  'First time here? Take a quick tour of the task button options!',
        startButton:     'Start Tour',
        step1:           'Toggle buttons on or off for this routine. Changes apply right away.',
        step2:           { touch: 'Tap any option to see what it does before toggling.', pointer: 'Hover over any option to see what it does before toggling.' },
        step3:           'Global options affect all your routines, not just this one.',
        step4:           'Reset everything back to defaults if you change your mind.',
        complete:        'You\'re all set! Customize your task buttons however you like.'
    },

    remindersTour: {
        welcomeMessage:  'First time here? Take a quick tour of the reminder settings!',
        startButton:     'Start Tour',
        step1:           'This is the master switch — turn reminders on or off for all your tasks.',
        step2:           'Get notified when a task\'s due date is approaching. Turning this on adds the due-date button to your tasks; it works without reminders.',
        step3:           { browser: 'Enable browser notifications to get alerts even when the app isn\'t in focus.', app: 'Enable system notifications to get alerts even when the app isn\'t in focus.' },
        step4:           'Customize how often you\'re reminded — choose the interval and repeat count.',
        complete:        'You\'re all set! Configure reminders to stay on top of your tasks.'
    },

    settingsTour: {
        welcomeMessage:  'First time here? Take a quick tour of the settings!',
        startButton:     'Start Tour',
        step1:           'Toggle dark mode, help window, quick actions, and manage task buttons.',
        step2:           'Adjust move arrows, reduced motion, high contrast, and font size.',
        step3:           'Control scroll behavior and enable task notifications.',
        step4:           'Backup and restore all your routines from here.',
        step5:           'Reset individual features like onboarding, tours, or achievements.',
        step6:           'Access debug tools, diagnostics, updates, and factory reset.',
        complete:        'You\'re all set! Explore each section to customize your experience.'
    },

    routineSwitcherTour: {
        welcomeMessage:  'First time here? Take a quick tour of the routine switcher!',
        startButton:     'Start Tour',
        // Not "Browse": that is now the name of the other view (stepBrowse).
        step1:           { touch: 'All your saved routines are here — tap one to select it.', pointer: 'All your saved routines are here — click one to select it.' },
        step2:           'Search by name to quickly find a routine.',
        step3:           'Duplicate, rename, delete, or download the selected routine.',
        step4:           'Import a routine file or open the selected routine.',
        stepExpand:      { touch: 'Expand the list for more room. Tap a routine to select it and shrink the list again.', pointer: 'Expand the list for more room. Click a routine to select it and shrink the list again.' },
        stepBrowse:      'Prefer to see your routines? Browse shows them one at a time, full screen, each in its own colours.',
        complete:        { touch: 'You\'re all set! Select a routine and tap Open to switch.', pointer: 'You\'re all set! Select a routine and click Open to switch.' }
    },

    // Browse Routines (routineBrowser.js) — optional, like every tour: offered
    // only once Enable Tour Prompts is on.
    routineBrowserTour: {
        welcomeMessage:  'First time in Browse? Take a quick tour!',
        startButton:     'Start Tour',
        step1:           { touch: 'Swipe, or tap ‹ ›, to see the next routine. Tap the one in front to open it.', pointer: 'Drag, scroll, or use ‹ › or the arrow keys to see the next routine. Click the one in front, or press Enter, to open it.' },
        step2:           { touch: 'Cards or Grid. In the Grid, tap a routine to see it, then tap it again to open it.', pointer: 'Cards or Grid. In the Grid, click a routine to see it, then click it again to open it.' },
        step3:           'Order by Recent or A-Z, or search by name with the magnifier.',
        step4:           'Back to the list, which is where you rename, duplicate or delete routines.',
        complete:        { touch: 'You\'re all set! Find a routine and tap Open.', pointer: 'You\'re all set! Find a routine and click Open.' }
    },

    recurringListTour: {
        welcomeMessage:  'First time here? Take a quick tour of recurring tasks!',
        startButton:     'Start Tour',
        step1:           { touch: 'Tap any recurring task to view or change its schedule.', pointer: 'Click any recurring task to view or change its schedule.' },
        step2:           'Remove a task from the recurring list.',
        step3:           'Add any task from your routine to repeat automatically.',
        complete:        { touch: 'You\'re all set! Tap a task to manage its recurring schedule.', pointer: 'You\'re all set! Click a task to manage its recurring schedule.' }
    },

    recurringSettingsTour: {
        welcomeMessage:  'First time editing a schedule? Take a quick tour!',
        startButton:     'Start Tour',
        step1:           { touch: 'Tap a task to see its current schedule. Checked tasks will receive the new settings when you apply.', pointer: 'Click a task to see its current schedule. Checked tasks will receive the new settings when you apply.' },
        step2:           'This summary shows the schedule for the selected task.',
        step3:           'Choose how often this task repeats — daily, weekly, monthly, and more.',
        step4:           'More options: when it ends, unchecking it when it is due again, and saving these settings as your default.',
        step5:           'Apply your changes — only checked tasks will be updated.',
        complete:        { touch: 'You\'re all set! Select tasks, customize the schedule, and tap Apply.', pointer: 'You\'re all set! Select tasks, customize the schedule, and click Apply.' }
    },

    achievementsTour: {
        welcomeMessage:  'First time viewing achievements? Take a quick tour!',
        startButton:     'Start Tour',
        step1:           'Your total cycles, cleared tasks, and unlocked achievements at a glance.',
        step2:           'Achievements you\'ve earned are listed here with their unlock date and reward.',
        step3:           'See what\'s coming next — progress bars show how close you are.',
        complete:        'You\'re all set! Keep completing cycles to unlock more achievements.'
    },

    historyTour: {
        welcomeMessage:  'First time viewing history? Take a quick tour!',
        startButton:     'Start Tour',
        step1:           'Your routine events are logged here — cycle completions, task clears, and more.',
        step2:           'Switch to the Cleared Tasks tab to see tasks that were removed.',
        step3:           { touch: 'Clear all history events, or tap Recreate Tasks to bring back cleared items.', pointer: 'Clear all history events, or click Recreate Tasks to bring back cleared items.' },
        step4:           'Reset your routine\'s cycle count and progress from here.',
        complete:        'You\'re all set! Review your history and recover cleared tasks anytime.'
    },

    clearedTasksTour: {
        welcomeMessage:  'First time viewing cleared tasks? Take a quick tour!',
        startButton:     'Start Tour',
        step1:           'Each entry shows when a task was cleared, its priority, due date, and mode.',
        step2:           { touch: 'Tap Recreate Tasks to select items and add them back to your routine.', pointer: 'Click Recreate Tasks to select items and add them back to your routine.' },
        step3:           'Switch back to Events to see your routine\'s activity log.',
        complete:        'You\'re all set! Recover any cleared task with Recreate Tasks.'
    },

    menuTour: {
        welcomeMessage:  'First time here? Take a quick tour of the menu!',
        startButton:     'Start Tour',
        step1:           'Create, download, import, and share your routines from here.',
        step2:           'Manage tasks in bulk, set up reminders, and customize task option buttons.',
        step3:           'Unlock themes and mini-games as you complete more cycles!',
        step4:           'Personalize colors, layout, and app settings to make it yours.',
        complete:        { touch: 'That\'s the menu! Tap any section header to expand it.', pointer: 'That\'s the menu! Click any section header to expand it.' }
    },

    // ========================================================================
    // 16. UNDO/REDO
    // ========================================================================

    undo: {
        button:                'Undo',
        title:                 'Undo last action',
        redoButton:            'Redo',
        redoTitle:             'Redo last undone action',
        taskCompletedOne:      'Task completed',
        taskCompletedOther:    '{count} tasks completed',
        taskUncompletedOne:    'Task uncompleted',
        taskUncompletedOther:  '{count} tasks uncompleted'
    },

    // ========================================================================
    // 17. UNIVERSAL BUTTONS
    // ========================================================================

    button: {
        save:     'Save',
        cancel:   'Cancel',
        close:    'Close',
        confirm:  'Confirm',
        delete:   'Delete',
        apply:    'Apply',
        open:     'Open',
        remove:   'Remove',
        reset:    'Reset',
        yes:      'Yes',
        ok:       'OK',
        done:       'Done',
        import:     'Import',
        create:     'Create',
        reload:     'Reload',
        saveCopy:   'Save a copy',
        enable:     'Enable',
        loadSample: 'Load Sample',
        back:       'Back',
        next:       'Next',
        gotIt:      'Got it'
    },

    // ========================================================================
    // 18. NAVIGATION & LAYOUT
    // ========================================================================

    nav: {
        // Static buttons in miniCycle.html (data-label-*-key; themeManager's label sweep)
        showRoutineView: 'Show Routine View',
        showStatistics: 'Show Statistics',
        tasksView:      'Tasks view',
        tasksTab:       'Tasks',
        statsView:      'Statistics view',
        statsTab:       'Stats',
        // Focus-view pill switcher tabs (rendered via CSS content: attr(data-tab-label);
        // themeManager re-resolves these on every theme/routine change)
        tabTask:        'Task',
        tabRoutine:     'Routine',
        tabStats:       'Stats',
        showStats:      'Show Stats',
        showTasks:      'Show Tasks',
        quickActions:   'Quick Actions',
        // Starts with the + the button shows, so a screen reader says "plus" and
        // Voice Control answers to "plus" as well as "actions" (WCAG 2.5.3: the
        // name contains what is seen). The tooltip keeps the plain name.
        quickActionsAria: '+ Quick actions',
        quickActionsTitle: 'Quick actions',
        quickActionsShort: 'Actions',   // its visible text beside the + in the header group (the name above contains it)
        previousView:   'Previous view',
        nextView:       'Next view',
        completed:      'Completed',
        notCompleted:   'Not completed',
        overdue:        'Overdue',
        saving:         'Saving...',
        addTasks:       'Add {tasks}',
        hideAddTaskBar: 'Hide Add {taskTitle} Bar',
        darkModeAria:   'Toggle dark mode',
        personalizationAria: 'Personalization',
        // The two icon-only corner buttons' hover tooltip AND long-press hint:
        // what pressing does, so the toggle names the mode it will switch TO.
        personalizationHint: 'Personalize colors and layout',
        // Captions under those two buttons (desktop only — settings.css)
        personalizationCaption: 'Personalization',
        darkModeCaption: 'Dark mode',
        lightModeCaption: 'Light mode',
        darkModeHintOn:  'Switch to dark mode',
        darkModeHintOff: 'Switch to light mode',
        appSubtitle:    'ROUTINE MANAGER',
        currentBadge:   'Current'
    },

    // ========================================================================
    // 18b. FOCUS VIEW
    // (Label keys keep the `focusMode` namespace for code-stability;
    //  user-facing strings say "Focus View".)
    // ========================================================================

    // Focus task panel — one-task-at-a-time card inside focus view
    // (FOCUS_TASK_VIEW_PLAN Phase 1)
    focusTask: {
        panelAria:        'Current {taskOne}',
        position:         '{current} of {total}',
        completeTask:     'Complete task',
        uncompleteTask:   'Mark incomplete',
        prevTask:         'Previous task',
        nextTask:         'Next task',
        allDone:          'All tasks complete!',
        allDoneHintCycle: 'Use the cycle button to start again',
        allDoneHintTodo:  'Use the clear button to remove completed tasks',
        // Auto-cycle has NO button to point at — it is hidden in both the home
        // view (taskUI.checkCompleteAllButton) and focus mode (CSS). This hint
        // describes what happens instead of instructing.
        allDoneHintAuto:  'This routine resets automatically',
        // The finished cycle's summary on the card, in place of the green check
        // badge while the Task tab is on screen (Dec 2026). {noun} is the
        // theme's word for task(s), counted. To-Do mode has no cycles to number.
        summaryCycle:       '{cycleTitle} {count}',
        summaryDone:        '{count} {noun} done',
        summaryCleared:     '{count} cleared',
        summaryClearedTodo: '{count} {noun} cleared',
        dueLabel:         'Due {date}',
        // Reset indicators. Wording is mode-neutral on purpose: 'clear' only
        // ever arises in cycle mode, and 'keep' arises in both, so neither
        // needs a per-mode string.
        indicatorClear:   'Removed when the cycle resets',
        indicatorKeep:    'Kept when other tasks are removed'
    },

    // The due-date line under a task and the picker it opens (dueDateUtils.js,
    // dueDates.js). A task stores dueDate and, separately, an optional dueTime.
    // A time of day typed in boxes (ui/timeField.js) when Time Format is 12- or
    // 24-hour, and the number boxes it is made of (ui/numberCombo.js). Dec 2026.
    timeField: {
        hour:           'Hour',
        minute:         'Minute',
        period:         'AM or PM',
        am:             'AM',
        pm:             'PM',
        showChoices:    'Show {name} choices'
    },

    dueDate: {
        today:           'Today',
        tomorrow:        'Tomorrow',
        yesterday:       'Yesterday',
        withTime:        '{date} · {time}',
        chipAria:        'Due {when}. Change due date',
        chipAriaOverdue: 'Overdue, was due {when}. Change due date',
        pickerTitle:     'Due date',
        dateLabel:       'Date',
        timeLabel:       'Time (optional)',
        timeHint:        'Without a time, the due-day notification comes at {time}.',
        clear:           'Clear'
    },

    focusMode: {
        enter:          'Focus View',
        enterTitle:     'Hide distractions and focus on tasks',
        exit:           'Exit Focus View',
        exitTitle:      'Return to Home View',
        exitMovedNotice: 'The button to leave Focus View has moved: it now sits at the bottom right, just under the routine list, and shows inward-pointing brackets.',
        enterAria:      'Enter Focus View — hides header, navigation, and other UI elements',
        exitAria:       'Exit Focus View — return to Home View',
        activated:      'Focus View activated',
        deactivated:    'Back in Home View',
        menuTitle:      'Focus View actions',
        menuAria:       'Open Focus View actions menu',
        switchRoutines: 'Switch routines',
        browseRoutines: 'Browse routines',
        createRoutine:  'Create new routine',
        toggleDarkMode: 'Toggle dark mode',
        themes:         'Themes',
        uncheckAll:     'Uncheck all',
        deleteAll:      'Delete all',
        welcomeScreen:  'Welcome Screen',
        settings:       'Settings',
        exitItem:       'Exit Focus View',
        keyboardShortcuts: 'Keyboard Shortcuts',
        // A single Escape in Focus View no longer leaves it (a stray press changed
        // the remembered view); the first press says how, the second leaves.
        escapeAgainToExit: 'Press Escape again to leave Focus View',
        modeItemPrefix: 'Mode',
        modeAutoName:   'Auto Cycle',
        modeManualName: 'Manual Cycle',
        modeTodoName:   'To-Do',
        modeModalTitle: 'Switch Mode',
        // Bottom-right action button (repurposed from exit-focus when focus
        // mode is active — manual cycle triggers Cycle, to-do mode triggers
        // Clear, auto-cycle hides the button entirely). The visible labels
        // (cycleActionLabel / clearActionLabel) are vocab-themable — themes
        // like Fitness or Habit Tracker can override them via themes.js
        // (e.g., 'Cycle' → 'Round'/'Set').
        // Visible label below the action button. Vocab themes override
        // these keys (see themes.js) to follow each theme's vocabulary —
        // e.g., Fitness uses 'Complete\nWorkout' / 'Clear\nExercises' to
        // match the main mode button wording. The literal \n renders as
        // a line break via CSS `white-space: pre-line` on the ::after.
        // Classic stays single-word — the focus button doesn't need the
        // verb prefix when the noun ("Cycle"/"Clear") already reads as
        // an action.
        cycleActionLabel: 'Cycle',
        // Tooltip and screen-reader name in the theme's words too ("Complete
        // this workout"); they said "cycle" and "tasks" in every theme until
        // Dec 2026 while the visible label above followed it.
        cycleActionTitle: 'Complete this {cycleOne}',
        cycleActionAria:  'Complete this {cycleOne} and reset the {taskWord}',
        clearActionLabel: 'Clear\nTasks',
        clearActionTitle: 'Clear completed {taskWord}',
        clearActionAria:  'Clear all completed {taskWord}',
        // The Switch Mode dialog's descriptions, Focus View's own: there is no
        // "Complete Cycle" / "Clear Completed" button in Focus View, so these
        // name the round action button by its live label ({button} — the
        // themed cycleActionLabel / clearActionLabel, one line). Auto Cycle
        // has no button and keeps help.modeAutoShort.
        // {tasks} / {taskWord}: the theme's words (labels/themeWords.js).
        modeManualDesc: { touch: '{tasks} only reset when you tap the {button} button.', pointer: '{tasks} only reset when you click the {button} button.' },
        modeTodoDesc:   { touch: 'Completed {taskWord} are removed when you tap the {button} button.', pointer: 'Completed {taskWord} are removed when you click the {button} button.' }
    },

    // ========================================================================
    // 18c. HOME VIEW
    // The default home of the app — paired with Focus View. Use these
    // strings whenever copy needs to point at the non-focus state by name.
    // ========================================================================

    // Browse Routines (routine/routineBrowser.js): one routine at a time, read-only,
    // in its own theme colours, flipped with arrows / keys / swipe / wheel.
    routineBrowser: {
        title:          'Browse Routines',
        closeAria:      'Close Browse Routines',
        toList:         'List',      // the setting's word for the other view; "Open Routine" read as a second Open button
        toListAria:     'Show the routine list',
        fromListBtn:    'Browse',
        fromListAria:   'Browse routines one at a time',
        sortAria:       'Order',
        sortAlpha:      'A-Z',
        sortRecent:     'Recent',
        searchAria:     'Search routines',
        searchClose:    'Close search',
        matchPosition:  '{position} of {total} matches',
        onlyMatch:      'The only match',
        noMatches:      'No routines match',
        layoutAria:     'Layout',
        layoutCards:    'Cards',
        layoutGrid:     'Grid',
        gridAria:       'Routines',
        tileAria:       '{name}, {mode}',
        moreTasks:      '+{count} more',
        prev:           'Previous routine',
        next:           'Next routine',
        open:           'Open',
        openAria:       'Open {name}',
        cardAria:       'Preview of {name}',
        current:        'Current',
        noTasks:        'No tasks yet',
        position:       '{position} of {total} routines',
        onlyOne:        'Only one routine, nothing to switch to yet',
        storageLine:    '{size} · {used} of {total} used',
        newRoutine:     'New routine',
        newRoutineAria: 'Create a new routine',
        delete:         'Delete',
        deleteAria:     'Delete {name}',
        lastUsed:       'Last used {date}',
        announce:       '{name}, {mode}, {position} of {total}',
    },

    // Keyboard Shortcuts dialog (main menu → Help & Support, Focus View's ⋯
    // menu, Alt+?): five keys for the view you are in, built from
    // KEYBOARD_SHORTCUTS in modalManager, and a link to the user manual's
    // complete list (kept in step with KEYBOARD_SHORTCUTS by a journey).
    shortcuts: {
        menuItem:      'Keyboard Shortcuts',
        menuItemTitle: 'The keyboard shortcuts to start with, and where to find the rest',
        title:         'Keyboard Shortcuts',
        closeAria:     'Close keyboard shortcuts',
        intro:         'You don\'t need any of these: everything works by tapping or clicking too. They just make it faster.',
        groupStart:    'Start with these',
        allInManual:   'Every shortcut is in the User Manual',
        singleKeysOff: 'Prefer single keys, like M for the menu? Turn them on in Settings → Behavior.',
        showList:      'Show this list',
        newRoutine:    'Create a new routine',
        openRoutine:   'Switch routines (the list or Browse)',
        focusView:     'Focus View on or off',
        moveBetween:   'Move between tasks',
        toggleTask:    'Check or uncheck the selected task',
        switchViews:   'Switch views (Task, Routine, Stats)',
        leaveFocus:    'Leave Focus View (press twice)',
        keyEscape:     'Esc',
        keySpace:      'Space',
        keyAlt:        'Alt',
        keyOption:     'Option',
        keyShift:      'Shift',
        keyCtrl:       'Ctrl',
        keyCmd:        'Cmd',
    },

    homeView: {
        name:                     'Home View',
        backToHome:               'Back to Home View',
        backToHomeAria:           'Return to Home View',
        welcomeNotification:      'Welcome to Home View\n\nManage and customize your routines and setup.',
        startBlankRoutineButton:  'Create New Routine',   // same words as the + menu's item (routine.create)
        startTourButton:          'Start Tour',
    },

    // ========================================================================
    // 18d. FIRST-RUN WELCOME BANNER
    // Floating banner shown above the input bar on the very first launch.
    // Distinct from the legacy 3-step onboarding modal — content is intentionally
    // short so it can be iterated on quickly. Dismissable; once closed, stays
    // closed (persisted via state.settings.firstRunWelcomeDismissed).
    // ========================================================================

    firstRunWelcome: {
        // Spoken position for each carousel slide (the Home View tour already
        // announces "1 of 6"; the carousel did not — audit, Oct 2026).
        slidePosition:     'Slide {current} of {total}: {title}',
        title:             'Welcome to miniCycle',
        message:           'A checklist app for repeatable routines. |Complete. Cycle. Repeat.',
        // `|` is a paragraph break — the renderer splits on it so each
        // segment becomes its own <p> with a gap between paragraphs.
        titleReset:        'Why miniCycle?',
        messageReset:      'Unlike regular To-Do lists, miniCycle resets your tasks as soon as all are completed.|We start you off in Focus View.',
        titleCycleDemo:    'Example of a Cycle',
        // `|` is a line break in the title (renderer converts to \n + CSS pre-line).
        titleTryIt:        'Try it yourself',
        // Per-task labels for the cycle-demo SVG, `|`-delimited (one entry
        // per task row). 3 entries = 3 task rows. Keep each entry short
        // (≤7 chars) so it fits within the strike-through line at the SVG's
        // small render scale. Cleaning steps make the demo feel like a real
        // routine rather than abstract placeholders.
        cycleDemoTasks:    'Sweep|Wipe|Mop',
        cycleDemoCycles:   'Cycles:',
        cycleDemoComplete: 'Cycle Complete!',
        // Right-of-divider captions on the cycle-demo SVG. The `|` character
        // is a line break — the renderer splits on it into separate <tspan>s
        // so the text wraps to multiple lines without auto-wrap.
        // - cycleDemoSubtitle → passive observation copy (slide 3, "Example of a Cycle")
        // - tryItSubtitle     → call-to-action with downward arrow pointing
        //                       at the user's sample routine (slide 4, "Try it yourself")
        cycleDemoSubtitle: 'Complete your|routine, the cycle|count grows.',
        // tryItSubtitle is the right-of-divider caption used by the SVG
        // demo render. Slide 4 currently uses tryItMessage in text-mode
        // (no SVG) — the caption is kept here for any future SVG-mode
        // slide that wants a CTA-style right column. The trailing `↓` is
        // detected by the renderer and animated to bounce.
        tryItSubtitle:     'Try your|sample routine|below ↓',
        // Slide 4 ("Try it yourself") body text — dynamic. The slide
        // renders one of these based on the sample routine's current
        // completion state. Trailing `↓` is auto-wrapped in an animated
        // span by _setFirstRunWelcomeMessageText.
        // - tryItMessage:    initial state, no tasks checked yet
        // - tryItProgress:   some tasks checked, multiple remaining
        //                    ({remaining} interpolated)
        // - tryItAlmost:     exactly one task remaining
        // - tryItComplete:   all tasks checked
        // - tryItUnchecked:  user just unchecked a task they'd checked
        //                    (transient — reverts after a short delay)
        tryItMessage:      'Check off all of the sample tasks below and watch them reset ↓',
        tryItProgress:     'Nice — keep going! {remaining} {taskWord} left ↓',
        tryItAlmost:       'Almost there — one more! ↓',
        tryItComplete:     '🎉 Cycle complete!',
        tryItUnchecked:    'No worries — finish them in any order.',
        // Mode-aware variants of the "Try it" slide. The auto-cycle lines above
        // promise a reset that only auto mode delivers; manual mode needs the
        // button, and To-Do mode has no cycle at all — it clears instead
        // (measured Oct 2026: the slide said "Cycle complete!" in manual mode
        // with nothing reset, and To-Do mode could never reach "All Set!").
        // Button and mode names come in as vars from their canonical labels.
        tryItManualStart:      'Check off the sample tasks below, or press {completeBtn} at any time to finish the cycle and reset them ↓',
        tryItManualProgress:   'Nice — {remaining} {taskWord} left. {completeBtn} finishes the rest whenever you like ↓',
        tryItManualAllChecked: 'All checked — press {completeBtn} to reset them ↓',
        tryItTodoStart:        'This routine is in {todoName}: finished tasks clear instead of resetting. Check some off, then press {clearBtn} ↓',
        tryItTodoProgress:     '{checked} {taskWord} checked — press {clearBtn} when you\'re ready ↓',
        // Slides 5 & 6 — appended dynamically when the user completes their
        // first cycle. Slide 5 celebrates and reveals advanced affordances;
        // slide 6 explains how to graduate from focus view to main view.
        // `|` is a paragraph break in messages, a line break in titles.
        titleCelebration:    'First Cycle Complete!',
        // To-Do mode never counts a cycle; its first success is a clear.
        titleCelebrationTodo: 'First Clear Complete!',
        // No keyboard keys here (Nov 2026): onboarding speaks to everyone, and
        // the keys live elsewhere: Shift+→ to the next panel in the Keyboard
        // Shortcuts window, Alt+arrow reordering in the User Manual's full list.
        messageCelebration:  { touch: 'Long press and drag tasks to rearrange.|Swipe left for stats and achievements 📊', pointer: 'Drag tasks to rearrange.|Drag left for stats and achievements 📊' },
        // Slide-6 view names interpolated from the canonical labels
        // (focusMode.enter for "Focus View", homeView.name for "Home View")
        // so a future rename in one place propagates everywhere automatically.
        titleFocusView:      'All Set!',
        // The "Create your own routine" button sits right under this line, so
        // the message no longer repeats it; the view names stay vocabulary
        // variables so a lens can rename them.
        messageFocusView:    'Continue in {focusName}, or open ⋯ above for {homeName}.',
        createRoutineCta:    'Create your own routine',
        cycleDemoAria:        'Demonstration: three tasks get completed and the cycle counter advances each time.',
        dismiss:           'Skip',
        dismissAria:       'Skip welcome',
        // The same corner button from "Try it yourself" on: nothing is left to skip.
        dismissDone:       'Done',
        dismissDoneAria:   'Done with welcome',
        // Shown once, after Skip, to a user who skipped before the slide that
        // explains Focus View. The button described is the exit control under
        // the routine list (same description as focusMode.exitMovedNotice).
        pauseAria:         'Pause welcome slides',
        playAria:          'Resume welcome slides',
        replayAria:        'Replay welcome slides',
        prevAria:          'Previous slide',
        nextAria:          'Next slide',
        logoAlt:           'miniCycle logo'
    },

    // ========================================================================
    // 19. QUICK ACTIONS
    // ========================================================================

    quickAction: {
        stats:          'Stats',
        openRoutine:    'Switch Routine',
        browseRoutines: 'Browse Routines',   // the same action when Settings → routines open in Browse
        recurring:      'Recurring',
        reminders:      'Reminders',
        settings:       'Settings',
        recentlyUsed:   'Recently Used',
        frequentlyUsed: 'Frequently Used',
        // The panel's three views as tabs (miniCycle.html; quickActionsManager._updateTabs)
        tabPinned:      'Pinned',
        tabRecent:      'Recent',
        tabFrequent:    'Frequent',
        addAction:      'Add action',
        pickerTitle:    'Add Quick Action',
        unpinAria:      'Unpin {name}',
        history:        'History',
        achievements:   'Achievements',
        completeAll:    'Complete / Clear',
        darkMode:       'Dark Mode',
        // The 'sound-effects' action is named by its state (quickActionsManager._shownAs).
        soundEffects:    'Sound Effects',
        soundEffectsOn:  'Sound Effects: On',
        soundEffectsOff: 'Sound Effects: Off',
        personalization: 'Personalization',
        themes:         'Themes',
        help:           'Help',
        games:          'Games',
        feedback:       'Feedback',
        search:         'Search',
        shareRoutine:   'Share Routine',
        newRoutine:     'New Routine',
        exportData:     'Export Data',
        taskOrderGame:  'Task Order Game',
        userManual:     'User Manual',
        toggleInput:    'Add {tasks}',
        taskOptions:    'Task Options',
        // One tip, on the first switch between the three views (it was one per
        // view, so the first three switches each raised a notification).
        tipViews:       'Tap Pinned (your favorites), Recent or Frequent, or swipe, to switch between them.'
    },

    // ========================================================================
    // 20. THEME UNLOCK MESSAGES
    // ========================================================================

    unlock: {
        game:               '{count} more cleared {taskWord} to unlock Whack-a-Order Game!',
        gameUnlocked:       'Whack-a-Order Game unlocked!',
        gameCycles:         '{count} more {cycleWord} to unlock Whack-a-Order Game!',

        // Vocabulary theme unlock status (used in stats panel)
        themeCurrentPrefix: 'Theme',
        nextThemeUnlock:    'Next theme: {name} — {count} more {cycleWord}',
        nextThemeUnlockCleared: 'Next theme: {name} — {count} more cleared {taskWord}',   // To-Do mode
        allThemesUnlocked:  'All themes unlocked!',

        // Vocabulary theme section heading (used in Themes modal)
        vocabThemeSection:  'Routine Theme',
        vocabThemeApplied:  '{name} applied',
        vocabThemeHint:     'Complete more cycles or clear tasks in To-Do mode to unlock more themes',
        // The badge is drawn in front of this (themeManager), not an emoji in it.
        vocabThemeHintNext: 'Next: {name} — complete {cycles} cycles or clear {tasks} tasks to unlock'
    },

    // ========================================================================
    // 21. ABOUT MODAL
    // ========================================================================

    about: {
        title:       'miniCycle',
        // The line under the name; until Dec 2026 the dialog hardcoded
        // "Routine Manager" and this key (then "Turn Your Routine Into
        // Progress") was read by nothing.
        tagline:     'Routine Manager',
        // The version badge, stamped when About opens (modalManager).
        version:     'v{version}',
        // Shown for the build or cache version when it cannot be read.
        versionUnknown: 'Unknown',
        // The cache line before the service worker answers, or with none.
        noValue:     '\u2014',
        changelogLink:   'Changelog',
        productPageLink: 'About miniCycle',
        // Followed by the developer's name as a link (titleScreen.company).
        developedBy: 'Developed by',
        cacheLabel:  'Cache:',
        description: 'Your routine workflow companion — turn repeatable tasks into effortless cycles, stay focused, and build momentum.',
        aria:        'About miniCycle',
        closeAria:   'Close about modal',
        // The About links' shared description (aria-describedby): they open a new tab.
        opensInNewTab: 'Opens in a new tab'
    },

    // ========================================================================
    // 22. PERSONALIZATION MODAL
    // ========================================================================

    prefs: {
        title:              'Personalization',
        themeNotice:        'Custom colors only apply in the Default theme.',
        vocabThemeNotice:   '{name} theme colors are active. Switch to Classic to customize.',
        darkModeNotice:     'Dark mode is on, so these colors are hidden. They show in light mode.',
        openThemes:         'Open Themes',
        livePreview:        'Live Preview',
        quickThemes:        'Quick Colors',
        savedPresets:       'Saved Presets',
        import:             'Import',
        saveCurrent:        'Save Current',
        appTaskList:        'App & Task List',
        appBackground:      'App Background',
        backgroundPattern:  'Background Pattern',
        patternColor:       'Pattern Color',
        backgroundImage:    'Background Image',
        upload:             'Upload',
        removeImage:        'Remove',
        showImage:          'Show Image',
        displayMode:        'Display Mode',
        stretchToFill:      'Stretch to Fill',
        centered:           'Centered',
        tiled:              'Tiled',
        imageHint:          'Images over 2MB are compressed automatically.',
        listBackground:     'List Background',
        titleBackground:    'Title Background',
        titleText:          'Title Text',
        checkmarkStyleTitle:   'Checkmark Style',
        checkmarkMinimal:      'Minimal',
        checkmarkLarger:       'Larger',
        checkmarkFitted:       'Fitted',
        checkmarkNoCheckmark:  'No Checkmark',
        tasksCheckboxes:    'Tasks & Checkboxes',
        taskBackground:     'Task Background',
        taskText:           'Task Text',
        checkboxFill:       'Checkbox Fill',
        checkboxEmpty:      'Checkbox Empty',
        checkmark:          'Checkmark',
        buttonsProgress:    'Buttons & Progress',
        completeCycle:      'Complete Cycle',
        clearCompleted:     'Clear Completed',
        solidButtons:       'Solid Buttons',   // Buttons & Progress: filled Complete Cycle / Clear instead of glass
        // Buttons & Progress: the paintbrush + dark-mode buttons in the bottom corners
        cornerBtnColor:     'Corner Button Color',
        cornerBtnStyle:     'Corner Button Style',
        cornerStyleFrosted: 'Frosted',
        cornerStyleSolid:   'Solid',
        cornerStyleEmoji:   'Emoji',
        cornerBtnLabels:    'Corner Button Labels',   // the captions under the buttons (desktop only)
        showDarkModeBtn:    'Dark Mode Button',   // off hides it; Settings and Themes still switch dark mode
        progressBar:        'Progress Bar',
        routineList:        'Routine List',
        statsPanel:         'Stats Panel',
        cycleAnimation:     'Cycle Completion',
        ariaToggleCycleAnimation: 'Toggle cycle completion settings',
        // Cycle Completion. Each switch reads on = shown, like every other switch in
        // Personalization; the stored settings stay disableCompletion* and the
        // switch shows their opposite (preferencesManager._wireCompletionFeedback).
        resetFlashColor:    'Task Animation Color',
        celebrationColor:   'Celebration Color',   // the cycle-complete pop-up
        toastMessage:       'Celebration Message',
        toastDefault:       'Cycle complete!',
        toastGreatJob:      'Great job! Keep going!',
        toastNailed:        'Nailed it!',
        toastFinished:      'All done! Ready for the next round.',
        taskAnimation:      'Task Animation',
        celebration:        'Celebration',
        statsBackground:    'Stats Background',
        statsText:          'Stats Text',
        statsProgress:      'Stats Progress Bar',   // not plain 'Progress Bar': Buttons & Progress has one too, and both Resets are named by their row
        statsDoughnut:      'Doughnut Chart',
        solidBackground:    'Solid Background',   // Routine List and Stats Panel: solid colour instead of glass
        undoButton:         'Undo',
        // Every Personalization change has a step, not only colours (Dec 2026 audit).
        undoTitle:          'Undo last change',
        resetAll:           'Reset All',
        resetDefault:       'Reset to default',
        layout:             'Layout',
        panelText:          'Panel Text',
        patternOpacity:     'Pattern Opacity',
        noSavedPresets:     'No saved presets yet',
        importPresetTitle:  'Import preset from code',
        saveCurrentTitle:   'Save current colors as a preset',
        altBackgroundPreview: 'Background preview',
        previewRoutineTitle: 'My Routine',
        previewSampleTask1: 'Sample task 1',
        previewSampleTask2: 'Sample task 2',
        previewComplete:    'Complete',
        previewClear:       'Clear',
        previewStatsLabel:  '5 of 8 Tasks',
        previewQuick:       'Quick',
        previewHelp:        'Help',
        ariaToggleLivePreview: 'Toggle Live Preview section',
        ariaToggleQuickColors: 'Toggle Quick Colors section',
        ariaToggleSavedPresets: 'Toggle Saved Presets section',
        ariaToggleLayout:   'Toggle Layout section',
        ariaToggleAppBg:    'Toggle App Background section',
        ariaToggleRoutineList: 'Toggle Routine List section',
        ariaToggleTasks:    'Toggle Tasks section',
        ariaToggleButtons:  'Toggle Buttons and Progress section',
        ariaToggleStats:    'Toggle Stats Panel section'
    },

    // ========================================================================
    // 23. QUICK THEME PRESETS
    // ========================================================================

    preset: {
        default:      'Default',
        defaultDesc:  'Default blue theme',
        warm:         'Warm',
        warmDesc:     'Warm sunset colors',
        cool:         'Cool',
        coolDesc:     'Cool ocean colors',
        forest:       'Forest',
        forestDesc:   'Natural forest colors',
        mono:         'Mono',
        monoDesc:     'Elegant grayscale',
        pro:          'Pro',
        proDesc:      'Clean minimal look',
        golden:       'Golden',
        goldenDesc:   'Golden glow theme',
        ocean:        'Ocean',
        oceanDesc:    'Dark ocean theme',
        berry:        'Berry',
        berryDesc:    'Berry purple theme',

        // Full names for the built-in presets. Four differ from the short name
        // above (Monochrome/Mono, Professional/Pro, Golden Glow/Golden,
        // Dark Ocean/Ocean) and reach the user through notify.themeApplied;
        // the rest are listed anyway so the set is uniform rather than
        // "look it up, and if it is missing reuse the short one".
        defaultFull:  'Default',
        warmFull:     'Warm',
        coolFull:     'Cool',
        forestFull:   'Forest',
        monoFull:     'Monochrome',
        proFull:      'Professional',
        goldenFull:   'Golden Glow',
        oceanFull:    'Dark Ocean',
        berryFull:    'Berry',

        // Saved-preset row (rendered as innerHTML — these are var-free, so
        // interpolating them is safe per the getLabel/innerHTML rule).
        renameHint:   'Click to rename',
        loadTitle:    'Load this preset',
        loadAction:   'Load',
        exportTitle:  'Export as code',
        exportAction: 'Export',
        deleteTitle:  'Delete this preset',
        deleteAction: 'Delete'   // 'Del' until Nov 2026 beside full 'Load' / 'Export' (QA report)
    },

    // ========================================================================
    // 24. REMINDERS MODAL
    // ========================================================================

    reminders: {
        title:           'Reminders & Notifications',
        enable:          'Enable Reminders',
        enableDueDate:   'Enable Due Date Notifications',
        // { browser, app } platform variants: the iOS, Android and desktop apps
        // post real system notifications, so "browser" is wrong there; on the
        // web the browser is what asks for permission, so it is the right word.
        // Two shells add a side of their own where their family's wording is
        // wrong for them (labelResolver.js platformSides): `desktop`, whose
        // reminders stop when its window closes (the phones' do not) and whose
        // settings are the computer's, not a "device"; and `extension`, whose
        // notifications arrive with the side panel closed (a tab's do not).
        browserNotifications:        { browser: 'Browser Notifications', app: 'System Notifications' },
        // The Privacy Notice under the Settings checkbox (reminders.js sets it;
        // the HTML carries the web wording as its fallback).
        privacyNotice: {
            browser: 'Task names will appear in your device\'s notification center and may be visible to others. Ensure notifications are enabled for your browser in your OS settings.',
            app:     'Task names will appear in your device\'s notification center and may be visible to others. Ensure notifications are allowed for miniCycle in your device settings.',
            desktop: 'Task names will appear in your computer\'s notification center and may be visible to others. Ensure notifications are allowed for miniCycle in your system\'s notification settings.'
        },
        browserNotificationsWarning: {
            browser: 'Enabling browser notifications will allow your task names to appear in your device\'s notification center. This data will be visible outside this app. Ensure notifications are enabled for your browser in your OS settings.',
            app:     'Enabling system notifications will allow your task names to appear in your device\'s notification center. This data will be visible outside this app. Ensure notifications are allowed for miniCycle in your device settings.',
            desktop: 'Enabling system notifications will allow your task names to appear in your computer\'s notification center. This data will be visible outside this app. Ensure notifications are allowed for miniCycle in your system\'s notification settings.'
        },
        permissionGranted:           { browser: 'Browser notifications enabled', app: 'System notifications enabled' },
        // Desktop only: Electron cannot read whether macOS/Windows let the test
        // notification through, so the toast says where to check.
        permissionGrantedDesktop:    'System notifications enabled. A test notification was sent — if none appeared, allow miniCycle in your system\'s notification settings.',
        testNotificationTitle:       'miniCycle',
        // extension: Chrome's own dialog was answered No (or closed). It asks
        // again each time the switch is turned on; there is no browser setting.
        permissionDenied:            {
            browser:   'Notification permission was denied. You can change this in browser settings.',
            extension: 'Notifications were not allowed. To allow them, turn Browser Notifications on again and choose Allow.',
            app:       'Notification permission was denied. You can change this in your device settings.',
            desktop:   'Notification permission was denied. You can change this in your system\'s notification settings.'
        },
        permissionBlocked:           {
            browser: 'Browser notifications are blocked for this site. To enable, click the lock icon in the address bar and allow notifications.',
            app:     'Notifications are blocked for miniCycle. Allow them in your device settings.',
            desktop: 'Notifications are blocked for miniCycle. Allow them in your system\'s notification settings.'
        },
        permissionUnsupported:       { browser: 'Browser notifications are not supported on this device', app: 'System notifications are not available on this device' },
        permissionTestFailed:        { browser: 'Permission was granted but the test notification failed. Your browser may be blocking notifications.', app: 'Permission was granted but the test notification failed. Your system may be blocking notifications for miniCycle.' },
        browserNotificationsDisabled: { browser: 'Browser notifications disabled', app: 'System notifications disabled' },
        configureTooltip:{ touch: 'Tap to configure reminder settings', pointer: 'Click to configure reminder settings' },
        indefinitely:    'Remind Indefinitely?',
        count:           'Number of Times:',
        every:           'Every:',
        minutes:         'Minutes',
        hours:           'Hours',
        days:            'Days',
        // When reminders can reach you, said where the settings are. Shown on
        // the web, in the desktop app and in the Chrome extension; the phone
        // apps have nothing to explain (theirs arrive with the app closed).
        webOnlySummary:  {
            browser:   'Reminders on the web',
            desktop:   'Reminders in the desktop app',
            extension: 'Reminders in the Chrome extension'
        },
        webOnlyNote:     {
            browser:   'On the web, reminders fire only while miniCycle is open in a tab. The iOS and Android apps schedule them with the system, so they arrive even when the app is closed.',
            desktop:   'Reminders arrive only while the miniCycle window is open. The iOS and Android apps schedule them with the system, so they arrive even when the app is closed.',
            extension: 'With Browser Notifications on, reminders and due-date notices arrive even when the side panel is closed, as long as Chrome is running. With it off, they show only while the panel is open.'
        },
        bellNote:        'Reminders only cover tasks with the 🔔 button on.',
        // Under the notifications switch while Task Timer is added (its catalog
        // systemNoticeNoteKey): the Timer's notice follows the same switch.
        timerNote:       {
            browser:   'Also used by the Task Timer: a notification when a Timer reaches 0:00 while miniCycle is in the background. The tab must stay open.',
            app:       'Also used by the Task Timer: a notification when a Timer reaches 0:00 while your phone is locked or miniCycle is closed.',
            desktop:   'Also used by the Task Timer: a notification when a Timer reaches 0:00 while the miniCycle window is in the background. The window must stay open.',
            extension: 'Also used by the Task Timer: a notification when a Timer reaches 0:00, even with the side panel closed, as long as Chrome is running.'
        },
        // Folded under Enable Due Date Notifications. Describes dueDates.js as it
        // is: remindOverdueTasks runs once after boot (afterApp hook) and after a
        // task is added; the due-soon banner comes from the due-date picker when
        // the date is within three days; both are in-app banners via
        // showNotification, never the Notification API or the native series.
        // Under the due-date switch, always shown (Dec 2026, the owner's call:
        // "Enable Due Date Notifications" reads as a notification setting, and
        // the button it adds was only said inside the folded note below).
        dueDatesButtonNote: 'Also adds the due-date button to this routine\'s {taskWord}.',
        dueDatesNoteSummary: 'How these differ from task reminders',
        dueDatesNote:    {
            browser: 'Due-date notices cover every task with a due date, no 🔔 needed, and setting a first due date switches them on. They do not follow the reminder schedule. You get a banner when miniCycle opens with overdue tasks and when you set a due date within three days; with Browser Notifications on, you also get one at the task\'s due time (9:00 on the due day if it has none) while miniCycle is open in a tab.',
            app:     'Due-date notices cover every task with a due date, no 🔔 needed, and setting a first due date switches them on. They do not follow the reminder schedule. You get a banner when miniCycle opens with overdue tasks and when you set a due date within three days; with System Notifications on, you also get one at the task\'s due time (9:00 on the due day if it has none), even when the app is closed.',
            desktop:   'Due-date notices cover every task with a due date, no 🔔 needed, and setting a first due date switches them on. They do not follow the reminder schedule. You get a banner when miniCycle opens with overdue tasks and when you set a due date within three days; with System Notifications on, you also get one at the task\'s due time (9:00 on the due day if it has none) while the miniCycle window is open.',
            extension: 'Due-date notices cover every task with a due date, no 🔔 needed, and setting a first due date switches them on. They do not follow the reminder schedule. You get a banner when miniCycle opens with overdue tasks and when you set a due date within three days; with Browser Notifications on, you also get one at the task\'s due time (9:00 on the due day if it has none), even when the side panel is closed, as long as Chrome is running.'
        },

        // "Next reminder" summary line in the reminders modal (renderNextReminderSummary).
        // Mirrors the recurring panel's next-occurrence line, worded for reminders.
        nextUnderMinute:  'Next reminder in less than a minute',
        nextIn:           'Next reminder in {count} {unit}',
        nextTomorrow:     'Next reminder tomorrow at {time}',
        nextWeekday:      'Next reminder {weekday} at {time}',
        nextDate:         'Next reminder {date} at {time}',
        nextMinuteUnit:   { one: 'minute', other: 'minutes' },
        nextHourUnit:     { one: 'hour', other: 'hours' },
        nextDayUnit:      { one: 'day', other: 'days' },
        summaryTasks:     '{count} {taskWord} flagged',
        summarySent:      '{sent} of {total} sent',
        summaryNoTasks:   'No tasks have the 🔔 on yet, so nothing will fire.',
        summaryAllSent:   'All {total} reminders have been sent. Change the schedule to start a new round.'
    },

    // ========================================================================
    // 25. GAMES PANEL
    // ========================================================================

    games: {
        title:       'Games',
        description: 'Try to complete tasks in the correct order as fast as you can!',
        play:        'Play Whack-a-Order'
    },

    // ========================================================================
    // 26. FEEDBACK MODAL
    // ========================================================================

    feedback: {
        title:         'Provide Feedback',
        // A rating, a message, or both is a valid submission; the form did not
        // say so until a submit failed (Nov 2026 QA report).
        description:   'We appreciate your feedback! Choose a star rating, write a message, or both.',
        placeholder:   'Write your feedback here (optional if you choose a star rating)...',
        email:         'Your Email (optional)',
        emailLabel:    'Your email (optional)',
        feedbackLabel: 'Your feedback',
        closeAria:     'Close feedback modal',
        submit:        'Submit',
        thanks:        'Thank you for your feedback!',
        sending:       'Sending...',
        errorSend:     'Error sending feedback. Please try again.',
        errorNetwork:  'Network error. Please try again later.',
        minLength:     'Please enter at least 10 characters.',
        // ---- Rating (optional star rating inside the feedback form) ----
        ratingLabel:    'How would you rate miniCycle?',
        ratingStarAria: 'Rate {n} of 5',
        ratingPrompt1:  "We're sorry to hear that. How can we improve?",
        ratingPrompt2:  'Thanks for the feedback. What could be better?',
        ratingPrompt3:  'Thanks! What would make it even better?',
        ratingPrompt4:  'Great! What do you love about miniCycle?',
        ratingPrompt5:  "Awesome! We're glad you're enjoying miniCycle!",
        tagsLabel:      'What stands out? (optional)',
        tagEasyToUse:   'Easy to Use',
        tagHelpful:     'Helpful',
        tagBeautiful:   'Beautiful Design',
        tagFast:        'Fast & Smooth',
        tagOrganized:   'Keeps Me Organized',
        tagMotivating:  'Motivating',
        previousRating: 'You previously rated {stars} of 5 on {date}',
        minLengthOrRate: 'Please pick a star rating or enter at least 10 characters.',
        // The email is optional, but one that is entered must be an address:
        // "test123@" went through (the form is novalidate) — Nov 2026 QA report.
        emailInvalid:    'Please enter a valid email address, or leave it empty.',
        // The form posts straight to Web3Forms, which keeps every copy: the same
        // feedback could be sent again and again (Nov 2026 QA report).
        alreadySent:     'Thanks, we already received this feedback.',
        tooSoon:         'Please wait a moment before sending more feedback.'
    },

    // ========================================================================
    // 27. THEMES PANEL
    // ========================================================================

    themes: {
        title:    'Theme Settings',
        darkMode: 'Dark Mode'
    },

    // ========================================================================
    // 28. HISTORY PANEL
    // ========================================================================

    history: {
        title:                'History',
        clearedTasks:         'Cleared Tasks',
        achievements:         'Achievements',
        events:               'Events',
        clearAll:             'Clear All',
        resetRoutineProgress: 'Reset Routine Progress',
        recreateSelected:     'Recreate Selected ({count})',
        recreateTasks:        'Recreate Tasks',
        noHistoryYet:         'No history yet',
        noHistoryHint:        'Complete cycles or clear tasks to see history here',
        noClearedTasks:       'No cleared tasks',
        noClearedHint:        'Tasks you clear will appear here',
        highPriority:         'Priority',
        hasDueDate:           'Due',
        hasReminders:         'Reminders',
        isRecurring:          'Recurring',
        deleteOnComplete:     'Clear on Complete',
        clearedInCycleMode:   'Cycle Mode',
        clearedInToDoMode:    'To-Do Mode',
        dateToday:            'Today',
        dateYesterday:        'Yesterday',
        dateEarlier:          'Earlier',
        cycleCompleted:       'Cycle Completed',
        // Manual-vs-button breakdown on a cycle completed with unchecked tasks.
        // {action} is the Complete Cycle button's own label, so the two always
        // agree — including under a vocabulary lens, which renames both.
        checkedByYou:         'Checked off',
        completedByButton:    'Completed by {action}',
        andMoreTasks:         '+{count} more',
        // One-line summaries for the all-or-nothing cases, so a 20-task routine
        // does not print 20 names to say one thing.
        allByButton:          'All {count} {noun} completed by {action}',
        allCheckedOff:        'All {count} {noun} checked off',
        // To-Do mode: which tasks the Clear button removed.
        clearedTaskNames:     'Cleared',
        tasksCleared:         'Tasks Cleared',
        cycleReset:           'Cycle Reset',
        achievementUnlocked:  'Achievement Unlocked',
        taskAdded:            'Task Added',
        taskDeleted:          'Task Deleted',
        taskEdited:           'Task Edited',
        recurringTasksRemoved: 'Recurring {tasks} Removed',
        recurringTasksReturned: { one: 'Recurring {taskTitle} Returned', other: 'Recurring {tasks} Returned' },   // the schedule brought it back (recurringWatcher)
        // Still in the list when due again, so the schedule unchecked it (recurringWatcher, Dec 2026)
        recurringTasksUnchecked: { one: 'Recurring {taskTitle} Unchecked', other: 'Recurring {tasks} Unchecked' },
        tasksRemovedOnReset:  'Tasks Removed on Reset',
        // The daily auto-uncheck (dailyResetManager): a scheduled action, logged so
        // it can be found after its notice is gone (Dec 2026).
        tasksAutoUnchecked:   'Tasks Auto-Unchecked',
        autoUncheckedDetail:  '{count} {taskWord} unchecked at {time}, as scheduled',
        taskPrioritySet:           'Priority Assigned',
        taskPriorityRemoved:       'Priority Removed',
        taskPriorityColorChanged:  'Priority Color Changed',
        themeChanged:         'Theme Changed',
        undo:                 'Undo',
        redo:                 'Redo',
        recreate:             'Recreate',
        clearedTotal:         'cleared total',
        showingRecent:        'Showing last {count} ({days} days)',
        recurringNote:        'Cleared {taskWord} set to recur are not included in this list. They will reappear in your routine on their schedule.',
        viewRecurring:        'View recurring settings'
    },

    // ========================================================================
    // 29. BOOT & SYSTEM MESSAGES
    // ========================================================================

    boot: {
        loadingApp:       'Loading miniCycle...',
        // First visible boot beat (2%). NOT "Connecting..." — this is a
        // local-only app whose launch screen must not imply a server
        // (drift-review D-06).
        gettingReady:     'Getting ready...',
        loadingModules:   'Loading modules...',
        checkingUpdates:  'Checking for updates...',
        loadingCore:      'Loading core...',
        startingSystems:  'Starting systems...',
        loadingFeatures:  'Loading features...',
        startingUp:       'Starting up...',
        ready:            'Ready!',
        importingRoutine: 'Importing routine...',
        restoringBackup:  'Restoring your backup...',   // the loader across the reload that finishes a restore
        unableToLoad:     'Unable to Load',
        havingTrouble:    'Having trouble loading...',
        retrying:         'Retrying automatically...',
        clearing:         'Clearing...',
        clearCache:       'Clear Cache & Reload',
        tryAgain:         'Try Again',
        useLite:          'Use Lite Version',
        failedAt:         'Failed at: {phase} (attempt {number})',
        appUpdated:       'App updated! Cache refreshed automatically.',
        backupData:       'Back Up My Data',
        backupSaved:      'Backup saved ({count} items)',
        backupFailed:     'Backup failed — see console',
        reportProblem:    'Report Problem',
        updatingToLatest: 'Updating to latest version...',
        updatingDetail:   'This only takes a moment.',
        // Version line on the updating overlay. `updatingFromTo` is the normal case
        // (both versions known); `updatingFromOnly` covers the cache-recovery paths,
        // which know the build that is running but not yet what the server will serve.
        updatingFromTo:   'Version {from} → {to}',
        updatingFromOnly: 'Currently on version {from}',
        dataRestored:     'Data restored after interrupted test run',
        updateAvailable:  'Update Available!',
        oldCachedVersion: 'Your browser has an old cached version.',
        dismiss:          'Dismiss',
        refreshIOS:       'Scroll down and release to refresh, or close and reopen the app.',
        refreshAndroid:   'Pull down to refresh, or clear browser data in Settings.',
        refreshMac:       'Press Cmd+Shift+R to hard refresh.',
        refreshOther:     'Press Ctrl+Shift+R to hard refresh.',
        previewSelect:    'Select a routine to preview',

        // Error descriptions (orchestrator boot failures)
        errorCachedFile:    'A cached file is outdated',
        suggestClearCache:  { browser: 'Clear browser cache and reload', app: 'Close and reopen miniCycle, or update it' },
        errorNetwork:       'Network connection issue',
        suggestCheckInternet: 'Check your internet connection',
        errorTimeout:       '{phase} took too long',
        suggestRetryOrLite: 'Try again or use Lite version',
        errorStorage:       'Storage access problem',
        suggestClearSiteData: { browser: 'Clear site data in browser settings', app: 'Free up space on your device, then reopen miniCycle' },
        errorGeneric:       'Something went wrong during startup',
        suggestRefresh:     { browser: 'Try refreshing or clearing cache', app: 'Close and reopen miniCycle' },
        errorOffline:       'You appear to be offline',
        suggestReconnect:   'Connect to the internet and try again, or use Lite version'
    },

    // ========================================================================
    // 29b. FIRST-RUN CHOICE SCREEN
    // Canonical copy for the three-choice first-run screen. NOTE: the screen is
    // static HTML baked into miniCycle.html and painted PRE-BOOT (getLabel isn't
    // available yet), so these keys are NOT read at runtime today — the HTML
    // duplicates them. They live here as the single source of truth for i18n
    // (see I18N_LANGUAGE_PACK_PLAN.md): when a build/i18n step lands, it can
    // inject the active-language values into the baked HTML from these keys.
    // Keep this block and the HTML in sync until then.
    // ========================================================================
    firstRun: {
        wordmark:    'miniCycle',
        descriptor:  'Routine Checklist Manager',
        headline:    'Complete. Cycle. Repeat.',
        tagline:     'Reusable checklists that reset on completion.',
        tipHeader:   'Tip',
        createBtn:   'Create My First Routine',
        sampleBtn:   'Load a Sample Routine',
        learnBtn:    'Show How Cycles Work',
        busyCreate:  'Setting up your routine…',
        busySample:  'Loading samples…',
        busyLearn:   'Starting the tour…',
        liteHint:    'Taking a while? Try the Lite version →'
    },

    // ========================================================================
    // 30. PAGE METADATA
    // ========================================================================

    meta: {
        title:       'miniCycle - Turn Your Routine Into Progress',
        description: 'miniCycle is a routine workflow companion that turns repeatable tasks into effortless cycles. Track progress, build momentum, and manage daily routines with auto-cycling task lists.'
    },

    // ========================================================================
    // 31. FOOTER
    // ========================================================================

    footer: {
        // Static buttons in miniCycle.html (data-label-*-key; themeManager's label sweep)
        feedbackAria: 'Open feedback modal',
        feedbackTitle: 'Send us feedback',
        privacyPolicy:  'Privacy Policy',
        termsOfService: 'Terms of Service',
        feedback:       'Feedback',
        productName:    'miniCycle'
    },

    // ========================================================================
    // 32. ONBOARDING
    // ========================================================================

    onboarding: {
        skip:    'Skip',
        back:    'Back',
        next:    'Next',
        start:   'Let\'s Go!',
        title:   'Welcome to miniCycle',
        stepOf:  '{current} of {total}',
        step1Title:  'Welcome to miniCycle!',
        step1Desc1:  'Manage routines you repeat — daily, weekly, or multiple times a day.',
        step1Desc2:  'Complete your routine and watch your cycle count grow!',
        step2Title:  'How Cycles Work',
        step2Desc:   'Complete all tasks in your routine to finish a cycle — then they automatically reset!',
        step2Task1:  'Morning jog',
        step2Task2:  'Read 10 pages',
        step2Task3:  'Drink water',
        step2TryIt:  'Try it yourself!',
        step2Choice: 'Try completing cycles yourself, or continue to the next step.',
        step2ActiveHint: { touch: 'Try tapping all tasks to complete cycles. Continue to the next step when you\'re ready.', pointer: 'Try clicking all tasks to complete cycles. Continue to the next step when you\'re ready.' },
        step2CycleComplete: 'Cycle complete!',
        step2Cycles: 'Cycles',
        step3Title:  'You\'re All Set!',
        step3Desc1:  'Whenever you see \'Start Tour,\' you can get a quick walkthrough of that part of the app.',
        step3Desc2:  '',
        step3TourPrompt: 'Take a quick tour?',
        step3TourBtn: 'Start Tour'
    },

    // ========================================================================
    // 33. ACCESSIBILITY
    // ========================================================================

    accessibility: {
        skipToContent: 'Skip to main content',
        // Each of these sits in a colour row whose visible <label for=…> names
        // the COLOR input beside it, leaving the on/off switch itself unnamed —
        // a screen reader announced only "checkbox, checked". Found Aug 2026 by
        // adding personalization to the a11y gate.
        toggleCheckboxFill:     'Apply a custom checkbox fill colour',
        toggleCheckboxEmpty:    'Apply a custom empty checkbox colour',
        badgeCoinSpin: 'Achievement badge coin, use arrow keys to spin',
        routineTitle: 'Routine name',
        // Spoken when the quick dark-mode button flips. The button's only state
        // cue was its emoji (🌙 / ☀️), which aria-label overrides — so a screen
        // reader had no way to know dark mode had turned on or off.
        darkModeOn: 'Dark mode on',
        darkModeOff: 'Dark mode off',
        taskCompleted: 'Task completed: {name}',
        // The routine progress bar's tooltip and spoken value (cycleCompletion).
        routineProgress: '{done} of {total} {taskWord} done ({percent}%)',
        taskUncompleted: 'Task uncompleted: {name}',
        cycleCompleted: 'Cycle completed',
        tasksCleared: 'Tasks cleared',
        // Spoken after a ▲▼ or Alt+arrow move: the name and the new place among
        // the rows on screen ("moved up" alone left the user to guess where).
        taskMovedTo: 'Moved {name} to position {position} of {total}',
        taskMoveAtTop: '{name} is already at the top',
        taskMoveAtBottom: '{name} is already at the bottom',
        taskMoveCompletedLocked: 'Completed tasks in the dropdown keep their order and cannot be moved',
        editRoutineName: 'Edit routine name',
        editPresetName: 'Edit preset name',
        taskAdded: 'Task added: {name}',
        // Routine-level context changes. Creating, switching or renaming replaces
        // the whole task list and the title, and none of it was announced —
        // the title is a contenteditable whose aria-label names the FIELD
        // ("Routine name"), never the value, so a screen-reader user's entire
        // context could change in silence (measured Sep 2026).
        routineCreated: 'Routine created: {name}',
        routineSwitched: 'Switched to routine: {name}',
        routineRenamed: 'Routine renamed to: {name}',
        // A recurring task the watcher put back while the app was open. Visually
        // silent by design, and until Nov 2026 spoken only as the whole task list
        // re-entering a live region — never which task came back.
        recurringTasksBack: 'Recurring {taskWord} back: {names}',
        recurringTasksBackCount: '{count} recurring {taskWord} back',
        taskViewOpened: 'Routine view opened',
        statsPanelOpened: 'Stats panel opened',
        focusTaskPanelOpened: 'Task view opened',
        dayNumber: 'Day {day}',
        dragHandleTaskCard:      'Drag handle, task card group',
        dragHandleCompleteCycle: 'Drag handle, complete cycle button',
        dragHandleAddTask:       'Drag handle, add {taskOne} input',
        dragHandleQuickActions:  'Drag handle, quick actions panel',
        dragHandleStatusBubble:  'Drag handle, status bubble',
        dragHandleKeys:          'Arrow keys move it, Shift for fine steps, Enter puts it back, Escape leaves.',
        dragHandleMouse:         'Double-click puts it back.',
        // Its hover tooltip: the handle's name, then the keys (both resolved labels).
        dragHandleTitle:         '{name}. {mouse} {keys}',
        dropToDock:              'Drop to dock'
    },

    // ========================================================================
    // 34. PULL TO REFRESH
    // ========================================================================

    pullRefresh: {
        pull:    'Pull to refresh',
        release: 'Release to refresh',
        refreshing: 'Refreshing...'
    },

    // ========================================================================
    // 35. HELP WINDOW
    // ========================================================================

    help: {
        welcome:           'Welcome to miniCycle!',
        welcomeBack:       'Welcome back to miniCycle!',   // a returning user: the app opened on saved data
        // {tasks} "Habits", {taskWord} "habits", {taskOne} "habit", {cycleOne}
        // "check-in", {completeButton} / {clearButton}: the active theme's words,
        // filled by labels/themeWords.js (helpWindowManager passes them).
        modeAutoShort:     '{tasks} automatically reset when all are completed.',
        modeManualShort:   { touch: '{tasks} only reset when you tap the {completeButton} button.', pointer: '{tasks} only reset when you click the {completeButton} button.' },
        modeTodoShort:     { touch: 'Completed {taskWord} are removed when you tap {clearButton}.', pointer: 'Completed {taskWord} are removed when you click {clearButton}.' },
        cycleComplete:     'Cycle Complete! Tasks reset.',
        tasksCleared:      '{count} {taskWord} cleared!',
        // A To-Do Clear that took recurring tasks too (helpWindowManager
        // showTasksClearedMessage): one line, its parts joined by
        // clearedPartSeparator — "1 task cleared · 1 recurring task will return
        // on schedule". The cleared count leaves the recurring ones out, as
        // Stats does; until Dec 2026 the window said "2 tasks cleared!" while
        // Stats said 1, and the reason came in a second message (a review).
        tasksClearedPart:  { one: '{count} {taskOne} cleared', other: '{count} {taskWord} cleared' },
        recurringReturnPart: { one: '{count} recurring {taskOne} will return on schedule', other: '{count} recurring {taskWord} will return on schedule' },
        // Paused in the Recurring panel: it will NOT come back on its own.
        recurringPausedPart: { one: '{count} recurring {taskOne} is paused', other: '{count} recurring {taskWord} are paused' },
        clearedPartSeparator: '·',   // set between spaces by the renderer
        addFirstTask:      'Add your first task to get started!',
        allComplete:       'All {taskWord} complete!',
        // After allComplete in Manual Cycle / To-Do: the button to press, by the
        // name it has on screen ({button}: Home View's, or Focus View's round one).
        allCompleteNextCycle: { touch: 'Tap {button} to start the next {cycleOne}', pointer: 'Click {button} to start the next {cycleOne}' },
        allCompleteNextTodo:  { touch: 'Tap {button} to clear them', pointer: 'Click {button} to clear them' },
        tasksRemaining:    '{remaining} {taskWord} remaining',
        clearFirst:        'Clear your first completed {taskOne}!',
        completeFirst:     'Complete your first {cycleOne}!',
        progressCycles:    '{count} {cycleWord} completed',
        progressCleared:   '{count} completed {taskWord} cleared',
        customizerTip:     'Press the +/- button to add or remove {taskOne} option buttons',
        // First-use notices (boot-sw.js → helpWindowManager.showNotice), browser tab only
        noticeOfflineReady: 'miniCycle now works offline',
        noticeInstall:      'Install miniCycle for offline access and faster loading',
        // Help-window tip when the pointer rests on the Focus View exit button
        // (inward brackets): names what the icon does, once per page load.
        focusExitTip:      'This button leaves Focus View and returns to Home View.',
        recurringRemoved:  'Recurring {taskWord} removed — they\'ll return on schedule',
        // The window's accessible name, and its recall control: a tap on the
        // window (or this button, for keyboard and screen readers) dismisses the
        // message showing, or brings the last one back.
        windowLabel:       'Help information',
        recallAction:      'Show the last message again',
        dismissAction:     'Dismiss this message',
        // While a plugin offers a line to rest on (Task Timer's cycle time), a
        // tap steps on: that line, the task count and size, the last message.
        showStatusAction:      'Show the task count and size',
        showPluginLineAction:  'Go back to the timer',
        // Rotating tips (helpWindowManager): shown now and then while the user is
        // idle. The rest of the pool is the "helpWindow" list in loading-tips.json.
        tipRecall:         { touch: 'Missed a message? Tap here to see the last one again.', pointer: 'Missed a message? Click here to see the last one again.' },
        tipDragNotifications: 'You can drag a notification anywhere, and miniCycle remembers the spot.',
        // Offered only where they are true: helpWindowManager's
        // LABEL_ROTATING_TIPS says on which device, setting and view.
        tipTaskButtonsThreeDots: { touch: 'Tap ⋮ on a {taskOne} for its buttons: edit, priority, delete and more.', pointer: 'Click ⋮ on a {taskOne} for its buttons: edit, priority, delete and more.' },
        tipTaskButtonsHover:     'Hover over a {taskOne} to show its buttons: edit, priority, delete and more.',
        tipTaskButtonsLongPress: 'Long-press a {taskOne} to show its buttons: edit, priority, delete and more.',
        tipIconNames:            'Not sure what an icon does? Press and hold it to see its name without using it.',
        tipSearch:               { touch: 'Long list? Tap the search button to filter it down to the {taskWord} you need.', pointer: 'Long list? Click the search button to filter it down to the {taskWord} you need.' },
        tipTaskTimer:            'See how long your routine takes: add the Task Timer from the menu, under Rewards & Extras, then Plugins.',
        tipFocusShortcut:        '{focusKeys} turns Focus View on or off.',
        tipUndoShortcuts:        'Made a mistake? {undoKeys} undoes and {redoKeys} redoes, up to {steps} steps in each routine.',
        tipFocusMove:            { touch: 'On the Task tab, swipe up or down on the card, or use ‹ ›, to look at other {taskWord}.', pointer: 'On the Task tab, use ‹ › to look at other {taskWord}.' },
        tipFocusLeave:           { touch: 'The ✕ in the top-left corner takes you back to Home View.', pointer: 'Press Esc twice, or the ✕ in the top-left corner, to go back to Home View.' },
        tipFocusMenu:            'Everything for Focus View is in the ⋯ menu at the top right: routines, dark mode, themes and more.',
        tipFocusTaskTab:         { touch: 'The Task tab shows one {taskOne} at a time. Tap here to open it.', pointer: 'The Task tab shows one {taskOne} at a time. Click here to open it.' },
        // Once, the first time the Task tab is there (Focus View, after the
        // first-run introduction), unless the user opens it first. A tap opens it.
        noticeTaskTab:           { touch: 'Try the Task tab: it shows one {taskOne} at a time. Tap here to open it.', pointer: 'Try the Task tab: it shows one {taskOne} at a time. Click here to open it.' }
    },

    // ========================================================================
    // 36. ICONS
    // ========================================================================
    // Emoji/icon constants used throughout the UI.
    // Centralised here so contextual lenses can override them in the future.
    // Access via getIcon(key) from labelResolver.js — NOT via getLabel() directly.

    icons: {
        // Cycle/task state — lens-overridable
        cycleComplete:  '✔',
        celebrate:      '🎉',
        milestoneTrail: '🚀',

        // Routine modes and recurring tasks are SVGs, not emoji: 'mode-auto' /
        // 'mode-manual' / 'mode-todo' / 'repeat' in the ICONS registry
        // (utils/icons.js).

        // Theme identifiers
        themeOcean:     '🌊',
        themeStar:      '🌟',
        themeDefault:   '⭐',

        // Unlock states
        unlocked:       '🔓',
        locked:         '🔒',
        game:           '🎮'

        // Notifications, section headers and modal titles draw SVGs from the
        // ICONS registry (utils/icons.js), not these emoji.
        // Vocabulary themes override cycleComplete / celebrate / badge in
        // their own `icons` block (labels/themes.js); nothing for them here.
    },

    // ========================================================================
    // 36b. DIAGNOSTIC FINDINGS (testing/diagnosticChecks.js; drawn by
    // testing-modal-diagnostics.js). Each finding says what was found; its
    // fix* says what to do. Plain words, not theme words: this is the report a
    // user reads, or sends, when something is wrong.
    // ========================================================================

    diagnostic: {
        heading:             'Full diagnostic',
        watching:            'Checking for other tabs ({seconds} seconds)…',
        verdictHealthy:      'Healthy: every check passed',
        verdictProblems:     { one: '{count} problem found', other: '{count} problems found' },
        verdictWarnings:     { one: '{count} thing to look at', other: '{count} things to look at' },
        levelProblem:        'Problem',
        levelWarning:        'Look at',
        levelOk:             'OK',
        fixPrefix:           'What to do: {fix}',
        // This tab and other tabs
        tabConnected:        'This tab is connected to your saved data',
        tabNotConnected:     'This tab is not connected to your saved data: it was cleared or replaced in another tab, so nothing you do here is saved',
        tabNoData:           'Nothing is saved yet (a first launch)',
        tabClearedElsewhere: 'Your data was cleared in another tab after this tab opened: what this tab shows is out of date',
        otherTabsQuiet:      'No other tab saved during the {seconds}-second check',
        otherTabsSome:       { one: 'Another tab saved once during the check: normal if you are using it there', other: 'Another tab saved {count} times during the check: normal if you are using it there' },
        otherTabsLoop:       'Your saved data was rewritten {count} times in {seconds} seconds by other tabs: they are overwriting each other',
        // Saved data
        noRoutines:          'No routines yet',
        dataSound:           { one: 'Your routine is sound', other: 'All {count} routines are sound' },
        noOpenRoutine:       'No routine is open, so tasks cannot be added',
        openRoutineMissing:  'The routine marked as open is not in your data, so tasks cannot be added',
        routineKeyMismatch:  { one: '1 routine is filed under a key that is not its id', other: '{count} routines are filed under a key that is not their id' },
        routineNoTitle:      'A routine has no name ({routine})',
        routineTasksBroken:  '"{routine}" has a broken task list',
        taskNoId:            { one: '"{routine}": 1 task has no id', other: '"{routine}": {count} tasks have no id' },
        taskDuplicateIds:    { one: '"{routine}": 1 task shares its id with another', other: '"{routine}": {count} tasks share an id with another' },
        taskNoText:          { one: '"{routine}": 1 task has no name', other: '"{routine}": {count} tasks have no name' },
        templateNoName:      { one: '"{routine}": 1 recurring task has no name (it returns as "Untitled Task")', other: '"{routine}": {count} recurring tasks have no name (they return as "Untitled Task")' },
        taskBadPriority:     { one: '"{routine}": 1 task has an unknown priority', other: '"{routine}": {count} tasks have an unknown priority' },
        taskBadClearing:     { one: '"{routine}": 1 task has broken clearing settings', other: '"{routine}": {count} tasks have broken clearing settings' },
        // Format and storage
        schemaCurrent:       'Data format {version}, the current one',
        schemaOld:           'Data format {version}; this version of the app uses {current}',
        tasksOldFormat:      { one: '1 task is in an older format', other: '{count} tasks are in an older format' },
        storageOk:           'Storage {percent}% used',
        storageTight:        'Storage {percent}% used: nearly full',
        // What to do
        fixRefreshTab:       'Refresh this tab.',
        fixCloseOtherTabs:   'Close the other miniCycle tabs, then refresh this one.',
        fixOpenRoutine:      'Run Repair Corrupted Data, or open a routine from Routines.',
        fixNextLaunch:       'Nothing: the app fixes this the next time it starts.',
        fixOpenToRepair:     'Nothing: the app fixes this when the routine is next opened.',
        fixRepair:           'Run Repair Corrupted Data.',
        fixRename:           'Rename the routine from Routines.',
        fixRecurringPanel:   'Open Recurring Tasks for that routine and remove or rename the "Untitled Task".',
        fixStorage:          'Export routines you no longer use, then delete them.',
        // Repair and analysis
        repairNotConnected:  'This tab is not connected to your saved data, so nothing could be checked or repaired. Refresh this tab, then run the repair again.',
        repairNotSaved:      'The repair could not be saved: this tab is not ready. Refresh it, then run the repair again.',
        repairDuplicateId:   'Gave "{task}" in "{routine}" its own id (it shared one with another task)',
        repairOpenedRoutine: 'Opened "{routine}" (no routine was open)',
        repairDone:          { one: 'Made 1 repair', other: 'Made {count} repairs' },
        repairDoneWithTestData: 'Removed {removed} test routine(s), made {count} repairs in all',
        analysisSeeDiagnostic: 'For problems in your data, run Full Diagnostic.',
        analysisHeading:     'What is in your routines',
        analysisRoutines:    { one: '1 routine (Auto Cycle {auto}, Manual Cycle {manual}, To-Do {todo})', other: '{count} routines (Auto Cycle {auto}, Manual Cycle {manual}, To-Do {todo})' },
        analysisTasks:       { one: '1 task, {completed} completed ({percent}%)', other: '{count} tasks, {completed} completed ({percent}%)' },
        analysisRecurring:   { one: '1 recurring task', other: '{count} recurring tasks' },
        analysisPriority:    { one: '1 task with a priority', other: '{count} tasks with a priority' },
        analysisDue:         { one: '1 task with a due date ({overdue} overdue)', other: '{count} tasks with a due date ({overdue} overdue)' },
        analysisReminders:   { one: '1 task with reminders', other: '{count} tasks with reminders' },
        analysisClearing:    { one: '1 task set to clear (Clear on Reset / Marked for Clearing)', other: '{count} tasks set to clear (Clear on Reset / Marked for Clearing)' },
    },

    // Diagnostics window result lines (testing/*.js, utils/consoleCapture.js),
    // one category per tool group. Formatting (bullets, rules, emoji) stays in
    // the code around getLabel().
    diagDebug: {
        // Shared values
        yes:                        'Yes',
        no:                         'No',
        unknown:                    'Unknown',
        notAvailable:               'N/A',

        // Console capture buttons (testing-modal-debug)
        autoCaptureEnabled:         'Auto console capture on. It starts by itself on the next refresh.',
        autoCaptureDisabled:        'Auto console capture off',
        captureUnavailable:         'Console capture is not available',
        migrationErrorsUnavailable: 'Migration error view is not available',
        clearUnavailable:           'Console clear is not available',

        // Debug report
        generatingReport:           'Generating debug report…',
        noStateData:                'No state data available',
        reportHeading:              'Debug report',

        // Browser info
        browserInfoHeading:         {
            browser: 'Browser information:',
            app:     'Device information:'
        },
        userAgent:                  'User agent: {value}',
        platform:                   'Platform: {value}',
        language:                   'Language: {value}',
        cookiesEnabled:             'Cookies enabled: {value}',
        online:                     'Online: {value}',
        viewport:                   'Viewport: {width}x{height}',
        screen:                     'Screen: {width}x{height}',

        // Service worker info
        swInfoHeading:              'Service worker information:',
        swSupported:                'Supported: {value}',
        swRegistered:               'Registered: {value}',
        swScope:                    'Scope: {scope}',
        swState:                    'State: {state}',
        swVersion:                  'Version: {version}',
        swUpdateAvailable:          'Update available: {value}',
        swScriptUrl:                'Script URL: {url}',
        swError:                    'Error: {error}',

        // Service worker update test
        swTestingUpdate:            'Testing service worker update…',
        swNotSupported:             {
            browser: 'Service workers are not supported in this browser',
            app:     'Service workers are not supported here'
        },
        swNotRegistered:            'No service worker registered',
        swRefreshToRegister:        'Refresh the page to register the service worker',
        swFound:                    'Service worker found: {scope}',
        swActivatingUpdate:         'Update available. Activating…',
        swInstalling:               'New service worker installing…',
        swUpdateStarted:            'Update started',
        swRefreshToFinish:          'The page will refresh to finish the update',
        swCheckingUpdates:          'Checking for updates…',
        swCheckDone:                'Update check done',
        swNewVersionInstalled:      'New version found and installed',
        swActivatesOnRefresh:       'It activates on the next refresh',
        swUpToDate:                 'No updates. You\'re on the latest version.',
        swCheckFailed:              'Update check failed: {error}',
        swAccessError:              'Could not reach the service worker: {error}',

        // Captured console logs (consoleCapture)
        noLogsCaptured:             'No console messages captured yet.',
        allLogsHeading:             'All captured console messages',
        capturePeriod:              'Capture period: {start} - {end}',
        totalMessages:              'Total messages: {count}',
        breakdownHeading:           'Message breakdown',
        typeCount:                  { one: '{type}: {count} message', other: '{type}: {count} messages' },
        captureComplete:            { one: 'Console capture complete. {count} message shown.', other: 'Console capture complete. {count} messages shown.' },
        logsCleared:                'All console logs cleared, including the stored buffer',
        readyToCapture:             'Ready to capture new migration activity',

        // Migration messages (consoleCapture)
        noMigrationMessages:        'No migration-related messages found.',
        thisCouldMean:              'This could mean:',
        reasonNoMigration:          'No migration has run yet',
        reasonNoLogging:            'The migration finished without logging',
        reasonCaptureInactive:      'Console capture was off during the migration',
        migrationHeading:           'Migration-related messages',
        timeRange:                  'Time range: {start} - {end}',
        categoryHeading:            '{category} ({count})',
        categoryCriticalErrors:     'Critical errors',
        categoryWarnings:           'Warnings',
        categoryMigrationProgress:  'Migration progress',
        categoryBackupOperations:   'Backup operations',
        categorySuccessMessages:    'Success messages',
        analysisComplete:           { one: 'Analysis complete: found {count} migration-related message', other: 'Analysis complete: found {count} migration-related messages' },
        criticalErrorsDetected:     'Critical errors found. Review the errors above.',
        warningsOnly:               'Warnings found, but no critical errors.',
        noCriticalErrors:           'No critical errors in the migration messages.'
    },

    diagBackup: {
        // List Available Backups
        listHeader:          'Available Backups:',
        groupTest:           'Test Backups (Pre-Test - last 5):',
        groupSession:        'Session Backups (App Opens - last 5):',
        groupAuto:           'Auto-Backups (IndexedDB):',
        groupManual:         'Manual Backups (IndexedDB - max 50):',
        groupLegacy:         'Legacy Backups (localStorage):',
        entryRoutines:       { one: '{date} - {size} KB (1 routine)', other: '{date} - {size} KB ({count} routines)' },
        entryVersion:        '{date} - {size} KB [v{version}]',
        entryNamed:          '{name} ({date}) - {size} KB',
        entryLegacy:         '{date} - {size} KB [{badge}]',
        totalStats:          { one: 'Total: 1 backup ({sizeMb} MB)', other: 'Total: {count} backups ({sizeMb} MB)' },
        idbUnavailable:      'IndexedDB backups unavailable',
        noneFound:           'No backups found',

        // Restore from Backup — selection dialog
        preparing:           'Preparing backup selection...',
        nameTest:            'Test Backup {date}',
        nameSession:         'Session Backup {date}',
        nameAuto:            'Auto-Backup {date}',
        nameLegacy:          'Legacy Manual Backup',
        noneToRestore:       'No backups available to restore',
        badgeAuto:           'AUTO',
        badgeManual:         'MANUAL',
        badgeTest:           'TEST',
        badgeSession:        'SESSION',
        badgeLegacyManual:   'LEGACY MANUAL',
        latest:              'Latest',
        sizeKb:              '{size} KB',
        restoreCancelled:    'Backup restore cancelled',
        foundSummary:        { one: 'Found 1 available backup ({auto} auto, {manual} manual)', other: 'Found {count} available backups ({auto} auto, {manual} manual)' },
        selectPrompt:        'Select a backup above to restore',

        // Restore from Backup — confirmation and restore
        confirmReplace:      'WARNING: This will completely replace all your current miniCycle data!',
        confirmSelected:     'Selected backup: {name}',
        confirmDate:         'Date: {date}',
        confirmType:         'Type: {type} ({storage})',
        confirmProceed:      'Are you absolutely sure you want to proceed?',
        confirmIrreversible: 'This action cannot be undone!',
        confirmDeclined:     'User cancelled restore confirmation',
        restoring:           'Restoring backup: {name}',
        safetyCreating:      'Creating safety backup before restore...',
        nameSafety:          'Pre-Restore Safety Backup {date}',
        safetyCreated:       'Safety backup created',
        safetyFailed:        'Could not create safety backup: {error}',
        undoCleared:         'Cleared undo history',
        undoClearFailed:     'Could not clear undo history: {error}',
        saveTimeoutCleared:  'Cleared pending AppState save timeout',
        stateNullified:      'Nullified AppState.data',
        errorLoadFailed:     'Failed to load backup from IndexedDB',
        errorPayloadInvalid: 'Backup payload failed structural validation — not restored',
        errorPre25:          'Pre-2.5 backup format is no longer supported — nothing restored',
        errorParseFailed:    'Failed to parse backup data',
        restoredToStorage:   'Restored data to localStorage',
        restoredFromLegacy:  'Restored data from localStorage backup',
        liteKeysRestored:    { one: 'Restored 1 lite storage key', other: 'Restored {count} lite storage keys' },
        restoreSuccess:      'Backup restored successfully!',
        reloading:           'Reloading application...',
        restoreFailed:       'Restore failed: {error}',

        // Create Manual Backup
        createStart:         'Creating Manual Backup...',
        managerUnavailable:  'BackupManager not available',
        nameManual:          'Manual Backup {date}',
        namePrompt:          'Enter a name for this backup:',
        createCancelled:     'Backup cancelled - no name provided',
        createSuccess:       'Manual backup created successfully!',
        createName:          'Name: {name}',
        createTotal:         'Total backups: {count}',
        errorCreateFalse:    'Backup creation returned false',
        createFailed:        'Backup failed: {error}',

        // Clean Old Backups
        cleanStart:          'Cleaning Old Backups...',
        cleaned:             { one: 'Cleaned 1 old backup', other: 'Cleaned {count} old backups' },
        remaining:           'Remaining backups: {count}',
    },

    diagTools: {
        // Shared
        appStateNotReady:           'AppState not ready',
        noStateData:                'No state data available',
        unknown:                    'unknown',
        notAvailable:               'N/A',
        moreItems:                  '{count} more',

        // 2.5 -> 2.6 migration dry run
        dryRunHeading:              'Schema 2.5 -> {version} migration dry run (nothing is written):',
        nothingToMigrate:           'Stored schema is {stored} ({kind} for {target}) - nothing to migrate',
        routineKeysNothingToRepair: 'Routine keys: every routine is keyed by its id - nothing to repair',
        routineKeysToRepair:        { one: 'Routine keys: {count} title-keyed routine would be re-keyed at next launch:', other: 'Routine keys: {count} title-keyed routines would be re-keyed at next launch:' },
        dryRunFailed:               'FAILED: {error}',
        routinesRekeyed:            'Routines: {count} re-keyed, active -> {active}',
        activeMapped:               'mapped',
        activeNone:                 'NONE',
        migratedCounts:             'Tasks: {tasks}, recurring templates: {templates}, cleared entries: {entries}',
        priorityLevels:             'Priority levels: {levels}, none {none}',
        defaultPriority:            'Default priority: {priority}',
        priorityNone:               'none',
        checksPass:                 'Checks: live state untouched, no 2.5 keys survive, nothing lost, idempotent - PASS',
        problemLine:                'PROBLEM: {problem}',
        problemLiveModified:        'the LIVE state was modified',
        problemStaleKeys:           { one: '{count} stale 2.5 key survives: {keys}', other: '{count} stale 2.5 keys survive: {keys}' },
        problemTaskCount:           'task count changed: {before} -> {after}',
        problemTaskTexts:           'task texts or order changed',
        problemAutoClear:           { one: '{count} task without a complete autoClear map', other: '{count} tasks without a complete autoClear map' },
        problemInvalidPriority:     { one: '{count} record with an invalid priority', other: '{count} records with an invalid priority' },
        problemActiveRoutine:       'activeRoutineId does not name a routine',
        problemVersionStamp:        'version not stamped on both document and metadata',
        problemNotIdempotent:       'running the migration twice changes the result',
        problemSecondRun:           'second run threw: {error}',

        // Legacy colour theme retirement (dry run)
        themeNothingToRetire:       'Colour theme: no legacy theme - nothing to retire',
        themeRetire:                'Colour theme: legacy "{from}" would be retired at next launch ({outcome})',
        themeOutcomeNothing:        'nothing else changes',
        themeOutcomePreset:         'the {preset} preset is applied',
        themeOutcomeOwnColours:     'the user\'s own colours are kept',
        themeOutcomeDarkMode:       'dark mode is turned on',

        // Routine keys
        routineKeysHeading:         'Routine keys (key -> title, task count; * = active):',
        noTitle:                    'no title',
        taskCount:                  { one: '{count} task', other: '{count} tasks' },
        keyNotId:                   'key is not its id',
        routineKeysSummary:         { one: '{count} routine, {mismatched} not keyed by id', other: '{count} routines, {mismatched} not keyed by id' },

        // App info
        appInfoHeading:             'Application Information:',
        appVersion:                 'App Version: {version}',
        cacheVersion:               'Cache Version: {version}',
        schemaVersion:              'Schema Version: {version}',
        appName:                    'Name: miniCycle',
        developer:                  'Developer: Sparkin Creations',
        dataLastModified:           'Data Last Modified: {date}',
        userAgent:                  'User Agent: {agent}',

        // Storage
        storageHeading:             'Storage Analysis:',
        storageUsed:                'Storage Used: {size}',
        estimatedLimit:             'Estimated Limit: {size}',
        storageUsage:               'Usage: {percent}%',
        keysStored:                 'Keys Stored: {count}',

        // Performance
        perfHeading:                'Performance Information:',
        pageLoadTime:               'Page Load Time: {time}',
        domContentLoaded:           'DOM Content Loaded: {time}',
        dnsLookup:                  'DNS Lookup: {time}',
        serverResponse:             'Server Response: {time}',
        perfUnavailable:            'Performance data not available',
        memoryUsed:                 'Memory Used: {size}',
        memoryLimit:                'Memory Limit: {size}',
        viewport:                   'Viewport: {width}x{height}',

        // Boot timing
        bootTimingHeading:          'BOOT TIMING',
        bootTimingUnavailable:      'Not available (page may have booted before instrumentation, or perf API blocked)',
        bootTimingVersion:          'BOOT TIMING (v{version} · cache {cache})',
        sincePageOpen:              'since page open',
        bootInteractive:            'Interactive',
        bootStarted:                'Boot started',
        bootSequence:               'Boot sequence',
        phaseImports:               'Imports',
        phaseCore:                  'Core',
        phaseFeatures:              'Features',
        phaseUiFinalize:            'UI finalize',
        firstRunHeading:            'FIRST-RUN PERCEPTION',
        choiceShown:                'Choice shown',
        userDecidedIn:              'User decided in',
        perceivedWait:              'Perceived wait',
        afterTapping:               'after tapping',
        realBoot:                   'Real boot',
        bootDoneBeforeTap:          'boot finished before the user picked',
        featuresByPhaseHeading:     'FEATURES BY PHASE',
        topModulesHeading:          'TOP MODULES ({shown} of {count}, ms)',
        colModule:                  'module',
        colTotal:                   'total',
        colImport:                  'imp',
        colInit:                    'init',
        postBootLegend:             'post-boot (loaded after interactive)',
        importTimingNote:           'init exact · imp overlaps — rank, don\'t sum',
        networkHeading:             'NETWORK (this load, JS)',
        colServed:                  'served',
        networkCounts:              'cached {cached} · networked {networked} ({kb}KB)',
        cacheEntries:               { one: '{name}: {count} entry', other: '{name}: {count} entries' },
        swControlling:              'SW controlling',
        swNotControlling:           'SW NOT controlling',
        noCaches:                   'no caches',
        cacheUnavailable:           'cache enumeration unavailable',
    },

    diagMisc: {
        // testing-modal-analysis.js — Export Debug Package
        debugExporting:             'Exporting the debug package…',
        debugExported:              'Debug package exported',
        debugFile:                  'File: {filename}',
        // testing-modal-analysis.js — Repair Corrupted Data
        repairStarting:             'Repairing data issues…',
        repairNoState:              'No data to repair: nothing is loaded in this tab and nothing is saved.',
        testDataEntry:              '"{routine}" (id: {id})',
        repairRemovedTestRoutine:   'Removed the test routine "{routine}"',
        repairCreatedRoutineList:   'Created the missing routine list',
        repairRemovedBrokenRoutine: 'Removed a broken routine ({id})',
        repairFixedTasksArray:      'Fixed the missing task list in "{routine}"',
        repairFixedTitle:           'Gave routine {id} its missing title',
        repairRemovedBrokenTask:    'Removed a broken task at position {index} in "{routine}"',
        repairGeneratedTaskId:      'Gave a task in "{routine}" its missing id',
        repairPlaceholderTaskText:  'Task {id}',
        repairFixedTaskText:        'Fixed the text of task {id}',
        repairFixedCompleted:       'Fixed the missing done state of "{task}"',
        repairFixedActiveRoutine:   'Opened "{routine}" (the open routine no longer existed)',
        repairClearedActiveRoutine: 'Closed the open routine (no routines exist)',
        repairCompleteHeading:      'Data repair complete:',
        repairTotal:                'Total repairs: {count}',
        repairTestDataRemoved:      { one: 'Test data removed: 1 routine', other: 'Test data removed: {count} routines' },
        repairDetailsHeading:       'Repair details:',
        repairBackupName:           'Before data repair',
        repairBackupSaved:          'Backup saved: "{name}"',
        repairAbortedNoBackup:      'Stopped: backups are not available, so nothing was changed.',
        repairAbortedBackupFailed:  'Stopped: the backup failed ({error}), so nothing was changed.',
        repairCancelled:            'Repair cancelled. Nothing was changed.',
        // testing-modal-storage-viewer.js — View Local Storage
        storageEmpty:               'No data found in localStorage',
        storageMaxDepth:            'Maximum depth exceeded',
        storageArrayItems:          { one: 'Array (1 item)', other: 'Array ({count} items)' },
        storageRenderError:         'Could not show this value: {error}',
        // testing-modal-integration.js — Run All Tests
        quickTestHint:              'Runs the full suite and shows a pass/fail summary. Last run: {total} tests in {seconds}s.',
        testsAllPassedHeading:      'ALL TESTS PASSED',
        testsPassedAll:             '{passed}/{total} tests passed (100%)',
        testsBackgroundedHeading:   'THIS RUN WAS BACKGROUNDED — results below may be FALSE.',
        testsBackgroundedBody:      'Hidden tabs pause animation frames and throttle timers, so timing-sensitive tests stall. Run again with this tab kept in front (don\'t switch tabs or apps) before treating anything below as a real bug.',
        testsSomeFailedHeading:     'SOME TESTS FAILED',
        testsIncompleteHeading:     'TESTS INCOMPLETE (timeouts, no real failures)',
        testsPassed:                '{passed}/{total} tests passed',
        testsFailedModules:         'Failed modules:',
        testsTimedOutHeading:       'Timed out, may be incomplete (the count is what rendered; later tests may not have run):',
        testsModuleRendered:        '{name}: {passed}/{total} rendered',
        testsWhileBackgrounded:     'while the tab was in the background',
        testsRerunToConfirm:        'Run again with the tab in front to confirm these.',
        testsSeeSuiteBrowser:       {
            browser: 'See the Test Suite Browser for details.',
            app:     'See the full test suite for details.'
        },
        testsOpeningRunner:         'Opening the test runner (separate origin)…',
        testsRunning:               'Tests running…',
        testsRunnerClosesItself:    'The runner closes by itself when the tests finish.',
        testsTimeout:               'The tests timed out. Closing the runner.',
        durationMinSec:             '{minutes}m {seconds}s',
        durationSec:                '{seconds}s',
        // testing-modal-core.js — browser confirm()/prompt() fallbacks
        confirmFallback:            'Confirm this action?',
        promptFallback:             'Enter a value:'
    },

    // ========================================================================
    // 37. TESTING PANEL UI
    // ========================================================================

    test: {
        // Static buttons in miniCycle.html (data-label-*-key; themeManager's label sweep)
        closeModalAria: 'Close testing modal',
        tabDiagnostics: 'Diagnostics',
        tabDebug: 'Debug Info',
        tabAutomated: 'Automated Tests',
        btnRunHealthCheck: 'Run Full Diagnostic',
        btnCheckDataIntegrity: 'Check Data Integrity',
        btnValidateSchema: 'Validate Schema',
        btnDryRunSchema26: 'Dry-Run 2.6 Migration',
        btnShowRoutineKeys: 'Show Routine Keys',
        btnShowAppInfo: 'Show App Details',
        btnShowStorageInfo: 'Storage Analysis',
        btnShowPerformanceInfo: 'Performance Info',
        btnShowBootTiming: 'Boot Timing',
        btnRunFullAnalysis: 'Run Full Analysis',
        btnExportDebugData: 'Export Debug Package',
        btnRepairData: 'Repair Corrupted Data',
        btnListAvailableBackups: 'List Available Backups',
        btnCreateManualBackup: 'Create Manual Backup',
        btnRestoreFromBackup: 'Restore from Backup',
        btnCleanOldBackups: 'Clean Old Backups',
        btnGenerateDebugReport: 'Generate Debug Report',
        btnViewLocalStorage: 'View Local Storage',
        btnShowServiceWorkerInfo: 'Service Worker Info',
        btnTestServiceWorkerUpdate: 'Test SW Update',
        btnShowBrowserInfo: { browser: 'Browser Capabilities', app: 'Device Capabilities' },
        btnEnableAutoCapture: 'Enable Auto-Capture Mode',
        btnShowAllConsoleLogs: 'Show All Captured Logs',
        btnShowMigrationErrors: 'Show Migration Issues',
        btnClearAllConsoleLogs: 'Clear All Captured Logs',
        btnStopConsoleCapture: 'Stop Auto Capture',
        btnRunAllAutomatedTests: 'Run All Tests',
        btnClearTestResults: 'Clear',
        btnExportTestResults: 'Export Results',
        btnCopyTestResults: 'Copy to Clipboard',
        dragHandle:           ':: Drag to Move ::',
        resultsTitle:         'Test Results - Expanded View',
        resultsGenerated:     'Generated: {timestamp}',
        searchPlaceholder:    'Search in results...',
        searchResults:        'Found {count} matching lines',
        printTitle:           'miniCycle Test Results',
        expandHint:           'Double-click to expand',
        centerHint:           'Double-click to center modal',
        expandedViewHint:     'Double-click to open in expanded view',
        restoreTitle:         'Restore from Backup',
        restoreDescription:   'Choose a backup to restore. Warning: This will replace all current data.',
        confirmRestoreTitle:  'Confirm Restore',
        saveAsFile:           'Save as File',
        clearSelection:       'Clear Selection',
        restoreSelected:      'Restore Selected',
        copy:                 'Copy',
        close:                'Close',
        cancel:               'Cancel',
        restore:              'Restore',
        find:                 'Find',
        print:                'Print',
        // App Diagnostics → Run All Tests: the runner overlay
        runnerTitle:          'Running Tests…',
        runnerInitializing:   'Initializing tests…',
        runnerEstimating:     'Estimating time…',
        runnerKeepOpen:       'Please do not close this window while tests are running',
        runnerTesting:        'Testing:',
        runnerRemaining:      '~{time} remaining',
        runnerAllPassed:      'All tests passed!',
        runnerSomeFailed:     '{count} test(s) failed',
        runnerComplete:       'Tests Complete',
        runnerCompleteFailures: 'Tests Complete (with failures)',
        runnerCompletedIn:    'Completed in {seconds}s'
    }
});

// ============================================================================
// LENS-SENSITIVE KEYS
// Keys that a contextual lens can override (see CONTEXTUAL_THEME_SYSTEM_PLAN.md)
// Format: 'category.key' dot-path strings
// ============================================================================

/** @type {Readonly<Set<string>>} Set of dot-path label keys that vocabulary themes can override */
export const LENS_SENSITIVE_KEYS = Object.freeze(new Set([
    // Core nouns
    'noun.task',
    'noun.aTask',
    'noun.cycle',
    'noun.routine',
    'noun.miniCycle',

    // Mode labels
    'mode.auto',
    'mode.autoDescription',
    'mode.manual',
    'mode.manualDescription',
    'mode.todo',
    'mode.todoDescription',
    'mode.autoTitle',
    'mode.autoDetail',
    'mode.manualTitle',
    'mode.manualDetail',
    'mode.todoTitle',
    'mode.todoDetail',
    'mode.autoToggle',
    'mode.deleteChecked',
    'mode.info',

    // Task actions
    'action.addTask',
    'action.addTaskPlaceholder',
    'action.addTaskTitle',
    'action.addTaskMenu',
    'action.editTaskTitle',
    'action.editTaskMessage',
    'action.editTaskPlaceholder',
    'action.deleteTaskTitle',
    'action.deleteTaskMessage',
    'action.completeAll',
    'action.completeCycleTitle',
    'action.clearCompletedTitle',
    'action.completeCycle',
    'action.clearAllTitle',
    'action.deleteAllTitle',
    'action.clearCompletedTasks',
    'action.markTaskComplete',
    'action.taskItemLabel',
    'action.taskItemRecurring',
    'action.searchTasks',
    'action.searchTasksFiltering',
    'action.searchTasksPlaceholder',

    // Task option buttons
    'taskOption.moveUp',
    'taskOption.moveDown',
    'taskOption.recurring',
    'taskOption.reminders',
    'taskOption.priority',
    'taskOption.edit',
    'taskOption.delete',
    'taskOption.clearOnReset',
    'taskOption.markedForClearing',
    'taskOption.showOptions',
    'taskOption.customize',
    'taskOption.customizeAria',

    // Task options customizer
    'taskOptions.subtitle',
    'taskOptions.thisCycle',
    'taskOptions.coreActions',
    'taskOptions.scheduling',
    'taskOptions.cleanup',
    'taskOptions.highPriority',
    'taskOptions.renameTask',
    'taskOptions.deleteTask',
    'taskOptions.recurringTask',
    'taskOptions.taskReminders',

    // Routine actions
    'routine.create',
    'routine.createTitle',
    'routine.downloadTitle',
    'routine.switchTitle',
    'routine.importTitle',
    'routine.duplicateTitle',
    'routine.switchAria',
    'routine.browseAria',
    'routine.browseShort',
    'routine.untitled',
    'routine.duplicate',

    // Routine switcher
    'switcher.title',
    'switcher.search',
    'switcher.filterAuto',
    'switcher.filterManual',
    'switcher.duplicateRoutine',
    'switcher.renameRoutine',
    'switcher.renameRoutineMessage',
    'switcher.deleteRoutine',
    'switcher.importExternal',
    'switcher.newRoutine',
    'switcher.newRoutineAria',
    'switcher.deleteTitle',
    'switcher.deleteMessage',
    'switcher.noSaved',
    'switcher.noSelectedForDelete',
    'switcher.selectPreview',
    'switcher.sortZA',
    'switcher.sortOldest',
    'switcher.sortLargest',
    'switcher.sortSmallest',

    // Achievements
    'achievement.statCycles',
    'achievement.statCleared',
    'achievement.cyclesNeeded',
    'achievement.tasksNeeded',
    'achievement.threshold',
    'achievement.badgeTooltip',
    'achievement.description',

    // Stats & progress
    'stats.currentRoutine',
    'stats.completion',
    'stats.completionRound',
    'stats.completionTodo',
    'stats.cyclesCompleted',
    'stats.clearedTasks',
    'stats.history',
    'stats.allRoutines',
    'stats.allRoutinesValue',
    'stats.clearedOrCyclesToMilestone',
    'stats.cyclesOrClearedToMilestone',
    'stats.globalDisplay',
    'stats.allRoutinesInfo',
    'stats.progressCircleAria',

    // Notifications
    'notify.taskRenamed',
    'notify.taskDeleted',
    'notify.taskUpdateFailed',
    'notify.taskOrderFailed',
    'notify.taskAddFailed',
    'notify.taskEditFailed',
    'notify.taskDeleteFailed',
    'notify.taskPriorityFailed',
    'notify.taskResetFailed',
    'notify.completeAllFailed',
    'notify.noCompletedToDelete',
    'notify.completedTasksPinned',
    'notify.taskSystemLimited',
    'notify.taskDisplayLimited',
    'notify.featureUnavailable',
    'notify.editUnavailable',
    'notify.deleteUnavailable',
    'notify.priorityUnavailable',
    'notify.cycleComplete',
    'notify.themeUnlocked',
    'unlock.vocabThemeSection',
    'unlock.vocabThemeApplied',
    'notify.noRoutinesFound',
    'notify.noActiveRoutine',
    'notify.positionReset',
    'notify.positionResetFailed',
    'notify.uiUpdateFailed',
    'notify.storageRefreshed',
    'notify.storageRefreshFailed',
    'notify.titleTruncated',
    'notify.renamedTo',
    'notify.routineNameEmpty',
    'notify.taskCharLimit',
    'notify.taskTruncated',
    'notify.taskTextEmpty',
    'notify.recoveredRoutine',
    'notify.taskLimitReached',
    'notify.priorityEnabled',
    'notify.priorityRemoved',
    'notify.priorityColorPicker',
    'notify.priorityHigh',
    'notify.priorityMedium',
    'notify.priorityLow',
    'notify.priorityColorSaved',
    'notify.clearTasksFailed',
    'notify.deleteTasksFailed',
    'notify.noRoutineToSave',
    'notify.recurringDisabled',
    'notify.recurringTurnedOff',
    'notify.recurringRemoveFailed',
    'notify.recurringNoActiveCycle',
    'notify.recurringAdded',
    'notify.recurringAddFailed',
    'notify.specificDatesLimit',
    'notify.recurringNoActiveFound',
    'notify.recurringDataNotFound',
    'notify.recurringNoChecked',
    'notify.progressReset',
    'notify.clearedTasksEmptied',
    'notify.clearedRecreateFailed',
    'notify.selectCycleFirst',
    'notify.selectRoutineFirst',
    'notify.imported',
    'notify.closeNotification',
    'notify.dismissTip',
    'notify.showTip',
    'notify.recurringTipExplanation',
    'notify.recurringStatus',
    'notify.changeSettings',
    'notify.moreOptions',
    'notify.applied',
    'notify.confirmAction',
    'notify.areYouSure',
    'notify.enterValue',
    'notify.settingSaveFailed',
    'notify.debugEnabled',
    'notify.debugDisabled',
    'notify.reducedMotionEnabled',
    'notify.reducedMotionDisabled',
    'notify.highContrastEnabled',
    'notify.highContrastDisabled',
    'notify.fontSizeChanged',
    'notify.notificationsEnabled',
    'notify.notificationsDisabled',
    'notify.recurringDefaultReset',
    'notify.achievementUnlocked',
    'notify.achievementReset',
    'notify.achievementResetCancelled',
    'notify.taskOptionsUpdated',
    'notify.threeDotsDisabledTip',
    'notify.onboardingReset',
    'notify.appNotReady',
    'notify.dataNotAvailable',
    'notify.invalidName',
    'notify.nameExists',
    'notify.routineCopied',
    'notify.allTasksUnchecked',
    'notify.allTasksDeleted',
    'notify.noActiveCycleClear',
    'notify.noActiveCycleDelete',
    'notify.menuLimited',
    'notify.settingsLimited',
    'notify.patternOpacityReset',
    'notify.backupNoData',
    'notify.backupCreated',
    'notify.backupSavedToDocuments',
    'notify.backupRestoreError',
    'notify.restoreNotABackup',
    'notify.restoreRoutineFile',
    'notify.backupRestored',
    'notify.backupReloading',
    'notify.backupCorruptData',
    'notify.factoryResetComplete',
    'notify.factoryResetCancelled',
    'notify.factoryResetPartial',
    'notify.factoryResetBackupFailed',
    'notify.fileTooLarge',
    'notify.importNotARoutine',
    'notify.importBackupFile',
    'notify.tcycNotSupported',
    'notify.importOneFileOnly',
    'notify.importDropMcyc',
    'notify.importDropFile',
    'notify.importReadError',
    'notify.importError',
    'notify.importAppNotReady',
    'notify.importNoStorage',
    'notify.exportSuccess',
    'notify.exportFailed',
    'notify.exportNoData',
    'notify.exportNoActiveCycle',
    'notify.importSuccess',
    'notify.importTruncated',
    'notify.importNameCollision',
    'notify.importWithRecurring',
    'notify.presetNotFound',
    'notify.presetLoaded',
    'notify.presetImported',
    'notify.presetRenamed',
    'notify.presetDeleted',
    'notify.presetCopied',
    'notify.invalidPreset',
    'notify.noRoutineSelected',
    'notify.sampleLoadFailed',
    'notify.creationCancelled',
    'notify.reminderLimited',
    'notify.bgImageRemoved',
    'notify.bgImageRemoveFailed',
    'notify.bgImageSet',

    // Confirmation modals
    'modal.resetTasksTitle',
    'modal.resetTasksMessage',
    'modal.resetTasksConfirm',
    'modal.uncheckedCycleTitle',
    'modal.uncheckedCycleMessage',
    'modal.uncheckedCycleMessageDue',
    'modal.resetProgressTitle',
    'modal.removeRecurringTitle',
    'modal.resetAchievementsTitle',
    'modal.resetAchievementsMessage',
    'modal.resetAchievementsConfirm',
    'modal.duplicateRoutine',
    'modal.duplicateMessage',
    'modal.duplicatePlaceholder',
    'modal.saveCopy',
    'modal.deleteAllTasks',
    'modal.deleteAllMessage',
    'modal.factoryResetTitle',
    'modal.factoryResetMessage',
    'modal.factoryResetMessageWithPlugins',
    'modal.factoryResetConfirm',
    'modal.createRoutineTitle',
    'modal.createRoutineMessage',
    'modal.createRoutinePlaceholder',
    'modal.firstRoutineName',
    'modal.newRoutineName',
    'modal.newRoutineTitle',
    'modal.newRoutineMessage',
    'modal.newRoutinePlaceholder',
    'modal.liteVersionMessage',
    'modal.importModeTitle',
    'modal.importModeMessage',
    'modal.importAsTemplate',
    'modal.importAsTemplateDesc',
    'modal.importWithProgress',
    'modal.importWithProgressDesc',
    'recurring.searchPlaceholder',
    'recurring.searchAriaLabel',
    'recurring.noMatches',
    'recurring.searchResults',
    'recurring.searchResultsOne',
    'recurring.searchCleared',

    // Task options customizer
    'taskOptions.customizeLabel',
    'taskOptions.moveArrowsLabel',
    'taskOptions.threeDotsLabel',
    'taskOptions.clearOnReset',
    'taskOptions.markedForClearing',
    'taskOptions.global',

    // Focus task panel (one-task-at-a-time card — noun-bearing keys themeable)
    'nav.tabTask',
    'focusTask.panelAria',
    'focusTask.indicatorClear',
    'focusTask.indicatorKeep',
    'focusTask.completeTask',
    'focusTask.prevTask',
    'focusTask.nextTask',
    'focusTask.allDone',

    // Focus mode
    'focusMode.enter',
    'focusMode.enterTitle',
    'focusMode.exit',
    'focusMode.exitTitle',
    'focusMode.enterAria',
    'focusMode.exitAria',
    'focusMode.activated',
    'focusMode.deactivated',
    'focusMode.modeAutoName',
    'focusMode.modeManualName',
    'focusMode.modeTodoName',
    'focusMode.createRoutine',
    'focusMode.cycleActionLabel',
    'focusMode.clearActionLabel',

    // Feedback
    'feedback.sending',
    'feedback.errorSend',
    'feedback.errorNetwork',

    // Onboarding
    'onboarding.skip',
    'onboarding.back',
    'onboarding.next',
    'onboarding.start',
    'onboarding.title',

    // Accessibility
    'accessibility.skipToContent',
    'accessibility.toggleCheckboxFill',
    'accessibility.toggleCheckboxEmpty',
    'accessibility.badgeCoinSpin',
    'accessibility.routineTitle',
    'accessibility.taskCompleted',
    'accessibility.taskUncompleted',
    'accessibility.cycleCompleted',
    'accessibility.tasksCleared',
    'accessibility.taskMovedTo',
    'accessibility.taskMoveAtTop',
    'accessibility.taskMoveAtBottom',
    'accessibility.taskMoveCompletedLocked',
    'accessibility.editRoutineName',
    'accessibility.editPresetName',
    'accessibility.taskAdded',
    'accessibility.darkModeOn',
    'accessibility.darkModeOff',
    'accessibility.routineCreated',
    'accessibility.routineSwitched',
    'accessibility.routineRenamed',
    'accessibility.taskViewOpened',
    'accessibility.statsPanelOpened',

    // Empty states
    'empty.noTasks',
    'empty.routinePitch',
    'empty.noTasksHint',
    'empty.noTasksHintVisible',
    'empty.noTasksHintFocus',
    'empty.noTasksHintFocusVisible',
    'empty.noTasksHintSwipe',
    'empty.firstStepHint',
    'empty.firstStepHintVisible',
    'empty.createFirst',
    'empty.noRecurringTasks',
    'empty.noRoutineTasks',
    'empty.loadingTasks',

    // Recurring panel
    'recurring.title',
    'recurring.addToRecurring',
    'recurring.selectTask',
    'recurring.markTaskTemporarily',
    'recurring.firstSpecificDate',
    'recurring.specificDate',

    // Menu sections
    'menu.routineActions',
    'menu.taskActions',
    'menu.taskOptions',
    'menu.taskOptionsTitle',
    'menu.recurring',
    'menu.recurringTitle',
    'menu.reminders',
    'menu.remindersTitle',
    'menu.inputBarTitle',
    'menu.autoUncheckDaily',
    'menu.autoUncheckDailyTitle',
    'menu.modeRadioGroupAria',

    // Settings
    'settings.scrollToNew',
    'settings.scrollToLast',
    'settings.backupAll',
    'settings.restoreAll',
    'settings.accessibility',
    'settings.reducedMotion',
    'settings.highContrast',
    'settings.fontSize',
    'settings.fontSizeSmall',
    'settings.fontSizeDefault',
    'settings.fontSizeLarge',
    'settings.fontSizeExtraLarge',

    // Undo/redo
    'undo.taskCompletedOne',
    'undo.taskCompletedOther',
    'undo.taskUncompletedOne',
    'undo.taskUncompletedOther',

    // Universal buttons
    'button.yes',
    'button.ok',

    // Navigation
    'nav.tasksView',
    'nav.tasksTab',
    'nav.showTasks',
    'nav.addTasks',
    'nav.hideAddTaskBar',
    'nav.completed',
    'nav.notCompleted',
    'nav.overdue',

    // Quick actions
    'quickAction.openRoutine',

    // Theme unlocks
    'unlock.game',

    // About
    'about.description',

    // Personalization
    'prefs.appTaskList',
    'prefs.taskBackground',
    'prefs.taskText',
    'prefs.tasksCheckboxes',
    'prefs.completeCycle',

    // Games
    'games.description',
    'games.play',

    // History
    'history.clearedTasks',
    'history.cycleCompleted',
    'history.checkedByYou',
    'history.completedByButton',
    'history.allByButton',
    'history.allCheckedOff',
    'history.clearedTaskNames',
    'history.tasksCleared',
    'history.cycleReset',
    'history.taskAdded',
    'history.taskDeleted',
    'history.taskEdited',
    'history.noHistoryHint',
    'history.noClearedHint',

    // Boot
    'boot.previewSelect',

    // New notify keys
    'notify.storageAccessError',
    'notify.storageFull',
    'notify.dataCorrupted',
    'notify.stateUpdateFailed',
    'notify.dataClearedElsewhere',
    'notify.taskSystemInitFailed',
    'notify.dragDropWarning',
    'notify.milestoneAchieved',
    'notify.gameUnlocked',
    'notify.taskSetRecurring',
    'notify.taskLoadFailed',
    'notify.noRoutineLoaded',
    'notify.allTasksRecurring',
    'notify.recreateUnavailable',
    'notify.tasksRecreated',

    // New history keys
    'history.events',
    'history.clearAll',
    'history.resetRoutineProgress',
    'history.recreateSelected',
    'history.noHistoryYet',
    'history.noClearedTasks',
    'history.achievementUnlocked',

    // New modal keys
    'modal.resetProgressMessage',
    'modal.clearHistoryMessage',
    'modal.removeRecurringMessage',

    // New recurring keys
    'recurring.removeDate',
    'recurring.addTasksToRecurring',

    // Pull-to-refresh
    'pullRefresh.pull',
    'pullRefresh.release',
    'pullRefresh.refreshing',
    'notify.refreshFailed',
    'notify.updateAvailableReload',
    'notify.refreshed',

    // Help window
    'help.welcome',
    'help.modeAutoShort',
    'help.modeManualShort',
    'help.modeTodoShort',
    'help.cycleComplete',
    'help.tasksCleared',
    'help.addFirstTask',
    'help.allComplete',
    'help.tasksRemaining',
    'help.clearFirst',
    'help.completeFirst',
    'help.progressCycles',
    'help.progressCleared',
    'help.customizerTip',
    'help.recurringRemoved',

    // Onboarding steps
    'onboarding.step1Title',
    'onboarding.step1Desc1',
    'onboarding.step1Desc2',
    'onboarding.step2Title',
    'onboarding.step2Desc',
    'onboarding.step2Task1',
    'onboarding.step2Task2',
    'onboarding.step2Task3',
    'onboarding.step3Title',

    // History (additional)
    'history.recreate',
    'history.clearedTotal',
    'history.showingRecent',

    // Share
    'share.routine',
    'share.routineTitle',
    'share.app',
    'share.appTitle',
    'notify.dueDateUpdated',
    'notify.dueDateCleared',
    'notify.dueDateOverdue',
    'notify.dueDateDueSoon',
    'notify.dueDateUnnamed',
    'notify.shareRoutineSuccess',
    'notify.shareRoutineFallback',
    'notify.shareRoutineFailed',
    'notify.shareRoutineNoActiveCycle',
    'notify.shareRoutineUnsupportedTitle',
    'notify.shareRoutineUnsupportedMessage',
    'notify.shareAppSuccess',
    'notify.shareAppCopied',
    'notify.shareAppFailed',

    // Icons
    'icons.cycleComplete',
    'icons.celebrate',
    'icons.milestoneTrail',
    'icons.themeOcean',
    'icons.themeStar',
    'icons.themeDefault',
    'icons.unlocked',
    'icons.locked',
    'icons.game',

    // Dec 2026: these name the theme's noun ({taskWord}, {aTask}, …), which
    // getLabel() fills itself, so they change with the theme like an override.
    'action.filterAllTitle',
    'action.filterIncompleteTitle',
    'action.filterCompletedTitle',
    'action.filterPriorityTitle',
    'action.filterDueDateTitle',
    'action.filterRecurringTitle',
    'action.toggleCompletedAria',
    'action.addTaskInputLabel',
    'action.taskListAria',
    'action.filterGroupAria',
    'action.sortGroupAria',
    'action.sortTipAZ',
    'action.sortTipZA',
    'empty.recurringScheduled',
    'empty.recurringScheduledOne',
    'recurring.panelHint',
    'recurring.uncheckWhenDue',      // More options: "Uncheck recurring {taskWord} still in the list when due"
    'recurring.ariaTaskList',
    'recurring.ariaAvailableTasks',
    'recurring.emptyState',
    'recurring.addTaskTitle',
    'recurring.selectTasksHeader',
    'recurring.noAvailableTasks',
    'recurring.specificDatesDesc',
    'accessibility.dragHandleAddTask'
]));

// ============================================================================
// VERSION & DIAGNOSTICS
// ============================================================================

/** @type {string} Version of the default labels module */
export const LABELS_VERSION = globalThis.APP_VERSION;

// Self-validation: verify all LENS_SENSITIVE_KEYS exist in DEFAULT_LABELS
// Runs once at module load — warns immediately if a key drifts out of sync
for (const key of LENS_SENSITIVE_KEYS) {
    const [cat, ...rest] = key.split('.');
    const labelKey = rest.join('.');
    if (!DEFAULT_LABELS[cat] || !(labelKey in DEFAULT_LABELS[cat])) {
        console.warn(`⚠️ LENS_SENSITIVE_KEYS contains "${key}" but it does not exist in DEFAULT_LABELS`);
    }
}
