# Messaging Surfaces — Where Should This Message Live?

miniCycle has **four distinct UI surfaces** for showing text to the user. Each has a specific purpose, lifecycle, and visual treatment. Putting a message in the wrong surface produces UX bugs that look "almost right" but feel off — duplicated text, contradictory guidance, messages that don't appear when expected.

This guide answers: *"I want to tell the user X — where does it go?"*

---

## Quick Decision Tree

```
Is the message a response to a user action they JUST took?
├── YES → Notification (showNotification)
└── NO  → Continue ↓

Is the message blocking the user from continuing until they decide?
├── YES → Modal (showConfirmationModal or custom dialog)
└── NO  → Continue ↓

Does the message only make sense when the task list is empty?
├── YES → #empty-state (empty-state-text + empty-state-hint)
└── NO  → Continue ↓

Is the message ambient status that updates as state changes
(progress, counts, cycle state)?
├── YES → Help window status line (helpWindowManager)
└── NO  → Continue ↓

Is it ONE line that teaches something, with nothing for the user to decide?
└── YES → Help window temporary message (helpWindowManager, through its queue)
```

---

## 1. Help Window — Status Line and One-Line Messages

**Element:** `#help-window` (managed by `modules/ui/helpWindowManager.js`)

**Purpose:** Two jobs in one pill.

1. **The status line.** Always there, read from state, redrawn when the open routine changes: tasks remaining, cycles completed (or tasks cleared in To-Do mode) and the routine's storage size.
2. **Temporary messages**, one at a time, each for a set time, after which the status line returns. Since Dec 2026 they all go through one queue (`_enqueue`), most important first:

| Order | Message | Stays | Notes |
|---|---|---|---|
| 1 | `Cycle Complete! Tasks reset.` / `3 tasks cleared!` | `HELP_CELEBRATION` (2s) | Holds its time through the reset that follows it |
| 2 | `Welcome to miniCycle!` | `HELP_WELCOME` (2.5s) | Once per visit, from the moment it can be seen |
| 3 | `Recurring tasks removed` | `HELP_TIP` (10s) | Waits behind the celebration it is raised with |
| 4 | A mode's description | `HELP_MODE_DESCRIPTION` (10s) | Switching again describes the new mode at once |
| 5 | A tip about what was just touched (customizer, Focus View exit) | `HELP_TIP` (10s) | Never waits: if something more important is showing it is dropped |
| 6 | A first-use notice (`works offline`, `install`) | `HELP_NOTICE` (6s) | Waits its turn however long; a notification instead when the Help window is switched off |
| 7 | A rotating tip | `HELP_TIP` (10s) | Only when nothing else is showing and the user has paused |

**Lifecycle:** Persistent. Visible whenever the user is on the task view (in Home View and Focus View), unless they switched it off in Personalization.

**A plugin's line (Dec 2026).** A first-party plugin may offer one line for the window to rest on in place of the status line, for something live that the user is watching (the Task Timer's cycle time, with its Stop button). It is registered through `host.registerHelpLine()` (`modules/ui/helpLineRegistry.js`) and drawn by the plugin; `helpWindowManager` only decides when it shows:

- It shows only for the open routine, while the plugin is turned on there and its `render()` returns an element. No line, and the window is exactly as before.
- Temporary messages still take the window for their time; the plugin's line comes back after them, as the status line would.
- One exception, for the moment the line **arrives**: a tip or a mode description that is showing ends at once (the user pressed Play and expects the time, not the rest of a tip; the message can be recalled with a tap). The welcome line, celebrations and first-use notices keep their time and the line follows them.
- A tap steps on: plugin line → status line → the last message (when there is one to recall) → plugin line. A tap on a showing message still dismisses it. The plugin may keep the tap for itself (`onTap` returning true), which the timer does while its line is asking about an interrupted run.
- A button inside the line is the plugin's own; a tap on it never steps the window.
- It is not a place for a plugin's notices or tips. Those go through the queue like everyone else's, or they are a notification.

**Three rules every temporary message follows** (do not work around them by writing to the element yourself):

