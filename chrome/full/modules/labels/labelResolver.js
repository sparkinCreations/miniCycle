/**
 * @file labelResolver.js
 * @description Label resolution with pluralization, interpolation, and future lens support
 * @module labels/labelResolver
 *
 * This module provides getLabel() for resolving user-facing strings from the
 * centralized label registry. It supports:
 * - Noun pluralization ({ one, other } objects)
 * - Device-variant wording ({ touch, pointer } objects — "tap" vs "click")
 * - Platform-variant wording ({ browser, app } objects — "Browser notifications"
 *   on the web vs "System notifications" in the iOS, Android and desktop apps)
 * - Variable interpolation ({varName} syntax)
 * - Future: contextual lens overrides
 *
 * USAGE:
 * import { getLabel } from '../labels/labelResolver.js';
 *
 * getLabel('action.addTask');                           // 'Add task'
 * getLabel('noun.task', { count: 3 });                  // 'tasks'
 * getLabel('notify.taskRenamed', { vars: { name: 'Buy groceries' } });
 *                                                       // 'Task renamed to "Buy groceries"'
 */

import { createDIModule, optional } from '../core/diBase.js';
import { DEFAULT_LABELS, LENS_SENSITIVE_KEYS } from './defaultLabels.js';
// Both are pure leaf modules (they import nothing from the app), so a static
// import here does not pull the app graph into the label layer.
import { isNativeApp } from '../platform/capacitorBridge.js';
import { isDesktopApp } from '../platform/desktopBridge.js';
import { isExtensionApp } from '../platform/extensionBridge.js';

// ============================================================================
// DI SETUP
// ============================================================================

const di = createDIModule('LabelResolver', {
    // Future: function that returns the active lens for the current routine
    getActiveLens: optional(null),
    // Future: function that returns a per-routine lens override
    getRoutineLens: optional(null),
    // Override for device-variant resolution ({ touch, pointer } labels).
    // Injected by tests to force a mode; when absent, the resolver probes the
    // CSS interaction media query itself (see isTouchPrimary).
    isTouchDevice: optional(null),
    // Override for platform-variant resolution ({ browser, app } labels).
    // Tests only; when absent the resolver asks the platform bridges (see isAppShell).
    isAppPlatform: optional(null)
});

/**
 * Is this one of the packaged apps (iOS, Android, desktop) rather than a
 * browser tab? Drives { browser, app } label variants: the apps post real OS
 * notifications (the native series, or Electron's Notification API with the
 * permission pre-granted), so "browser" is the wrong word on three of the
 * four platforms; on the web it is the right one, since the browser is what
 * asks for permission and what the user has to unblock.
 * @returns {boolean}
 */
function isAppShell() {
    try {
        const deps = di.resolve();
        if (typeof deps.isAppPlatform === 'function') return !!deps.isAppPlatform();
    } catch {
        // torn-down DI container — fall through to the bridges
    }
    try {
        return isNativeApp() || isDesktopApp();
    } catch {
        return false;
    }
}

/**
 * Which sides of a platform-variant label to try, best first.
 *
 * Two shells may carry a side of their own where the shared wording is wrong
 * for them: `desktop` (an app, but one whose reminders stop when its window
 * closes, unlike the phones) and `extension` (a browser, but one whose
 * notifications arrive with the side panel closed, unlike a tab). Both are
 * optional; without one the shell reads its family's side (app / browser).
 * @returns {string[]}
 */
function platformSides() {
    const app = isAppShell();
    try {
        const deps = di.resolve();
        // A test forcing app/browser gets exactly that pair.
        if (typeof deps.isAppPlatform === 'function') return app ? ['app', 'browser'] : ['browser', 'app'];
    } catch {
        // torn-down DI container — fall through to the bridges
    }
    try {
        if (isDesktopApp()) return ['desktop', 'app', 'browser'];
        if (!app && isExtensionApp()) return ['extension', 'browser', 'app'];
    } catch {
        // no bridge to ask — the family's side below
    }
    return app ? ['app', 'browser'] : ['browser', 'app'];
}

/**
 * Is the PRIMARY input touch? Drives { touch, pointer } label variants
 * ("tap" vs "click" wording).
 *
 * DI override (isTouchDevice) wins when injected. Fallback is the standard
 * CSS interaction media query — `(pointer: coarse)` means the primary pointer
 * is a finger — then the legacy ontouchstart probe. Evaluated per call: it's
 * cheap, and it tracks DevTools device-mode toggles during development.
 * @returns {boolean}
 */
