# CLAUDE.md — miniCycle Implementation Rules

> This file is the **short operational summary** — auto-loaded by Claude Code every session.
> For the detailed reference, see `web/docs/working-on-code/CLAUDE.md`.
> If either doc conflicts with the actual code, **the code wins**.

## Before Non-Trivial Changes — Read These First

Auto-loaded `CLAUDE.md` covers the high-level rules; the specifics that prevent silent-failure bugs and cleanup oversights live in dedicated guides. **Read the relevant guide(s) before starting** if your change matches the description:

- **Wiring a shared function across modules** → `web/docs/working-on-code/MAKING_CODE_CHANGES.md` (the 4-step DI pipeline; missing any layer = silent `undefined`)
- **Adding new constants / IDs / classes / selectors** → `web/docs/working-on-code/CONSTANTS_SYSTEM_GUIDE.md` (when to use `DOM_IDS` vs `DOM_CLASSES` vs `DOM_SELECTORS`, naming conventions)
- **Adding a new module or DI dependency** → `web/docs/working-on-code/DI_PATTERNS.md` and `web/docs/architecture/MODULE_LOADER_GUIDE.md`
- **Building a modal, menu, or any element with event listeners** → `web/docs/working-on-code/HOW_TO_ADD_COOKBOOK.md` (modal a11y checklist, listener cleanup, focus management)
- **Adding/changing user-facing strings** → `web/docs/working-on-code/CODING_STANDARDS.md` §Label System (emoji-separation rule, interpolation, `LENS_SENSITIVE_KEYS`)
- **Deciding *where* a user-facing message belongs** (help window vs empty state vs notification vs modal) → `web/docs/working-on-code/MESSAGING_SURFACES.md`
- **Modifying anything in or near the 5 facade modules** (`settingsManager`, `taskCore`, `taskDOM`, `preferencesManager`, `statsPanel`) → `web/docs/working-on-code/HIDDEN_CODEBASE_INSIGHTS.md` (dynamic-import sub-module pattern; do NOT add their sub-modules to manifests)
- **Touching event handlers, AppState updates, or async UI** → `web/docs/working-on-code/EVENT_LISTENER_GUIDE.md` and `web/docs/working-on-code/ASYNC_UI_PATTERNS.md`
- **Changing any focus-mode / task-view geometry value** → `web/docs/architecture/FOCUS_VIEW_LAYOUT.md` (the band model; both edges are MEASURED — three releases in a row shipped a different constant inside a model that was itself wrong)
- **Reviewing or refactoring anything** → `web/docs/reference/REVIEW_PATTERNS.md` — known fault lines; check these before reviewing or refactoring

When in doubt about *where* a doc lives, check `web/docs/INDEX.md`.

## What is miniCycle?

A **routine manager** (not a todo app). Tasks persist and reset via cycle counts. Gamification rewards consistency. `.mcyc` files enable sharing routines.

## Essential Commands

All commands run from the `web/` directory (where `package.json` lives):

```bash
cd web
npm start          # Python HTTP server on port 8080
npm test           # Playwright browser tests (server must be running)
npm run lint       # ESLint with security + SonarJS plugins
npm run build:web  # esbuild release bundle → web/dist/ (what Netlify runs; dev never needs it)
```

**`npm test` is NOT the full test set.** CI (`test.yml`) runs four more suites, each of
which spawns its own server on its own port — no `npm start` needed:

```bash
npm run test:sw       # offline boot + PRECACHE DRIFT GUARD (see below)
npm run test:layout   # panel-overlap + measured-var guard (7 app viewports) + static-page horizontal-overflow sweep (product, legal pages, game; 10 widths) + legal pages' Back clears a simulated iPhone notch and stays reachable
npm run test:meta     # static: every test must assert and await its async body
npm run test:site     # the website's own pages: sitemap/canonical/robots agree, local links resolve, pages load clean, product-page click labels, no sideways scroll — the ONLY suite a site-only push waits for (see SHIPPING)
npm run test:journey  # end-to-end user journeys on the real app
JOURNEY_FILTER="factory reset" npm run test:journey  # only the journeys whose name contains the text
npm run test:a11y     # custom controls must be keyboard-operable and named — the class no label gate can see
npm run test:contrast # axe color-contrast on the real app, per theme and view, AND every dialog opened through its real button in light + dark, AND every empty state on the pixels under it (gated at zero serious violations; text over image backgrounds is reported, not judged)
npm run test:webkit   # the browser suite on WebKit (the iOS app is a WKWebView) — CI runs it non-blocking
npm run test:extension # the Chrome extension loaded in real Chromium (notification permission switch, alarms, delivery by the background worker with the side panel closed) — LOCAL ONLY, run after touching extensionBridge.js, the reminder/due-date notification paths, or build-chrome-full.cjs
npm run test:journey:webkit  # the journeys on WebKit — LOCAL ONLY, run before an iOS release (dropped from CI Oct 2026: the Ubuntu WebKit port failed a different timing check most runs while macOS WebKit passed them all)
```

