# Chrome Web Store listing — miniCycle (full)

The canonical store description. The Web Store has no API for this text: paste
the block below into the developer dashboard (Store listing → Description)
whenever it changes, and change it HERE first so the repo stays the source.
Plain text only — the dashboard strips formatting; the `•` bullets and ALL-CAPS
headings are the convention that survives. Limit is 16,000 characters.

The WHAT'S NEW block at the end is the one part that changes every upload. The
dashboard has no changelog field and store builds lag the web by several
versions, so it summarises everything since the PREVIOUS store build in one
block (three to six user-facing bullets, app labels not commit lines) and is
rewritten, never appended to. The month line is the maintained signal shoppers
look for; the link carries the full history. A listing edit goes through review
like a package upload, so change this text together with the zip, not between
releases.

Positioning mirrors `web/pages/product.html` (Oct 2026): reusable checklists for
routines and repeatable procedures lead; "lightweight SOP" is a bridge one
section down, never the identity. The body below is the dashboard's wording as
synced from the live listing on 2026-10-28, plus the two FEATURES lines and the
WHAT'S NEW block prepared for the 2.664 upload (2026-11-02).
Published store builds so far: 2.602, then 2.647 (submitted 2026-10-28,
confirmed live). 2.664 was submitted 2026-11-02 with a WHAT'S NEW covering
2.648 - 2.664. The block below was written on 2026-12-07 for the 2.700 upload and
covers 2.665 - 2.700, ASSUMING 2.664 is the last published build (not confirmed
when it was written: if a later build went live, cut what that build's block
already announced). Its first bullet says notices "should" arrive with the side
panel closed, and FEATURES does not claim it at all: MJ had not been able to
confirm that by hand when the block was written. Firm both up once it is
confirmed on a real install.
On 2026-12-21 MJ pasted the listing as it stood in the dashboard: the 2.700
block, with both reminders lines already in their firm form ("arrive even while
the side panel is closed", "Reminders reach you with the side panel closed").
The body below takes that text as what is live. The WHAT'S NEW block was
rewritten the same day for the 2.723 upload and covers 2.701 - 2.723 (Task Timer
and the Plugins window are the lead; FEATURES gained the Task Timer line). Record each
build here as it goes live — the block's boundary is the last PUBLISHED build, not
the last release, and that is the one fact this file cannot derive on its own.
On 2027-01-01 the store page showed "Chrome Edition v2.723", updated December 21,
2026, with the 2.723 block: 2.723 is the last PUBLISHED build. The WHAT'S NEW
block was rewritten that day for the 2.763 upload and covers 2.724 - 2.763 (the
Timer countdown leads; Lite's redesign is not in it — Lite has its own listing
below). The FEATURES Task Timer line now names the Stopwatch and the Timer.

The 2.647 listing went live carrying the automatic-backups bullet in its wrong
form ("a backup file is kept on your device", true only of the iPhone, Android and
desktop builds; on the web and in the extension the backups are listed under Data
Management, ready to restore). The 2.664 block below drops that bullet entirely,
which retires the correction — nothing to carry forward.

Feature names use the app's own labels
(Auto Cycle / Manual Cycle / To-Do Mode, Focus View, Browse Routines, the
vocabulary themes, Personalization > Buttons & Progress) so the listing never
promises something the UI calls something else.

---

miniCycle is a reusable checklist app for routines and repeatable procedures.

miniCycle is for the things you do again and again: morning routines, opening and closing procedures, inspection rounds, workout circuits, study sessions, and cleaning routines.

Build your checklist once and run it repeatedly. In Auto Cycle mode, completing every task resets the checklist, increases your cycle count, and prepares it for the next run. Prefer more control? Choose Manual Cycle or use miniCycle as a traditional to-do list.

That simple loop turns repetition into momentum.

miniCycle opens in Chrome’s side panel, so your routine stays visible beside whatever you’re working on. Check off each step as you complete it, or open the app in a full tab whenever you need more room.

HOW IT WORKS

• Create a routine and add its tasks.
• Choose Auto Cycle, Manual Cycle, or To-Do Mode.
• Check off tasks as you work through the routine.
• Complete cycles to track your consistency, reach milestones, earn achievements, and unlock themes.

FEATURES

• Multiple routines — create and switch between different checklists.
• Browse Routines — open your routines one at a time, as cards or a grid, with search and sorting built in.
• Recurring tasks — schedule tasks daily, weekly, monthly, or with a custom pattern.
• Reminders and due dates — optional notifications that arrive even while the side panel is closed.
• Priorities and customizable task controls.
• Three modes — Auto Cycle, Manual Cycle, and To-Do Mode.
• Focus View — a distraction-reduced workspace for running your routine.
• Stats, history, and achievements that show your progress over time.
• Task Timer — an optional plugin with a Stopwatch and a countdown Timer for each task; your times are kept in History.
• Vocabulary themes that adapt the app for habits, fitness, studying, cleaning, and more.
• Dark mode, high contrast, reduced motion, and adjustable font sizes.
• Keyboard shortcuts — move between routines, open the menu or Settings, and reorder tasks from the keyboard.
• Undo and redo across the app.
• Portable .mcyc routine files — export your routines or import one from a friend or colleague.

AT WORK OR AT HOME

The same kind of checklist that runs a shift inspection or opening procedure can also guide a workout, study session, or household routine.

For individuals and small operations that don’t need full-scale process-management software, miniCycle can also serve as a lightweight standard operating procedure—or SOP—checklist.

PRIVATE BY DESIGN

• No account or sign-up.
• No ads, tracking, or analytics inside the app.
• No cloud storage — your routines, tasks, and progress stay in your browser on your device.
• Works offline.

Privacy focused so your information remains under your control.

WHAT'S NEW (January 2027)

• Task Timer adds a Timer — alongside the Stopwatch, give any task a countdown. Press the hourglass among a task's buttons; at 0:00 miniCycle plays a sound and shows a notice. Set a Default Timer Length in Settings, and see how each Timer went in History.
• Timing that fits you — turn on Start the Next Task Automatically and checking off the task being timed starts the next one. Choose a Time Format (Automatic, 12-hour or 24-hour) for every time miniCycle shows, and a routine's recorded times now travel in its .mcyc file.
• Recurring tasks — a recurring task still on your list is unchecked when it is due again, and the recurring settings form now opens with Repeat and its days, with the rest under More options.
• Focus View and badges — the Task card sums up a finished cycle, and the milestone badges are now drawn: a flame, a flexed arm, books, a broom and a crown.
• Search — each routine keeps its own search, filter and sort, and the list says "No tasks match" when a search hides every task.
• More dependable and easier to read — two tabs saving at the same moment no longer lose a change, Redo survives a reload, and text stays readable under color presets, dark mode and the unlockable themes.

Full changelog: https://minicycle.app/#changelog

---
---

## Permission justifications (dashboard → Privacy practices)

The dashboard asks for one line per permission, and a new permission in an
upload is reviewed against it. Paste these; keep them in step with the manifest
(`web/scripts/build-chrome-full.cjs`).

- **sidePanel** — The toolbar button opens miniCycle in the browser side panel.
- **notifications** (optional) — Shows the reminders and due-date notices the
  user turns on in Settings → Reminders. Requested only when the user switches
  notifications on; never at install.
- **alarms** — Wakes the extension at the time of a reminder or due-date notice
  the user set, so it can be shown while the side panel is closed.
- **storage** — Keeps the text of those upcoming notices on the user's device
  so the extension can show them at the right time. Nothing is synced or sent.
- **Host permission api.web3forms.com** — Sends the feedback form when the user
  submits it. Nothing else is sent anywhere.

# Chrome Web Store listing — miniCycle lite (Chrome Edition)

Same rules as above: paste into the dashboard (Store listing → Description) when
it changes, and change it HERE first. The short summary is NOT pasted — it is the
`description` field in `chrome/lite/manifest.json` (132-character limit):

> A quick, reusable checklist for your repeatable routine. Track your progress in cycles. Three modes.

Lite is ONE checklist — say "your routine", never imply multiple saved lists
(that is the full version's job, pointed to at the end). Button names must match
the Lite UI: Manual Cycle's button is "Start New Cycle", the third mode is "To-Do"
(not "To-Do Mode"), and the square icon is "full screen" (not "Focus Mode").
Stats shows cycles, cleared tasks, progress and badges; it has no completion rate.
Last checked against Chrome Edition v1.7 (Lite 2.118), 2027-01-01.

---

miniCycle Lite is a quick, reusable checklist for routines and repeatable tasks. Keep one checklist in your Chrome toolbar and use it for a morning routine, workout, opening procedure, or any process you repeat.

In Auto Cycle and Manual Cycle modes, completed tasks stay on your checklist and reset for the next run. Auto Cycle resets when you finish every task. Manual Cycle resets when you press Start New Cycle. Prefer a one-off list? Switch to To-Do and clear completed tasks when you're done.

WHAT MAKES IT DIFFERENT

• One checklist, ready to use again and again.
• Three modes for recurring routines or one-off tasks.
• Your cycle count and badges show every completed run.

FEATURES

• Add, edit, reorder, complete, and clear tasks.
• Name your checklist and flag tasks as high priority.
• Undo and redo task changes.
• See your cycle count, cleared tasks, progress, and earned badges in Stats.
• Go full screen to give a long list the whole popup.
• Switch to dark mode.
• Turn on optional sounds.
• Get quick help or send feedback from the extension.

PRIVACY

Your checklist and progress stay in the extension's local storage on your device. There's no account or sign-in, and no tracking or analytics. If you choose to send feedback, your message is sent through Web3Forms.

LIGHTWEIGHT BY DESIGN

miniCycle Lite keeps repeatable checklists simple and close at hand. Want multiple saved routines, recurring schedules, reminders, priority levels, themes, or .mcyc import and export? Explore the full version at https://minicycle.app

Made by sparkinCreations.
