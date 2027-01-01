# Plugin System & Task Timer Plan

> **Status:** In progress — started Dec 7 2026 on branch `plugin-task-timer` after the two-request gate (§1) was met (MJ, Dec 7 2026). Scope of the first push: Milestones A and B. Milestones C and D followed on Dec 8 2026. Decisions taken so far are recorded in §11.

**Last verified:** Nov 6 2026  
**Priority:** One bounded feature initiative before focusing on Task Cycle; ship in independently testable stages  
**Owner:** sparkinCreations / miniCycle  
**Scope:** Optional first-party plugins (the first is Task Timer), with backup/restore and offline recovery that keep plugin data safe. One shared source for every build made from `web/`: the web app/PWA, the full Chrome extension, the iOS and Android apps, and the desktop app (§9a)

> **Implementation note:** This is a design and implementation plan, not a claim that the feature already ships. Reinspect each referenced module before editing; paths and behavior can change. Preserve miniCycle's existing AppState, dependency-injection, boot, routine, accessibility, and recovery contracts. Do not build a second application framework.

---

## 1. Executive decision

**Build a small, trusted, first-party plugin system using the structures already in miniCycle, with the same source supporting the web/PWA and generated full Chrome extension.** Make **Task Timer** the first optional plugin. Surface installation/discovery in the existing **Customize Task Buttons** interface. Installing/enabling it exposes a Play/Pause action on tasks, starts a parent routine timer on the first task Play, and records simple task and routine timing history.

**Do not:** replace the core schema with a different version for each user's installed plugins; require internet access to restore core routines; require a missing plugin to run before a backup can be restored; let backup data execute arbitrary code; or use this project to build Task Cycle's professional analytics and team workflows.

**Central invariant:** An unavailable, disabled, or incompatible plugin must never cause loss of routine data **or plugin-owned historical data**. A backup made while a plugin is unavailable must preserve its data.

### Product boundary

| miniCycle Task Timer plugin | Task Cycle paid product |
| --- | --- |
| Optional, installed/enabled only when wanted | Native part of professional workflow |
| Play/Pause on existing task option buttons | Rich job/work-session controls |
| Whole-routine elapsed time | Detailed job and task time reporting |
| Per-task elapsed time and basic session history | Structured results, comparisons, analytics, notes, team workflows |
| Minimal configuration | Advanced controls as needed |

Feature adoption should be driven by actual miniCycle user requests (at least two requests for timing), not by an attempt to mirror another app. Protect the core routine experience for users who do not install the plugin.

---

## 2. Verified existing foundation (Nov 5, 2026)

The following is **already in the repository**, but not a finished production plugin feature:

| Existing file | Observed state | Required work |
| --- | --- | --- |
| `web/modules/other/basicPluginSystem.js` | `EventBus`, `MiniCyclePlugin`, `PluginManager`; register/enable/disable, `onLoad`/`onUnload`, task and cycle hooks | Make manager available on demand, strengthen contracts/error handling, integrate actual core event sources |
| `web/modules/other/exampleTimeTrackerPlugin.js` *(removed in Milestone D)* | Example per-task timers, `startTimes`, completion handling, basic reports and `localStorage` session records | Adapt/rewrite as first-party Task Timer; add routine timer, pause/resume, persistence/recovery, native UI integration |
| `web/modules/other/pluginIntegrationGuide.js` *(removed in Milestone D)* | DI-based instructions; `setupBasicPlugins()` enables the example immediately if called; `addPluginHooks()` is a placeholder | Replace aspirational steps with real registration and dispatch; do not auto-enable timer for all users |
| `web/modules/boot/moduleManifests.js` | `basicPluginSystem` is optional and deferred; comment explicitly describes an inert substrate with no boot registration/UI entry point | Add a deliberate activation path that preserves zero behavior change for non-users |
| `web/modules/ui/taskOptionsCustomizer.js` | Existing per-routine `taskOptionButtons` settings, with live updates | Add optional “Task Button Plugins” discovery and per-routine visibility control |
| `web/modules/task/taskButtons.js` | Creates buttons from a fixed internal list | Add a narrow registry/extension point for trusted plugin-supplied buttons |
| `web/modules/task/taskCompletion.js` | Updates task completion in AppState; no observed plugin completion dispatch | Wire stable completion events **without changing critical async ordering** |
| `web/modules/task/taskCycleReset.js` | Has a guarded `pluginManager.triggerHook('cycleReset', …)` call | Verify all reset paths, event delivery/ordering, and deferred manager availability |
| `web/modules/ui/backupRestoreManager.js` | Portable file backup, restore validation, safety-backup step, document write, recovery behavior | Extend both export/restore to include plugin manifest and durable plugin data |
| `web/modules/storage/backupManager.js` | IndexedDB auto/manual/session backups; portable backup envelope builder | Include plugin data and version metadata in snapshots and exported files |
| `web/modules/boot/orchestrator.js` | Separate rescue-screen backup shape, normalized by restore manager | Extend normalization and ensure rescue backups retain plugin data |
| `web/modules/utils/dataValidator.js`, `web/modules/utils/dataSanitizer.js`, `web/modules/utils/schemaVersion.js` | Schema/restore gatekeepers | Add separate, safe validation for optional backup plugin sections |
| `web/modules/utils/mcycPayload.js` and `web/mcyc.schema.json` | `.mcyc` routine imports use a defined field set; unknown task properties can be dropped | Do not rely on ad-hoc custom task properties surviving routine export/import |
| `chrome/README.md`, `web/scripts/build-chrome-full.cjs` | Full MV3 side-panel extension is generated from `web/`; Lite is a separately maintained popup | Build the first-party plugin once in web source and verify the packaged Chrome output; do not hand-edit generated copies |
| `chrome/full/manifest.json`, `chrome/full/modules/other/basicPluginSystem.js`, `chrome/full/modules/other/exampleTimeTrackerPlugin.js` | Current generated full extension already includes the plugin substrate and example tracker; extension uses MV3 `sidePanel` | Keep executable plugin modules packaged, lazy/optional at runtime, and validate extension CSP and offline activation |

**Version details:** `SCHEMA.CURRENT` is currently the core document string **`"2.6"`** and individual tasks carry their own numeric `schemaVersion: 2`. A plugin's `dataVersion` must be **a third, independent version**, not a replacement for either.

**Important timing seam:** `handleTaskCompletionChangeImpl` documents that its first `await AppState.update(...)` must remain the first await; the caller can immediately check auto-cycle completion. A plugin event added too late could arrive after reset, and an await inserted too early could break cycle completion. Test the last-task auto-reset path before choosing where to emit plugin lifecycle events.

---

## 3. User experience — plugin discovery and activation

### Proposed Task Options Customizer flow