**Adding a new module file? Run `test:sw`.** Its precache drift guard fails when a module
in the boot graph is missing from `BOOT_CRITICAL` in `service-worker.js` (or a stylesheet
from `CSS_FILES`). A *static* import from anything already boot-critical makes the new file
boot-critical too — leave it out and offline boot goes to the network for it. This is not
covered by `npm test` or any `validate:*` gate (Aug 2026: `styleValidators.js` shipped
green through all of them and failed CI here).

**Validation gates** — full reference: `web/docs/working-on-code/VALIDATION_GATES.md`

```bash
npm run validate:csp   # inline-script CSP hashes — HARD pre-push gate (blocks release)
npm run validate:html  # W3C validity (CI)
npm run validate:docs  # docs links, sidebar orphans, and THIS file's doc paths (CI)
npm run validate:di    # DI declarations — gated (undeclared=0, nowhere=0, undeliverable=0, unused ratchet); runs in CI
npm run validate:comments # identifiers named in comments must exist (CI; gated at 0)
npm run validate:builtins # no post-es2020 built-ins in shipped code — esbuild transpiles syntax, NOT built-ins; Object.hasOwn/.at()/.replaceAll() throw on browsers the feature gate admits (CI; gated at 0)
npm run validate:labels   # every getLabel() key resolves + every logged history event type is mapped — a miss ships the raw key as UI text, silently (CI; gated at 0)
npm run validate:keys     # no object literal may define the same key twice — the later one silently WINS and the earlier is dead code. Not a syntax error, not a lint error, and validate:labels passes because a shadowed key still RESOLVES, just to the wrong string. esbuild has always warned, buried in a build log ending "dist/ ready". Measured Sep 2026: notify.reminderEnabled was defined twice, so the reminders notification dropped the schedule it had just computed (CI; gated at 0)
npm run validate:chains   # a required() dep may never be read through `?.` — that branch only fires when wiring is broken, and then it silently drops the feature. Also catches local aliases (`const AppState = deps.AppState || _deps.AppState` then `AppState?.`), which the hot path used everywhere and the gate missed until Sep 2026 (CI; gated at 0; catch blocks exempt)
npm run validate:api    # appContext API reads must resolve — featureBoot's *ApiObj are hand-written ALLOW-LISTS, so a method the manifest delivers on deps.ui is still dropped unless named there, and nothing warns (this silently broke 3 features in one session) (CI; gated at 0) — ALSO checks the Quick Actions triple (ACTION_REGISTRY / VALID_ACTION_IDS / ACTION_BUTTON_MAP): same failure family, a miss means an action silently never counts
npm run validate:inline # miniCycle.html inline scripts: empty catches need intent comments + pre-gate contract (ES5-only above the feature gate, globalThis reads guarded, gate floor includes no-globalthis) (ESLint can't see the file; CI)
npm run validate:cache  # no HTML route may be served with a long cache — Netlify serves .html at an EXTENSIONLESS canonical URL that misses the *.html rule and falls through to the /* catch-all (max-age=31536000). A deployed fix then cannot reach users for a year; the server has it, the browser never asks (CI; measured live Aug 2026)
npm run validate:provides # a manifest `provides` name must actually exist on the module, and no two manifests may claim the same name — registerProvides SKIPS a name it cannot find and a direct instance call resolves to undefined, both silently; that is how the v2.347 statsPanel split broke three-panel swipe until v2.387, found on a phone, not by a test (CI; unsupplied ratcheted by name, duplicates gated at 0)
npm run validate:reset  # every STORAGE_KEYS entry must be swept, listed, or deliberately preserved by the factory reset — the sweep matches only names containing "minicycle"/"taskcycle", and the old example tracker plugin named its key `timeTrackerData`, so an unswept key SURVIVES a reset the user was told deleted everything, with no error and a success notification (CI; gated at 0)
npm run test:changelog # release changelog must not re-list already-shipped commits — boundary is the previous CHANGELOG heading, not the last git tag (a clone whose tags lag the remote widens the range; 3 releases were hand-corrected) (CI)
```

`validate:docs` checks that every `web/docs/…md` path in this file still resolves. A stale
path here fails **silently** — it routes to a missing file and degrades every later change.

## SHIPPING — Push = Production Deploy

