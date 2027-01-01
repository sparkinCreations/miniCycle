## [2.763] - 2027-01-01
- feat(timer): a routine's recorded times travel in its .mcyc file
- test(journey): the Time Format journey selects all with Cmd on a Mac
- fix(a11y): the auto-uncheck time box is named in full for screen readers
- fix(contrast): readable text under colour presets, dark mode and the four unlockable themes
- fix(settings): no 'No listeners found' warning for the time format setting
- fix(lite): no 'Stat element not found' warnings when a stat is not on screen
- feat(lite): a closer fit for the Chrome Edition popup, the name in full screen, tooltips
- chore(platforms): rebuild the platform builds at 2.762 (no version bump)


## [2.762] - 2026-12-31
- Recurring uncheck notice: 'Recurring task unchecked as scheduled'; intro names More options
- Theme-switch journey: skip the screen-reader live region


## [2.761] - 2026-12-31
- Tests follow 'a pin pauses only with Uncheck when due off'; precache the uncheck intro module
- Recurring settings form, reordered (the owner's redesign)
- Windows follow the app: switches where a change is instant, the recurring form restyled
- Recurring: a task still in the list is unchecked when due; a pin no longer pauses
- Bound labels: a theme switch re-resolves them instead of a hand-kept list


## [2.760] - 2026-12-31
- Lite tests: remove leftover lines from the reverse-order undo case
- Lite tests: the reverse-order undo case expects what the app rightly does
- Lite: a finished list is never left sitting in Auto Cycle after Undo


## [2.759] - 2026-12-31
- Theme switch: the recurring line and task checkboxes follow the new theme


## [2.758] - 2026-12-31
- Lite: the Add Tasks box counts characters as a task nears its limit
- Lite: undoing a reset caused by switching to Auto Cycle goes back to the mode too


## [2.757] - 2026-12-31
- Lite: Add Tasks no longer counts the task just added twice


## [2.756] - 2026-12-31
- Lite: Auto Cycle's arrow on the mode tab turns once when the list resets


## [2.755] - 2026-12-31
- Task Timer test: the first slide names the Task panel's clock button (shortened wording)
- Task Timer introduction: shorter slides
- Task Timer introduction: three slides that no longer matched the app
- Task Timer: the System Notifications tip has a Reminders button
- Edit timer: an open number list no longer covers Cancel / Set
- Home View tour offered after creating a routine; due-date switch names its button
- A reload no longer loses a notification; an update waits for a quiet moment
- Task Timer: the first Stopwatch start says once that Start the Next Task Automatically exists
- Task bar notices: each one once — shown once in either view, hidden once per view


## [2.754] - 2026-12-31
- Lite: six fixes from two reviews (offline /lite, backing out of Add Tasks, keyboard focus)


## [2.753] - 2026-12-30
- Lite: the Add Tasks line says where the tasks go
- Lite: a line under the Add Tasks box explains its two steps


## [2.752] - 2026-12-30
- Journey: the Plugins window's Settings lands on the Plugins section
- Sample chooser: wrapped names stay left-aligned; the list fades at its edge while it scrolls
- First run: one Focus View notice for every way in; the Help window's Task tab tip waits for it
- Docs: recurring watcher item 1 has close to no user-visible effect
- Docs: drag-and-drop item 1 does not apply on iPhone (the owner's test)
- Docs: the language plan brought up to date (December 2026)
- Settings sections by constant: SETTINGS_SECTIONS lists all seven
- Manual: the Task panel is Focus View only, said where it is introduced
- Manual: the routine list is the Routine list, not "Task View"
- Settings → Plugins: the three Timer descriptions condensed (about half)
- Settings: plugins get their own section, after Behavior
- Timer link note: the owner's wording; manual line
- Timer tests: the link note in three tests; the notices hint tested with the link off
- Timer: a one-time notice the first time a Timer starts its Stopwatch, with Settings
- Task Timer intro: the Timer slide trimmed to its essentials; Times says how each Timer went


## [2.751] - 2026-12-30
- Lite: Help describes all three modes, on a page of their own
- Lite: Help is three short pages, turned with arrows
- Lite: two tabs no longer overwrite each other's list
- Lite: Help says the routine name can be changed, where the list is kept, and that a refresh clears Undo


## [2.750] - 2026-12-30
- Lite: Start New Cycle stands out when it is ready, and Add Tasks gives one count


## [2.749] - 2026-12-30
- Lite: Reset Stats can be undone, twenty undo steps, and questions that say how long Undo lasts
- Lite: Delete All and Uncheck All are off when there is nothing to act on


## [2.748] - 2026-12-30
- Lite: Help says where the sound switch is; the cleanup notes are current
- Lite: a first-task button in the empty state, a closing button that names what it adds, and a clearer cleared total
- Lite: no debug logging, and all storage through the guarded helpers


## [2.747] - 2026-12-30
- Journey: started Timer shows Reset and its time no longer edits it
- Contrast: a countdown not started has one line, its time (the Edit timer control)
- Timer: press the time to edit it; Reset only once the Timer has started
- Task panel: the Stopwatch pill's icons a size up; room around the hourglass
- Task panel: the Stopwatch as a clock + play pill, the Timer as a round hourglass
- Task panel: labelled plugin buttons compact at 28px (Start stopwatch, Add timer)
- Task panel: 28px Timer buttons; Timer notes no longer stay above Complete task after a reload
- Timer: "Edit" only on routine rows, not in the Task panel
- Start the Next Task: a Timer alone skips ahead to the next task with a Timer
- History rows: name and time, then the reason, then the Timer line
- Timer: "Edit" on a row too narrow for Edit timer; notes clear of the ⋯
- Timer: next task's Timer starts too; Settings and History tell Stopwatch from Timer
- Timer: results in History, Time on your list, a hint, and no hidden Stopwatch time
- Timer row: play and Edit timer drawn at 28px (--btn-row-control-size)
- Help window: Welcome back to miniCycle for a returning user


## [2.746] - 2026-12-30
- Lite: three small fixes to the one-time notice
- CLAUDE.md: Lite is frozen, the owner updates it periodically, and Claude does not change it


## [2.745] - 2026-12-30
- Lite: the sound switch sits in the top row where it fits, and the notice mentions it


## [2.744] - 2026-12-29
- Lite: the full app's two sounds, with a switch in the menu


## [2.743] - 2026-12-29
- Number lists: ▾ only opens the list; a tap picks on its click


## [2.742] - 2026-12-29
- Lite: switching to Auto Cycle resets a list that is already finished
- Lite: the full app's logo marks for a finished cycle and for clearing
- Lite: Done adds the task still in the box, and a task keeps what was typed


## [2.741] - 2026-12-29
- Timer: Edit timer instead of Set timer; Change timer settings on the notice
- Stopwatch back to a plain play / pause; the two-icon standard kept, unused
- Timer per task: the hourglass adds or removes a task's countdown; Default Timer Length setting
- Timer: its own clock, and a setting for whether it starts the Stopwatch


## [2.740] - 2026-12-29
- Task option tabs hold their icons; number lists scroll on a phone


## [2.739] - 2026-12-29
- Lite: accessibility audit, and an empty state that follows the mode


## [2.738] - 2026-12-29
- Lite: the page is a blue so pale it is nearly white
- Lite: a view change that can be seen


## [2.737] - 2026-12-29
- No-match Clear search: words in the recurring line's colours, only with the search bar closed
- No-match Clear button: primary, so its label never sits on a dark tint
- Timer notifications follow the System Notifications switch
- Search: say "No tasks match" when a search or filter hides every task
- Contrast: Task Timer pass follows the new box; measures the Timer
- Task Timer step 5: introduction, the one-time Stopwatch notice, manual, docs, journey
- Task Timer step 4: the Timer at 0:00 — ding, notice, system notification
- Task card: Reset under its countdown; sounds and a scheduled notice for plugins
- Task Timer step 3: the Timer, a countdown per task (Set / Reset)
- A task's plugin section (task.plugins), carried wherever the task goes
- Task Timer step 1: the Stopwatch, chosen per routine in Customize Task Buttons
- Time Format in Settings: a dropdown that shows the current choice, like Font Size
- Time Format: Automatic, 12-hour or 24-hour, for every time the app shows or takes
- Task Timer: Start the Next Task Automatically, a switch in Settings
- Modal panel padding: spacing tokens instead of raw 25px / 15px


## [2.736] - 2026-12-29
- Service worker: Lite is served from this release's cache, not the previous one


## [2.735] - 2026-12-29
- Lite: badge rows of four that move on, heading icons, and 'View all earned badges'
- Lite: badges that keep going, and a dialog of the ones earned
- Lite: Stats fits a phone screen, an empty bar reads as empty, and Done from Stats goes to the list
- Lite: 50-character routine names, a pressed help button, and an honest Try Full Version dialog
- Lite: a short slide-and-fade when changing between Tasks and Stats
- Lite: the Undo | Redo card stays one row tall when a long routine name wraps
- Lite: a dragged task can be dropped at the very top


## [2.734] - 2026-12-29
- Release tooling: the release script rebuilds the Chrome Edition when Lite's version changes
- Lite: To-Do mode's Clear Completed wears the full app's broom
- Chrome Edition of Lite: generated from web/lite/, so it has the new design; mode icons, an eraser, no Exit
- Lite: tasks fade out under the pinned header and above the dock
- Lite: the header is pinned and the list scrolls behind it
- Lite: left / right arrow keys switch Tasks and Stats; a smaller pressed state for full screen
- Lite: full screen drops Undo / Redo, and its button shows as pressed
- Lite: its own mode menu, a rewritten help popup, and a full screen that is only the list
- Lite: reordering you can feel (row follows the pointer, others slide, the page scrolls, a hold shows)
- Lite: the logo glows green again when a task is checked
- Lite: a slightly darker header blue so the logo reads; no chip behind the logo in dark mode
- Lite: the cycle count at the end of the progress line
- Lite: shorter header (cycle count lives on Stats only; Undo | Redo in one row)
- Lite: Undo / Redo as one card level with the routine card; earned badges get a green tick
- Lite: the progress bar fills green, like the checks it counts
- Lite: a checked task fills green
- Lite: fewer notifications, and they rest on the dock instead of covering the header
- Lite: 'miniCycle lite' in lowercase everywhere it is shown, icons in the new-look notice
- Lite: one-time notice for returning users that the look changed and where things moved
- Lite: one design scheme (one blue, two tints, fixed corners and text sizes, 44px buttons, line icons)
- Lite: plain fallbacks for calc/vh, and a standards test for the old-browser floor
- Lite: Stats view to the mockup (totals in the header, routine block, ribbon badges)
- Lite: mode switch in the dock, Undo/Redo beside the routine name, green Complete All
- Lite: new design for the web version (flat list, routine header, bottom dock)
- Lite: precache every file it loads, and survive storage that rejects writes


## [2.733] - 2026-12-28
- Fix the due-date prompt from the Task card, the reminder unit word, the recurring dialog's fit


## [2.732] - 2026-12-26
- Shortcut journey: Alt+Shift+I opens the bar in Home View
- New routines open their add-task bar in Home View by default too
- Home View's Add Tasks always opens the bar; only the × hides it
- Add-task bar ×: a divider from Add and a larger, thinner ×


## [2.731] - 2026-12-26
- Add-task bar: an × that hides it
- Blog: self-host the Inter font and the five icons; drop cdnjs and Google Fonts
- Publish only the screenshots the site shows; trim the CSP to what is used
- Two tabs saving at the same moment no longer lose a change silently
- Task-row lookups no longer land on the Focus View card
- Review fixes: Focus tip on Create, theme words for screen readers and the preview, app Reduce Motion
- Recurring settings: the form loads every saved field and resets fully
- Layout test: measure the onboarding box after its entrance slide
- Onboarding walkthrough: centred on phones, readable in every theme
- Tests: measure the Home View onboarding walkthrough (contrast + centring)


## [2.730] - 2026-12-25
- Focus: the finished card carries its next step; History logs recurring returns
- Review fixes: the cycle confirmation names removed tasks, the auto-uncheck is in History, an empty list says so
- Badges: milestone message says all routines; next badge shows both paths; bar's name matches it
- Create New Routine: Load Sample under Cancel / Create, on the button system
- Recurring task: one "paused" notice when Clear on Reset goes off, a "resumed" one when it comes back
- Focus View celebration: the timer's time joins the summary line
- Focus View: hide the plugins' task buttons on the cycle-complete card


## [2.729] - 2026-12-24
- New routine: offer the mode only after a first mode switch, and say so once
- New routine: pick its theme once one is unlocked
- Home View welcome: never on top of a window
- Due-date switch adds the due-date button; new routines can start in any mode
- Fixes from a standards review before v2.729
- Logo flash: a tighter, brighter glow in Home View
- Journey: keyboard reorder starts each round without a saved search
- Logo flash: a round, glowing disc behind the logo
- Search: each routine keeps its own search, filter and sort, saved with the data
- Badges: redraw the flame, arm and books
- Task Timer: timing coverage per cycle, and reasons worded as timer statuses


## [2.728] - 2026-12-24
- Journey: seed the emptied routine before boot (help window wraps)
- Review fixes: class names and the menu item through constants, the check circle in tokens
- Settings → Behavior reads in groups; the two new-routine bar switches are one item
- Settings: choose whether a new routine opens its Add Task bar, per view; every Settings control describes itself
- themeIcon imports the SVG getIcon as getSvgIcon
- To-Do mode's Clear is what Focus View's Task card shows as "cleared"
- The badges are lit like objects: soft shading, light from the top left
- The clear badge shows its broom again (the SVG had no size)
- A To-Do clear on Focus View's Task card shows the clear badge's broom
- The badges get Apple-level detail: gradients, highlights, fine work
- Focus card glow follows the celebration colour
- Sample routines use emoji every supported device can draw
- Focus View's cycle summary shows the green check on the card
- The milestone badges are drawn: flame, flexed arm, books, broom, crown
- The broom is a full-colour SVG wherever the 🧹 emoji was
- The Help window points out Focus View's Task tab, once
- Focus View's Task card sums up a finished cycle, in place of the green check
- A new routine opens on its list, with a name filled in; the empty state's + Actions opens the menu
- Tips: Focus View's Task tab is the one-at-a-time view, not all of Focus View
- Tips: fix the out-of-date ones, add new ones, and say each where it is true


## [2.727] - 2026-12-23
- Default puts three dots back to how they started
- Task Timer, once added, is one of the default task buttons
- A dark preset no longer leaks into a theme until dark mode clears it


## [2.726] - 2026-12-23
- Focus View's menu has Themes once a theme is unlocked
- The user manual has a search
- Redo survives a tap or key press after a reload
- The Help window clock follows a theme switch too


## [2.725] - 2026-12-22
- Windows follow the theme inside, not just their frame
- Tour prompts clear the corner logo and the menu's first row
- The task name limit is said while you type
- Timer Strip follows a theme switch at once
- Switching dark mode off takes down the "Dark mode is on" notice
- Redo survives opening Stats after a reload


## [2.724] - 2026-12-22
- Journey: the factory-reset fixture seeds a Manual Cycle routine
- tests: update the recorded test count
- A cycle left complete finishes on the next launch; Escape that closes a notice still counts
- docs(chrome): store listing for the 2.723 upload - Task Timer and Plugins; manual footer says v2.723


## [2.723] - 2026-12-20
- Task Timer: announce it once to returning users; Undo and mode-switch fixes


## [2.722] - 2026-12-18
- Search filter follows a checked task, and decides from state


## [2.721] - 2026-12-16
- Auto Cycle reset delay is a named constant
- Undo while a routine resets, then Redo, resets it
- Task panel: ‹ works after completing a task reached with ›
- Quick Actions: the slot list is the tabs' tabpanel


## [2.720] - 2026-12-16
- Diagnostics labels that name the browser get an app side
- Diagnostics analysis, viewer, runner and UI: text through getLabel; AppState direct
- WIP: diagnostics analysis/viewer/UI text to labels (in progress)
- Diagnostics tab tools: text through getLabel, AppState unguarded
- Diagnostics debug, console capture and backup tools: text through getLabel
- Focus View action button: tooltip and name in the theme's words
- v2.720 work to the rules: listener cleanup, tokens, required deps read unguarded
- Complete / Clear button: the tooltip follows the mode
- Quick Actions: named tabs (Pinned · Recent · Frequent) instead of ◀ ▶
- Diagnostics: one honest verdict, and the checks that would have caught the tab loop


## [2.719] - 2026-12-16
- Test count
- Test count
- Stats: no "0 …" counts, and the whole panel fits on an iPhone 16 Pro
- Start screens: the checklist photo sits lower, with a smoother fade
- Stats in To-Do mode: "6 of 10 tasks completed" and "4 tasks cleared"
- Test count
- Task panel timer: a smaller circle, a larger time
- Factory reset with the app open in other tabs: no write loop, undo DB freed
- Round icon button: icon centred and a size up
- Task panel: the timer sits below the arrows, as an icon beside its time


## [2.718] - 2026-12-15
- Update test count
- Recurring rows: a name keeps its line when the buttons fit beside it
- Title row: only the right side clears the search button
- Search count pill, recurring rows, import duplicates, "Last timed"


## [2.717] - 2026-12-15
- Test count: 4637
- Import: name the keep-both / replace answers (SAME_NAME_CHOICE)
- Import: Keep both or Replace a routine with the same name
- Contrast: retry the Times tab read when a checkpoint redraw cuts it short


## [2.716] - 2026-12-15
- Wire watchRecurringTasks through taskCore to taskCompletion
- Timer: a task's button asks the interrupted-run question too
- Test count after the latest full unit run
- Timer: Undo of a cycle completion brings its times back; Times tab hint
- Quick Actions arrows: SVG icons instead of the characters ◀ ▶
- Fix the separator label rule and a layout check that measured mid-slide
- To-Do Clear with recurring tasks: one line that matches Stats
- Test count after the latest full unit run
- Pinned recurring tasks: name the control, and read unchecked after reset
- Timer speaks the theme's words; Last cycle took; search dot
- Test count after the latest full unit run
- Startup checklist on more phones; timer and plugin code to the rules
- Test count: 4616
- Manual: Plugins & Task Timer; Times tab styles; plan notes
- Plugins window in the main menu (Rewards & Extras)
- Task Timer: pause rules, Resume, To-Do task times, clear options
- Manual: add a Rearranging Home View section


## [2.715] - 2026-12-14
- Task Timer intro: the first slide says how THIS user opens a task's buttons
- Task Timer intro: the play button is among the task's buttons, not on the row


## [2.714] - 2026-12-14
- test: update test count (4600)
- test(contrast): measure the plugin introduction, every slide, in light and dark
- Plugin introduction: three slides when Task Timer is added, and How it works
- Focus View Task panel: Start / Pause timer, the task's time, the strip
- Celebration badges sit over the routine card, not the middle of the screen
- "Not Everything Is Checked": no title icon


## [2.713] - 2026-12-13
- Timer Strip: only the Reset All button turns it off, not the Default preset


## [2.712] - 2026-12-13
- Lines under a task's text start where the text starts
- test: update test count (4589)
- Task time under the name, Timer Strip in Layout, Plugins rows, eye not cut off


## [2.711] - 2026-12-12
- test: update test count (4584)
- Task Timer: cycle time rests in the Help window, task time on the row, strip is a setting
- Task Timer: cycle times are a Times tab in the History modal


## [2.710] - 2026-12-12
- Home View: double-click a moved item's handle to put it back


## [2.709] - 2026-12-11
- test: record the test count after the Help-window hover tests
- docs: remove the claim that Lite is more popular than the full app
- Help window: hovers in the first 10s don't use up the +/- tip
- Draw the "Drop to dock" marker above the element being dragged


## [2.708] - 2026-12-11
- test: record the test count after the Task Timer History test
- fix(taskTimer): Timer History keeps the entries the user opened while a timer runs
- fix(contrast): Task Timer History reads the modal's own colours, and the gate measures the timer
- fix(contrast): Focus View's ⋯, × and action buttons are white on the dark frost
- fix(contrast): the Focus View button takes the page controls' ink
- test(focusMode): wait for the dialog's close event, not one timer tick


## [2.707] - 2026-12-11
- fix(icons): Add or Remove Task Buttons reads "+/-" everywhere
- fix(contrast): a darker red behind white text, with a clear margin
- fix(settings): registry icons, red for what destroys, one name per switch
- fix(personalization): both Corner Button rows show a circle with a dot
- fix(personalization): one button system, one naming rule, one icon rule
- feat(icons): Buttons & Progress shows an eyedropper
- feat(icons): Behavior and Buttons & Progress get icons of their own
- feat(dialogs): every question dialog gets a title icon; Switch Mode shows the mode's
- fix(labels): a drag handle's tooltip follows the theme too
- fix(a11y): a task row's spoken status comes from its record, not its checkbox
- fix(labels): list the theme-noun labels as lens-sensitive; template guard reads getLabel
- fix(labels): Habit Tracker says "habit" in the Recurring panel, search and add box
- fix(routines): reopening the switcher clears a stale "No routines match"
- fix(recurring): settings-open panel gets its two real columns again
- fix: review findings — backup date, rename screen-reader names, recurring line on delete
- fix(labels): About dialog text all comes from the label system
- fix(a11y): About dialog — readable links and footer, quieter screen reader
- Dark-mode notice reads the theme from state; notice buttons use .btn


## [2.706] - 2026-12-10
- test: update test count fingerprint
- Task Timer: class names and tuning values come from constants.js
- chore(release): Lite 2.098 + Chrome Edition 1.5 (rebuilt)
- fix(lite): every text and outline reads at its contrast minimum, light and dark
- CI: site-only pushes skip the app suites and deploy after site checks
- Search: noindex the JSON schemas, canonical tags, real sitemap dates
- Product page: log a click under the label the button showed


## [2.705] - 2026-12-10
- Record the test count after merging main (4520)
- Record the test count after the import-message tests (4411)
- Give Import the same plain refusal messages as Restore
- Record the test count after the restore-message tests (4405)
- List the startup restore-error box as startup-only in the screen parity test
- Show restore errors in the app everywhere, in plain words
- Say when dark mode is hiding a theme or custom colors
- History reads at AA in every theme
- Badge dialogs read at AA in every theme, locked and unlocked
- Hold-to-show hover text on touch for every titled control
- chore(tests): update test-count manifest (4388)
- Focus View's Switch Mode is a dialog on the modal frame
- First-run: "Load a Sample Routine", and the loading button shows the version
- Tutorial card text reads at AA on its glass
- chore(tests): update test-count manifest (4384)
- Draw toast close buttons as an SVG instead of the ✖ character
- fix(focus-view): a routine created from the tour or help window opens its input bar


## [2.704] - 2026-12-09
- test: update test count (Task Timer suite)
- Plugin system Milestone D: Task Timer v1
- Plugins: catalog, controller and Task Button Plugins section (Task Timer plan, Milestone C)
- Task Timer plan: record decisions and Milestones A and B
- Schema 2.6: optional plugins section for plugin-owned data (Task Timer plan, Milestone B)
- Plugin host: derive lifecycle events from AppState changes (Task Timer plan, Milestone A)


## [2.703] - 2026-12-09
- feat(focus-view): mark the active Task | Routine | Stats tab with a pill
- fix(contrast): High Contrast menu badge and arrows
- fix(contrast): main menu faded text and the recurring panel
- test(contrast): hide the app's other toasts while the recurring toast is measured
- test(contrast): wait for the recurring toast's slide-in before measuring
- fix(contrast): recurring line, recurring toast and header chrome ink


## [2.702] - 2026-12-08
- feat(welcome): Welcome Screen and loading screen take the startup screen's look


## [2.701] - 2026-12-08
- Vocab themes: dark frost under the side panels' white text
- Contrast gate: measure the empty states under the four vocab themes too
- Focus View: thinner card frost, so the empty routine reads at phone width
- Contrast gate: measure Quick Actions' empty line in its real row
- Make every empty state readable in every theme, and gate it
- Toasts: the close (x) clears 4.5:1 on every toast type
- Guided tour: ring and tooltip land on the target on iOS
- Startup screen: drop the text shadows
- Startup screen: quieter tip on phones
- Startup screen: restore the shorter phone buttons, stronger blue on desktop art
- Startup screen: light blue filter over the whole desktop picture
- Startup screen: secondary column on desktop, bigger phone name, art clear of the use case
- Startup screen: larger desktop footer, roomier phone tagline, shorter phone buttons
- first-run: phone band fades in and out as one smooth swell
- first-run: wide layout centred on the divider
- first-run: tip level with the last button, phone papers lower still
- first-run: tip lower, papers lower on phones, smoother fade, bluer corner
- first-run: one checklist picture that carries on faintly under the text
- first-run: a faint checklist behind the text on every layout
- first-run: the rotating use case in medium weight, a step smaller
- first-run: the checklist stays on small screens, faded behind the text
- first-run: redesigned startup screen for phone and wide screens
- style(logo): round the startup and Welcome Screen logo like an app icon
- first-run: drop the "Complete. Cycle. Repeat." headline
- first-run: "Complete. Cycle. Repeat." heads the startup screen
- fix(due-dates): the overdue banner reads state, not the rows
- docs(chrome), site(product): notices 'should' arrive with the side panel closed until that is confirmed by hand
- site(product): What's New gains December and November 2026 - help window, notifications, readable themes, sound effects, refreshed look, keyboard shortcuts, Browse Routines
- docs(chrome): store listing for the 2.700 upload - December What's New, reminders arrive with the side panel closed


## [2.700] - 2026-12-07
- Help window: one message queue, recall, and occasional tips


## [2.699] - 2026-12-06
- Rules pass: factory reset clears the extension's notices, and shared values move to constants.js


## [2.698] - 2026-12-06
- fix(home): the Focus View button takes clicks on its lower half in Manual Cycle and To-Do mode


## [2.697] - 2026-12-06
- Notifications: every one alerts on the web too, and each platform says what is true for it
- Chrome extension: every reminder alerts, not only the first


## [2.696] - 2026-12-06
- Chrome extension: reminders and due-date notices arrive with the side panel closed
- Chrome extension: turning on notifications asks for the extension's own permission
- Stats: the heading reads on the panel on Forest, Mono and Berry
- Personalization: readable text on every colour preset, in the app and its preview
- Due dates: a task turns overdue while the app sits open


## [2.695] - 2026-12-06
- test: count manifest after the gradient readable-text test
- site(themes): the four theme pictures show the readable footers
- fix(themes): the footer and subtitle read on every vocabulary theme
- fix(footer): the default footer reads at 7:1 or better, and High Contrast is no longer the weaker mode
- site(demo): the logo flips and glows green on completion, as it does in the app
- site(learn-more): the phone shows a new recording of the current app
- site(hero): the phone picture is a 3D render of the current app on a desk
- assets: full-size source of the updated desk photo, beside its web sizes
- site(hero): the desk photo shows the current app
- site(themes): the four theme pictures show the current app
- site(demo): the animation shows the count falling and the cycle count going up
- site(demo): the See It In Action animation runs on the current Focus View
- site(hero): phone and monitor images show the current app


## [2.694] - 2026-12-05
- site(nav): the cross-page header link reads Learn More, not a second Features
- site(nav): the home link to the other page says Features & FAQ; that page links to .mcyc Format; footers one size; the spec opens in a new tab
- ci(deploy): check the live site after every deploy, and hourly
- fix(sw): never cache a navigation the server answered with an error


## [2.693] - 2026-12-02
- fix(layout): Clear Completed Tasks / Complete Cycle wrap in the desktop side column
- fix(stats): Milestones follow the mode: To-Do counts cleared tasks, not cycles
- fix(footer): Feedback link reads in dark mode; contrast gate measures every footer item
- docs(security): list the headers the site actually sends
- test(journeys): WebKit keyboard paths and a Chromium-only skip


## [2.692] - 2026-11-25
- fix: dialog contrast, legal-page top bar, restore reloads the app


## [2.691] - 2026-11-25
- feat(routines): delete and create from Browse, New in the list; app wording, dark contrast, manual images


## [2.690] - 2026-11-23
- fix(onboarding): no keyboard on the tour, larger cycle-demo caption


## [2.689] - 2026-11-23
- fix(onboarding): tutorial card clears the logo, readable first-run text


## [2.688] - 2026-11-23
- feat(sound): sound effects for cycle reset and To-Do clearing; drop the one-time /app redirect
- test(journey): two-tab screen journey clicks the checkbox through the DOM


## [2.687] - 2026-11-21
- fix(storage, tabs): show storage protection, remind sooner when unprotected, one tab spawns recurring tasks, keep undo across unrelated saves


## [2.686] - 2026-11-21
- fix(tabs): another tab's save redraws this tab; redraws no longer save


## [2.685] - 2026-11-20
- feat(onboarding): new users get the Complete Cycle check; hints name the + Actions button; task bar notice goes quiet after four


## [2.684] - 2026-11-16
- fix(onboarding): First Cycle Complete card drops the keyboard keys
- ci: run the Nu HTML checker as a service container instead of the rate-limited public validator


## [2.683] - 2026-11-16
- feat(a11y): tooltips show each control's keyboard shortcut; feedback is not sent twice
- fix(qa): tour ring and arrow centre on their target; Focus View button clears the card; Add Tasks shows focus; header pop-ups stand off the page
- fix(qa): eight issues from the Nov 2026 QA report
- fix(routines): the list view's search gets a clear button and says when nothing matches
- fix(a11y): keyboard reaches the priority level picker; Focus View tip shows its exit button
- fix(a11y): notifications are spoken by VoiceOver, including undo
- fix(a11y): a task's spoken name follows its recurring state
- fix(a11y): screen readers hear what changed by name, not the whole task list
- docs(legal): accessibility statement drops the white-footer limitation
- style(legal): Back button, callouts, links and copyright clear 4.5:1
- style(pages): product, learn-more and .mcyc pages read colour tokens
- style(legal): the legal pages read colour tokens
- feat(dashboard): overhaul the landing-page dashboard; hour chart follows the range


## [2.682] - 2026-11-16
- style(footer): deep navy links over the gradient, gated in every state
- style(quick-actions): Recently Used text reads the side-panel navy
- style: tokenize every hardcoded colour in the stylesheets


## [2.681] - 2026-11-15
- fix(focus): photo background keeps its white title in Focus View; preview Help panel matches live
- style(focus): Focus View's text clears 4.5:1 on the dimmed page
- style(help): the Help window's text defaults to the corner buttons' navy
- fix(personalization): Complete Cycle and Clear stay readable on every preset
- style(a11y): High Contrast header buttons read the overlay token


## [2.680] - 2026-11-13
- style(header): Actions and the mode picker read the colour tokens


## [2.679] - 2026-11-11
- test: refresh the test-count manifest after a full run
- fix(mcyc): files written from the published schema keep their recurring settings
- docs(audit-plan): record round 3b sign-off
- docs(audit): round 3b decisions — archive two performance docs, the Dec 2025 Lighthouse record and the tester handout
- docs(audit): round 3b — testing and performance
- docs(audit-plan): record round 3a sign-off
- docs(audit): round 3a — reference: schema merge, recurring, .mcyc format, labels, review patterns, taskDOM
- docs: describe the 2.678 changelog placeholder; audit plan status reflects rounds 0-2 done
- test: refresh the test-count manifest after a full run on merged main (v2.677)


## [2.678] - 2026-11-10
- docs(future-work): AppState load path, validation and leftovers
- docs(future-work): vocabulary theme label coverage
- docs(future-work): drag-and-drop hardening and recurring watcher gaps
- test: refresh the test-count manifest after a full run on merged main (v2.672)
- docs(audit): round 2 — ACCESSIBILITY points to the public statement instead of restating it; schema merge scheduled for round 3a
- fix(ui): the dark-mode corner button's desktop caption names the mode it switches to; round 2 decisions
- docs(audit): round 2 — Children's Privacy in the public page's words; WCAG 2.2 AA as a goal, AAA dropped
- docs(privacy): remove the comparison table of other apps' data practices
- docs(privacy): policy 2.9 — the .mcyc format page's counter, and the 50 most recent event times
- docs(audit): round 2 — copyright statement's author name stays out of the repo
- docs(audit): round 2 — archive CODE_REVIEW_REPORT.md (Dec 2025, all recommendations closed)
- test: refresh the test-count manifest after a full run on merged main
- chore(csp): resync script-src hashes for the module test page's inline script
- fix(boot): deliver deviceDetectionManager to uiBoot — the boot check never ran
- feat(lite): offer Lite after measured slow boots, asked once — no more silent redirect
- docs(audit): round 2 — root README/CONTRIBUTING/AGENTS, code review report status; one date format
- docs(audit): round 2 (wip checkpoint) — API reference, data schema guide (in progress)
- docs(audit): round 2 (wip) — roadmap, contributing (project-info), ADRs, drift checklist, feature list
- docs(audit): round 2 (wip) — project-info: accessibility, app reviews, browser compatibility, copyright, privacy
- test: refresh the test-count manifest after a full run on merged main (4,218 tests)


## [2.676] - 2026-11-10
- fix(examples): repair four broken routine files
- fix(import): keep tasks with timestamped due dates and import every opened file
- fix(restore): refuse unusable files before the replace warning
- docs(future-work): boot orchestration hardening notes
- chore(ios): App Store prep - listing draft, 6.9" screenshots, export-compliance key


## [2.675] - 2026-11-10
- Add launch film highlights to the README
- Add two sample GIFs
- Add miniCycle launch video


## [2.674] - 2026-11-09
- docs(deploy): install real dependencies for the manual Netlify upload
- fix(focus): keep Redo clear of the tabs in very small windows


## [2.673] - 2026-11-09
- ci: deploy from GitHub Actions instead of Netlify builds
- fix(menu): keep Personalization inside its button on narrow phones
- ci: run Playwright jobs on ubuntu-24.04
- Update User Manual screenshots and instructions for the current app
- docs: rewrite README and CONTRIBUTING, refresh screenshots
- fix(site): rename the second Features header link to FAQ


## [2.671] - 2026-11-08
- fix(ui): define --font-size-md; one name for Switch Routine
- feat(ui): Focus View and Home polish, Stats and Routine switcher rebuilds
- feat(home): matching home-screen chrome; every static button through getLabel
- feat(modals): one modal frame — corners, widths, titles, logo, Close bar
- feat(buttons): one button system for modals, panels and dialogs
- fix(modals): light prompt box, named dialogs, Themes focus


## [2.670] - 2026-11-06
- fix(styles): High Contrast + Dark Mode colours; hollow unchecked checkboxes in dark mode
- fix(sw): answer the install check's offline fetch of /app with the app shell


## [2.669] - 2026-11-06
- chore(styles): remove rules that only targeted the retired colour themes


## [2.668] - 2026-11-06
- test(journeys): device in dark mode, app in light mode keeps the app's colours
- fix(styles): restore the pre-2.667 stylesheets; the retired themes' selectors carried rule weight


## [2.667] - 2026-11-06
- test: refresh the test-count manifest after a full run (4189)
- docs(future-work): plugin system and Task Timer plan
- docs: drop styles/themes/ and applyTheme from the Start Here docs (follow-up to #116)
- fix(appState): keep only the newest pre-migration copy
- test: refresh the test-count manifest after a full run (4183)
- docs(themes): describe the retired colour themes and where colour lives now
- chore(themes): remove the legacy colour themes' stylesheet and selectors
- feat(themes): retire the legacy colour themes; boot moves them to their presets
- docs(archive): record why the JSON theme plan changed
- docs(audit): FOLDER_STRUCTURE lists themes/ as it is after the JSON theme archive
- chore(themes): archive the JSON theme system, with what it was meant for
- test(journeys): seeded routines keep id === key
- test: refresh the test-count manifest after a full run (4183)
- docs(audit): HOW_MINICYCLE_WORKS describes id keys as fixed
- fix(routines): key every routine by its generated id; rename changes only the title
- docs(audit): round 1 follow-ups from MJ's review
- docs(audit): round 1, part 3 — archive DEVELOPER_DOCUMENTATION.md, last two Start Here docs
- docs(audit): round 1 — FOLDER_STRUCTURE.md audited
- docs(audit): round 1, part 1 — front door, small Start Here docs, user manual
- docs(audit-plan): record round 0 sign-off and the front-door decision
- docs(audit): round 0 — archive four shipped plans, add three warning-only doc gates
- docs(audit-plan): fold in the plan review — round 0, two gates, line budgets
- test: refresh the test-count manifest after a full run (4169)
- fix(recurring): hold the watcher's boot-time UI refresh until app-ready
- test: allow-list the boot-time recurring UI refresh, with the fix it needs
- test: fail every real-app suite on starved-dependency warnings


## [2.666] - 2026-11-03
- perf(boot): preload every file boot imports, staged after the boot chain
- perf(recurring): load recurringCore and recurringSettingsApplicator in parallel at boot
- test(journeys): stats task-count match is case-insensitive (2.665 sentence-case labels)
- feat(site): guide page icons are SVGs, not emojis; title says "Features & FAQ"
- fix(site): name the guide link "Features & FAQ", fix the product nav overlap, current tagline everywhere
- fix(site): changelog shows no TODO placeholders; brand-blue contrast on the guide and format pages
- fix(product): accessibility, SEO link text, image weight and layout shift on the product page


## [2.665] - 2026-11-02
- fix(a11y): buttons keep their own colour on hover, so the Complete Task label no longer vanishes while you point at it
- Stats labels in sentence case


## [2.664] - 2026-11-02
- Returning users: one redirect to /app with a 'we moved' notice
- minicycle.app always shows the product page


## [2.663] - 2026-11-02
- minicycle.app is the product page; the app moves to /app
- Personalization: corner-button options live in Buttons & Progress


## [2.662] - 2026-11-02
- Themes: glass Complete / Clear buttons, and a help window in their words


## [2.661] - 2026-11-02
- Mode descriptions speak each vocabulary theme's words
- Recurring panel: Repeat uses the app's own dropdown
- First run: the cursor lands in Add task after Create My First Routine and Learn
- Settings: App Diagnostics only shows while Debug Mode is on


## [2.660] - 2026-11-02
- Phones: no Keyboard Shortcuts in Focus View's menu either


## [2.659] - 2026-11-02
- Run All Tests in App Diagnostics: 23 false failures fixed, no file downloads
- Auto Cycle reset turns the mode control's arrows once
- Delete the unused testing-modal-tab-html.html snippet
- App Diagnostics: SVG icons, plain buttons, labelled test runner
- Remove the empty-routine shimmer on the + button
- App page: social preview tags; name three buttons that started empty
- First run: no "Your routine is empty" flash before the sample / create dialog
- One folder for the Open Routine list everywhere
- Standards pass over the unpushed work: constants and tokens
- Personalization: Corner Buttons options; desktop captions centred under the buttons
- Help-window first-use notices, ~3s welcome splash skipped when already loaded, bigger cycle icon
- style(buttons): brighter white rim on Home View's glass Complete / Clear
- fix(focus-view): action button caption follows the mode from any source
- feat(buttons): glass Complete Cycle / Clear buttons, with a Solid option
- feat(ui): ⓘ for the recurring explanation; cycle / broom icons in the help window
- feat(ui): icons in every modal title, captioned corner buttons, SVG recurring link
- test: long-press hint tests expect the new corner-button wording
- feat(ui): corner buttons' tooltip and long-press hint say what a press does
- feat(ui): tooltips on the custom mode menu and routine filter
- feat(ui): corner buttons wear the header buttons' navy-on-frosted look
- feat(icons): monochrome corner buttons (option A)
- feat(buttons): press animation on the Complete Cycle / Clear glyph
- feat(switcher): custom mode filter with the mode icons
- fix(focus-view): Switch Mode descriptions name Focus View's own button
- feat(icons): coloured corner buttons, light-blue header menus, one-swirl Auto Cycle
- feat(modes): SVG mode icons and a custom Home View mode picker
- feat(help-window): SVG status and cycle-complete icons
- feat(icons): SVG for notification type icons and section headers
- fix(icons): one icon per mode, recurring notice no longer shows "icons.recurring"
- test(journeys): match v2.658 — Focus View opens a new routine's input bar; phones browse in Grid


## [2.658] - 2026-11-01
- feat(routines): input bar open for routines created in Focus View; new phone users browse in Grid


## [2.657] - 2026-11-01
- fix(high-contrast): priority stays visible, and the glass surfaces become solid panels
- fix(help-window): the call-to-action wraps inside the box instead of running out of it
- docs(changelog): 2.656 in plain words


## [2.656] - 2026-10-30

### Keyboard shortcuts
- The Keyboard Shortcuts list starts small — five keys for the view you're in — and links to the User Manual for the full list
- Ctrl+Z while typing undoes your typing again, instead of undoing a change to your routine; it also works with Caps Lock on and on non-Latin keyboards

### Recurring tasks
- Editing a biweekly task no longer swaps its two weeks, and the summary now says which week is this week
- Clock changes: a task set for the skipped hour appears an hour late that day and then goes back to its usual time; hourly tasks also run in the repeated hour
- Next-reminder and next-occurrence times follow your device's 12/24-hour clock

### Undo
- The first change in a duplicated routine can be undone
- Deleting the routine you're on no longer wipes the next routine's undo history
- Undo no longer brings back an older view after another tab saves

### Your data
- If saved data is damaged and storage is too full to keep a copy, miniCycle stops saving and asks you to save a copy first, so the original is never overwritten
- The "saved data could not be read" screen keeps a copy before offering to start over
- In the iPhone and Android apps, a factory reset also cancels reminders and due-date notifications already scheduled on your phone
- Duplicate from the menu now makes a fresh copy (new tasks, cycle count 0, empty History), the same as the routine switcher

### Fixes & polish
- A–Z sorting puts numbers in order (Task 2 before Task 10), and the routine list and Browse now sort the same way
- Names that are cut to fit no longer split an emoji, invisible text-direction characters are removed, and "(2)" no longer pushes a name past the limit
- The guided tour's Back button skips steps that are hidden instead of getting stuck
- A failed start that retries no longer turns Focus View off
- History's "Yesterday" is right after the clocks change
- The crash-report email leaves out any quoted text from the error

### Help
- The User Manual is the one user guide, updated for automatic backups, Lite keeping its own data, priority levels, pausing recurring tasks, reminders, due-day notifications and more

## [2.655] - 2026-10-29

### Tours
- New, optional: a short Browse Routines tour (offered once Enable Tour Prompts is on) — moving between routines, Cards or Grid, sorting and search, and the way back to the list
- The routine switcher tour now shows the Expand button and the way to Browse

### Fixes & polish
- iPad in landscape (installed app): Focus View's ⋯ button no longer sits under the status bar
- The routine list's Recent order is now by when you last used a routine, the same as Browse — the routine you were on no longer drops down the list
- Browse's arrow keys work as soon as it opens, wherever focus is; Shift+arrows move too
- Alt+Shift+. closes the menu on a second press, as well as opening it
- User Manual opens in a new tab in a browser, so the app stays where you left it (in the installed app it opens in place)
- Reduce Motion now also stops the smooth scrolling in the menu, after adding a task, and on Recently used routines
- The list's sort buttons tell screen readers which sort is on


## [2.654] - 2026-10-29

### Browse Routines
- New: Browse Routines — open your routines one at a time, full screen, each in its own theme. Cards show the routines either side peeking in; Grid shows every routine as a tile
- In Browse, move with the ‹ › (they stay put whatever the name), the arrow keys (with or without Shift), a swipe, a mouse drag or the wheel; open with Open, a tap or Enter
- Search, Recent or A-Z order, and Import, right inside Browse
- Settings → Behavior → "When you open routines, show": List or Browse, now as radio buttons. New users on phones and tablets start in Browse; everyone else keeps the list
- The routine buttons say which view they open: in Browse the Home View button shows the cards and "Routines", and the menu reads Browse instead of Switch
- The routine list has an Expand button, for a roomier list on small screens
- Notifications wait while Browse is open and show when you close it (errors still show straight away)

### Shortcuts & polish
- New shortcuts: Alt+Shift+[ and ] step to the previous or next routine you used; Alt+Shift+S opens Settings; Alt+Shift+. opens the menu (☰ or ⋯); Alt+? shows every shortcut
- Optional single-key shortcuts (Settings → Behavior): M menu, S Settings, [ ] routines, ? the shortcut list
- The first-run screen links to sparkinCreations, miniCycle and the User Manual
- The + button now matches the routine button's width
- Fixed: three Settings switches saved several times per tap once Settings had been opened a few times
- Fixed: the Keyboard Shortcuts items reappeared on a phone held sideways


## [2.653] - 2026-10-29
- test(journey): wait for the main menu's own initial focus before using it
- revert(switcher): phone routine actions stay icon-only (long press names them)
- fix(switcher): instant first open, keyboard listbox, phone layout


## [2.652] - 2026-10-29
- test(focusMode): menu tests include Keyboard Shortcuts
- feat(keyboard): Focus View takes two Escapes to leave; Keyboard Shortcuts list in the menus
- feat(keyboard): Alt+Shift app shortcuts; fix stray body class after To-Do mode
- feat(tasks): Alt+Up/Down reorders the focused task; filtered moves skip hidden rows
- fix(first-run): keep keyboard focus on the welcome screen; intro Done/Skip and wording


## [2.651] - 2026-10-28
- fix(welcome-screen): "How cycles work" replays the onboarding of the current view
- feat(welcome-screen): "How cycles work" link replays the walkthrough for returning users
- fix(games): Whack-a-Order bests count every game; buttons follow routine order
- fix(games): Whack-a-Order reads 2.6 data, saves scores, and opens offline once unlocked


## [2.650] - 2026-10-28
- feat(reminders): turning a task's bell on switches reminders on
- fix(focus-view): the hidden header strip no longer blocks the Add task field
- feat(due-dates): show the due date on the task, open a picker to change it, optional due time
- site(product): credit Isaiah's card as a Chrome Web Store review; docs(chrome): reworded backup bullet for the next upload


## [2.649] - 2026-10-28
- site(product): five gold stars on Isaiah's testimonial card, labelled for screen readers


## [2.648] - 2026-10-28
- docs(chrome): flag the backup bullet for rewording on the next store upload
- site(product): the October backup entry is about visible, restorable backups, not automatic backups (those date to 1.66x)
- site(product): October highlights lead What's New; Isaiah's beta-tester testimonial
- docs(chrome): record the WHAT'S NEW block submitted with the 2.647 store build
- docs(chrome): match the WHAT'S NEW wording pasted into the dashboard
- docs(chrome): sync the store description to the live dashboard wording
- docs(chrome): add the rewritten-per-upload WHAT'S NEW block to the store listing


## [2.647] - 2026-10-28
- fix(switcher): keep the routine search applied when the mode filter or sort changes
- fix(switcher): keep the inline rename box readable and show the start of a long name
- chore(platforms): sync iOS, Android and desktop stamps to 2.646 (builds 64 / 72 / 2.646.0)


## [2.646] - 2026-10-28
- feat(settings): every control says what it does; tour prompts turn off as well as on; one Quick Actions tip
- fix(testing): debug report names the real version and active routine; one storage meter everywhere
- perf(switcher): a tap highlights the routine at once; Open loads it without a 100ms pause
- fix(switcher): keys typed in the inline rename box no longer trigger the row's shortcuts


## [2.645] - 2026-10-28
- fix(personalization): text on a photo background is white with a dark ring, so it reads on any photo


## [2.644] - 2026-10-27
- fix(menu): adding a quick action from the ☰ menu no longer closes the menu
- feat(history): Recreate closes History, lands on the Routine tab and highlights the new rows
- fix(personalization): uploading a background image switches Show Image on
- style(header): restore the frosted band behind the header and mode rows


## [2.643] - 2026-10-27
- docs(audit): record the three remaining decisions (gate the numbers, flat archive, incidents stay live)
- docs(audit): archive the private developer profile; add the quality-claims check; record decisions
- docs(audit): plan for the 10-round docs audit (accuracy, numbers → PROJECT_STATS, archive, sidebar)
- feat(search): sort chips reverse on a second tap; every filter and sort chip has a tooltip
- chore(platforms): sync iOS, Android and desktop stamps to 2.642 (builds 61 / 69 / 2.642.0)
- Revert "ci(temp): run the workflow on this branch, WebKit job x3 — revert before merge"
- test(backupManager): give each session-backup fixture a unique lastModified
- test(journey): seed through an init script so a pending save cannot clobber it
- ci(temp): run the workflow on this branch, WebKit job x3 — revert before merge
- fix(webkit): make the five flaky WebKit journeys deterministic; two were app bugs


## [2.642] - 2026-10-26
- fix(focus): Focus View ⋯ clears the iOS web app's status-bar glass too
- style(header): iOS web app header sits halfway between v2.640 and v2.641


## [2.641] - 2026-10-26
- fix(header): iOS web app header clears the status-bar glass — logo and ☰ were still soft at +24px


## [2.640] - 2026-10-26
- style(header): drop the frosted header band everywhere; iOS web app gets 10px more clearance


## [2.639] - 2026-10-26
- fix(header): iOS home-screen web app clears the status bar like the native app


## [2.638] - 2026-10-26
- fix(focus): no header frost in Focus View — Safari's home-screen web view blurred the logo and ⋯ into it
- fix(ios): adopt the UIScene lifecycle — the iOS 27.1 SDK trapped at launch


## [2.637] - 2026-10-26
- fix(focus): the Task tab browses the order the sort chip chose


## [2.636] - 2026-10-26
- fix(recurring): renaming a recurring task renames its template; reminder flag follows too; drifted templates heal at boot


## [2.635] - 2026-10-26
- fix(tasks): a checked task keeps its move arrows unless it is parked in the completed dropdown
- test(webkit): journeys run locally only; four timing checks wait on their condition
- chore(chrome): rebuild the Chrome extension payload at 2.634
- chore(platforms): sync iOS, Android and desktop stamps to 2.634 (builds 54 / 62 / 2.634.0)


## [2.634] - 2026-10-26
- fix(reminders): arm reminders from state at boot; one catch-up, not three


## [2.633] - 2026-10-25
- fix(modals): Task Options and Recurring stay on screen and clear of the notch on phones


## [2.632] - 2026-10-25
- fix(switcher): theme picker no longer collapses the routine list on phones; card clears the notch
- fix(header): logo, wordmark and ☰ stay crisp under the frosted header on iOS


## [2.631] - 2026-10-25
- feat(stats): the All Routines cleared figure says it counts toward badges, with an ⓘ note explaining the difference
- fix(wording): clearing-option labels are true in both states; Clear Completed says when tasks are pinned


## [2.630] - 2026-10-25
- fix(touch): ⋮ reopens a task row after a tap elsewhere closed it (iOS)


## [2.629] - 2026-10-25
- fix(reset): show the settle pause as a notification, not the loader
- fix: renaming the routine can be undone; factory reset settles 3s before it says it is done


## [2.628] - 2026-10-25
- fix(touch): tapping the background closes an open task row on iOS WebKit
- fix(undo): every undo/redo message names the step in the app's own words
- fix: undo names the step it undid; rename box survives background refresh; backup-gate messages say what to do


## [2.627] - 2026-10-24
- fix(modals): the recurring panel no longer opens empty after an in-place reset or restore


## [2.626] - 2026-10-24
- fix(mode): a task added right after a mode switch no longer vanishes
- fix(achievements): Auto/Manual Cycle clears no longer count toward cleared-task badges


## [2.625] - 2026-10-24
- Recurring: a pin holds in every mode, not just the one it was set in
- Recurring: pinned tasks read as paused; pause summary; honest reset history


## [2.624] - 2026-10-20
- fix(boot): stuck-worker fallback heals instead of reloading — the reload hangs on slow machines
- docs(boot): record the measured rejection of build-generated startup modulepreload hints
- fix(boot): apply releases without wiping the caches — tiered heal with a waiting-worker reload


## [2.623] - 2026-10-19
- docs(boot): record the reverted non-destructive update, its evidence, and what a retry needs
- revert(boot): back to the 2.620 version heal — offline reopens under an updated worker hung
- test(sw): give the release a CI-sized window and let the worker settle before the offline boots
- test(backup): assert on written content and write count, not millisecond timestamp keys
- test(sw): print the page's console tail, navigations and service workers when a boot or update check times out


## [2.622] - 2026-10-19
- fix(boot): reload onto a new worker even mid-session — an offline reopen after a release hung


## [2.621] - 2026-10-19
- perf(boot): first visits boot before the precache; a release no longer wipes the cache; splash fade matches its CSS


## [2.620] - 2026-10-19
- fix(ui): the first task's option-row room works on a fresh load
- feat(ui): split the first-run Focus View tip into a message and a drag hint
- fix(ui): keep default-positioned notifications off the task input bar
- fix(ui): unchecked dropdown tasks return to their saved slot after a reload
- feat(ui): animate tasks moving into and out of the completed dropdown
- style(ui): bring the option-button touch rules in line with CSS standards
- fix(ui): stop onboarding hints leaking under "All tasks complete!"
- fix(ui): give the first task's option row room only while it is open
- fix(ui): larger touch hit area for task option buttons; quiet first-run three-dots bail


## [2.619] - 2026-10-18
- style(onboarding): a blank line between the two tips in the Focus View first-run toast
- feat(personalization): readable footer and subtitle on vocab-theme presets; a colour you picked yourself gets the footer strip
- fix(contrast): the runner measures the real Personalization presets; preset text colours now read on their backgrounds
- style(footer): more contrast on request — OS setting or High Contrast mode; Golden Glow dark by default
- style(footer): plain white links over the gradient, no strip, every width
- docs(future-work): app lock plan — optional Face ID / Touch ID / fingerprint lock, all native apps
- feat(ios): daily backup files on iPhone, visible in the Files app


## [2.618] - 2026-10-16
- docs(legal): privacy policy 2.7 and terms name the device backup folder


## [2.617] - 2026-10-16
- feat(focus-view): keyboard focus on the exit button arms the help-tip dwell too
- feat(focus-view): Help window names the exit button when the pointer rests on it
- feat(focus-view): exit button uses the compress glyph, pairing it with the eye
- feat(onboarding): device-variant Focus View first-run toast with drag hint


## [2.616] - 2026-10-15
- feat(backups): daily backup file in a device folder on desktop and Android
- feat(backups): snapshot when the app is hidden, schedule the daily copy, skip unchanged state
- feat(settings): list the automatic backups under Data Management, each restorable
- chore(schema): finish the 2.5 → 2.6 sweep in comments, samples and docs
- docs(a11y): accessibility statement rewritten for WCAG 2.2 and what is actually tested; High Contrast checkbox ring wins
- refactor(di): rename the three Schema25-suffixed DI names to what they do
- refactor(schema): drop 2.5 names from internal helpers and the DOM priority flag
- feat(mcyc): close the 2.5 dual-write window in the .mcyc exporter


## [2.615] - 2026-10-13
- fix(focus): the undo/redo row sits on the nav-dots row on desktop instead of hanging off the bottom edge


## [2.614] - 2026-10-13
- fix(a11y): "Complete task" button at 5.8:1 in every theme; the app's Reduced Motion switch stops every animation
- feat(focus): tell returning users once that the × to leave Focus View moved
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.613] - 2026-10-12
- fix(a11y): re-audit fixes — named creation dialog, Settings and History focus, ⋯ Escape state; a11y CI in its own job
- fix(sw): precache motionPreference.js (the offline test caught the new module missing from the dev precache list)
- fix(shimmer): the + button's first-time shimmer follows state; a press always sticks
- test(journeys): the + button's first-time shimmer, start to finish


## [2.612] - 2026-10-12
- style(footer): phones get bare per-theme text, no glass strip


## [2.611] - 2026-10-12
- fix(footer): the copyright line sits inside the glass strip on phones


## [2.610] - 2026-10-12
- fix(menu): keyboard focus on the ☰ button is visible again after Escape
- style(footer): glass strip at 4.6:1 — the most transparent navy that passes
- style(footer): see-through glass strip with a heavier blur
- style(undo): lift the undo/redo row 3px clear of the footer strip
- style(footer): thinner blue glass strip instead of the navy band
- style(footer): white links on a navy glass strip
- style(tasks): restore the faint incomplete-checkbox ring
- style(footer): drop the band; the footer text carries the contrast per theme
- fix(a11y): focus returns to a visible control, dialogs wrap Tab, 3:1 checkbox ring, readable footer, one reduced-motion answer, Focus View Escape layering
- fix(reminders): desktop asks for consent and triggers the OS prompt when enabling
- fix(restore): a refused side-key write no longer leaves the app un-armed


## [2.609] - 2026-10-12
- feat(due-dates): system notification at 9:00 on the due day
- feat(reminders): schedule under the switch; "System notifications" in the apps
- feat(reminders): explain how due-date notices differ from task reminders
- feat(reminders): say when the next reminder fires, and which tasks it covers


## [2.608] - 2026-10-12
- fix(drag): split a drop target at its midpoint, not a third
- refactor(drag): name the touch hold and slop in constants beside the hint hold


## [2.607] - 2026-10-12
- fix(menu): Task Options entry reads +/- like the task row and the customizer, not -/+
- fix(help-window): let a long preamble wrap instead of running past the box
- test(journeys): make the suite honest on WebKit
- feat(ci): axe colour-contrast gate, WebKit runs, and undo order for layout drags
- fix(security): escape cleared-task ids in attribute context, sanitise cleared tasks on restore, bind the test runner to its frame, tighten CSP, clear the audit
- fix: restore survives a refused write; layout handles work from the keyboard; wheel, notification and documentation findings
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.606] - 2026-10-12
- feat(recurring): pause and resume a recurring task; removing one that is not in the list offers to put it back
- fix(recurring): a cleared occurrence's due date does not come back on the next recurrence
- feat(ui): Escape puts transient UI state back when nothing is open
- fix(menu): opening the task-options customizer from the main menu no longer leaves the page blurred
- fix(gestures): pull-to-refresh keeps its scroll container; carousel yields to a task drag and a stylus; layout drags survive capture loss; first layout drag is undoable; coin momentum follows the drag
- fix(gestures): disarm every press that ends without a mouseup; clamp and keep the notification panel; make layout handles and docks reachable
- fix(drag): end rows obey the pointer, a drag from the options is cancelled, an in-place drop writes nothing
- fix(drag): task reorder lands where released, reverts when abandoned, and never moves hidden tasks
- fix(reset): the start screen's use cases and tips rotate again after an in-place factory reset; finish with a real reload when safe
- test(lite): Phase 0 safety net — behavior tests + visual baselines in web/lite/tests
- fix(task-view): the routine card can be dragged up and down again; home view's box is the band


## [2.605] - 2026-10-11
- feat(progress): a modern routine progress bar — frosted track, gradient fill, width-driven, ARIA
- docs(lite): cleanup plan; build: never publish lite/tests or lite/*.md


## [2.604] - 2026-10-11
- fix(onboarding): a migrated or restored profile boots to its routines instead of the Welcome modal


## [2.603] - 2026-10-11
- feat(a11y): long-press labels on the Quick Actions arrows, the dark mode toggle and the personalization button
- chore(release): Lite 2.097 + Chrome Edition 1.4 (rebuilt)
- fix(lite): a pending auto-reset re-checks before it fires; web feedback error uses the styled block
- chore(release): Lite 2.096 + Chrome Edition 1.3 (rebuilt)
- fix(lite): feedback modal — one close control, modern look
- chore(release): Lite 2.095 + Chrome Edition 1.3
- feat(lite): high-priority indicator sits on the right, before the ⋯ button
- docs(chrome-lite): store summary — "Track your progress in cycles. Three modes."
- chore(release): Lite 2.094 + Chrome Edition 1.2
- feat(lite): toasts appear 8px below the mode selector
- feat(lite): modern toast notifications (CSS only)
- feat(lite): gradient progress bar and modern pill Complete button
- docs(chrome-lite): new store summary and add the Lite listing to STORE_LISTING.md
- feat(lite): drop "Routine Manager" — Lite is one checklist, not a manager
- fix(lite): phone mode selector no longer clips "Manual Cycle" after the chevron
- feat(lite): dropdown chevron on the mode selector (web + Chrome Edition)
- fix(lite): task rows use the full width of the list in focus mode (web + Chrome Edition)
- feat(chrome-lite): port Lite 2.093 to the Chrome Edition popup (v1.1)


## [2.602] - 2026-10-11
- docs(claude): note that Lite seems more popular with users than the full version
- feat(lite): modern task UI, drag-to-reorder, in-app modals, and stats/undo fixes
- revert(lite): restore the Lite app to its 2.600 state — in-progress edits were swept into the 2.601 release commit by mistake


## [2.601] - 2026-10-11
- chore(tests): refresh the recorded test count
- refactor(focus): Complete Cycle / Clear is its own fixed button; the eye only enters Focus View
- fix(focus): the panel control sits a hair under the Stats / Task panel, like the routine card's
- chore(tests): refresh the recorded test count
- feat(focus): the eye / × control follows the active panel — beneath the Stats and Task panels at their lower-right
- feat(backup): the Android app asks where to save a backup with the system Save As dialog
- fix(stats): the Stats panel is band-anchored in Focus View too, and the tour's banner shift no longer sticks
- fix(backup): the Android app saves backups to the device's Documents folder instead of opening the share sheet
- fix(focus): the list background hugs a short routine again instead of stretching to the band
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.600] - 2026-10-11
- fix(buttons): the global button hover colour only applies to real pointers


## [2.599] - 2026-10-11
- fix(backup): the iPhone / Android app saves backups through the share sheet; Task panel hover no longer sticks on touch
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.598] - 2026-10-11
- chore(tests): refresh the recorded test count (new backup tests + journey)
- feat(backup): Backup All Routines saves where the user chooses


## [2.597] - 2026-10-11
- fix(first-run): Restore from a backup file works after an in-place factory reset
- fix(home): a long routine stays inside the band on tablets and desktop instead of overflowing the nav dots
- fix(switcher): recently-used chips truncate with an ellipsis and keep their right padding


## [2.596] - 2026-10-11
- feat(focus): desktop Focus View joins the band — the list fills the space to the nav dots


## [2.595] - 2026-10-11
- fix(focus): a long routine fits the band on tablets and phones instead of overflowing the nav dots
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.594] - 2026-10-10
- fix(focus): desktop Focus View content keeps 5px clear of the header chrome
- fix(focus): the status pill clears the × exit by 5px instead of cutting into it
- feat(focus): the × exit sits where the eye button sits — same slot, same 36px circle
- feat(menu): the main menu's Focus View entry uses the same eye-in-brackets glyph
- feat(focus): Focus View button shows an eye inside the expand brackets
- feat(chrome): full-tab button takes the ×'s slot when the × is absent
- feat(chrome): "Open in full tab" button moves to the upper left beside Focus View's ×
- chore(chrome): manifest descriptions use the category wording
- docs(chrome): version the Web Store description in the repo
- chore(icons): every public page uses the blue favicon; Lite keeps the transparent mark
- fix(product): shorter header tagline so it clears the Try Now button on phones
- fix(redirects): force the /pages/product -> .html rule
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.593] - 2026-10-10
- chore(icons): app and product page use the blue-background favicon; Lite keeps the transparent mark
- seo(product): SOP clause in the meta description; /lite alias for the Lite app
- seo(product): one canonical URL, honest sitemap, visible FAQ, category wording
- feat(onboarding): "Try it yourself" follows the routine's mode; To-Do mode can finish onboarding
- test(journey): under a sort, the arrow must leave the stored order untouched
- copy(onboarding): tighter "All Set!" line; corner button reads Done on the last slide
- fix(ui): bulk actions refresh the status panel; reordering pauses while sorted; carousel announces slide position


## [2.592] - 2026-10-10
- fix(a11y): bulk check/uncheck keep each row's spoken status in step with its box
- feat(reset): factory reset can skip the safety backup, by explicit opt-out


## [2.591] - 2026-10-10
- fix(add-task): a rejected add keeps the typed text in the input
- fix(menu): section grids wrap long labels instead of clipping them


## [2.590] - 2026-10-10
- fix(undo): renaming a routine no longer wipes its undo history
- chore(desktop): sync shell version to 2.589.0 and rebuild installers


## [2.589] - 2026-10-10
- fix(validation): warn on truncated text and announce empty-name errors
- chore: ignore root-level skill scratch dirs so git add -A cannot ship them


## [2.588] - 2026-10-05
- docs: persona cards say routines and check-ins, not habits
- docs: marketing says repeatable process, not habit building
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.587] - 2026-10-05
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.586] - 2026-10-05
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.585] - 2026-10-04
- test: stop the in-app suite downloading a backup, and assert label keys not wording
- test: let factory-reset journeys past the v2.583 backup gate
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.584] - 2026-10-04
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.583] - 2026-09-25
- feat(settings): factory reset saves its backup where the user chooses (native Save dialog where available; closing it stops the reset and deletes nothing; plain download elsewhere)


## [2.582] - 2026-09-24
- fix(switcher): blank-click deselect is re-armed on every open (it died on the first close since Apr 2026); test: manifest lazyRequires check skips on bundled builds, customizer suite closes its dialogs so the dialog-host suite starts clean


## [2.581] - 2026-09-24
- chore(desktop): sync package-lock version with package.json (2.576 -> 2.578.0)
- fix(switcher): clicking blank space in the routine list or preview panel deselects the routine again (broken since v2.114); header controls no longer deselect. Release script now keeps desktop/package-lock.json in step with package.json


## [2.580] - 2026-09-23
- fix(ci): lower the legacy-read ratchet ceiling to the real count (171 -> 9)


## [2.579] - 2026-09-23
- fix(first-run): tour no longer hides the routine behind the welcome banner


## [2.578] - 2026-09-22
- feat(desktop): Linux builds — AppImage + deb for x64 and arm64, built alongside the macOS and Windows installers


## [2.577] - 2026-09-22
- feat(desktop): Electron app for macOS + Windows — same generated web payload on an app:// origin, offline-proven smoke gate, --desktop/--desktop-dist release flags; packaged builds no longer 404 boot-sw.js on boot


## [2.576] - 2026-09-21
- feat(updates): Check for Updates works — SW update on web, live-version compare with a store hint on Chrome/iOS/Android


## [2.575] - 2026-09-21
- feat(settings): the pre-migration copy can be downloaded, restored or deleted from Settings; restores read 2.5 backups again and clear undo
- docs(mcyc): record the exit criteria for the exporter's 2.5 dual-write window


## [2.574] - 2026-09-19
- docs(mcyc): date-stamp format 2.6 on the reference, the spec page and the product timeline
- refactor(state): retire the loadMiniCycleData wrapper (batch 3, boot layer)
- refactor(state): routine readers off the loadMiniCycleData wrapper (batch 2)
- refactor(state): settings readers off the loadMiniCycleData wrapper (batch 1)
- fix(search): no import-time self-init — the loader inits taskSearch after wiring
- docs(schema): tick the real-data and all-green boxes for the 2.6 release


## [2.573] - 2026-09-19
- feat(schema): Schema 2.6 — routines by id, priority as a level, one autoClear map
- wip(schema-2.6): helpers' internals on the 2.6 shape; SCHEMA.CURRENT = 2.6


## [2.572] - 2026-09-18
- fix(testing): dry-run scan skips taskOptionButtons — option ids, not task fields


## [2.571] - 2026-09-18
- docs(schema): file-by-file wiring checklist for the 2.6 release step
- feat(testing): dry-run the 2.5 -> 2.6 migration on real data, never writing


## [2.570] - 2026-09-18
- docs(ios): document the CLI device install path (xcodebuild + devicectl over WiFi)


## [2.569] - 2026-09-17
- refactor(schema): one predicate for every version gate outside the shape owners
- feat(import): read the 2.6 .mcyc fields ahead of the format bump
- refactor(task): priority batch 1 — toggle, picker and record copies onto the level helpers
- refactor(task): Rename A batch 1 — autoClear readers onto the cycleMode helpers
- refactor(routine): batch 5 — the tail of readers onto the cycleMode helpers
- refactor(routine): batch 4 of readers onto the cycleMode helpers
- refactor(routine): batch 3 of readers onto the cycleMode helpers
- refactor(routine): batch 2 of readers onto the cycleMode helpers
- refactor(routine): batch 1 of readers onto the cycleMode helpers
- feat(schema): pure 2.5 → 2.6 migration, tested and unwired


## [2.568] - 2026-09-15
- refactor(task): delete the DOM-scraping save helper
- fix(state): the legacy data wrapper no longer creates initial data as a side effect
- refactor(state): reminders, modeManager and statsPanel read AppState, not the legacy wrapper
- docs(state-truth): record #14 and #26 as measured and closed


## [2.567] - 2026-09-15
- fix(undo,loader): undo only offered when it changes something; repair runs inside update
- docs(state-truth): record #16 as measured, no live gap
- fix(di): AppState required on render, cycle-complete and backup
- fix(di): AppState required on add, complete and reset; chains gate sees aliases
- fix(undo): first real input switches undo on
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.566] - 2026-09-14
- refactor(migration): retire the pre-2.5 migration
- feat(priority): show priority as a level in the active theme's colours
- feat(priority): map a custom priority colour to its colour family
- fix(themes): preset priorityColor is each theme's High swatch


## [2.565] - 2026-09-14
- fix(state): never adopt or overwrite data written by a newer build


## [2.564] - 2026-09-14
- refactor(task): one read-side helper for legacy taskText
- fix(recurring): recreate recurring tasks in place, not at the bottom
- fix(ui): decide the Complete Cycle button from state, not the rendered list
- docs(schema): update 2.6 plan to include migration details and clarify priority storage changes
- docs(schema): clarify scope and impact of renames and priority levels in 2.6 plan
- docs(schema): update 2.6 plan to clarify priority color handling and migration rules
- docs(schema): enhance 2.6 plan with forward compatibility requirements and adaptability fixes
- docs(schema): update 2.6 plan to retain custom priority colors and align theme presets


## [2.563] - 2026-09-14
- feat(examples): add morning routine example
- docs(product): add September what's new entries
- docs: naming rules and schema 2.6 priority plan
- feat(utils): priority level helpers and theme swatch levels
- feat(utils): routine and autoClear naming helpers


## [2.562] - 2026-09-14
- refactor(progress): read completion, due dates and progress from AppState
- chore: untrack web/archive, exclude it from the build, ignore pptx
- docs: add codebase visual map and diagrams


## [2.561] - 2026-09-14
- docs(di): correct inaccurate comments in moduleLoader and diBase


## [2.560] - 2026-09-14
- docs(diBase): improve documentation clarity and accuracy for dependency markers and usage
- fix(tests): update test count and metadata in .test-count.json
- fix(onboarding): safety nets for the pre-boot welcome splash
- perf(onboarding): start the welcome splash at the tap, not after boot
- fix(notifications): keep titled cards in column layout inside dialogs
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.558] - 2026-09-09
- build(chrome): package the extension zip as part of the build


## [2.557] - 2026-09-08
- feat(onboarding): opt-in tour prompts, first-run hierarchy, ESC fallback fix


## [2.556] - 2026-09-07
- feat(menu): menu and close buttons follow vocab theme colours


## [2.555] - 2026-09-07
- feat(menu): main menu follows vocab theme colours


## [2.554] - 2026-09-07
- fix(switcher): Close button sits flush on mobile


## [2.553] - 2026-09-07
- fix(switcher): constrain the picker so Close never leaves the screen


## [2.552] - 2026-09-07
- feat(history): record how a cycle was completed and what a clear removed


## [2.550] - 2026-09-07
- fix(welcome): restore link now restores all routines, not a single import


## [2.549] - 2026-09-07
- docs: record deploy-verification chain and shim caching rationale


## [2.548] - 2026-09-07
- fix(a11y): WCAG AA contrast on first-run and Welcome screens; menu polish and docs


## [2.547] - 2026-09-06
- feat(welcome): Welcome Screen with parked-surface restore


## [2.546] - 2026-09-06
- docs(future-work): Lite import/adopt plan — prerequisite shipped in v2.544
- feat(tips): browsable tip archive carousel; split loading tips by audience


## [2.545] - 2026-09-06
- docs(future-work): add Welcome Screen and Tip Archive documentation
- chore: remove dead exit-mini-cycle button and trim 76 low-value HTML comments


## [2.544] - 2026-09-06
- docs(future-work): add Lite ↔ Full import and adopt plan documentation
- fix(backup): back up miniCycleLiteFocusMode (the one written Lite key missing from every key list); document miniCycleLiteCount as a dead read


## [2.543] - 2026-09-06
- fix(gate): es2020 syntax canary; late fallback honours force-full flag


## [2.542] - 2026-09-05
- docs(future-work): mark STATE_TRUTH_MIGRATION #4 fixed in v2.541
- Fix a regression from v2.541: the routine-switch screen-reader announcement decided 'is this a switch' by reading the title element AFTER the newly-awaited render, and another path can write the new title into that element during the gap. Captured before the await instead.


## [2.541] - 2026-09-05
- docs(future-work): record the decoration-parity evidence on P0 #4
- docs(future-work): re-price P0 and the ordering plan against measurements
- Boot and routine-switch now render through the same TaskRenderer.renderTasks() as undo/refresh, instead of keeping a second thinner renderer in routineLoader (STATE_TRUTH_MIGRATION #4). The per-task work was already shared; what the boot copy lacked was the completed/active partition, the try/catch that preserves the list on a mid-build throw, drag handlers, active-task-option restore and reapplyActiveFilter.


## [2.540] - 2026-09-04
- Reorder arrows: move the task the user pointed at. They took an index from #taskList.children and spliced cycle.tasks at it, so the completed-tasks dropdown or any non-default sort made them silently move the wrong task. Now resolved by task id, like saveDragReorder. Also: notify.reminderEnabled was defined twice, so the reminders notification dropped the schedule it had computed; new validate:keys gate fails CI on any duplicate object key.


## [2.539] - 2026-09-04
- docs(future-work): correct STATE_TRUTH_MIGRATION #10, #24, #30
- Recurring panel search: announce the result count to screen readers. Filtering changed the visible list with no announcement at all; only the zero-match case spoke. The live region lives inside the dialog because showModal() makes the body-level #live-region inert.


## [2.538] - 2026-09-04
- Import: never attach a recurring template to a task that is present and non-recurring (closes a hole in v2.537's orphan carry-over). Recurring panel: add its own search over the template list, shown once the list is long enough to scroll, with a distinct no-matches message.


## [2.537] - 2026-09-03
- Import: keep recurring templates that have no live task instance. A routine exported between occurrences lost its recurring tasks entirely — import rebuilt recurringTemplates from the task list alone. Carried-over templates are re-sanitized and rescheduled; the watcher spawns the instance at the next occurrence.


## [2.536] - 2026-09-03
- The quick dark-mode button now exposes aria-pressed and announces the flip. It is a toggle whose only state cue was its emoji — which is decorative AND overridden by the button's own aria-label — so it announced identically whether dark mode was on or off: name and role present, value missing (WCAG 4.1.2). The a11y gate now checks toggle state, which name-and-role checks cannot see.


## [2.535] - 2026-09-03
- Screen-reader announcements now clear the live region before writing, so repeating the same message is a real empty-to-text transition. Assigning identical text is a DOM change a MutationObserver sees but a screen reader does not re-read, which is why 'Cycle complete!' twice, or completing the same task twice, sometimes said nothing. All eight announcement call sites now go through one announce() helper.


## [2.534] - 2026-09-03
- Screen-reader announcements for routine-level context changes. Creating, switching and renaming a routine each replace the title and the whole task list, and all three were silent — the title is a contenteditable whose aria-label names the field, not the value. Also drops the redundant aria-checked from the native task checkbox, which overrode its own implicit state, and extends the a11y gate + routine-switch journey to assert announcements.


## [2.533] - 2026-09-03
- A failed version probe no longer reports as 'App is up to date'. checkForUpdates and the automatic verifyVersionFresh heal both treated a null serverVersion — offline, a non-200, or a body with no APP_VERSION — as a match, so a device whose probe keeps failing could never detect staleness and never healed. fetchServerVersion now checks res.ok, and both paths say the check could not be completed.


## [2.532] - 2026-09-03
- The Default sort chip did not restore the manual task order. Its click handler cleared originalTaskOrder before applySortToDOM ran, and the restore is guarded by that same variable — so pressing Default destroyed the order it was about to restore and left the last sort in place.


## [2.531] - 2026-09-02
- The focus Task panel's empty state now points at the Routine panel instead of the input-bar toggle. The bar is a child of #task-view, so on the Task panel it slides off-screen with its container — the old hint opened it on a panel the user could not see.


## [2.530] - 2026-09-02
- The focus Task panel's empty state drops the card chrome — a white card wrapped around 'Your routine is empty' read as a modal around nothing. Only the chrome goes; the measured focus-view geometry is untouched. The all-done state keeps its card.


## [2.529] - 2026-09-02
- test(stats): stop the test-count manifest dirtying the tree on every run
- Restored hidden-by-default for the input bar: the v2.522 empty-routine override defeated the teaching intent (miniCycle is a routine manager, and + already toggles the bar in Home view). Measured that Focus View was never a dead end — its empty state names the menu. The focus TASK panel, which really did render a blank hint, now gets that same guidance, and the empty-state headline reads 'Your routine is empty'.


## [2.528] - 2026-09-02
- The empty state now says what the app is for — 'Build your routine once — then run it as many times as you like' — above a shorter hint that names the control for the current view. The static home-view hint had also drifted from its label; both now match.


## [2.527] - 2026-09-02
- New routines no longer claim an input bar that isn't there: createNewMiniCycle hid the bar by hand and never cleared body.input-bar-visible, so the empty state said 'type in the bar above' with no bar — and hid the bar on an empty routine, re-creating the Focus View dead end.


## [2.526] - 2026-09-02
- test(recurring): de-couple two normalization tests from today's date
- Factory reset now downloads a backup before wiping, and a new validate:reset gate stops a storage key from silently surviving a reset. PROJECT_STATS test count now comes from the test runner instead of a grep.


## [2.525] - 2026-08-31
- fix(backup): drop the unreachable flush catch and fix its test doubles


## [2.524] - 2026-08-31
- fix: export live state on quota failure and keep Undo aria-labels in sync


## [2.523] - 2026-08-29
- fix(achievements): a badge earned by clearing tasks was still advertised as the next target in cycle mode. Badges unlock on an OR (cycles OR cleared tasks) but the progress readout scanned only the active mode's axis, so Habit Tracker earned via 5 cleared tasks still read 'Next badge: 5 more cycles'. The next target is now the first tier unearned on either axis.


## [2.522] - 2026-08-29
- UX review follow-up: name the reward vocabulary (badges unlock on cycles OR cleared tasks, themes on cycles only) so Stats stops reading as competing answers; show the task-input bar on an empty routine so Focus View is not a dead end; add personalization to the a11y gate, which found and fixed two unnamed toggles; give the desktop Stats panel the vertical space it was leaving unused.


## [2.521] - 2026-08-29
- test(recurring): de-race the hours formatter test that failed CI
- fix(reset): the progress bar kept the deleted routine's fill after a factory reset. It holds its value in an inline transform, so clearing the task lists never touched it; updateProgressBar() now runs as part of the dataless re-render.


## [2.520] - 2026-08-29
- fix(reset): a factory reset was silently undone by a second open tab, and left the deleted routine's cycle counts on screen. appState now drops its in-memory copy when another tab clears the data instead of ignoring the removal event; reloadWithLoader renders the dataless state (completed list + stats counters) alongside the task list and title it already cleared.


## [2.519] - 2026-08-28
- docs(splits): close the plan — nine priorities resolved, and what it got wrong
- docs(mcyc): the internal format doc contradicted the published spec
- docs(schema-2.6): rewrite the plan against measured reality
- test: pin the delete-when-complete reconciliation that prevents task loss
- refactor(preferences): setupEventListeners 455 -> 14 lines, six per-concern methods in place


## [2.518] - 2026-08-28
- refactor(recurring): extract the add-recurring-task flow, closing Priority 4


## [2.517] - 2026-08-27
- Quick Actions writers seed settings.quickActions themselves instead of bailing on it, via a shared ensureQuickActions() in actionUsage.js. Not a user-visible bugfix — measured, the boot seed does win the race on a first run — but it removes the silent-drop trap and a throw on data whose pinned array is missing.


## [2.516] - 2026-08-27
- Pin the first-run state contract: core-ready is not state-ready. New test:journey case measures all four states (empty origin, refused write, after the first-run choice, returning user). quickActionsManager's appInit dep is now required() and read unguarded per CLAUDE.md #19.


## [2.515] - 2026-08-27
- fix(history): cycle_completed logged the routine ID as its name — Schema 2.5 has no `name` field, so cycleData.name was always undefined


## [2.514] - 2026-08-26
- fix(labels): wire the preset label block that was written and never used — preferencesPresets rendered its own hardcoded duplicates of all 27 strings — plus the saved-preset row's buttons and the second reminder-notification title


## [2.513] - 2026-08-26
- fix(focus-view): centre the Task panel on the measured band instead of top: 47% — the last focus-view geometry outside the band model; it sat 35-37px below the routine card on phones and pushed 32px past the nav dots at 375x560


## [2.512] - 2026-08-26
- fix(focus-view): the routine no longer slides to the upper-right corner when swiping to the Task panel — the carousel's right-exit rule was reimposing translateY(-50%) on the band-anchored task view


## [2.511] - 2026-08-25
- ci: run the restore-script generator tests on every PR
- chore(lint): clear the 22 auto-fixable prefer-const warnings and lower the ratchet 360 → 338; drop the unverifiable '958 tests, 100% coverage' claim from package.json


## [2.510] - 2026-08-25
- refactor(release): extract restore.sh generation, closing Priority 7's last scheduled stage


## [2.509] - 2026-08-25
- fix(diagnostics): report the run's real test count instead of a hardcoded '1600+' that had drifted by half


## [2.508] - 2026-08-25
- fix(diagnostics): point the Test Suite Browser link at the isolated test origin, not the app's own


## [2.507] - 2026-08-25
- test(suite): Run All on a real-data origin hands off to the isolated test origin and autoruns, instead of dead-ending


## [2.506] - 2026-08-25
- test(meta): gate that every suite runner returns its counts
- fix(restore): the first-run "Restore from a backup file" screen now accepts the backup Settings actually writes, and Settings → Restore now accepts the pre-boot rescue screen's export — until now each entry point took only the format the other rejected


## [2.505] - 2026-08-25
- fix(tests): block the destructive Run All on non-test origins (it was wiping real routine data on minicycle.app) and restore the two statsPanel sub-module suites that silently reported 0/0


## [2.504] - 2026-08-25
- refactor(tours): move the thirteen tour definitions to a pure-data module and replace sixteen onEnter closures with a named visibility predicate (guidedTourManager 1,712 → 1,193; Priority 9 closed)


## [2.503] - 2026-08-25
- docs(splits-plan): assess guidedTourManager — Priority 9, a dedup not a split
- refactor(tours): collapse twelve near-identical tour prompts into one table-driven helper (guidedTourManager 1,962 → 1,712), plus four regression tests covering guards the copies left untested


## [2.502] - 2026-08-25
- perf(auto-uncheck): the daily auto-uncheck watcher now ticks at an idle rate
  when no routine has the feature enabled — 30s active, **2h idle**, mirroring
  what `recurringWatcher` already did.

  Previously it woke every 30s for the lifetime of the session regardless, even
  for users who have never turned the feature on. Each wake is only a cheap state
  read, so this is a battery/wakeup saving rather than a bug fix.

  `_switchInterval()` re-evaluates on every AppState change, on `setEnabled()`,
  and on `visibilitychange` (another tab may have enabled it while this one
  slept). Enabling the feature therefore returns an idle watcher to the fast rate
  **immediately**, not after up to two hours.

  **The tick rate is a responsiveness knob here, never a correctness one**, and
  that is what makes the idle rate safe. `checkAllRoutines()` asks an *interval*
  question — "have we passed today's trigger, and not yet reset?" — which stays
  true until midnight and is guarded by `lastResetDate`. Both the boot pass and
  the visibility handler run that same check unconditionally, so a slow tick can
  delay a reset for someone watching an open tab, but cannot lose one. There is a
  test asserting exactly that.

  This is precisely where the feature differs from `recurringWatcher`, which
  needs a 15s cadence, oversleep detection and a separate timestamp-based
  catch-up: its pattern gate asks whether *now MATCHES* the schedule, so a frozen
  or slow tick misses the matching minute outright. Nothing here can miss a
  minute, because it is not looking for one.

  Six tests added, all three new behaviours mutation-checked (forcing the active
  rate, dropping the immediate switch on enable, and breaking the idempotency
  guard each fail a distinct test).

  Also corrected two stale claims in `AUTO_UNCHECK_DAILY.md`: it documented a
  "60s tick" and a `TICK_INTERVAL_MS` module constant, neither accurate since the
  interval moved into `constants.js`.


## [2.501] - 2026-08-25
- refactor(onboarding): the welcome carousel moves to its own module. Priority 8
  step 3, and the step that closes it. No behaviour change.

  Carousel measured at **740** lines across **15** methods — the plan estimated
  ~466 across 5. One contiguous region, so it moved as a single block.
  **1,764 → 1,052**, under the plan's ~1,500 target.

  Its 22 instance fields stayed on the manager, as the splash's did. Two methods
  kept **thin delegators** there — `_scheduleFirstRunWelcomeAdvance` (called by
  `onboardingSplash`) and `_setFirstRunWelcomeMessageText` (called by
  `onboardingDemo`). That was the point: the sibling sub-modules keep addressing
  the manager, so neither needed a single line changed and there is no
  sub-module-to-sub-module edge to maintain.

  **Priority 8 total: 2,534 → 1,052 across three sub-modules and eighteen new
  tests**, in a file that had no coverage for any of the three clusters.

  Also fixed here, found by the version counter rather than by the refactor: a
  latent bug in `testingModal.tests.js`. It guarded against the app version
  falling back to the schema version with a **substring** check, and
  `'App Version: 2.500'.includes('App Version: 2.5')` is true — so it would have
  failed spuriously on every release in the 2.5xx range. Now compares the whole
  line. Verified by mutation that it still catches the real regression it was
  written for.


## [2.500] - 2026-08-25
- refactor(onboarding): the first-run splash moves to its own module, and both
  onboarding sub-modules switch to static imports. Priority 8 step 2. No
  behaviour change.

  Splash cluster measured at **329** lines — the plan's estimate said ~247,
  because it counted two methods where there are five. Seam again narrow: one
  outbound sibling call and one dependency. **2,065 → 1,764**, sub-module 350
  lines, six new tests.

  State was deliberately not migrated. The seven `_firstRunSplash*` fields stay
  on the manager and are reached through the back-reference, so `destroy()` still
  clears every timer it always cleared. `showWelcomeSplash()` and
  `_hideFirstRunSplash()` stay on the manager as thin delegators: appInit calls
  the first and two test files reach for both, so moving them wholesale would
  have been an API change dressed up as a refactor.

  **The load-point decision from v2.499 was wrong, and this step proved it.**
  v2.499 loaded the demo sub-module with a dynamic import inside `init()`.
  Applying the same shape to the splash broke **14 existing tests at once**: they
  construct the manager directly and never await `init()`, so `this._splash` was
  null on every synchronous entry point — and `_showFirstRunSplash` is reached
  from appInit, not from an awaited path.

  The fix is a precedent already documented in CLAUDE.md: **static import,
  constructed in the constructor**, exactly as `notifications` →
  `educationalTips`. There is no async init to hang a dynamic import on when the
  entry points are synchronous, and builds have been content-hashed since v2.301,
  so `?v=` was buying nothing. Both sub-modules were switched, which also removes
  the window where `this._demo` could be null.

  Net for onboarding so far: **2,534 → 1,764** across two sub-modules and twelve
  new tests, in a file that had none for either cluster.


## [2.499] - 2026-08-25
- docs(splits): verdicts for onboardingManager (god module, Priority 8) and preferencesManager (not one)
- docs(splits): close Priority 3 at 1,636 lines, with the non-split evidence
- refactor(onboarding): the first-run interactive demo moves to its own module.
  No behaviour change — this is Priority 8 step 1 of the large-module splits plan.

  `onboardingManager.js` was 2,534 lines and had been mislabelled "borderline
  (sequential step content)" for months. It is not step content: 13 lines of that
  file are template-literal HTML. It is four interactive subsystems sharing a file.

  The demo cluster was the narrowest seam in it, and re-measuring before the move
  confirmed every number the plan predicted: 470 lines reaching **one** sibling
  method (`_setFirstRunWelcomeMessageText`) and **one** dependency (`AppState`),
  touching no instance state beyond `this.deps`. Moved verbatim into
  `modules/ui/onboardingDemo.js` with two ownership rewrites, using the manager
  back-reference pattern (`this.m`) — the seam needed no interface at all.

  **2,534 → 2,065**, sub-module 512 lines, six new tests where there had been none.

  Two decisions worth recording, both about seams rather than size:

  - **The load point is set by the caller, not the cluster.** A lazy import at the
    demo's own entry point would have kept 470 lines out of the boot graph, but the
    welcome carousel renders two of these builders from *synchronous* slide
    callbacks — there is no await down there to hang an import on. Loaded in
    `init()` instead, and precached, so an offline first run doesn't reach the
    network for it.
  - **The delegating call sites are unguarded on purpose** — `this._demo._build…`,
    not `this._demo?._build…`. Per rule 19, broken wiring must throw and name itself
    rather than render an empty slide, which is precisely the silent feature loss
    this codebase spent v2.481 chasing.

  One hazard found the hard way and now added to the plan's checklist: a range-based
  move sweeps the NEXT method's JSDoc into the sub-module. It happened three times in
  this one move, and it is invisible — both files parse, lint is clean, and
  `validate:comments` passes because the identifiers still exist. All three docblocks
  were returned to their methods.


## [2.498] - 2026-08-24
- refactor(undo): extract undoTransactionDiff.js — 276 pure lines of change description


## [2.497] - 2026-08-24
- fix(di): guard the wrapper's RESULT, not just the wrapper — 9 lifecycle .catch sites could throw when a hook is unwired


## [2.496] - 2026-08-24
- refactor(undo): extract undoSnapshotUtils.js — 121 pure lines, the cluster around captureStateSnapshot rather than the function itself


## [2.495] - 2026-08-24
- refactor(undo): extract undoIndexedDB.js — the one cluster in undoRedoManager that owns its own state


## [2.494] - 2026-08-24
- site(mcyc): publish a pinned /schema/mcyc-2.5.schema.json beside the current one, so CI can rely on a schema that never shifts


## [2.493] - 2026-08-24
- site(mcyc): drop the left border accents, remove the incorrect .tcyc legacy claim, and clear the em dashes


## [2.492] - 2026-08-24
- fix(examples): add the required `name` field so Utesample-getting-started.mcyc can actually import


## [2.491] - 2026-08-24
- fix(site): move the /mcyc alias to _redirects — netlify.toml path redirects are inert here


## [2.490] - 2026-08-24
- site(mcyc): publish the .mcyc format as an open standard — spec page, JSON Schema, and /mcyc alias


## [2.489] - 2026-08-23
- docs: correct the '?v= is dev-only' claim, and re-scope the sweep it justified
- chore(html): delete the commented-out link to miniCycle-styles.css, a file that no longer exists


## [2.488] - 2026-08-23
- refactor(release): extract the CSP hash stage, and give it 17 tests
- docs(splits): record Priority 1 as shipped, and what the work disproved
- TODO(changelog): uncommitted work shipped in this release — describe it here


## [2.487] - 2026-08-23
- site(nav): surface Learn More, match its header, and fix two phone-width overflows
- test(layout): sweep the marketing page for horizontal overflow, 10 widths


## [2.486] - 2026-08-23
- perf(site): fix hero overflow, and cut the product page from 4.5MB to 444KB


## [2.485] - 2026-08-23
- types: drop two UserProgress properties nothing writes, and an orphan typedef
- docs(schema): achievements live in state.achievements, not userProgress
- docs(schema): correct six claims the code contradicts, add three real fields


## [2.484] - 2026-08-23
- refactor(switcher): extract routine actions via the manager back-reference pattern
- refactor(switcher): extract data repair, the last clean seam in the file
- refactor(switcher): extract the pure list transforms, and record why the rest stays
- refactor(switcher): extract the preview cluster, with the tests it never had
- refactor(switcher): extract the theme picker, with the tests it never had
- docs: add state-as-truth migration plan from Aug 2026 code review


## [2.483] - 2026-08-22
- Two latent seam defects found by an audit of the bug class behind v2.481. Neither
  was user-visible; both would have surfaced later, silently, and been reported by
  a person rather than caught by a test.

  **themeManager is now the sole owner of the themes-panel buttons.** `statsPanel`
  bound a second click handler to `#open-themes-panel` and `#close-themes-btn`,
  which themeManager already owned. `safeAddEventListener` only dedupes *identical
  handler references*, so both survived and both fired — making two things depend on
  listener registration order:

  - themeManager calls `renderVocabThemes()` only inside its `if (!open)` branch, so
    whichever handler opened the dialog first decided whether the modal's content was
    refreshed at all;
  - statsPanel set `_previousFocus` *unconditionally*, so running second it overwrote
    themeManager's capture with an element inside the now-open dialog — sending focus
    into a closed dialog on restore.

  Neither surfaced, because `renderVocabThemes()` is also driven centrally by
  `refreshThemeLabels()` (boot, theme change, routine switch, cycle completion,
  undo/redo). The removal is what makes it true rather than lucky.
  `StatsPanelRewards.openThemesPanel()` / `closeThemesPanel()` are gone; a test now
  fails if either returns.

  **The games panel repopulates its text on every open.** `populateGamesPanelContent()`
  ran only from `init()`. It writes the panel title, description and play-button text
  through `getLabel()`, and `games.description` / `games.play` are both in
  `LENS_SENSITIVE_KEYS` — so they change with the active vocab theme, while
  `refreshThemeLabels()` has never covered this panel. Written once at boot, the panel
  kept whichever theme's wording was live then.

  Latent only because no shipped theme overrides those two keys yet — all five were
  checked. The first one that does would have shipped stale wording that nothing
  reported. Three `textContent` writes moved into the open handler, which also makes
  this panel "rebuild on open", the one strategy of the three in use here that cannot
  fail this way.

  Both fixes are mutation-checked: each new test fails against the pre-fix module.

  Verified in a browser: the themes modal still opens, re-renders its vocab-theme
  section (proved by wiping the section first), and closes. Focus *restore* was not
  verified end-to-end — two probe attempts measured a hidden button, since the themes
  control lives inside the main menu — so that half rests on the structural argument
  (one owner cannot clobber another's `_previousFocus`) plus `test:a11y`, not on a
  measurement.


## [2.482] - 2026-08-22
- Three follow-ups to v2.481's reminder fixes, from external review. No
  user-visible behaviour change on the working path; all three harden it.

  **The hydration guard is now released in `finally`.** `_hydratingSettings`
  suppresses handler writes while the reminders form is filled from state. It was
  cleared at the end of the happy path, so a throw mid-hydration would strand it
  at `true` and every later due-date and privacy interaction would silently
  no-op — a failure shaped exactly like the bug the guard exists to prevent.
  Nothing in the guarded span can currently throw (`checkNotificationPermission`
  catches its own errors and returns `null`), so this was latent, not live — but
  that safety lived in another module and held by audit rather than by
  construction. Now it is structural.

  **`DEFAULT_REMINDERS` moved to `core/constants.js`.** v2.481 exported it from
  `dataAccess.js` to give readers and writers one base. That worked, but made
  every writer import from the legacy, stateful data-access layer — the same file
  that documents the versioned/unversioned module-instance hazard. `constants.js`
  imports nothing at all, so the defaults are now reachable without pulling that
  in, and the constant sits where this project's own rules put tunable defaults.
  `dataAccess.js` and `reminders.js` both import it from there.

  **An end-to-end journey now covers the path the bug actually took.** Two unit
  suites covered the two halves — that the panel clicks the real button, and that
  the opener hydrates the form — but nothing joined them, and the wiring *between*
  them is where the bug lived. The new journey pins Reminders to a Quick Actions
  slot, boots as a returning user with configured settings, clicks the real
  rendered slot, asserts the form shows stored values rather than HTML defaults,
  then expands the Privacy Notice and asserts nothing else moved.

  It reproduces the original failure exactly when run against pre-v2.481 code —
  form at `dueDates:false, repeat:1, freq:1`, then all three stored values
  destroyed — with 4 of its 9 assertions failing. Reminders had no end-to-end
  coverage at all before this.

  Also: one new unit test proves the `finally` change, failing when the release is
  removed. Both were mutation-checked rather than assumed.


## [2.481] - 2026-08-22
- fix(reminders): reminder settings could be silently erased. Enabling Due Date
  Notifications (or setting a repeat count or frequency) would come back later
  switched off, with no error and nothing in the data to show what happened.

  Two independent causes, both now fixed.

  **The form was not always loaded before it was saved.**
  `loadRemindersSettings()` — the only thing that fills the reminders form from
  stored state — is called from exactly one place, `openRemindersModal()`. The
  **Quick Actions** entry didn't use it; it called `modal.showModal()` directly.
  So opening Reminders from the panel showed a form still sitting at its HTML
  defaults, and `autoSaveReminders()` rebuilds the ENTIRE settings object from
  those controls. One innocuous action — expanding the Privacy Notice — wrote the
  blank form over the real settings:

  | setting | stored | after one Privacy Notice click |
  |---|---|---|
  | `dueDatesReminders` | `true` | `false` |
  | `repeatCount` | `5` | `1` |
  | `frequencyValue` | `45` | `1` |

  The Quick Action now clicks the real menu button, matching every other action in
  that switch, so hydration stays on the path. (Usage tracking moves to
  `actionUsage`'s delegated listener — recording it here too would double-count.)

  **The task-list 🔔 button did the same thing from outside the modal.** It called
  `autoSaveReminders()` after saving its own task state, and it lives on the task
  list, so it was reachable with the form never loaded at all — the more likely
  route in normal use. It had nothing to save: the task state is persisted
  separately and the global settings are unchanged by that click. Removed.

  **Underneath both: handlers no longer rebuild the whole object.** New
  `updateReminderSettings(patch)` merges onto `DEFAULT_REMINDERS` + current state,
  so each handler writes only the field it owns — due dates, privacy notice,
  browser notifications, indefinite, and the frequency triple (with the timer
  fields it derives). A stale or unloaded control can no longer reach its
  neighbours, which makes the hydration fix a second line of defence rather than
  the only one. Only the main Enable switch still writes the whole form; it owns
  `enabled` plus the timers, and cannot be reached without the modal being open.

  Two smaller faults fixed on the way: the due-date handler didn't `await` its
  save, and it was wrapped in `if (state.customReminders)` — so on a migrated or
  recovered profile missing that key it silently did nothing while appearing to
  work. `DEFAULT_REMINDERS` is now exported from `dataAccess.js` and used as the
  merge base, so a profile missing the key persists exactly the settings it was
  already displaying instead of a second, divergent set of defaults.

  Hydration itself is now guarded: setting `<details>.open` fires a real `toggle`
  event, so loading the form used to trigger a save of the value it had just read.

  Seven tests added across `reminders.tests.js` and `quickActionsManager.tests.js`,
  including the save → reconstruct → reopen round trip the suite never made. Six
  fail against the pre-fix code (verified by reverting each module and re-running).


## [2.480] - 2026-08-22
- fix(cycleMode): `resolveDeleteWhenComplete()` now implements the fallback order
  it documents. It validated the whole `deleteCheckedTasksSettings` map up front
  and substituted the per-mode defaults whenever *any* key was missing or
  non-boolean — which made the `deleteCheckedTasks` legacy branch below it
  unreachable. A routine saved before the per-mode split, or one whose map lost a
  key, silently got the default instead of the user's actual setting: in Cycle
  mode that reads as "clear on reset stopped sticking".

  It now reads the one key for the active mode, exactly as
  `syncTaskDeleteWhenComplete()` two functions below already did, so the
  documented priority holds — settings[mode] → legacy → default:

  | settings | legacy | mode | before | after |
  |---|---|---|---|---|
  | missing | `true` | cycle | `false` | `true` |
  | `{cycle:'yes'}` | `true` | cycle | `false` | `true` |
  | `{cycle:true}` | — | cycle | `false` | `true` |
  | `{cycle:true}` | `true` | todo | `false` | `false` |

  The defect predates the v2.478 extraction: a side-by-side run of the original
  `taskDOM` logic against the extracted helper differed on no case, because the
  original's wholesale validation killed its own legacy branch the same way. The
  extraction preserved it faithfully, bug included — it did not introduce it.

  Six tests added, three of which fail against the pre-fix source (verified by
  reverting the module and re-running the suite).


## [2.479] - 2026-08-22
- fix(first-run): the rotating loading tip no longer renders on top of
  "Restore from a backup file". On a short viewport the tip's bottom-anchored
  strip and the bottom of the choice column meet, and the two drew over each
  other.

  The tip now measures before it shows and stays hidden when it would sit within
  8px of the restore link. Measured rather than gated on a breakpoint, because
  whether they collide depends on three things a media query cannot see: the
  viewport, whether the browser is showing its own chrome, and how many lines the
  *current* tip wraps to — a three-line tip collides where a one-line tip does
  not, which is why the same device showed it sometimes and not others.

  | viewport | gap | tip |
  |---|---|---|
  | 393x852 | +41 | shown |
  | 402x656 (Safari with chrome) | −28 | suppressed |
  | 393x600 | −68 | suppressed |
  | 820x480 | −123 | suppressed |

  Scoped to the actual collision, not to short screens: a **returning** user on a
  393x520 viewport still gets tips, because the restore link only renders on the
  first-run choice screen — verified, since silently killing tips for every
  returning user is the way this would have gone wrong.

  No flash while deciding: the tip is `position: absolute` and only
  opacity-hidden, so it already has a real rect before it is shown. The check
  re-runs per tip and on resize/orientation rather than latching the first answer,
  and its listeners are removed when the rotation stops.


## [2.478] - 2026-08-22
- feat(focus): the Task view now shows the 🧹 clear-on-reset and 📌 kept
  indicators. Previously only the recurring glyph appeared there, so a task
  marked for removal looked identical to one that would survive — the routine
  list showed the difference, the card did not.

  The rule is not "show what `deleteWhenComplete` says". It inverts by mode and
  special-cases recurring tasks in both directions:

  | mode | condition | indicator |
  |---|---|---|
  | Cycle | opted IN to removal | 🧹 |
  | Cycle | recurring + removal | — (the recurring glyph already implies it) |
  | Cycle | recurring, opted OUT | 📌 |
  | To-Do | opted OUT of removal | 📌 |
  | To-Do | default (removes) | — |

  That logic now lives once, in `utils/cycleMode.js` as `getTaskResetIndicator`
  (plus `resolveDeleteWhenComplete` for the per-mode-setting → legacy-field →
  default priority chain), and **`taskDOM` was switched onto it** rather than
  left with its own copy. Copying it into the panel would have recreated the
  duplication fault line that module already exists to close, and the two
  surfaces could then disagree about the same task.

  The indicator carries an accessible name (`role="img"` + `aria-label`), unlike
  the decorative recurring glyph, because it is the only place that information
  appears on the card.


## [2.477] - 2026-08-22
- fix(todo): completing a task glows the logo green in **every** mode, To-Do
  included. Corrects v2.475, which read the report as "no logo effect in To-Do
  mode" and removed both effects; only the blue scan line was wrong there.

  Finishing a task is the same act whichever mode you are in, so the feedback is
  the same and there is deliberately no mode branch left in the handler. The scan
  line is a different signal — it means tasks were CLEARED — and stays on
  `taskCycleReset`'s clear path.

  Verified by reproduction rather than reasoning, since this contract has now
  been got wrong twice:

  | | on complete | on clear |
  |---|---|---|
  | To-Do | green glow | blue scan line |
  | Cycle | green glow | — |

  (The empty cell is an artefact of the probe: in Cycle mode that button
  completes the *cycle*, which plays `logo-spin`, a class the observer does not
  watch. It is not evidence that nothing happens.)


## [2.476] - 2026-08-22
- fix(focus): the Focus View input bar stays attached to the task list, matching
  Home view. v2.474 centred a short routine using `margin-top: auto` on
  `#task-card-group` — but an auto margin there absorbs the slack *between* the
  input bar and the card, so the bar stayed pinned to the band's top edge while
  the card floated down.

  Measured gap from the input bar's bottom to the card's top, at 393x852:

  | | 8 tasks | 2 tasks |
  |---|---|---|
  | Home view | 16px | 16px |
  | Focus, v2.474 | 16px | **141px** |
  | Focus, v2.476 | 16px | **16px** |

  Centring now happens on the container so the input bar, card and help window
  move as one block. It uses **`justify-content: safe center`**, and the `safe`
  is load-bearing: with content taller than the band the free space goes
  negative and plain `center` overflows *both* edges, which is what put the card
  back under the header at 820x480 during v2.474. `safe` falls back to
  flex-start exactly in that case — verified, the card still clears the chrome
  by 16px there. On engines without the keyword the declaration is dropped and
  alignment defaults to flex-start, which is the same conservative outcome, so
  the browser floor degrades safely rather than breaking.


## [2.475] - 2026-08-22
- fix(todo): completing a task in To-Do mode no longer plays a logo effect.

  The green logo flash celebrates progress toward a cycle, so it means nothing
  in To-Do mode, where nothing cycles. The blue scan line is the CLEAR signal —
  it belongs to the clear path in `taskCycleReset` — and firing it on completion
  made every checkbox tick look like a clear had just happened. To-Do mode now
  gets neither; the scan still plays when completed tasks are cleared, and cycle
  modes still flash green.

  Worth recording: which of the two wrong effects you got depended on module
  load order. `taskDOM` took `triggerLogoScan` as a **snapshot at wiring time**
  (`resolvedDeps.triggerLogoScan || null`), so if `uiEffects` hadn't loaded yet
  it captured `null`, the `isToDoMode && typeof fn === 'function'` test failed,
  and completion fell through to the *green* branch instead. A local probe
  reproduced exactly that, while the reporting device saw the scan line — same
  code, opposite symptom. The now-unused snapshot is gone from `taskDOM` and
  from its manifest entry; `taskCycleReset` resolves the same dependency lazily
  at call time, which is why the clear path was never affected.


## [2.474] - 2026-08-22
- docs: connect the focus-view band model to the home-view pattern it diverged from
- docs: record the Focus View band model and why five probes measured the wrong thing
- fix(focus): a short routine now sits centred in the Focus View band instead of
  pinned to its top edge with all the slack below. Follow-up to v2.473: anchoring
  fixed both band *edges*, but `#task-view` was still content-sized, so a short
  list simply started at the top.

  Two things were needed. `top` + `bottom` + `height: auto` makes the element
  *occupy* the band rather than be capped by it (a content-sized box gives
  alignment nothing to distribute), and `flex-grow: 0` on `#task-card-group`
  stops the card absorbing that space before the alignment can centre it.
  Shrink is untouched, so a list longer than the band still collapses to fill it
  and the full-list geometry is unchanged — card top 127, band 127–695 at
  393x852 / inset 61, exactly as before.

  Measured at 393x852 / inset 61 (slack above / below the content):

  | tasks | before | after |
  |---|---|---|
  | 8 | 0 / 0 | 0 / 0 (unchanged) |
  | 4 | 0 / 170 | 85 / 85 |
  | 2 | 0 / 285 | 143 / 143 |

  Centring is done with **auto margins, not `justify-content: center`**. When
  content exceeds the band the free space goes negative and centring overflows
  *both* edges — at 820x480 that put the card back under the header at y=70
  against a chrome bottom of 81. Auto margins resolve to 0 on negative free
  space, so short content centres and tall content stays top-aligned. The
  layout suite's "focus card clears the painted chrome" check caught this on the
  first attempt, which is what it was added for.


## [2.473] - 2026-08-22
- fix(focus): the Focus View routine title no longer sits inside the blurred
  header band, and `#task-view` is now anchored to a measured band rather than
  centred with a derived height.

  Two separate errors, both found by measuring the reporting device:

  **Bounding against the wrong element.** The card was held clear of the ✕ / ⋯
  buttons. What actually paints at the top is `.mini-cycle-header-row`
  (`backdrop-filter: blur(5px)`), and it extends *below* them — at inset 0 it
  runs to y=82 while the buttons end at 50, so the title landed inside it.
  `--header-total-height` is not the answer either: that element is transparent
  and spans the mode-selector wrapper focus mode hides, over-reserving ~35px.
  Which of the three sits lowest changes with `env(safe-area-inset-top)` and with
  the surface, so `headerLayoutManager` now publishes `--focus-chrome-bottom` as
  the max of the live rects while focus mode is active.

  **The centred model itself.** `top: 50% + 25px` with a height derived to clear
  the chrome only works while `50dvh + 25` sits near the available band's centre.
  At 820x480 the band runs 81 -> 349, centred on 215, against an element centred
  on 265 — so any height that cleared the top pushed the bottom past the nav dots,
  and the help window's clearance margin was truncated by `overflow: hidden`
  instead of pushing content up. `#task-view` is now anchored top-and-height to
  the band between `--focus-chrome-bottom` and `--nav-dots-clearance`, both
  measured. The doubling, the derived help-window clearance and the circular
  dependency between them are all gone.

  Band-anchoring reproduces every previously approved number exactly — card top
  127 and help bottom 695 at 393x852/inset 61, card top 98 at 402x656/inset 0 —
  which is the evidence the old formulas were computing this band the long way
  round.

- test(layout): the layout suite now covers focus view — that the chrome var is
  published, that it still *matches* the live chrome, that the card clears the
  painted band, and that the band clears the nav dots. This is the third
  consecutive release to get the focus-view top bound wrong; nothing was
  watching it.

- **Known gap:** at viewports under ~520px tall the content still cannot fit the
  band (the card-group's floor exceeds it) and `overflow: hidden` clips the help
  window — 29px past the band edge at 820x480, improved from 59px past the *nav
  dots* before. `min-height: 0` on the focus-mode task list recovers part of it.
  Not fixed: deciding what focus view drops when there is no room is a product
  call. The layout suite names this case explicitly rather than asserting it away.


## [2.472] - 2026-08-21
- fix(focus): the Focus View help window no longer runs into the Routine|Stats
  nav dots when the browser shows its own chrome. `--focus-help-window-clearance`
  is now derived rather than a fixed px.

  Both edges involved are known, and solving for the clearance cancels the
  viewport term entirely:

  ```
  view.bottom = 100dvh + 2*offset - chromeBottom - cardGap
  navTop      = 100dvh - navDotsClearance
  clearance   = 2*offset - chromeBottom - cardGap + navDotsClearance + gap
  ```

  So the correct value never depended on viewport *height* — but it does depend
  on `env(safe-area-inset-top)` via chromeBottom, which no fixed number can
  express. 80px was right at a 61px inset (installed app) and 61px too small at
  inset 0, where Safari's own chrome covers the island and the equation asks for
  141px. Same build, same device, different surface.

  Measured gap above the nav dots, previously overlapping at 402x656:

  | inset | viewport | gap |
  |---|---|---|
  | 61 | 393x852 | 25 |
  | 0 | 402x656 | 25 |
  | 61 | 375x812 | 25 |
  | 0 | 393x852 | 35 (cap not binding — more room, never less) |

- fix(layout): `headerLayoutManager` now re-measures on focus-mode enter/exit.
  Focus mode moves `#nav-dots` (`bottom: 80px` there), which changes
  `--nav-dots-clearance`, and nothing was firing on that transition — no resize,
  no orientation change, and the dots don't resize so the ResizeObserver stayed
  quiet. The published value described whichever mode the app was in at the last
  measure, which the clearance above reads directly.


## [2.471] - 2026-08-21
- style(focus): another 20px of the Focus View bottom gap goes to the content.
  `--focus-help-window-clearance` 100px -> 80px: list 457 -> 477, card 489 -> 509,
  and the gap above the nav dots closes from ~45px to ~25px. The card's top edge
  is unchanged, so the 16px chrome clearance holds. `test:layout` still passes
  all 60 invariants across 7 viewports — but 25px is close enough to the
  "task-view (and its help window) clears nav dots" bound that any further
  reduction should be driven by that test rather than by eye.


## [2.470] - 2026-08-21
- style(focus): the Focus View logo sits 6px lower (`--focus-logo-rise` 10px ->
  4px), and the task list, progress bar and help window are 50px longer.

  The extra length came from slack that was already there. `#task-view` is a
  fixed-height flex column whose only growable child is `#task-card-group`
  (`flex: 1 1 auto`), and `#help-window`'s bottom margin
  (`--focus-help-window-clearance`) was the one thing consuming the free space —
  at 150px it consumed all of it, so flex-grow had nothing to distribute and the
  list was shorter than it needed to be. Measured at 393x852 with a 61px inset,
  the help window ended at y=625 while `#nav-dots` began at y=720: 95px sitting
  idle.

  150px -> 100px spends 50px of that: list 407 -> 457, card 439 -> 489, and
  ~45px of visible gap remains above the nav dots. The card's top edge does not
  move, so the 16px chrome clearance is unchanged. `test:layout`'s "task-view
  (and its help window) clears nav dots" invariant holds across all 7 viewports
  and is the guard against going further.


## [2.469] - 2026-08-21
- fix(focus): the Focus View clearance equation no longer reserves 64px that
  isn't there. v2.466 introduced `--focus-card-inset-top: 64px` as the gap
  between `#task-view`'s top edge and the visible card's. That 64px is
  `#task-input-row` — which focus mode hides. The local probe simply had it
  visible, so a state artefact got tokenised as geometry.

  An on-device reading via `?layoutdebug=1` reported `inset(view->card) 0`,
  which means the cap was granting the card 2x64 = 128px more height than it
  may have (the term doubles, the element being centred) and letting it ride up
  under the chrome wherever the cap binds. It also reported `env safe-top 0` in
  Safari, where the browser's own chrome covers the island — so the same build
  behaves differently in-app and standalone.

  The inset is state-dependent, so the equation now assumes the worst case of 0.
  When the input row IS visible the card sits lower than strictly required,
  which is the safe direction. Both of the reporting device's contexts now clear
  by exactly the 16px gap, and the cap actually binds in each — previously it was
  inert, clearing by luck rather than by construction:

  | context | viewport | env | chrome bottom | card top | clearance |
  |---|---|---|---|---|---|
  | in-app Safari | 402x656 | 0 | 50 | 66 | 16 |
  | standalone | 393x852 | 61 | 111 | 127 | 16 |


## [2.468] - 2026-08-21
- style(focus): the Focus View card sits a little lower. `--focus-card-chrome-gap`
  goes 8px -> 16px, which on a long list moves the card's top edge down 8px and
  shortens it by 16px (the doubling is because the element is centred). Measured
  at 393x852 with a 59px simulated inset: card top 117 -> 125, height 523 -> 507.


## [2.467] - 2026-08-21
- feat(debug): loading any page with `?layoutdebug=1` and entering Focus View now
  renders a diagnostic overlay with the clearance geometry. It exists because two
  of the inputs to that arithmetic cannot be observed off-device:
  `env(safe-area-inset-top)` is 0 in every headless browser, and whether iOS
  *resolves* the `max-height` calc at all — as opposed to dropping it as invalid —
  is not visible from a desktop engine. The decisive line is `view.maxHeight`:
  a length means the cap applied; `none` means the declaration was dropped and
  the card sized to content.

  Renders only with the query param present, tears down on Focus View exit and on
  `destroy()`, and is `aria-hidden` — it is developer diagnostic output, so its
  text is deliberately not routed through `getLabel()`.


## [2.466] - 2026-08-21
- fix(focus): the Focus View task card is no longer far too short. 2.465 fixed
  the clipping but over-corrected badly, and for two separate reasons: it kept
  the *wrapper's* top edge clear of the chrome rather than the visible card's —
  missing the 64px inset between them, which costs double because the element is
  centred — and it stacked a redundant `padding-top` on top of that cap. The
  clearance is now written against the card's own edge.

  Measured at 393x844 with a simulated 59px safe-area inset (Chromium exposes no
  way to set `env(safe-area-inset-*)`, so the two rules that consume it are
  restated with a literal):

  | | card height | card top | vs chrome bottom (109) |
  |---|---|---|---|
  | 2.464 (pre-fix) | 550px | 103 | **6px overlap** — the reported clipping |
  | 2.465 (shipped) | 294px | 290 | 181px gap — far too short |
  | 2.466 | 523px | 117 | 8px clear |

  27px shorter than 2.464 rather than 256px shorter.

  (The first four probes of this reported the wrong layout: `main.css:346` un-fixes
  `#task-view` under BOTH `body.onboarding-active` and `body.first-run-welcome-active`,
  and dropping only the first still measures the flow layout. The probe now asserts
  `position === 'fixed'` and throws instead of reporting numbers from the wrong state.)


## [2.465] - 2026-08-21
- fix(focus): a long task list no longer rides up under the Focus View header.
  The view is centred, so once its content reached the old `100dvh - 10px` cap
  its top edge climbed past the logo and the ✕ / ⋯ buttons and clipped the
  routine title. The cap is now DERIVED from where that chrome actually ends
  rather than from a fixed allowance. Measured at 390x844: the view's top edge
  sat at y=30 against chrome ending at y=49 — a 19px overlap — and now sits at
  y=50, exactly clear.

  (The mark-only and 36px logo changes listed by the release tooling here
  already shipped in 2.464 — see that entry.)


## [2.464] - 2026-08-21
- test(tips): cover the extracted educational-tips class, and record the deps gap
- docs(splits): add a DONE condition, and gate the checklist on what actually caught the last two split bugs
- fix(tips): stop an early empty cache from erasing dismissed tips
- refactor(tips): align the extracted module with the app's own patterns
- feat(focus): the miniCycle logo now stays visible in Focus View. The header's
  chrome (menu button, mode selector, saving indicator) is hidden individually
  instead of hiding the whole header, so the logo survives. Focus View shows the
  MARK only — slightly enlarged — with the wordmark and "ROUTINE MANAGER"
  subtitle left out: both address someone who does not yet know the app, and this
  view is for someone mid-routine who does.


## [2.463] - 2026-08-21
First module split from the splits plan since v2.347, and one real fix that the
split surfaced.
- fix(tips): dismissed educational tips could be wiped. If a tip-bearing
  notification appeared before the data source finished wiring, the manager
  cached "nothing dismissed" permanently — so already-dismissed tips reappeared,
  and the next dismissal saved that empty map over every dismissal the user had
  accumulated. The cache now distinguishes "could not load yet" from "nothing
  dismissed" and retries, and saving merges a change into stored data instead of
  replacing it wholesale.
- refactor(notifications): EducationalTipManager moves to its own module,
  `utils/educationalTips.js`. The two classes shared a file because a tip is
  delivered as a notification, but tracking what a user has already learned is a
  different job from rendering a toast. notifications.js drops from 1,928 to
  1,741 lines and re-exports the class, so every existing importer and the test
  suite reach it unchanged.
- test(notifications): guard the new split seam — the re-export, the facade using
  the class it re-exports, and the live deps getter. Capturing deps by value at
  construction (an easy "simplification") passes every other test and would stop
  late-injected deps ever arriving.
- refactor(constants): `DATA_SELECTORS.tipById()` replaces three hardcoded
  `#tip-${id}` selectors in the extracted module, matching the CSS.escape'd
  builder pattern its neighbours already use.


## [2.462] - 2026-08-21
No user-facing change. Internal correctness work on the stats panel's module
contract, ahead of further module splits.
- fix(manifest): statsPanel no longer claims three DI names it does not supply —
  openHistoryModal / openClearedTasksModal / openAchievementsModal belong to the
  history, cleared-tasks and achievements managers, which the loader already
  routes to. The duplicate claim registered a second, unreachable copy.
- test(statsPanel): guard the showTaskView / showStatsPanel delegates the way
  navigatePanels is guarded. A delegate that goes missing — or merely forgets to
  return — makes callers no-op silently instead of failing; that shipped once
  already: the v2.347 split dropped navigatePanels and three-panel swipe stayed
  broken until v2.387, found on a device rather than by a test.
- docs: splits-plan assessment of four previously-uncovered modules, scripts
  brought into scope, residuals closed, Quick Actions architecture corrected,
  user-manual terminology fixed.


## [2.461] - 2026-08-21
- a11y: hide focus-mode chrome from AT without depending on `inert`
- test(probe): prove the duplicated Quick Actions are exposed to AT only once
- a11y(switcher): one accessible name for the routine actions, at every width


## [2.460] - 2026-08-21
- feat(touch): hold an icon to see what it does, without doing it
- build: stop publishing tooling config, and refuse to drop the two that must ship
- build: never publish a .cjs from the web/ root
- chore(tests): move stray probe scripts out of the published site root


## [2.459] - 2026-08-20
- fix(quick-actions): no gap from a retired id, and a prototype-proof registry


## [2.458] - 2026-08-20
- fix(usage): count clicks on a button's own label, and stats from every entry point


## [2.457] - 2026-08-20
- style(ui): halve the section collapse duration to 150ms


## [2.456] - 2026-08-20
- fix(ui): collapse-all covers the whole modal, and only in accordion mode


## [2.455] - 2026-08-20
- feat(ci): gate the appContext API surface


## [2.454] - 2026-08-20
- feat(ui): animate section collapse, close-all on chrome click, document the schema keys


## [2.453] - 2026-08-20
- fix(sw): precache collapsibleSections.js


## [2.452] - 2026-08-20
- feat(ui): "Open one menu section at a time" across menu, settings and personalization


## [2.451] - 2026-08-20
- feat(focus): reach Settings without leaving Focus View
- docs(release): correct why the changelog range cannot use git tags


## [2.450] - 2026-08-20
- fix(release): changelog dedupe matched prose, so reworded releases came back


## [2.449] - 2026-08-20
- fix(tasks): a list re-render no longer counts as a hover


## [2.448] - 2026-08-20
- fix(help): temporary messages never cleared themselves


## [2.447] - 2026-08-20
- fix: report factory-reset failures honestly, refresh mode help on the toggle path


## [2.446] - 2026-08-19
- fix(ui): factory reset left the old routine title; a mode change froze the help window across a routine switch


## [2.445] - 2026-08-19
- test: pin repeat factory resets and the reset's storage contract
- fix(reset): report real outcome, keep the device gate, clear plugin keys, re-ask the first-run choice
- fix(reset): close undo's IndexedDB before deleting it, and reopen after


## [2.444] - 2026-08-19
- test(journey): pin the stats panel to state after a To-Do clear
- fix(todo): clearing completed tasks left the stats panel showing old counts


## [2.443] - 2026-08-19
- feat(release): --note supplies the changelog line for uncommitted work
- fix(a11y): daily-reset DOM fallback left the row label saying Completed
- fix(a11y,ci): use a real button, and run the a11y gate where a browser exists
- fix(a11y): custom-control semantics, plus a gate covering 12 surfaces
- docs(changelog): describe 2.440 — the games Schema 2.5 fix


## [2.442] - 2026-08-19
- fix(a11y): the completed-tasks header is a real <button>, not an <h3> with a role
- fix(ci): test:a11y needs a browser — it was running in the lint job

## [2.441] - 2026-08-19
- fix(a11y): cycle reset left every row announcing "Completed" over an unchecked box
- fix(a11y): task-option checkboxes had no accessible name, and no linked description
- fix(a11y): a future due date stripped the task row's accessible name entirely
- fix(a11y): Recreate could not be operated by keyboard at all (WCAG 2.1.1, Level A)
- fix(a11y): history tabs expose tab semantics; completed-tasks header is keyboard-toggleable
- build(a11y): add test:a11y — 12 surfaces, custom controls must be operable and named
- perf(daily-reset): auto-uncheck checks every 30s instead of 60s

## [2.440] - 2026-08-19
- fix(games): read tasks from Schema 2.5 — two mini-games still used pre-migration keys


## [2.439] - 2026-08-19
- refactor(recurring): extract the last four panel setup methods
- test(journey): fail on DI wiring gaps, and cover To-Do mode
- fix(di): declare startReminders and checkAchievements on taskCore
- fix(stats): cycle reset never counted the tasks it deleted
- fix(di): To-Do mode recorded no cleared tasks — the recorder was never declared
- fix(di): read required deps unguarded so broken wiring cannot hide


## [2.438] - 2026-08-19
- fix(di): declare startReminders and checkAchievements — both were silently undefined


## [2.437] - 2026-08-19
- fix(stats): cycle reset never counted the tasks it deleted — To-Do mode could unlock no task milestone
- test(reset): pin the counter and the recurring exclusion


## [2.436] - 2026-08-19
- fix(di): To-Do mode recorded no cleared tasks — taskCore never declared the recorder


## [2.435] - 2026-08-19
- fix(di): read required deps unguarded — 210 sites where `?.` hid broken wiring
- test(di): wire required deps in statsPanel and settingsManager base setup
- build(di): add validate:chains gate — a required() dep may never be optional-chained
- fix(release): changelog no longer re-lists released commits when tagging stalls


## [2.434] - 2026-08-18
- fix(cache): 11 HTML routes were served with a one-year cache


## [2.433] - 2026-08-18
- refactor(icons): task buttons use the central registry


## [2.432] - 2026-08-18
- refactor(recurring): one definition of a recurring template


## [2.431] - 2026-08-18
- fix(recurring): restored recurring tasks never fired again
- fix(release): warn about uncommitted work regardless of --changelog
- fix(release): never let uncommitted work ship without a changelog line
- docs(changelog): record 2.430 — the release commit swallowed the fixes


## [2.430] - 2026-08-17
- fix(modals): clamp every dialog to the viewport — four modal families clipped on phones
- fix(storage): centre the storage viewer; div-era positioning outlived the <dialog> migration
- test(layout): assert no dialog exceeds the viewport, across all 7 sizes


## [2.429] - 2026-08-16
- fix(csp): discover CSP sources — three deployed pages were blocked, not hygiene
- refactor(modals,onboarding): finish the registry routing; delete a misleading gate
- test(time): remove the last clock dependencies, and prove there are no others
- docs(refs): repoint 25 dangling doc citations, and gate the class


## [2.428] - 2026-08-16
- refactor(task-view,update): dock zones to constants; update toast names versions


## [2.427] - 2026-08-16
- fix(task-view): bound the drag play area by the MEASURED chrome, not a guess
- fix(release): never push the tag when the branch push failed


## [2.426] - 2026-08-16
- fix(task-view): make the position clamp scroll-independent; guard no-op reset
- fix(task-view): coalesce layout writes; clamp and validate saved positions
- docs(task-view): correct a banner that described a prototype, not the code


## [2.425] - 2026-08-16
- feat(boot): show which version the update screen is moving between
- fix(csp): hash the document.write'd script — pre-boot cache clear was blocked


## [2.424] - 2026-08-16
- fix(import,share,routine): restore two modals the ENFORCE_REQUIRES flip killed
- feat(di): warn when a module reads a dep it never declared
- docs(incidents): record nav-dot overlap provenance; generalise to REVIEW_PATTERNS
- fix(a11y): modal chrome keeps AA contrast under every colour theme


## [2.423] - 2026-08-15
- fix(a11y): modal heading and selected row keep AA contrast under every colour theme
- test(layout): theme-contrast gate sweeps light + dark against every colour theme and preset


## [2.422] - 2026-08-15
- fix(a11y): vocab-theme presets no longer leak into the dark-mode modal


## [2.421] - 2026-08-14
- fix(nav): stop nav dots overlapping so the Routine dot is clickable


## [2.420] - 2026-08-14
- fix(a11y): hand focus into and back out of Focus View


## [2.419] - 2026-08-14
- fix(tasks,a11y,copy): recurring tasks excluded from Cleared Tasks; menu ARIA; QA copy pass


## [2.418] - 2026-08-14
- feat(di): enable ENFORCE_REQUIRES — modules receive only declared deps
- refactor(task): drop taskDOM's dead dueDates/reminders deps
- build(di): declare taskDOM's self-routed trio — all 5 journeys pass under ENFORCE_REQUIRES
- build(di): declare taskCore's forward-through chain; validate:di learns resolvedDeps
- test(journey): surface DI-shaped console warnings


## [2.417] - 2026-08-13
- build(di): declare taskDOM's forward-through deps, teach validate:di _rawDeps
- refactor(state): one repair+derive for deleteWhenComplete, fixing routineLoader data loss
- test(taskViewLayoutManager): cover persistence, gates, drag interrupts and teardown
- build(stats): retire the cross-repo sync, document the metrics pipeline
- docs(stats): point PROJECT_STATS at the JSON endpoint and the shared counter
- build(stats): publish dist/stats.json from one shared counter
- docs(future-work): audit pass — archive 13 shipped plans, correct drifted statuses, extract live residuals
- docs(changelog): note the resume re-measure in the 2.416 entry
- docs(changelog): drop 2.415 entries duplicated into the 2.416 section


## [2.416] - 2026-08-13
- fix(layout): observe the header's border box — a padding-only inset change was invisible
- fix(layout): re-measure the header on foreground resume (visibilitychange), for a PWA restored with a different safe-area inset


## [2.415] - 2026-08-13
- refactor(state): delete the unreachable initial-state factory, retarget its tests


## [2.414] - 2026-08-13
- fix(touch): give touchscreen laptops a tappable affordance without losing hover


## [2.413] - 2026-08-13
- fix(mode): make a routine mode switch one transaction, and one undo step
- docs(readme): taskcycle.app demos the upcoming TaskCycle, not the 2023 project
- docs(readme): taskcycle.app is the demo, not Pro
- docs(readme): fix positioning (routine manager, not habit tracker), retire stale claims, floor-phrase stats


## [2.412] - 2026-08-12
- fix(stats): pin title outside the scroller with a top fade mask — no more show-through on the glass title
- feat(gates): validate:labels registry gate; fix undo/redo history rendering, stale label, pluralization; scroll-clip padding; manual refresh


## [2.411] - 2026-08-11
- fix(reminders/data/undo): re-arm reminders on reset; state-sourced reminder checks; gate restore on safety backup; drop truncated literals in salvage; record swallowed init failures; shed redo before undo


## [2.410] - 2026-08-11
- chore(build): sweep iCloud duplicate cruft before platform builds (v2.273 ENOTEMPTY class)
- fix(state): pass adopted state to subscribers on cross-tab sync; inert mode description; refuse non-array task updates
- chore(chrome): rebuild extension to v2.409 (was stale at 2.337)


## [2.409] - 2026-08-11
- feat(gates): validate:builtins — no post-es2020 built-ins; fix undo .at(-1) on old Safari


## [2.408] - 2026-08-11
- fix(names): own-property check for routine names; retire object-injection lint noise


## [2.407] - 2026-08-11
- fix(lint): restore the warning gate to green and lower the ratchet to 970
- docs(review): add §0 — verify a finding by running it before acting on it


## [2.406] - 2026-08-11
- fix(boot): guard post-waitForCore state reads; record why callers must not bail


## [2.405] - 2026-08-11
- fix(sw,css): precache bypasses HTTP cache; tokenize the charcoal prompt surface
- chore(stats): derive the module table from modules/*, add the missing platform row


## [2.404] - 2026-08-11
- fix(di): preserve late-binding getters through resolve; harden validation and facade failure modes
- ci(validate:comments): gate identifiers named in comments at zero


## [2.403] - 2026-08-11
- refactor(stats): delete the dead second copy of the gesture handlers
- docs(renderer): put the search-visibility comment back on its own dep


## [2.402] - 2026-08-11
- fix(search): an active filter/sort no longer vanishes on re-render


## [2.401] - 2026-08-10
- fix(boot): clear waitForCore/waitForApp timeout timers, report readiness


## [2.400] - 2026-08-10
- fix(state): guard totalCyclesCreated increments, backfill the counter
- fix(preferences): normalize hex before colour arithmetic; guard the apply boundary


## [2.399] - 2026-08-10
- fix(diagnostics): repaired tasks get a string id, not a number
- fix(diagnostics): report real versions, make schema validation able to fail
- fix(diagnostics): Repair Corrupted Data can no longer delete a real routine
- fix(onboarding): stop locking established users behind the first-run chooser
- docs: mark highPriority null-default fix shipped in v2.398


## [2.398] - 2026-08-10
- fix(task): persist highPriority as false, not null, on created tasks
- docs: mark pretty-URL Part 1 shipped in v2.397, Part 2 still open


## [2.397] - 2026-08-10
- fix(headers): no-store for pretty URLs — /minicycle was cached for a year
- refactor(modal): drop the inert focus-restore call, document the native contract
- fix(modal): clear _previousFocus after close; pin focus-restore contract
- ci(validate:di): gate declared-but-undeliverable deps at zero
- docs: verify vocab-theme modalBg, add Quick Colors retint gap
- docs: first-run splash lockout — graduation contract vs shouldShowOnboarding gate
- docs: record prompt-modal token gap + deliberate designs that read as bugs
- docs: correct games-folder note — staged content, not dead code
- docs: add future-work fix plans for pretty-URL cache-control and highPriority null default


## [2.394] - 2026-08-08
- fix(sw): network-first for dashboard/product pages, network-only for functions API


## [2.393] - 2026-08-08
- style(product): make hero Learn more read as a link with a 44px tap target


## [2.392] - 2026-08-07
- docs(comments): drop unresolvable FIX #N references and chat residue


## [2.391] - 2026-08-07
- fix(gestures): warn once when onNavigate is wired but returns undefined
- fix(gestures): axis-dominance on swipe and wheel; keyboard guards for Shift+Arrow


## [2.390] - 2026-08-07
- fix(ui): auto-cycle has no button — stop telling users to press one
- chore(release): update version to 2.389
- feat(ui): completion message on the empty state; remember the focus task panel
- chore(release): update version to 2.388
- fix(panels): restore three-panel swipe — statsPanel never forwarded navigatePanels
- chore(release): update version to 2.387
- feat(recurring): cap specific dates at the same limit the importer uses
- chore(release): update version to 2.386
- fix(recurring): specific-date default landed two days out in the Americas


## [2.389] - 2026-08-07
- feat(ui): completion message on the empty state; remember the focus task panel
- chore(release): update version to 2.388
- fix(panels): restore three-panel swipe — statsPanel never forwarded navigatePanels
- chore(release): update version to 2.387
- feat(recurring): cap specific dates at the same limit the importer uses
- chore(release): update version to 2.386
- fix(recurring): specific-date default landed two days out in the Americas


## [2.388] - 2026-08-07
- fix(panels): restore three-panel swipe — statsPanel never forwarded navigatePanels
- chore(release): update version to 2.387
- feat(recurring): cap specific dates at the same limit the importer uses
- chore(release): update version to 2.386
- fix(recurring): specific-date default landed two days out in the Americas


## [2.387] - 2026-08-07
- feat(recurring): cap specific dates at the same limit the importer uses
- chore(release): update version to 2.386
- fix(recurring): specific-date default landed two days out in the Americas


## [2.386] - 2026-08-07
- fix(recurring): specific-date default landed two days out in the Americas


## [2.385] - 2026-08-07
- fix(settings): mark the two irreversible resets as destructive confirmations
- test(runner): fix cold-start flake that failed `integration` in CI
- docs(theme): fix tombstones naming a helper that never shipped
- docs: put the four non-npm-test CI suites in the gate checklist
- chore(release): update version to 2.384
- fix(sw): precache styleValidators.js
- chore(release): update version to 2.383
- refactor(theme,settings): producer-based settings writes; validate style sinks
- chore(release): update version to 2.382
- fix(dates): guard parseDateAsLocal against non-string input


## [2.384] - 2026-08-06
- fix(sw): precache styleValidators.js
- chore(release): update version to 2.383
- refactor(theme,settings): producer-based settings writes; validate style sinks
- chore(release): update version to 2.382
- fix(dates): guard parseDateAsLocal against non-string input


## [2.383] - 2026-08-06
- refactor(theme,settings): producer-based settings writes; validate style sinks
- chore(release): update version to 2.382
- fix(dates): guard parseDateAsLocal against non-string input


## [2.382] - 2026-08-06
- fix(dates): guard parseDateAsLocal against non-string input


## [2.381] - 2026-08-06
- fix(validator): build legacy dueDate from LOCAL calendar components


## [2.380] - 2026-08-06
- fix(dates): parse date-only due dates as LOCAL midnight, not UTC
- fix(reminders): clamp long intervals below the 32-bit setTimeout ceiling


## [2.379] - 2026-08-06
- fix(recurring): filter every selection array at the normalizer
- chore(release): update version to 2.378
- fix(recurring): allowlist imported weekOfMonth ordinal/day at the normalizer
- refactor(modal): extract createModalSettler; adopt single-settle in choice and prompt modals
- chore(release): update version to 2.377
- fix(modal): single-settle contract for confirmation modal; disposer registry kills armed-Enter leak
- docs: capture Aug 2026 review fault lines; drop dead namespace validator
- chore: untrack Lighthouse CI artifacts and gitignore them
- ci(lighthouse): grade the built dist, not the dev tree


## [2.378] - 2026-08-06
- fix(recurring): allowlist imported weekOfMonth ordinal/day at the normalizer
- refactor(modal): extract createModalSettler; adopt single-settle in choice and prompt modals


## [2.377] - 2026-08-06
- fix(modal): single-settle contract for confirmation modal; disposer registry kills armed-Enter leak
- docs: capture Aug 2026 review fault lines; drop dead namespace validator
- chore: untrack Lighthouse CI artifacts and gitignore them
- ci(lighthouse): grade the built dist, not the dev tree


## [2.376] - 2026-08-06
- perf(boot): decide first-run pre-paint to remove its layout shift


## [2.375] - 2026-08-06
- ci: tolerate tag-push rejection on pre-workflow-edit backfill; document getLabel escape contract
- test: update recurringCore invalid-frequency test to the v2.373 coercion contract
- chore(release): update version to 2.374
- docs(security): guard the load-bearing escapeHtml in taskOptionsCustomizer
- chore(release): update version to 2.373
- fix(security): validate recurring frequency + escape it at the notification sink
- ci: scan full history for release tags, not first-parent
- test: update settingsManager filename assertions to v2.372 contract


## [2.374] - 2026-08-06
- docs(security): guard the load-bearing escapeHtml in taskOptionsCustomizer


## [2.373] - 2026-08-06
- fix(security): validate recurring frequency + escape it at the notification sink
- ci: scan full history for release tags, not first-parent
- test: update settingsManager filename assertions to v2.372 contract


## [2.372] - 2026-08-06
- fix(export): keep Unicode routine titles in .mcyc filenames
- docs: refresh user-manual version stamp to v2.371


## [2.371] - 2026-08-06
- fix(features): stats from state not DOM; unshadow history priority branches
- Add focused app review: Offline · No-Build · Vanilla · No-Framework · Routine Manager
- Initial plan
- feat: Update CHANGELOG for version 2.035 with max-height adjustments for task view in focus mode
- feat: Update app version to 2.035 across all relevant files
- feat: Adjust max-height constraints for task view and containers in focus mode for improved layout
- feat: Refine focus mode layout with explicit max-heights for task view and containers
- feat: Remove max-height constraints for task cards and list in focus mode for improved layout
- feat: Remove max-height constraints for task list on desktop and mobile for improved layout
- feat: Adjust task view max-height for improved layout in focus mode and mobile view
- feat: Improve mobile layout and task card behavior to prevent overlap and enhance usability
- feat: Enhance user experience and fix usability issues
- feat: enhance first cycle celebration logic for new users and migrated users
- feat: add guided tour system for onboarding new users
- feat: add download functionality for routines and implement guided tour system
- feat(recurring): Enhance recurring tasks functionality and UI
- chore: update version to 2.023 and reflect changes across documentation and files
- chore: update version to 2.022 and reflect changes across documentation and files
- fix: enhance notification display for routine creation cancellation
- feat: enhance mode selector and sync functionality across routines and tasks
- fix: add no-cache headers for pretty URL pages to prevent caching issues
- chore: update version to 2.019 and enhance functionality
- Add Docsify configuration and security guidelines
- fix: enhance accessibility with skip link and focus-visible styles in learn more and product pages
- fix: adjust max-height for task view and its components in focus mode for better visibility
- fix: adjust task view positioning in focus mode for better visibility on smaller screens
- fix: adjust CSS selectors for task card and list container in focus mode for improved layout
- fix: update Content-Security-Policy to include additional script hash for improved security
- feat: add "Check for Updates" button and style adjustments for dark mode
- feat: update CSS file caching strategy with versioning for cache busting and add no-cache headers
- feat: enhance cycle data export and import with history and cleared tasks, improve focus mode layout and transitions
- feat: implement focus mode enhancements with new UI elements and improved button positioning
- chore: update version to 2.009 and reflect changes across relevant files
- feat: enhance history logging with detailed event labels and icons
- fix: remove !important from focus-mode CSS, use proper specificity
- feat: add Focus Mode for distraction-free task management
- chore: update version to 2.007 across relevant files
- feat: add educational tip for routine preview feature and style hint
- feat: enhance task management with history logging and user tips
- chore: update version to 2.004 across relevant files
- docs: Update architecture and developer guides with important fixes and clarifications
- feat: Implement vocabulary theme system and update related documentation
- feat: enhance history tracking with task addition, deletion, and editing events
- chore: update version to 2.001 across relevant files
- chore: update version to 2.1 across all relevant files
- feat: add guidelines for distinguishing between noise and instrumentation console logs
- fix: correct state snapshot timing to ensure accurate theme unlock detection
- feat: implement theme unlock reconciliation for improved user experience
- feat: refactor theme management to streamline vocab theme rendering and initialization
- feat: add apple touch icon and improve event listener management in various modules
- Refactor code structure for improved readability and maintainability
- feat: add clear undo history functionality and UI integration
- feat: enhance achievements manager with vocab theme unlocking and update related UI elements
- chore: update version to 1.1033 and reflect changes in relevant files
- feat: update theme manager and add new SVG patterns
- feat: add support for custom theme colors and update related UI components
- feat: enhance task and cycle labels for improved pluralization and clarity
- feat: enhance notifications and labels for improved user feedback and consistency
- refactor: update vocabulary labels and icons for consistency across themes
- feat: implement vocabulary theme system for dynamic terminology
- Implement choice modal for import options; enhance import process with user selection for template or progress mode
- Refactor deleteCompletedTasksImpl to improve UI update handling during task deletion; ensure staggered animations complete before updating DOM-dependent elements.
- Remove "Always Show Recurring Button" setting and related functionality
- Refactor quick themes to quick colors for consistency; update achievements and stats panel to handle tasks cleared in badge updates; enhance toggle switch accessibility.
- Refactor notifications and labels for improved localization and icon usage
- Refactor overdue task styles for improved accessibility and consistency; update notification durations and implement dynamic quick preset rendering.
- Enhance due date notifications and overdue task styling; implement new labels and accessibility styles for overdue tasks in light and dark modes.
- Refactor CSS styles to utilize CSS variables for improved theming and consistency across menu, modals, mode selector, quick actions, and recurring components.
- Refactor styles across components to utilize new color variables for consistency and improved theming
- Refactor theme styles to enhance UI interactions; add new CSS variables for hover, selected, accent, and error states in dark and golden glow themes.
- Add sharing functionality for routines and app; implement share buttons, notifications, and share manager module
- Refactor CSS styles to use CSS variables for spacing, colors, and border radii; update header and safe area styles for consistency; enhance dark mode styles; add comprehensive app reviews for miniCycle Lite and full version.
- Implement task priority color handling and update related styles and notifications
- Add priority color picker notification and user preference handling for task priority
- Update notification types for task priority changes and add mute check for non-error notifications
- Add notifications toggle and related functionality for user preferences
- Update CHANGELOG.md for version 1.1010 with mobile font-size overrides and style adjustments
- Update application version to 1.1010 and adjust related files
- Add mobile font-size overrides and adjust styles for better responsiveness
- Refactor stats panel styles for improved layout and responsiveness on small screens
- Update application version to 1.1007 in CHANGELOG.md
- Refactor stats panel styles for improved spacing and responsiveness
- Update application version to 1.1006 across all relevant files
- Refactor stats panel styles for improved responsiveness and spacing
- Implement notification toggle for Lite version and update Content Security Policy hashes
- Add Lite Version documentation to architecture section
- Add user notification for redirects from full version boot failures
- Update Content Security Policy notes and script hashes in configuration files
- Adjust iPhone header layout for improved branding and button alignment
- Adjust iPhone header total height for improved visual consistency
- Refine iPhone header styles for improved layout and consistency
- Adjust iPhone task view positioning and animation for better usability
- Refine iPhone menu button positioning for vertical centering in header
- Refine iPhone header styles for dynamic height and menu button positioning
- Adjust iPhone menu button positioning to pin it at logo level below Dynamic Island
- Adjust iPhone menu button positioning to align with logo below Dynamic Island
- Align iPhone menu button to the top of the header for improved layout
- Refine iPhone menu button alignment and mode selector positioning for improved layout under Dynamic Island
- Adjust iPhone menu button alignment for improved layout under Dynamic Island
- Update app and lite version numbers in PROJECT_STATS.md to 1.986 and 2.066 for consistency.
- Refine iPhone-specific styles for Dynamic Island support by adjusting menu button alignment and repositioning mobile mode selector for improved layout.
- Refine iPhone-specific safe area calculations for Dynamic Island support by adjusting CSS variables for improved layout.
- Adjust iPhone-specific styles for Dynamic Island support by increasing padding and repositioning mobile mode selector for improved layout.
- Refine iPhone-specific padding adjustments for Dynamic Island support and improve safe area handling in styles.
- Enhance responsive styles by adjusting padding and margins for dynamic areas, and introduce new CSS variables for improved layout on mobile devices.
- Enhance mobile header layout by adjusting padding for improved subtitle clearance and overall visibility on smaller screens.
- Enhance mobile layout by adjusting task view max-height and header clearance, and update header padding for better visibility on smaller screens.
- Enhance complete all button styles by updating background color, text color, dimensions, and font size for improved visibility and user experience.
- Enhance button styles for cycle completion by updating dimensions, colors, and animations for improved visual feedback.
- Enhance responsive styles for stats panel by adjusting dimensions, padding, and font sizes for improved layout on smaller screens.
- Refactor styles and improve accessibility by updating font sizes, adding new color variables, and enhancing ARIA attributes across various components.
- Enhance accessibility and UI by updating ARIA attributes and improving font sizes across various components
- Add theme customizer modal styles and functionality
- Implement keyboard navigation utilities and enhance arrow key navigation across various components for improved accessibility and user experience.
- Enhance notification container behavior by implementing popover management to ensure it appears above dialog modals; update styles to override default popover settings for improved visibility and interaction.
- Enhance undo/redo functionality by implementing a grace period to prevent async render-triggered state updates from clearing the redo stack; update related logic for state management and notifications
- Enhance dark mode navigation by updating styles for navigation dots and improving dot interaction; adjust layout and visual elements for better user experience
- Enhance accessibility by adjusting touch target styles and outline offsets for improved user interaction
- Enhance accessibility by updating Content Security Policy and adding invisible touch target styles for improved user interaction
- Enhance accessibility by adding ARIA labels to collapsible sections and updating focus management for modals; improve focus styles for various input elements
- Enhance accessibility by adding ARIA roles and labels to loading elements; refactor event handler assignments for improved clarity and performance
- Add comprehensive accessibility review ratings and compliance summary
- Refactor testing modal styles and improve accessibility
-  Improve accessibility and update user manual with new screenshots
- Refactor code structure for improved readability and maintainability
- added photos for user manual in assets
- Enhance user manual and styles
- Enhance accessibility and styling across components
- Add security policy page and enhance accessibility styles for high contrast mode
- chore: update version to 1.953 across all relevant files and changelog
- feat: enhance drag-and-drop functionality for iOS native support and improve touch handling
- feat: prevent browser scrolling during drag operations with touch-action styles
- feat: enhance about modal styles and functionality for improved user experience
- chore: update version to 1.950 across all relevant files and changelog
- feat: enhance recurring panel styles for improved visibility and interaction
- feat: unify logo integration across modals and menus with has-corner-logo class
- feat: enhance UI with new color presets and logo integration
- fix: Adjust z-index and position for body background to ensure proper layering of gradient and pattern
- feat: Refactor settings modal styles for improved layout and centralized dialog management
- feat: Update modal dimensions for improved layout consistency across components
- feat: Enhance focus management by adding focusVisible option for improved accessibility
- feat: Implement Help Window and Quick Actions toggles
- Enhance accessibility and keyboard navigation across UI components
- feat: Implement inline editing for task names with improved accessibility
- feat: Enhance accessibility features and keyboard navigation across various components
- Refactor modal handling to utilize native <dialog> elements
- feat: Improve accessibility features across task and stats panels
- feat: Enhance accessibility and cleanup across various modules
- Refactor notifications and labels in ClearedTasksManager, HelpWindowManager, and PullToRefresh
- feat: Complete Code Audit #6 with P0 + P1 fixes and additional P2 improvements
- Refactor code structure for improved readability and maintainability
- docs: update local development URLs in developer documentation
- chore: update version to 1.933 across all relevant files
- chore: update version to 1.932 across all relevant files
- chore: update version to 1.931 across all relevant files and enhance CSP script-src directives
- feat: Enhance cycle import manager with localStorage notifications and improve task option button handling
- added lite version to main menu
- ``` feat: enable service worker caching for offline support and faster loading ```
- task option buttons updated
- fix: address code review findings — DI caching, CSP hardening, APP_VERSION consolidation, and DRY refactors
- feat: add new entries to CHANGELOG for label system updates and notification localization improvements
- Refactor transition properties across multiple CSS components to utilize CSS variables for improved maintainability and consistency. Updated transition durations for various elements in mode-selector, notifications, onboarding, progress-bar, quick-actions, recurring, routine-switcher, settings, stats-panel, storage, task-list, task-options, app-container, header, dark-mode, and helpers stylesheets.
- feat: update label system documentation and integration plan with new key counts and module details
- feat: update notification messages to use label resolver for better localization
- feat: update notifications to use localized labels across various modules
- feat: Update accessibility labels and notifications across various modules
- feat: add pattern opacity control and refactor background handling
- feat(labels): integrate label resolver for dynamic string management and pluralization across the application
- chore: update version to 1.919 across all relevant files and documentation
- feat(labels): implement label resolution system with pluralization and interpolation support
- feat: enhance task management by integrating completed tasks into progress tracking and UI interactions
- fix: address critical issues including XSS vulnerabilities, Unicode handling, and prototype pollution
- feat(audit): enhance accessibility, data integrity, and performance across the application
- feat(docs): update documentation for clarity and add 'Your First Contribution' guide
- chore: update application version to 1.914 across all relevant files
- feat(audit): complete code audit focusing on error handling, performance, and duplication - Enhanced error handling with improved logging and context - Optimized DOM performance by reducing redundant queries and layout thrashing - Introduced DATA_SELECTORS for parameterized data-attribute queries to reduce duplication - Implemented TASK_OPTIONS_FORCE_HIDDEN class for consistent task options visibility management - Updated tests to reflect changes in task options visibility handling
- Refactor initialization functions to use 'init' prefix for consistency
- feat: conduct comprehensive code audit addressing memory leaks, async patterns, dead code, naming consistency, and security improvements
- feat: enhance dependency injection and error handling strategies across modules
- fix: update cycle API method name and add initialization for completed tasks section
- feat(ui): add preferences background image module for upload, compression, and storage
- feat: add default labels registry and modal registry for centralized UI management
- feat: update version to 1.906 and reflect changes across documentation and files
- fix: increase z-index for complete all button to improve visibility
- feat: update version to 1.905 and reflect changes in documentation and styles
- Refactor UI modules to utilize centralized DOM constants
- feat: enforce required dependencies for action execution in Quick Actions Manager
- feat: update version to 1.904 and reflect changes across documentation and files
- feat: add quick actions panel and related styles
- feat: add view switching methods for Quick Actions panel, including arrow buttons, swipe gestures, and state persistence
- feat: add Quick Actions panel design and implementation for desktop and mobile views
- feat: update documentation for .mcyc file import methods and security measures, enhance user manual with double-click functionality and drag-and-drop support
- feat: update version to 1.902 across all relevant files and changelog
- feat: add error handling for JSON parsing in backup and import processes, and sanitize task options and reminders
- feat: enhance overlay close behavior in RoutineSwitcher to prevent unintended closures
- feat: adjust z-index for preview review modal and add overlay styling
- feat: implement preview review modal for double-click popout in routine switcher
- feat: add guard against reload loop during file import in launchQueue
- feat: add PWA file handling for .mcyc files and implement preview popout on double-click
- chore: update version to 1.896 across all relevant files and documentation
- feat: implement debug mode functions and cleanup for IndexedDB in backup and settings managers
- chore: update version to 1.895 across all relevant files and documentation
- feat: add destructive confirmation option for delete actions in modals and notifications
- feat: update task names and add deleteWhenComplete settings in example routines
- feat: implement shared state mutation helpers for activating and deactivating recurring tasks
- feat: update changelog and project stats for version 1.892
- fix: resolve state bug in recurring task removal by resetting deleteWhenComplete settings
- feat: add comprehensive guide for making code changes and dependency management
- feat: add refreshUIFromState functionality and deleteWhenComplete settings for recurring tasks
- feat: enhance recurring settings with UI refresh and delete options
- docs: update developer profile with recent changes and session history
- style: update button styles and add close button for reminders and recurring panels
- chore: update app version to 1.887 and adjust related styles and scripts
- chore: update version to 1.886 and adjust related documentation and files
- chore: update version to 1.885 and adjust related documentation and files
- fix: update documentation for consistency and accuracy across multiple files
- fix: update achievement detail text to use achievement name if available
- fix: use correct property names for badge detail modal thresholds
- fix: update developer profile with recent insights and iOS PWA safe area adjustments
- fix: document iOS PWA safe area detection and CSS adjustments for Dynamic Island compatibility
- fix: adjust header branding position for iOS PWA safe area compliance
- fix: adjust iOS PWA header positioning and padding for better compatibility with Dynamic Island
- fix: implement iOS PWA safe area detection and adjustments for header and menu
- fix: adjust header positioning and padding for better compatibility with Dynamic Island and status bar
- fix: improve iOS PWA safe area handling for menu and header to ensure proper clearance for Dynamic Island and notch
- fix: adjust header positioning and padding for mobile and PWA safe area compliance
- chore: update app version to 1.878 across all relevant files and documentation
- fix: center header branding vertically and horizontally, update padding for status bar compatibility
- fix: enhance network-first caching strategy for modules with complex interdependencies
- chore: update version to 1.876 and reflect changes across documentation and files reenables service worker caching
- chore: update version to 1.875 and reflect changes across documentation and files
- chore: update version to 1.874 and reflect changes across documentation and files
- fix: add lazy loading for modeManager in taskOptionsCustomizer and improve dependency validation
- chore: update version to 1.873 and reflect changes in documentation and files
- fix: disable audit mode for undeclared dependencies to reduce false positives
- fix: enhance dependency auditing by refining declared dependencies and adding warning suppression
- refactor: update MODULE_LOADER_ARCHITECTURE_FIX.md to reflect current architecture and resolved issues
- feat: add Module Loader Architecture Fix plan to documentation
- Refactor documentation to align with zero-globals and strict DI architecture
- fix: update version to 1.868 in CHANGELOG and enhance project stats
- fix: update version to 1.869 across all relevant files and enhance version handling
- fix: update version to 1.868 across all relevant files and enhance project stats
- fix: update service worker to inline version constants and enhance version update logic
- fix: update version to 1.867 across all relevant files and enhance project stats
- fix: add type check for initCycleImportManager function in loadSubModules
- fix: update version to 1.866 across all relevant files and enhance project stats
- fix: update version to 1.865 across all relevant files and enhance project stats
- fix: refactor cache-busting implementation in coreBoot to use withV function
- fix: update version to 1.864 across all relevant files and enhance project stats
- fix: correct boot attempt variable for cache-busting version suffix in runBootSequence
- fix: update version to 1.863 across all relevant files and enhance project stats
- fix: enhance versioning for cache-busting in coreBoot and orchestrator, update achievementsManager for dynamic milestones
- fix: update version to 1.862 across all relevant files and enhance project stats
- fix: clear nested deps object properties to prevent stale references during retries
- fix: update version to 1.861 across all relevant files and enhance project stats
- fix: dynamically load MILESTONES configuration in achievementsManager, statsPanel, and cycleCompletion to avoid ES module cache issues
- fix: update version to 1.860 across all relevant files and enhance project stats
- fix: dynamically load MILESTONES configuration to avoid ES module cache issues
- fix: update version to 1.859 across all relevant files and enhance project stats
- fix: implement appInit state reset on boot retry to prevent stale references
- fix: update version to 1.858 across all relevant files and enhance project stats
- fix: implement dynamic imports with version cache-busting for various modules
- fix: update version to 1.857 across all relevant files and enhance project stats
- fix: enhance network-first patterns in service worker for critical modules to prevent stale cache issues
- fix: update version to 1.856 across all relevant files and enhance project stats
- fix: update version to 1.855 and clear module loader cache on retry
- fix: update version to 1.854 across all relevant files and enhance project stats
- fix: reduce IndexedDB timeout to 500ms for faster boot and minimal delay in test recovery
- fix: update version to 1.853 across all relevant files and enhance project stats
- fix: enhance dependency container reuse to preserve module state across boot retries
- fix: update version to 1.852 across all relevant files and enhance project stats
- fix: reduce IndexedDB timeout to 1 second for faster fail on reload; reuse dependency container across boot retries
- fix: update version references to 1.851 across all relevant files and enhance project stats
- fix: enhance IndexedDB handling with timeout and availability checks; adjust modal button sizes for mobile
- fix: update version references to 1.850 across all relevant files and enhance project stats
- fix: update developer profile and project stats with new financial context and automated metrics
- fix: update version references to 2.05 across all relevant files
- fix: adjust task-view positioning for extra small and medium screens
- fix: update version references to 2.049 across all relevant files
- fix: adjust task-view positioning for extra small and medium screens
- fix: adjust task-view positioning for extra small and medium screens
- fix: update version references to 2.048 across all relevant files
- fix: enhance iPhone support with safe-area adjustments and refine task-view positioning
- fix: update developer profile with session history and insights from miniCycle Lite
- fix: update version references to 2.047 across all relevant files
- fix: update task-view positioning for better notch/dynamic island support on extra small screens
- fix: update version references to 2.046 across all relevant files
- fix: adjust stats panel vertical positioning for improved alignment
- fix: update version references to 2.045 across all relevant files
- fix: adjust stats panel vertical positioning for improved alignment on small screens
- fix: update version references to 2.044 across all relevant files
- fix: update version references to 2.043 across all relevant files
- fix: adjust stats panel vertical positioning for improved alignment
- fix: update version references to 2.042 across all relevant files
- fix: adjust task-view positioning and dimensions for better notch/dynamic island support on small screens
- fix: update version references to 2.041 across all relevant files
- fix: adjust task-view positioning for notch/dynamic island support on small screens
- fix: update version references to 2.04 across all relevant files
- fix: update redirect path and notification message in lite version
- chore: update app version to 1.849 across all relevant files
- fix: update app name logo reference in HTML
- chore: update version to 2.039 across all relevant files
- fix: adjust header logo and app name sizes for mobile
- fix: adjust task view position for improved centering
- fix: adjust task view position for improved responsiveness
- feat: update version to 2.038 across all relevant files
- fix: adjust task view position for improved alignment
- fix: adjust task view position for improved layout
- feat: update version to 2.037 across all relevant files
- feat: update header logo and app name heights for improved visibility
- feat: update title in miniCycle-lite.html for clarity
- feat: update version to 2.036 across all relevant files
- feat: add miniCycle_name logo and adjust task view position in styles
- feat: update version to 2.035 across all relevant files
- feat: add miniCycle_lite logo and improve bulk operation handling in task management
- feat: update version to 2.034 across all relevant files
- feat: improve confirmation messages for task deletion and clearing
- feat: update version to 2.033 across all relevant files
- feat: update getting started section and enhance quick tips in showEmptyState function
- feat: update version to 2.032 across all relevant files
- feat: add menu icon logo to Try Full Version button and adjust styling
- feat: update version to 2.031 across all relevant files
- feat: improve layout and styling of stats panel and related components
- feat: update version to 2.03 across all relevant files
- feat: add reset statistics functionality and button in miniCycle Lite
- feat: update version to 2.029 across all relevant files
- feat: enhance accessibility with skip link and improve stats display layout
- feat: update version to 2.028 across all relevant files and adjust references
- feat: update statistics display by rearranging tasks cleared and cycles completed
- feat: update version to 2.027 across all relevant files and adjust references
- feat: add badges for tasks cleared milestones in To-Do mode
- feat: add tracking for tasks cleared in To-Do mode and update stats display
- feat: update version to 2.026 across all relevant files and adjust references
- fix: adjust task view position for improved layout
- feat: update version to 2.025 across all relevant files and adjust references
- feat: add mobile web app capabilities meta tags for improved compatibility
- feat: update version to 2.024 across all relevant files and adjust references
- fix: update Content-Security-Policy to include cdnjs.cloudflare.com in connect-src for enhanced security
- feat: update version to 2.023 across all relevant files and adjust references
- fix: update background opacity for high-priority tasks in dark mode for improved visibility
- feat: update version to 2.022 across all relevant files and adjust references
- fix: update background color for high-priority tasks in dark mode for better visibility
- feat: update version to 2.021 across all relevant files and adjust references
- fix: adjust task options button positioning to avoid clipping and improve visibility
- feat: update version to 2.02 across all relevant files and adjust references
- fix: add z-index and position to task hover effect for proper stacking
- feat: update version to 2.019 across all relevant files and adjust references
- fix: add z-index to high-priority task in dark mode for proper stacking
- feat: update version to 2.018 across all relevant files and adjust references
- fix: remove z-index from complete all button to prevent options menu overlap
- feat: update version to 2.017 across all relevant files and adjust references
- fix: adjust z-index for input focus styles in dark mode
- feat: update version to 2.016 across all relevant files and adjust references
- fix: add z-index to input focus styles in dark mode
- feat: update version to 2.015 across all relevant files and adjust references
- fix: add z-index to input focus styles in dark mode
- feat: update version to 2.014 across all relevant files and adjust references
- fix: remove unnecessary !important from z-index in dark mode styles
- feat: update version to 2.013 across all relevant files and adjust references
- feat: adjust progress bar width for improved layout
- feat: update version to 2.012 across all relevant files and adjust references
- feat: adjust max-height for task view on smaller screens for improved performance
- feat: update version to 2.011 across all relevant files and adjust references
- feat: adjust responsive design for help window container on smaller screens
- feat: update version to 2.01 across all relevant files and adjust references
- feat: adjust task view position for better layout on extra small screens
- feat: update version to 2.009 across all relevant files and adjust references
- feat: update Content Security Policy to include cdnjs.cloudflare.com for Font Awesome support
- feat: update version to 2.008 across all relevant files and adjust references
- feat: update button hover states to solid backgrounds for improved visibility
- feat: update version to 2.007 across all relevant files and adjust references
- feat: add localStorage support for celebrated badges and update badge tracking logic
- feat: update version to 2.006 across all relevant files and adjust references
- feat: update button hover states for better emoji visibility in dark mode
- feat: update version to 2.005 across all relevant files and adjust references
- feat: refine high-priority task styling and enhance button contrast for better visibility
- feat: update version to 2.004 across all relevant files and adjust references
- feat: add priority indicator for high-priority tasks with styling and fallback support
- feat: update version to 2.003 across all relevant files and adjust references
- feat: update version to 2.002 across all relevant files and adjust references
- feat: enhance lite version auto-bump to increment by 0.001 with proper formatting
- feat: update version to 2.001 across all relevant files and adjust references
- feat: add support for updating lite CSS files in version updater script
- feat: update version to 2.1 across all relevant files
- feat: update version to 2.0 and adjust copyright year to 2026 across files
- feat: adjust task view position and max-height for improved layout
- feat: update app version to 1.848 and adjust related references across files
- feat: adjust task view position and spacing for improved layout
- feat: adjust positioning and sizing of tasks added count in dark mode
- feat: update app version to 1.847 and adjust related references across files
- feat: adjust position of tasks added count in dark mode
- feat: increase max-height for improved performance on task view and container
- feat: reduce max-height for improved performance on task view and container
- feat: increase max-height for improved performance on task view and container
- feat: adjust max-height for better performance on task view and container
- feat: adjust bottom position of tasks added count in dark mode
- feat: remove mobile responsive centering styles for task list and tasks
- feat: update versioning script to include --lite-only flag for independent lite version updates
- feat: adjust notification position in dark mode for improved visibility
- feat: update app version to 1.846 and adjust related references across files
- feat: add safe area insets for notched devices in body and complete all button styles
- feat: increase minimum height for complete all button and help window for improved usability
- feat: update app version to 1.845 and adjust related references across files
- feat: reposition notifications in dark mode for better visibility
- feat: update app version to 1.844 and adjust related references across files
- feat: reduce minimum height for complete all button and help window in default theme
- feat: update notification system to use mc-toast and remove legacy lite-toast styles
- feat: update app version to 1.843 and adjust related references across files
- feat: adjust padding for complete all button in default theme
- feat: update app version to 1.842 across documentation, manifest, and styles
- feat: update feedback form action to Web3Forms and add hidden fields for access key and subject
- feat: update app version to 1.841 across documentation, manifest, and styles
- feat: adjust button padding in dark mode for improved layout
- feat: update app version to 1.840 across documentation, manifest, and styles
- feat: update button background color in dark mode
- feat: update app version to 1.839 across documentation, manifest, and styles
- feat: implement reload cooldown to prevent perpetual reload loops in service worker
- feat: update app version to 1.838 across documentation, manifest, and styles
- feat: save undo state before changing task priority and completion
- feat: update app version to 1.837 across documentation, manifest, and styles
- feat: implement lite toast notifications and enhance styles for better visibility
- feat: update app version to 1.836 across documentation, manifest, and styles
- feat: enhance task state management and update undo/redo button styles
- feat: update app version to 1.835 across documentation, manifest, and styles
- feat: add feedback modal for user suggestions and bug reports
- feat: update app version to 1.834 across documentation, manifest, and styles
- feat: enhance mouse drag support and adjust styles for improved UI responsiveness
- feat: update app version to 1.833 across documentation, manifest, and styles
- feat: add screen reader support and toast/modal styles for improved accessibility and user notifications
- feat: update app version to 1.832 across documentation, manifest, and styles
- feat: adjust styles for complete all button and quick help toggle for improved usability
- feat: update app version to 1.831 across documentation, manifest, and styles
- feat: enhance layout and styling of stats panel and task container for improved usability
- feat: update app version to 1.830 across documentation, manifest, and styles
- feat: update add task button styles for a more understated appearance and adjust toast position
- feat: update app version to 1.829 across documentation, manifest, and styles
- feat: enhance task view and modal styles for improved usability
- feat: update app version to 1.828 across documentation, manifest, and styles
- feat: replace save function with autoSave in task modal and update button styles for better visibility
- feat: update app version to 1.827 across documentation, manifest, and styles
- feat: implement add task modal system and enhance task management features
- feat: update app version to 1.826 across documentation, manifest, and styles
- feat: update documentation for version 2.1, including new features and improvements
- feat: update app version to 1.825 across documentation, manifest, and styles
- feat: update documentation for version 1.811, including new features and improvements
- feat: update app version to 1.824 across documentation, manifest, and styles
- feat: update preview section background color in preferences manager
- feat: update app version to 1.823 across documentation, manifest, and styles
- feat: update mini-modal button background to a gradient and improve text color for better visibility
- feat: update app version to 1.822 across documentation, manifest, and styles
- feat: update mini-modal button background to use a gradient for improved aesthetics
- feat: update app version to 1.821 across documentation, manifest, and styles
- feat: update personalization button icon for improved visual clarity
- feat: update CHANGELOG for version 1.820 with new features and improvements
- feat: update app version to 1.820 across documentation, manifest, and styles
- feat: reposition and style personalization button for improved accessibility
- feat: update app version to 1.819 across documentation, manifest, and styles
- feat: add personalization button for quick access to color customization
- feat: enhance dark mode button styles for improved aesthetics and visibility
- feat: update app version to 1.818 across documentation, manifest, and styles
- feat: update dark mode button styles for improved visibility
- feat: update app version to 1.816 across documentation, manifest, and styles
- feat: add message display for cleared tasks in help window
- feat: update app version to 1.814 across documentation, manifest, and styles
- feat: update background color for loading screen and adjust iOS status bar color handling
- feat: update app version to 1.813 across documentation, manifest, and styles
- feat: update body background color for iOS black-translucent status bar compatibility
- feat: update app version to 1.812 across documentation, manifest, and styles
- feat: update status bar style to black-translucent and adjust theme color for improved visibility
- feat: update app version to 1.811 across documentation, manifest, and styles
- feat: update status bar style to solid black for improved visibility on iOS
- feat: update app version to 1.810 across documentation, manifest, and styles
- feat: update theme color management for improved status bar visibility and customization
- feat: update app version to 1.809 across documentation, manifest, and styles
- feat: enhance color selection logic in PreferencesManager for improved customization
- feat: update app version to 1.808 across documentation, manifest, and styles
- feat: update status bar style for iOS and ensure app background color is applied
- feat: update app version to 1.807 across documentation, manifest, and styles
- feat: update status bar style to match theme color for improved iOS appearance
- feat: update app version to 1.806 across documentation, manifest, and styles
- feat: initialize theme color on startup and update for default theme
- feat: update app version to 1.805 across documentation, manifest, and styles
- feat: enhance theme color management in PreferencesManager for better responsiveness
- feat: update app version to 1.804 across documentation, manifest, and styles
- feat: add new landscape images and enhance help window layout for better responsiveness
- feat: update app version to 1.803 across documentation, manifest, and styles
- feat: enhance dark mode handling and update background gradient opacity
- feat: update app version to 1.802 across documentation, manifest, and styles
- feat: update CHANGELOG for version 1.802 with new features and app version updates
- feat: add pattern color customization and update background handling in preferences
- feat: update app version to 1.801 across documentation, manifest, and styles
- feat: add background image visibility toggle in preferences
- feat: update app version to 1.800 across documentation, manifest, and styles
- feat: enhance progress bar styling and adjust z-index for stats panel button
- feat: update app version to 1.799 across documentation, manifest, and styles
- feat: update background image hint to clarify automatic compression for images over 2MB
- feat: update app version to 1.798 across documentation, manifest, and styles
- feat: add undo cache size tracking and integrate into routine size calculations
- feat: update app version to 1.797 across documentation, manifest, and styles
- feat: add image validation and compression functionality for background uploads
- feat: update app version to 1.795 across documentation, manifest, and styles
- fix: adjust header padding for improved layout and safe area handling
- feat: update app version to 1.794 across documentation, manifest, and styles
- fix: adjust header padding for improved safe area handling
- feat: update app version to 1.793 across documentation, manifest, and styles
- fix: update background SVG opacity for improved visibility
- feat: update app version to 1.792 across documentation, manifest, and styles
- fix: revert app version to 1.790 and update header styles for improved layout
- feat: update app version to 1.791 across documentation, manifest, and styles
- refactor: remove automated tests tab fix script and related references
- feat: update app version to 1.790 across documentation, manifest, and styles
- refactor: update logging for state synchronization and mode initialization in ModeManager
- feat: update app version to 1.789 across documentation, manifest, and styles
- feat: implement self-hosted Poppins font and update security policies
- feat: update app version to 1.788 across documentation, manifest, and styles
- feat: update loader bar animation to use scale transform for smoother transitions
- feat: update app version to 1.787 across documentation, manifest, and styles
- feat: enhance core readiness check before task loading in appInit
- feat: update app version to 1.785 across documentation, manifest, and styles
- feat: update initialSetup calls to await for proper async handling in migrationManager and appInit
- feat: update app version to 1.784 across documentation, manifest, and styles
- feat: improve recurring indicator alignment and styling for task text
- feat: add recurring indicator styles for mobile alignment
- feat: update app version to 1.783 across documentation, manifest, and styles
- feat: adjust recurring task styles for better alignment and spacing
- feat: update app version to 1.782 across documentation, manifest, and styles
- feat: enhance loading feedback during orchestrator startup
- feat: update app version to 1.781 across documentation, manifest, and styles
- feat: implement app loading state to prevent CLS during boot
- feat: update app version to 1.780 across documentation, manifest, and styles
- feat: refactor display handling for onboarding and completed tasks sections
- feat: add critical CSS for onboarding state to prevent CLS
- feat: update app version to 1.779 across documentation, manifest, and styles
- feat: adjust max-height values in task list and task view to improve layout
- feat: update app version to 1.778 across documentation, manifest, and styles
- feat: adjust max-height of task list to improve layout and prevent CLS
- feat: implement visibility:hidden for task input to reserve space and prevent CLS
- feat: update app version to 1.777 across documentation, manifest, and styles
- feat: reserve space in task list and title to prevent CLS during data loading
- feat: update app version to 1.776 across documentation, manifest, and styles
- feat: update link text from 'Learn More' to 'About miniCycle' for clarity
- feat: update app version to 1.775 across documentation, manifest, and styles
- feat: update font family to Poppins and add fixed header styles
- feat: update app version to 1.774 across documentation, manifest, and styles
- chore: clean up empty code change sections in the changes log
- feat: update app version to 1.773 across documentation, manifest, and styles
- chore: update last updated dates and version references across documentation
- feat: update app version to 1.772 across documentation, manifest, and styles
- refactor: replace document-level event handlers with instance methods in DragDropManager and HelpWindowManager
- feat: expand developer profile with insights on strategic depth, micro-patience, and internal tools
- feat: update app version to 1.771 across documentation, manifest, and styles
- feat: add documentation for Background Pattern system and update index
- feat: update app version to 1.770 across documentation, manifest, and styles
- feat: add media query for delayed arrow visibility on desktop
- feat: update app version to 1.769 across documentation, manifest, and styles
- feat: enhance UI elements with improved background styles and transitions
- feat: update app version to 1.768 across documentation, manifest, and styles
- feat: implement background personalization features including image upload and pattern toggle
- feat: add routine_list image asset for enhanced UI
- feat: update app version to 1.767 across documentation, manifest, and styles
- feat: update help window styles for improved visibility and aesthetics
- feat: update CHANGELOG for version 1.766 with new features and improvements
- feat: update app version to 1.766 across documentation, manifest, and styles
- feat: add triggerLogoScan functionality and enhance logo effects for task clearing
- feat: increase max-width for mode selector to improve usability
- feat: update version to 1.765 and reflect changes in documentation, manifest, and styles
- feat: enhance theme presets and update milestone progress text for clarity
- feat: update version to 1.764 and reflect changes in documentation, manifest, and styles
- feat: update copyright year to 2026 across all relevant files
- feat: update version to 1.763 and reflect changes in documentation, manifest, and styles
- feat: update title bar styles for mobile to remove background and box shadow
- feat: update version to 1.762 and reflect changes in documentation, manifest, and styles
- feat: adjust mode selector styles for improved accessibility on smaller screens
- feat: update version to 1.761 and reflect changes in documentation, manifest, and styles
- feat: update version to 1.760 and reflect changes in documentation, manifest, and styles
- feat: enhance preferences preview section styling for better visibility and layout
- feat: update version to 1.759 and reflect changes in documentation, manifest, and styles
- feat: implement load and save functionality for collapsed section states in preferences manager
- feat: update version to 1.758 and reflect changes in documentation, manifest, and styles
- feat: increase MAX_DYNAMIC_ENTRIES to 300 and implement debounced cache trimming
- feat: update version to 1.757 and reflect changes in documentation, manifest, and styles
- feat: add waitForServiceWorker function to ensure service worker readiness before module imports
- feat: update version to 1.756 and reflect changes in documentation, manifest, and styles
- feat: remove temporary network-only fetch logic for JS files to improve caching strategy
- feat: update version to 1.755 and reflect changes in documentation, manifest, and styles
- feat: improve task input styling for better layout and responsiveness
- feat: update version to 1.754 and reflect changes in documentation, manifest, and styles
- feat: implement version verification for service worker updates to address caching issues in iOS PWAs
- feat: update version to 1.753 and reflect changes in documentation, manifest, and styles
- feat: implement temporary network-only fetch strategy for JS files to address Safari caching issues
- feat: update version to 1.752 and reflect changes in documentation, manifest, and styles
- feat: temporarily disable modulepreload due to duplicate instance issue with versioned URLs
- feat: update version to 1.751 and reflect changes in documentation, manifest, and styles
- feat: enhance loadDependencies function with error handling and logging for module imports
- feat: update version to 1.750 and reflect changes in documentation, manifest, and styles
- feat: implement dynamic imports with version parameters to resolve Safari memory cache issues
- feat: update version to 1.749 and reflect changes in documentation, manifest, and styles
- feat: update caching headers for JavaScript files to improve Safari compatibility
- feat: update version to 1.748 and reflect changes in documentation, manifest, and styles
- feat: implement Safari cache prevention measures in headers and clean up cache-buster URL
- feat: update version to 1.747 and reflect changes in documentation, manifest, and styles
- feat: implement automatic cache clearing on version change to prevent stale content
- feat: update version to 1.746 and reflect changes in documentation, manifest, and styles
- feat: add automatic cache integrity check to clear stale browser cache
- feat: update version to 1.744 and reflect changes in documentation, manifest, and styles
- feat: add Cache-Control headers for JavaScript modules to ensure revalidation
- feat: update version to 1.743 and reflect changes in documentation, manifest, and styles
- feat: improve error handling for offline module loading in service worker
- feat: update version to 1.742 and reflect changes in documentation, manifest, and styles
- feat: enhance service worker version mismatch detection and logging
- feat: update version to 1.741 and reflect changes in documentation, manifest, and styles
- feat: update constants module import to include versioning for cache busting
- feat: update version to 1.740 and reflect changes in documentation, manifest, and styles
- feat: enhance version mismatch detection and optimize network-first strategy for static imports
- feat: update version to 1.739 and reflect changes in documentation, manifest, and styles
- feat: enhance service worker with version mismatch detection and optimize network-first strategy
- feat: update version to 1.738 and reflect changes in documentation, manifest, and styles
- feat: update version to 1.737 and reflect changes in documentation, manifest, and styles
- feat: update version to 1.736 and reflect changes in documentation, manifest, and styles
- feat: enhance service worker with iOS optimizations and fetch timeout handling
- feat: update version to 1.735 and reflect changes in documentation, manifest, and styles
- feat: enhance boot-critical files for improved offline functionality
- feat: update version to 1.734 and reflect changes in documentation, manifest, and styles
- feat: update version to 1.733 and reflect changes in documentation, manifest, and styles
- feat: enhance service worker with additional boot-critical and CSS files for offline support
- feat: update version to 1.732 and enhance related documentation and scripts
- feat: Enhance documentation and metrics tracking
- Update documentation and module statistics for miniCycle version 1.729
- feat: add Contextual Theme System plan and update documentation
- feat: update version to 1.729 and modify changelog for new features
- feat: update version display logic to use globalThis.APP_VERSION for consistency
- Updated App Settings Group Description
- feat: update documentation for version 1.684+, add personalization section, and enhance feature list
- feat: update version to 1.728 and modify changelog for new features
- feat: enhance pull-to-refresh functionality and improve modal styles for better user experience
- feat: update version to 1.727 and modify changelog for new features
- feat: implement collapsible sections in settings UI and enhance styles for better usability
- feat: update version to 1.726 and modify changelog for new features
- feat: update Manual Cycle Mode emoji representation across documentation and UI
- feat: update version to 1.725 and modify changelog for new features
- feat: improve button styles and layout for better user experience
- feat: update version to 1.724 and modify changelog for new features
- feat: update preferences modal for improved responsiveness and rename sections
- feat: enhance task actions menu and reorganize app settings section
- feat: update version to 1.722 and modify changelog for new features
- feat: Add custom preference colors for various components in the default theme
- feat: update version to 1.721 and modify changelog for new features
- feat: add preferences modal for task list color customization
- feat: implement CSS variables for menu styles and add dark mode support
- feat: update version to 1.720 across changelog, manifest, HTML, CSS, and JS files
- feat: add collapsible mode description toggle with persistence
- feat: update version to 1.719 across changelog, manifest, HTML, CSS, and JS files
- feat: add staggered animations for task reset and clear actions
- feat: update version to 1.718 across changelog, manifest, HTML, CSS, and JS files
- feat: reorganize menu layout into sections and add recurring task management features
- feat: update version to 1.717 across changelog, manifest, HTML, CSS, and JS files
- feat: enhance about modal design and update mode descriptions for clarity
- feat: update version to 1.716 across changelog, manifest, HTML, CSS, and JS files
- refactor: simplify undo/redo button handling and remove completed task styles
- feat: update version to 1.715 across changelog, manifest, HTML, CSS, and JS files
- feat: replace Font Awesome with inline SVG icons and update styles for better performance and consistency
- feat: update version to 1.714 across changelog, manifest, HTML, CSS, and JS files
- Refactor icon styles and task button appearance
- feat: update version to 1.713 across changelog, manifest, HTML, CSS, and JS files
- feat: enhance task button styles for better icon alignment and responsiveness
- feat: update version to 1.712 across changelog, manifest, HTML, CSS, and JS files
- feat: Replace Font Awesome icons with inline SVGs for improved performance
- feat: update version to 1.711 across changelog, manifest, HTML, CSS, and JS files
- feat: add iPhone-specific adjustments for task card margin
- feat: update version to 1.710 across changelog, manifest, HTML, CSS, and JS files
- feat: update theme color for consistency and add mobile adjustments for task input
- feat: update version to 1.709 across changelog, manifest, HTML, CSS, and JS files
- feat: update service worker to use network-first for CSS, ensuring fresh styles for iOS PWA
- feat: update version to 1.708 across changelog, manifest, HTML, CSS, and JS files
- feat: update CSS @import statements to include versioning parameters
- feat: add '/styles/' to NETWORK_FIRST_PATTERNS for fresh CSS imports
- feat: update version to 1.707 across changelog, manifest, HTML, and version files
- feat: adjust mobile header breakpoint to 868px and update styles
- feat: update version to 1.706 across changelog, manifest, HTML, and version files
- feat: adjust margin-top for fixed header in responsive layouts
- feat: update version to 1.705 across changelog, manifest, HTML, and version files
- feat: update cache version to 499, adjust header margin, and clean up stats panel preference handling
- feat: update version to 1.704 across changelog, manifest, HTML, and version files
- feat: refactor styles across components, consolidate onboarding and modal styles, and enhance task input layout
- feat: update version to 1.703 across changelog, manifest, HTML, and version files
- feat: update version to 1.702 across changelog, manifest, HTML, and version files
- feat: refine CSS loading strategy and update boot-critical files in service worker
- feat: update version to 1.701 across changelog, manifest, HTML, and version files
- feat: preload critical CSS files and refine network-first strategy in service worker
- feat: update version to 1.700 across changelog, manifest, HTML, and version files
- feat: implement network-first strategy for boot-critical files in service worker
- feat: update version to 1.699 across changelog, manifest, HTML, and service worker
- feat: update changelog for version 1.698 with loader bar width adjustment and cache validation improvements
- feat: update version to 1.698 across manifest, HTML, and version files
- feat: update loader bar width and improve cache response validation in service worker
- feat: update version to 1.696 in manifest, HTML, and version files
- feat: update version to 1.695 and reflect changes in changelog, manifest, HTML, and version files
- feat: enhance service worker with navigation preload and improved caching strategies
- feat: restructure header for cleaner architecture and improve visual polish
- feat: update version to 1.694 and reflect changes in changelog, manifest, HTML, and version files
- feat: update version to 1.693 and reflect changes in changelog, manifest, HTML, and version files
- feat: Add dark mode support and responsive utilities
- feat: integrate CSS variables for theme management and update theme application logic
- feat: add theme management system with multiple themes and CSS variable integration
- feat: enhance theme documentation with Theme Architecture and Theme Creation Guide
- Add CSS Refactor Plan document outlining phased approach for miniCycle styles
- feat: add Service Worker Optimization Plan to improve PWA performance and caching strategy
- feat: update version to 1.692 and reflect changes in changelog, manifest, HTML, and version files
- feat: implement network-first strategy for JS/CSS with offline fallback in service worker
- feat: update version to 1.691 and reflect changes in changelog, manifest, HTML, and version files
- feat: update manifest and service worker for improved file paths and caching strategy
- feat: update version to 1.689 and reflect changes in changelog, manifest, HTML, and version files
- feat: enhance task recreation logic to retain historical records in cleared tasks
- feat: update version to 1.688 and reflect changes in changelog, manifest, and HTML files
- feat: add extra bottom padding to button styles for better spacing with undo buttons
- feat: update schema documentation to reflect new stats panel and cleared tasks tracking
- feat: update version to 1.687 and enhance changelog with new features
- feat: implement Gesture Panel Manager for multi-platform input handling
- feat: Update UI design to use buttons for modals instead of inline sections and document architecture details
- feat: Add implementation tracker for History, Cleared Tasks, and Achievement System
- feat: Rename Archived Tasks to Cleared Tasks and update related documentation
- feat: Update version to 1.685 and enhance changelog with new features
- feat: Add History, Archived Tasks, and Achievement System Plan documentation
- feat: Update schema documentation to version 1.684 with enhanced metadata and structure
- feat: Enhance storage management with estimated tracking and UI updates
- feat: Update version to 1.682 and enhance changelog with new features
- feat: Enhance inline editing for renaming miniCycles and update styles for better user interaction
- feat: Update version to 1.680 and enhance changelog with new features
- feat: Update routine modes with emoji indicators and enhance user interface elements
- feat: Enhance routine management with sorting and filtering controls, update developer profile, and add new assets
- feat: Update version to 1.678 and enhance changelog with new features
- feat(undoRedo): Implement localStorage caching for undo/redo stacks
- feat: Add lazy loading flags for undo/redo tests
- feat: Bump version to 1.676 and implement lazy loading for undo history
- feat: Update developer profile to emphasize craft over revenue and highlight project evolution
- feat: Bump version to 1.675 and enhance interrupted test recovery process
- feat: Update documentation and implement interrupted test recovery
- feat: Enhance routine management and testing framework
- feat: Bump version to 1.672 and update related files
- feat: Implement localStorage backup and restoration for interrupted tests
- feat: Add interactive localStorage viewer and enhance testing modal UI
- feat: add results area resize functionality and save height to AppState
- fix: update initial visibility state for task input during onboarding
- feat: update onboarding placeholder text and enhance task area visibility during onboarding
- chore: update version to 1.667 in manifest, HTML, package, and version files
- feat: implement onboarding placeholder and hide task area during onboarding
- chore: update version to 1.666 in changelog, manifest, HTML, and version files
- feat: remove ModuleLoader toggle from testing modal and update dependencies for notifications
- chore: update version to 1.665 in changelog, manifest, HTML, and version files; adjust backupManager loading in module manifests
- feat: add lazy resolution for backupManager in module dependencies
- feat: add structuredClone polyfill for Safari and implement multi-tab sync in state management
- feat: update backupManager references to use consistent casing in testing modal
- chore: update version to 1.663 in changelog, manifest, HTML, and version files
- feat: implement session and test backup functionality with retention policies
- chore: update version to 1.662 in changelog, manifest, HTML, and version files
- feat: add 'miniCycle_backups' to IndexedDB cleanup for test isolation
- feat: add visibility cleanup for drag state and improve warning handling for missing dependencies
- chore: update version to 1.660 in manifest, HTML, and version files; adjust iframe dimensions in testing modal
- chore: update version to 1.660 in changelog, manifest, HTML, and version files; add timeout handling in module tests
- chore: update version to 1.659 in changelog, manifest, HTML, and version files; add timeout handling in module tests
- chore: update version to 1.658 in changelog, manifest, HTML, and version files; add timeout handling in IndexedDB functions
- feat: implement cache busting for dynamic imports in test files
- chore: update version to 1.656 in changelog, manifest, HTML, and version files
- feat: clear localStorage before tests for a clean environment
- feat: implement dynamic imports for appState module with cache busting
- chore: update version to 1.654 in changelog, manifest, HTML, and version files
- feat: implement dynamic imports with cache busting in test files
- chore: update version to 1.653 in manifest, HTML, package, and version files
- feat: implement cache-busting for dynamic imports in recurring panel tests
- chore: update version to 1.652 in changelog, manifest, HTML, and version files
- fix: update X-Frame-Options header to SAMEORIGIN for improved security
- chore: update version to 1.651 in changelog, manifest, HTML, and version files
- feat: Update testing modal and data analysis functions
- chore: update version to 1.649 in changelog, manifest, HTML, and version files
- refactor: update notification formatting to use new line characters for better readability
- chore: update version to 1.648 in changelog, manifest, HTML, and version files
- feat: add showTaskInput setting and update task input visibility logic
- chore: update version to 1.647 in changelog, manifest, HTML, and version files
- Refactor TaskDOMManager: Extract DOM patching logic to TaskDOMPatch module
- chore: update version to 1.646 in changelog, manifest, HTML, and version files
- refactor: enhance module documentation with detailed features and versioning
- chore: update version to 1.645 in changelog, manifest, HTML, and version files
- refactor: update module documentation and improve clarity across core and feature modules
- chore: update version to 1.644 in changelog, manifest, HTML, and version files
- feat: enhance documentation with examples and type definitions across multiple modules
- chore: update version to 1.643 in changelog, manifest, HTML, and version files
- Refactor module imports and update documentation for modularization changes
- docs: update developer documentation to reflect completion of DI overhaul and module independence
- chore: update version to 1.642 in manifest, HTML, package, and version files
- chore: update changelog for version 1.642 with new features and version refresh
- feat: add syncModeFromToggles functionality to moduleLoader and routineLoader
- chore: update version to 1.641 and refresh related files
- feat: add warning for multiple file imports in cycleImportManager
- chore: update version to 1.640 and refresh related files
- refactor: Enhance module documentation and add type definitions
- docs: update FAQ for version 1.625+ and improve clarity on routines
- chore: update version to 1.639 and refresh changelog
- Implement feature X to enhance user experience and optimize performance
- feat: Add link to try Lite version in product page
- feat: Update sidebar and documentation for folder structure refactor
- Update documentation to reflect changes in module count and test coverage
- chore: update version to 1.638 and refresh changelog
- feat: update .gitignore to ignore subdirectories in docs/archive
- Add miniCycle modularization lessons learned and recurring modules integration guide
- chore: remove SonarCloud analysis workflow file
- feat: configure SonarCloud analysis with project and organization keys, source directory, and exclusions
- chore: update version to 1.637 and refresh changelog
- feat: add simple hash function for stable ID generation and duplicate detection in notifications
- chore: update version to 1.636 and refresh changelog
- feat: enhance notification tests with dependency injection and duplicate check
- chore: fix punctuation in version update for changelog
- chore: update version to 1.635 and refresh changelog
- feat: add Playwright-based test and performance benchmark runners
- chore: add ESLint configuration and scripts for linting
- chore: update version to 1.634 and refresh changelog
- chore: update version to 1.633 and refresh changelog
- Refactor tests for improved dependency management and validation
- chore: update version to 1.632 and refresh changelog
- feat: add storage refresh button and quota detection improvements
- refactor: enhance boot sequence progress updates and add update check
- chore: update version to 1.630 and refresh changelog
- refactor: update footer links for clarity and consistency
- chore: update version to 1.629 and refresh changelog
- refactor: update service worker log messages for consistency
- chore: update version to 1.628 and refresh changelog
- chore: update version to 1.627 and refresh changelog
- chore: update version to 1.626 and refresh changelog
- Refactor code structure for improved readability and maintainability
- chore: update version to 1.625 and refresh changelog
- changed phot size in what is minicycle
- updated photos
- added many photos
- fix: adjust mobile task card margin for improved spacing
- feat: add copyright authorship statement for potential registration
- chore: update version to 1.623 in manifest, HTML, and version files; enhance changelog fix: adjust mobile task card margin for improved spacing
- fix: adjust mobile task card margin for improved spacing
- chore: update version to 1.621 in manifest, HTML, and version files; enhance changelog
- feat: adjust mobile task card max-height for improved layout
- chore: update version to 1.620 in manifest, HTML, and version files; enhance changelog
- feat: adjust mobile task card max-height for improved layout
- chore: update version to 1.619 in manifest, HTML, and version files; enhance changelog feat: adjust mobile task card max-height for improved layout
- feat: implement desktop-only max-height rules for task cards to improve layout
- chore: update version to 1.617 in manifest, HTML, and version files; enhance changelog
- feat: add extra bottom padding for mobile to improve layout
- chore: update version to 1.616 in manifest, HTML, and version files; enhance changelog
- feat: adjust mobile task card max-height for improved layout on iOS Safari
- chore: update version to 1.615 in manifest, HTML, and version files; enhance changelog
- feat: update mobile task card constraints for iOS Safari compatibility
- chore: update version to 1.614 in manifest, HTML, and version files; enhance changelog
- feat: adjust mobile task card height constraints for improved visibility
- chore: update version to 1.613 in manifest, HTML, and version files; enhance changelog
- feat: adjust mobile task card height constraints for improved layout
- chore: update version to 1.612 in manifest, HTML, and version files; enhance changelog
- feat: enhance task view responsiveness with dynamic height adjustments and visibility classes
- chore: update version to 1.611 in manifest, HTML, and version files; enhance changelog
- feat: enhance task search functionality with dual rendering paths and visibility updates
- chore: update version to 1.610 in manifest, HTML, and version files; enhance changelog
- feat: implement task search functionality with inline filtering and visibility control
- chore: update version to 1.609 in manifest, HTML, and version files; enhance changelog
- feat: update task descriptions for clarity and add new example routine
- chore: update version to 1.608 in manifest, HTML, and version files; enhance changelog
- feat: add quick actions button and empty state UI; enhance routine creation flow
- chore: update version to 1.607 in manifest, HTML, and version files; enhance changelog
- feat: enhance routine switcher UI with visual indicators and improved styling; update documentation and coding standards
- chore: update version to 1.606 across all relevant files
- feat: enhance routine switcher button functionality and UI improvements
- fix: update versioning logic to prevent matching non-numeric app version in service worker registration
- feat: update mode selector implementation and remove mobile-specific selectors
- feat: implement saving indicator and routine search functionality with UI updates
- Refactor code structure for improved readability and maintainability
- feat: update version to 1.602 across all relevant files for consistency
- feat: refactor exports to use named exports only across multiple modules
- feat: implement collapsible changelog section with dynamic loading
- feat: add changelog section to product page with dynamic loading from CHANGELOG.md
- feat: bump version to 1.599; update related files and cache version for consistency
- feat: update versioning system to use centralized version.js for app and cache versions; enhance service worker for cache management
- chore: clean up CHANGELOG.md by removing outdated entries and maintaining current format
- Implement idempotency guards across various UI managers to prevent multiple setups of event listeners and button functionalities. Update dependency access to use standardized _deps prefix for consistency.
- feat(helpWindowManager, taskOptionsCustomizer): integrate safeAddEventListener and debounce refresh functionality
- feat: Enhance cycle management with unique naming and improved error handling
- feat(routineSwitcher, titleManager): implement idle-time save for durability without blocking UI
- feat(storage): Implement storage management features and UI updates
- feat(taskManager): Implement task limit checks and notifications for task additions and imports
- feat(appState): Add event listener to flush pending saves on page unload to prevent data loss
- feat(undoRedoManager): Implement idle-time save for durability without blocking input
- feat(uiOrchestrator): Enhance full render to utilize tasks from AppState and improve dependency management
- feat(taskDOM): Add patchTask and removeTask to MODULE_MANIFESTS for enhanced task management
- fix(taskDOM): Scroll to new task only for user-initiated adds, avoiding unnecessary scroll during bulk load
- refactor(reminders, statsPanel): Optimize dependency management by caching and invalidating dependencies
- refactor(taskDOM): Replace innerHTML with textContent and improve icon handling for better performance
- fix(stats): Update theme unlock handling to be read-only in statsPanel
- feat(ui): Implement UIOrchestrator for optimized UI updates
- feat: Implement CSS-driven arrow visibility for task management with O(1) performance
- feat: Enhance task deletion logic in processImportedData for better handling of recurring and non-recurring tasks
- Refactor recurring tests to use dependency injection and async initialization
- feat: Extract setup functions from RecurringPanelManager to recurringPanelSetup module for better organization and reduced file size
- feat: Integrate AppState for cycle import and onboarding completion, removing localStorage dependencies
- feat: Refactor RoutineManager to utilize AppState for cycle management and remove local storage dependencies
- fix: Use nullish coalescing for deleteWhenCompleteSettings in recurring task functions
- feat: Implement dynamic recurring watcher intervals and restart functionality
- feat: Add deletion of corresponding recurring templates when a task is removed
- feat: Refactor recurring task modules for improved maintainability and dependency injection
- feat: Update Content Security Policy to allow additional sources for connect-src
- feat: Enhance cycle import process by improving metadata handling and sanitization
- docs: Update Dependency Map to clarify architecture and module dependencies
- feat: Update documentation and improve security measures in error handling and cycle import processes
- feat: Implement Content Security Policy and enhance security measures across documentation and code
- feat: Update Content Security Policy to enhance security and support Web3Forms integration
- feat: Update documentation, enhance error handling, and improve version management across modules
- feat: Enhance notification system with trusted HTML support and XSS protection
- fix: Correct formatting in business plan and update developer profile with recent insights
- Add comprehensive updates to documentation and refactor plans
- feat(recurring): Implement event delegation and form handling for recurring tasks
- feat: Update developer profile with recent changes and insights
- feat(recurring): Refactor recurring modules for improved dependency management and introduce recurringMatcher
- feat: update version to 1.559 across all relevant files and scripts
- feat: update version to 1.558 across all relevant files and scripts
- feat: Implement Settings UI Manager with dependency injection and toggle functionalities
- feat: update version to 1.555 across all relevant files and scripts
- feat: update version to 1.554 across all relevant files and scripts
- feat: update comprehensive code review to version 2.0, reflecting changes in architecture, security, and testing metrics
- feat: update version to 1.553 across all relevant files and scripts
- feat: bump version to 1.552 across all relevant files and scripts
- feat: update app version to 1.551 across all relevant files and scripts
- Increment CACHE_VERSION to v343
- Update print statement to say 'Goodbye World' 1.551
- Bump app version from 1.550 to 1.551
- fix: sync CURRENT_CACHE_VERSION and update version script
- fix: bump CACHE_VERSION to v342 for taskToAddTaskOptions export
- feat: update app version to 1.550 across all relevant files and scripts
- feat: Update version to 1.549 across all relevant files and scripts
- feat: update app version to 1.548 and add Debug Mode documentation
- feat: update app version to 1.547 and enhance documentation and UI elements
- feat: update app version to 1.545 and fix cache versioning in service worker
- feat: update app version to 1.544 and implement progress bar animation functions
- feat: update app version to 1.542 and refactor task handling with centralized options
- feat: update app version to 1.540 and refactor task management function signatures
- feat: update app version to 1.539 and implement circular dependency detection in module loader
- feat: update app version to 1.536 across all relevant files
- feat: update app version to 1.535 and enhance task management functionality with debug logging
- feat: update app version to 1.534 across all relevant files
- feat: update app version to 1.534 and inject AppState directly into dataAccess to avoid module instance mismatch
- feat: update app version to 1.533 and adjust related references across all files
- feat: update app version to 1.532 and adjust related references across all files
- feat: update App version to 1.531 and enhance onboarding completion logic with fallback to localStorage
- feat: implement AppState reload and schema data handling to improve onboarding flow
- chore: update version to 1.529 across all files and adjust service worker cache version
- chore: update version to 1.528 across all files and adjust service worker cache version
- chore: update version to 1.527 across all files and adjust service worker cache version
- feat: add isModalOpen dependency to PullToRefresh and moduleLoader for improved UI handling
- fix: remove old event handlers to prevent duplicates in DragDropManager
- chore: update version to 1.524 across all files and adjust service worker cache version
- feat: enhance dependency injection for TaskDOMManager and TaskRenderer
- chore: update version to 1.522 across all files and adjust service worker cache version
- chore: update version to 1.521 across all files and adjust service worker cache version
- chore: update version to 1.520 across all files and enhance cycle data validation
- docs: update version to 1.519 and refine boot file metrics in README
- Update documentation and refactor cycle to routine terminology across multiple files
- docs: update developer profile with recent changes and test count increase to 1,623
- chore: update version to 1.519 across all files and improve task notification handling
- refactor: rename cycle modules to routine and update documentation accordingly
- Add routineSwitcher tests and improve stress test memory leak detection
- feat: enhance dependency injection in MenuManager and diBase with reset and clear methods
- Update documentation and test coverage metrics to reflect version 1.516 changes
- Refactor tests to use direct module imports for Phase 3 DI Pattern
- feat: add Test Modernization Plan to update testing strategies and dependency management
- feat: update version to 1.515 across all relevant files and scripts
- Refine mode descriptions in modeManager.js
- feat: update version to 1.514 across all relevant files and scripts
- Add comprehensive code review report
- Initial plan
- feat: update comprehensive code review report for December 2025 with revised scores and findings
- feat: add comprehensive code review report for December 2025
- feat: update version to 1.512 across all relevant files and scripts
- feat: update version to 1.511 across all relevant files and scripts
- feat(reminders): wire up open reminders modal listener
- feat: Update moduleLoader to support dynamic initialization and improved dependency management
- feat: Update version to 1.508 across all relevant files and scripts
- feat: Update version to 1.507 across all relevant files and scripts
- feat: Update module loading and feature flag behavior; enhance module manifests with new dependencies
- chore: Update version to 1.506 across all relevant files and scripts
- feat(cache-busting): Apply appInit versioning pattern to appContext
- chore: Update version to 1.505 across all relevant files and scripts
- feat: Implement Dependency Injection across multiple modules
- feat(di): Add DI Migration Completion Plan for infrastructure migration and module updates
- chore: Update version to 1.503 across all relevant files and scripts; finalize grouped API registration
- fix(di): Complete cycle API registration and fix grouped API access
- feat(di): Add comprehensive dependency injection system improvements
- chore: Update version to 1.502 across all relevant files and scripts; finalize modular overhaul and documentation updates
- chore: Update version to 1.501 across all relevant files and scripts
- chore: Update version to 1.500 across all relevant files and scripts
- feat: Enhance boot process with notification and title management
- refactor: Update documentation and refactor boot process for early dependency loading
- docs: Update CLAUDE.md and ORCHESTRATOR_REFACTOR_PLAN.md for current state metrics; reduce orchestrator.js lines and clarify extraction status
- docs: Update CLAUDE.md and DI_PATTERNS.md for current state metrics; remove testing-modal-modifications.js reference from FOLDER_STRUCTURE.md; delete obsolete ZERO_WINDOW_GLOBALS_PLAN.md
- Refactor tests to use dependency injection pattern; update modalManager, taskCore, and uiBoot tests to utilize testContext for improved modularity and maintainability. Introduce titleManager module for handling miniCycle title editing and persistence with DI pattern.
- feat: Update Orchestrator Refactor Plan to streamline DI patterns and eliminate window.* usage
- feat: Add Zero Window Globals Plan documentation to eliminate all window.* global usages
- feat: Add Orchestrator Refactor & DI Standardization Plan documentation
- feat: Refactor appContext for improved dependency injection and state management
- feat(tests): Introduce centralized global access with testContext.js
- Refactor window.* exposures to reduce global dependencies; updated comments for clarity and audit results
- Update developer profile with additional insights on evidence-based debugging and aesthetic judgment
- Enhance developer profile by adding insights on using git history for debugging and visual bug reporting techniques
- Update developer profile with recent insights and improvements
- Enhance navigation functionality by adding click handlers for navigation dots and pill container
- Enhance navigation dot functionality and styles for improved user interaction
- Update documentation and scripts for miniCycle Lite as a static fallback version
- Update CACHE_VERSION to v271
- Update app version to 1.483
- updated version
- Set AppBootStarted to true in orchestrator.js
- Set default APP_VERSION if not defined
- Update CACHE_VERSION to v270
- Update app version to 1.482
- Update APP_VERSION initialization
- Update greeting from 'Hello World' to 'Goodbye World'
- Check and update recurring panel button visibility
- Update CACHE_VERSION to v269
- Bump app version from 1.480 to 1.481
- changed version number
- changed the lite version function
- chore: update version to 1.480 across all files and improve cache versioning
- fix: enhance Content Security Policy to include additional Cloudflare sources
- chore: update version to 1.479 across all files and improve cache versioning
- chore: update version to 1.478 across all files and improve cache versioning
- chore: update version to 1.477 across all files and improve cache versioning
- chore: update version to 1.476 across all files and improve cache versioning
- feat: refine task options visibility for desktop and touch devices with long-press support
- chore: update version to 1.475 across all files and improve cache versioning
- feat: enhance pull-to-refresh functionality with scrollable container support and mobile tap highlight adjustments
- feat: add Lighthouse audit workflow and update performance benchmarks
- chore: update version to 1.474 across all files and improve stability and accessibility
- chore: update version to 1.473 across all files and enhance performance optimizations
- chore: update version to 1.472 across all files and improve performance optimizations
- feat(images): add multiple product images to assets
- refactor(cycleManager): switch to dependency-injected AppState for synchronization
- Add coreBoot, uiBoot, and featureBoot tests; update test suite and HTML for new modules
- feat(tests): update testing documentation to reflect increased test coverage and module count
- refactor: remove legacy boot files and restructure application entry points
- feat(ui): add uiBoot.js for global event handling and UI utilities
- feat: Add centralized runtime state management and feature flags
- feat: Update version to 1.465 across all relevant files and increment CACHE_VERSION to v253
- feat: Fix race condition in restoreFromBackup by neutralizing AppState and preventing stale saves; update CACHE_VERSION to v252
- feat: Bump version to 1.463 and update related files; remove StartupManager and improve backup restore process
- feat: Add Lighthouse performance benchmarks documentation
- feat: Create Developer Profile document to outline background, working style, and project context
- feat: Add timeout safety to wait functions to prevent indefinite hangs during initialization
- feat: Implement timeout safety for waitForCore and waitForApp to prevent deadlocks in UI modules
- chore: Update version to 1.461 across all relevant files
- feat: Initialize Games Manager after setting dependencies to avoid race conditions
- chore: Update version to 1.460 across all relevant files
- feat: Add skeleton files for app bootstrapping and main entry point
- chore: Update documentation and script comments reflecting recent extractions and current script size
- chore: Update version to 1.459 across all relevant files
- Add Development Assistant Notes for project collaboration guidelines
- Update CACHE_VERSION to v244
- Update app version to 1.457
- Implement fallback initialization in app setup
- Update CACHE_VERSION to v243
- Update app version to 1.456
- Update refresh key for appInit compatibility
- Update CACHE_VERSION to v242
- Bump app version from 1.454 to 1.455
- Refactor auto-migration handling and logging
- Update CACHE_VERSION to v241
- update version
- Update APP_VERSION to 1.454
- Simplify error handling in migrationManager.js
- Update CACHE_VERSION to v240
- Update app version to 1.453
- version change
- Fix formatting in migrationManager.js error handling
- Update CACHE_VERSION to v239
- update version number to 1.452
- Bump app version from 1.451 to 1.452
- Change initializeAppWithAutoMigration to await
- Change initializeAppWithAutoMigration to async
- Update CACHE_VERSION to v238
- update version number
- Update APP_VERSION to 1.451
- Rename inInitialSetupComplete to onInitialSetupComplete
- Update CACHE_VERSION to v237 in service worker
- Update print statement from 'Hello' to 'Goodbye'
- Update app version to 1.450
- Clean up whitespace in miniCycle-scripts.js
- update version 1.448 to 1.449
- Update CACHE_VERSION to v236
- Bump app version from 1.448 to 1.449
- Add optional callback for initial setup completion
- Inject callback for app initialization completion
- Add onInitialSetupComplete to Deps object
- chore: update version to 1.448 across all relevant files and increment cache version to v235
- chore: update version to 1.447 across all relevant files and increment cache version to v234
- chore: update CACHE_VERSION to v233 and adjust file paths in service worker
- chore: remove version parameter from appInit import for consistency with static imports
- chore: remove deprecated appInit.v2.js and update service worker logic for improved caching and error handling
- chore: enhance fetch event handling in service worker to cache only successful responses
- chore: update version to 1.443 across all relevant files and increment cache version to v231
- chore: update version to 1.443 across all relevant files and increment cache version
- chore: update version to 1.442 across all relevant files and increment cache version to v230
- chore: update version to 1.441 across all relevant files and increment cache version to v253
- chore: update version to 1.440 across all relevant files and increment cache version to v252
- chore: update version to 1.439 across all relevant files and increment cache version to v251
- chore: update version to 1.438 across all relevant files and increment cache version to v250
- chore: update version to 1.437 across all relevant files and increment cache version to v249
- chore: update version to 1.436 across all relevant files and increment cache version to v248
- chore: update version to 1.435 across all relevant files and increment cache version to v247
- chore: replace service worker implementation with a minimal no-op version to disable caching during debugging
- chore: update version to 1.434 across all relevant files and increment cache version to v245
- chore: update version to 1.433 across all relevant files and increment cache version to v244
- chore: update version to 1.422 across all relevant files and increment cache version to v243
- chore: update version to 1.421 across all relevant files and increment cache version to v242
- chore: update version to 1.420 across all relevant files and increment cache version to v241
- chore: update version to 1.419 across all relevant files and increment cache version to v240
- chore: update version to 1.418 across all relevant files and increment cache version to v239
- fix: enhance initialSetup to handle stale cache gracefully
- chore: update version to 1.416 across all relevant files and increment cache version to v237
- chore: update version to 1.415 across all relevant files and increment cache version to v236
- chore: update version to 1.414 across all relevant files and increment cache version to v235
- chore: update version to 1.413 across all relevant files and increment cache version to v234
- chore: update version to 1.412 across all relevant files and increment cache version to v232
- feat: add cache stale detection and notification for appInit.js to improve user experience
- chore: update version to 1.411 across all relevant files and increment cache version to v231
- feat: enhance cache validation for appInit module to handle stale caches and ensure proper loading
- chore: update version to 1.410 across all relevant files and increment cache version to v230
- feat: implement cache validation for setAppInitDependencies to handle stale cached modules and ensure proper app initialization
- Refactor event listener management across multiple modules to use safeAddEventListener for improved memory management and to prevent duplicate listeners. This includes changes in taskEvents.js, gamesManager.js, helpWindowManager.js, modalManager.js, onboardingManager.js, pullToRefresh.js, settingsManager.js, taskOptionsCustomizer.js, notifications.js, and others. Additionally, removed unnecessary inline event listener definitions and replaced them with bound handlers for better readability and maintainability.
- chore: update version to 1.408 across all relevant files
- feat: add TaskUI and TaskInteractions modules with corresponding tests
- feat: Enhance error handling for unhandled promise rejections with detailed logging
- refactor: remove createTaskCheckbox function and relocate to taskDOM module for improved organization
- feat: Enhance AppInit with initial setup methods and dependency injection
- feat: Implement Completed Tasks Manager module and associated tests
- chore: update version to 1.404 across all relevant files
- refactor: remove createTaskLabel function and relocate to taskDOM module for improved organization
- refactor: move setupToggleAutoReset and setupDeleteCheckedTasksModeListener to ModeManager for better separation of concerns
- feat: add stress tests to evaluate performance under heavy load and system limits
- chore: update version to 1.403 across all relevant files
- fix: add defensive checks for AppState in saveDismissedTips method to prevent errors
- chore: update documentation for miniCycle version 1.402
- refactor: Improve hook registration in PluginManager; streamline test cases for consistency
- feat: Add accessibility tests and update related documentation; increase test coverage
- feat: Add tests for Constants and BasicPluginSystem; update test coverage and module references
- Add HelpWindowManager module and tests; update test coverage and module references
- Add DataValidator tests and integrate into module test suite
- docs: Update README files to reflect the increase in test coverage and module count
- refactor: Update duplicate title handling in createNewMiniCycle tests to use array for notifications
- fix: Restore original lucid-wu test files, keep only cycleManager addition
- feat: Add cycleManager tests from main to lucid-wu branch
- feat: Add CycleManager tests and integrate into test suite
- test: Fix Playwright compatibility for statsPanel and modeManager tests
- Refactor tests to remove version checks and redundant integration tests
- Refactor tests to use dependency injection for improved isolation and maintainability
- docs: Update all documentation to reflect strict DI architecture completion
- Refactor OnboardingManager tests to use Dependency Injection pattern
- refactor: Remove orchestrator.js and update DI Patterns documentation for clarity
- chore: Update version to 1.402 across all relevant files and scripts
- refactor: Enhance DI-pure architecture across modules
- chore: Update version to 1.400 across all relevant files and scripts
- refactor: Transition to DI-pure modules, removing window.* fallbacks
- feat: Enhance dependency injection patterns across modules, ensuring DI-pure implementation and improved modularity
- Refactor plugin integration and recurring modules to use dependency injection (DI-pure)
- feat: Refactor task management modules to adopt DI-pure pattern, removing global state dependencies
- feat: Refactor Testing Modal and Task Core for dependency injection and improved modularity
- feat: Modularize cycle completion and help window management into separate modules
- feat: Enhance documentation and structure in miniCycle-scripts.js and add orchestrator module for future modularization
- feat: Update Remaining Extractions Analysis with December 2025 data and growth insights
- feat: Update documentation for DI-pure module versioning and reflect changes in module patterns
- feat: Update application version to 1.397 across all relevant files and modules
- feat: Update application version to 1.396 across all relevant files and modules
- feat: Add TaskDOMManager DI Usage Guide and remove hardcoded versioning from modules
- feat: Update application version to 1.395 across all relevant files and modules
- feat: Update application version to 1.394 across all relevant files and modules
- feat: Refactor version handling to use injected AppMeta for consistency across modules
- feat: Update application version to 1.393 across all relevant files and modules
- feat: Inject app version into TaskDOMManager for improved version handling
- feat: Add usage instructions and safety features documentation to update-version.sh
- feat: Update backup cleanup logic to retain the newest 3 backups
- feat: Implement late-bound dependency injection in TaskDOMManager and enhance task management functionality
- feat: Expand developer guides with additional documentation and resources
- feat: Update dependency documentation with current metrics and progress on modular overhaul
- feat: Enhance dependency injection across modules
- feat: Enhance task management with updated move arrows visibility and improved dependency handling
- feat: Implement late dependency injection for GlobalUtils and CycleSwitcher modules
- feat: Implement late dependency injection for TaskCore and TaskDOMManager modules
- feat: Update onboarding content for clarity and engagement
- feat: Enhance dependency injection across modules for improved testability and maintainability
- feat: Refactor CycleManager and TaskRenderer for improved dependency management
- feat: Add pull-to-refresh module tests and update test suite
- feat: Implement delete-when-complete functionality for recurring tasks and update UI indicators
- Refactor test suite for improved dependency injection and error handling
- chore: update version to 1.385 across all modules and files
- feat: Enhance modularity by implementing dependency injection in CycleManager, ModeManager, StatsPanelManager, and TaskRenderer, removing window.* fallbacks
- docs: update changelog to reflect version 1.374 release and modular overhaul progress
- docs: update changelog and dependency map for modular overhaul progress
- docs: update modular overhaul plan with progress tracker and metrics
- feat: Implement dependency injection across modules, removing window.* fallbacks and enhancing modularity
- feat: Complete Phase 4 migration of miniCycle architecture, achieving 100% module migration and reducing global variables to ~4-6
- feat(timeout): implement loading timeout failsafe to redirect on prolonged load
- docs: add modular overhaul plan outlining transition to decoupled modules
- chore: update version from 1.383 to 1.284 across all modules and files
- docs: add comprehensive dependency map for module documentation and debugging
- refactor(namespace): remove namespace.js and streamline global exports for improved organization
- feat(namespace): update task management to expose saveTaskToSchema25 and deprecate miniCycle.state.save
- feat(namespace): enhance public API with additional utility functions and task management methods
- feat: Refactor task management and notification handling for improved functionality and security
- feat: Update global function exposure to use window.miniCycle namespace for better organization and reduced global pollution
- feat: Add No-Build ES Module System documentation and import validation script
- feat: Expose autoSave and remindOverdueTasks functions for module access
- feat: Add recurring task handling functions to namespace module for enhanced task management
- fix: Update task addition logic to use window.addTask directly for improved reliability
- feat: Enhance task management by adding new functions and improving task deletion logic
- feat: Enhance task management with new event handlers and state snapshot functionality
- Refactor settings management and device detection to utilize AppState exclusively
- fix: Add version parameters to service worker precache utilities
- Refactor: Remove export from GamesManager class to clean up module exports
- update version to 1.377
- Refactor: Clean up global exports across modules to eliminate window.* pollution
- feat(namespace-migration): complete Phase 2 Steps 2 and 3 by migrating ThemeManager, Notifications, and ModalManager to namespace API, enhancing deprecation handling
- feat(namespace-migration): complete Phase 2 Step 1 by migrating GlobalUtils to namespace API and enhancing deprecation handling
- feat(namespace-migration): finalize Step 0 migration and enhance validator for intentional wrappers
- step0: migrate main script to namespace API (93% complete)
- feat(namespace-migration): add progress tracker and validation script for namespace migration
- feat: Add comprehensive developer guides and security documentation
- feat: Update version to 1.373 across all modules and files
- feat: Update version to 1.372 and enhance UI refresh handling for task options and mode changes
- feat: Implement dark mode toggle and module filtering in test suite
- Add testing modal functionality and associated tests
- feat: Migrate collapsible section preferences to AppState and update related methods
- feat: Enhance mode switching with improved reload handling and restore functionality
- chore: Update version to 1.372 across all files
- feat: Update code review findings with verification results and critical issue status
- feat: Implement Delete-When-Complete feature with settings and UI updates
- feat: Refactor task handling to use recurring templates directly for improved data integrity
- chore: Update version to 1.371 across all files
- feat: Add task summary preview with settings change button and event handling
- chore: Update version to 1.370 across all files
- feat: Implement "Delete When Complete" feature for task management and enhance reminders handling
- chore: Update version to 1.369 across all files
- fix: Update task options section headers and improve mobile styling
- chore: Update version to 1.368 across all files and adjust service worker cache version
- feat: Add mobile responsive styles for task options modal
- fix: Ensure long-press interaction is always allowed for task options on mobile devices
- chore: Update version to 1.367 across all files and adjust service worker cache version
- fix: Allow long-press interaction for task options on touch devices while hiding options on simple hover
- chore: Update version to 1.366 across all files and adjust service worker cache version
- fix: Wrap DOM manipulation in try-catch to handle race conditions and improve error handling
- fix: Add validation checks before DOM manipulation in DragDropManager
- feat: Enhance task options visibility with long-press support and update styles for touch devices
- chore: Update version to 1.363 across all files and adjust service worker cache version
- fix: Simplify DEFAULT_TASK_OPTION_BUTTONS initialization to use window export
- chore: Update version to 1.362 across all files and adjust service worker cache version
- fix: Use window export for DEFAULT_TASK_OPTION_BUTTONS to prevent cache-busting issues
- chore: Update version to 1.361 across all files and adjust service worker cache version
- feat: Enhance task options visibility management with mobile three-dots fix and expanded permission system
- - ✅ Implemented TaskOptionsVisibilityController for centralized management of task options visibility, addressing race conditions and conflicting event handlers. - ✅ Updated event handlers to utilize the new controller, ensuring consistent behavior across interaction modes (hover and three-dots). - ✅ Bumped version to 1.360 across all relevant files, including HTML, manifest, and JavaScript modules. - ✅ Enhanced documentation to reflect the new controller's usage and benefits. - ✅ Minor adjustments to service worker and caching strategy to improve performance.
- chore: Update version to 1.359 across all files and adjust service worker cache version
- feat: Add Event Flow Patterns documentation and implement mode-aware event coordination
- Revert to v1.359 - rolling back mobile touch fixes to start fresh
- fix: Resolve CSS conflict preventing task options from showing on mobile (v1.364)
- fix: Add DOM validation guards to prevent NotFoundError during task rearrangement (v1.363)
- fix: Resolve long press DOM error and improve touch gesture reliability on mobile (v1.362)
- fix: Resolve TaskOptionsCustomizer initialization race condition on mobile
- fix: Resolve mobile long press hypersensitivity and improve error messaging (v1.360)
- fix: Eliminate redundant immediate saves during initialization (v1.359)
- feat: Add Task Options Customizer with per-cycle button visibility (v1.357)
- docs: Update security documentation to v1.357 with comprehensive audit resolution status
- feat: Bump version to 1.357 and update related references across the project
- feat: Enhance cycle and task management with improved data validation and performance optimizations
- feat: Enhance import validation and XSS prevention in security policy for version 1.353
- feat: Update Undo/Redo architecture documentation and enhance security policy with error handling details for version 1.356
- chore: Remove unnecessary .DS_Store files from the repository
- feat: Update documentation for version 1.355; expand test coverage details and add error handling improvements
- feat: Add migration plans for Schema 2.6 and folder structure refactor
- Add user guide and detailed documentation for miniCycle; implement comprehensive error handler tests
- feat: Enhance error handling and localStorage management
- Add comprehensive error handling audit reports for miniCycle
- feat(security): Implement XSS protection measures and security headers
- chore: Remove Event Listener Audit link from sidebar and archive it
- feat: Add Task Options Customizer implementation guide and update sidebar documentation
- Add comprehensive documentation: Privacy Policy, Roadmap, and User Guide
- feat: Add Completed Tasks Dropdown feature and update documentation
- feat: Enhance task completion handling and DOM updates for active/completed tasks
- feat: Add performance benchmarks for DOM manipulation, cycle operations, search/filter, and JSON operations
- Add performance testing framework and benchmarks for miniCycle
- feat: Enhance monthly settings normalization and update test cases for recurring panel
- feat: Implement XSS protection by escaping HTML in task text, onboarding theme, and notification messages
- feat: Implement completed tasks management with collapsible section and dropdown toggle
- updated uncheck all tasks and delete all tasks in the menu
- fix(recurring): preserve settings on toggle and fix UI interactions
- refactor: Remove debug logging for recurring task settings in cycleLoader and recurringCore modules
- feat: Enhance recurring task settings with week-of-month and last day options
- feat: Enhance biweekly task scheduling with separate week configurations and DST-safe calculations
- feat: Integrate progress bar updates in recurring tasks and task core operations
- fix: Update asset paths in product.html for correct referencing
- Add new routines and enhance settings manager for recurring tasks
- feat: Add comprehensive folder structure documentation and update sidebar links
- feat: Major enhancements to Task Whack-a-Order game
- Remove miniCycle Modularization Lessons Learned document due to redundancy and outdated information.
- docs: Reorganize sidebar with dedicated Archive section
- fix: Load reminders module before recurring to prevent setupReminderButtonHandler warning
- fix: Update path for fetching sample getting started cycle
- docs: Add comprehensive undo/redo architecture documentation
- feat: Add version file to provide a single source of truth for app version
- refactor: Organize web root HTML pages into logical folders
- refactor: Clean up web directory structure - organize archived, example, and developer files
- refactor: Organize loose modules into testing/ and other/ subfolders
- fix: Fix statsPanel test bug and finalize folder structure
- chore: Remove obsolete test subproject reference
- fix: Update remaining relative imports in ui/cycle/task modules
- fix: Update relative imports in moved modules
- fix: Update test suite HTML with correct module paths
- refactor: Update all import paths for reorganized modules
- refactor: Organize modules into logical subfolders
- refactor: Rename utilities/ to modules/ for better clarity
- feat: Create placeholder folders for multi-platform support
- docs: Add v2 folder organization plan (minimal change approach)
- feat(notifications): Enhance notification system with debug logging and manual dismissal for reminders
- fix(undo): Add IndexedDB persistence on snapshot/undo/redo operations
- docs: Add comprehensive CSS refactor and theme architecture plans
- Add comprehensive theme architecture documentation for miniCycle
- fix(pwa): Add properly sized icons for Windows PWA installation
- fix(test): Fix 2 failing undoRedoManager tests
- test(undo): Update undoRedoManager tests for per-cycle refactor
- fix(undo): Initialize activeUndoStack and activeRedoStack in AppGlobalState
- fix(undo): Prevent snapshot capture during cycle switches
- feat(undo): Phase 6 - Wire up lifecycle integration
- feat(undo): Phase 5 - Add error recovery with rollback
- feat(undo): Phase 4 - Add cycle lifecycle integration
- refactor(undo): Phase 3 - Convert to active stack architecture
- feat(undo): Phase 2 - Add IndexedDB persistence layer
- refactor(undo): Phase 1 - Foundation changes
- feat: Refactor AppState management and setup modal click-outside handler
- feat: Add favicon to documentation index page
- fix: Update author name in README footer for consistency
- feat: Add multi-platform folder structure documentation and quick guide
- feat: Add additional resources section to sidebar with relevant documents
- feat: Add comprehensive deployment guide and update related documentation
- feat: Remove basePath configuration from index.html for cleaner deployment setup
- feat: Add initial documentation structure with README, sidebar, and index files
- feat: Update documentation for version 1.341, enhance mobile testing instructions, and fix cross-platform compatibility issues
- feat: Enhance reminders and device detection with improved state tracking and scheduling logic
- feat: Enhance clipboard functionality with fallback for iOS/iPad and improve user feedback
- chore: Update .DS_Store files in root and web directories
- feat: Add catchUpMissedRecurringTasks functionality and refactor reminders to use AppState
- refactor: Update reminder handling to use timeouts instead of intervals and improve state management
- fix: Update task handling to prevent creation of new tasks and ensure template updates
- docs: Update documentation to reflect 100% test coverage and clarify recurring task behavior
- Add SonarCloud analysis workflow
- Implement code changes to enhance functionality and improve performance
- refactor: Remove Jest in favor of comprehensive Playwright browser tests
- fix: Remove Jest tests from CI workflow - focus on main 958 browser tests
- fix: Make recurringCore timing test more lenient for CI environments
- fix: Add missing server and Playwright setup to GitHub Actions workflow
- fix: Resolve 3 failing consoleCapture tests to achieve 100% test coverage
- feat: Add GitHub Actions automated testing workflow and update recurring guide
- feat: Enhance miniCycle recurring tasks guide with detailed module organization and core function descriptions
- feat: Update miniCycle recurring tasks guide to version 1.2 and enhance immediate task appearance functionality
- feat: Add comprehensive competitive analysis for reusable checklist apps
- feat: Standardize notification handling and improve test coverage across key modules
- feat: Implement dependency injection in consoleCapture, modalManager, and onboardingManager for improved flexibility
- feat: Add Notification Standardization Plan to implement Dependency Injection pattern
- feat: Add comprehensive Coupling Audit Report for miniCycle codebase
- feat: Implement decoupling and optimization plan for miniCycle
- Refactor code structure for improved readability and maintainability
- feat: Initialize global TaskRenderer instance for enhanced task rendering capabilities
- feat: Initialize global TaskValidator and TaskEvents instances for enhanced task input handling
- refactor: Dynamically load task sub-modules with versioning for improved dependency management
- feat: Add new service worker with enhanced caching strategies and offline support
- test: Fix ModeManager test to account for debounce delay
- perf: Debounce mode change refresh to prevent forced reflows
- chore: Ignore macOS file duplicates created when opening .mcyc files
- Add comprehensive tests for TaskRenderer, TaskUtils, and TaskValidation modules
- feat: Capture undo snapshots before task modifications and include cycle count in snapshots
- feat: Capture undo snapshots before incrementing cycle count and resetting tasks
- Update documentation for miniCycle modularization completion
- refactor: Remove deprecated functions and streamline reminder system integration
- Refactor miniCycle-scripts.js for modularization and improved dependency handling
- Refactor code structure for improved readability and maintainability
- feat: Add Phase 2A cleanup script to remove duplicate fallback functions
- feat: Add Systems-First Learning Guide for top-down thinkers
- feat: Add code review request template for structured feedback on AI usage and architectural decisions
- feat: Add comprehensive documentation for miniCycle application
- delete: Remove outdated testing documentation files
- Refactor code structure for improved readability and maintainability
- Delete outdated test summaries and backup files; remove verify-data-safety.html; integrate new tests for menuManager and settingsManager with comprehensive coverage and documentation updates.
- feat: Implement miniCycle Task Management Modules
- feat: Add 'integration' module to the automated browser test runner
- feat: Implement TaskDOM Split Plan - Modularization Refinement
- feat: Complete TaskDOM module extraction with 100% test coverage and update documentation
- feat: Add TaskDOM module and corresponding tests to the automated test suite
- Refactor code structure for improved readability and maintainability
- Add lessons learned document for miniCycle modularization
- feat: Add VS Code Preview detection and user guidance for ES6 module support
- feat: Update documentation for TaskCore module completion and version increment
- feat: Enhance TaskCore initialization with timeout handling for test environments
- feat: Add TaskCore module and tests, integrate with test suite
- feat: Refactor task management functions into taskCore module and set up event listeners
- feat: Extract taskCore module with CRUD operations
- Add comprehensive tests for SettingsManager functionality
- feat: Implement Settings Manager for miniCycle with import/export functionality and UI management
- docs: update documentation with latest version, module counts, and test results
- feat(modal): add ModalManager tests and integrate into module test suite
- feat(modal): implement Modal Manager for centralized modal handling and coordination
- feat(tests): add OnboardingManager tests and integrate into module test suite
- feat(ui): integrate Onboarding Manager and defer game unlock checks until AppState is ready
- feat(tests): add GamesManager tests and integrate into test suite
- feat: Add Games Manager module and integrate into miniCycle
- fix(cycleSwitcher): update preview logic to use AppState and improve error handling
- Add comprehensive tests for UndoRedoManager functionality
- docs: update documentation for undoRedoManager extraction
- feat(ui): extract undoRedoManager to utilities/ui/ folder (~463 lines)
- feat(themeManager): implement comprehensive theme management system with dark mode support, theme unlocking, and UI integration
- fix: update import path for cycleLoader utilities to reflect new directory structure
- feat: Update module paths and documentation for cycleLoader, cycleManager, and cycleSwitcher
- feat: Add CycleManager and CycleSwitcher modules for miniCycle management
- feat(cycleManager): implement CycleManager for enhanced cycle creation and management
- feat: Enhance CycleSwitcher functionality and testing
- feat(modeManager): update cycle mode description on mode changes
- feat: add CycleSwitcher module for managing miniCycle UI and operations
- feat(modeManager): add ModeManager module and corresponding tests to enhance task cycling functionality
- feat: Implement Mode Manager for task cycling modes
- feat(touchEvents): update touch event listeners to use passive options for improved performance
- feat(tests): add Due Dates and Reminders modules with comprehensive test suites
- feat(versioning): implement version.js as single source of truth to resolve module cache duplication and ensure consistent versioning across all contexts
- feat(themeManager): implement comprehensive theme management system with dark mode support, theme unlocking, and UI integration
- feat(theme): implement comprehensive Theme Manager for theme and dark mode management
- feat(versioning): add version file to establish a single source of truth for app version 1.327
- feat(versioning): update app and script versions to 1.327; enhance service worker caching strategy for JS/CSS files
- feat(service-worker): enhance service worker registration with update management and periodic checks
- feat(service-worker): update app and cache versions to 1.327 and v104, respectively; implement cache cleanup for old versions
- feat(service-worker): implement service worker update strategy with versioning and user prompts
- feat(versioning): update app version to 1.326 and cache version to v103
- feat(themeManager): implement comprehensive theme management system with dark mode support, theme unlocking, and UI integration
- feat(service-worker): update cache version to v99 and include reminders and dueDates utilities
- feat(dueDates): refactor due date button creation and listener attachment to refreshTaskButtonsForModeChange
- feat(dueDates): implement Due Dates module for task management, overdue detection, and reminders functionality
- feat(reminders): add MiniCycle Reminders module for task notifications and scheduling
- feat(themeManager): implement comprehensive theme management system with dark mode support, theme unlocking, and PWA integration
- feat: Add comprehensive documentation for update-version.sh with usage examples and troubleshooting tips
- feat(themeManager): implement comprehensive theme management system with dark mode support, theme unlocking, and UI integration
- feat: Add product landing page and update service worker
- feat: Enhance catch-up logic for missed recurring tasks with fast and slow path validation
- feat: Update recurring tasks guide to include next occurrence display, catch-up function, and hybrid optimization pattern
- feat: Add product landing page and service worker for miniCycle app
- feat: Implement catch-up functionality for missed recurring tasks and integrate into the recurring modules
- feat: Add next occurrence calculation and display for recurring tasks
- fix: Update recurring tests to clarify triggers for empty settings and specific times
- feat: Auto-generate restore script for version update and add new service worker
- feat: Add reminder toggle setup with error handling to reminder system
- feat: Add missing UI modal setup and expose functions for cycleLoader
- feat: Add product landing page and update service worker for version 1.315
- Add migration manager tests, integrate into test suite, and enhance migration detection
- docs: add lessons learned for migration manager integration and module initialization best practices
- Refactor code structure for improved readability and maintainability
- Update FINAL-MODULE-STRUCTURE.md to reflect progress: 20 modules completed, 32% reduction achieved; add dragDropManager.js to completed modules. Create new PDF archive for MiniCycle mod. Revise minicycle_modularization_guide_v3.md to include updated extraction status and progress metrics.
- feat: add comprehensive Safari compatibility tests for DragDropManager
-   - 6 new Safari-specific tests added   - All tests pass (76/76)   - Documentation updated (DRAGDROP_TESTS_SUMMARY.md)   - New documentation created (SAFARI_DRAGDROP_FIX.md)   - Test counts updated everywhere   - Examples updated to show 76/76   - Data protection patterns maintained   - Code follows existing test structure   - Comments explain Safari requirements
- fix: ensure draggable attribute is set for Safari compatibility in enableDragAndDrop
- feat: add DragDropManager for task rearrangement via drag-and-drop and arrow buttons
- Revised final module structure documentation to reflect current progress and updated architecture. Added detailed module extraction roadmap, improved organization by system, and clarified module responsibilities and communication patterns. Updated metrics and success indicators to align with the latest development status.
- feat: Remove legacy integration test files and update documentation for new automated testing interface
- Add migration checklist, modularization guide, and archived documentation
- refactor: Clean up MODULE_TEMPLATE tests by removing emojis and enhancing clarity in messages
- feat: Sync AppState with new cycle data and add integration tests for data layer operations
- feat: Add detailed documentation for AppInit 2-phase initialization system
- feat: Replace old AppInit system with new 2-phase initialization from appInitialization.js
- feat: Update test files with expected failure notes and return values for test results
- feat: Enhance undo/redo functionality with initialization tracking and button state management
- feat: Update app version to 1.314 and corresponding files
- Revert project to 93f043c: feat: Add comprehensive automated testing integration and UI enhancements
- feat: Enhance testing modal with improved tab visibility and layout adjustments
- feat: Add comprehensive automated testing integration and UI enhancements
- feat(tests): Enhance test functions to support individual execution and data protection
- feat(tests): Implement data protection in all test modules
- feat: Complete AppInit integration for all core modules
- feat: Integrate AppInit with recurring system modules
- feat: Implement AppInit 2-phase initialization system and fix StatsPanel tests
- feat: Implement InitGuard for 2-phase initialization and plugin support
- Add recurringPanel module and tests; remove unused domUpdater.js
- Add recurringCore and recurringIntegration modules with tests
- Add consoleCapture and state module tests to the automated test suite
- feat(docs): Update test coverage details and improve automated test runner output
- Refactor: Remove cycleLoader tests and integrate StatsPanel tests
- Add comprehensive testing documentation and quick reference guides
- feat(tests): Add CycleLoader module tests and integrate into test suite feat(tests): Enhance device detection tests with improved timestamp validation fix(tests): Update module test suite to include CycleLoader and ensure proper loading of all modules fix(deviceDetection): Improve error handling for missing schema data in device detection
- feat(tests): Implement automated browser test runner and add device detection tests
- feat: Add Notifications module with tests and update test suite
- Add browser tests for GlobalUtils and ThemeManager modules
- feat: Implement ThemeManager module with theme application, dark mode support, and testing setup
- feat: Add product landing page with structured data and video showcase
- feat: Add restore script and service worker for version update 20251007_141516
- feat: Update application version to 1.309 and enhance service worker functionality
- feat: Enhance reminder and priority toggles to use fresh AppState data for improved accuracy
- feat: Preserve recurring task settings on toggle OFF/ON for improved user experience
- feat: Add restore script and service worker for version update 20251007_033015
- feat: Add scripts to remove old recurring functions from miniCycle-scripts.js
- feat: add recurring modules integration snippet and guide for seamless integration
- feat: add integration testing for recurring task modules with error handling
- feat: add RecurringPanelManager for managing recurring tasks UI with resilient constructor pattern
- chore: Remove unnecessary .DS_Store files from the repository
- chore: Remove unnecessary .DS_Store files from the repository
- feat: Add GitHub link to product page for easier access to the repository
- Add new recipes and routines, and enhance documentation
- fix: Update stats panel immediately when loading saved sessions                                               - Add data-ready event listener to statsPanel initialization                                         - Listen for 'cycle:ready' and AppInit.onReady() events                                                  - Automatically update stats when session data loads                                                   - Fixes issue where stats showed zeros until task interaction  Maintains backward compatibility with existing functionality
- fix: Standardize capitalization of "miniCycle" across blog, privacy, and terms pages
- Refactor code structure and remove redundant changes
- feat: Add product landing page with structured data and video showcase
- Bump app version to 1.303 and update related cache and stylesheet references
- feat: implement Phase A state-based move arrows with deferred operations
- chore: Remove unnecessary .DS_Store files from web and assets/images directories
- refactor: Transition rename and delete functions to state-based architecture for improved data handling
- refactor: Migrate miniCycle functions to state-based architecture for improved data handling
- 🔄 Migrate core functions to state-based architecture (Schema 2.5)
- 🔄 Migrate core functions to state-based architecture (Schema 2.5)
- feat: Update call-to-action text and add free usage note for clarity
- ✨ Complete product page redesign with video showcase and structured data
- Enhance feature gate logic in miniCycle.html
- feat: Enhance dark mode toggle functionality with fresh reference and initial state setup
- Remove obsolete restore script and service worker file for version update 20250927_194624
- feat: Refactor global state management and enhance state module with validation and dependency injection
- feat: Add restore script and update service worker for version 1.298
- Add restore script and update service worker for version 1.297
- feat: Add restore script and update service worker for version 1.295
- feat: Update version to 1.295 across multiple files and add restore script
- feat: Add restore script and update service worker for version 1.294
- feat: Add restore script and update service worker for version 1.256
- chore: Update .DS_Store file in the web directory
- Refactor code structure and remove redundant functions for improved readability and maintainability
- feat: Enhance dark mode functionality with quick toggle and default notification position settings
- feat: Add restore script and update service worker for version 1.291
- chore: Update .DS_Store file in the web directory
- feat: Add restore script and update service worker for version 1.256
- feat: Enhance themes panel initialization and logging for better UI state management, fixed themes bug
- feat: Implement DOMUpdater and MiniCycleState classes for improved state management and UI updates
- feat: Add pattern selection quick reference to modularization guide
- feat: Add miniCycle Modularization Guide v3.0 and .DS_Store files for documentation
- feat: Add restore script and update service worker for version 1.289
- fix: Update website link and improve product description in miniCycle scripts and product page
- feat: Add restore script and update service worker for version 1.256
- Add miniCycle Modularization Guide v2.0 to improve code structure and maintainability
- feat: Add .DS_Store files for web directory
- feat: Add comprehensive business plan for SparkinCreations with strategic overview and market strategy
- feat: Add restore script and update service worker for version 1.256
- feat: Refactor loadMiniCycle function and implement task repair and rendering logic
- feat: Add Cycle Loader module for managing miniCycle data with global function access
- Imuser fiverr review
- feat: Add Time Tracker Plugin for enhanced task time management
- feat: Add global utilities module and console capture functionality
- feat: Add restore script and update service worker for version 1.281
- feat: Implement device detection module with automatic version routing and compatibility checks
- Add robots.txt and sitemap.xml for improved SEO and crawling instructions
- feat: Add reusable confirmation modal and notifications guide with error handling
- feat: Integrate notifications module and enhance modal functions with error handling
- Refactor code structure for improved readability and maintainability
- feat: Add comprehensive notifications module with educational tips and recurring task support
- fix: Update .DS_Store file in images directory
- fix: Update description in about modal for clarity and engagement
- feat: Add restore script and update service worker for version 1.279
- feat: Add restore script and update service worker for version 1.278
- fix: Adjust positioning of task view and footer for improved layout
- feat: Add restore script and update service worker for version 1.277
- Fix developer name casing and enhance accessibility for notification container
- Enhance accessibility and styling for navigation and footer elements
- Add alternative redirect for www.minicycleapp.com to product page
- Add Netlify configuration for domain redirects and security headers
- Fix domain redirect rules for minicycleapp.com and www.minicycleapp.com
- Add domain redirect for minicycleapp.com to product page
- Add Netlify redirects for homepage routing
- Initial miniCycle standalone app setup
- Initial commit


## [2.370] - 2026-08-06
- fix(boot): raise the Lite feature gate's floor to the es2020 build target
- chore(legacy): make the ratchet strictly one-way (fail below ceiling too)


## [2.369] - 2026-08-06
- chore(legacy): F-004 ratchet gate, loud stale-fallback, first tail migrations
- test: make AppState.update mocks stamp metadata like production


## [2.368] - 2026-08-06
- fix(state): per-call system-mutation option + once-per-episode quota notification
- build: gate on dynamic imports that survive the rewrite pass unrewritten
- fix(state): remove 26 dead lastModified stamps inside update() producers
- chore(release): bump package-lock.json alongside package.json in update-version.sh
- chore: sync package-lock.json version with package.json (2.367)


## [2.367] - 2026-08-05
- fix(task): remove duplicate completion pipeline from delegated click handler
- docs: staleness audit — sync architecture and start-here docs with v2.366 code
- chore(release): update version to 2.366
- fix(undo): strip stale cached _sig when relabeling snapshots on rename
- ci: auto-tag release commits merged to main without a tag
- docs: correct release script path in CLAUDE.md (runs from web/)


## [2.366] - 2026-08-05
- fix(undo): strip stale cached _sig when relabeling snapshots on rename
- ci: auto-tag release commits merged to main without a tag
- docs: correct release script path in CLAUDE.md (runs from web/)


## [2.365] - 2026-08-05
- fix(undo): relabel snapshots on cycle rename so history survives
- chore: sync package-lock.json version with package.json (2.364)


## [2.364] - 2026-08-05
- fix(undo): close Clear Completed two-snapshot leak; make the test see the wrapper
- docs: remove one-off release-notes draft
- content(product): add July 2026 to the What's New timeline
- docs: add user-facing release notes draft for v2.363 (pending review)


## [2.363] - 2026-08-05
- fix(complete): restore cycle-mode Complete button (v2.360 regression)


## [2.362] - 2026-08-05
- fix(undo): one snapshot per gesture — capture at gesture entry, never in the reset executor


## [2.361] - 2026-08-05
- refactor(state): one-door migration — task add, reset recurring removal, recurring toggle


## [2.360] - 2026-08-05
- fix(undo+ui): revive FIX #8 batch flag, system-mark daily fires, dead scan branch, escaping stragglers


## [2.359] - 2026-08-05
- fix(recurring+backup): sparse-month/leap-year scans, shared restore validation, real backup versions


## [2.358] - 2026-08-05
- chore(recurring): retire dead defaultRecurTime field; document known dual-instance import


## [2.357] - 2026-08-04
- fix(recurring): normalize imported settings, isolate watcher ticks, salvage escape edge


## [2.356] - 2026-08-04
- docs: mark optional schema fields as optional in DATA_SCHEMA_GUIDE
- fix(import): strict field validation; string-aware salvage; behavioral tests
- fix(update-flow): remove unreachable consent modal, honest auto-update UX
- fix(resilience): heal loop-guard, imported-id hardening, breaker scope
- docs: correct cycle-keying and import-sanitization claims
- chore(release): update version to 2.355
- fix(recurring): blocked spawns no longer consume occurrences; boot comment/signature cleanup
- chore(release): update version to 2.354
- refactor(undo): drop orphaned undoSizeBytes plumbing, cover settings objects in snapshot signature
- chore(release): update version to 2.353
- docs(recurring): correct stale 30s interval references to 15s
- chore(release): update version to 2.352
- fix(recurring): enforce untilDate in calculator, oversleep catch-up in watcher
- chore(release): update version to 2.351
- fix(migration): restore-path delete guard, truthful cycle stat, dead-code cleanup
- chore(release): update version to 2.350
- fix(sw): verify boot-critical precache against actual list, not stable paths
- chore(lint): zero-slack warning ratchet + var-aware innerHTML rule wording


## [2.355] - 2026-08-04
- fix(recurring): blocked spawns no longer consume occurrences; boot comment/signature cleanup


## [2.354] - 2026-08-04
- refactor(undo): drop orphaned undoSizeBytes plumbing, cover settings objects in snapshot signature


## [2.353] - 2026-08-04
- docs(recurring): correct stale 30s interval references to 15s


## [2.352] - 2026-08-04
- fix(recurring): enforce untilDate in calculator, oversleep catch-up in watcher


## [2.351] - 2026-08-04
- fix(migration): restore-path delete guard, truthful cycle stat, dead-code cleanup


## [2.350] - 2026-08-04
- fix(sw): verify boot-critical precache against actual list, not stable paths
- chore(lint): zero-slack warning ratchet + var-aware innerHTML rule wording
- fix(lint): keep duplicate-routine remap under the warning ratchet


## [2.349] - 2026-08-04
- fix(data-integrity): review-pass fixes across storage, migration, and task flows
- chore: sync package-lock.json version with package.json (2.348)
- chore(release): update version to 2.348
- refactor(statsPanel): review pass — DI DOM helpers in gestures, facade header
- refactor(statsPanel): split gestures + rewards into facade sub-modules (D-03)
- docs(incident): v2.346 boot-sw classic-script ESM breakage
- chore(release): update version to 2.347
- fix(build): boot-sw gets self-contained IIFE pass — classic script cannot import chunks
- chore(release): update version to 2.346
- test(boot-sw): 6-test suite for the extracted SW script
- refactor(html): extract SW registration to boot-sw.js (deferred external)
- fix(sw): precache mcycPayload module (missed in D-02, caught by test:sw)
- fix(labels): pointer variants use click-drag, not a nonexistent arrow
- feat(labels): device-variant wording — tap vs click adapts app-wide
- fix(share): Quick Actions invokes share flow directly, preserving user gesture
- feat(product): ground one effort claim in the test count (A-10)
- docs(privacy): name background images + auto backups in stored-data list (A-02)
- chore(release): update version to 2.345
- feat(share): sender chooses Routine Only vs Include Full History
- docs: sweep drift from v2.342-v2.344 (flush trio, mcyc spec, redirects authority, storage caps, docs URLs)


## [2.348] - 2026-08-03
- refactor(statsPanel): review pass — DI DOM helpers in gestures, facade header
- refactor(statsPanel): split gestures + rewards into facade sub-modules (D-03)
- docs(incident): v2.346 boot-sw classic-script ESM breakage


## [2.347] - 2026-08-03
- fix(build): boot-sw gets self-contained IIFE pass — classic script cannot import chunks


## [2.346] - 2026-08-03
- test(boot-sw): 6-test suite for the extracted SW script
- refactor(html): extract SW registration to boot-sw.js (deferred external)
- fix(sw): precache mcycPayload module (missed in D-02, caught by test:sw)
- fix(labels): pointer variants use click-drag, not a nonexistent arrow
- feat(labels): device-variant wording — tap vs click adapts app-wide
- fix(share): Quick Actions invokes share flow directly, preserving user gesture
- feat(product): ground one effort claim in the test count (A-10)
- docs(privacy): name background images + auto backups in stored-data list (A-02)


## [2.345] - 2026-08-03
- feat(share): sender chooses Routine Only vs Include Full History
- docs: sweep drift from v2.342-v2.344 (flush trio, mcyc spec, redirects authority, storage caps, docs URLs)
- docs: HOW_MINICYCLE_WORKS re-verified against v2.344 (flush trio, milestones, .mcyc, backups)
- fix(copy): backup card sells the automatic tiers (A-06b)
- docs(deploy): root toml comment — _redirects is the redirect authority
- fix(deploy): docs subdomain rules move to _redirects (toml redirects unprocessed)


## [2.344] - 2026-07-31
- feat(storage): activate docs 301 — subdomain DNS confirmed live
- feat(storage): docs move to own origin; boot sweeps orphaned docsify index


## [2.343] - 2026-07-30
- test(taskUI): real assertion in refresh test (meta guard)
- chore(lint): inline-script empty-catch gate + intent comments (D-01)
- refactor(export): single .mcyc payload builder for share/export/download (D-02)
- fix(boot): launch screen says Getting ready, not Connecting (D-06)
- fix(undo): byte cap counts UTF-16 bytes like storageUtils (C-27)


## [2.342] - 2026-07-29
- fix(ui): sticky stats title, drag-hint under coin, stronger storage-full copy
- feat(sw): update-ready nudge when reload cooldown suppresses refresh
- docs: public-surface drift checks in checklist and validate-docs
- chore(di): clear nowhere-deps, gate validate:di, add lint ratchet
- fix(copy): drift-review copy corrections (learn_more, manual, labels, stats)
- fix(state): immediate save returns result; routine size excludes undo cache
- fix(undo): iOS unload-flush trio, cache byte cap, wrapperActive off _deps
- fix(import): cleared-task round-trip fidelity + history details allowlist
- fix(privacy): share payload no longer includes history or cleared tasks
- test(achievements): cross-module integration — one game toast end-to-end
- fix: address CodeRabbit review on #16 — six fixes, three skips
- fix(tests): drop the strip option from createMockSanitizeInput entirely
- chore(release): update version to 2.341
- fix(achievements): one toast per game unlock — no generic stacking
- fix(a11y): help-window text + Add button now scale cleanly with Font Size
- test: Round 2 audit remediation — faithful sanitize mocks, real assertions


## [2.341] - 2026-07-28
- fix(achievements): one toast per game unlock — no generic stacking
- fix(a11y): help-window text + Add button now scale cleanly with Font Size
- test: Round 2 audit remediation — faithful sanitize mocks, real assertions

## [2.340] - 2026-07-28
- fix(docs): unlink gitignored DEVELOPER_PROFILE from sidebar; validate against tracked files so local matches CI
- chore(release): update version to 2.339
- test(suite): coverage-gap pass wave 15 — quickActions + reminders behavior
- test(suite): coverage-gap pass wave 14 — clearedTasks + backupReminder logic
- test(suite): assertion-quality pass wave 13 — factory reset + settingsManager
- test(suite): assertion-quality pass wave 12 — settingsUIManager + preferencesManager
- test(suite): assertion-quality pass wave 11 — modalManager + helpWindowManager
- fix(a11y): recurring button aria-pressed was "[object Object]" with a template
- test(suite): assertion-quality pass wave 10 — testingModal tests real code
- test(suite): assertion-quality pass wave 9 — accessibility tests real app code
- test(suite): assertion-quality pass wave 8 — statsPanel cache + stats math
- test(suite): assertion-quality pass wave 7 — recurring + task interactions
- test(suite): assertion-quality pass wave 6 — undoRedoManager stack moves
- test(suite): assertion-quality pass wave 5 — utility functions
- test(suite): assertion-quality pass wave 4 — menuManager/taskCompletion/achievements
- test(suite): assertion-quality pass wave 3 — boot suites test the module
- test(suite): assertion-quality pass wave 2 — data sanitizer/recovery/export
- test(suite): assertion-quality pass wave 1 — green-against-a-bug fixes
- test(suite): drive the meta-guard grandfather baseline to zero
- test(suite): remediate vacuous/fictional tests + add meta guards


## [2.339] - 2026-07-28
- test(suite): coverage-gap pass wave 15 — quickActions + reminders behavior
- test(suite): coverage-gap pass wave 14 — clearedTasks + backupReminder logic
- test(suite): assertion-quality pass wave 13 — factory reset + settingsManager
- test(suite): assertion-quality pass wave 12 — settingsUIManager + preferencesManager
- test(suite): assertion-quality pass wave 11 — modalManager + helpWindowManager
- fix(a11y): recurring button aria-pressed was "[object Object]" with a template
- test(suite): assertion-quality pass wave 10 — testingModal tests real code
- test(suite): assertion-quality pass wave 9 — accessibility tests real app code
- test(suite): assertion-quality pass wave 8 — statsPanel cache + stats math
- test(suite): assertion-quality pass wave 7 — recurring + task interactions
- test(suite): assertion-quality pass wave 6 — undoRedoManager stack moves
- test(suite): assertion-quality pass wave 5 — utility functions
- test(suite): assertion-quality pass wave 4 — menuManager/taskCompletion/achievements
- test(suite): assertion-quality pass wave 3 — boot suites test the module
- test(suite): assertion-quality pass wave 2 — data sanitizer/recovery/export
- test(suite): assertion-quality pass wave 1 — green-against-a-bug fixes
- test(suite): drive the meta-guard grandfather baseline to zero
- test(suite): remediate vacuous/fictional tests + add meta guards
- docs(changelog): trim the 2.338 entry to its actual change
- chore: sync package-lock version field to 2.338
- build(docs): publish curated docsify site to dist (filtered sidebar + GitHub link repointing)
- docs: document all validation gates (VALIDATION_GATES.md) and surface them in CLAUDE.md
- build(docs): add validate:docs gate for links, sidebar orphans, and CLAUDE.md routing
- docs: dissolve developer-guides/ into working-on-code, architecture, reference (Option B)
- chore(release): update version to 2.338
- fix(sw): precache storagePersistence.js (offline-boot drift guard)
- chore: sync package-lock version field to 2.337
- chore(release): update version to 2.337
- chore: sync package-lock version field to match package.json (2.336)
- docs(review): date the correction to the Dec 2025 code review (don't edit history silently)
- test(security): rewrite the XSS suite to assert real protection, not sanitizer theater
- fix(security): clean-sweep — stop escaping task text at input; correct stale doc claims
- docs(security): refresh SECURITY.md metadata + record the input-normalizer audit
- docs(changelog): add the 2.336 entry (multi-platform rebuild)
- chore(release): update version to 2.336
- chore(release): update version to 2.335
- fix(title): restore over-limit truncation warning + DOM sync (dead-code quirk)
- chore(release): update version to 2.334
- chore(lint): warn on template-literal → innerHTML writes (XSS regression aid)
- docs(security): mark the full-app vs Lite import divergence as intentional (bucket C)
- fix(security): route notification escaping through the complete resolver (bucket D)
- refactor(security): rename sanitizers to honest names (bucket B, split — low-risk half)
- fix(security): tell the truth about input normalizers + add the missing XSS sink test
- docs(nav): group developer guides by intent, fold modal guides into features, surface 22 orphaned docs
- docs: reorganize by reader intent — add start-here/ and incidents/, dissolve guides/ (Option A)


## [2.338] - 2026-07-28
- fix(sw): precache storagePersistence.js so the test:sw offline-boot drift guard passes (module was on the boot graph but missing from BOOT_CRITICAL since v2.328-era)


## [2.337] - 2026-07-28
- chore: sync package-lock version field to match package.json (2.336)
- docs(review): date the correction to the Dec 2025 code review (don't edit history silently)
- test(security): rewrite the XSS suite to assert real protection, not sanitizer theater
- fix(security): clean-sweep — stop escaping task text at input; correct stale doc claims
- docs(security): refresh SECURITY.md metadata + record the input-normalizer audit
- docs(changelog): add the 2.336 entry (multi-platform rebuild)


## [2.336] - 2026-07-27
- build(release): rebuild Chrome, Android, and iOS web payloads so every shell ships the input-sanitizer fixes (Android versionCode 12→13, iOS build 4→5)


## [2.335] - 2026-07-27
- fix(title): restore over-limit truncation warning + DOM sync (dead-code quirk)


## [2.334] - 2026-07-27
- chore(lint): warn on template-literal → innerHTML writes (XSS regression aid)
- docs(security): mark the full-app vs Lite import divergence as intentional (bucket C)
- fix(security): route notification escaping through the complete resolver (bucket D)
- refactor(security): rename sanitizers to honest names (bucket B, split — low-risk half)
- fix(security): tell the truth about input normalizers + add the missing XSS sink test
- docs(nav): group developer guides by intent, fold modal guides into features, surface 22 orphaned docs
- docs: reorganize by reader intent — add start-here/ and incidents/, dissolve guides/ (Option A)


## [2.333] - 2026-07-27
- refactor(legal): rename user-manual-styles.css to static-page-styles.css (shared by all 5 static pages)
- docs(plan): add docs reorg plan (step 5 struck — schema dedupe already landed in 9f2e10da)
- refactor(dashboard): aggregate tracking storage + replace carousel with grid
- fix(ui): make empty-state hint aware of input-bar state in both home and focus view
- fix(undo): arm undo system for Delete All / Uncheck All + drop false 'cannot be undone' warning
- build(tooling): exclude archive dirs case-insensitively (Archive/ARCHIVE) from dupe scan
- build(tooling): add check-duplicates.sh to catch iCloud conflict-copy files
- build(chrome): regenerate full extension at v2.332
- fix: bundle Task Order mini-game in chrome + mobile shell builds
- docs(schema): audit Schema 2.5 docs against code + consolidate duplicate
- docs: register storagePersistence in nav + module-enumeration docs
- docs: cover today's work across v2.328–2.332


## [2.332] - 2026-07-26
- feat(storage): request durable (persistent) origin storage


## [2.331] - 2026-07-26
- docs: drift-review v2 follow-through (§1.3 resolved note, §1.4 stat refresh)
- fix(migration): check force-mode backup result + cap migration backups
- fix(state): iOS unload-flush + quantified data-repaired notice
- docs: ADR-011 (conflict last-write-wins + notify) + mergeStates future-work item
- build(chrome): regenerate full extension at v2.330


## [2.330] - 2026-07-26
- docs: add drift-review v2 accuracy correction
- fix(state): notify subscribers + warn user on concurrent-modification discard


## [2.329] - 2026-07-25
- docs: add documentation drift review v2 (supersedes review-findings)
- fix(onboarding): crossfade the first-run use-case ticker (no blank flash)
- fix(routine): deleting the last routine opens the create dialog, not onboarding
- chore: remove stale iCloud-duplicate package json (v1.634 snapshot)
- build(chrome): regenerate full extension at v2.328


## [2.328] - 2026-07-24
- feat(onboarding): play welcome splash on create and sample first-run picks
- chore(release): update version to 2.327
- fix(onboarding): suppress redundant "Back in Home View" toast on first-run exit
- feat(onboarding): show Home View welcome on the sample first-run path
- chore: sync package-lock version to match package.json (2.326)


## [2.327] - 2026-07-24
- fix(onboarding): suppress redundant "Back in Home View" toast on first-run exit
- feat(onboarding): show Home View welcome on the sample first-run path
- chore: sync package-lock version to match package.json (2.326)
- chore(release): update version to 2.326
- product: add pre-flight checklists use-case chip
- chore(release): update version to 2.325
- ci: add error-level ESLint gate to Automated Tests workflow
- chore(release): update version to 2.324
- fix: address CodeRabbit review follow-ups from #9
- chore(release): update version to 2.323
- fix(undo): per-cycle IndexedDB write timers to prevent cross-cycle data loss
- fix(a11y): stop the mode selector from clipping text at larger font sizes
- a11y(fonts): move two readable sub-12px labels onto the --font-size-xs token
- feat(a11y): bump base font to 17px on phones + fix inline-override clobber
- fix(gestures): stop focus-view swipes from skipping a panel (double-navigate)
- fix(cache): serve root HTML no-cache instead of the 1-year catch-all
- chore(release): update version to 2.322
- fix(undo): stop Ctrl+Z / Ctrl+Y from firing undo/redo twice
- chore: sync package-lock.json version to 2.321
- chore(release): update version to 2.321


## [2.326] - 2026-07-23
- product: add pre-flight checklists use-case chip


## [2.325] - 2026-07-23
- ci: add error-level ESLint gate to Automated Tests workflow
- chore(release): update version to 2.324
- fix: address CodeRabbit review follow-ups from #9
- chore(release): update version to 2.323
- fix(undo): per-cycle IndexedDB write timers to prevent cross-cycle data loss
- fix(a11y): stop the mode selector from clipping text at larger font sizes
- a11y(fonts): move two readable sub-12px labels onto the --font-size-xs token
- feat(a11y): bump base font to 17px on phones + fix inline-override clobber
- fix(gestures): stop focus-view swipes from skipping a panel (double-navigate)
- fix(cache): serve root HTML no-cache instead of the 1-year catch-all
- chore(release): update version to 2.322
- fix(undo): stop Ctrl+Z / Ctrl+Y from firing undo/redo twice
- chore: sync package-lock.json version to 2.321


## [2.324] - 2026-07-23
- fix: address CodeRabbit review follow-ups from #9


## [2.323] - 2026-07-23
- fix(undo): per-cycle IndexedDB write timers to prevent cross-cycle data loss
- fix(a11y): stop the mode selector from clipping text at larger font sizes
- a11y(fonts): move two readable sub-12px labels onto the --font-size-xs token
- feat(a11y): bump base font to 17px on phones + fix inline-override clobber
- fix(gestures): stop focus-view swipes from skipping a panel (double-navigate)
- fix(cache): serve root HTML no-cache instead of the 1-year catch-all


## [2.322] - 2026-07-22
- fix(undo): stop Ctrl+Z / Ctrl+Y from firing undo/redo twice
- chore: sync package-lock.json version to 2.321
- chore(release): update version to 2.321
- chore(release): update version to 2.320
- chore(release): update version to 2.319
- chore(release): update version to 2.318
- chore(release): update version to 2.317
- chore(release): update version to 2.316
- chore(release): update version to 2.315
- feat(tests): offline messaging — SW serves 'tests require network' page/throw for /tests/ when offline, modal pre-check notification (new label), suite-page run guards
- chore(release): update version to 2.314
- fix(tests): self-healing test environment — version.js via _cb bypass (always-fresh map), busted HTML fetch, SW-vs-deployed mismatch banner on the suite page
- chore(release): update version to 2.313
- fix(tests): dist-compatible test suite — query-forwarding shims (per-buster fresh instances), version.js/map in suite page, map-aware source fetches, import-based export checks, skip-on-bundled for structural greps
- ios: stamp v2.312 build 2 for first archive
- ios: full docs suite — architecture, build/run guide, App Store checklist, changelog
- ios: apply Xcode recommended settings, move dev team to project level
- ios: set Xcode development team for code signing
- chore(release): update version to 2.312
- refactor(sw): reorganize into 8 labeled sections w/ routing map + two-worlds header; delete dead LAZY list; lite ?v= exemption (was permanently network-first); fix precache drift (uxRatings, focusTaskPanel, panelCarousel, focus-task-panel.css)


## [2.315] - 2026-07-21
- feat(tests): offline messaging — SW serves 'tests require network' page/throw for /tests/ when offline, modal pre-check notification (new label), suite-page run guards


## [2.314] - 2026-07-21
- fix(tests): self-healing test environment — version.js via _cb bypass (always-fresh map), busted HTML fetch, SW-vs-deployed mismatch banner on the suite page


## [2.313] - 2026-07-21
- fix(tests): dist-compatible test suite — query-forwarding shims (per-buster fresh instances), version.js/map in suite page, map-aware source fetches, import-based export checks, skip-on-bundled for structural greps
- ios: stamp v2.312 build 2 for first archive
- ios: full docs suite — architecture, build/run guide, App Store checklist, changelog
- ios: apply Xcode recommended settings, move dev team to project level
- ios: set Xcode development team for code signing


## [2.312] - 2026-07-21
- refactor(sw): reorganize into 8 labeled sections w/ routing map + two-worlds header; delete dead LAZY list; lite ?v= exemption (was permanently network-first); fix precache drift (uxRatings, focusTaskPanel, panelCarousel, focus-task-panel.css)


## [2.311] - 2026-07-21
- refactor(constants): execute magic-number audit — BREAKPOINTS, 6 new UI_TIMEOUTS, milestone dedup, game constants; delete 31 dead if/else shells; no-empty lint gate + SW in lint scope


## [2.310] - 2026-07-20
- docs: second sweep — incident marked resolved (entry hashing shipped), FIX_3 guard update, focus-view dot-nav note, source ?v= rationale for contributors
- docs: post-pipeline docs pass — rewrite BUILD_PROCESS, current-state callouts (SW/PWA/version-guide/deployment), Baseline #3, Lighthouse 2026 results; archive 10 completed/superseded plans


## [2.309] - 2026-07-20
- fix(nav): focus-view Task/Routine/Stats labels navigate to their own panel — dot clicks were toggling to whatever was next


## [2.308] - 2026-07-19
- fix(sw): skip controllerchange reload on first install — one boot for new visitors, kills the Lighthouse mid-trace reload CLS artifact


## [2.307] - 2026-07-19
- fix(perf): metric-matched Poppins fallback (size-adjust overrides) — font swap can no longer shift layout


## [2.306] - 2026-07-19
- fix(perf): preload dominant Poppins weights — kills the font-swap CLS regression from early first paint


## [2.305] - 2026-07-19
- perf(build): inline fonts.css too — zero render-blocking stylesheets in dist


## [2.304] - 2026-07-19
- perf(build): inline critical.css into dist HTML — removes the render-blocking fetch gating LCP


## [2.303] - 2026-07-19
- perf(assets): quantize+resize logos (69KB→6KB splash icon), recompress choice-screen bg, delete 20 unreferenced images (~750KB)
- docs(build): record deploy-config discovery + v2.302 as first verified bundled deploy


## [2.302] - 2026-07-19
- fix(deploy): root netlify.toml — pin base/command/publish so the dist build actually runs on Netlify


## [2.301] - 2026-07-19
- feat(build): CSS bundle + /build/* immutable headers; plan doc as-built notes
- feat(build): full entry hashing + module map + stable-path shims — content identity for all app code


## [2.300] - 2026-07-19
- fix(sw): prefer current caches for all script/style — close stale version.js/miniCycle-main.js broad-match gap
- fix(boot): retire vestigial v1327 SW-migration block (every-load cache sweep fought SW kept-fallback pair) + CSP hash sync


## [2.299] - 2026-07-18
- polish(onboarding): use-case line — ticker reveal (slide up through clipped window) + size hierarchy vs tagline
- feat(onboarding): rotating use-case line on choice screen (preflight / nurse rounds / inspections …)


## [2.298] - 2026-07-17
- feat(recovery): error-screen data backup + crash report; restore-from-backup on choice screen (sessionStorage handoff)


## [2.297] - 2026-07-17
- fix(undo): rollback path was fully dead (AppState.set never existed) — restore via update() + repaint on failure
- docs: integrate ADRs + HOW_MINICYCLE_WORKS + incident/bug reports; ADR-010 deploy-time bundling; cross-link incident to pipeline plan
- docs: document esbuild build process + push=deploy rule; fix stale no-build claims


## [2.296] - 2026-07-14
- feat(testing): boot timing gains network/cache accounting + precache completeness (remote warm-run diagnosis)


## [2.295] - 2026-07-14
- polish(testing): boot timing stamp adds capture date/time
- polish(testing): boot timing header stamps app version + cache (trace attribution)
- docs: build pipeline Phase 3 shipped — prod verification + stale-client upgrade results


## [2.294] - 2026-07-14
- deploy: publish bundled dist (branch preview for build pipeline)
- docs+headers: Phase 1 as-built notes; immutable cache rule for hashed chunks (inert until dist flip)
- feat(build): esbuild release pipeline — stable-path entries + hashed chunks, runtime-import rewriter, generated SW precache
- docs: build pipeline Phase 0 baseline captured (prod v2.293) + marks-not-harness measurement rule


## [2.293] - 2026-07-13
- polish(onboarding): choice screen — brand header top-anchored, buttons vertically centered
- fix(onboarding): keep choice screen until a choice is made — non-chooser reload no longer falls through to focus mode


## [2.292] - 2026-07-12
- feat(onboarding): first-run choice-screen finalization — perception metrics, first-step hint, firstRun labels, routing tests
- fix(onboarding): create/sample choices mark onboardingCompleted — stop Home View tour reappearing on refresh
- harden(boot): forward args in invoke-style appInit/migration DI wrappers (kills the arg-swallow bug class)
- feat(onboarding): route first-run choice — create→Home creation modal, sample→picker, learn→focus flow
- polish(onboarding): soft scrim behind choice-screen text for legibility over light photo
- copy(onboarding): choice-screen tagline contrasts against one-and-done to-dos
- copy(onboarding): plainer choice-screen tagline — states the reset differentiator directly
- polish(onboarding): choice screen — real percent-driven progress bar (was timed creep) + wait-gated Lite link
- feat(onboarding): wait-gated Lite link on choice screen — CSS-timed reveal (>10s boot), data-app-loaded suppression gate
- polish(onboarding): choice screen — logo lifted, miniCycle wordmark + descriptor, low-key bottom-right boot status
- polish(onboarding): choice buttons — solid white with brand-blue text, tap inverts to blue
- polish(onboarding): declutter choice screen — one-line tagline, tip demoted to bottom strip
- fix(onboarding): choice screen — tip pill joins flex column (overlap on short viewports)
- feat(onboarding): first-run choice screen shell — three choices, deferred splash dismiss, tips kept, z-leak fix
- docs: choice screen — per-choice landing table + splash visual-kit reuse
- docs: choice screen revised to three buttons (create / sample picker / opt-in onboarding)
- docs: first-run choice screen plan (two buttons, perceived-wait metrics, lite reroute rework)
- docs: record v2.291 old-Android per-module baseline + facade-parse insight


## [2.291] - 2026-07-12
- polish(testing): boot timing output — aligned columns, phase bars, module table


## [2.290] - 2026-07-12
- feat(boot): per-module timing marks + ranked module list in Boot Timing view
- docs: fold revised feedback review into plans (per-module timing task, SW-guard cleanup payoff, corrected defer list)
- docs: add r/website feedback todo + build pipeline plan (supersedes minification plan)


## [2.288] - 2026-07-11
- docs: phase 3 complete — swipe-to-skip in guides and manual
- test(focusTaskPanel): cover swipe gestures and completion metric
- feat(focus-task): phase 3 polish — vertical swipe-to-skip, themed card content, usage metric


## [2.287] - 2026-07-11
- fix(errors): ignore benign ResizeObserver noise + associate bg-image upload label


## [2.286] - 2026-07-11
- docs(manual): add Home vs Focus View and Task card to in-app user manual
- docs: document focus task view + add Home vs Focus View to user manual
- docs(future-work): update focus task view plan status to shipped-ready
- docs(future-work): record returning-user restore fix
- fix(focus-task): wire ensureModuleLoaded before module inits so restored focus sessions load the Task panel
- docs(future-work): mark focus task view phase 2 complete
- test(panels): directional-class coverage + fixture aria-controls parity
- feat(focus-task): wire Task panel into focus view with themed pills (plan phase 2)
- docs(future-work): mark focus task view phase 1 complete
- test(focusTaskPanel): add suite and register in harness
- feat(focus-task): add one-task-at-a-time panel module (plan phase 1)
- docs(future-work): mark focus task view phase 0 complete
- test(panelCarousel): add carousel suite and register in harness
- refactor(panels): generalize task/stats switcher into indexed panel carousel
- docs(future-work): spec mode-honoring behavior for focus task panel (D5)
- docs(future-work): gate Task panel behind onboarding completion (D8)
- docs(future-work): pull tab-label theming into phase 2 via attr() bridge
- docs(future-work): lock focus task view name (Task) and prev/next decision
- docs(future-work): plan for focus-view one-task-at-a-time panel


## [2.285] - 2026-07-09
- docs(future-work): mark boot audit M3 fixed
- fix(menu): stop main-menu document listener leak + focus steal (audit M3)
- fix(onboarding): stop base .cycle-demo text rule clobbering per-element font sizes
- docs(future-work): mark boot audit M2 fixed
- fix(themes): sweep lens labels into boot-injected modals (audit M2)
- docs(future-work): add fix designs for remaining boot audit items


## [2.284] - 2026-07-08
- docs(future-work): mark boot audit retry-machinery findings fixed
- fix(boot): make retry teardown actually work — shared registries + generation guard
- docs(future-work): add July 2026 boot pipeline audit
- test(harness): register uxRatings module and align its results format
- fix(boot): first-time shimmer dismissal used nonexistent DOM_SELECTORS key
- fix(di): repair seven silent-undefined dep wirings found in boot audit


## [2.283] - 2026-07-08
- fix(sw): serve CSS fresh from network when current caches miss, not from kept old caches


## [2.282] - 2026-07-08
- docs(features): document UX ratings and add feedback modal to feature list
- feat(feedback): add optional star rating with quick tags to feedback modal
- refactor: improve _restoreActiveTaskOptions guard - use === true and extract _clearRestoreFlag helper
- fix: gate _restoreActiveTaskOptions on shouldRestoreActiveTaskOptions flag
- Initial plan


## [2.281] - 2026-07-08
- chore(dev): use autoPort in launch.json so worktree previews avoid port clashes
- fix(dark-mode): remap --theme-text-on-surface to light in classic dark mode; pin static-light surfaces to static dark text


## [2.280] - 2026-07-07
- chore(dev): add port-8081 preview launch config for cache-free verification
- fix(dark-mode): make auto-uncheck banner legible in dark mode
- fix(daily-reset): enabling auto-uncheck no longer resets tasks immediately
- docs(future-work): add July 2026 god-module audit to large module splits plan


## [2.279] - 2026-07-06
- feat(product-page): add June 2026 highlights to What's New timeline


## [2.278] - 2026-07-06
- feat(recurring): native time picker replaces hour/minute/24h inputs (hourly minute unchanged)
- fix(a11y): skip link now moves focus to main + Tab trap for main menu


## [2.277] - 2026-07-03
- feat(task-view): self-home docks (card, quick actions, status bubble) + docked-follower reload fix


## [2.276] - 2026-07-02
- fix(completed-dropdown): filter completed tasks in the dropdown on search too (was #taskList-only)


## [2.275] - 2026-07-02
- fix(completed-dropdown): reconcile dropdown on Uncheck All + Delete All (were left showing stale/deleted tasks)
- fix(completed-dropdown): source organize() from AppState task.completed, not the DOM checkbox


## [2.274] - 2026-07-01
- fix(factory-reset): timeout-guard IndexedDB deletes so a repeat reset can't hang before re-init
- fix(ui): expose startGuidedTour on ui api so menu Reset Tours → Start Tour works
- docs(di-plans): mark CORE_DEPS injection (Step 1b) complete — all of Step 1 done
- fix(di): inject depMappings-sourced CORE_DEPS in strict mode (ENFORCE Step 1b)
- docs(di-plans): mark optionalDeps injection (Step 1a) complete in ENFORCE plan
- fix(di): inject optionalDeps in dep build so they survive ENFORCE_REQUIRES
- fix(di): declare 10 used-but-undeclared deps in manifests (optionalDeps)
- tooling: add validate-di-deps static checker (npm run validate:di)
- docs(di-plans): correct stale refs, flag optionalDeps + provideInstance gaps
- fix(build): harden android www rebuild — retry rmrf on ENOTEMPTY + skip version bump/cap-sync when payload build fails


## [2.273] - 2026-06-29
- docs: archive completed error-handling/recurring plans, split out remaining work, add ERROR_RECOVERY guide
- docs(recurring-audit): mark all P1+P2 resolved, P3 deferred
- docs(error-handling): mark Phases 1-2 implemented, note sync-recovery adaptations
- feat(error-handling): salvage corrupted localStorage data before falling back to a reset
- feat(error-handling): track optional-module load failures and surface a one-time degraded-mode notice
- fix(routineSwitcher): track selected routine in a field, not the DOM .selected class (stops delete/rename/etc. targeting the wrong routine after a re-render)
- docs(testing): note runner must stay foregrounded (backgrounded tabs throttle rAF/timers → spurious timeouts)


## [2.267] - 2026-06-28
- fix(testing): drop dead IndexedDB result-store in runner that hung completion before TEST_RESULTS (modal never closed)


## [2.266] - 2026-06-28
- docs(testing): document hermetic separate-origin test runner; remove stale protection-stack docs
- refactor(testing): remove now-dead test-data protection stack (hermetic, phase B)
- feat(testing): serve in-app test runner from a separate origin (hermetic, phase A)
- fix(testing): gate teardown on post-restore cleanup handshake instead of fixed timer


## [2.265] - 2026-06-28
- refactor(render): project completed dropdown from state in renderTasks (render-path unification)


## [2.264] - 2026-06-28
- fix(routine): repair non-boolean deleteWhenComplete mode value on load (review §2.4)
- refactor(clear): extract buildClearedRecord + _buildClearedEntry helpers (review §2.3)
- refactor(recurring): extract shared recreateDueTasks + buildRecurringInstance (review §2.1/§2.2)


## [2.263] - 2026-06-28
- fix(clear): drive To-Do Clear Completed from state, not DOM checkbox (review §1.1)
- fix(undo): keep recurring-watcher recreations out of undo history (review §1.2)
- chore: gitignore chrome/full-*.zip build artifacts
- docs: add Schema 2.5 reference + architecture review findings
- test(di): add provider-name collision guard to diWiring (baseline known dupes)
- test: make Stress memory + ModalRegistry lookup tests robust in production env


## [2.262] - 2026-06-26
- fix: harden in-browser test data protection (parent save suppression + slow-boot recovery)


## [2.261] - 2026-06-26
- fix: dedupe completed-task DOM nodes duplicated after full re-render
- test(e2e): expand journey runner to five real-app user journeys
- docs: fix pre-existing rot — run-browser-tests .js->.cjs + ghost npm scripts
- docs: sync test/CI docs with journey gate, 0-test-fail, Lighthouse gating
- docs(icons): rewrite SVG_ICON_SYSTEM, archive v1
- fix(ci): drop Lighthouse PWA audits removed in LH12
- test: add E2E journey suite, fix 0-test pass-through, honest Lighthouse gating
- chore(lite): bump Lite version 2.091 → 2.092


## [2.260] - 2026-06-24
- feat(icons): complete the Font Awesome → inline-SVG migration (add last 8 icons)
- ci: migrate the Performance/Lighthouse workflow to the repo root (and delete inert copies)
- test(ui): guard undo/redo completed-dropdown reconciliation
- ci: bump checkout + setup-node to v5 (clears the Node 20 deprecation warning)
- fix(lite): drop Cloudflare Font Awesome CDN so all editions match the privacy policy
- test(ci): serve the layout/sw test fixtures from a Node server, not spawned python3
- test(ci): finish wiring headerLayoutManager into the suite so the drift guard passes
- chore(chrome): add full-2.259.zip for the Chrome Web Store
- docs(android): add Play Store release checklist; move Android docs to android/docs/
- ci: run the layout overlap + service-worker offline guards on every push
- docs: fix remaining stale run-browser-tests.js references (renamed to .cjs)
- docs(testing): fix stale runner command (run-browser-tests.cjs via npm test)
- docs: document the layout/SW regression tests and the measured-chrome layout system


## [2.259] - 2026-06-24
- feat(css): tighten mobile layout to give the task list more room
- fix(css): keep the header logo clear of the status bar
- chore: add full-2.258.zip to the chrome directory
- chore: remove outdated Chrome zip files


## [2.257] - 2026-06-23
- fix(layout): make header measurement resilient so --header-total-height always publishes


## [2.256] - 2026-06-23
- fix(sw): precache the drifted stylesheets so offline doesn't flash unstyled


## [2.255] - 2026-06-23
- fix(sw): precache the drifted boot-graph modules so offline boot stops dying
- docs(sw): correct the network-first strategy comments to match the circuit-breaker behavior


## [2.254] - 2026-06-23
- fix(sw): serve app code network-first (not stale-while-revalidate), guarded by a circuit breaker


## [2.252] - 2026-06-23
- fix(layout): band-centre #task-view so the help window clears the nav dots


## [2.251] - 2026-06-23
- feat(layout): keep the stats panel clear of the nav dots (and header)
- feat(release): add --android-run to build + install the debug APK on a device


## [2.250] - 2026-06-23
- feat(lite): guard lite-version navigation in the packaged Chrome extension + rebuild chrome/full
- feat(layout): measure header height so the routine title always clears the mode selector
- feat(android): make the hardware back button close layers in priority order
- refactor: route all lite-version navigation through one guarded helper
- fix(android): don't route to the unbundled lite version in the native build
- docs(stale-cache): add copy-paste console recovery snippet + cross-ref
- docs: document v2.249 build-version truth/self-heal + drag-customize interrupted-drag teardown
- feat(android): use miniCycle blue logo for launcher icon


## [2.249] - 2026-06-23
- fix(version): detect stale build (not just version.js) so the app self-heals and reports the truth
- fix(boot): skip service-worker + test-recovery waits on native (Capacitor)


## [2.248] - 2026-06-23
- fix(taskViewLayout): clear stuck drag chrome when iOS interrupts a drag
- chore(web): add SessionStart hook to install deps for web sessions
- feat(android): native bridges + update-version.sh --android flag
- feat(android): scaffold Capacitor Android app generated from web/
- fix(pdf): update output path for generated PDF to be relative


## [2.244] - 2026-06-17
- test: flesh out 26 load-only stub suites with behavioral tests (~+450 tests)
- test(harness): register 3 orphaned suites + drift guard; fix notificationDialogHost async assertions
- docs(security): document 3-file CSP sync + update-version.sh automation
- chore(tooling): update-version.sh syncs CSP hashes across netlify.toml, .htaccess, nginx
- fix(csp): reconcile .htaccess + nginx script-src hashes with canonical set
- fix(boot): clear loader-tip interval once app loads (timer leak); resync CSP hash + chrome ext
- chore(release): update version to 2.243
- feat(chrome-ext): open full extension in side panel; rename to "miniCycle: Routine Checklist Manager"
- feat(product): add Chrome extension links + collapsible What's New timeline
- chore(promo): add new promotional images for in-app store
- chore(tooling): add capture-store-screenshots.cjs + npm run capture:screenshots
- chore(promo): add 5 in-app store screenshots (main, stats, themes, fitness, dark) at 1280x800
- chore(chrome): reword extension description — 'Stay consistent' instead of 'Build streaks' (theme-specific vocab)
- fix(chrome): rename bundled sample-routines manifest.json -> index.json (Web Store rejects >1 manifest)
- chore(chrome): repackage extension as full-2.242.zip (matches live version); drop misnamed 2.241 zip + iCloud dup
- docs(chrome): add full extension build & web-vs-extension differences guide
- fix(chrome): bundle legal pages into extension so links stay in-app (was bouncing users to minicycle.app)


## [2.242] - 2026-06-15
- Implement code changes to enhance functionality and improve performance
- chore(promo): add Chrome Web Store screenshot (1280x800) + small promo tile (440x280)
- docs(legal): broaden security policy scope to web/PWA/extension/lite + MV3 CSP + Web3Forms note
- docs(legal): broaden Terms 'Service' definition to cover web/PWA/extension/lite versions
- docs(legal): privacy policy covers all versions (web/extension/lite) + Web3Forms feedback disclosure
- fix(chrome): focus existing launcher tab via storage.session instead of broken tabs.query url filter
- fix(chrome): correct .cjs self-references + rebuild clean zip (drop iCloud cruft dirs)
- docs(css): document the two-tier CSS loading strategy + async main.css race fix
- chore(chrome): add packaged extension zip for v2.241


## [2.241] - 2026-06-15
- fix(boot): apply async main.css when already cached — fixes intermittent unstyled render on refresh


## [2.240] - 2026-06-15
- fix(boot): wire module deps in the sequential init stage (fixes eager-capture of getter deps)
- fix(quick-actions): live-refresh recently/frequently used without a manual refresh
- docs(architecture): document quick actions + usage tracking
- feat(quick-actions): track action usage uniformly via a delegated listener
- feat(task-options): double-tap an option to apply it + discoverability hint
- docs(perf): add central action-dispatch / uniform usage-tracking plan
- docs(perf): add minification (deploy-time) plan
- docs(perf): roadmap verification passes — re-tier candidates, steer toward minification
- docs(perf): mark recurring panel deferral done + verified
- docs(perf): add boot performance roadmap (next targets + structural levers)


## [2.239] - 2026-06-14
- feat(boot): defer recurring panel UI to first open (lazy-load ~3.6k lines off boot)
- feat(promo): add chrome store promotional images
- docs(perf): add recurring panel deferral plan


## [2.238] - 2026-06-14
- feat(boot): parallel phase imports + pre-boot version gate + per-phase timing
- feat(promo): add promotional image for enhanced user engagement
- Fix 3 hardening: unregister stale SW in self-heal so wedged machines auto-recover
- feat(settings): add git commands to settings for version management
- chrome-ext: remove obsolete full-2.235.zip (superseded by 2.236)
- chrome-ext: skip IndexedDB probe on extension origin; rebuild full bundle (2.236)
- Fix 3: serve current-version cache for versioned imports; auto-heal stale SW
- feat(chrome): add full-version MV3 extension zip file


## [2.235] - 2026-06-08
- feat(chrome): generate full-version MV3 extension from web/ via build script
- perf(boot): defer non-critical modules, load on-demand via ensureModuleLoaded


## [2.234] - 2026-06-08
- feat(product-page): restructure secondary links for improved layout and responsiveness
- feat(product-page): add Chrome Web Store badge and link for Lite version
- fix(boot): guard AppState Proxy in theme/recurring reads + null on teardown
- feat(product-page): add May 2026 highlights to What's New timeline
- chore(scripts): commit release bump before tag and push branch on --push
- chore(release): update version to 2.232


## [2.232] - 2026-06-03
- fix(sw): serve fresh module on current-cache miss to avoid stale imports
- fix(boot): prevent white-screen on boot retry from torn-down AppState
- chore(release): update version to 2.231 and reflect changes across documentation and files
- fix(labels): correct spelling in firstRunWelcome message


## [2.231] - 2026-05-18
- chore(release): update version to 2.230 and reflect changes across documentation and files


## [2.230] - 2026-05-18
- feat(notifications): enhance action button handling and styling
- chore(lite): bump lite version
- fix(lite): shorter, properly-centered task pills on mobile
- chore(lite): bump lite version to 2.09
- fix(lite): mobile polish — pill centering, focus-mode slide-out, tighter widths/heights


## [2.229] - 2026-05-17
- Improve small-screen mobile UX: banner padding, modal scroll, proportional sizing
- Add chrome promotional image
- Add new assets and styles for miniCycle Lite polish


## [2.227] - 2026-05-10
- fix: update homepage URL in manifest.json
- Add miniCycle Lite static fallback version and related styles/scripts
- chore: update app version to 2.226 across all relevant files and documentation


## [2.225] - 2026-05-06
- chore: update version to 2.224 across all relevant files and documentation


## [2.224] - 2026-05-04
- chore: update version to 2.223 across all relevant files and documentation


## [2.223] - 2026-05-04
- Add first-run routine and welcome banner styles
- feat: update label strings from "Focus Mode" to "Focus View" for consistency and clarity


## [2.222] - 2026-05-03
- feat: enhance guided tour functionality with step filtering and CSS adjustments


## [2.221] - 2026-05-03
- fix: remove priorityColor field from tasks and correct createdAt timestamp
- feat: add manual cycle mode constant and update related dependencies


## [2.220] - 2026-05-03
- feat: update app version to 2.219 and reflect changes across documentation and files


## [2.219] - 2026-05-02
- feat: update app version to 2.218 and reflect changes across documentation and files


## [2.218] - 2026-05-02
- feat: update app version to 2.217 and reflect changes across documentation and files


## [2.217] - 2026-05-02
- Add new images and study routines for calculus and cleaning tasks
- feat: update app version to 2.216 and reflect changes across documentation and files


## [2.216] - 2026-05-01
- chore: update version to 2.215 and reflect changes across documentation and files


## [2.215] - 2026-05-01
- Add minicycle_6_cycle image to product assets feat(focus-mode): redesign exit + action button, integrate vocab themes
- chore: update version to 2.214 and reflect changes across documentation and files


## [2.214] - 2026-04-30
- Add tests for menu section icons, mode radio group, and theme manager
- fix: update terms of service for clarity and consistency in branding


## [2.213] - 2026-04-29
- chore: update app version to 2.212 and reflect changes across documentation and files


## [2.212] - 2026-04-28
- fix: update privacy policy version and enhance clarity on data handling practices


## [2.211] - 2026-04-28
- fix: enhance privacy statements in learn more and product pages


## [2.210] - 2026-04-28
- chore: update app version to 2.209 and adjust related assets


## [2.209] - 2026-04-28
- fix: correct spacing in AM/PM formatting for time display tests
- chore: update version to v2.208 and reflect changes across documentation and files


## [2.208] - 2026-04-27
- chore: close DI gaps, centralize timing constants, polish CSS
- feat: add Daily Reset Manager for per-routine auto-uncheck functionality


## [2.207] - 2026-04-24
- chore: update version to v2.205 and reflect changes across documentation and files


## [2.206] - 2026-04-24

- feat: add per-routine "Auto-uncheck Daily" — soft daily reset that unchecks all tasks at a configurable local time (default midnight) without triggering a cycle completion
- New menu toggle under "Uncheck All" with inline time button + native time picker modal
- Always-visible status banner above the task list when enabled (also a tap-to-edit shortcut)
- Catch-up: fires on next app open or visibility change if the trigger time passed while the app was closed
- Per-routine notification: silent at fire time; shows "Tasks were auto-unchecked at HH:MM" the next time the user views the affected routine
- New module `modules/task/dailyResetManager.js` (DI-pure, self-contained 60s tick + visibility-change catch-up + AppState subscription for per-cycle UI sync)
- `.mcyc` import/export round-trip preserves the user's intent (enabled/hour/minute) and resets transient runtime fields (lastResetDate, pendingNotification) on import
- 16 new label keys in defaultLabels.js (menu/banner/notify/modal categories)
- 19 tests covering helpers, fire/idempotency logic, view-time notification, user actions, and defensive paths

## [2.205] - 2026-04-21
- feat: add export button for mobile preferences modal and archive routine reset checklist PDF
- updated testimonals


## [2.204] - 2026-04-20
- chore: update version to v2.303


## [2.203] - 2026-04-20
- chore: updated screenshots and phone mock-ups
- feat(product-page): rework with personal story, new header, and testimonials


## [2.202] - 2026-04-19
- fix: make notifications fully interactive while modals are open
- modules/utils/notifications.js: switch drag from mouse+touch events to pointer events with setPointerCapture. Fixes drag freezing when cursor moves over the modal backdrop (inert area), since browsers suppress mouse events over inert content. Pointer capture routes all gesture events to the container regardless of hit target.


## [2.201] - 2026-04-19
-  make notifications interactive while modals are open Add NotificationDialogHost module that re-parents #notification-container into the topmost open <dialog> on showModal() and moves it back on close. Native showModal() applies inertness to everything outside the dialog's DOM subtree, which made notifications visible (via popover top layer) but unclickable, undraggable, and unscrollable while any modal was open. Fix notifications.js removal observer that mistook reparenting for teardown — it ran full cleanup (removing the drag listener) whenever the container's parent received a childList removal mutation, including when appendChild moved the container to a new parent. Now observes the document root, defers the teardown check via queueMicrotask, and only cleans up if the container is truly disconnected from the document. - modules/ui/notificationDialogHost.js: new DI module, MutationObserver   + close event + childList removal tracking, stack-based reparenting   for nested modals, cached container reference so orphaned-inside-   detached-dialog edge case recovers cleanly - modules/boot/moduleManifests.js: register in Phase 2 after notifications   and modalManager - modules/utils/notifications.js: fix removal observer to distinguish   reparent from teardown - modules/ui/modalUtils.js: clarify isClickOnNotification is now a   defensive fallback; NotificationDialogHost is the primary path - tests/notificationDialogHost.tests.js: 14 tests (init, single modal,   nested modals, close+remove edge case, destroy) Verified: drag works before, during, and after modal cycles (tested 7 consecutive open/close cycles); nested ephemeral confirmation dialogs follow the topmost; close+remove pattern handled; position preserved.


## [2.198] - 2026-04-19
- feat: Implement features carousel with infinite loop and auto-advance functionality
- style: Update color variables in footer and quick presets for consistency


## [2.197] - 2026-04-13
- feat: Enhance changelog section with timeline and toggle functionality


## [2.191] - 2026-04-06
- feat: Integrate completed tasks dropdown functionality
- feat: update software version to 2.190 in product page and enhance version updater script
- feat: refactor routine switcher modal and improve accessibility; streamline undo/redo handling and enhance animations


## [2.190] - 2026-04-06
- feat: remove sticky positioning from routine search input for improved layout


## [2.189] - 2026-04-06
- feat: implement double-tap/click selection for routines and adjust selection delay; enhance sticky position for search input


## [2.188] - 2026-04-06
- feat: enhance modal touch handling and improve CSS overflow properties


## [2.187] - 2026-04-06
- feat: update app version to 2.186 and adjust related files


## [2.186] - 2026-04-06
- feat: enhance routine selection with double-click handling and improve modal styles
- feat: update app version to 2.185 and adjust related files


## [2.185] - 2026-04-06
- Refactor code structure for improved readability and maintainability
- feat: update app version to 2.184 and adjust related files


## [2.184] - 2026-04-05
- Add SVG Animation Overlay Guide and related assets
- feat: center align hero call-to-action buttons for improved layout
- feat: update hero mockup dimensions and positioning for better layout


## [2.183] - 2026-04-05
- feat: adjust hero mockup and phone positioning for improved layout


## [2.182] - 2026-04-05
- Add new product images and realistic cleaning routine example


## [2.181] - 2026-04-05
- chore: update app version to 2.180 and modify related files


## [2.180] - 2026-04-04
- feat: enhance task editing with auto-resizing textarea and improved styles


## [2.179] - 2026-04-04
- feat: add Nurse Example checklist with task priority and completion tracking
- feat: enhance .mcyc file format and export functionality with priority color support


## [2.178] - 2026-04-03
- chore: update app version to 2.177 and modify related files


## [2.177] - 2026-04-03
- chore: update app version to 2.176 and modify related files


## [2.176] - 2026-04-03
- feat: normalize event data format for click tracking in dashboard and handler
- feat: enhance click tracking with daily breakdown and recent clicks display
- chore: update app version to 2.175 and modify related files


## [2.175] - 2026-04-03
- feat: add initial dashboard HTML structure and styling


## [2.174] - 2026-04-03
- chore: update app version to 2.173 and modify related files


## [2.173] - 2026-04-03
- chore: update app version to 2.172 across all relevant files


## [2.171] - 2026-04-03
- Add daily routine screenshot for Version 2-145


## [2.170] - 2026-04-02
- feat: update product page carousel and changelog functionality


## [2.169] - 2026-04-01
- chore: update version to 2.168 across all relevant files and changelog


## [2.168] - 2026-03-31
- feat: implement animated dialog close utility and enhance modal close animations


## [2.167] - 2026-03-31
- chore: fix license field to reference proprietary LICENSE file
- chore: add root .gitignore for OS files
- chore: remove .DS_Store from git tracking
- chore: add miniCycle Review PDF to the archive
- chore: enhance test output for skipped modules with detailed reasons


## [2.166] - 2026-03-30
- chore: update version to 2.165 and adjust related files


## [2.165] - 2026-03-30
- chore: update version to 2.164 and adjust related files


## [2.164] - 2026-03-30
- chore: update version to 2.163 and adjust related files


## [2.163] - 2026-03-30
- chore: update version to 2.162 and adjust related files


## [2.162] - 2026-03-30
- chore: update version to 2.161 and adjust related files


## [2.161] - 2026-03-30
- chore: update version to 2.160 and adjust related files


## [2.160] - 2026-03-30
- chore: update version to 2.159 and adjust related files


## [2.159] - 2026-03-30
- chore: update version to 2.158 and adjust related files


## [2.158] - 2026-03-30
- chore: update version to 2.157 and adjust related files


## [2.157] - 2026-03-30
- chore: update version to 2.156 and adjust related files


## [2.156] - 2026-03-30
- fix: improve version mismatch detection for test files in service worker


## [2.155] - 2026-03-29
- chore: update version to 2.154 and adjust related files


## [2.154] - 2026-03-29
- fix: enhance backup logic in module test suite to preserve existing IndexedDB backups


## [2.153] - 2026-03-29
- fix: add guard for event target in wireRecurringSettingsClickListener


## [2.150] - 2026-03-29
- Enhance documentation and dependency injection across UI modules


## [2.149] - 2026-03-29
- Add comprehensive test suites for task management modules


## [2.148] - 2026-03-27
- feat: add comprehensive test coverage audit documentation
- feat: update version to 2.147 across documentation and codebase


## [2.147] - 2026-03-27
- feat: update user manual with v3 screenshots, expand README with technical details


## [2.146] - 2026-03-26
- feat: enhance user manual with guided tour and accessibility options
- Refactor code structure for improved readability and maintainability
- Refactor UI module selectors to use DOM_SELECTORS constants


## [2.145] - 2026-03-26
- feat: update hardcoded selectors audit documentation and add remaining violations


## [2.144] - 2026-03-26
- Refactor UI components to use DOM_CLASSES for improved maintainability


## [2.143] - 2026-03-26
- feat: add panel accent color variable to theme definitions and update help window styles


## [2.142] - 2026-03-26
- feat: enhance task options theming with new CSS variables for background, border, and hover effects


## [2.141] - 2026-03-26
- feat: add backup reminder system to prompt users for routine backups and enhance storage management documentation


## [2.140] - 2026-03-26
- feat: implement backup reminder system with modal notifications and download functionality


## [2.139] - 2026-03-26
- feat: enhance modal theming with new variables and update security headers for improved protection
- feat: update version to 5.5; add automatic CSP hash verification and update logic in update-version.sh


## [2.138] - 2026-03-26
- feat: update X-Frame-Options header to SAMEORIGIN for improved security


## [2.137] - 2026-03-26
- feat: add modal theme variables and update styles across components; enhance consistency and maintainability


## [2.136] - 2026-03-26
- feat: refactor toast message label map for cycle completion; move to a constant and remove duplication in HelpWindowManager


## [2.135] - 2026-03-26
- feat: add reset flash color preference; implement color input and update related constants, labels, and animations


## [2.134] - 2026-03-26
- feat: add cycle completion settings; implement options for animation color, toast message, and toggles for animation and toast display


## [2.133] - 2026-03-25
- feat: update notification selectors and improve badge tap hint; enhance styling for search match highlighting in dark mode


## [2.132] - 2026-03-25
- feat: enhance settings modal layout and styling; add scroll area, adjust paddings, and improve close button design


## [2.131] - 2026-03-25
- feat: update version to 2.130; modify changelog, project stats, manifest, HTML, CSS, and service worker for consistency


## [2.130] - 2026-03-25
- feat: update version to 2.129; modify changelog, project stats, manifest, HTML, CSS, and service worker for consistency


## [2.129] - 2026-03-25
- feat: update version to 2.128; modify changelog, project stats, manifest, HTML, CSS, and service worker for consistency


## [2.128] - 2026-03-25
- feat: enhance preferences modal styling with glass effect and improved shadow
- feat: update modal components for improved accessibility and styling


## [2.127] - 2026-03-24
- feat: implement safe cache put method for dynamic and static caches; improve error handling


## [2.126] - 2026-03-24
- feat: enhance service worker caching strategy; implement safe cache put and improve error handling


## [2.125] - 2026-03-24
- - The document includes various structured content relevant to the miniCycle review process.


## [2.124] - 2026-03-24
- feat: implement history modal styles and dark mode support; enhance UI for better user experience


## [2.123] - 2026-03-23
- feat: enhance PWA offline architecture and service worker update strategy; add version freshness checks and improve theme management UI


## [2.122] - 2026-03-23
- feat: update version to 2.121 across all relevant files and changelog


## [2.121] - 2026-03-23
- feat: update version to 2.120 across all relevant files and changelog


## [2.120] - 2026-03-23
- Add dark mode styles for personalization modal and related components


## [2.119] - 2026-03-23
- feat: add new task option categories and enhance UI elements for better organization and clarity


## [2.118] - 2026-03-23
- feat: enhance styling and layout across various components for improved UI consistency


## [2.117] - 2026-03-23
- feat: update version to 2.116 across all relevant files and changelog and no longer network first


## [2.116] - 2026-03-23
- feat: enhance notification behavior and UI, add dynamic copyright year


## [2.115] - 2026-03-23
- Refactor modal handling and notification interactions


## [2.114] - 2026-03-22
- feat: update onboarding and tour messages for clarity and engagement


## [2.113] - 2026-03-21
- feat: update task button icons and guided tour steps


## [2.112] - 2026-03-20
- feat: update notification styles and structure for recurring notifications


## [2.111] - 2026-03-20
- feat: enhance device detection and update cache version to 951


## [2.110] - 2026-03-20
- feat: update version to 2.109 and enhance various components with mobile-friendly dialogs and touch device support


## [2.109] - 2026-03-20
- feat: add edit focus overlay functionality with associated styles and behavior


## [2.108] - 2026-03-20
- feat: add guided tours for history, cleared tasks, and achievements with associated notifications and UI updates


## [2.107] - 2026-03-19
- feat: update version to 2.106 and enhance onboarding with interactive demo and new styles


## [2.106] - 2026-03-19
- feat: enhance onboarding cycle animation with improved SVG design and styling adjustments


## [2.105] - 2026-03-18
- feat: update version to 2.104 and enhance CHANGELOG with new features
- feat: enhance onboarding experience with cycle animation and updated task descriptions


## [2.104] - 2026-03-18
- feat: update licensing terms and add onboarding tour animation with associated styles
- feat: update CHANGELOG for version 2.103 with new reminders and menu guided tour notifications
- feat: add guided tours for settings, routine switcher, recurring list, and recurring settings


## [2.103] - 2026-03-18
- feat: add reminders and menu guided tour notifications with associated UI updates


## [2.102] - 2026-03-17
- feat: enhance modal and notification interactions


## [2.101] - 2026-03-16
- feat: add Guided Tour Manager with UI elements and notifications


## [2.100] - 2026-03-15
- fix(docs): improve guided tour button setup by enhancing settings dialog closure handling
- fix(docs): enhance modal detection in guided tour to improve user experience and prevent data loss
- fix(docs): clarify dialog handling in guided tour implementation and note legacy fallback path
- fix(docs): add implementation note for onDismiss callback in guided tour notification handling
- fix(docs): improve Safari drag-and-drop handling with custom ghost image and cleanup for task options


## [2.099] - 2026-03-15
- fix(docs): enhance drag-and-drop functionality with new DOM classes and selectors for task management


## [2.098] - 2026-03-15
- fix(docs): update modal conflict handling to prevent data loss by ensuring dialogs are closed before starting the tour
- fix(docs): update guided tour button logic to ensure settings dialog closes before starting tour
- fix(docs): prevent data loss by canceling pending tour notifications in startTour()
- fix(docs): enhance guided tour logic to prevent data loss from open dialogs during tour initiation
- fix(docs): clarify welcome notification delay logic for first-time and returning users
- fix(docs): update guided tour initialization logic to improve step persistence and event handling
- fix(docs): enhance guided tour notification handling and improve step navigation logic
- fix(docs): add general target handling in guided tour steps to prevent crashes and improve user experience
- fix(docs): clarify welcome notification delay logic and ensure proper async handling for onboarding completion
- fix(docs): clarify onboarding event dispatch logic and update rationale for guided tour triggers
- fix(docs): update guided tour initialization logic for returning users and refine event listener management
- feat(docs): refine guided tour initialization logic for first-run and returning users
- feat(docs): update guided tour triggers for first-run and returning users
- feat(docs): update guided tour integration points and add settings for retake option
- docs(guided-tour): enhance testing plan and add test cases for guided tour functionality
- fix(docs): clarify tooltip interaction and overlay behavior in guided tour plan
- docs(guided-tour): update guided tour plan with refined steps and tooltip positioning
- feat(docs): add Large Module Splits Plan to address module size and complexity
- feat(docs): add ENFORCE_REQUIRES rollout plan for dependency management feat(data-access): update dataAccess.js to clarify legacy usage and encourage direct AppState access feat(module-manifests): enhance optionalDeps across multiple modules for improved dependency management


## [2.097] - 2026-03-15
- Refactor documentation and codebase for clarity and consistency


## [2.096] - 2026-03-15
- feat(app-state): implement destroy method for AppState to manage teardown and prevent stale references


## [2.095] - 2026-03-15
- feat(app-state): improve AppState teardown and listener management for retries


## [2.094] - 2026-03-15
- feat(changelog): add entry for backup validation enhancements and event listener improvements
- feat(data-sanitizer): strip display-only fields from history events during cycle sanitization


## [2.093] - 2026-03-15
- feat(backup-validation): enhance backup validation before restoring localStorage and improve event listener handling


## [2.092] - 2026-03-15
- feat(routine-switcher): add close button and improve action row layout


## [2.091] - 2026-03-15
- Refactor recurring settings normalization and caching logic


## [2.090] - 2026-03-15
- feat(accessibility): enhance recurring settings panel styles for high contrast mode


## [2.089] - 2026-03-14
- feat(documentation): add Framework Equivalents guide and enhance README with architectural philosophy


## [2.088] - 2026-03-14
- feat(recurring): enhance recurring task settings and UI


## [2.087] - 2026-03-14
- feat(recurring): enhance recurring task functionality and improve label handling


## [2.086] - 2026-03-14
- feat: Update recurring task features and improve accessibility


## [2.085] - 2026-03-14
- feat(recurring-panel): enhance panel mode management and UI interactions


## [2.083] - 2026-03-13
- Refactor recurring module for improved dependency injection and label handling


## [2.082] - 2026-03-13
- feat: enhance recurring task management with improved notification settings and label integration


## [2.081] - 2026-03-13
- docs(guided-tour): update guided tour plan with refined steps and tooltip positioning


## [2.080] - 2026-03-12
- feat: enhance default labels and improve change description handling in undo/redo manager


## [2.079] - 2026-03-12
- feat: enhance recurring settings normalization with default date anchoring for frequency types


## [2.078] - 2026-03-12
- fix: update clearedTasks handling in undo/redo functions to reset to null when no tasks are present


## [2.077] - 2026-03-12
- feat: enhance task management with additional attributes and improved undo/redo descriptions


## [2.076] - 2026-03-12
- fix: update .mcyc file format documentation for new task properties and versioning
- fix: update file input accept types to include application/octet-stream for backup and import functionalities


## [2.075] - 2026-03-11
- Add sample routines and manifest generation script


## [2.074] - 2026-03-11
- Refactor: Remove console.log statements across utility modules


## [2.072] - 2026-03-11
- fix: adjust default pattern opacity from 5% to 4% in preferences modal and preferences manager


## [2.071] - 2026-03-11
- chore: update version to 2.070 across all relevant files; enhance routine switcher modal and adjust default pattern opacity


## [2.070] - 2026-03-11
- feat: enhance routine switcher modal with improved layout and desktop preview functionality; add new constants and styles


## [2.069] - 2026-03-11
- feat: implement two-panel layout for routine switcher modal on desktop; restructure HTML and update styles


## [2.068] - 2026-03-10
- docs: rewrite README with screenshots, updated feature sections, and current stats
- feat: add 'loadMiniCycle' to optional dependencies in pullToRefresh module; enhance UI refresh logic


## [2.067] - 2026-03-10
- Refactor notification timeouts and improve shadow variables across components


## [2.066] - 2026-03-10
- feat: add milestone celebration overlays for 100 cycles and 500 tasks; update related labels and preferences


## [2.065] - 2026-03-09
- feat: update checkmark style options to set 'fitted' as default and adjust preferences modal accordingly


## [2.064] - 2026-03-09
- feat: refactor checkmark style options to use dropdown; update related labels and dependencies


## [2.063] - 2026-03-09
- feat: update preferences modal checkmark style section and improve styling for consistency


## [2.062] - 2026-03-09
- feat: add checkmark style customization to personalization modal (Standard, Fitted, Minimal, Circle)
- fix: iOS checkmark color not responding to color picker (text variation selector \FE0E)


## [2.061] - 2026-03-09
- feat: enhance loading and update mechanisms; add preloadGettingStartedCycle and UI loader functions


## [2.060] - 2026-03-09
- feat: add loadMiniCycle dependency for in-place UI refresh after offline operations


## [2.059] - 2026-03-09
- feat: update app version to 2.058; reflect changes across documentation and codebase


## [2.057] - 2026-03-09
- feat: update app version to 2.056; reflect changes across documentation and codebase


## [2.056] - 2026-03-09
- feat: enhance versioning strategy for module imports; improve offline support and caching behavior


## [2.055] - 2026-03-09
- feat: update app version to 2.054; enhance service worker diagnostics and cache logging


## [2.054] - 2026-03-08
- feat: enhance offline handling in service worker; skip background fetch when offline and generate synthetic version.js


## [2.053] - 2026-03-08
- feat: implement warm cache functionality; verify boot-critical files after online boot to ensure offline availability


## [2.052] - 2026-03-08
- feat: enhance boot error diagnostics; include detailed information for iOS debugging and improve offline fallback handling


## [2.051] - 2026-03-08
- feat: enhance service worker caching strategy; add new boot-critical files and improve fallback handling for offline support


## [2.050] - 2026-03-08
- feat: add synthetic version.js generation for offline support; improve error handling for uncached modules


## [2.049] - 2026-03-08
- feat: enhance service worker boot process; add modal templates and registry to boot-critical files, improve cache management for offline fallback


## [2.048] - 2026-03-08
- feat: update app version to 2.047; reflect changes across documentation and service worker


## [2.047] - 2026-03-07
- feat: update app version to 2.046; enhance service worker and boot retry logic for improved iOS performance


## [2.046] - 2026-03-07
- fix: improve service worker timeout handling for iOS; ensure faster cache fallback


## [2.045] - 2026-03-07
- feat: update app version to 2.044; enhance error handling for offline scenarios and improve cache management


## [2.044] - 2026-03-07
- Add comprehensive developer guides for CSS architecture, event listener management, and module addition
- feat: update task editing labels and notifications


## [2.043] - 2026-03-07
- feat: update app version to 2.042 and reflect changes in relevant files; enhance notifications and task management features


## [2.042] - 2026-03-06
- feat: enhance recurring panel with time picker sections and improved task filtering


## [2.041] - 2026-03-05
- Refactor DOM access to use dependency injection across multiple modules


## [2.040] - 2026-03-05
- feat: enhance routine management with new optional dependencies and update recurring info link


## [2.039] - 2026-03-04
- feat: update app version to 2.038 and reflect changes in relevant files


## [2.038] - 2026-03-04
- feat: update task button icons and labels for clarity and consistency
- feat: enhance user experience with loading tips and recurring task panel hints


## [2.037] - 2026-03-04
- feat: enhance recurring task handling with priority color support


## [2.036] - 2026-03-03
- feat: Update CHANGELOG for version 2.035 with max-height adjustments for task view in focus mode
- feat: Update app version to 2.035 across all relevant files


## [2.035] - 2026-03-02
- feat: Adjust max-height constraints for task view and containers in focus mode for improved layout


## [2.034] - 2026-03-02
- feat: Refine focus mode layout with explicit max-heights for task view and containers


## [2.033] - 2026-03-02
- feat: Remove max-height constraints for task cards and list in focus mode for improved layout


## [2.032] - 2026-03-02
- feat: Remove max-height constraints for task list on desktop and mobile for improved layout


## [2.031] - 2026-03-02
- feat: Adjust task view max-height for improved layout in focus mode and mobile view
- feat: Improve mobile layout and task card behavior to prevent overlap and enhance usability


## [2.030] - 2026-03-02
- feat: Enhance user experience and fix usability issues


## [2.028] - 2026-03-02
- feat: enhance first cycle celebration logic for new users and migrated users


## [2.027] - 2026-02-28
- docs: add guided tour system plan for onboarding new users


## [2.026] - 2026-02-28
- feat: add download functionality for routines; docs: create guided tour plan


## [2.025] - 2026-02-28
- feat(recurring): Enhance recurring tasks functionality and UI


## [2.024] - 2026-02-28
- chore: update version to 2.023 and reflect changes across documentation and files


## [2.023] - 2026-02-27
- chore: update version to 2.022 and reflect changes across documentation and files


## [2.022] - 2026-02-27
- fix: enhance notification display for routine creation cancellation


## [2.021] - 2026-02-27
- feat: enhance mode selector and sync functionality across routines and tasks


## [2.020] - 2026-02-27
- fix: add no-cache headers for pretty URL pages to prevent caching issues
- chore: update version to 2.019 and enhance functionality


## [2.019] - 2026-02-26
- Add Docsify configuration and security guidelines


## [2.018] - 2026-02-26
- fix: enhance accessibility with skip link and focus-visible styles in learn more and product pages
- fix: adjust max-height for task view and its components in focus mode for better visibility


## [2.017] - 2026-02-25
- fix: adjust task view positioning in focus mode for better visibility on smaller screens


## [2.016] - 2026-02-25
- fix: adjust CSS selectors for task card and list container in focus mode for improved layout


## [2.015] - 2026-02-25
- fix: update Content-Security-Policy to include additional script hash for improved security


## [2.014] - 2026-02-25
- feat: add "Check for Updates" button and style adjustments for dark mode


## [2.013] - 2026-02-25
- feat: update CSS file caching strategy with versioning for cache busting and add no-cache headers


## [2.012] - 2026-02-25
- feat: enhance cycle data export and import with history and cleared tasks, improve focus mode layout and transitions


## [2.011] - 2026-02-25
- feat: implement focus mode enhancements with new UI elements and improved button positioning


## [2.010] - 2026-02-25
- chore: update version to 2.009 and reflect changes across relevant files


## [2.009] - 2026-02-25
- feat: enhance history logging with detailed event labels and icons
- fix: remove !important from focus-mode CSS, use proper specificity
- feat: add Focus Mode for distraction-free task management


## [2.008] - 2026-02-25
- chore: update version to 2.007 across relevant files
- feat: add educational tip for routine preview feature and style hint


## [2.006] - 2026-02-24
- feat: enhance task management with history logging and user tips


## [2.005] - 2026-02-24
- chore: update version to 2.004 across relevant files


## [2.004] - 2026-02-24
- docs: Update architecture and developer guides with important fixes and clarifications
- feat: Implement vocabulary theme system and update related documentation


## [2.003] - 2026-02-24
- feat: enhance history tracking with task addition, deletion, and editing events


## [2.002] - 2026-02-24
- chore: update version to 2.001 across relevant files


## [2.1] - 2026-02-24
- chore: update version to 2.1 across all relevant files


## [2.1] - 2026-02-24
- feat: add guidelines for distinguishing between noise and instrumentation console logs


## [1.1040] - 2026-02-24
- fix: correct state snapshot timing to ensure accurate theme unlock detection
- feat: implement theme unlock reconciliation for improved user experience


## [1.1039] - 2026-02-24
- feat: refactor theme management to streamline vocab theme rendering and initialization


## [1.1038] - 2026-02-24
- feat: add apple touch icon and improve event listener management in various modules


## [1.1037] - 2026-02-24
- Refactor code structure for improved readability and maintainability


## [1.1036] - 2026-02-24
- feat: add clear undo history functionality and UI integration


## [1.1035] - 2026-02-24
- feat: enhance achievements manager with vocab theme unlocking and update related UI elements


## [1.1034] - 2026-02-23
- chore: update version to 1.1033 and reflect changes in relevant files


## [1.1033] - 2026-02-23
- feat: update theme manager and add new SVG patterns
- feat: add support for custom theme colors and update related UI components


## [1.1032] - 2026-02-23
- feat: enhance task and cycle labels for improved pluralization and clarity


## [1.1031] - 2026-02-23
- feat: enhance notifications and labels for improved user feedback and consistency


## [1.1030] - 2026-02-23
- refactor: update vocabulary labels and icons for consistency across themes


## [1.1029] - 2026-02-23
- feat: implement vocabulary theme system for dynamic terminology


## [1.1028] - 2026-02-23
- Implement choice modal for import options; enhance import process with user selection for template or progress mode


## [1.1027] - 2026-02-22
- Refactor deleteCompletedTasksImpl to improve UI update handling during task deletion; ensure staggered animations complete before updating DOM-dependent elements.


## [1.1026] - 2026-02-22
- Remove "Always Show Recurring Button" setting and related functionality


## [1.1025] - 2026-02-22
- Refactor quick themes to quick colors for consistency; update achievements and stats panel to handle tasks cleared in badge updates; enhance toggle switch accessibility.


## [1.1024] - 2026-02-22
- Refactor notifications and labels for improved localization and icon usage


## [1.1022] - 2026-02-22
- Refactor overdue task styles for improved accessibility and consistency; update notification durations and implement dynamic quick preset rendering.
- Enhance due date notifications and overdue task styling; implement new labels and accessibility styles for overdue tasks in light and dark modes.


## [1.1021] - 2026-02-22
- Refactor CSS styles to utilize CSS variables for improved theming and consistency across menu, modals, mode selector, quick actions, and recurring components.


## [1.1020] - 2026-02-22
- Refactor styles across components to utilize new color variables for consistency and improved theming


## [1.1019] - 2026-02-22
- Refactor theme styles to enhance UI interactions; add new CSS variables for hover, selected, accent, and error states in dark and golden glow themes.
- Add sharing functionality for routines and app; implement share buttons, notifications, and share manager module


## [1.1018] - 2026-02-22
- Refactor CSS styles to use CSS variables for spacing, colors, and border radii; update header and safe area styles for consistency; enhance dark mode styles; add comprehensive app reviews for miniCycle Lite and full version.


## [1.1017] - 2026-02-22
- Implement task priority color handling and update related styles and notifications


## [1.1014] - 2026-02-22
- Add priority color picker notification and user preference handling for task priority


## [1.1013] - 2026-02-22
- Update notification types for task priority changes and add mute check for non-error notifications


## [1.1012] - 2026-02-22
- Add notifications toggle and related functionality for user preferences


## [1.1011] - 2026-02-22
- Update CHANGELOG.md for version 1.1010 with mobile font-size overrides and style adjustments
- Update application version to 1.1010 and adjust related files


## [1.1010] - 2026-02-22
- Add mobile font-size overrides and adjust styles for better responsiveness


## [1.1009] - 2026-02-21
- Refactor stats panel styles for improved layout and responsiveness on small screens


## [1.1008] - 2026-02-21
- Update application version to 1.1007 in CHANGELOG.md
- Refactor stats panel styles for improved spacing and responsiveness


## [1.1007] - 2026-02-21
- Update application version to 1.1006 across all relevant files


## [1.1004] - 2026-02-21
- Add Lite Version documentation to architecture section
- Add user notification for redirects from full version boot failures
- Update Content Security Policy notes and script hashes in configuration files
- Adjust iPhone header layout for improved branding and button alignment
- Adjust iPhone header total height for improved visual consistency
- Refine iPhone header styles for improved layout and consistency
- Adjust iPhone task view positioning and animation for better usability
- Refine iPhone menu button positioning for vertical centering in header
- Refine iPhone header styles for dynamic height and menu button positioning
- Adjust iPhone menu button positioning to pin it at logo level below Dynamic Island
- Adjust iPhone menu button positioning to align with logo below Dynamic Island
- Align iPhone menu button to the top of the header for improved layout
- Refine iPhone menu button alignment and mode selector positioning for improved layout under Dynamic Island
- Adjust iPhone menu button alignment for improved layout under Dynamic Island
- Update app and lite version numbers in PROJECT_STATS.md to 1.986 and 2.066 for consistency.
- Refine iPhone-specific styles for Dynamic Island support by adjusting menu button alignment and repositioning mobile mode selector for improved layout.
- Refine iPhone-specific safe area calculations for Dynamic Island support by adjusting CSS variables for improved layout.
- Adjust iPhone-specific styles for Dynamic Island support by increasing padding and repositioning mobile mode selector for improved layout.
- Refine iPhone-specific padding adjustments for Dynamic Island support and improve safe area handling in styles.


## [1.980] - 2026-02-21
- Enhance responsive styles by adjusting padding and margins for dynamic areas, and introduce new CSS variables for improved layout on mobile devices.


## [1.978] - 2026-02-21
- Enhance mobile header layout by adjusting padding for improved subtitle clearance and overall visibility on smaller screens.


## [1.977] - 2026-02-21
- Enhance mobile layout by adjusting task view max-height and header clearance, and update header padding for better visibility on smaller screens.


## [1.976] - 2026-02-21
- Enhance complete all button styles by updating background color, text color, dimensions, and font size for improved visibility and user experience.


## [1.975] - 2026-02-21
- Enhance button styles for cycle completion by updating dimensions, colors, and animations for improved visual feedback.


## [1.974] - 2026-02-21
- Enhance responsive styles for stats panel by adjusting dimensions, padding, and font sizes for improved layout on smaller screens.


## [1.973] - 2026-02-21
- Refactor styles and improve accessibility by updating font sizes, adding new color variables, and enhancing ARIA attributes across various components.


## [1.972] - 2026-02-21
- Enhance accessibility and UI by updating ARIA attributes and improving font sizes across various components


## [1.971] - 2026-02-21
- Add theme customizer modal styles and functionality


## [1.970] - 2026-02-20
- Implement keyboard navigation utilities and enhance arrow key navigation across various components for improved accessibility and user experience.


## [1.969] - 2026-02-20
- Enhance notification container behavior by implementing popover management to ensure it appears above dialog modals; update styles to override default popover settings for improved visibility and interaction.


## [1.967] - 2026-02-20
- Enhance undo/redo functionality by implementing a grace period to prevent async render-triggered state updates from clearing the redo stack; update related logic for state management and notifications


## [1.966] - 2026-02-20
- Enhance dark mode navigation by updating styles for navigation dots and improving dot interaction; adjust layout and visual elements for better user experience


## [1.965] - 2026-02-19
- Enhance accessibility by adjusting touch target styles and outline offsets for improved user interaction


## [1.964] - 2026-02-19
- Enhance accessibility by updating Content Security Policy and adding invisible touch target styles for improved user interaction


## [1.963] - 2026-02-19
- Enhance accessibility by adding ARIA labels to collapsible sections and updating focus management for modals; improve focus styles for various input elements


## [1.962] - 2026-02-19
- Enhance accessibility by adding ARIA roles and labels to loading elements; refactor event handler assignments for improved clarity and performance


## [1.961] - 2026-02-19
- Add comprehensive accessibility review ratings and compliance summary
- Refactor testing modal styles and improve accessibility


## [1.960] - 2026-02-19
-  Improve accessibility and update user manual with new screenshots


## [1.959] - 2026-02-18
- Refactor code structure for improved readability and maintainability


## [1.958] - 2026-02-17
- added photos for user manual in assets


## [1.957] - 2026-02-17
- Enhance user manual and styles


## [1.956] - 2026-02-17
- Enhance accessibility and styling across components


## [1.955] - 2026-02-17
- Add security policy page and enhance accessibility styles for high contrast mode


## [1.954] - 2026-02-16
- chore: update version to 1.953 across all relevant files and changelog


## [1.953] - 2026-02-16
- feat: enhance drag-and-drop functionality for iOS native support and improve touch handling
- feat: prevent browser scrolling during drag operations with touch-action styles


## [1.952] - 2026-02-16
- feat: enhance about modal styles and functionality for improved user experience


## [1.951] - 2026-02-16
- chore: update version to 1.950 across all relevant files and changelog


## [1.950] - 2026-02-16
- feat: enhance recurring panel styles for improved visibility and interaction
- feat: unify logo integration across modals and menus with has-corner-logo class


## [1.949] - 2026-02-16
- feat: enhance UI with new color presets and logo integration


## [1.948] - 2026-02-16
- fix: Adjust z-index and position for body background to ensure proper layering of gradient and pattern


## [1.947] - 2026-02-15
- feat: Refactor settings modal styles for improved layout and centralized dialog management


## [1.946] - 2026-02-15
- feat: Update modal dimensions for improved layout consistency across components


## [1.945] - 2026-02-15
- feat: Enhance focus management by adding focusVisible option for improved accessibility


## [1.944] - 2026-02-15
- feat: Implement Help Window and Quick Actions toggles


## [1.943] - 2026-02-15
- Enhance accessibility and keyboard navigation across UI components


## [1.942] - 2026-02-15
- feat: Implement inline editing for task names with improved accessibility


## [1.941] - 2026-02-15
- feat: Enhance accessibility features and keyboard navigation across various components


## [1.940] - 2026-02-15
- Refactor modal handling to utilize native <dialog> elements


## [1.939] - 2026-02-15
- feat: Improve accessibility features across task and stats panels


## [1.938] - 2026-02-14
- feat: Enhance accessibility and cleanup across various modules


## [1.937] - 2026-02-14
- Refactor notifications and labels in ClearedTasksManager, HelpWindowManager, and PullToRefresh


## [1.936] - 2026-02-14
- feat: Complete Code Audit #6 with P0 + P1 fixes and additional P2 improvements


## [1.935] - 2026-02-14
- Refactor code structure for improved readability and maintainability


## [1.934] - 2026-02-14
- docs: update local development URLs in developer documentation
- chore: update version to 1.933 across all relevant files


## [1.933] - 2026-02-13
- chore: update version to 1.932 across all relevant files


## [1.932] - 2026-02-13
- chore: update version to 1.931 across all relevant files and enhance CSP script-src directives


## [1.931] - 2026-02-13
- feat: Enhance cycle import manager with localStorage notifications and improve task option button handling


## [1.930] - 2026-02-13
- added lite version to main menu


## [1.929] - 2026-02-12
- ``` feat: enable service worker caching for offline support and faster loading ```


## [1.928] - 2026-02-11
- task option buttons updated


## [1.927] - 2026-02-11
- fix: address code review findings — DI caching, CSP hardening, APP_VERSION consolidation, and DRY refactors


## [1.926] - 2026-02-11
- feat: add new entries to CHANGELOG for label system updates and notification localization improvements
- Refactor transition properties across multiple CSS components to utilize CSS variables for improved maintainability and consistency. Updated transition durations for various elements in mode-selector, notifications, onboarding, progress-bar, quick-actions, recurring, routine-switcher, settings, stats-panel, storage, task-list, task-options, app-container, header, dark-mode, and helpers stylesheets.


## [1.925] - 2026-02-10
- feat: update label system documentation and integration plan with new key counts and module details
- feat: update notification messages to use label resolver for better localization


## [1.924] - 2026-02-08
- feat: update notifications to use localized labels across various modules


## [1.923] - 2026-02-08
- feat: Update accessibility labels and notifications across various modules


## [1.922] - 2026-02-08
- feat: add pattern opacity control and refactor background handling


## [1.921] - 2026-02-07
- feat(labels): integrate label resolver for dynamic string management and pluralization across the application


## [1.920] - 2026-02-07
- chore: update version to 1.919 across all relevant files and documentation


## [1.919] - 2026-02-06
- feat(labels): implement label resolution system with pluralization and interpolation support
- feat: enhance task management by integrating completed tasks into progress tracking and UI interactions


## [1.918] - 2026-02-05
- fix: address critical issues including XSS vulnerabilities, Unicode handling, and prototype pollution


## [1.917] - 2026-02-05
- feat(audit): enhance accessibility, data integrity, and performance across the application


## [1.916] - 2026-02-02
- feat(docs): update documentation for clarity and add 'Your First Contribution' guide


## [1.915] - 2026-02-02
- chore: update application version to 1.914 across all relevant files
- feat(audit): complete code audit focusing on error handling, performance, and duplication - Enhanced error handling with improved logging and context - Optimized DOM performance by reducing redundant queries and layout thrashing - Introduced DATA_SELECTORS for parameterized data-attribute queries to reduce duplication - Implemented TASK_OPTIONS_FORCE_HIDDEN class for consistent task options visibility management - Updated tests to reflect changes in task options visibility handling


## [1.914] - 2026-02-02
- Refactor initialization functions to use 'init' prefix for consistency


## [1.913] - 2026-02-02
- feat: conduct comprehensive code audit addressing memory leaks, async patterns, dead code, naming consistency, and security improvements


## [1.912] - 2026-02-02
- feat: enhance dependency injection and error handling strategies across modules


## [1.911] - 2026-02-02
- fix: update cycle API method name and add initialization for completed tasks section


## [1.910] - 2026-02-02
- feat(ui): add preferences background image module for upload, compression, and storage


## [1.908] - 2026-02-02
- feat: add default labels registry and modal registry for centralized UI management


## [1.907] - 2026-02-02
- feat: update version to 1.906 and reflect changes across documentation and files


## [1.906] - 2026-02-01
- fix: increase z-index for complete all button to improve visibility
- feat: update version to 1.905 and reflect changes in documentation and styles
- Refactor UI modules to utilize centralized DOM constants


## [1.905] - 2026-02-01
- feat: enforce required dependencies for action execution in Quick Actions Manager
- feat: update version to 1.904 and reflect changes across documentation and files


## [1.904] - 2026-02-01
- feat: add quick actions panel and related styles
- feat: add view switching methods for Quick Actions panel, including arrow buttons, swipe gestures, and state persistence
- feat: add Quick Actions panel design and implementation for desktop and mobile views
- feat: update documentation for .mcyc file import methods and security measures, enhance user manual with double-click functionality and drag-and-drop support


## [1.903] - 2026-02-01
- feat: update version to 1.902 across all relevant files and changelog
- feat: implement Quick Actions Panel (Phase 1) with 5 actions (Stats, Open Routine, Recurring, Reminders, Settings)
- feat: add quickActionsManager DI module with pinned/recent/frequent views, action picker modal, and action tracking
- feat: add responsive desktop panel (2-col/3-col/5-col breakpoints) and mobile menu row for quick actions
- fix: reposition slide arrows to screen edges to avoid panel overlap
- fix: bump task-view and stats-panel z-index to 3 for proper stacking above slide arrows
- fix: correct recurringPanel proxy path in moduleLoader (deps.recurring.panel, not deps.recurring.recurringPanel)


## [1.902] - 2026-02-01
- feat: add error handling for JSON parsing in backup and import processes, and sanitize task options and reminders
- feat: enhance overlay close behavior in RoutineSwitcher to prevent unintended closures


## [1.901] - 2026-02-01
- feat: adjust z-index for preview review modal and add overlay styling


## [1.900] - 2026-02-01
- feat: implement preview review modal for double-click popout in routine switcher


## [1.899] - 2026-02-01
- feat: add guard against reload loop during file import in launchQueue


## [1.898] - 2026-02-01
- feat: add PWA file handling for .mcyc files and implement preview popout on double-click


## [1.897] - 2026-02-01
- chore: update version to 1.896 across all relevant files and documentation
- feat: implement debug mode functions and cleanup for IndexedDB in backup and settings managers


## [1.896] - 2026-02-01
- chore: update version to 1.895 across all relevant files and documentation


## [1.895] - 2026-01-31
- feat: add destructive confirmation option for delete actions in modals and notifications
- feat: update task names and add deleteWhenComplete settings in example routines


## [1.894] - 2026-01-31
- feat: implement shared state mutation helpers for activating and deactivating recurring tasks


## [1.893] - 2026-01-31
- feat: update changelog and project stats for version 1.892
- fix: resolve state bug in recurring task removal by resetting deleteWhenComplete settings


## [1.892] - 2026-01-31
- feat: add comprehensive guide for making code changes and dependency management


## [1.891] - 2026-01-31
- feat: add refreshUIFromState functionality and deleteWhenComplete settings for recurring tasks


## [1.890] - 2026-01-31
- feat: enhance recurring settings with UI refresh and delete options


## [1.889] - 2026-01-31
- docs: update developer profile with recent changes and session history
- style: update button styles and add close button for reminders and recurring panels


## [1.888] - 2026-01-31
- chore: update app version to 1.887 and adjust related styles and scripts


## [1.887] - 2026-01-31
- chore: update version to 1.886 and adjust related documentation and files


## [1.886] - 2026-01-31
- chore: update version to 1.885 and adjust related documentation and files


## [1.885] - 2026-01-30
- fix: update documentation for consistency and accuracy across multiple files
- fix: update achievement detail text to use achievement name if available
- fix: use correct property names for badge detail modal thresholds
- fix: update developer profile with recent insights and iOS PWA safe area adjustments
- fix: document iOS PWA safe area detection and CSS adjustments for Dynamic Island compatibility
- fix: adjust header branding position for iOS PWA safe area compliance


## [1.884] - 2026-01-29
- fix: adjust iOS PWA header positioning and padding for better compatibility with Dynamic Island


## [1.883] - 2026-01-29
- fix: implement iOS PWA safe area detection and adjustments for header and menu


## [1.882] - 2026-01-29
- fix: adjust header positioning and padding for better compatibility with Dynamic Island and status bar


## [1.881] - 2026-01-29
- fix: improve iOS PWA safe area handling for menu and header to ensure proper clearance for Dynamic Island and notch


## [1.880] - 2026-01-29
- fix: adjust header positioning and padding for mobile and PWA safe area compliance


## [1.879] - 2026-01-29
- chore: update app version to 1.878 across all relevant files and documentation
- fix: center header branding vertically and horizontally, update padding for status bar compatibility


## [1.878] - 2026-01-29
- fix: enhance network-first caching strategy for modules with complex interdependencies


## [1.877] - 2026-01-29
- chore: update version to 1.876 and reflect changes across documentation and files reenables service worker caching


## [1.876] - 2026-01-29
- chore: update version to 1.875 and reflect changes across documentation and files


## [1.875] - 2026-01-27
- chore: update version to 1.874 and reflect changes across documentation and files


## [1.874] - 2026-01-27
- fix: add lazy loading for modeManager in taskOptionsCustomizer and improve dependency validation
- chore: update version to 1.873 and reflect changes in documentation and files


## [1.873] - 2026-01-27
- fix: disable audit mode for undeclared dependencies to reduce false positives


## [1.872] - 2026-01-26
- fix: enhance dependency auditing by refining declared dependencies and adding warning suppression


## [1.871] - 2026-01-26
- refactor: update MODULE_LOADER_ARCHITECTURE_FIX.md to reflect current architecture and resolved issues


## [1.870] - 2026-01-26
- feat: add Module Loader Architecture Fix plan to documentation
- Refactor documentation to align with zero-globals and strict DI architecture
- fix: update version to 1.868 in CHANGELOG and enhance project stats
- fix: update version to 1.869 across all relevant files and enhance version handling


## [1.869] - 2026-01-24
- fix: update version to 1.868 across all relevant files and enhance project stats


## [1.868] - 2026-01-24
- fix: update service worker to inline version constants and enhance version update logic
- fix: update version to 1.867 across all relevant files and enhance project stats


## [1.867] - 2026-01-22
- fix: add type check for initCycleImportManager function in loadSubModules
- fix: update version to 1.866 across all relevant files and enhance project stats


## [1.866] - 2026-01-22
- fix: update version to 1.865 across all relevant files and enhance project stats


## [1.865] - 2026-01-22
- fix: refactor cache-busting implementation in coreBoot to use withV function
- fix: update version to 1.864 across all relevant files and enhance project stats


## [1.864] - 2026-01-22
- fix: correct boot attempt variable for cache-busting version suffix in runBootSequence
- fix: update version to 1.863 across all relevant files and enhance project stats


## [1.863] - 2026-01-22
- fix: enhance versioning for cache-busting in coreBoot and orchestrator, update achievementsManager for dynamic milestones
- fix: update version to 1.862 across all relevant files and enhance project stats


## [1.862] - 2026-01-22
- fix: clear nested deps object properties to prevent stale references during retries
- fix: update version to 1.861 across all relevant files and enhance project stats


## [1.861] - 2026-01-22
- fix: dynamically load MILESTONES configuration in achievementsManager, statsPanel, and cycleCompletion to avoid ES module cache issues
- fix: update version to 1.860 across all relevant files and enhance project stats


## [1.860] - 2026-01-22
- fix: dynamically load MILESTONES configuration to avoid ES module cache issues
- fix: update version to 1.859 across all relevant files and enhance project stats


## [1.859] - 2026-01-22
- fix: implement appInit state reset on boot retry to prevent stale references
- fix: update version to 1.858 across all relevant files and enhance project stats


## [1.858] - 2026-01-22
- fix: implement dynamic imports with version cache-busting for various modules
- fix: update version to 1.857 across all relevant files and enhance project stats


## [1.857] - 2026-01-22
- fix: enhance network-first patterns in service worker for critical modules to prevent stale cache issues
- fix: update version to 1.856 across all relevant files and enhance project stats


## [1.856] - 2026-01-22
- fix: update version to 1.855 and clear module loader cache on retry
- fix: update version to 1.854 across all relevant files and enhance project stats


## [1.854] - 2026-01-22
- fix: reduce IndexedDB timeout to 500ms for faster boot and minimal delay in test recovery
- fix: update version to 1.853 across all relevant files and enhance project stats


## [1.853] - 2026-01-21
- fix: enhance dependency container reuse to preserve module state across boot retries
- fix: update version to 1.852 across all relevant files and enhance project stats


## [1.852] - 2026-01-21
- fix: reduce IndexedDB timeout to 1 second for faster fail on reload; reuse dependency container across boot retries
- fix: update version references to 1.851 across all relevant files and enhance project stats


## [1.851] - 2026-01-21
- fix: enhance IndexedDB handling with timeout and availability checks; adjust modal button sizes for mobile
- fix: update version references to 1.850 across all relevant files and enhance project stats


## [1.850] - 2026-01-20
- fix: update developer profile and project stats with new financial context and automated metrics
- fix: update version references to 2.05 across all relevant files
- fix: adjust task-view positioning for extra small and medium screens
- fix: update version references to 2.049 across all relevant files
- fix: adjust task-view positioning for extra small and medium screens
- fix: adjust task-view positioning for extra small and medium screens
- fix: update version references to 2.048 across all relevant files
- fix: enhance iPhone support with safe-area adjustments and refine task-view positioning
- fix: update developer profile with session history and insights from miniCycle Lite
- fix: update version references to 2.047 across all relevant files
- fix: update task-view positioning for better notch/dynamic island support on extra small screens
- fix: update version references to 2.046 across all relevant files
- fix: adjust stats panel vertical positioning for improved alignment
- fix: update version references to 2.045 across all relevant files
- fix: adjust stats panel vertical positioning for improved alignment on small screens
- fix: update version references to 2.044 across all relevant files
- fix: update version references to 2.043 across all relevant files
- fix: adjust stats panel vertical positioning for improved alignment
- fix: update version references to 2.042 across all relevant files
- fix: adjust task-view positioning and dimensions for better notch/dynamic island support on small screens
- fix: update version references to 2.041 across all relevant files
- fix: adjust task-view positioning for notch/dynamic island support on small screens
- fix: update version references to 2.04 across all relevant files
- fix: update redirect path and notification message in lite version
- chore: update app version to 1.849 across all relevant files


## [1.849] - 2026-01-19
- fix: update app name logo reference in HTML
- chore: update version to 2.039 across all relevant files
- fix: adjust header logo and app name sizes for mobile
- fix: adjust task view position for improved centering
- fix: adjust task view position for improved responsiveness
- feat: update version to 2.038 across all relevant files
- fix: adjust task view position for improved alignment
- fix: adjust task view position for improved layout
- feat: update version to 2.037 across all relevant files
- feat: update header logo and app name heights for improved visibility
- feat: update title in miniCycle-lite.html for clarity
- feat: update version to 2.036 across all relevant files
- feat: add miniCycle_name logo and adjust task view position in styles
- feat: update version to 2.035 across all relevant files
- feat: add miniCycle_lite logo and improve bulk operation handling in task management
- feat: update version to 2.034 across all relevant files
- feat: improve confirmation messages for task deletion and clearing
- feat: update version to 2.033 across all relevant files
- feat: update getting started section and enhance quick tips in showEmptyState function
- feat: update version to 2.032 across all relevant files
- feat: add menu icon logo to Try Full Version button and adjust styling
- feat: update version to 2.031 across all relevant files
- feat: improve layout and styling of stats panel and related components
- feat: update version to 2.03 across all relevant files
- feat: add reset statistics functionality and button in miniCycle Lite
- feat: update version to 2.029 across all relevant files
- feat: enhance accessibility with skip link and improve stats display layout
- feat: update version to 2.028 across all relevant files and adjust references
- feat: update statistics display by rearranging tasks cleared and cycles completed
- feat: update version to 2.027 across all relevant files and adjust references
- feat: add badges for tasks cleared milestones in To-Do mode
- feat: add tracking for tasks cleared in To-Do mode and update stats display
- feat: update version to 2.026 across all relevant files and adjust references
- fix: adjust task view position for improved layout
- feat: update version to 2.025 across all relevant files and adjust references
- feat: add mobile web app capabilities meta tags for improved compatibility
- feat: update version to 2.024 across all relevant files and adjust references
- fix: update Content-Security-Policy to include cdnjs.cloudflare.com in connect-src for enhanced security
- feat: update version to 2.023 across all relevant files and adjust references
- fix: update background opacity for high-priority tasks in dark mode for improved visibility
- feat: update version to 2.022 across all relevant files and adjust references
- fix: update background color for high-priority tasks in dark mode for better visibility
- feat: update version to 2.021 across all relevant files and adjust references
- fix: adjust task options button positioning to avoid clipping and improve visibility
- feat: update version to 2.02 across all relevant files and adjust references
- fix: add z-index and position to task hover effect for proper stacking
- feat: update version to 2.019 across all relevant files and adjust references
- fix: add z-index to high-priority task in dark mode for proper stacking
- feat: update version to 2.018 across all relevant files and adjust references
- fix: remove z-index from complete all button to prevent options menu overlap
- feat: update version to 2.017 across all relevant files and adjust references
- fix: adjust z-index for input focus styles in dark mode
- feat: update version to 2.016 across all relevant files and adjust references
- fix: add z-index to input focus styles in dark mode
- feat: update version to 2.015 across all relevant files and adjust references
- fix: add z-index to input focus styles in dark mode
- feat: update version to 2.014 across all relevant files and adjust references
- fix: remove unnecessary !important from z-index in dark mode styles
- feat: update version to 2.013 across all relevant files and adjust references
- feat: adjust progress bar width for improved layout
- feat: update version to 2.012 across all relevant files and adjust references
- feat: adjust max-height for task view on smaller screens for improved performance
- feat: update version to 2.011 across all relevant files and adjust references
- feat: adjust responsive design for help window container on smaller screens
- feat: update version to 2.01 across all relevant files and adjust references
- feat: adjust task view position for better layout on extra small screens
- feat: update version to 2.009 across all relevant files and adjust references
- feat: update Content Security Policy to include cdnjs.cloudflare.com for Font Awesome support
- feat: update version to 2.008 across all relevant files and adjust references
- feat: update button hover states to solid backgrounds for improved visibility
- feat: update version to 2.007 across all relevant files and adjust references
- feat: add localStorage support for celebrated badges and update badge tracking logic
- feat: update version to 2.006 across all relevant files and adjust references
- feat: update button hover states for better emoji visibility in dark mode
- feat: update version to 2.005 across all relevant files and adjust references
- feat: refine high-priority task styling and enhance button contrast for better visibility
- feat: update version to 2.004 across all relevant files and adjust references
- feat: add priority indicator for high-priority tasks with styling and fallback support
- feat: update version to 2.003 across all relevant files and adjust references
- feat: update version to 2.002 across all relevant files and adjust references
- feat: enhance lite version auto-bump to increment by 0.001 with proper formatting
- feat: update version to 2.001 across all relevant files and adjust references
- feat: add support for updating lite CSS files in version updater script
- feat: update version to 2.1 across all relevant files
- feat: update version to 2.0 and adjust copyright year to 2026 across files
- feat: adjust task view position and max-height for improved layout
- feat: update app version to 1.848 and adjust related references across files


## [1.848] - 2026-01-19
- feat: adjust task view position and spacing for improved layout
- feat: adjust positioning and sizing of tasks added count in dark mode
- feat: update app version to 1.847 and adjust related references across files
- feat: adjust position of tasks added count in dark mode


## [1.847] - 2026-01-19
- feat: increase max-height for improved performance on task view and container
- feat: reduce max-height for improved performance on task view and container
- feat: increase max-height for improved performance on task view and container
- feat: adjust max-height for better performance on task view and container
- feat: adjust bottom position of tasks added count in dark mode
- feat: remove mobile responsive centering styles for task list and tasks
- feat: update versioning script to include --lite-only flag for independent lite version updates
- feat: adjust notification position in dark mode for improved visibility
- feat: update app version to 1.846 and adjust related references across files


## [1.846] - 2026-01-19
- feat: add safe area insets for notched devices in body and complete all button styles
- feat: increase minimum height for complete all button and help window for improved usability
- feat: update app version to 1.845 and adjust related references across files


## [1.845] - 2026-01-19
- feat: reposition notifications in dark mode for better visibility
- feat: update app version to 1.844 and adjust related references across files


## [1.844] - 2026-01-19
- feat: reduce minimum height for complete all button and help window in default theme
- feat: update notification system to use mc-toast and remove legacy lite-toast styles
- feat: update app version to 1.843 and adjust related references across files


## [1.843] - 2026-01-19
- feat: adjust padding for complete all button in default theme
- feat: update app version to 1.842 across documentation, manifest, and styles


## [1.842] - 2026-01-19
- feat: update feedback form action to Web3Forms and add hidden fields for access key and subject
- feat: update app version to 1.841 across documentation, manifest, and styles


## [1.841] - 2026-01-19
- feat: adjust button padding in dark mode for improved layout
- feat: update app version to 1.840 across documentation, manifest, and styles
- feat: update button background color in dark mode


## [1.840] - 2026-01-19
- feat: update app version to 1.839 across documentation, manifest, and styles


## [1.839] - 2026-01-19
- feat: implement reload cooldown to prevent perpetual reload loops in service worker
- feat: update app version to 1.838 across documentation, manifest, and styles


## [1.838] - 2026-01-19
- feat: save undo state before changing task priority and completion
- feat: update app version to 1.837 across documentation, manifest, and styles


## [1.837] - 2026-01-19
- feat: implement lite toast notifications and enhance styles for better visibility
- feat: update app version to 1.836 across documentation, manifest, and styles


## [1.836] - 2026-01-19
- feat: enhance task state management and update undo/redo button styles
- feat: update app version to 1.835 across documentation, manifest, and styles


## [1.835] - 2026-01-19
- feat: add feedback modal for user suggestions and bug reports
- feat: update app version to 1.834 across documentation, manifest, and styles
- feat: enhance mouse drag support and adjust styles for improved UI responsiveness


## [1.834] - 2026-01-18
- feat: update app version to 1.833 across documentation, manifest, and styles


## [1.833] - 2026-01-18
- feat: add screen reader support and toast/modal styles for improved accessibility and user notifications
- feat: update app version to 1.832 across documentation, manifest, and styles


## [1.832] - 2026-01-18
- feat: adjust styles for complete all button and quick help toggle for improved usability
- feat: update app version to 1.831 across documentation, manifest, and styles


## [1.831] - 2026-01-18
- feat: enhance layout and styling of stats panel and task container for improved usability
- feat: update app version to 1.830 across documentation, manifest, and styles


## [1.830] - 2026-01-18
- feat: update add task button styles for a more understated appearance and adjust toast position
- feat: update app version to 1.829 across documentation, manifest, and styles


## [1.829] - 2026-01-18
- feat: enhance task view and modal styles for improved usability
- feat: update app version to 1.828 across documentation, manifest, and styles
- feat: replace save function with autoSave in task modal and update button styles for better visibility


## [1.828] - 2026-01-18
- feat: update app version to 1.827 across documentation, manifest, and styles
- feat: implement add task modal system and enhance task management features


## [1.827] - 2026-01-18
- feat: update app version to 1.826 across documentation, manifest, and styles


## [1.826] - 2026-01-18
- feat: update documentation for version 2.1, including new features and improvements
- feat: update app version to 1.825 across documentation, manifest, and styles


## [1.825] - 2026-01-18
- feat: update documentation for version 1.811, including new features and improvements
- feat: update app version to 1.824 across documentation, manifest, and styles


## [1.824] - 2026-01-18
- feat: update preview section background color in preferences manager
- feat: update app version to 1.823 across documentation, manifest, and styles


## [1.823] - 2026-01-18
- feat: update mini-modal button background to a gradient and improve text color for better visibility
- feat: update app version to 1.822 across documentation, manifest, and styles
- feat: update mini-modal button background to use a gradient for improved aesthetics


## [1.822] - 2026-01-18
- feat: update app version to 1.821 across documentation, manifest, and styles


## [1.821] - 2026-01-18
- feat: update personalization button icon for improved visual clarity
- feat: update CHANGELOG for version 1.820 with new features and improvements
- feat: update app version to 1.820 across documentation, manifest, and styles


## [1.820] - 2026-01-18
- feat: reposition and style personalization button for improved accessibility
- feat: update app version to 1.819 across documentation, manifest, and styles


## [1.819] - 2026-01-18
- feat: add personalization button for quick access to color customization
- feat: enhance dark mode button styles for improved aesthetics and visibility
- feat: update app version to 1.818 across documentation, manifest, and styles


## [1.818] - 2026-01-18
- feat: update dark mode button styles for improved visibility


## [1.817] - 2026-01-18
- feat: update app version to 1.816 across documentation, manifest, and styles


## [1.816] - 2026-01-18
- feat: add message display for cleared tasks in help window


## [1.815] - 2026-01-18
- feat: update app version to 1.814 across documentation, manifest, and styles


## [1.814] - 2026-01-18
- feat: update background color for loading screen and adjust iOS status bar color handling
- feat: update app version to 1.813 across documentation, manifest, and styles


## [1.813] - 2026-01-18
- feat: update body background color for iOS black-translucent status bar compatibility
- feat: update app version to 1.812 across documentation, manifest, and styles


## [1.812] - 2026-01-18
- feat: update status bar style to black-translucent and adjust theme color for improved visibility
- feat: update app version to 1.811 across documentation, manifest, and styles
- feat: update status bar style to solid black for improved visibility on iOS


## [1.811] - 2026-01-18
- feat: update app version to 1.810 across documentation, manifest, and styles


## [1.810] - 2026-01-18
- feat: update theme color management for improved status bar visibility and customization
- feat: update app version to 1.809 across documentation, manifest, and styles


## [1.809] - 2026-01-18
- feat: enhance color selection logic in PreferencesManager for improved customization
- feat: update app version to 1.808 across documentation, manifest, and styles


## [1.808] - 2026-01-18
- feat: update status bar style for iOS and ensure app background color is applied
- feat: update app version to 1.807 across documentation, manifest, and styles


## [1.807] - 2026-01-18
- feat: update status bar style to match theme color for improved iOS appearance
- feat: update app version to 1.806 across documentation, manifest, and styles


## [1.806] - 2026-01-18
- feat: initialize theme color on startup and update for default theme
- feat: update app version to 1.805 across documentation, manifest, and styles
- feat: enhance theme color management in PreferencesManager for better responsiveness


## [1.805] - 2026-01-18
- feat: update app version to 1.804 across documentation, manifest, and styles


## [1.804] - 2026-01-18
- feat: add new landscape images and enhance help window layout for better responsiveness
- feat: update app version to 1.803 across documentation, manifest, and styles


## [1.803] - 2026-01-18
- feat: enhance dark mode handling and update background gradient opacity
- feat: update app version to 1.802 across documentation, manifest, and styles
- feat: update CHANGELOG for version 1.802 with new features and app version updates


## [1.802] - 2026-01-18
- feat: add pattern color customization and update background handling in preferences
- feat: update app version to 1.801 across documentation, manifest, and styles


## [1.801] - 2026-01-18
- feat: add background image visibility toggle in preferences
- feat: update app version to 1.800 across documentation, manifest, and styles


## [1.800] - 2026-01-18
- feat: enhance progress bar styling and adjust z-index for stats panel button
- feat: update app version to 1.799 across documentation, manifest, and styles


## [1.799] - 2026-01-18
- feat: update background image hint to clarify automatic compression for images over 2MB
- feat: update app version to 1.798 across documentation, manifest, and styles


## [1.798] - 2026-01-18
- feat: add undo cache size tracking and integrate into routine size calculations
- feat: update app version to 1.797 across documentation, manifest, and styles


## [1.797] - 2026-01-18
- feat: add image validation and compression functionality for background uploads


## [1.796] - 2026-01-18
- feat: update app version to 1.795 across documentation, manifest, and styles
- fix: adjust header padding for improved layout and safe area handling


## [1.795] - 2026-01-18
- feat: update app version to 1.794 across documentation, manifest, and styles


## [1.794] - 2026-01-18
- fix: adjust header padding for improved safe area handling
- feat: update app version to 1.793 across documentation, manifest, and styles


## [1.793] - 2026-01-18
- fix: update background SVG opacity for improved visibility
- feat: update app version to 1.792 across documentation, manifest, and styles


## [1.792] - 2026-01-18
- fix: revert app version to 1.790 and update header styles for improved layout
- feat: update app version to 1.791 across documentation, manifest, and styles
- refactor: remove automated tests tab fix script and related references


## [1.791] - 2026-01-18
- feat: update app version to 1.790 across documentation, manifest, and styles


## [1.790] - 2026-01-18
- refactor: update logging for state synchronization and mode initialization in ModeManager
- feat: update app version to 1.789 across documentation, manifest, and styles


## [1.789] - 2026-01-17
- feat: implement self-hosted Poppins font and update security policies
- feat: update app version to 1.788 across documentation, manifest, and styles


## [1.788] - 2026-01-17
- feat: update loader bar animation to use scale transform for smoother transitions
- feat: update app version to 1.787 across documentation, manifest, and styles


## [1.787] - 2026-01-17
- feat: enhance core readiness check before task loading in appInit


## [1.786] - 2026-01-17
- feat: update app version to 1.785 across documentation, manifest, and styles


## [1.785] - 2026-01-17
- feat: update initialSetup calls to await for proper async handling in migrationManager and appInit
- feat: update app version to 1.784 across documentation, manifest, and styles


## [1.784] - 2026-01-17
- feat: improve recurring indicator alignment and styling for task text
- feat: add recurring indicator styles for mobile alignment
- feat: update app version to 1.783 across documentation, manifest, and styles
- feat: adjust recurring task styles for better alignment and spacing


## [1.783] - 2026-01-17
- feat: update app version to 1.782 across documentation, manifest, and styles


## [1.782] - 2026-01-17
- feat: enhance loading feedback during orchestrator startup
- feat: update app version to 1.781 across documentation, manifest, and styles


## [1.781] - 2026-01-17
- feat: implement app loading state to prevent CLS during boot
- feat: update app version to 1.780 across documentation, manifest, and styles


## [1.780] - 2026-01-17
- feat: refactor display handling for onboarding and completed tasks sections
- feat: add critical CSS for onboarding state to prevent CLS
- feat: update app version to 1.779 across documentation, manifest, and styles


## [1.779] - 2026-01-17
- feat: adjust max-height values in task list and task view to improve layout
- feat: update app version to 1.778 across documentation, manifest, and styles


## [1.778] - 2026-01-17
- feat: adjust max-height of task list to improve layout and prevent CLS
- feat: implement visibility:hidden for task input to reserve space and prevent CLS
- feat: update app version to 1.777 across documentation, manifest, and styles


## [1.777] - 2026-01-17
- feat: reserve space in task list and title to prevent CLS during data loading
- feat: update app version to 1.776 across documentation, manifest, and styles


## [1.776] - 2026-01-17
- feat: update link text from 'Learn More' to 'About miniCycle' for clarity
- feat: update app version to 1.775 across documentation, manifest, and styles


## [1.775] - 2026-01-17
- feat: update font family to Poppins and add fixed header styles
- feat: update app version to 1.774 across documentation, manifest, and styles


## [1.774] - 2026-01-17
- chore: clean up empty code change sections in the changes log
- feat: update app version to 1.773 across documentation, manifest, and styles


## [1.773] - 2026-01-17
- chore: update last updated dates and version references across documentation
- feat: update app version to 1.772 across documentation, manifest, and styles
- refactor: replace document-level event handlers with instance methods in DragDropManager and HelpWindowManager


## [1.772] - 2026-01-17
- feat: expand developer profile with insights on strategic depth, micro-patience, and internal tools
- feat: update app version to 1.771 across documentation, manifest, and styles


## [1.771] - 2026-01-17
- feat: add documentation for Background Pattern system and update index
- feat: update app version to 1.770 across documentation, manifest, and styles


## [1.770] - 2026-01-17
- feat: add media query for delayed arrow visibility on desktop
- feat: update app version to 1.769 across documentation, manifest, and styles


## [1.769] - 2026-01-17
- feat: enhance UI elements with improved background styles and transitions
- feat: update app version to 1.768 across documentation, manifest, and styles


## [1.768] - 2026-01-17
- feat: implement background personalization features including image upload and pattern toggle
- feat: add routine_list image asset for enhanced UI
- feat: update app version to 1.767 across documentation, manifest, and styles


## [1.768] - 2026-01-17
- feat: add background pattern toggle in personalization modal
- feat: add custom background image upload with IndexedDB storage (max 2MB)
- feat: add background image display modes (cover, center, tile)
- feat: add image preview and remove functionality in personalization
- docs: update USER_GUIDE.md with background pattern and image documentation
- docs: update FEATURE_LIST.md with new background personalization features
- docs: update QUICK_REFERENCE.md with background personalization code examples
- docs: update FAQ.md with customization and background image questions
- docs: update STORAGE_MANAGEMENT.md with IndexedDB usage documentation


## [1.767] - 2026-01-17
- feat: update help window styles for improved visibility and aesthetics
- feat: update CHANGELOG for version 1.766 with new features and improvements
- feat: update app version to 1.766 across documentation, manifest, and styles


## [1.766] - 2026-01-17
- feat: add triggerLogoScan functionality and enhance logo effects for task clearing
- feat: increase max-width for mode selector to improve usability
- feat: update version to 1.765 and reflect changes in documentation, manifest, and styles


## [1.765] - 2026-01-17
- feat: enhance theme presets and update milestone progress text for clarity
- feat: update version to 1.764 and reflect changes in documentation, manifest, and styles


## [1.764] - 2026-01-17
- feat: update copyright year to 2026 across all relevant files
- feat: update version to 1.763 and reflect changes in documentation, manifest, and styles
- feat: update title bar styles for mobile to remove background and box shadow


## [1.763] - 2026-01-17
- feat: update version to 1.762 and reflect changes in documentation, manifest, and styles
- feat: adjust mode selector styles for improved accessibility on smaller screens


## [1.762] - 2026-01-17
- feat: update version to 1.761 and reflect changes in documentation, manifest, and styles


## [1.761] - 2026-01-17
- feat: update version to 1.760 and reflect changes in documentation, manifest, and styles


## [1.760] - 2026-01-17
- feat: enhance preferences preview section styling for better visibility and layout
- feat: update version to 1.759 and reflect changes in documentation, manifest, and styles


## [1.759] - 2026-01-17
- feat: implement load and save functionality for collapsed section states in preferences manager
- feat: update version to 1.758 and reflect changes in documentation, manifest, and styles


## [1.758] - 2026-01-17
- feat: increase MAX_DYNAMIC_ENTRIES to 300 and implement debounced cache trimming
- feat: update version to 1.757 and reflect changes in documentation, manifest, and styles


## [1.757] - 2026-01-17
- feat: add waitForServiceWorker function to ensure service worker readiness before module imports
- feat: update version to 1.756 and reflect changes in documentation, manifest, and styles


## [1.756] - 2026-01-17
- feat: remove temporary network-only fetch logic for JS files to improve caching strategy
- feat: update version to 1.755 and reflect changes in documentation, manifest, and styles


## [1.755] - 2026-01-16
- feat: improve task input styling for better layout and responsiveness
- feat: update version to 1.754 and reflect changes in documentation, manifest, and styles


## [1.754] - 2026-01-16
- feat: implement version verification for service worker updates to address caching issues in iOS PWAs
- feat: update version to 1.753 and reflect changes in documentation, manifest, and styles


## [1.753] - 2026-01-16
- feat: implement temporary network-only fetch strategy for JS files to address Safari caching issues
- feat: update version to 1.752 and reflect changes in documentation, manifest, and styles


## [1.752] - 2026-01-16
- feat: temporarily disable modulepreload due to duplicate instance issue with versioned URLs
- feat: update version to 1.751 and reflect changes in documentation, manifest, and styles


## [1.751] - 2026-01-16
- feat: enhance loadDependencies function with error handling and logging for module imports
- feat: update version to 1.750 and reflect changes in documentation, manifest, and styles


## [1.750] - 2026-01-16
- feat: implement dynamic imports with version parameters to resolve Safari memory cache issues
- feat: update version to 1.749 and reflect changes in documentation, manifest, and styles


## [1.749] - 2026-01-16
- feat: update caching headers for JavaScript files to improve Safari compatibility
- feat: update version to 1.748 and reflect changes in documentation, manifest, and styles


## [1.748] - 2026-01-16
- feat: implement Safari cache prevention measures in headers and clean up cache-buster URL
- feat: update version to 1.747 and reflect changes in documentation, manifest, and styles


## [1.747] - 2026-01-16
- feat: implement automatic cache clearing on version change to prevent stale content
- feat: update version to 1.746 and reflect changes in documentation, manifest, and styles


## [1.746] - 2026-01-16
- feat: add automatic cache integrity check to clear stale browser cache


## [1.745] - 2026-01-16
- feat: update version to 1.744 and reflect changes in documentation, manifest, and styles


## [1.744] - 2026-01-16
- feat: add Cache-Control headers for JavaScript modules to ensure revalidation
- feat: update version to 1.743 and reflect changes in documentation, manifest, and styles


## [1.743] - 2026-01-16
- feat: improve error handling for offline module loading in service worker
- feat: update version to 1.742 and reflect changes in documentation, manifest, and styles


## [1.742] - 2026-01-16
- feat: enhance service worker version mismatch detection and logging
- feat: update version to 1.741 and reflect changes in documentation, manifest, and styles


## [1.741] - 2026-01-16
- feat: update constants module import to include versioning for cache busting
- feat: update version to 1.740 and reflect changes in documentation, manifest, and styles


## [1.740] - 2026-01-16
- feat: enhance version mismatch detection and optimize network-first strategy for static imports
- feat: update version to 1.739 and reflect changes in documentation, manifest, and styles


## [1.739] - 2026-01-16
- feat: enhance service worker with version mismatch detection and optimize network-first strategy
- feat: update version to 1.738 and reflect changes in documentation, manifest, and styles


## [1.738] - 2026-01-16
- feat: update version to 1.737 and reflect changes in documentation, manifest, and styles
- feat: update version to 1.736 and reflect changes in documentation, manifest, and styles
- feat: enhance service worker with iOS optimizations and fetch timeout handling


## [1.737] - 2026-01-16
- feat: update version to 1.736 and reflect changes in documentation, manifest, and styles
- feat: enhance service worker with iOS optimizations and fetch timeout handling


## [1.736] - 2026-01-16
- feat: update version to 1.735 and reflect changes in documentation, manifest, and styles


## [1.735] - 2026-01-16
- feat: enhance boot-critical files for improved offline functionality
- feat: update version to 1.734 and reflect changes in documentation, manifest, and styles


## [1.734] - 2026-01-15
- feat: update version to 1.733 and reflect changes in documentation, manifest, and styles


## [1.733] - 2026-01-15
- feat: enhance service worker with additional boot-critical and CSS files for offline support
- feat: update version to 1.732 and enhance related documentation and scripts


## [1.730] - 2026-01-15
- feat: Enhance documentation and metrics tracking
- Update documentation and module statistics for miniCycle version 1.729
- feat: add Contextual Theme System plan and update documentation
- feat: update version to 1.729 and modify changelog for new features
- feat: update version display logic to use globalThis.APP_VERSION for consistency
- Updated App Settings Group Description


## [1.729] - 2026-01-14
- feat: update documentation for version 1.684+, add personalization section, and enhance feature list
- feat: update version to 1.728 and modify changelog for new features


## [1.728] - 2026-01-13
- feat: enhance pull-to-refresh functionality and improve modal styles for better user experience
- feat: update version to 1.727 and modify changelog for new features


## [1.727] - 2026-01-13
- feat: implement collapsible sections in settings UI and enhance styles for better usability
- feat: update version to 1.726 and modify changelog for new features


## [1.726] - 2026-01-13
- feat: update Manual Cycle Mode emoji representation across documentation and UI
- feat: update version to 1.725 and modify changelog for new features
- feat: improve button styles and layout for better user experience


## [1.725] - 2026-01-13
- feat: update version to 1.724 and modify changelog for new features


## [1.724] - 2026-01-13
- feat: update preferences modal for improved responsiveness and rename sections
- feat: enhance task actions menu and reorganize app settings section


## [1.723] - 2026-01-13
- feat: update version to 1.722 and modify changelog for new features


## [1.722] - 2026-01-13
- feat: Add custom preference colors for various components in the default theme
- feat: update version to 1.721 and modify changelog for new features


## [1.721] - 2026-01-12
- feat: add preferences modal for task list color customization
- feat: implement CSS variables for menu styles and add dark mode support
- feat: update version to 1.720 across changelog, manifest, HTML, CSS, and JS files


## [1.720] - 2026-01-12
- feat: add collapsible mode description toggle with persistence
- feat: update version to 1.719 across changelog, manifest, HTML, CSS, and JS files
- feat: add staggered animations for task reset and clear actions


## [1.719] - 2026-01-12
- feat: update version to 1.718 across changelog, manifest, HTML, CSS, and JS files


## [1.718] - 2026-01-12
- feat: reorganize menu layout into sections and add recurring task management features
- feat: update version to 1.717 across changelog, manifest, HTML, CSS, and JS files
- feat: enhance about modal design and update mode descriptions for clarity


## [1.717] - 2026-01-12
- feat: update version to 1.716 across changelog, manifest, HTML, CSS, and JS files


## [1.716] - 2026-01-12
- refactor: simplify undo/redo button handling and remove completed task styles
- feat: update version to 1.715 across changelog, manifest, HTML, CSS, and JS files


## [1.715] - 2026-01-12
- feat: replace Font Awesome with inline SVG icons and update styles for better performance and consistency
- feat: update version to 1.714 across changelog, manifest, HTML, CSS, and JS files


## [1.714] - 2026-01-12
- Refactor icon styles and task button appearance
- feat: update version to 1.713 across changelog, manifest, HTML, CSS, and JS files


## [1.713] - 2026-01-11
- feat: enhance task button styles for better icon alignment and responsiveness
- feat: update version to 1.712 across changelog, manifest, HTML, CSS, and JS files


## [1.712] - 2026-01-11
- feat: Replace Font Awesome icons with inline SVGs for improved performance
- feat: update version to 1.711 across changelog, manifest, HTML, CSS, and JS files


## [1.711] - 2026-01-11
- feat: add iPhone-specific adjustments for task card margin
- feat: update version to 1.710 across changelog, manifest, HTML, CSS, and JS files


## [1.710] - 2026-01-11
- feat: update theme color for consistency and add mobile adjustments for task input
- feat: update version to 1.709 across changelog, manifest, HTML, CSS, and JS files
- feat: update service worker to use network-first for CSS, ensuring fresh styles for iOS PWA


## [1.709] - 2026-01-11
- feat: update version to 1.708 across changelog, manifest, HTML, CSS, and JS files


## [1.708] - 2026-01-11
- feat: update CSS @import statements to include versioning parameters
- feat: add '/styles/' to NETWORK_FIRST_PATTERNS for fresh CSS imports
- feat: update version to 1.707 across changelog, manifest, HTML, and version files


## [1.707] - 2026-01-11
- feat: adjust mobile header breakpoint to 868px and update styles
- feat: update version to 1.706 across changelog, manifest, HTML, and version files


## [1.706] - 2026-01-11
- feat: adjust margin-top for fixed header in responsive layouts
- feat: update version to 1.705 across changelog, manifest, HTML, and version files


## [1.705] - 2026-01-11
- feat: update cache version to 499, adjust header margin, and clean up stats panel preference handling
- feat: update version to 1.704 across changelog, manifest, HTML, and version files


## [1.704] - 2026-01-11
- feat: refactor styles across components, consolidate onboarding and modal styles, and enhance task input layout
- feat: update version to 1.703 across changelog, manifest, HTML, and version files


## [1.703] - 2026-01-10
- feat: update version to 1.702 across changelog, manifest, HTML, and version files


## [1.702] - 2026-01-10
- feat: refine CSS loading strategy and update boot-critical files in service worker
- feat: update version to 1.701 across changelog, manifest, HTML, and version files
- feat: preload critical CSS files and refine network-first strategy in service worker


## [1.701] - 2026-01-10
- feat: update version to 1.700 across changelog, manifest, HTML, and version files


## [1.700] - 2026-01-10
- feat: implement network-first strategy for boot-critical files in service worker
- feat: update version to 1.699 across changelog, manifest, HTML, and service worker


## [1.699] - 2026-01-10
- feat: update changelog for version 1.698 with loader bar width adjustment and cache validation improvements
- feat: update version to 1.698 across manifest, HTML, and version files


## [1.698] - 2026-01-10
- feat: update loader bar width and improve cache response validation in service worker
- feat: update version to 1.696 in manifest, HTML, and version files


## [1.697] - 2026-01-10
- feat: update version to 1.695 and reflect changes in changelog, manifest, HTML, and version files


## [1.695] - 2026-01-10
- feat: enhance service worker with navigation preload and improved caching strategies
- feat: restructure header for cleaner architecture and improve visual polish
- feat: update version to 1.694 and reflect changes in changelog, manifest, HTML, and version files


## [1.694] - 2026-01-10
- feat: update version to 1.693 and reflect changes in changelog, manifest, HTML, and version files


## [1.693] - 2026-01-09
- feat: Add dark mode support and responsive utilities
- feat: integrate CSS variables for theme management and update theme application logic
- feat: add theme management system with multiple themes and CSS variable integration
- feat: enhance theme documentation with Theme Architecture and Theme Creation Guide
- Add CSS Refactor Plan document outlining phased approach for miniCycle styles
- feat: add Service Worker Optimization Plan to improve PWA performance and caching strategy
- feat: update version to 1.692 and reflect changes in changelog, manifest, HTML, and version files


## [1.692] - 2026-01-09
- feat: implement network-first strategy for JS/CSS with offline fallback in service worker
- feat: update version to 1.691 and reflect changes in changelog, manifest, HTML, and version files


## [1.691] - 2026-01-09
- feat: update manifest and service worker for improved file paths and caching strategy


## [1.690] - 2026-01-09
- feat: update version to 1.689 and reflect changes in changelog, manifest, HTML, and version files


## [1.689] - 2026-01-09
- feat: enhance task recreation logic to retain historical records in cleared tasks
- feat: update version to 1.688 and reflect changes in changelog, manifest, and HTML files


## [1.688] - 2026-01-08
- feat: add extra bottom padding to button styles for better spacing with undo buttons
- feat: update schema documentation to reflect new stats panel and cleared tasks tracking
- feat: update version to 1.687 and enhance changelog with new features


## [1.687] - 2026-01-07
- feat: implement Gesture Panel Manager for multi-platform input handling


## [1.686] - 2026-01-07
- feat: Update UI design to use buttons for modals instead of inline sections and document architecture details
- feat: Add implementation tracker for History, Cleared Tasks, and Achievement System
- feat: Rename Archived Tasks to Cleared Tasks and update related documentation
- feat: Update version to 1.685 and enhance changelog with new features


## [1.685] - 2026-01-05
- feat: Add History, Archived Tasks, and Achievement System Plan documentation
- feat: Update schema documentation to version 1.684 with enhanced metadata and structure


## [1.684] - 2026-01-05
- feat: Enhance storage management with estimated tracking and UI updates


## [1.683] - 2026-01-05
- feat: Update version to 1.682 and enhance changelog with new features


## [1.682] - 2026-01-05
- feat: Enhance inline editing for renaming miniCycles and update styles for better user interaction


## [1.681] - 2026-01-05
- feat: Update version to 1.680 and enhance changelog with new features


## [1.680] - 2026-01-05
- feat: Update routine modes with emoji indicators and enhance user interface elements
- feat: Enhance routine management with sorting and filtering controls, update developer profile, and add new assets


## [1.679] - 2026-01-05
- feat: Update version to 1.678 and enhance changelog with new features


## [1.678] - 2026-01-05
- feat(undoRedo): Implement localStorage caching for undo/redo stacks
- feat: Add lazy loading flags for undo/redo tests


## [1.677] - 2026-01-05
- feat: Bump version to 1.676 and implement lazy loading for undo history


## [1.676] - 2026-01-05
- feat: Update developer profile to emphasize craft over revenue and highlight project evolution
- feat: Bump version to 1.675 and enhance interrupted test recovery process


## [1.675] - 2026-01-04
- feat: Update documentation and implement interrupted test recovery


## [1.674] - 2026-01-04
- feat: Enhance routine management and testing framework


## [1.673] - 2026-01-04
- feat: Bump version to 1.672 and update related files


## [1.672] - 2026-01-04
- feat: Implement localStorage backup and restoration for interrupted tests
- feat: Add interactive localStorage viewer and enhance testing modal UI


## [1.671] - 2026-01-04
- feat: add results area resize functionality and save height to AppState


## [1.670] - 2026-01-04
- fix: update initial visibility state for task input during onboarding


## [1.669] - 2026-01-04
- feat: update onboarding placeholder text and enhance task area visibility during onboarding


## [1.668] - 2026-01-04
- chore: update version to 1.667 in manifest, HTML, package, and version files
- feat: implement onboarding placeholder and hide task area during onboarding


## [1.667] - 2026-01-04
- chore: update version to 1.666 in changelog, manifest, HTML, and version files


## [1.666] - 2026-01-04
- feat: remove ModuleLoader toggle from testing modal and update dependencies for notifications
- chore: update version to 1.665 in changelog, manifest, HTML, and version files; adjust backupManager loading in module manifests


## [1.665] - 2026-01-04
- feat: add lazy resolution for backupManager in module dependencies
- feat: add structuredClone polyfill for Safari and implement multi-tab sync in state management


## [1.664] - 2026-01-04
- feat: update backupManager references to use consistent casing in testing modal
- chore: update version to 1.663 in changelog, manifest, HTML, and version files


## [1.663] - 2026-01-04
- feat: implement session and test backup functionality with retention policies
- chore: update version to 1.662 in changelog, manifest, HTML, and version files


## [1.662] - 2026-01-03
- feat: add 'miniCycle_backups' to IndexedDB cleanup for test isolation
- feat: add visibility cleanup for drag state and improve warning handling for missing dependencies


## [1.661] - 2026-01-03
- chore: update version to 1.660 in manifest, HTML, and version files; adjust iframe dimensions in testing modal
- chore: update version to 1.660 in changelog, manifest, HTML, and version files; add timeout handling in module tests


## [1.660] - 2026-01-03
- chore: update version to 1.659 in changelog, manifest, HTML, and version files; add timeout handling in module tests


## [1.659] - 2026-01-03
- chore: update version to 1.658 in changelog, manifest, HTML, and version files; add timeout handling in IndexedDB functions


## [1.658] - 2026-01-03
- feat: implement cache busting for dynamic imports in test files


## [1.657] - 2026-01-03
- chore: update version to 1.656 in changelog, manifest, HTML, and version files


## [1.656] - 2026-01-03
- feat: clear localStorage before tests for a clean environment
- feat: implement dynamic imports for appState module with cache busting


## [1.655] - 2026-01-03
- chore: update version to 1.654 in changelog, manifest, HTML, and version files
- feat: implement dynamic imports with cache busting in test files


## [1.654] - 2026-01-03
- chore: update version to 1.653 in manifest, HTML, package, and version files
- feat: implement cache-busting for dynamic imports in recurring panel tests


## [1.653] - 2026-01-03
- chore: update version to 1.652 in changelog, manifest, HTML, and version files


## [1.652] - 2026-01-03
- fix: update X-Frame-Options header to SAMEORIGIN for improved security
- chore: update version to 1.651 in changelog, manifest, HTML, and version files


## [1.651] - 2026-01-03
- feat: Update testing modal and data analysis functions


## [1.650] - 2026-01-03
- chore: update version to 1.649 in changelog, manifest, HTML, and version files


## [1.649] - 2026-01-02
- refactor: update notification formatting to use new line characters for better readability
- chore: update version to 1.648 in changelog, manifest, HTML, and version files


## [1.648] - 2026-01-02
- feat: add showTaskInput setting and update task input visibility logic
- chore: update version to 1.647 in changelog, manifest, HTML, and version files


## [1.647] - 2026-01-02
- Refactor TaskDOMManager: Extract DOM patching logic to TaskDOMPatch module
- chore: update version to 1.646 in changelog, manifest, HTML, and version files


## [1.646] - 2026-01-02
- refactor: enhance module documentation with detailed features and versioning
- chore: update version to 1.645 in changelog, manifest, HTML, and version files


## [1.645] - 2026-01-02
- refactor: update module documentation and improve clarity across core and feature modules
- chore: update version to 1.644 in changelog, manifest, HTML, and version files


## [1.644] - 2026-01-02
- feat: enhance documentation with examples and type definitions across multiple modules
- chore: update version to 1.643 in changelog, manifest, HTML, and version files


## [1.643] - 2026-01-02
- Refactor module imports and update documentation for modularization changes
- docs: update developer documentation to reflect completion of DI overhaul and module independence
- chore: update version to 1.642 in manifest, HTML, package, and version files
- chore: update changelog for version 1.642 with new features and version refresh


## [1.642] - 2026-01-02
- feat: add syncModeFromToggles functionality to moduleLoader and routineLoader
- chore: update version to 1.641 and refresh related files


## [1.641] - 2026-01-02
- feat: add warning for multiple file imports in cycleImportManager
- chore: update version to 1.640 and refresh related files


## [1.640] - 2026-01-02
- refactor: Enhance module documentation and add type definitions
- docs: update FAQ for version 1.625+ and improve clarity on routines
- chore: update version to 1.639 and refresh changelog


## [1.639] - 2026-01-02
- Implement feature X to enhance user experience and optimize performance
- feat: Add link to try Lite version in product page
- feat: Update sidebar and documentation for folder structure refactor
- Update documentation to reflect changes in module count and test coverage
- chore: update version to 1.638 and refresh changelog


## [1.638] - 2026-01-02
- feat: update .gitignore to ignore subdirectories in docs/archive
- Add miniCycle modularization lessons learned and recurring modules integration guide
- chore: remove SonarCloud analysis workflow file
- feat: configure SonarCloud analysis with project and organization keys, source directory, and exclusions
- chore: update version to 1.637 and refresh changelog


## [1.637] - 2026-01-02
- feat: add simple hash function for stable ID generation and duplicate detection in notifications
- chore: update version to 1.636 and refresh changelog


## [1.636] - 2026-01-02
- feat: enhance notification tests with dependency injection and duplicate check
- chore: fix punctuation in version update for changelog
- chore: update version to 1.635 and refresh changelog


## [1.635] - 2026-01-02
- feat: add Playwright-based test and performance benchmark runners
- chore: add ESLint configuration and scripts for linting
- chore: update version to 1.634 and refresh changelog.


## [1.634] - 2026-01-02
- chore: update version to 1.633 and refresh changelog


## [1.633] - 2026-01-02
- Refactor tests for improved dependency management and validation
- chore: update version to 1.632 and refresh changelog


## [1.632] - 2026-01-02
- feat: add storage refresh button and quota detection improvements
- refactor: enhance boot sequence progress updates and add update check


## [1.631] - 2026-01-02
- chore: update version to 1.630 and refresh changelog


## [1.630] - 2026-01-02
- refactor: update footer links for clarity and consistency
- chore: update version to 1.629 and refresh changelog


## [1.629] - 2026-01-02
- refactor: update service worker log messages for consistency
- chore: update version to 1.628 and refresh changelog


## [1.628] - 2026-01-02
- chore: update version to 1.627 and refresh changelog


## [1.627] - 2026-01-02
- chore: update version to 1.626 and refresh changelog


## [1.626] - 2026-01-02
- Refactor code structure for improved readability and maintainability
- chore: update version to 1.625 and refresh changelog


## [1.625] - 2026-01-02
- changed phot size in what is minicycle
- updated photos


## [1.624] - 2026-01-02
- added many photos
- fix: adjust mobile task card margin for improved spacing
- feat: add copyright authorship statement for potential registration
- chore: update version to 1.623 in manifest, HTML, and version files; enhance changelog fix: adjust mobile task card margin for improved spacing


## [1.623] - 2026-01-01
- fix: adjust mobile task card margin for improved spacing


## [1.622] - 2026-01-01
- chore: update version to 1.621 in manifest, HTML, and version files; enhance changelog


## [1.621] - 2026-01-01
- feat: adjust mobile task card max-height for improved layout
- chore: update version to 1.620 in manifest, HTML, and version files; enhance changelog
- feat: adjust mobile task card max-height for improved layout


## [1.620] - 2025-12-31
- chore: update version to 1.619 in manifest, HTML, and version files; enhance changelog feat: adjust mobile task card max-height for improved layout


## [1.619] - 2025-12-31
- feat: implement desktop-only max-height rules for task cards to improve layout


## [1.618] - 2025-12-31
- chore: update version to 1.617 in manifest, HTML, and version files; enhance changelog


## [1.617] - 2025-12-31
- feat: add extra bottom padding for mobile to improve layout
- chore: update version to 1.616 in manifest, HTML, and version files; enhance changelog


## [1.616] - 2025-12-31
- feat: adjust mobile task card max-height for improved layout on iOS Safari
- chore: update version to 1.615 in manifest, HTML, and version files; enhance changelog


## [1.615] - 2025-12-31
- feat: update mobile task card constraints for iOS Safari compatibility
- chore: update version to 1.614 in manifest, HTML, and version files; enhance changelog


## [1.614] - 2025-12-31
- feat: adjust mobile task card height constraints for improved visibility
- chore: update version to 1.613 in manifest, HTML, and version files; enhance changelog


## [1.613] - 2025-12-31
- feat: adjust mobile task card height constraints for improved layout
- chore: update version to 1.612 in manifest, HTML, and version files; enhance changelog


## [1.612] - 2025-12-31
- feat: enhance task view responsiveness with dynamic height adjustments and visibility classes
- chore: update version to 1.611 in manifest, HTML, and version files; enhance changelog


## [1.611] - 2025-12-31
- feat: enhance task search functionality with dual rendering paths and visibility updates
- chore: update version to 1.610 in manifest, HTML, and version files; enhance changelog


## [1.610] - 2025-12-30
- feat: implement task search functionality with inline filtering and visibility control
- chore: update version to 1.609 in manifest, HTML, and version files; enhance changelog


## [1.609] - 2025-12-30
- feat: update task descriptions for clarity and add new example routine
- chore: update version to 1.608 in manifest, HTML, and version files; enhance changelog


## [1.608] - 2025-12-30
- feat: add quick actions button and empty state UI; enhance routine creation flow
- chore: update version to 1.607 in manifest, HTML, and version files; enhance changelog


## [1.607] - 2025-12-30
- feat: enhance routine switcher UI with visual indicators and improved styling; update documentation and coding standards
- chore: update version to 1.606 across all relevant files


## [1.606] - 2025-12-30
- feat: add visual mode indicators in routine switcher (🔄 Auto, ✅ 🔄 Manual, 📋 To-Do)
- feat: add routine search bar and storage viewer to switcher modal
- feat: add folder icon button in mode selector banner for quick routine access
- feat: refactor drag & drop to state-based architecture for data consistency
- feat: consistent safeAddEventListener usage across all 60 modules
- feat: implement idle-time saves for improved data durability
- fix: click-outside handler now properly excludes routine switcher button
- fix: update versioning logic to prevent matching non-numeric app version in service worker registration
- style: improve routine switcher button styling (gradient, shadows, hover effects)
- style: enhance Open/Cancel/Import buttons with professional styling
- docs: comprehensive documentation update for December 2025 changes


## [1.605] - 2025-12-29
- feat: implement saving indicator and routine search functionality with UI updates


## [1.604] - 2025-12-29
- Refactor code structure for improved readability and maintainability


## [1.603] - 2025-12-29
- feat: update version to 1.602 across all relevant files for consistency


## [1.600] - 2025-12-29
- feat: refactor exports to use named exports only across multiple modules
- feat: implement collapsible changelog section with dynamic loading
- feat: add changelog section to product page with dynamic loading from CHANGELOG.md
- feat: bump version to 1.599; update related files and cache version for consistency


## [1.599] - 2025-12-29
- feat: update versioning system to use centralized version.js for app and cache versions; enhance service worker for cache management
- chore: clean up CHANGELOG.md by removing outdated entries and maintaining current format


# Changelog

All notable changes to miniCycle will be documented in this file.