- **Its clock starts when it can be seen.** Behind the loading screen, the first-run screen, a dialog or the other panel it waits. Measured before the queue: the welcome line was on screen for a tenth of a second, and the first visit's "works offline" played to the back of the first-run screen.
- **The task count is never stale under it.** Checking, adding or removing a task ends the message and the status line returns. Only the welcome line and the two celebrations hold their time.
- **The last one can be brought back.** A tap on the window (or its recall button, for keyboard and screen readers) dismisses the message showing, or shows the last informational one again. The welcome line and the celebrations are not recalled, and a routine switch forgets the last message.

**Examples of good content:**
- `5 tasks remaining • 1 cycle completed • ~1 KB` (status line; each part has its icon)
- `All tasks complete! • 3 cycles completed • ~2 KB`
- `Tasks only reset when you click the Complete Cycle button.` (mode description)
- `You can drag a notification anywhere, and miniCycle remembers the spot.` (rotating tip)

**Don't put here:**
- Confirmation of something the user just did ("Routine renamed", "Task deleted") — those are notifications. The two celebrations are the exception because the window is where the count they change lives.
- Step-by-step guidance ("Tap here, then tap there") — those go in the empty state or onboarding. A tip here is ONE line that is true wherever the window can be seen.
- Anything the user has to answer or could lose data by missing — those need modals. A message here can be ended by checking a task.