function isTouchPrimary() {
    try {
        const deps = di.resolve();
        if (typeof deps.isTouchDevice === 'function') return !!deps.isTouchDevice();
    } catch {
        // torn-down DI container — fall through to the media query
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(pointer: coarse)').matches;
    }
    return typeof window !== 'undefined' && 'ontouchstart' in window;
}

/**
 * Set dependencies for the label resolver (e.g., active lens getters)
 * @param {Object} dependencies - Dependencies to inject
 * @returns {void}
 */
export const setLabelResolverDependencies = di.setDependencies;

// ============================================================================
// LABEL RESOLUTION
// ============================================================================

/**
 * Get a resolved label string
 *
 * @param {string} key - Dot-path key (e.g., 'action.addTask', 'noun.task')
 * @param {Object} [options] - Resolution options
 * @param {number} [options.count=1] - Count for pluralization (1 = singular, other = plural)
 * @param {Object} [options.vars={}] - Variables for interpolation
 * @param {string} [options.routineId] - Routine ID for per-routine lens (future)
 * @returns {string} Resolved label string, or the key if not found
 *
 * @example
 * // Simple lookup
 * getLabel('action.addTask')  // 'Add task'
 *
 * @example
 * // Pluralization
 * getLabel('noun.task', { count: 1 })  // 'task'
 * getLabel('noun.task', { count: 5 })  // 'tasks'
 *
 * @example
 * // Variable interpolation
 * getLabel('notify.taskRenamed', { vars: { name: 'Buy milk' } })
 * // 'Task renamed to "Buy milk"'
 *
 * @example
 * // Count + interpolation
 * getLabel('stats.completion', { count: 3, vars: { completed: 3, total: 5 } })
 * // '3 of 5 Tasks Completed'
 */
export function getLabel(key, options = {}) {
    const { count = 1, vars = {}, routineId = null } = options;

    // Parse dot-path: 'category.keyName' or 'category.keyName.subKey'
    const parts = key.split('.');
    if (parts.length < 2) {
        console.warn(`LabelResolver: Invalid key format "${key}" (expected "category.key")`);
        return key;
    }

    const category = parts[0];
    const labelKey = parts.slice(1).join('.');

    // Check for active theme override (uses full dot-path key).
    // Wrapped in try/catch so a theme-resolution failure (e.g. AppState torn
    // down during a boot retry) can never make getLabel() throw. getLabel() runs
    // on the boot-error renderer and the global error-handler paths, so it must
    // always return — a throw here is what turned a recoverable boot failure into
    // a blank white screen on slow/stale-cache devices.
    let theme = null;
    try {
        // di.resolve() is inside the try as well — a torn-down DI container must
        // not crash getLabel() either.
        const deps = di.resolve();
        theme = routineId
            ? deps.getRoutineLens?.(routineId)
            : deps.getActiveLens?.();
    } catch (err) {
        // Reaching this catch means the lens getter ran and *threw* (most commonly
        // AppState torn down during a boot retry). A lens getter that was never
        // wired is swallowed silently by the ?. above and falls through to defaults,
        // so "missing" never lands here — only "errored" does. Include the routineId
        // (when present) and the error type so it's diagnosable in the wild.
        console.warn(
            `LabelResolver: theme lens resolution threw for key "${key}"` +
            (routineId ? ` (routineId="${routineId}")` : ' (active lens)') +
            ` — falling back to default labels. Likely AppState torn down during ` +
            `boot retry. ${err?.name ?? 'Error'}: ${err?.message ?? err}`
        );
    }

    let label;
    if (theme?.labels?.[key] !== undefined) {
        label = theme.labels[key];
    } else {
        // Resolve from defaults
        const categoryObj = DEFAULT_LABELS[category];
        if (!categoryObj) {
            console.warn(`LabelResolver: Unknown category "${category}"`);
            return key;
        }

        label = categoryObj[labelKey];
    }
    if (label === undefined) {
        console.warn(`LabelResolver: Unknown key "${key}"`);
        return key;
    }

    // Device-variant labels: { touch: '…', pointer: '…' } — wording that names
    // the input verb ("tap" vs "click", "swipe" vs "click the arrow") adapts to
    // the primary input. Unwrapped BEFORE pluralization/interpolation so a
    // variant may itself be a plural object or an interpolation string. Themed
    // overrides may use the same shape (they resolve above, then unwrap here).
    if (typeof label === 'object' && label !== null && ('touch' in label || 'pointer' in label)) {
        const picked = isTouchPrimary() ? label.touch : label.pointer;
        label = picked ?? label.touch ?? label.pointer;
    }

    // Platform-variant labels: { browser: '…', app: '…' } — wording that names
    // the shell ("Browser notifications" vs "System notifications"). Same
    // unwrap rules as the device variants; a variant may itself be a device
    // variant, so this runs after that unwrap would and before plural/vars.
    // A label may add a `desktop` or `extension` side (see platformSides).
    if (typeof label === 'object' && label !== null && ('browser' in label || 'app' in label)) {
        const variants = label;
        const side = platformSides().find((name) => variants[name] !== null && variants[name] !== undefined);
        label = side ? variants[side] : (variants.browser ?? variants.app);
    }

    // Handle noun pluralization: { one: 'task', other: 'tasks' }
    if (typeof label === 'object' && label !== null && ('one' in label || 'other' in label)) {
        const form = count === 1 ? 'one' : 'other';
        const selected = label[form] ?? label.other ?? label.one;
        return interpolate(selected, withThemeNouns(selected, { count, ...vars }, routineId));
    }

    // Handle plain string with potential interpolation
    if (typeof label === 'string') {
        return interpolate(label, withThemeNouns(label, { count, ...vars }, routineId));
    }

    // Fallback for unexpected types. Objects deliberately return the KEY, not
    // String(label) — an unrecognized object shape would otherwise render as
    // "[object Object]" in the UI, which is strictly worse than the key.
    if (typeof label === 'object' && label !== null) {
        console.warn(`LabelResolver: Unrecognized object shape for key "${key}"`);
        return key;
    }
    return String(label);
}