**Every push to `main` deploys.** Since Nov 2026 the `deploy` job in `.github/workflows/test.yml`
builds `web/dist/` and uploads it once lint, the browser tests and the a11y tests pass (a red
run means nothing ships). **Site-only pushes skip the app suites** (Dec 2026): when every file
changed since the last deployed commit is under `web/pages/`, `web/blog/`, or is `web/blog.html`,
`web/sitemap.xml`, `web/robots.txt`, `web/netlify.toml` or `web/_redirects`, only the `site` job
(`npm run test:site` + the header validators) gates the deploy — minutes, not ~30. The list is
`SITE_ONLY_PATHS` in `web/scripts/classify-push.cjs`; `web/legal/` is NOT on it. **Lite pushes
skip them too** (Jan 2027): when every changed file is under `web/lite/` or `chrome/lite/`, or is
`web/manifest-lite.json`, `chrome/lite.zip` or `web/docs/PROJECT_STATS.md` (`LITE_PATHS`), the
`site` job also runs `test:lite -- --no-visual` and `test:sw` and that is the whole gate.
`web/service-worker.js` is NOT on it: a Lite change that edits it runs the full suite. Store
pictures and listing text (`chrome/promo/`, `chrome/STORE_LISTING.md`) run the site checks only.
Netlify's own builds are off (`ignore = "exit 0"`) because the free
plan's build minutes ran out. Build settings still live in
the **repo-root `netlify.toml`** (do not delete it — `web/netlify.toml`
is headers/redirects only, and its [build] block is NOT read). Since v2.301 JS and CSS entries are
content-hashed (`/build/` tree + module map + `build/styles/main-*.css`). `?v=` is NOT gone:
`version.js?v=` is a live production request and has to stay query-busted — it is the file
that publishes `APP_VERSION`, so a content-hashed name could not be resolved before the
version it declares is read. Dynamic sub-module imports also use `?v=${APP_VERSION}`.
App-code changes must ship via `cd web && ./scripts/update-version.sh --auto --push --changelog`
(the script lives at `web/scripts/` and must run from `web/`)
(version + cache bump + CSP hashes + tag + push). A bare `git push` of app code creates a
**half-dark deploy** — and post-hashing, a potentially corrupt one (same-name cache
overwritten non-atomically with no version signal). Docs-only pushes are fine.
Verify deploys by ARTIFACT SHAPE (HTML src points into `/build/`; `/package.json` 404s),
never by version number alone. Details: `web/docs/deployment/BUILD_PROCESS.md`.

## Project Structure

> **For current module counts, test counts, and line counts, see `web/docs/PROJECT_STATS.md`.**

```
web/
├── miniCycle.html              # Main entry point (PWA)
├── service-worker.js           # Offline support, caching
├── version.js                  # APP_VERSION + CACHE_VERSION (single source of truth)
├── modules/                    # ES6 modules (strict DI, zero window.* fallbacks)
│   ├── boot/                   # orchestrator → coreBoot → featureBoot → uiBoot
│   ├── core/                   # appState, appContext, appInit, diBase, constants
│   ├── task/                   # Task CRUD, DOM, events, rendering, drag-drop
│   ├── ui/                     # Modals, menus, settings, onboarding, gestures
│   ├── recurring/              # Scheduling, matching, panel, settings
│   ├── features/               # Themes, stats, achievements, history, reminders
│   ├── routine/                # Routine lifecycle, switching, migration
│   ├── labels/                 # defaultLabels.js + labelResolver.js
│   ├── utils/                  # Notifications, device detection, globalUtils
│   ├── storage/                # backupManager (IndexedDB)
│   ├── progress/               # Cycle completion tracking
│   ├── platform/               # capacitorBridge (iOS/Android shell) + desktopBridge (Electron) + extensionBridge (Chrome extension); all no-op on web
│   └── other/                  # Plugin system
├── styles/                     # Token-based CSS (variables.css foundation)
└── tests/                      # Playwright browser tests
```

---

## MANDATORY PATTERNS — Follow These Every Time

### 1. Always Use diBase.js for New Modules

```javascript
import { createDIModule, required, optional } from '../core/diBase.js';

const di = createDIModule('MyModule', {
    AppState: required(),
    showNotification: required(),
    safeAddEventListener: optional(null),
});

export const setMyModuleDependencies = di.setDependencies;

export class MyModule {
    get deps() {
        return di.resolve();
    }
}
```

For new modules, always use `createDIModule()` from `diBase.js`. A small number of early boot/testing modules still use the legacy `let _deps = {}` pattern for startup-order reasons (see `web/docs/PROJECT_STATS.md` for counts) — do not use it for new modules. **NEVER** use `{ ..._deps, ...dependencies }` spread — it evaluates lazy getters immediately.

**Every dep a module accesses must be declared** in its manifest (`moduleManifests.js`): `requires` for same/earlier phase, `optionalDeps` for conditional/cross-phase, `lazyRequires` for later-phase deps only called after user interaction. DOM helpers (`getElementById`, `querySelector`, etc.) are in `CORE_DEPS` and don't need declaration.

### 2. Always Use Object.defineProperties for Dependency Setters

```javascript
// CORRECT — preserves lazy getters
export function setModuleDependencies(dependencies) {
    const descriptors = Object.getOwnPropertyDescriptors(dependencies);
    Object.defineProperties(_deps, descriptors);
}

// WRONG — evaluates getters immediately, breaks late binding
// _deps = { ..._deps, ...dependencies };
```

### 3. Always Use getLabel() for User-Facing Strings