**Adding a message:** build it in a `show*()` method and hand it to `_enqueue()`; never write `#help-window` directly (the window also holds the recall button and the task view's drag handle, and a direct write removes both). Put its duration in `UI_TIMEOUTS` and choose its place in `MESSAGE_RANK`.

**Rotating tips** come from two places. Tips that need the device's wording ("Tap" / "Click"), a condition or a tap action are labels (`help.tip*`, listed in `LABEL_ROTATING_TIPS`). The rest are the `helpWindow` list in `modules/labels/loading-tips.json`: each entry names an `inApp` line word for word (a test fails if it does not), with an `id` and, where there is one, the Quick Actions `action` it teaches. A tip stops after `LIMITS.HELP_ROTATING_TIP_MAX_SHOWS` showings, or once its action has been used `LIMITS.HELP_ROTATING_TIP_RETIRE_USES` times. The customizer tip is different on purpose: it never retires by being shown, only once the +/- button has been used twice. `settings.helpTipsEnabled === false` turns rotating tips off; **not for public use yet**: nothing in the app sets it and there is no switch for it.

**How to update:** The status line re-reads state on every AppState change and on task events. To force a refresh (e.g., after vocab theme change), call `this.deps.updateHelpWindow?.()` (which is wired to `helpWindowManager.refreshLabels()`).

**Labels live in:** `defaultLabels.js` under the `help:` block. Themed via `LENS_SENSITIVE_KEYS`.

---

## 2. `#empty-state` — Onboarding Guidance

**Element:** `#empty-state` inside the task list area, with `.empty-state-icon`, `.empty-state-text`, `.empty-state-hint` children.

**Purpose:** The "what do I do here?" message when the task list is empty. Acts as instructional onboarding for new routines.

**Lifecycle:** Visible only when `tasks.length === 0`. Hidden as soon as a task is added.

**Examples of good content:**
- `📋 No tasks yet — Press the + button to show the task bar to add a task...` (normal)
- `📋 No tasks yet — Open the ⋯ menu at the top and tap Show/hide input bar...` (focus mode variant)

**Don't put here:**
- Anything that changes based on task count or progress — that's the help window's job
- Action feedback ("You added a task!") — those are notifications
- Anything that needs to fade or auto-dismiss — empty state is static

**Mode-specific variants:** Use a sibling element + CSS swap, **not** textContent mutation. `routineManager` rewrites `.empty-state-hint` on cycle creation — if you mutate the same element on focus toggle, the two updates will race.

```javascript
// CORRECT — sibling + CSS swap
emptyState.appendChild(focusModeHint);  // <div class="empty-state-hint-focus">
// CSS:
//   body.focus-mode .empty-state-hint { display: none; }
//   body.focus-mode .empty-state-hint-focus { display: block; }

// WRONG — mutates the same element other modules also write to
emptyHint.textContent = isFocusMode ? focusText : normalText;
```

**Labels live in:** `defaultLabels.js` under the `empty:` block. Themed via `LENS_SENSITIVE_KEYS`.

---

## 3. Notifications — Transient Action Feedback

**Function:** `showNotification(message, type, duration)` — injected as a DI dep.

**Purpose:** Confirm or report on something the user *just did*. Always transient, always non-blocking, always dismissible.

**Lifecycle:** Auto-dismisses after `duration` (typical: `UI_TIMEOUTS.NOTIFICATION_BRIEF`, `_SHORT`, `_LONG`).

**Examples of good content:**
- `✅ All tasks unchecked` (after Uncheck all)
- `🎨 Switched to Habit Tracker theme`
- `⚠️ Storage almost full` (warning)
- `❌ Failed to save — please try again` (error)

**Don't put here:**
- Status that should persist while the user works — that's the help window
- Confirmation prompts ("Are you sure?") — those are modals
- Educational content ("Welcome! Here's how cycling works") — that's onboarding/empty state

**Types:** `'info'` (default), `'success'`, `'warning'`, `'error'`.

**Advanced options (4th arg):**

```javascript
showNotification(message, 'info', UI_TIMEOUTS.NOTIFICATION_OVERLAY, {
    actionButton: {
        label: getLabel('homeView.startBlankRoutineButton'),
        onClick: () => createNewMiniCycle()
    },
    className: 'notification-titled'  // opt-in: bolds the first wrapped line via ::first-line
});
```

- **`actionButton: { label, onClick }`** — embeds an inline button in the notification (used by the guided-tour offer, the Home View welcome, and similar CTAs).
- **`className`** — appends a sanitized class (matches `[A-Za-z0-9_-]+`, multi-class via space-split) to the notification element. Used for opt-in cosmetic variants like `notification-titled` (bolds the first wrapped line so a `Title\n\nBody` message reads like a heading).
- **Multi-line content** — `.notification-content` has `white-space: pre-line`, so `\n` becomes a soft break and `\n\n` becomes a paragraph break. Use this instead of HTML in the message string (the message is HTML-escaped by default; the v1.353 security fix removed the bypass).

**A reload does not lose a notification (Dec 2026).** An update reloads the app a few seconds after it opens (`boot-sw.js`), and whatever notification was on screen used to vanish unread — for a one-time tip, for good. On `pagehide` the notifications module saves what is on screen (`STORAGE_KEYS.NOTICE_REPLAY_SESSION`, sessionStorage, at most `LIMITS.NOTICE_REPLAY_MAX`), and `replayInterruptedNotices()` (called from `featureBoot`) shows it again for `UI_TIMEOUTS.NOTICE_REPLAY` once the app is up — never on the first-run choice screen (a factory reset), never when the entry is older than `UI_TIMEOUTS.NOTICE_REPLAY_WINDOW`, and not twice when the reloaded app shows the same text itself. What comes back is only what can be saved as data: message, type, `className`, `icon`, `hint`. So:
- **`replay: false`** — a notice about the reload itself (`boot-sw.js`'s "the app will refresh") must not come back after it. Such a notice also carries `data-no-replay`, so the update reload does not wait for it.
- **A notice with an `actionButton` does not come back** — its `onClick` cannot survive the reload, and an Undo coming back would undo the wrong thing — **unless it names what the button does** with `replayAction` (a `NOTICE_REPLAY_ACTIONS` type: `{ type: 'openSettings', section: SETTINGS_SECTIONS.… }` or `{ type: 'openReminders' }`). Then it comes back with the button. A plugin gets this with `host.notify(…, { label, opensPluginSettings: true })` or `{ label, opensReminders: true }` (the Task Timer's System Notifications tip).
- In-dialog notices (`options.container`) and `showWithTip()` notices are not saved.

An update's reload also waits for a quiet moment (`whenQuiet` in `boot-sw.js`): while an app notice, an open dialog, or a text field with text in it is on screen, for up to 15s, and at once when the app goes to the background.

**The "first focus-exit" graduation surface:** When a brand-new user exits Focus View for the first time, `_firstFocusExitHandler` in `onboardingManager.js` fires a persistent welcome notification with an action button (*Start with a blank routine*) using the `notification-titled` className. This is the canonical pattern for "graduation" notifications that combine welcome copy with a single primary CTA — preferred over a standalone modal because it's non-blocking.

**Labels live in:** `defaultLabels.js` under the `notify:` block (and `homeView:` for the welcome / blank-routine button labels). Many keys are themed via `LENS_SENSITIVE_KEYS`.

---

## 4. Modals — Blocking Decisions

**Function:** `showConfirmationModal({ title, icon, message, confirmText, cancelText, destructive, callback })` — injected as a DI dep (also `showPromptModal`, `showChoiceModal`). For custom modals, build your own (see `HOW_TO_ADD_COOKBOOK.md`).

**Title icon:** every question dialog carries one, as the big windows (Settings, Themes, History) do: pass `icon` with an ICONS name, normally the icon of the button that opens the dialog ('trash', 'copy', 'file-download'). A custom dialog writes its title with `setIconText(titleEl, name, getLabel(...))`. The icon is `aria-hidden`; the dialog's spoken name stays the title.

**Purpose:** Stop the user and require an explicit decision. Used for destructive actions, mode/theme selection, settings flows, and anything irreversible-without-undo.

**Lifecycle:** Visible until user dismisses (confirm, cancel, escape, or click outside). Trap focus while open.

**Examples of good usage:**
- `Delete all tasks` confirmation (`destructive: true`)
- Mode-switch picker (custom modal with radios)
- Routine creation prompt
- Migration / data-loss warnings

**Don't use a modal for:**
- "Show me current state" info — modals are for decisions, not display
- Quick toggle confirmations — if it's reversible via undo, a notification is enough
- Frequent actions — modals for common operations create friction

**Standards (per `HOW_TO_ADD_COOKBOOK.md` modal checklist):**
- `role="dialog"` + `aria-modal="true"` + `aria-labelledby` (pointing to a visible title id)
- Focus trap (Tab/Shift+Tab wraps within modal)
- Focus restoration on close (back to the trigger element)
- Escape closes (with priority over outer Escape handlers)
- Click-outside / backdrop click closes (for non-destructive modals)
- All listeners cleaned up on close — see `EVENT_LISTENER_GUIDE.md`

**Labels live in:** `defaultLabels.js` under the `modal:` block.

---

## Quick Reference Table

| Surface | Persistent? | Reflects state? | User action? | Blocking? |
|---|---|---|---|---|
| **Help window** | Status line: yes. Messages: seconds, and the last can be recalled | Yes (auto-updates) | No | No |
| **#empty-state** | Yes (when empty) | Yes (visible iff 0 tasks) | No | No |
| **Notification** | No (auto-dismiss) | No (one-shot) | Yes (response) | No |
| **Modal** | Until dismissed | No | Sometimes (destructive op) | Yes |

---

## Anti-Patterns We've Hit Before

### "Putting onboarding guidance in the help window"

The help window is for ambient status and one-line tips, not step-by-step guidance. If a user needs to know *how* to do something specific to the current screen, in more than one line or in order, that goes in `#empty-state` (or a tooltip / contextual help).

> **Fix:** Wrong place — moved to `#empty-state` with a focus-mode-specific variant (CSS-swap pattern).

### "Mutating `.empty-state-hint` from multiple modules"

`routineManager` rewrites `.empty-state-hint.innerHTML` on cycle creation. If another module *also* mutates the same element on a different trigger, the two writes race. Symptom: the wrong message shows briefly, or stays after the trigger that should have refreshed it.

> **Fix:** Each module owns its own sibling element; CSS controls which one is visible.

### "Confirming destructive ops with only a notification"

A notification ≠ a confirmation. If the user can lose data, they need a modal with explicit confirm/cancel — even if the action has undo.

### "Writing one tip pool for two audiences"

`loading-tips.json` fed the boot rotator on **every** screen, including the
first-run choice screen — where the user has no routine, no tasks, and none of the
UI the tips describe. A brand-new user on `minicycle.app` was told to *"Click your
progress badge to see detailed completion stats"* (Sep 2026). Roughly two thirds
of the pool pointed at things that did not exist yet.

The file now carries **three audience-scoped lists** — `firstRun`, `inApp` and
`useCases` — and each reader picks by audience. (A fourth key, `helpWindow`, is
not another audience: it marks which `inApp` lines the Help window also shows.) The boot rotator detects the
first-run screen via `#first-run-restore`, an element that exists only there.

**Check:** any message shown on more than one surface. Ask what is true for the
user reading it *on each*, not just on the one you were designing.

**Note:** these strings deliberately live outside `defaultLabels.js` and so are
not covered by `validate:labels`. The pre-boot rotator runs before the label
system exists, so the JSON is the only place both readers can reach; duplicating
them into labels would create exactly the drift that gate cannot see.

### "Showing the same content in two surfaces"

If the help window says `"Add your first task!"` and the empty state ALSO says `"Add your first task!"`, the user reads it twice and one of them feels redundant. Decide which surface owns that message and keep it single-source.

> Acceptable exception: surfaces saying *complementary* things at the same time — e.g., help window shows ambient progress (`"5 tasks remaining"`) while empty state shows guidance (`"Add your first task"`). They serve different layers and don't conflict.

---

### "Confirming an action a global switch makes inert"

A notification is a claim about what just happened. If a second setting decides
whether the action has any effect, the message has to read that setting — not
just the thing the user touched.

Enabling a **per-task** reminder said `🔔 Reminder enabled: Every 1 hours` with
no regard for the global *Enable Reminders* switch. With that switch off,
`startReminders()` returns immediately on `!customReminders.enabled`, so nothing
ever fires. Worse, the frequency in the message was interpolated out of
`customReminders` — the very object whose `enabled: false` made it inert — so the
notification promised a specific schedule that could not arrive. Reported by a
user, Oct 2026.

The 🔔 button is reachable in that state on purpose: `updateReminderButtons()`
deliberately stopped gating its visibility on the global setting (visibility is
owned by Task Options customization), so "the button is visible" is not evidence
the feature is on.

Fixed by branching the message, not the behaviour:

| global switch | message | type | action button |
|---|---|---|---|
| on | `🔔 Reminder enabled: Every 2 hours` | `success` | Reminder Settings |
| off | `🔕 Task reminder selected — turn on Enable Reminders to receive notifications` | `info` | **Enable Reminders** |

Three rules this encodes:

- **Drop the specifics you cannot honour.** No frequency is named when none will run.
- **Match icon and severity to the outcome**, not the click — `🔕`/`info`, not `🔔`/`success`.
- **Name the control that fixes it**, using the exact words on that control
  ("Enable Reminders"), and point the existing action button at it.

Keep the user's intent persisted either way. The per-task flag still saves with
the global switch off, so flipping the switch later just works — refusing to save
would be a behaviour change dressed up as a copy fix.

---

## Where Labels Live (Cross-Reference)

| Surface | Label namespace | Examples |
|---|---|---|
| Help window | `help.*` | `help.addFirstTask`, `help.allComplete`, `help.tasksRemaining` |
| Empty state | `empty.*` | `empty.noTasks`, `empty.noTasksHint`, `empty.noTasksHintFocus` |
| Notifications | `notify.*` | `notify.allTasksUnchecked`, `notify.modeSwitched` |
| Modals | `modal.*` + `action.*` | `modal.deleteAllTasks`, `action.cancel` |

All four namespaces have entries in `LENS_SENSITIVE_KEYS` for vocab-theme support — verify your new keys are added there too if they should respond to themes.

---

## Related Reading

- `CODING_STANDARDS.md` §Label System — `getLabel()`, interpolation, emoji-separation rule
- `HOW_TO_ADD_COOKBOOK.md` — modal a11y checklist + listener cleanup recipe
- `EVENT_LISTENER_GUIDE.md` — cleanup patterns for transient surfaces
- `LABEL_SYSTEM_ARCHITECTURE.md` (architecture/) — how labels resolve and theme
