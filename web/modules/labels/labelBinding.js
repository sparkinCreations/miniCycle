/**
 * labelBinding.js — labels that stay right when the theme changes.
 *
 * A label that names the theme's noun ("1 habit set to recurring", "Mark
 * habit "Stretch" as complete") is resolved when it is drawn. Until Dec 2026
 * a theme switch had to find and redraw each one by hand
 * (themeManager._refreshLiveLensLabels), and every one it did not know about
 * kept the previous theme's word until a reload (the owner's report, Dec 2026).
 *
 * bindLabel() writes a label AND records on the element what it was — its
 * key and options (LABEL_BINDING) — so refreshBoundLabels() can resolve every
 * bound label again, in whatever theme is active then, without knowing what
 * any of them are. Draw a theme-worded label through bindLabel and a theme
 * switch, a routine switch or any other refresh keeps it right.
 *
 * Options are stored as data, never as finished text:
 * - `vars` — plain values (a task's name, a count). Stored as JSON in a data
 *   attribute and only ever written back as text or an attribute, never
 *   HTML, so a name cannot become markup (CLAUDE.md #7).
 * - `labelVars` — variables that are labels themselves (a button's name,
 *   "habit" for a count), as { varName: { key, count?, vars?, oneLine? } }:
 *   resolved again on every refresh, so they follow the theme too.
 * - `themeWords` — merge themeWordVars() (the nouns, plus the Complete /
 *   Clear button names) at resolve time, for labels that use those.
 * Never pass a theme word as a plain var: it would be frozen in the theme
 * it was drawn in, which is the bug this exists to prevent.
 *
 * A text binding replaces the element's whole text (textContent): bind it to
 * an element that holds only that text, not one with an icon beside it.
 *
 * A static helper, not a manifest module: no DI, no state.
 *
 * @module labels/labelBinding
 */
import { DOM_SELECTORS, LABEL_BINDING } from '../core/constants.js';
import { getLabel } from './labelResolver.js';
import { themeWordVars } from './themeWords.js';

const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * Resolve one label-valued variable.
 * @param {{key: string, count?: number, vars?: Object, oneLine?: boolean}} spec
 * @returns {string}
 */
function resolveLabelVar(spec) {
    if (!isPlainObject(spec) || typeof spec.key !== 'string') return '';
    const opts = {};
    if (spec.count !== undefined) opts.count = spec.count;
    if (isPlainObject(spec.vars)) opts.vars = spec.vars;
    const text = getLabel(spec.key, opts);
    // A button's two-line label ("Complete\nCheck-in") named inside a sentence.
    return spec.oneLine ? text.replace(/\s*\n\s*/g, ' ') : text;
}

/**
 * The label an element's binding says it shows, in the active theme.
 * @param {HTMLElement} el
 * @param {Object} target - a LABEL_BINDING entry
 * @returns {string|null} null when the element has no label bound there
 */
function resolveBound(el, target) {
    const key = el.dataset[target.key];
    if (!key) return null;
    let args = {};
    try {
        const parsed = JSON.parse(el.dataset[target.args] || '{}');
        if (isPlainObject(parsed)) args = parsed;
    } catch {
        args = {};   // a hand-edited attribute: resolve the key alone
    }
    const vars = {};
    if (args.themeWords === true) Object.assign(vars, themeWordVars());
    // data-label-count: the static markup's fixed {count} (the milestone badges).
    if (el.dataset.labelCount) vars.count = el.dataset.labelCount;
    if (isPlainObject(args.labelVars)) {
        Object.keys(args.labelVars).forEach(name => { vars[name] = resolveLabelVar(args.labelVars[name]); });
    }
    if (isPlainObject(args.vars)) Object.assign(vars, args.vars);
    const opts = {};
    if (args.count !== undefined) opts.count = args.count;
    if (Object.keys(vars).length) opts.vars = vars;
    return getLabel(key, opts);
}

/**
 * Write what an element's binding says, where the binding says.
 * @param {HTMLElement} el
 * @param {Object} target - a LABEL_BINDING entry
 * @returns {string} the text written ('' when none is bound)
 */
function writeBound(el, target) {
    const text = resolveBound(el, target);
    if (text === null) return '';
    if (target.attr) {
        if (el.getAttribute(target.attr) !== text) el.setAttribute(target.attr, text);
    } else if (el.textContent !== text) {
        el.textContent = text;
    }
    return text;
}

/**
 * Show a label on an element and remember it, so refreshBoundLabels() can
 * draw it again in another theme.
 * @param {HTMLElement|null} el
 * @param {Object} target - a LABEL_BINDING entry (TEXT, ARIA, TITLE, PLACEHOLDER, VALUETEXT)
 * @param {string} key - a defaultLabels.js key
 * @param {{count?: number, vars?: Object, labelVars?: Object, themeWords?: boolean}} [options]
 * @returns {string} the text written
 */
export function bindLabel(el, target, key, { count, vars, labelVars, themeWords = false } = {}) {
    if (!el || !el.dataset || !target || typeof key !== 'string' || !key) return '';
    const args = {};
    if (count !== undefined) args.count = count;
    if (isPlainObject(vars) && Object.keys(vars).length) args.vars = vars;
    if (isPlainObject(labelVars) && Object.keys(labelVars).length) args.labelVars = labelVars;
    if (themeWords === true) args.themeWords = true;
    el.dataset[target.key] = key;
    if (Object.keys(args).length) el.dataset[target.args] = JSON.stringify(args);
    else delete el.dataset[target.args];
    return writeBound(el, target);
}

/**
 * Forget a binding (the element now shows something else, set directly).
 * @param {HTMLElement|null} el
 * @param {Object} target - a LABEL_BINDING entry
 * @returns {void}
 */
export function unbindLabel(el, target) {
    if (!el || !el.dataset || !target) return;
    delete el.dataset[target.key];
    delete el.dataset[target.args];
}

/**
 * Resolve every bound label again, in the active theme: what a theme switch
 * (themeManager) runs instead of redrawing each label by hand.
 * @param {ParentNode} [root=document]
 * @returns {number} how many elements were refreshed
 */
export function refreshBoundLabels(root = document) {
    if (!root || typeof root.querySelectorAll !== 'function') return 0;
    const targets = Object.values(LABEL_BINDING);
    const elements = root.querySelectorAll(DOM_SELECTORS.BOUND_LABEL);
    elements.forEach(el => targets.forEach(target => writeBound(el, target)));
    return elements.length;
}