1. User opens **Customize Task Buttons** for a routine.
2. The existing standard buttons remain as they are.
3. New section: **Task Button Plugins** → **Available** → **Task Timer**.
4. A short description explains: “Track elapsed time for your routine and individual tasks.”
5. User presses **Install** (or **Enable** if bundled in the app). No configuration wizard.
6. The plugin installs/enables for this miniCycle installation, while the **Show Timer Button** setting is controlled **per routine**.
7. When enabled for that routine, a Play/Pause task-option button appears; a compact routine timing strip appears at the bottom only while appropriate. *(Since Dec 12 2026 the cycle time rests in the Help window and each task's time is on its row; the strip is a setting, off by default. See "the cycle time moved into the Help window" under Milestone D.)*
8. Disabling the plugin hides its UI but **does not delete sessions**. Explicit **Delete Timer Data** is a separate, confirmed action.

**Terminology:** For v1, prefer a **bundled first-party plugin**—the code is shipped and trusted with miniCycle but unloaded until enabled. The interface may say “Add” or “Enable” to avoid implying a download. True online install/download can be a later feature, provided it adds enough user value. Installation state is device-local; restored backups record *requested plugin functionality*, not proof that code exists on another device.

**Optional future entry point:** A small Plugins section in Settings or the main menu to review installed/enabled/pending plugins. Not required for the first release if the Task Options Customizer is sufficient. If added, it must reuse the same plugin registry rather than introduce a separate source of truth.

**UI requirements:** Keyboard operation, correct `aria-label` for Play/Pause, visible active state, reduced-motion support, focus preservation, Three Dots mode compatibility, and no surprise controls in routines with timing disabled. Reuse existing labels/theme conventions and CSS rather than injecting hard-coded floating panels.

---

## 4. Timer behavior — proposed v1 specification

### Core behavior

| User/system action | Current task timer | Routine timer | History |
| --- | --- | --- | --- |
| Press Play on Task A | Starts/resumes Task A | Starts routine if not running | Begin timestamps persist |
| Press Pause on Task A | Pauses Task A | **Continues** | Close task segment with `manual_pause` |
| Complete running Task A | Stops Task A | **Continues** | Close task segment with `task_completed` |
| Press Play on Task B while A runs | Auto-pause A, start B | Continues | Record A's segment end as `switched_task` |
| Press Play on Task B after A stops | Starts B | Continues | Record new B segment |
| Press **Stop Routine** in bottom strip | Stops any active task | Stops routine | Close both with `routine_stopped` |
| Routine auto/manual reset | Close task safely if running | Close routine safely | Reason `routine_reset`; never silently discard time |
| Remove/delete running task | Close its segment | Continues unless policy says otherwise | Reason `task_deleted`; retain past sessions |
| Disable plugin during timing | Close and save active sessions first | Close and save | Reason `plugin_disabled`; historical data remains |

**The routine timer measures cycles.** miniCycle's unit of progress is the **cycle** (one completion of the whole routine), not individual task checks, so the routine clock is framed as *how long this cycle took*: a cycle's timing runs from its first Play to the cycle's completion or reset, and history groups task segments under the cycle they belong to. Per-task time is the detail underneath, never a headline stat on its own (no "lifetime minutes per task" or per-task leaderboards).

**Start interaction:** The **first task Play** starts both the task and its enclosing routine clock. There is no extra “Start Routine” setup step. The routine clock is independent of individual task timing, so total routine elapsed time can exceed the sum of task segments.

**Simplicity constraint:** One active task timer per routine, and (for v1) **one active timed routine across the app**. Starting another task automatically closes/pauses the previous task segment. This avoids overlapping and double-counted individual durations. If a need for true parallel work later emerges, revisit it intentionally.

**Routine switch policy — confirm in implementation:** Suggested default for v1 is to **stop/pause active timing when switching away** and record `routine_switched`, rather than leave an invisible timer running in another routine. Decide whether re-entry resumes accumulated time or starts a new session; communicate the policy in a brief hint. Keep the behavior deterministic.

**Task uncheck / undo:** A time measurement is a historical observation, not a checklist boolean. Unchecking a completed task or undoing completion should **not silently erase a previously closed timing segment**. A future session may be started; if corrections are needed, provide an explicit history correction/deletion path rather than rewriting recorded evidence through unrelated Undo.

**History presentation:** A compact per-routine history list can show task, time range/duration, and why it ended. Include routine total and active task elapsed display. Do not add advanced charts, targets, billing rates, forecasting, comparisons, or configurable event rules in v1.

### Timekeeping and lifecycle

- Persist `startedAt` and accumulated milliseconds; derive display time from timestamps. `setInterval` is for display refresh **only**, never the source of truth.
- On pause/stop/complete, append one immutable *closed session segment* with an idempotent identifier. Starting again creates another segment; the UI may aggregate segments for readability.
- Persist running-session checkpoint data before relying on navigation, backgrounding, page close, or app process termination. On next boot, **recover or ask to close** interrupted sessions; never silently fabricate uninterrupted time if the app cannot establish that policy.
- Handle wall-clock changes sensibly: `Date.now()` can jump if the device clock changes. Consider `performance.now()` for same-process elapsed measurement and persisted wall timestamps for cross-restart recovery; define a documented fallback/flag for suspicious clock changes.
- Decide whether automatic reset due to last checked task should close timing before clearing/respawning tasks. **Exactly one** `task_completed` closure and **one** `routine_reset` closure should occur, with no double-counting.
- Ensure timer display survives task re-render, reorder, focus mode, completed-list movement, page visibility changes, and routine UI refresh. Plugin state must not be inferred from DOM elements.

---

## 5. Plugin architecture — extend, don't replace

### Public responsibilities

**PluginManager / trusted registry**

- Enumerates supported first-party plugins by stable id, description, version, compatibility, and UI contributions.
- Registers/loads/enables/disables a plugin; maintains installed/available/disabled/unavailable status.
- Exposes events through a stable, typed contract and isolates plugin failures from core behavior.
- Provides controlled storage, backup/restore, and migration facilities for plugin-owned data.
- Serves a **declarative task-button registry**, rather than requiring plugins to find/rewrite random task DOM nodes.

**Task Timer plugin**

- Owns its task/routine timing state machine, timing sessions, pause/resume and rendering data.
- Requests a Play/Pause button and a routine-bottom status strip through supported UI extension points.
- Responds to genuine task/routine lifecycle events; does not duplicate or override miniCycle's task completion logic.
- Owns **dataVersion** migrations, not `SCHEMA.CURRENT` migrations.

### Event contract (illustrative — not current API)

```js
// Proposed event payloads. Actual names and DI wiring to be decided.
{ type: 'taskCompleted', routineId, taskId, completed: true, occurredAt, eventId }
{ type: 'taskDeleted',   routineId, taskId, occurredAt, eventId }
{ type: 'routineReset',  routineId, occurredAt, eventId, resetReason: 'auto' }
{ type: 'routineSwitched', fromRoutineId, toRoutineId, occurredAt, eventId }
```

- Use **stable routine/task ids** already in the state model; never key history solely by display title or task text. Routine ids are stable since #114 (Nov 2026): every routine is keyed by its generated id (`id === key`), a rename changes only `title`, and boot re-keys any older title-keyed routine (`repairRoutineKeys` in `routine/schemaMigration26.js`). Before that, a rename moved a routine to a new key, so history keyed by routine would have lost its routine. Records made from this plan can key by `routineId` safely.
- Choose **one** event dispatch route. Avoid firing both `EventBus.emit` and `triggerHook` for the same logical event unless they have explicit separate purposes.
- Preserve **dispatch order** through task completion → optional auto-reset. Event delivery and duplicate suppression should be tested, including Complete All, recurring respawn, and Todo-style clear actions.
- Avoid synchronous plugin failures blocking core tasks; document what happens if plugin persistence fails and how the user is warned.
- Keep the manager deferred/on-demand for users without any enabled plugin. Confirm boot readiness and DI registration before loading a plugin.

### Task button extension point

Today, `taskButtons.js` creates buttons from a fixed array and a fixed accessibility-label map. Introduce something like a trusted `registerTaskOption({ id, icon, labelKey, onClick, visibleWhen, ariaPressed })` interface. Integrate with the per-routine customizer and the existing event/accessibility path. Plugin code should **not** append an unrelated button to a task DOM node by ad-hoc mutation as the production solution.

### Out-of-scope extensibility

No arbitrary JavaScript uploaded by users; no community marketplace, dynamic third-party download installer, remote catalog service, plugin permissions marketplace, cross-plugin dependency resolver, or plugin billing in this release. A first-party allowlisted catalog is sufficient.

---

## 6. Data format — separate plugin versions from the core schema

### Design decision

> **Superseded in part Dec 7 2026:** plugin data is stored as the optional `plugins` section of the 2.6 document (Milestone B note; SCHEMA_2_6.md → "Plugins"). Still true below: no per-install schema variants, no plugin fields on task objects, a per-plugin `dataVersion`, no version bump. The separate-store and IndexedDB paragraphs and the `pluginManifest` / `pluginData` envelope illustration describe the approach that was not taken.

Keep the main miniCycle document under the existing `schemaVersion: "2.6"` contract unless a separately justified core migration is required. **Do not** invent per-install `2.6-task-timer` schema variants or add unvalidated fields to task objects that the `.mcyc` importer may drop.

Use a **namespaced plugin data store**, preferably through a shared storage service backed by IndexedDB when suitable for growing session history. The storage service may serialize/backup plugin payloads separately from the core AppState. Avoid each plugin independently managing arbitrary `localStorage` keys.

Each plugin has a separate `dataVersion` and a migration path. `installed/enabled` are installation settings; `requestedEnabled` in a backup is a preference that can be deferred if code is unavailable.

### Illustrative portable full-backup envelope

This **extends** miniCycle's existing `{ schemaVersion, miniCycleData, backupMetadata, liteStorage? }` style; it is not an existing production format:

```json
{
  "schemaVersion": "2.6",
  "miniCycleData": "{... existing serialized miniCycle document ...}",
  "backupMetadata": { "source": "miniCycle App", "createdAt": 1793923200000 },
  "pluginManifest": {
    "formatVersion": 1,
    "plugins": [
      {
        "id": "taskTimer",
        "lastUsedPluginVersion": "1.0.0",
        "dataVersion": 1,
        "requestedEnabled": true,
        "enabledRoutineIds": ["routine-example"]
      }
    ]
  },
  "pluginData": {
    "taskTimer": {
      "dataVersion": 1,
      "sessions": [
        {
          "id": "segment-example",
          "routineId": "routine-example",
          "taskId": "task-example",
          "startedAt": 1793923200000,
          "endedAt": 1793923325000,
          "elapsedMs": 125000,
          "endReason": "task_completed"
        }
      ]
    }
  }
}
```

**Notes:** The root `schemaVersion` continues to describe the *core* document; `dataVersion` describes one plugin's records. Times and ids above are examples. Routine-level sessions and currently running session checkpoints would need their own explicit structures, not be inferred solely from task segments. Backups carry **data and metadata, never executable plugin code**.

**Storage safety:** Validate IDs/types/sizes/depth; defend against unsafe keys and prototype pollution; cap/summarize only UI rendering, **not the user's original saved data**. Use indexed retrieval or pagination for long histories. The current file restore accepts at most roughly 10 MB of input; assess how session accumulation affects that limit and update it responsibly before launch. Never truncate historical records silently just to fit a backup.

### Import / export distinction

- **Full installation backup:** Includes all plugin metadata, sessions, pending data, and compatible versions.
- **Individual `.mcyc` routine export:** Existing importer copies a fixed task field set. For v1, **do not imply routine exports include plugin history**. Either keep them explicitly core-only with a clear UI explanation, or design an explicit, versioned per-routine plugin export format in a separate phase.
- **Rescue-screen export:** Must preserve plugin data through the format normalization path, even if a plugin cannot be loaded.
- **Automatic/manual/session backups:** Must retain plugin data even when the related plugin is disabled or unavailable.

---

## 7. Backup and offline restore — required behavior

### Preflight (before changing live data)

1. Parse and normalize the existing Settings, BackupManager, or rescue-screen backup shape.
2. Validate core document compatibility and the optional plugin manifest/data envelope **without executing plugin code**.
3. List detected plugins and categorize them as **installed/compatible**, **bundled but not enabled**, **downloadable but not present**, **offline/unavailable**, **incompatible**, or **unknown**.
4. Explain what can be restored now. Offer **Restore routines and preserve plugin data** as the safe default; never block core restore waiting for a plugin or network.
5. Create a **pre-restore safety backup that includes both core and plugin data**. If that fails, use the existing explicit warning/confirmation pattern.
6. Stage validated core and plugin data before committing; keep a recovery marker/rollback plan for interrupted multi-store writes. **`localStorage` + IndexedDB are not one atomic transaction**—do not describe them as such or rely on a fictitious all-or-nothing commit.
7. Restore core data and store each plugin namespace, including unknown/unavailable ones, safely and persistently.
8. Reinitialize core UI; only then activate compatible, trusted plugin code and apply plugin-owned migrations in a guarded step.
9. Show a precise result: **Core restored**, **Task Timer restored**, or **Task Timer data preserved; plugin not active**. Do not falsely claim complete success on a partial write.

### Offline and missing-plugin behavior

| Situation | Expected result |
| --- | --- |
| Offline; plugin already bundled/cached and compatible | Restore and activate without network |
| Offline; plugin code missing | Restore core, preserve payload, show “Install when available”; no network dependency |
| Plugin disabled on current install | Preserve history; offer enable; do not activate automatically without agreed policy |
| Unknown plugin ID in backup | Keep namespace opaque and inert; never execute it or discard it |
| Installed plugin older than backup's data version | Preserve payload; do not run unsafe downgrade; show incompatible/pending status |
| Installed plugin newer than backup's data version | Run tested forward migration **on a copy**, then commit on success; preserve original on failure |
| Online but catalog/install fails | Core restore remains usable; data stays pending; offer retry later |
| User later installs compatible plugin | Discover saved namespace and offer data recovery/activation without importing the backup again |
| User backs up while plugin is still missing | **Preserve that missing plugin's original data and manifest in the new backup** |

**Never automatically install untrusted code based on a backup.** Any future remote installer must obtain code through a trusted allowlisted catalog/integrity checks and user approval. For a bundled v1 plugin, no download need exist at all.

### Important restore edge cases

- Old backups with **no** `pluginManifest`/`pluginData` must still restore normally. Do not infer that absence means the user intentionally asked to wipe separately stored plugin history; preserve or archive current plugin data according to a documented full-restore policy.
- When restoring data for the **same plugin** already on the device, do not blindly concatenate histories. Choose clear **replace-with-backup** semantics with safety snapshot, or implement an explicitly deduplicated import mode. Do not silently merge.
- Plugin records for routines/tasks that are missing in the restored core document stay as **orphaned preserved history**, not deleted. The UI may show “Original task unavailable.”
- If a plugin migration fails, quarantine/preserve its pre-migration payload; core routines remain available.
- Factory reset should offer an explicit choice or clear warning about deleting plugin data. A user-requested full data wipe is distinct from disabling or uninstalling a plugin.
- Plugin-data restoration may add to file size and storage quota; test quota failures, corrupted payloads, and interrupted restores before release.
- The *next* backup must include **all stored plugin namespaces**, not merely those for loaded plugins. This is a release-blocking invariant.

### Representative restore UI text

> **Task Timer data found**  
> This backup includes timing history, but the Task Timer plugin isn't currently available. Your routines can be restored now. We'll keep the timing history safely so you can use it when a compatible plugin is available.

Button choices: **Restore now** / **Cancel**. When appropriate, offer **Enable Task Timer** separately. An online download is **never** a prerequisite for restoring routines.

---

## 8. Integration order / delivery milestones

Implement in this order to avoid a partial installation UI that promises backups or timing behavior the app cannot yet protect.

### Milestone A — Contracts and test scaffolding (no user-visible changes)

- [x] Reinspect relevant modules and lifecycle paths against the current branch.
- [x] Define enable/disable behavior, API boundaries and event payloads (below). Plugin ids, `dataVersion` and the storage interface are Milestone B.
- [x] Reset/undo/switch policies decided (§11). The timer state machine itself is Milestone D.
- [x] Failure-path tests for event dispatch, registration idempotency and unload cleanup (`tests/basicPluginSystem.tests.js`, 62 tests; two deliberate mutations turned three of them red).
- [x] Core app unchanged with no plugin: `basicPluginSystem` stays deferred and is never fetched at boot; nothing subscribes to AppState until a plugin is enabled.

**Gate — met Dec 7 2026** in the running app (dev server, browser pane): `ensureModuleLoaded('basicPluginSystem')` returned the shared manager; a probe plugin enabled → real checkbox click → Complete Cycle → Undo delivered `taskCompleted:user`, `taskUncompleted:reset`, `cycleCompleted:reset`, `taskCompleted:undo`, each once; disabling detached the host (0 AppState listeners); routine data unchanged.

**What was built (Milestone A):**

- **One event route — derived from state, not announced by core code.** `modules/other/pluginEvents.js` compares the state before and after each `AppState.update()` and returns `taskAdded`, `taskCompleted`, `taskUncompleted` (`text`, Dec 2026), `taskRemoved` (`wasCompleted`, `text`), `cycleCompleted` (`cycleCount`), `routineRemoved`, `routineSwitched` (`fromRoutineId`, `toRoutineId`). Every event carries `routineId`, `occurredAt`, `eventId` and `source` (`user` / `reset` / `undo` / `external`, read from `AppGlobalState.isResetting` / `isPerformingUndoRedo` and AppState's `external` flag). Order within one update: task removed → completed/uncompleted → added → cycle completed → routine removed → routine switched. A new routine produces no task events. This covers every path that changes a routine without touching the completion → auto-reset seam (§2): no core module calls the plugin system.
- **Host in `PluginManager`:** subscribes to AppState only while a plugin is enabled; derives events synchronously inside the update (while the state is exact) and delivers them in a microtask after it returns; isolates a throwing or rejecting plugin; drops a repeated `eventId`. Plugins override `onEvent(event)`.
- **Cleanup contract:** `plugin.addDisposer(fn)`; the manager runs every disposer on disable (newest first), after a failed `onLoad`, and even when `onUnload` throws — the plugin always ends disabled.
- **Loader:** `initBasicPluginSystem()` so `ensureModuleLoaded` wires deps (incl. `AppGlobalState`); `destroy()` detaches on boot retry.
- **Removed:** the `pluginManager` dep in `taskCore` / `taskCycleReset` and its `triggerHook('cycleReset')` call. It could never fire — the dep is delivered as an accessor function, so `pluginManager?.triggerHook` was always undefined — and keeping it would have been a second route. The legacy `triggerHook` / `onTask*` methods remain on the manager for the old example plugin until Milestone D replaces it.

**Gate:** Plugin subsystem can register a harmless test plugin on demand, disable it, and clean up all listeners without modifying routine data.

### Milestone B — Plugin-owned persistence + recoverable backups (before timer launch)

> **Decided Dec 7 2026 (MJ): plugin data lives IN the 2.6 document**, as an optional top-level `plugins` section — not in a separate store. A first version used its own localStorage key with extra backup code; MJ pointed out the schema was built to take additions like this, and a check in the running app confirmed it (load, save, the restore validator, the sanitizer and the 2.5 → 2.6 migration all carry an unknown top-level section untouched). That version was replaced the same day. Reference: SCHEMA_2_6.md → "Plugins".

- [x] Namespaced, versioned plugin data: `state.plugins[<id>] = { requestedEnabled, enabledRoutineIds, lastUsedPluginVersion, dataVersion, data }`, read/written only through `modules/utils/pluginData.js` inside `AppState.update()`; limits in `PLUGIN_STORAGE` (constants.js).
- [x] Every backup path (Settings file, automatic / session / manual / safety records, export, backup folder, rescue screen) carries it with **no code of its own** — it is part of the document. Confirmed: a manual IndexedDB backup's `data.plugins` held the test namespace.
- [x] Restore (`preparePluginsForRestore`, in `backupRestoreManager` before the write, and for the pre-migration copy): a backup without `plugins` keeps the device's section; one with it replaces the namespaces it carries and keeps device-only ones; unusable namespaces are dropped and reported (`notify.restorePluginDataSkipped`).
- [x] Unknown namespaces, disabled-plugin data and data for missing routines are kept: nothing interprets `data`.
- [x] Atomic with the routines: one document, one write — no partial plugin restore exists to recover from. Old backups restore as before.
- [x] Pinned: `tests/pluginData.tests.js` (14) includes a "Carried by Core Paths" group, so an allowlist added to the validator, sanitizer or migration fails a test instead of silently deleting plugin data.
- [ ] Verify portable backups on native/mobile wrappers — **not done** (web dev server only).

**Gate — met Dec 7 2026 on the web dev server** (network not cut): a namespace for a plugin with no code (`fakeMissingPlugin`) → manual backup → namespace removed and routine renamed → restored through `restoreAutoBackup()` and the real dialog → routine back, plugin data identical. Then a backup taken *before* the namespace existed was restored → the device's plugin data was kept.

**Trade-offs accepted with this choice:**

- Every AppState save rewrites the document, plugin data included. Capped at `PLUGIN_STORAGE.MAX_BYTES` (1 MB); a timer segment is ~200 bytes. Milestone D must write a segment when it closes, never per tick; revisit if Milestone E shows saves slowing on the A509DL.
- Plugin data is outside the undo signature on purpose (§4 "Task uncheck / undo").
- Cross-tab sync comes from AppState's existing adoption of another tab's save.
- Factory reset deletes it with the document. The explicit warning (§7) was added in Milestone C.
- Not built yet: the preflight list of detected plugins (§7 step 3). The catalog it needs exists since Milestone C; the list itself moved to Milestone D, when there is a released plugin to list.

**Gate:** A backup containing fake missing-plugin data restores offline, retains all core routines, and exports a new backup with the fake plugin data unchanged.

### Milestone C — Real plugin integration + Task Options UI

- [x] Trusted first-party catalog and activation path: `modules/other/pluginCatalog.js` (the only list of plugins the app will ever start) and `modules/other/pluginController.js` (loads at boot, reads the stored choices, loads plugin code only when one is asked for).
- [x] Task completion / reset / deletion / switch events reach plugins through the Milestone A host (derived from state changes, one dispatch each). Nothing new was needed here.
- [x] Plugin-supplied task buttons: `modules/task/taskOptionRegistry.js` holds the definitions; `taskButtons.js` draws them after the built-in buttons with icon, name, `aria-pressed`, the row's keyboard order and the long-press hint.
- [x] **Task Button Plugins** section in `taskOptionsCustomizer.js`: **Add**, then a per-routine checkbox and **Remove**. The row for Task Timer itself arrives with the plugin in Milestone D.
- [x] Installation and visibility are stored apart: `requestedEnabled` (added on this device) and `enabledRoutineIds` (shown in which routines), both in the plugin's namespace.
- [x] A catalog entry with `defaultButton: true` (Task Timer, Dec 2026) is, once added, one of a routine's default task buttons: `pluginController.watchNewRoutines` adds each routine the user creates, imports or duplicates afterwards to `enabledRoutineIds` (one that first appears with a fresh `createdAt`, so a restore changes nothing), and Default in Customize Task Buttons runs `applyDefaultButtons`. Both read `requestedEnabled`, so a removed plugin is no longer a default.
- [x] Removing a plugin stops it, takes its buttons away and keeps its data and its routines; adding it again brings both back.
- [x] Factory reset says so when a plugin has saved data (`modal.factoryResetMessageWithPlugins`, chosen by `buildFactoryResetMessage`).

**Gate — met Dec 8 2026 on the web dev server.** With the sample plugin: Customize Task Buttons showed *Task Button Plugins → Sample Button → Add*; adding it put a star button on both tasks of that routine; a press was stored, survived a reload and marked only that task; the second routine showed no plugin button and its row had the same ten buttons as before; Remove returned the row to **Add**, the task rows to ten buttons, stopped the plugin and left `plugins.sampleButton.data` in place. With nothing added, boot fetched no plugin code (`basicPluginSystem.js` and the plugin module were not requested).

**What was built (Milestone C):**

- **Plugins are plain definition objects**, not subclasses: `{ id, onLoad(host), onUnload(host), onEvent(event, host) }`, wrapped by `PluginManager.definePlugin()`. A plugin module must not statically import `basicPluginSystem.js`: the loader imports manifest modules as `path?v=<version>`, so a bare static import is a second copy of the module with its own manager.
- **The host** a plugin receives: `getState()`, `getData()`, `updateData(producer)` (its own namespace only; refuses when the plugin was never added, the producer throws, or the result is not JSON), `registerTaskOption(def)` (removed again on disable), `refreshTaskOption(optionId, taskId)`, `notify()` (a button that opens Settings on Plugins is `{ label, opensPluginSettings: true }`, one that opens the Reminders window `{ label, opensReminders: true }`, so the notice keeps it when a reload cuts it off and it comes back; Dec 2026).
- **A task option** is `{ id, icon, labelKey, isPressed?, onClick }`, where `icon` and `labelKey` may be functions of `{ taskId, routineId }`. A callback that throws falls back to a plain button; it cannot break the task row.
- **Shared-state modules are static-only**: `taskOptionRegistry.js` and `pluginCatalog.js` are imported statically everywhere and are **not** in the manifest, so every importer sees the same instance. Both are in `BOOT_CRITICAL`.
- **The test plugin** is `modules/other/sampleButtonPlugin.js` (a star button per task). Its catalog entry is `devOnly`: it is offered only on plain `http://` on localhost or a LAN address, so no released build (web, Chrome, iOS, Android, desktop) lists it, and until Milestone D a released build shows no plugins section at all.
- **Controller results** (`PLUGIN_RESULT`): `ok`, `unknown` (id not in the catalog — nothing loaded, nothing stored), `newer-data` (stored `dataVersion` is higher than this build's — not started, data untouched), `load-failed` (the choice is rolled back), `not-saved`, `not-added`.
- **Boot and restore**: the controller syncs on the `afterApp` hook, which also runs after an in-place restore or import, so a restored document's choices take effect without a reload.
- **Fixed on the way:** the boot container in `orchestrator.js` had no `plugins` bucket. The loader writes a module's instance only into a bucket that exists, so anything with `api: 'plugins'` was initialised and then unreachable through DI, with no error. Found in the running app (every unit test passed); now pinned by a test.
- **Tests:** `tests/pluginController.tests.js` (35: catalog, registry, host, controller, task row, customizer), two more in `tests/pluginData.tests.js` (16). Three deliberate breakages (plugin checkbox swept into `taskOptionButtons`, per-routine opt-in ignored, Remove not stopping the plugin) each failed a test.

**Not done in Milestone C:**

- A second open tab does not start or stop a plugin when the first one adds or removes it; it is correct after a reload.
- The restore preflight list of detected plugins (§7 step 3) — moved to Milestone D.
- Checked on the web dev server only: not on the Chrome extension, iOS, Android or desktop builds. The release build was run and contains the new modules, but was not opened.
- Only the test files for the touched modules were run (plus `test:sw`, `test:meta`, the validators and lint), not the full suites.

### Milestone D — Implement Task Timer v1

- [x] The example tracker (`exampleTimeTrackerPlugin.js`, with its floating demo panel) and `pluginIntegrationGuide.js` are removed. Nothing was reused: both wrote to a `localStorage` key of their own, which the schema rule (§6) rules out. `STORAGE_KEYS.TIME_TRACKER` stays so the factory reset still sweeps that key.
- [x] Routine and task timing state machine in `modules/other/taskTimerModel.js` (pure): Play, Pause, Stop, completion, one running task at a time, one running routine at a time.
- [x] Checkpoints (every minute, and when the page is hidden or left), closed segments recorded once, a strip at the bottom of the routine card, and a **Timer History** dialog per routine.
- [x] Auto-reset, manual reset, Complete Cycle, task deletion, routine switching, unticking a routine and removing the plugin are each defined in the model and tested.
- [x] Reload mid-run asks **Keep running** / **Stop at <time>**; the strip is redrawn with the task list, keeps keyboard focus across redraws, and follows dark mode and Focus View.
- [x] Timer data lives in `state.plugins.taskTimer.data` at `dataVersion: 1`, so it is in every backup that holds the document. `host.migrateData()` is the forward-migration path (data and version written together); there is nothing to migrate yet.
- [x] Restore preflight (§7 step 3): the restore question lists the plugins found in the backup and what happens to each one's data.

**Gate — met Dec 8 2026 on the web dev server, with two parts checked by test only.** In the running app: *Customize Task Buttons → Task Timer → Add* was the only setup; Play started the task and the routine clock; Pause, switching tasks, Stop, completing the running task, deleting it, Complete Cycle, switching routines (with the notice) and returning, reload mid-run with both answers, the history dialog with delete-after-confirm, and Remove all behaved as specified, at desktop width, at 375 px and in Focus View. The strip stayed in view with a 27-task list (it sits outside the scrolling list). **Backup and restore was checked through the restore functions in a test, not through the file picker**, and **offline is covered by the precache guard (`test:sw`), not by adding the plugin with the network off.**

**What was built (Milestone D):**

- **Data** (`TIMER_DATA_VERSION = 1`): `running` (the one run in progress: routine, start, last checkpoint, optional task), `open` (the timing of each routine's cycle in progress: total, task names, closed segments) and `cycles` (finished cycle timings per routine, oldest first). A segment is `{ taskId | null, startedAt, elapsedMs, endReason }`; `taskId: null` is a run of the routine clock. The unit is the cycle; there is no per-task headline figure.
- **End reasons:** `manual_pause`, `task_completed`, `switched_task`, `task_deleted`, `routine_stopped`, `routine_switched`, `routine_reset`, `routine_deleted`, `cycle_completed`, `plugin_disabled`, `interrupted`.
- **Rules that are easy to get wrong:**
  - Writes happen on Play, Pause, Stop, an event and a checkpoint, never per tick: every AppState save rewrites the whole document. The display ticks from the stored start time.
  - Plugin writes pass `{ system: true }`, so the undo wrapper takes no snapshot. Without it every Play and Pause added an Undo step that undid nothing (found in the running app).
  - **A cycle completion reaches plugins as two updates**: `taskCycleReset` unchecks the tasks, then `cycleCompletion.incrementCycleCount` raises the count in a write of its own. The first is indistinguishable from a manual reset, so the timing is filed as `routine_reset` and relabelled `cycle_completed` when the count follows within `COUNT_FOLLOWS_RESET_MS` (5 s). Found in the running app: the model's first version expected one update and recorded every completed cycle as a reset.
  - Unchecking by hand or by Undo leaves recorded time alone. Changes made in another tab are ignored by the timer.
  - One run is capped at 24 hours and a negative duration (clock set back) is saved as 0.
  - Switching routines stops the timer (`routine_switched`); the cycle's timing stays open and Play on return continues it. A run found at startup in a routine that is not open, or not shown there, is closed at its last checkpoint without asking.
- **New host abilities** (`PluginManager` host): `registerRoutineFooter(def)`, `refreshRoutineFooters()`, `addDisposer(fn)`, `isShownInRoutine(routineId)`, `getDataVersion()`, `migrateData(toVersion, migrate)`, `confirm(options)`. New events `pluginShown` / `pluginHidden` tell a plugin when the user ticks or unticks a routine, or removes the plugin.
- **Routine footer slot:** `modules/ui/routineFooterRegistry.js` (static-only, like the task option registry). `#routine-footer-slot` is created as the last child of `.task-card` only while a plugin has something to show, and `taskRenderer.renderTasks` redraws it. It is a sibling of the scrolling list, so it does not scroll away and no Focus View geometry constant changed. A footer may also give `celebrationLine({ routineId, cycleNumber })`: a short phrase about the cycle just completed (the Task Timer's "0:03 timed", only when that very cycle was timed). Focus View's cycle-complete card puts it in its summary line beside "2 tasks done" and hides the footer slot while it celebrates (Dec 2026); the card redraws the summary on `onRoutineFootersRendered`, because the timer files the cycle just after the card first draws.
- **Restore preflight:** `describePluginsInBackup(payload, offered)` in `pluginData.js` gives each plugin in a backup one of `restores`, `notAdded`, `newer`, `unknown`, `unreadable`, from the file alone; `buildRestoreMessage()` adds one sentence to the restore question.
- **Catalog:** Task Timer is the first entry and is **not** `devOnly`, so a released build lists it under *Plugins* (named *Task Button Plugins* until Dec 2026). It stays off until the user adds it.
- **Tests:** `tests/taskTimer.tests.js` (38: state machine, catalog, footer registry, visibility events, the plugin running in a real `PluginManager` with a clock the test moves, backup and restore).

**Not done in Milestone D:**

- ~~The timer is not shown in the help window.~~ Decided and built Dec 12 2026: see "the cycle time moved into the Help window" below.
- The result notice after a restore (§7 step 9) still says only whether plugin data was restored or partly left out; it does not name each plugin.
- History is never pruned automatically. The whole plugins section is capped at 1 MB; when a write is refused the timer says so once and times nothing until history is deleted.
- A second open tab neither sees nor affects a running timer until it reloads.
- The legacy `triggerHook` / `onTask*` methods on `PluginManager` (used by the removed example) are still there with their tests.
- Checked on the web dev server only: not on the Chrome extension, iOS, Android or desktop builds (§9, §9a). Merging and releasing this branch offers Task Timer on all of them.
- Only the test files for the touched modules were run (`taskTimer`, `pluginController`, `pluginData`, `basicPluginSystem`, `backupRestoreManager`, `constants`, `taskRenderer`, `taskDOM`, `undoRedoManager`, `taskOptionsCustomizer`), plus `test:sw`, `test:meta`, the validators, lint and `build:web`. The full suites, `test:journey`, `test:a11y`, `test:contrast` and `test:layout` were not run.

**Changed after Milestone D (Dec 12 2026) — timer history moved into the History modal:**

- The separate **Timer History** dialog is gone. A routine's cycle times are the **Times** tab of the History modal (stats panel → History), beside Events and Cleared Tasks, and the strip's History button opens the modal on that tab. One place for a routine's past, one modal frame, one set of colours.
- **History tab registry:** `modules/features/historyTabRegistry.js` (static-only, like the other two registries) is the third place a first-party plugin may put UI. A definition is `{ id, pluginId, icon, labelKey, hasContent?(ctx), render(ctx) }` with `ctx = { routineId, isRefresh }`. `historyManager` lists the tabs once, when the modal opens, for the open routine: registered, the plugin turned on for that routine, and `hasContent` not false. A tab neither appears nor disappears while the modal is open, except when its plugin is removed (the modal goes back to Events).
- **New host abilities:** `registerHistoryTab(def)`, `refreshHistoryTab(tabId)` (redraws only while that tab is on screen, and passes `isRefresh: true` so the plugin keeps what the user expanded, which is also what keeps the panel where the user scrolled it) and `openHistoryTab(tabId)` (only the plugin's own tabs; needs the `openHistoryModal` dependency, declared in the `basicPluginSystem` manifest).
- **Clear All stays about events.** The header button is hidden on a plugin's tab; the Times tab has its own **Delete timer history**, with its confirmation. Clearing events never deletes timings and the reverse.
- The strip's History button is one element for the life of the plugin. The History modal returns focus to what opened it, and the strip is redrawn while the modal is open (a checkpoint a minute); a button rebuilt on each redraw would be gone by then.
- With three tabs the row sizes each tab to its name (`history.css`), so Events, Cleared Tasks and Times sit on one line on a 375px phone.
- Not built: a cycle's time on its "Cycle Completed" event row. The two records do not line up (events are capped at 100 and cleared separately; a cycle ended by a reset or a routine switch has a time and no completed row).
- Tests: `tests/historyManager.tests.js` (plugin tabs: registration, visibility, drawing, redraw, removal while on screen) and `tests/taskTimer.tests.js` (the strip opening the real History modal on Times, delete, a checkpoint with the tab open, the tab going with the plugin). `test:contrast`'s Task Timer pass measures the Times tab.

**Changed after Milestone D (Dec 12 2026) — the cycle time moved into the Help window:**

MJ's decision: the timer should use the Help window instead of adding a bubble of its own, and a task's time belongs on the task. The strip stays as a choice for people who want it.

- **Where the times show.** Each task's time is on its row, on a line under the name (not inside the Play button: task buttons can be behind the three dots; not beside the name either, where on phones it sat under the three-dots button — moved Dec 2026). It ticks while the task runs and keeps its total for the rest of the cycle. The cycle time is in one of three places (`cycleTimePlace()` in the plugin):

| Help window | "Timer Strip" | Cycle time | Stop | Pause on a task |
| --- | --- | --- | --- | --- |
| On | Off (default) | The Help window's resting line | In that line | Pauses the task; the cycle clock continues |
| On or off | On | The strip under the tasks (the Help window is as it was before the timer) | In the strip | Pauses the task; the cycle clock continues |
| Off | Off | Nowhere live; History → Times afterwards | — | Pauses the task **and** the cycle clock |

- **The hidden-clock rule.** When the cycle time is on screen nowhere, the cycle clock runs only while a task is being timed: Pause stops both, so does checking off or removing the running task, and the cycle's total is the sum of its task times (`clockFollowsTask` in `pauseTask` / `applyEvents`). There is no question on Pause. A run found interrupted with nowhere to ask is closed at its last checkpoint.
- **In the Help window.** While the cycle clock runs the window rests on "Cycle time m:ss" with a Stop button. Temporary messages (Cycle Complete, a mode's description, a tip) take the window for their time and the timer line returns. Pressing Play while a tip or a mode description is showing ends that message, so the time is seen at once (found by the contrast pass: the customizer's 10-second tip hid a timer that had just started). A tap steps timer → task count and size → the last message → timer; there is no double tap. An interrupted run shows as a line that stays until it is answered; a tap on it opens the two choices (Keep running / Stop at <time>, with Not now leaving the line up).
- **The setting.** "Timer Strip" (called "Show timer strip" until Dec 2026) is a switch in Personalization → Layout, under Help Window, shown once Task Timer is added (until Dec 2026 it was a row under Task Timer in Customize Task Buttons, which chooses a task's buttons; the catalog's `place` now says where a plugin setting goes). Off by default, stored in the plugin's own section (`plugins.taskTimer.settings.showStrip`, optional; `SCHEMA_2_6.md` → Plugins). It applies to every routine and travels in a full backup.
- **Three new extension points**, each a static-only registry like the first three, so a first-party plugin now has six places to put UI:
  - `modules/ui/helpLineRegistry.js` — `host.registerHelpLine({ id, render(ctx), onTap?(ctx), tapLabelKey?(ctx) })`, `host.refreshHelpLine()`, `host.isHelpWindowOn()`. Rules in `MESSAGING_SURFACES.md` §1.
  - `modules/task/taskNoteRegistry.js` — `host.registerTaskNote({ id, render({ taskId, routineId }, existing) })`, `host.refreshTaskNote(noteId, taskId?)`. A note is appended to the row's `.task-content` after each task list render; returning the element it was given updates it in place, returning null removes it.
  - Plugin settings — declared in the catalog entry (`settings: [{ id, labelKey, descriptionKey, default }]`), listed and changed through `PluginController` (`listPlugins()` rows carry `settings`, `setSetting(pluginId, settingId, value)`), read by the plugin with `host.getSetting(id, fallback)`. On/off values only.
  - Also new on the host: `choose(options)` (the app's choice dialog; resolves the chosen value or null).
- Both new registries are static imports of boot-critical modules, so both are in the service worker's precache list (`test:sw`).
- Tests: `tests/helpWindowManager.tests.js` ("A plugin's line"), `tests/taskTimer.tests.js` ("Help window line", "Task note", "Where the times show", the model's `clockFollowsTask`), `tests/pluginController.tests.js` (host abilities, `setSetting`, the customizer row), `tests/pluginData.tests.js` (settings kept, cleaned and restored). `test:contrast`'s Task Timer pass measures the line and the task time with the strip off, then the strip and the Times tab with it on.
- Checked in the running app on the dev server at 375 px, in light and dark and in Focus View: all three rows of the table, the tap steps, Stop, the setting switched on and off mid-run, and a reload mid-run with both answers.

**Dec 2026 (v2.712–v2.714), after use on a phone:**
- A task's time is on a line under its name (`.task-notes`, set in by `--task-text-indent`), not beside it, where on phones it sat under the three-dots button.
- Plugin settings carry a `place` (`PLUGIN_SETTING_PLACES`): "Timer Strip" (was "Show timer strip") is a switch in Personalization → Layout under Help Window, not a row in Customize Task Buttons, whose section is now "Plugins".
- The Focus View Task panel uses the same registries, with no plugin code of its own: the task button is drawn labelled below the arrows (Start timer), the card is a note host (notes join its indicators row, except one a button names as its own with `noteId`: Task Timer's time sits beside its button, which is then a play / pause icon; Dec 2026, under Complete task before), and while that panel is showing the routine footer (the strip) moves to the bottom of its card.
- A seventh extension point, `modules/ui/pluginIntroRegistry.js` — `host.registerIntro({ slides: [{ titleKey, bodyKey, render? }] })`: a plugin's introduction, shown once by `ui/pluginIntroDialog.js` on top of Customize Task Buttons when the plugin is added (`settings.pluginIntrosSeen`, cleared when tour prompts are switched on), and again from the row's "How it works" button. Task Timer's has three slides with mock-up diagrams in the theme's colours.

**Dec 2026 (v2.716), the timing rules by mode, after use:**
- The cycle clock (Auto and Manual Cycle) keeps counting between tasks and pauses on Stop, when the **last task** is checked off, on a **mode change** and on a routine switch; it never pauses for one task checked. Two derived plugin events carry this (`allTasksCompleted`, `routineModeChanged`, `pluginEvents.js`), and every routine event now has the routine's `mode`. A mode change tells the user it paused the timer.
- A routine's own theme changing (`routine.theme`) gives `routineThemeChanged` (`fromTheme`), last in that routine's events (Dec 2026). It carries no timing; the timer redraws on it, so the strip's words ("cycle", "check-in") follow the new theme instead of waiting for the next task event (editorial review).
- **Resume** (`startClock` in the model) continues a paused cycle without a task. While a cycle is paused the Help window line stays, with Resume, until the cycle ends (the owner's choice over Resume in the strip only).
- **To-Do mode has no cycle clock** (`running.mode: 'todo'`): a task's To-Do time is kept apart in `data.todo`, the line and the strip show the **Total** of the tasks still in the list, and a task that leaves the list takes its time to `data.todoDone` (capped at `LIMITS.TASK_TIMER_TODO_HISTORY_MAX`), the Times tab's To-Do section. Nothing done in To-Do mode adds to or takes from a cycle's time; a completion there does not file the paused cycle, which continues when the routine is back in a cycle mode. (The owner first proposed adding To-Do time into the cycle; keeping them separate was agreed as simpler.) The data shape grew additively, without a `dataVersion` bump.
- Clearing: **Clear this cycle's time** in the Times tab, and **Clear Timer History** in Settings → Reset Options through an eighth extension point, `ui/pluginResetRegistry.js` (`host.registerResetOption`). Plugin writes are outside Undo (`system: true`), so both ask first and say they cannot be undone.
- The **Plugins window** (`ui/pluginsWindow.js`, main menu → Rewards & Extras → Plugins) offers the same choices as Customize Task Buttons' Plugins section through shared `ui/pluginActions.js`, plus a Settings link into Personalization (`openModal({ section })`).

**Dec 20 2026, after a review of the timer and of To-Do against the cycle modes:**
- **The times stay separate by mode** (the owner's decision, after weighing one time per task in both modes). What the user sees on a switch is explained instead: the first time a routine that has times (a cycle in progress, or To-Do times in the list) is switched between To-Do mode and a cycle mode, one notification says each keeps its own times (`plugin.taskTimerModeNoteToTodo` / `…ToCycle`, shown for `UI_TIMEOUTS.TASK_TIMER_MODE_NOTE`). Once ever, remembered as `modeNoteSeen` in the timer's data (kept by Clear Timer History); later switches show the short "paused" line as before. A switch between Auto and Manual, one made by Undo, and one in a routine with no times say nothing and do not use it up. `host.notify(message, type, duration?)` gained the optional duration for it.
- **Undo follows the routine back in two more places** (Undo snapshots hold the routine, not plugin data; only an undone completion was covered):
  - a To-Do task that Undo brings back (an undone clear or delete) takes its time off the To-Do history and shows it on its row again (`restoreTodoTask`, on `taskAdded` with source `undo`); a Redo files it again;
  - a cycle count that goes up under Undo files a cycle only when the same update changed the tasks, as a Redo of a completion does. An Undo of History's Reset Routine Progress raises the count and nothing else; before this it filed the cycle being timed as a second "Cycle N" and stopped the timer (seen in the app, Dec 20 2026). Known corner, left: Complete Cycle pressed in Manual mode with every task unchecked, then Undo, then Redo, raises the count with no task change, so that Redo leaves the timing in progress.
- **Looked at and not a fault:** the review also listed "Undo of a reset by hand loses the row times". The app has no reset without a completion: every reset the timer sees (`isResetting`, raised only in `taskCycleReset.js`) counts a cycle, and its Undo was already handled (checked in the app: the times come back, paused). Uncheck All and the daily auto-uncheck are ordinary changes that leave recorded time alone. The model's `routine_reset` reason remains only for a completion whose count never arrived.
- **A lesson from this pass:** check a model-only finding in the app before fixing it, and press the app's real control. The first check of the Reset Routine Progress case pressed `#preferences-undo` (hidden, in Personalization) instead of `#undo-btn`, concluded the app offered no Undo there, and the guard was removed for a day's worth of minutes before the mistake was caught.
- **Finished cycles are not capped** (the owner's decision, Dec 20 2026: the storage limit is the cap). Nothing is trimmed automatically; the plugin section's 1 MB limit is reached after roughly 570 fully timed cycles of a ten-task routine, after which a save is refused, the timer says so (`plugin.taskTimerNotSaved`), and the user makes room with Delete timer history or Clear Timer History. Do not add automatic trimming.
- **A To-Do task that stays in the list keeps one running total** (the owner's decision, Dec 20 2026). A task not marked for clearing is unchecked when the list completes and keeps its time; timing it again adds to it, and nothing is filed in the To-Do history until the task leaves the list. Do not start it over on a completion. Pinned by a test in `tests/taskTimer.tests.js`.
- The data shape grew additively again (`modeNoteSeen`), without a `dataVersion` bump. Tests: `tests/taskTimer.tests.js` (the model rules, and each flow through the plugin system).

**Dec 20 2026 — announcing a plugin to returning users (`modules/ui/pluginAnnouncement.js`):**
- **Why:** every platform updates quietly (the Chrome extension most of all), so someone who already had their routines never learned the timer existed. The owner chose a dialog the user has to answer, with the diagrams, over a Help window line.
- **What shows:** the plugin's own introduction (`pluginIntroDialog`, the "How it works" slides) as an *offer*: "New in miniCycle" under the title, **Add {name}** as the one primary button on every slide, the Close bar reads **Not now**, Next is a plain button and the last slide has no "Got it", and a click outside does not close it (it is shown once; a stray click must not use it up). Add goes through `applyPluginAction` like the two plugin lists and marks the introduction seen; Not now says where the Plugins window is.
- **Who:** `findPluginToAnnounce` — a catalog entry with `announce: { since }`, a document created before `since` (or with no `metadata.createdAt` at all: every document a current build creates has one), past the first run (`onboardingCompleted` or `firstRunWelcomeDismissed`), an open routine, not yet seen, and no namespace for the plugin (added and removed counts as knowing it). `since` must never be a day still to come, or a brand-new user would count as returning until it passed; a test holds that.
- **When:** `UI_TIMEOUTS.PLUGIN_ANNOUNCEMENT_DELAY` after `afterApp` (boot, and again after an in-place restore or import). Never over another modal (`isModalOpen`, or any open `<dialog>`); then nothing is remembered and the next launch tries again.
- **Once:** `settings.pluginAnnouncementsSeen[pluginId]`, written before the dialog opens, in the document so it travels with a backup. Turning tour prompts back on clears `pluginIntrosSeen` but not this.
- **Slides before the plugin runs:** a plugin's introduction used to exist only while its code was running. A definition may now carry `describeIntro(getState)`, and `pluginController.previewIntro(id)` loads the plugin's module and asks for the slides without registering, enabling or storing anything. Task Timer's slides moved out of `createTaskTimer` into `taskTimerIntroSlides(getState)` for this; `host.registerIntro` uses the same function.
- A manifest module (`pluginAnnouncement`, FEATURES, optional, after `pluginController`), in `BOOT_CRITICAL`. Tests: `tests/pluginController.tests.js` (the rule, the offer dialog, both answers, the busy and new-user cases) and the journey "a returning user is offered the Task Timer once".

**Dec 28 2026 — Start the Next Task Automatically (the owner's request):**
- **What:** a second timer setting (`plugins.taskTimer.settings.startNextTask`, off by default). On, the user's own check-off of the task being timed starts the next task at the same moment, in the same run: the finished task closes as `task_completed` and nothing pauses between them, even under the hidden-clock rule (`applyEvents(..., { nextTask })`, `startNextTask` in the model). A reset, Undo, Redo or another tab never starts one.
- **Which task:** the next unchecked task after the finished one in the order the list shows (its saved sort), then the ones left above; a task the routine's search hides is skipped (the owner's decision). Started in the middle, it goes on down and comes back. Decided from state by `utils/routineView.js` (`readRoutineView`, `taskMatchesView`, `nextOpenTaskInView`), which the task search now uses for its own filtering too, so the two cannot disagree.
- **The Task card agrees:** after a task is checked off (on the card or in the list while Focus View is open) the card goes on from it by the same rule (`focusTaskPanel._afterTaskId`); it went back to the first unchecked task until then. The card's code loads with Focus View, so a check-off made in Home View is not remembered there: the card then opens on the first unchecked task, as before. Tasks store no completion time, and adding one was not worth a stored-data change for this.
- **Where the switch is:** a second setting place, `PLUGIN_SETTING_PLACES.SETTINGS` — Settings → Behavior → Plugins, drawn on each open by `settingsUIManager` (hidden while no plugin is added), beside the app's own behaviour switches; Layout keeps what shows on screen. The Plugins window card has a button per place: **Settings** (`openSettingsModal({ section })`, provided by `settingsManager`) and **Layout** (Personalization, as before).
- Tests: `tests/taskTimer.tests.js` ("Start the next task automatically"), `tests/focusTaskPanel.tests.js`, `tests/settingsUIManager.tests.js` ("Plugin switches in Behavior"), `tests/pluginController.tests.js` (the card's two buttons), and the journey "the timer starts the next task when its task is checked off, and the Task card agrees".

**Dec 29 2026 — the Stopwatch and the Timer (version 1.1.0, the owner's design):**
- **One plugin, two buttons.** The existing button is the **Stopwatch** ("Start stopwatch"), on by default; the **Timer** (the hourglass) counts down, off by default. Customize Task Buttons gives Task Timer a box with a checkbox per button (task option `choice`, `task/taskOptionRegistry.js`; the choice is per routine in the timer's data, `buttons`). The last one unchecked hides the timer in that routine; shown again with none on, the Stopwatch comes back. Until the per-task redesign below, row buttons carried a `markIcon` (clock / hourglass) before play / pause.
- **Its own clock, linked to the Stopwatch by a setting** (`taskTimerModel` THE COUNTDOWN, Dec 2026): the countdown (`countdowns[routineId][taskId] = { spentMs, armedAt, alerted? }`) counts from `armedAt` and nothing else; the model never ties it to a Stopwatch run. One counts at a time (`armCountdown` pauses another); its pause, its task checked off, a routine switch, a mode change and the plugin hidden there pause it (`pauseCountdown`). **Timer Also Starts the Stopwatch** (`timerStartsStopwatch`, a SETTINGS-place plugin setting, **on** by default) is the plugin's: on, Timer ▶ starts the task's Stopwatch too and the Timer's pause or Reset pauses it, while the Stopwatch's pause leaves the Timer counting; off, the Timer adds nothing to History. Until Dec 2026 the countdown was armed over the task's timing (`closeTask` stopped it), so starting the Timer always lit the Stopwatch, which users read as a fault.
- **Length on the task**, not in plugin data: `task.plugins.taskTimer.countdownSeconds` through the new host `getTaskData` / `updateTaskData`, which keep the recurring template in step. It travels with the task (`.mcyc`, templates, duplicates); older readers ignore it.
- **A duplicate keeps the buttons** (Jan 2027): the choice lives in the timer's data under the routine's id, so a Duplicate (new id) went back to the defaults, Stopwatch on and Timer off, and the Timers its tasks carried were never drawn (`renderCountdownNote` draws only where the routine shows the Timer). The catalog entry now lists `routineSetup: ['buttons']`, and both Duplicates copy those entries to the copy in the same `AppState.update()` that stores it (`routine/routineCopy.js` `copyRoutinePluginSetup` → `utils/pluginData.js` `copyPluginRoutineData`). What the timer recorded (`open`, `cycles`, `todo`, `todoDone`, `countdowns`) is not set-up and stays with the original, as History does. A `.mcyc` file still carries no button choice. Journey: "duplicating a routine keeps its timer buttons, not its times".
- **A Timer per task** (Dec 29 2026, the owner's redesign, after every task showing 5:00 cluttered the list): the hourglass among a task's buttons gives THAT task a countdown (`countdownOn: true`, `withCountdownShown`) at **Default Timer Length**, and says so with a **Change** button (Set timer; host `notify` takes one action). Pressed again it takes the Timer off, asking first once started; the length stays on the task, so adding it back restores it, and a later change of the default leaves added Timers alone. The countdown under the name has its own **play / pause** (`COUNTDOWN_ACTION.TOGGLE`), then Set timer / Reset. A task stored with a length but no `countdownOn` (the old shape) keeps its Timer; one at the default loses it (`hasCountdown`). On the Task panel the hourglass ("Add timer") goes while the countdown shows (`noteHidesButton`).
- **Default Timer Length** is a new kind of plugin setting, a **length** (`PLUGIN_SETTING_TYPES.LENGTH`, with `min`, `max`, `hintKey`; stored as whole seconds, `pluginData` `MAX_SETTING_NUMBER`): Settings → Behavior → Plugins draws it as a button showing the length that opens the Set timer window (`settingsUIManager.onPluginLengthClick`).
- **The Stopwatch is a plain play / pause again** (the owner's call, Dec 29 2026): its clock mark only told it apart from the Timer's play, which is on the countdown now. The two-icon standard stays, unused (`markIcon`, the 40px `.plugin-task-btn--marked` tab, `--task-option-mark-icon` / `--task-option-mark-action-icon`), with a registry test keeping it working.
- **Reset rules:** checking or unchecking leaves the countdown. Set timer becomes **Reset** once it has started; Reset puts it back and stops the timing with it. A cycle's reset or completion resets every countdown of the routine (cycle modes); so do the task leaving the list, Clear Timer History and a replaced routine. To-Do mode: only Reset.
- **At 0:00** (once, `alerted`): a ding (`SOUNDS.TIMER`, Sound effects decides; the Timer's tap calls `prepareSound` so iPhone allows it later), a notice, and it counts on ("+0:42"); it never checks the task off. While a countdown runs, the host's one **system notice** is set for its 0:00 (phone apps: the OS; Chrome extension: alarms, kind `plugin`; web/desktop: a page timer that posts only while hidden). It uses the permission already given for reminders and asks for none, and goes out only while the user's System Notifications switch (Reminders, `customReminders.browserNotifications`) is on: off, the host keeps it and hands it over if the switch is turned on before it is due (`basicPluginSystem.syncSystemNoticeSwitch`). A Timer started with the switch off says once where to turn it on (`noticeHintSeen`), and the Reminders window names the Timer under the switch while Task Timer is added (catalog `systemNoticeNoteKey`).
- **Set timer dialog** (`ui/countdownDialog.js`): quick choices and Hours / Minutes / Seconds number boxes. Task panel: Stopwatch and Timer on one line, centred, Set / Reset under the countdown (the owner's call).
- **Existing users** (data stamped before 1.1.0) are told once that the button is now the Stopwatch (`stopwatchNoteSeen`). The introduction has a Timer slide (2 of 4).
- **Later, separately (agreed):** a setting to run several stopwatches / timers at once, off by default.
- Tests: `tests/taskTimer.tests.js` (Stopwatch and Timer buttons, Countdown rules, The Timer on the page, The Timer at 0:00), `tests/pluginData.tests.js` (task.plugins), `tests/recurringWatcher.tests.js`, and the journey "the Timer counts down, resets, and travels with its task".

### Milestone E — Release hardening and small beta

- [ ] Exercise all supported environments and distribution targets; verify offline module availability when bundled.
- [ ] Run `cd web && npm run build:chrome-full`; inspect the generated MV3 package and test first-party plugin enable/disable, timing, side-panel closure/reopen, and restore offline.
- [ ] Check generated extension for unexpected remote scripts, inline JavaScript, `eval`/code-string execution, new permissions, missing plugin assets, and build drift.
- [ ] Keep Lite (`chrome/lite/`) explicitly out of scope unless a separate Lite-specific design is approved; do not assume the full build updates Lite.
- [ ] Run existing `basicPluginSystem`, `taskOptionsCustomizer`, task lifecycle, backup, migration, accessibility and journey tests plus new tests.
- [ ] Test with volunteers, including the users who asked for timing if contact is available/appropriate.
- [ ] Review storage growth and actual UX confusion; fix only high-impact issues.
- [ ] Update user manual, data schema documentation, release notes and future-work status.
- [ ] Explicitly mark Task Timer v1 **complete** and resume priority on Task Cycle.

---

## 9. Chrome extension compatibility — packaged, optional first-party plugins

**Target for v1:** The **full** Chrome/Chromium side-panel extension (`chrome/full/`), not the separate Lite popup (`chrome/lite/`). The full extension is built from the canonical `web/` source using `cd web && npm run build:chrome-full` (see `chrome/README.md` and `web/scripts/build-chrome-full.cjs`). Its current generated files already include `basicPluginSystem.js` and `exampleTimeTrackerPlugin.js`, but their presence **does not mean the timer is currently wired or enabled**.

### Distribution rule: installed by the user, packaged by the developer

- The full extension uses **Manifest V3**. For a Chrome Web Store-distributed extension, operational plugin JavaScript must be **inside the submitted/reviewed extension package**, rather than downloaded and executed afterward. The standard extension-page CSP also disallows arbitrary remote scripts, inline JS, and string-to-code execution. See the official [MV3 additional requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements) and [extension CSP guidance](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy).
- **Approved v1 model:** Bundle a trusted Task Timer module with the extension; register it in a first-party catalog; leave it dormant until the user chooses **Add/Enable** in Task Options; allow independent **per-routine** button visibility. This is an in-app feature activation, **not a Chrome extension installation** and not a new Web Store permission grant.
- A future remote catalog may deliver descriptive metadata or non-executable configuration **only when all feature logic is packaged**. Do not load remote `.js`/WASM, call `eval`/`new Function`, treat downloaded strings as executable commands, or introduce a generic code interpreter to bypass MV3 review.
- Chrome extension updates deliver new plugin **code versions**. In-app toggles control which packaged capabilities users activate; they cannot install arbitrary new code from a server. Review relevant Chrome policies again before introducing any different plugin distribution model.

### One source, two builds; Lite stays separate

1. Author timer state machine, storage contract, UI integration, events and tests in `web/`. Avoid a second copy of the feature in `chrome/full/`.
2. Run `cd web && npm run build:chrome-full`; verify the generated extension includes all required plugin modules/assets and that dynamic imports resolve to packaged local resources under its CSP.
3. Test the **full side-panel** UX, including narrow widths, page/side-panel transitions, "Open in full tab," focus and keyboard navigation, and routine timing while the panel is closed and reopened. Persist timestamps/checkpoints rather than depending on continuously firing intervals.
4. Verify the plugin can be enabled and used **fully offline** once the extension package is installed. An extension-local bundled module must not depend on a web-app service worker or network fetch.
5. Keep `chrome/lite/` explicitly **out of v1 scope**. It is an independently maintained Lite popup, not generated from full web source; copying full plugins into Lite would be a separate product and engineering decision.
6. Avoid adding `chrome.storage`, `alarms`, host permissions or background features *unless an actual tested requirement justifies them*. The current full extension uses extension-local web storage and has its own MV3 service worker for side-panel setup; don't assume that background worker can run a timer continuously.

### Chrome-specific backup and data semantics

- **Full backups remain portable across supported web/PWA and full-extension installations**, provided core and plugin data versions are compatible and the restore explicitly supports the envelope. Use the same plugin IDs, data versions, and migration rules on both platforms.
- The web app (`https://minicycle.app`) and the extension (`chrome-extension://...`) have **separate storage origins**. Enabling Task Timer in both places does **not** synchronize timing history; a supported backup/restore transfer can move data, but automatic sync is outside this initiative.
- When restoring offline into the full extension, a **bundled compatible** plugin may be activated without a download after user confirmation. If the installed extension build does not include a compatible plugin, restore routines first and **preserve its plugin data inertly** for a future extension update. Preserve pending plugin history in *subsequent* extension backups too.
- Verify that the full extension's file import/export workflow works from the side panel and full tab without relying on PWA service-worker behavior. Keep older pre-plugin backup files compatible and preserve unknown namespaces.
- A backup can **suggest a required plugin**, but must never execute code, bypass the first-party registry, or silently alter extension permissions.

### Chrome-specific acceptance checks

| Check | Required result |
| --- | --- |
| Rebuild full extension from `web/` | Packaged plugin code/assets present; no manual drift or missing import |
| Chrome MV3 review/CSP | No remotely hosted executable logic, inline scripts, `eval`, or unexpected permissions |
| Fresh full-extension install | Timer absent from task UI until enabled; existing routines work unchanged |
| Enable bundled timer with network disabled | Successful activation; task option and footer work offline |
| Close/reopen side panel or open full-tab view | Persisted elapsed time and end-reason history follow the defined interruption policy |
| Export from web/PWA, restore in full extension | Core data and compatible timer history restored without silent loss |
| Restore with plugin data but missing plugin code | Core succeeds, plugin history preserved pending future update; rebackup retains history |
| Existing Chrome Lite popup | No unexpected behavior or scope expansion |

**Release gate:** Do not advertise Task Timer as supported in the full Chrome extension until a generated MV3 build passes these checks. Chrome support is a **platform validation step for the shared feature**, not a separate plugin framework or marketplace.

### 9a. The other builds made from `web/`

The iOS and Android apps (Capacitor, `mobile/`) and the desktop app (Electron, `desktop/`) are built from the same `web/` source as the Chrome extension, by the same release script (`update-version.sh --ios --android --desktop`). They get the plugin code automatically, so they are **in scope by default** and need the same checks before the feature is called supported there:

- **Activation offline:** enabling the bundled plugin works with no network on each (all three already boot offline from a packaged payload).
- **Lifecycle:** timing survives what each platform does to a running app — iOS/Android backgrounding and process kill (the WKWebView / Android WebView is suspended, so no interval runs), desktop window close and reopen. Same rule as Chrome: persisted timestamps are the truth, never a running interval.
- **Storage and backups:** each app has its own storage (iOS `capacitor://localhost`, Android `https://localhost`, desktop `app://minicycle`), separate from the web app and from each other. Backups move timer data between them; nothing syncs.
- **WebKit:** the iOS app is a WKWebView. Run `npm run test:webkit` and `npm run test:journey:webkit` for the timer before an iOS release.

If one of these is held back from v1, say so in this section and hide the plugin there (a platform check in the plugin catalog), rather than shipping it untested.

---

## 10. Acceptance test matrix (release blockers)

| Test | Expected result |
| --- | --- |
| No plugin installed | miniCycle boots and behaves exactly as before; no timer UI |
| Install/enable while offline (bundled plugin) | No network needed; task option appears only for selected routine |
| Play Task A → pause | Routine continues, Task A segment closes once |
| Play Task A → Play Task B | A closes/pauses once, B runs, routine elapsed remains continuous |
| Complete running task | Task segment ends with `task_completed`; routine continues |
| Last-task completion triggers auto-reset | Timing closes in correct order; no missing/duplicate history; auto-reset still works |
| Complete All / manual reset | Active sessions close with correct end reason |
| Delete task while running | Task segment closes, history preserved with stable historical identifiers |
| Re-render task list / open completed dropdown | Timer state survives; no duplicate event listeners/buttons |
| App backgrounded or killed and reopened | Deterministic elapsed time and interruption policy; no tick-dependent loss |
| Disable plugin, then re-enable | UI disappears/reappears; timing history intact |
| Backup, uninstall/disable, restore | Timer history returns when plugin is compatible |
| Restore same backup offline on install without plugin | Core routines restored; timer payload remains pending and intact |
| Rebackup while plugin missing, restore on a compatible install | Timer payload survives round trip |
| Unknown plugin name in backup | No code is run; payload preserved; ordinary routines restored |
| Backup dataVersion newer than installed plugin | No unsafe downgrade; payload preserved; clear pending warning |
| Corrupt plugin section, valid core | Safe, explicit core-versus-plugin recovery behavior; no silent data loss |
| Corrupt core document | Rejected before replacing existing state |
| Storage quota / interrupted restore | Previous data/safety backup recoverable; no false success message |
| Old pre-plugin full backup | Restores as before; absence of plugin section handled safely |
| Import/export individual `.mcyc` routine | Ordinary task behavior intact; plugin-history support clearly documented rather than assumed |
| Keyboard/screen reader / three-dots / mobile | Play/Pause has correct focus, labels, pressed state and safe touch targets |
| Change system clock during a session | Elapsed handling follows documented policy; no absurd or negative duration saved |
| Full Chrome MV3 extension bundle | Timer code included locally; no remotely executed plugin code; activation works offline |
| Chrome side panel close/reopen | Timer and history recover according to documented interruption policy |
| Web backup restored in full extension | Core + compatible plugin data preserved; no cross-origin auto-sync assumed |
| iOS / Android / desktop app (§9a) | Same results as the web app; timing survives backgrounding, process kill and window close |
| Full-extension backup while plugin unavailable | Unknown/pending plugin data remains intact on rebackup |

**Automated tests should favor behavior and invariants over only implementation details:** same app behavior when disabled, no unintentional data loss, exactly-once session closure, and a real offline restore-and-rebackup round trip.

---

## 11. Decisions still to confirm before coding

These are **small product decisions**, not reasons to delay writing the tests or storage foundation:

> **Decided Dec 7 2026 (MJ):**
> - **#1 Routine switching — stop.** Switching routines closes the running task and routine segments with `routine_switched`. Accumulated time is kept; pressing Play on return continues from the total. Time spent in another routine never counts toward this one (the timer never ticks in the background in any design — elapsed time is always derived from stored timestamps — so the choice is only about what the away time belongs to).
> - **#3 Interrupted sessions — ask to resume.** On the next open, show the unfinished session and let the user keep it running or close it at the last saved checkpoint (`interrupted`).
> - #2, #4–#10: the recommended defaults below stand unless MJ says otherwise.

1. **Routine switching:** Stop/pause active timers on switch (recommended v1) or allow timing to continue in background? Do not ship ambiguous behavior.
2. **Routine Stop vs Reset:** Stop ends the active routine session without clearing historical time; Reset is a distinct checklist lifecycle event, not a history deletion command.
3. **Interrupted sessions:** Resume a running checkpoint with user confirmation, or close it at last reliable timestamp and mark `interrupted`? Pick one clear default.
4. **Per-routine visibility:** Installing the plugin globally should not automatically add Play/Pause buttons to every existing routine. Recommended default: explicit per-routine opt-in.
5. **Disabled-plugin storage:** Keep it indefinitely by default, with explicit user-directed deletion; document any future storage management controls.
6. **Routine-only `.mcyc` files:** Keep core-only for v1, or add separately versioned scoped plugin exports later; never silently discard user data while claiming it is fully backed up.
7. **Timer history retention/display:** Keep full source records; offer paginated or summarized views, not automatic destructive pruning.
8. **Naming:** “Install” when a real download exists; “Add” or “Enable” for a first-party feature already included with the app. For the Chrome extension specifically, use “Add/Enable,” never imply it downloads executable plugin code.
9. **Chrome support:** Full generated MV3 extension is included in the shared v1 release gate; Lite remains a distinct, out-of-scope port unless decided otherwise.
10. **iOS, Android and desktop:** In scope by default because they share the code (§9a). Decide before Milestone E whether any is held back from v1.

---

## 12. Release criteria and deliberate stopping point

This feature is **done** when a user can enable Task Timer from an existing customization surface, time tasks and routines with minimal interaction, view simple reliable history, disable it without losing data, and restore **both** routines and timer records from backups **without internet or an installed timer plugin**. The generated **full Chrome extension** must also support bundled optional activation, offline timing, and compatible backups before Chrome support is announced. Non-users see no extra clutter and experience no regression in routine completion/reset.

After this, move further time-tracking features—structured inspection answers, notes linked to timed jobs, comparisons, deep analytics, reporting, sync, collaboration—into **Task Cycle**, where they fit the paid product's distinct purpose.

### Explicitly not required for v1

- Full plugin marketplace or remote plugin hosting
- Third-party script installation
- User-configurable timer goals, Pomodoro cycles, billing or timesheet export
- Rich performance dashboards or charts
- Team accounts, cloud sync or collaboration
- A new core schema version solely because a plugin is enabled
- Installing any plugin before restoring ordinary miniCycle data
- Remotely downloaded executable plugins inside the Chrome extension
- Adding Task Timer to the separately maintained Chrome Lite popup, or to the web Lite app (`lite/`)

---

## 13. Source references for future implementers

Unless otherwise indicated, paths refer to `web/` on `sparkinCreations/miniCycle`; follow the repository's actual web/Chrome/native build process and do not manually duplicate generated mirror files without checking how they are maintained.

- Plugin base / manager: [`modules/other/basicPluginSystem.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/other/basicPluginSystem.js)
- Task Timer: [`modules/other/taskTimerModel.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/other/taskTimerModel.js) (state machine) and [`modules/other/taskTimerPlugin.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/other/taskTimerPlugin.js) (plugin). The prototype tracker it replaced was removed in Milestone D.
- Catalog and controller: [`modules/other/pluginCatalog.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/other/pluginCatalog.js), [`modules/other/pluginController.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/other/pluginController.js). The integration guide file was removed in Milestone D.
- Deferred boot manifest: [`modules/boot/moduleManifests.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/boot/moduleManifests.js)
- Task options UI: [`modules/ui/taskOptionsCustomizer.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/ui/taskOptionsCustomizer.js)
- Task buttons: [`modules/task/taskButtons.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/task/taskButtons.js)
- Task completion: [`modules/task/taskCompletion.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/task/taskCompletion.js)
- Routine reset: [`modules/task/taskCycleReset.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/task/taskCycleReset.js)
- File backup/restore: [`modules/ui/backupRestoreManager.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/ui/backupRestoreManager.js)
- IndexedDB backups/export: [`modules/storage/backupManager.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/storage/backupManager.js)
- Rescue backup: [`modules/boot/orchestrator.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/boot/orchestrator.js)
- Core version logic: [`modules/utils/schemaVersion.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/modules/utils/schemaVersion.js)
- Schema reference: [`docs/reference/SCHEMA_2_6.md`](https://github.com/sparkinCreations/miniCycle/blob/main/web/docs/reference/SCHEMA_2_6.md)
- Routine export/import schema: [`mcyc.schema.json`](https://github.com/sparkinCreations/miniCycle/blob/main/web/mcyc.schema.json)
- Existing plugin tests: [`tests/basicPluginSystem.tests.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/tests/basicPluginSystem.tests.js)
- Existing task-option tests: [`tests/taskOptionsCustomizer.tests.js`](https://github.com/sparkinCreations/miniCycle/blob/main/web/tests/taskOptionsCustomizer.tests.js)
- Chrome build and edition distinctions: [`chrome/README.md`](https://github.com/sparkinCreations/miniCycle/blob/main/chrome/README.md)
- Full extension build script: [`web/scripts/build-chrome-full.cjs`](https://github.com/sparkinCreations/miniCycle/blob/main/web/scripts/build-chrome-full.cjs)
- Current full MV3 manifest: [`chrome/full/manifest.json`](https://github.com/sparkinCreations/miniCycle/blob/main/chrome/full/manifest.json)
- Chrome MV3 remotely hosted code policy: [Chrome Web Store additional requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements)
- Chrome extension CSP: [Chrome Developers reference](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy)

**Final principle:** **A plugin may add capabilities and its own versioned data; it may not make ordinary miniCycle data unrecoverable.**
