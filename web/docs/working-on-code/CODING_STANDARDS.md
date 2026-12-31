# miniCycle Coding Standards

Version: 1.2
Last Updated: 2026-01-09

## 1. Export Patterns

### Standard: Named Exports Only

**DO:**
```javascript
// Export class
export class MenuManager { ... }

// Export singleton instance
const menuManager = new MenuManager();
export { menuManager };

// Export function
export function setMenuManagerDependencies(deps) { ... }

// Export DI setup
export const setMenuManagerDependencies = (deps) => di.setDependencies(deps);
```

**DON'T:**
```javascript
// Avoid default exports - they create ambiguity
export default MenuManager;
export default menuManager;
```

### Singleton Pattern

For modules that should only have one instance:

```javascript
// 1. Define class
class ErrorHandler { ... }

// 2. Create singleton instance
const errorHandler = new ErrorHandler();

// 3. Export as named export
export { errorHandler };

// 4. Also export the DI setup function
export const setErrorHandlerDependencies = (deps) => di.setDependencies(deps);
```

---

## 2. Error Handling Policy

### Throw vs. Return

| Situation | Action |
|-----------|--------|
| Invalid input at API boundary | Throw with descriptive message |
| Missing required dependency | Throw (fail fast) |
| Optional feature unavailable | Log warning, return gracefully |
| User-facing operation fails | Show notification, don't throw |
| Internal recoverable error | Log, attempt recovery, continue |

### Pattern

```javascript
// At module boundaries - THROW
static validateTask(task) {
    if (typeof task !== 'object' || task === null) {
        throw new TypeError('Task must be an object');  // Throw - bad input
    }
    // ...
}

// User-facing operations - NOTIFY
async clearAllTasks() {
    if (!AppState?.isReady?.()) {
        this.deps.showNotification('App not ready', 'warning');
        return;  // Return gracefully
    }
    // ...
}

// Optional features - LOG + CONTINUE
init() {
    try {
        this.setupOptionalFeature();
    } catch (error) {
        console.warn('Optional feature unavailable:', error.message);
        // Continue without the feature
    }
}
```

---

## 3. Event Listener Pattern

### Standard: DI-Injected SafeAddEventListener

All modules use DI-injected `safeAddEventListener` for event handling. This ensures null-safety, testability, and consistent behavior:

```javascript
// In module DI setup
const di = createDIModule('MyModule', {
    safeAddEventListener: optional(null),
    safeAddEventListenerById: optional(null)
});

// In module code - use DI with fallback
const safeAdd = this.deps.safeAddEventListener;
if (safeAdd) {
    safeAdd(element, 'click', handler);
} else {
    element.addEventListener('click', handler);
}
```

### Acceptable Patterns by Context

| Context | Pattern | Example |
|---------|---------|---------|
| Feature modules | DI-injected with fallback | `this.deps.safeAddEventListener(el, 'click', fn)` |
| Boot code | GlobalUtils as parameter | `GlobalUtils.safeAddEventListener(el, 'click', fn)` |
| System events | Direct addEventListener | `window.addEventListener('beforeunload', fn)` |

**System events** (visibilitychange, beforeunload, unhandledrejection) are acceptable as direct addEventListener since they're set up once during initialization and don't need duplicate-prevention.

### Idempotency Guard

All modules with event listeners MUST use idempotency guards:

```javascript
class MyManager {
    _eventListenersInitialized = false;

    setupEventListeners() {
        if (this._eventListenersInitialized) {
            console.log('Event listeners already initialized');
            return;
        }
        this._eventListenersInitialized = true;

        // Setup listeners...
    }
}
```

**DON'T:**
```javascript
// Direct addEventListener for UI elements without guard or fallback
element.addEventListener('click', handler);

// Direct import and use of GlobalUtils (use DI instead)
import { GlobalUtils } from '../utils/globalUtils.js';
GlobalUtils.safeAddEventListener(element, 'click', handler);
```

---

## 4. DI Pattern

### Standard Setup

Every module should follow this pattern:

```javascript
import { createDIModule, required, optional } from '../core/diBase.js';

// 1. Define dependencies
const di = createDIModule('ModuleName', {
    requiredDep: required(),
    optionalDep: optional(defaultValue)
});

// 2. Create late-binding proxy
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

// 3. Export DI setter
export const setModuleNameDependencies = (deps) => di.setDependencies(deps);

// 4. Module code uses _deps
class MyModule {
    doSomething() {
        _deps.requiredDep.method();
    }
}
```

---

