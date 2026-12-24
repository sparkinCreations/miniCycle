/**
 * themeIcon.js — a vocab theme's (or a milestone tier's) icon, drawn.
 *
 * Until Dec 2026 every place that showed a theme's icon wrote its emoji
 * (themes.js icons.celebrate / icons.badge) as text: the theme picker, the
 * Themes window, the Stats panel's unlock lines and the unlock notifications.
 * 🧹 (Cleaning) is an Emoji 11 glyph that older devices draw as an empty box,
 * and the badges are drawn now anyway (icons.js 'badge-*'). A theme names its
 * drawing in icons.iconName; these helpers show it, and fall back to the emoji
 * only for a theme that has none (Classic's ✨, a plugin's own theme).
 *
 * Pure: no DI, no state. The SVGs come from the trusted icons.js set only.
 *
 * @module utils/themeIcon
 */
import { createIconElement, getIcon as getSvgIcon } from './icons.js';
import { DOM_CLASSES } from '../core/constants.js';
import { getIcon as getLensIcon, getIconName } from '../labels/labelResolver.js';

/**
 * A theme definition's drawn icon, by its icons.js name.
 * @param {Object|null|undefined} def - a themes.js definition (or a MILESTONES tier, which says `icon`)
 * @returns {string|null}
 */
export function themeIconName(def) {
    const name = def?.icons?.iconName ?? def?.icon;
    return typeof name === 'string' && name && getSvgIcon(name) ? name : null;
}

/**
 * The icon as an element to put before a name: the drawing, else the emoji
 * as text, else null. Always aria-hidden: the name beside it says what it is.
 * @param {Object|null|undefined} def
 * @param {{ emoji?: string, className?: string }} [opts] - the emoji to use without a drawing
 * @returns {HTMLElement|null}
 */
export function themeIconElement(def, { emoji = '', className = '' } = {}) {
    const name = themeIconName(def);
    if (name) return createIconElement(name, `${DOM_CLASSES.THEME_ICON} ${className}`.trim());
    if (!emoji) return null;
    const span = document.createElement('span');
    span.className = `${DOM_CLASSES.THEME_ICON} ${className}`.trim();
    span.setAttribute('aria-hidden', 'true');
    span.textContent = emoji;
    return span;
}

/**
 * Fill an element with "[icon] text": the drawing (or emoji) and the text, or
 * the text alone when there is no icon. Replaces what the element held.
 * @param {HTMLElement} el
 * @param {Object|null|undefined} def
 * @param {string} text
 * @param {{ emoji?: string, className?: string }} [opts]
 * @returns {void}
 */
export function setIconAndText(el, def, text, opts = {}) {
    const icon = themeIconElement(def, opts);
    if (icon) el.replaceChildren(icon, ` ${text}`);
    else el.textContent = text;
}

/**
 * The same as trusted HTML, for a template that is already innerHTML.
 * The emoji fallback comes from themes.js / constants.js, never user text.
 * @param {Object|null|undefined} def
 * @param {{ emoji?: string, className?: string }} [opts]
 * @returns {string}
 */
export function themeIconHtml(def, { emoji = '', className = '' } = {}) {
    const name = themeIconName(def);
    const cls = `${DOM_CLASSES.ICON} ${DOM_CLASSES.THEME_ICON} ${className}`.trim();
    if (name) return `<span class="${cls}" aria-hidden="true">${getSvgIcon(name)}</span>`;
    return emoji ? `<span class="${cls}" aria-hidden="true">${emoji}</span>` : '';
}

/**
 * A notification about a theme: with a drawing, the notification shows it as
 * its icon (showNotification's options.icon) and the text carries no emoji;
 * without one, the emoji leads the text as before.
 * @param {Object|null|undefined} def
 * @param {string} text - the message (already a label)
 * @param {string} [emoji] - the emoji to lead with when there is no drawing
 * @returns {{ message: string, icon: (string|undefined) }}
 */
export function themeNotice(def, text, emoji = '') {
    const name = themeIconName(def);
    if (name) return { message: text, icon: name };
    return { message: emoji ? `${emoji} ${text}` : text, icon: undefined };
}

/**
 * The cycle-complete mark, as trusted HTML: the active theme's drawing (the
 * Cleaning soap), else its emoji, else ✔. The same mark in the green check
 * badge (cycleCompletion) and on Focus View's Task card (focusTaskPanel), so
 * the two never disagree.
 * @returns {string}
 */
export function cycleCompleteMarkHtml() {
    const drawn = getIconName('cycleComplete');
    return drawn ? getSvgIcon(drawn) : getLensIcon('cycleComplete');
}

/**
 * The clear mark, as trusted HTML: the full-colour broom that To-Do mode's
 * clear badge shows (cycleCompletion.showClearAnimation) and that Focus View's
 * Task card shows for a cleared To-Do routine, so the two match.
 * @returns {string}
 */
export function clearMarkHtml() {
    return getSvgIcon('broom-color');
}

/**
 * One theme to pick, as a radio-style chip: the theme's icon and its name,
 * checked when current. Shared by the routine switcher's picker and the
 * Create New Routine window so the two look and read the same. The name and
 * description are the theme definitions' own text (labels/themes.js), not
 * user text.
 * @param {Object} def - A theme definition
 * @param {string} id - The theme's id
 * @param {boolean} isCurrent
 * @returns {HTMLButtonElement}
 */
export function themeChipElement(def, id, isCurrent) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = DOM_CLASSES.THEME_CHIP;
    chip.dataset.themeId = id;
    chip.setAttribute('role', 'radio');
    chip.setAttribute('aria-checked', String(isCurrent));
    chip.setAttribute('title', def.description);
    chip.innerHTML = themeIconHtml(def, { emoji: def.icons?.celebrate ?? (id === 'classic' ? '\u2728' : ''), className: DOM_CLASSES.THEME_CHIP_ICON });
    const name = document.createElement('span');
    name.className = DOM_CLASSES.THEME_CHIP_NAME;
    name.textContent = def.name;
    chip.appendChild(name);
    return chip;
}