/**
 * Get an icon/emoji for the current theme context
 *
 * Resolves from the active contextual lens first (future), then falls back
 * to the `icons` category in DEFAULT_LABELS.
 *
 * @param {string} key - Icon key (e.g., 'cycleComplete', 'darkMode', 'celebrate')
 * @returns {string} Icon character or emoji
 *
 * @example
 * getIcon('cycleComplete')  // '✔' (or '💪' with a Fitness lens)
 * getIcon('darkMode')       // '🌙'
 * getIcon('celebrate')      // '🎉'
 */
export function getIcon(key) {
    // Check active theme's icon overrides first. Guarded for the same reason as
    // getLabel() — a torn-down AppState during a boot retry must not throw here.
    let theme = null;
    try {
        // di.resolve() inside the try so a torn-down DI container can't crash getIcon() either.
        const deps = di.resolve();
        theme = deps.getActiveLens?.();
    } catch (err) {
        console.warn(
            `LabelResolver: active-lens resolution threw for icon "${key}" — ` +
            `falling back to default icons. Likely AppState torn down during boot ` +
            `retry. ${err?.name ?? 'Error'}: ${err?.message ?? err}`
        );
    }
    if (theme?.icons?.[key] !== undefined) {
        return theme.icons[key];
    }
    return getLabel(`icons.${key}`);
}

/**
 * The icons.js name of a drawing the active theme uses in place of an icon's
 * emoji: icons[`${key}IconName`] (Cleaning: cycleCompleteIconName 'soap-color',
 * Dec 2026, since 🧼 is an empty box on older devices). Null when it has none.
 * @param {string} key - Icon key, as getIcon() takes
 * @returns {string|null}
 */
export function getIconName(key) {
    let theme = null;
    try {
        theme = di.resolve().getActiveLens?.();
    } catch {
        // torn-down DI container (boot retry): no theme, so no drawing
    }
    const name = theme?.icons?.[`${key}IconName`];
    return typeof name === 'string' && name ? name : null;
}

/**
 * Get a label with guaranteed string return (never returns the key)
 * Use when you need a fallback value instead of the key on failure
 *
 * @param {string} key - Dot-path key
 * @param {string} fallback - Fallback if key not found
 * @param {Object} [options] - Resolution options (same as getLabel)
 * @returns {string} Resolved label or fallback
 */