## 5. Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Files | camelCase | `menuManager.js` |
| Classes | PascalCase | `MenuManager` |
| Functions | camelCase | `setupMainMenu()` |
| Constants | SCREAMING_SNAKE | `MAX_RETRY_COUNT` |
| Private members | _prefix | `_initialized` |
| DI setter | set[Module]Dependencies | `setMenuManagerDependencies` |

---

## 6. Code Style

- Use `const` by default, `let` only when reassignment needed
- Never use `var`
- Always use semicolons
- K&R brace style (opening brace on same line)
- 4-space indentation
- Console logs with emoji prefixes: `console.log('📦 Loading...')`

---

## 7. File Structure

```javascript
/**
 * Module description
 * @module modules/category/moduleName
 */

import { createDIModule, required, optional } from '../core/diBase.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('ModuleName', { ... });
const _deps = new Proxy({}, { ... });
export const setModuleNameDependencies = (deps) => di.setDependencies(deps);

// ============================================================================
// MAIN CLASS/FUNCTIONS
// ============================================================================

export class ModuleName { ... }

// ============================================================================
// MODULE INITIALIZATION
// ============================================================================

console.log('📦 ModuleName module loaded');
```

---

## 8. CSS Standards

### Modular Architecture

All styles are organized in the `styles/` folder using native CSS imports (no build step):

```
styles/
├── main.css                 # Entry point - imports all modules
├── base/                    # Foundation styles
│   ├── variables.css        # CSS custom properties
│   ├── reset.css            # CSS reset
│   ├── background.css       # Background patterns & images
│   ├── typography.css       # Font styles
│   └── animations.css       # Keyframe animations
├── layout/                  # Page structure
├── components/              # UI component styles (18 files)
├── utilities/               # Dark mode, helpers, responsive
└── themes/                  # Theme system
```

### File Naming

| Type | Convention | Example |
|------|------------|---------|
| Component styles | kebab-case matching component | `task-list.css`, `stats-panel.css` |
| Base files | lowercase | `variables.css`, `reset.css` |
| Utility files | lowercase | `dark-mode.css`, `helpers.css` |

### CSS Variables

Use CSS custom properties for all theme-able values:

```css
/* In styles/base/variables.css */
:root {
    --theme-text-primary: inherit;
    --theme-bg-surface: rgba(255, 255, 255, 0.4);
    --theme-success: #4CAF50;
    --theme-error: #dc2626;
}

/* In component files - use with fallbacks */
.task {
    background: var(--theme-task-bg, white);
    color: var(--theme-task-text, #333);
}
```

### Dark Mode

Dark mode overrides live in `styles/utilities/dark-mode.css`:

```css
/* Use body.dark-mode selector for overrides */
body.dark-mode .component {
    background-color: #2a2a2a;
    color: #f0f0f0;
}
```

### Component CSS Structure

Each component file should follow this structure:

```css
/* ═══════════════════════════════════════════════════════════════════════════
   Component Name
   Brief description of what this component styles
   ═══════════════════════════════════════════════════════════════════════════ */

/* =============================================================================
   SECTION NAME
   ============================================================================= */

.component-class {
    /* Layout */
    display: flex;
    position: relative;

    /* Sizing */
    width: 100%;
    padding: 10px;

    /* Colors - use CSS variables */
    background: var(--theme-bg, white);
    color: var(--theme-text, #333);

    /* Effects */
    transition: background 0.2s ease;
}

/* =============================================================================
   MOBILE ADJUSTMENTS
   ============================================================================= */

@media (max-width: 768px) {
    .component-class {
        padding: 8px;
    }
}
```

### Best Practices

**DO:**
- Use CSS variables for colors, spacing, and timing values
- Group related properties (layout, sizing, colors, effects)
- Add section headers for organization
- Put media queries at the end of each file
- Use `var(--property, fallback)` for backwards compatibility

**DON'T:**
- Use `!important` unless absolutely necessary
- Hard-code colors that should be themeable
- Create overly specific selectors (avoid `.parent .child .grandchild`)
- Duplicate styles across components (extract to variables or utilities)

### Toggles vs Checkboxes (Dec 2026, the owner's call)

Both exist, and which one a control gets depends on **when its change takes effect**:

- **Toggle** (`.settings-option` > `.toggle-switch` + `.settings-option-text`, settings.css): an
  on/off setting that applies **the moment it is flipped** — Settings, Personalization, the
  Reminders window, Themes → Dark Mode. There is no Save to press, so it must look like a switch.
- **Checkbox**: a choice inside a **form that only applies when you press Apply / Save**
  (the recurring settings form: Specific date(s), Recur indefinitely, Set as default, Uncheck
  when due), and **picking items** from a list (task checkboxes, the recurring list, Cleared
  Tasks, day pickers). A toggle there would promise an instant change the form does not make.