```javascript
import { getLabel } from '../labels/labelResolver.js';

// Simple lookup
getLabel('action.addTask')                                      // 'Add task'

// Pluralization
getLabel('noun.task', { count: 3 })                             // 'tasks'

// Interpolation
getLabel('notify.taskRenamed', { vars: { name: 'Buy milk' } })  // 'Task renamed to "Buy milk"'
```

**NEVER** hardcode notification text, modal titles, button labels, or ARIA labels as raw strings. Keep emojis separate from label text.

If a label key doesn't exist yet, **add it to `modules/labels/defaultLabels.js`** in the appropriate category before using it.

**A label that names the theme's noun and is drawn by code** (a checkbox name, a tooltip, a count line): draw it with `bindLabel(el, LABEL_BINDING.ARIA|TEXT|TITLE|…, key, { vars, labelVars, themeWords })` from `labels/labelBinding.js`, never by setting the text yourself — a theme switch re-resolves bound labels, and anything set directly keeps the old theme's word until a reload (16 did, Dec 2026). Never pass a theme word as a plain `vars` value. Details: `web/docs/working-on-code/CODING_STANDARDS.md` §Theme-Worded Labels.

### 4. Always Use DOM_IDS, DOM_SELECTORS, DATA_SELECTORS from constants.js

```javascript
import { DOM_IDS, DOM_SELECTORS, DATA_SELECTORS } from '../core/constants.js';

// CORRECT
document.getElementById(DOM_IDS.TASK_LIST)
element.querySelector(DOM_SELECTORS.TASK_TEXT)
document.querySelector(DATA_SELECTORS.taskById(taskId))

// WRONG — never hardcode selectors
// document.getElementById('taskList')
// element.querySelector('.task-text')
```

If a selector doesn't exist yet, **add it to `constants.js`** in the appropriate section.

### 5. Always Use Constants from constants.js (Z_INDEX, UI_TIMEOUTS, INTERVALS, LIMITS, COLORS)

`core/constants.js` is the central home for all tunable values. Modules should import from it, not hardcode numbers or colors in their own bodies.

**Z-index** — both JS and CSS:

```javascript
// JS
import { Z_INDEX } from '../core/constants.js';
element.style.zIndex = Z_INDEX.MODAL;

// CSS
z-index: var(--z-modal);
```

**Timing values** — pick the right family:

```javascript
import { UI_TIMEOUTS, BOOT_TIMEOUTS, INTERVALS, LIMITS } from '../core/constants.js';

setTimeout(fn, UI_TIMEOUTS.NOTIFICATION_SHORT);   // user-facing UI delays
setTimeout(fn, BOOT_TIMEOUTS.SOMETHING);          // boot-phase timing
setInterval(fn, INTERVALS.RECURRING_WATCHER);     // repeating timers
if (count >= LIMITS.MAX_TASKS) { ... }            // numeric caps
```

**Color values:**

```javascript
import { COLORS } from '../core/constants.js';

// Last-resort fallback when an archived entry's level has no swatch (historyManager)
const safeColor = getLevelColor(getPriorityLevel(entry), DEFAULT_PRIORITY_SWATCHES) || COLORS.PRIORITY_DEFAULT;
```

A task's priority colour **on screen** is not resolved from the stored hex at all: priority is a
level (High / Medium / Low) shown as the active routine's theme swatch —
`vocabThemeManager.getTaskPriorityColor(task)` (helpers in `utils/priorityLevel.js`, plan in
`web/docs/archive/SCHEMA_2_6_PLAN.md`).

**NEVER** hardcode `setTimeout(fn, 3000)`, `if (x > 100)`, or `'#dc3545'` when the value is a tunable behavior knob or default color. If the right constant doesn't exist yet, **add it to `constants.js`** in the appropriate `Object.freeze({...})` block with a comment describing what it tunes.

**Exception:** truly local values that aren't user-tunable (e.g., a 5px tap-vs-drag threshold inside a single drag handler) can stay inline — but err on the side of centralizing.

### 6. Always Clean Up Event Listeners

Every module that adds listeners MUST remove them on destroy/close:

```javascript
// Pattern 1: safeAddEventListener (prevents duplicates)
this.deps.safeAddEventListener(element, 'click', this.handleClick);

// Pattern 2: WeakMap for per-element cleanup (auto GC when element removed)
this._listeners = new WeakMap();
const cleanup = () => {
    element.removeEventListener('click', handler);
    element.removeEventListener('mouseenter', hoverHandler);
};
this._listeners.set(element, cleanup);

// Pattern 3: Explicit destroy() method
destroy() {
    // Remove all listeners
    this._listeners.forEach((cleanup) => cleanup());
    // Clear state
    this.initialized = false;
}
```

**Every modal MUST clean up ALL listeners on close** — not just the escape key handler. This is the #1 source of memory leaks in the codebase.

### 7. Always Use textContent for User Data, Never innerHTML

```javascript
// CORRECT — XSS safe
element.textContent = userInput;

// ALSO CORRECT — for trusted static HTML (icons, labels)
element.innerHTML = `<span class="icon">${ICONS['check']}</span>`;

// WRONG — XSS vulnerability
element.innerHTML = userInput;
```