export function getLabelOrFallback(key, fallback, options = {}) {
    const result = getLabel(key, options);
    return result === key ? fallback : result;
}

/**
 * Check if a key exists in the label registry
 *
 * @param {string} key - Dot-path key
 * @returns {boolean} True if key exists
 */
export function hasLabel(key) {
    const parts = key.split('.');
    if (parts.length < 2) return false;

    const category = parts[0];
    const labelKey = parts.slice(1).join('.');

    const categoryObj = DEFAULT_LABELS[category];
    if (!categoryObj) return false;

    return labelKey in categoryObj;
}

/**
 * Check if a key is lens-sensitive (would change with contextual lens)
 *
 * @param {string} key - Dot-path key
 * @returns {boolean} True if lens-sensitive
 */
export function isLensSensitive(key) {
    return LENS_SENSITIVE_KEYS.has(key);
}

/**
 * Get all keys in a category
 *
 * @param {string} category - Category name (e.g., 'action', 'notify')
 * @returns {string[]} Array of full dot-path keys
 */
export function getKeysInCategory(category) {
    const categoryObj = DEFAULT_LABELS[category];
    if (!categoryObj) return [];

    return Object.keys(categoryObj).map(k => `${category}.${k}`);
}

/**
 * Get all lens-sensitive keys
 *
 * @returns {string[]} Array of lens-sensitive dot-path keys
 */
export function getLensSensitiveKeys() {
    return Array.from(LENS_SENSITIVE_KEYS);
}

// ============================================================================
// THEME NOUNS
// ============================================================================

/** The theme-noun placeholders getLabel() fills on its own (see themeNounVars). */
const THEME_NOUN_TOKEN = /\{(tasks|taskWord|taskOne|taskTitle|aTask|cycles|cycleWord|cycleOne|cycleTitle)\}/;

/**
 * The active vocabulary theme's nouns, as interpolation variables.
 *
 *   tasks     — plural, capitalised to open a sentence or title ("Habits")
 *   taskWord  — plural mid-sentence ("habits")
 *   taskOne   — singular ("habit")
 *   taskTitle — singular, capitalised ("Habit")
 *   aTask     — singular with its article ("a habit", "an exercise"); its own
 *               label, noun.aTask, because no rule picks "a" or "an" safely
 *   cycles    — the cycle noun, plural, capitalised ("Check-ins")
 *   cycleWord / cycleOne — the cycle nouns ("check-ins", "check-in")
 *   cycleTitle — singular, capitalised ("Check-in"; Task Timer's
 *               "Check-in time", Dec 2026)
 *
 * getLabel() supplies these to any label that uses one and whose caller did
 * not pass it, so a string themes itself by naming them: until Dec 2026 every
 * caller had to pass themeWordVars(), and static markup re-resolved by the
 * theme sweep could pass nothing, so 254 labels said "task" under every theme
 * (docs/future-work/VOCAB_THEME_LABEL_COVERAGE.md).
 *
 * @param {string|null} [routineId] - Per-routine lens, as getLabel's option
 * @returns {{tasks: string, taskWord: string, taskOne: string, taskTitle: string, aTask: string, cycles: string, cycleWord: string, cycleOne: string, cycleTitle: string}}
 */
export function themeNounVars(routineId = null) {
    const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);
    const taskWord = getLabel('noun.task', { count: 2, routineId });
    const taskOne = getLabel('noun.task', { count: 1, routineId });
    const cycleWord = getLabel('noun.cycle', { count: 2, routineId });
    const cycleOne = getLabel('noun.cycle', { count: 1, routineId });
    return {
        tasks: capitalize(taskWord),
        taskWord,
        taskOne,
        taskTitle: capitalize(taskOne),
        aTask: getLabel('noun.aTask', { routineId }),
        cycles: capitalize(cycleWord),
        cycleWord,
        cycleOne,
        cycleTitle: capitalize(cycleOne)
    };
}

/**
 * The variables to interpolate `template` with: the caller's, plus the theme
 * nouns when the template names one the caller left out. Caller vars win, so a
 * label that uses {tasks} as a number (the achievement thresholds) is untouched.
 * @param {string} template
 * @param {Object} vars - count and the caller's vars
 * @param {string|null} routineId
 * @returns {Object}
 */