The switch is **iPhone-style**: a white knob in both states, a filled grey track when off
(`--toggle-off-track`) and the action colour when on, edged with `--toggle-edge`. Both are
translucent so they keep 3:1 against any window colour (WCAG 1.4.11); the contrast suite measures
every visible switch's edge in every dialog, light and dark.

The same setting never has two looks: Dark Mode was a checkbox in Themes and a toggle in
Settings until Dec 2026. A note under a toggle row that sits outside the row lines up with the
name using `--toggle-row-indent`.

A **chosen item** (a day, the selected task) uses the app's action colour or pale blue, never
green: green means *done* in this app, and white on it is 3.13:1. Options in a window line up on
the left; only a title, a hint and a summary are centred.

---

## 9. Label System

### Standard: Use `getLabel()` for User-Facing Strings

All user-facing strings (notifications, modal text, ARIA labels, button text) should use the centralized label system via `getLabel()`.

```javascript
import { getLabel } from '../labels/labelResolver.js';

// Simple string
showNotification(getLabel('notify.taskDeleted', { vars: { name: taskName } }), 'success');

// Pluralized noun
const taskWord = getLabel('noun.task', { count: tasks.length });

// Device-variant wording (Aug 2026): strings naming the input verb adapt
// automatically — define as { touch: '…tap…', pointer: '…click…' } in
// defaultLabels.js; getLabel() picks the variant. NEVER hand-roll
// isMobile ternaries or paired -Tap/-Click keys at call sites.
getLabel('switcher.tapToOpen');  // 'Double-tap…' on touch, 'Double-click…' on desktop

// With fallback
const label = getLabelOrFallback('custom.key', 'Default text');
```

### When to Use Labels

| Situation | Use `getLabel()`? | Example |
|-----------|-------------------|---------|
| Notification messages | Yes | `getLabel('notify.taskRenamed', { vars: { name } })` |
| Modal titles/messages | Yes | `getLabel('modal.resetTasks.title')` |
| ARIA labels | Yes | `getLabel('taskOption.edit')` |
| Button text | Yes | `getLabel('action.addTask')` |
| Console logs | No | `console.log('Debug info...')` |
| Error messages for developers | No | `throw new Error('Invalid input')` |

### Adding New Labels

1. Add the key to `modules/labels/defaultLabels.js` in the appropriate category
2. If lens-sensitive, add to `LENS_SENSITIVE_KEYS`
3. Use `{varName}` syntax for dynamic content
4. Import and use `getLabel()` in your module

### Theme-Worded Labels: Bind Them (Dec 2026)

A label that names the theme's noun ({taskOne}, {taskWord}, {cycleOne}, the
Complete / Clear button names…) and is drawn by code — a row's checkbox name, a
tooltip, a count line — must be drawn with `bindLabel()` from
`labels/labelBinding.js`, not by setting the text yourself:

```javascript
import { bindLabel } from '../labels/labelBinding.js';
import { LABEL_BINDING } from '../core/constants.js';

bindLabel(checkbox, LABEL_BINDING.ARIA, 'action.markTaskComplete', { vars: { name } });
bindLabel(desc, LABEL_BINDING.TEXT, 'focusMode.modeManualDesc', {
    themeWords: true,                                                  // themeWordVars() at resolve time
    labelVars: { button: { key: 'focusMode.cycleActionLabel', oneLine: true } }  // a var that is itself a label
});
```

It writes the label and records its key and options on the element, so a theme
switch (`themeManager` → `refreshBoundLabels()`) re-resolves it without anyone
listing it. Until Dec 2026 each such label had to be redrawn by hand in
`_refreshLiveLensLabels()`, and 16 were not (the owner found two; the
safety-net journey "a live theme switch leaves no label in the old theme's
words" found the rest).

- **Never pass a theme word as a plain `vars` value** — it is stored and would
  stay in the theme it was drawn in. Use `themeWords: true` or `labelVars`.
- **`vars` are data**: written back only as text or an attribute, never HTML.
- **A text binding replaces the element's whole text** — bind a span that holds
  only the label, not a button with an icon in it.
- Static markup keeps using `data-label-key` / `data-label-aria-key` /
  `data-label-title-key` / `data-label-placeholder-key`: the same binding.

### Emoji Convention

Keep emojis **separate** from label text. Emojis are prepended in the calling code, not stored in labels:

```javascript
// DO: Emoji separate from label
showNotification(`✅ ${getLabel('notify.taskDeleted', { vars: { name } })}`, 'success');

// DON'T: Emoji embedded in label
// defaultLabels: { notify: { taskDeleted: '✅ Task deleted' } }
```

This matches the existing `mode.autoEmoji` / `mode.auto` pattern.