The only safe innerHTML sources are: `ICONS` constant, **var-free** `getLabel()` output, and hardcoded HTML templates. `getLabel()` with `vars` is NOT innerHTML-safe when any var can carry user text — `interpolate()` does not escape (and must not: notification/modal sinks escape the whole message, so escaping in the label would double-escape). If you need to display user text inside HTML, escape it first or use `textContent`.

### 8. Always Use CSS Variables for Theming

```css
/* CORRECT — uses design tokens */
background: var(--theme-task-bg);
padding: var(--space-4);
font-size: var(--font-size-md);
transition: opacity var(--transition-normal);

/* WRONG — hardcoded values */
background: #ffffff;
padding: 16px;
```

All tokens are in `styles/base/variables.css`. Timing variables auto-disable under `prefers-reduced-motion`.

**Buttons in modals, panels and dialogs use the button system** in `styles/components/buttons.css`:
`.btn.btn-primary` (the dialog's action), `.btn.btn-secondary` (Cancel, Back, settings rows),
`.btn.btn-danger` (destroys or resets), `.close-bar` (the full-width Close). A feature's CSS may
only *place* them (width, flex, margin); it never sets their colours, padding or type. Until
Nov 2026 each feature styled its own (~105 `*-btn` classes, five blues and a green for "OK").
Watch for broad container rules such as `.menu-container button`: they out-rank `.btn` on
classes, which is why `#close-main-menu` restates the bar's look.

**Toggle or checkbox?** A toggle for an on/off setting that applies the moment it is flipped
(Settings, Personalization, Reminders, Themes → Dark Mode); a checkbox inside a form that applies
on Apply / Save, and for picking items. One setting, one look. A chosen item is the action colour
or pale blue, never green (green = done). `CODING_STANDARDS.md` §8 *Toggles vs Checkboxes*.

**Modals use the modal frame** (top of `styles/components/modals.css`): the box reads
`--modal-radius` and one of `--modal-width-sm` / `-md` / `-lg`, the title reads
`--modal-title-size` / `--modal-title-weight` and is centred, the box has `.has-corner-logo`,
and an information modal ends in a `.close-bar` (`.close-bar.modal-close-bar` when the box is
padded — the box sets `--modal-pad`). A question dialog keeps its Cancel / OK pair instead.
The dimming is the one `dialog::backdrop` rule; don't add per-dialog backdrops.

---

## STATE MANAGEMENT

```javascript
// Read state (via injected AppState dependency) — always through the helpers
import { getActiveRoutine, getRoutine } from '../utils/cycleMode.js';
const state = this.deps.AppState.get();
const routine = getActiveRoutine(state);

// Update state (producer pattern — single entry point for all mutations)
this.deps.AppState.update(state => {
    getRoutine(state, routineId).tasks.push(newTask);
}, true); // true = immediate save (default: 600ms debounce)
```

**Note:** `dataAccess.js` (`autoSave`, `updateCycleData`) is a legacy wrapper layer. New code should use `AppState.get()` and `AppState.update()` directly — do not add new consumers of `dataAccess.js`. Its `loadMiniCycleData` reader was retired in Sep 2026 (STATE_TRUTH_MIGRATION #25): read state from `AppState.get()` with the `cycleMode.js` helpers, never through a wrapper that can fall back to storage.

Schema 2.6 shape (`SCHEMA.CURRENT`; routines keyed by a generated id, `title` is the name):
```
state.data.routine[routineId].tasks[]     — task array
state.data.routine[routineId].title       — display name (there is no `name` field)
state.data.routine[routineId].cycleCount  — times completed
state.data.routine[routineId].recurringTemplates  — map keyed by taskId (not an array)
state.data.routine[routineId].history     — { events[], maxEvents } — an OBJECT, not an array
state.data.routine[routineId].clearedTasks — { entries[], totalCleared, autoPruneEnabled }
state.appState.activeRoutineId            — current routine
state.settings                            — theme, darkMode, defaultPriority ('high'|'medium'|'low'), etc.
state.userProgress                        — milestones, totals
state.achievements                        — unlocked[], seen{}

task.priority   — 'high' | 'medium' | 'low' | null (a LEVEL; the colour is the theme's swatch)
task.autoClear  — { cycle: boolean, todo: boolean, ...any later mode } — one OPEN per-mode map
```

A 2.5 document (`data.cycles`, `activeCycleId`, `highPriority`/`priorityColor`,
`deleteWhenComplete`/`deleteWhenCompleteSettings`) is migrated ONCE at boot by
`routine/schemaMigration26.js` (called from `AppState._migrateIfOlder`), after the raw
document is kept under `miniCycleData_pre-migration_<ts>`; persisted undo history is cleared
on that boot. Testing modal → Diagnostics → *Dry-Run 2.6 Migration* runs the same function
on a clone of the live state and reports what it would do.

**A routine's key is its generated id — never its title.** Every write path (create, import,
duplicate) files a new routine under `GlobalUtils.generateId('routine')` with `id === key`, and
a rename changes only `title`. Until Nov 2026 those paths still wrote title keys into 2.6 data;
boot re-keys any routine whose key is not its `id` (`repairRoutineKeys`, from
`AppState._repairRoutineKeys`, after the same pre-migration copy, schema stays 2.6, undo cleared
for the re-keyed routines only). The dry run reports that repair too, and *Show Routine Keys*
(same Diagnostics tab) lists each routine's key → title → task count.

### Naming — routine vs cycle, and "clearing" not "deleting"

Since Schema 2.6 (Sep 2026) the stored names ARE the product's words. **Renaming a stored key is never a drive-by** — it needs a migration step in `routine/schemaMigration26.js`, a version bump, and the dry-run tool run on real data (`web/docs/archive/SCHEMA_2_6_PLAN.md`).

- **Routine** = the checklist — what `state.data.routine[id]` holds (`activeRoutineId` is the open routine). **Cycle** = one completion of it (`cycleCount`, `userProgress.cyclesCompleted`), and "cycle" is used for nothing else. Identifiers, variables and comments say routine — `getActiveRoutineTasks()`, `routine`, `routineId`.
- **Clearing, never deleting**, for the per-task auto-remove option. Users see **"Clear on Reset"** in the cycle modes and **"Marked for Clearing"** in To-Do mode (`taskOption.clearOnReset` / `taskOption.markedForClearing`), and the removed tasks are recorded in `clearedTasks`. "Delete" means a user explicitly destroying a task (`action.deleteTask`). The stored field is `task.autoClear`, one per-mode map; there is no derived mirror any more, so never invent one — and never coin a new name built on "delete" for this option. (The DOM still uses `data-delete-when-complete` / `.delete-when-complete-btn`; those are element contracts, not stored fields.)
- **Priority is a level**, `task.priority` (`'high' | 'medium' | 'low' | null`), shown as the active theme's swatch. No colour is stored. Read it through `utils/priorityLevel.js` (`getPriorityLevel`, `hasPriority`, `priorityFields`, `comparePriority`) or the `VocabThemeManager` accessors; the 2.5 pair only exists in `.mcyc` files and is read by `getLegacyPriorityLevel` in the importer and the migration.
- **Use the accessors in `web/modules/utils/cycleMode.js`** rather than spelling the stored names: `getActiveRoutine()`, `getActiveRoutineId()`, `getRoutine()`, `getRoutines()`, `setActiveRoutineId()`, and `getAutoClear()` / `setAutoClear()` / `getAutoClearSettings()` / `setAutoClearSettings()` / `autoClearFields()` (`resolveAutoClear` / `syncTaskAutoClear` / `getAutoClearMode` underneath). That is what let 2.6 rename the keys in one file; keep it that way. Do NOT put alias properties on the state object instead: `structuredClone` drops hidden getters, JSON saves visible ones twice, and a Proxy makes `structuredClone` throw (measured Sep 2026). `cycleCount` keeps its name: it really counts cycles.
- Renaming a file's **local** variables while you are in it (`cycleData` → `routine`) is welcome. Renaming **DI names** (`switchMiniCycle`, `loadMiniCycle`, …) or **stored keys** is a dedicated change, never a drive-by: DI renames go through the full manifest → depMappings → appContext pipeline.

---

## BOOT SEQUENCE — Do Not Bypass

```
orchestrator.js (sequence control + boot UI + early boot coordination)
  → Phase 1: coreBoot.js     — AppState, GlobalUtils, migration
  → Phase 2: featureBoot.js  — moduleLoader loads manifests, wires ALL DI
  → Phase 3: uiBoot.js       — event listeners, UI finalization
```

- **All DI wiring happens in featureBoot.js** via moduleLoader manifests
- Wire dependencies BEFORE creating instances
- Use `await appInit.waitForCore()` before accessing AppState — but note what it
  does **not** promise: **core-ready does not mean state-ready.** On a first run
  `AppState.init()` deliberately returns with `data = null` and
  `isInitialized = false` ("don't create data if none exists — let the main app
  handle this"), so after `await waitForCore()` a brand-new user's `AppState.get()`
  is still `null` and `isReady()` is still `false` — and `AppState.update()` is a
  **no-op**: it awaits its own `init()`, finds no data, warns "State not ready for
  updates" and returns *without running the producer*. State becomes ready when the
  first-run choice screen persists a routine. A **returning** user, whose data is
  already in storage, IS state-ready the moment `waitForCore()` resolves.
  So on first run: **guard reads, and don't assume writes land.** Do NOT "fix" this
  by making `waitForCore()` await `isReady()` — measured Aug 2026, that deadlocks
  boot: state only becomes ready once something writes, and every writer is a UI
  manager waiting on that same gate. All four states are pinned by the
  **first-run state contract** journey in `npm run test:journey`.

### miniCycle.html Head — Two Load-Order Contracts

The `<head>` of `miniCycle.html` is an ordered boot gauntlet, not loose setup code.
Full explanation lives in the file-map banner at the top of `miniCycle.html`; the short form:

1. **Parse safety — ES5 only above the feature gate.** No arrow functions, `const`/`let`,
   template literals, optional chaining, destructuring, or shorthand in any inline script
   above the ES3 gate. A `<script>` is parsed **in full before any of it executes**, so one
   modern token anywhere in a pre-gate block kills that whole block on an old browser — and
   if the gate itself doesn't run, old devices get a white screen instead of the Lite
   redirect. **Keep the gate alone in its own `<script>` block.** (This was a live bug until
   Jul 2026: the gate shared a block with ~600 lines of ES6 and could never fire.)
   **One deliberate exception:** the `@es2020-syntax-canary` block directly above the gate
   contains `?.`/`??` on purpose — it parses whole or dies whole, and the gate reads its
   flag as the *syntax* floor (`globalThis` is only the built-in floor; iOS 12 has it and
   not `?.`, and passed the gate until Sep 2026). `validate:inline` exempts that one block
   by marker and pins that it still probes both operators.

2. **Order — never rearrange the gauntlet.** In particular: **never move modulepreload
   injection above `version.js`** (preloads would populate the module map with stale hashed
   URLs), and never move the pre-paint settings reader after first paint (visible flash).
   The gate runs **last**. `#app-loader` + the first-run screen stay **first in `<body>`**.

Verify pre-gate blocks parse as ES5 (e.g. acorn with `ecmaVersion: 5`) before shipping head
changes. Editing any inline `<script>` changes its CSP hash — ship via `update-version.sh`,
which regenerates them in `netlify.toml`.

---

## COMMON MISTAKES TO AVOID

1. **Using window.* globals** — NEVER. Use DI injection or appContext APIs.
2. **Spreading deps with getters** — Use `Object.defineProperties`, not `{ ...deps }`.
3. **Hardcoding strings** — Use `getLabel()`. Add missing keys to `defaultLabels.js`.
4. **Hardcoding selectors** — Use `DOM_IDS`, `DOM_SELECTORS`, `DATA_SELECTORS` from constants.js.
5. **Hardcoding z-index, timing, or color values** — Use `Z_INDEX`, `UI_TIMEOUTS`, `BOOT_TIMEOUTS`, `INTERVALS`, `LIMITS`, `COLORS` from constants.js (or `var(--z-*)` CSS variables for z-index in CSS). Magic-number `setTimeout`s, thresholds, and default colors belong in the appropriate constant block.
6. **Forgetting listener cleanup** — Every addEventListener needs a corresponding removeEventListener path. Modules with listeners/timers should implement `destroy()` — it's called automatically on boot retry via `destroyAllModules()`.
7. **Using innerHTML with user data** — Use `textContent`. Only use innerHTML for trusted static content.
8. **Creating instances before wiring deps** — Always call `setModuleDependencies()` first.
9. **Skipping the label system for "temporary" strings** — They're never temporary. Add the label.
10. **Using plain _deps instead of diBase.js** — The project has a DI framework. Use it (except Phase 1 boot modules — see rule #1 above).
11. **Adding listeners in a loop without tracking them** — Use WeakMap or store references for cleanup.
12. **Assuming a modal's close handler cleans everything up** — It usually only handles escape key. Clean up ALL handlers.
13. **Mutating the object returned by `AppState.get()`** — it is a live reference, not a copy. Build changes locally and commit them inside `AppState.update()`. Mutating first means the undo wrapper's snapshot captures the *post*-change state, so Undo restores the wrong thing (Aug 2026 review: task add, cycle-reset recurring removal, recurring toggle).
14. **Deriving state from the DOM** — never count tasks or read completion via `querySelectorAll`, `.checked`, or input values. The DOM holds only the *active* routine's *currently rendered* tasks, so anything filtered, collapsed, or mid-render silently yields wrong numbers with no error. Read from `getRoutine(state, routineId).tasks`.
15. **Fixing a bug in one place without grepping for its copies** — before closing a fix, search for the same pattern elsewhere. Nearly every finding in the Aug 2026 review was newer hardened code sitting beside an older unhardened copy of the same logic (`getState?.()` fixed in taskDOM but missed in taskEvents; `CSS.escape` on one selector builder but not its neighbour).
16. **Adding a specific `else if` below a general one** — a later branch that re-tests a condition an earlier branch already catches is dead code. Put type-specific branches *above* the generic field check (Aug 2026: the history priority-colour dot never rendered).
17. **Using post-es2020 built-ins** (`Object.hasOwn`, `.at()`, `.replaceAll()`, `.findLast()`) — esbuild's `target: es2020` transpiles *syntax*, not built-ins; they ship verbatim and throw on browsers the feature gate admits (Safari ≤ 15.3). Tests can't catch it (Playwright = modern Chromium). `validate:builtins` gates it; use the es2020 equivalent (`Object.prototype.hasOwnProperty.call`, `arr[arr.length - 1]`).
18. **Truthiness checks on name-keyed plain objects** — `if (map[name])` inherits from `Object.prototype`, so it's truthy for `constructor`/`toString`/`valueOf` on an *empty* map, and `map['__proto__'] = x` sets the prototype (reads back fine, serialises to `{}`, vanishes on reload). Where user text becomes a key, use `Object.prototype.hasOwnProperty.call` or `Object.create(null)` (Aug 2026: `getUniqueCycleName`, then the validate-builtins script itself the same day).
19. **Optional-chaining a `required()` dep** — `deps.thing?.()` on a dep the module declares required writes a branch that can only be taken when wiring is broken, and that branch does nothing: the feature quietly isn't there. v2.418's ENFORCE_REQUIRES flip took import-mode choice, share-mode choice and theme-on-import dark for a day exactly this way, and a runtime audit found it, not a test. Read required deps unguarded so a wiring failure throws where it happens and names itself. `validate:chains` gates it. The one exception is inside a `catch` — throwing there replaces the error being reported.

---

## HIDDEN SUB-MODULE FACADE PATTERN

Seven facade modules load their sub-modules themselves instead of declaring them in `moduleManifests.js`. This is **intentional** — do NOT add these sub-modules to the manifest (it would cause duplicate initialization). Some load dynamically inside `init()`, some are static imports at the top of the facade; the table says which.

| Facade | Sub-Modules |
|--------|-------------|
| `settingsManager` | settingsUIManager, cycleExportManager, cycleImportManager, backupRestoreManager, dataSanitizer, shareManager |
| `taskCore` | taskCRUD, taskCompletion, taskCycleReset |
| `taskDOM` | taskValidation, taskUtils, taskRenderer, taskEvents |
| `preferencesManager` | preferencesBgImage, preferencesPresets |
| `statsPanel` | statsPanelGestures, statsPanelRewards |
| `notifications` | educationalTips *(static import — see below)* |
| `onboardingManager` | onboardingSplash, onboardingDemo, onboardingCarousel *(all three STATIC imports, constructed in the manager's constructor)* |
| `routineSwitcher` | routineSwitcherActions, routineBrowser (+ its drawing helpers, routineBrowserRender) *(static imports)* |

**Why:** Sub-modules are tightly coupled to their facade. Where the import is dynamic, `?v=${APP_VERSION}` cache busting ensures fresh loads.

**Static beats dynamic wherever the facade is reached synchronously.** `onboardingManager` imports all three of its sub-modules statically (lines 30–32) and constructs them in its constructor, because a dynamic import in `init()` left `this._splash` null on every synchronous entry point and broke 14 tests — `appInit` reaches the onboarding flow synchronously. Same reasoning as `notifications` → `educationalTips`. ⚠️ The headers of `onboardingSplash.js` and `onboardingDemo.js` still describe themselves as dynamically imported; the imports are static. Trust the import statement, not the header.

**`notifications` → `educationalTips` differs** (Aug 2026 split): it is a **static** `import` at the top of `notifications.js`, not a dynamic one. The class is constructed in `MiniCycleNotifications`'s constructor, so there is no async init to hang a dynamic import on, and builds have been content-hashed since v2.301 so `?v=` buys nothing. The consequence to remember: a static import from a boot-critical module makes the target boot-critical too, so `educationalTips.js` is in `BOOT_CRITICAL` — run `test:sw` if you touch it. It reaches callers via a **re-export** from `notifications.js`; drop that line and importers silently get `undefined` (guarded in `notifications.tests.js`). The facade wires DI to each sub-module via its own `wireSubModuleDependencies()` — except `statsPanel` and `routineSwitcher`, whose sub-modules hold a back-reference to the manager (`this.m`) and reach its deps via `this.m.dependencies` / `this.m.rawDeps` (`validate:di` scans those two facades' files via `FACADE_SUB_FILES`). The `onboardingManager` sub-modules also use a `this.m` back-reference but read `this.m.deps`, which `FACADE_SUB_FILES` does not cover.

**Testing note:** Tests for sub-modules import them directly with `?v=${cacheBuster}`. The facade's `init()` may create a singleton — tests that need fresh instances should use the sub-module's exported class/functions directly, not through the facade.

---

## TESTING

- Tests require server: `npm start` before `npm test`
- Tests run in Playwright against localhost:8080
- Use `createProtectedTest()` helper to auto-backup/restore localStorage
- Test files go in `web/tests/` as `moduleName.tests.js`

---

## ARCHIVE RULES

- **Never modify files in `archive/` or `docs/archive/`** — historical snapshots
- **Exclude `archive` folders** when searching — outdated, not relevant

## LITE VERSION

- `lite/` is a **frozen fallback** for old devices. The owner makes **periodic updates** to it themselves, when they choose.
- **Do NOT change anything in `lite/`** — no fixes, features, syncing with the main app, or drive-by edits — unless the owner explicitly asks for a Lite change in that session. Leave it out of reviews, refactors and "while I'm here" cleanups too.
- Merging `main` is fine: a branch can carry the owner's Lite commits forward. Just never edit them.