function withThemeNouns(template, vars, routineId) {
    if (typeof template !== 'string' || !THEME_NOUN_TOKEN.test(template)) return vars;
    return { ...themeNounVars(routineId), ...vars };
}

// ============================================================================
// INTERPOLATION
// ============================================================================

/**
 * Interpolate variables into a template string
 * Supports: {varName} simple substitution
 *
 * SECURITY — this does NOT HTML-escape vars (String() only), and that is
 * deliberate: some callers pass intentional HTML (e.g. a '<strong>'-wrapped
 * value) and escaping here would double-encode it into visible tags. The
 * escaping responsibility therefore sits at the SINK: notification/modal
 * wrappers escape by default (only { trusted: true } / trustedHTML skips it),
 * and the few raw innerHTML sinks that interpolate a getLabel result with
 * user-controlled vars pre-escape those vars themselves.
 *
 * A full audit (Aug 2026, notifications-review) cross-checked every
 * `getLabel(..., { vars })` whose output reaches innerHTML across all 27
 * modules that combine the two: the only live stored-XSS was the recurring
 * frequency (fixed at both the normalizer and the sink); every other sink is
 * textContent/setAttribute, an app-constant var, or pre-escaped. The class is
 * closed. If you add a NEW getLabel-vars → innerHTML sink with user data,
 * escape the var at that sink — do not add escaping here.
 *
 * @param {string} template - Template string with {varName} placeholders
 * @param {Object} vars - Variable values
 * @returns {string} Interpolated string
 *
 * @example
 * interpolate('Hello {name}!', { name: 'World' })  // 'Hello World!'
 * interpolate('{count} items', { count: 5 })       // '5 items'
 */
function interpolate(template, vars) {
    if (!template || typeof template !== 'string') {
        return template;
    }

    return template.replace(/\{(\w+)\}/g, (match, varName) => {
        if (varName in vars) {
            return String(vars[varName]);
        }
        // Leave unmatched placeholders as-is (helps debugging)
        return match;
    });
}

// ============================================================================
// BATCH OPERATIONS (for performance-critical paths)
// ============================================================================

/**
 * Resolve multiple labels at once
 * More efficient than multiple getLabel() calls when resolving many keys
 *
 * @param {string[]} keys - Array of dot-path keys
 * @param {Object} [sharedOptions] - Options applied to all resolutions
 * @returns {Object} Map of key → resolved label
 *
 * @example
 * const labels = getLabels(['action.addTask', 'action.deleteTask', 'button.save']);
 * // { 'action.addTask': 'Add task', 'action.deleteTask': 'Delete task', 'button.save': 'Save' }
 */
export function getLabels(keys, sharedOptions = {}) {
    const result = {};
    for (const key of keys) {
        result[key] = getLabel(key, sharedOptions);
    }
    return result;
}

/**
 * Get all labels in a category as an object
 *
 * @param {string} category - Category name
 * @param {Object} [options] - Resolution options
 * @returns {Object} Map of key → resolved label (without category prefix)
 *
 * @example
 * const buttons = getCategoryLabels('button');
 * // { save: 'Save', cancel: 'Cancel', close: 'Close', ... }
 */
export function getCategoryLabels(category, options = {}) {
    const categoryObj = DEFAULT_LABELS[category];
    if (!categoryObj) return {};

    const result = {};
    for (const key of Object.keys(categoryObj)) {
        result[key] = getLabel(`${category}.${key}`, options);
    }
    return result;
}

// ============================================================================
// VERSION & DIAGNOSTICS
// ============================================================================

/** @type {string} Version of the label resolver module */
export const LABEL_RESOLVER_VERSION = globalThis.APP_VERSION;

/**
 * Get diagnostic info about the label system
 * @returns {Object} Diagnostic data
 */
export function getLabelDiagnostics() {
    const categories = Object.keys(DEFAULT_LABELS);
    let totalKeys = 0;
    for (const cat of categories) {
        totalKeys += Object.keys(DEFAULT_LABELS[cat]).length;
    }

    return {
        version: LABEL_RESOLVER_VERSION,
        categories: categories.length,
        totalKeys,
        lensSensitiveKeys: LENS_SENSITIVE_KEYS.size,
        activeLens: null // Future: di.resolve().getActiveLens?.()?.id
    };
}

