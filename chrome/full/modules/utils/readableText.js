/**
 * Readable text colours over a painted background colour.
 *
 * A Personalization preset, a colour the user picked, or a vocab theme's colour
 * preset paints the page ONE solid colour, so the text that sits straight on it
 * can be chosen rather than guessed: white where white clears WCAG's 4.5:1
 * against that colour, a near-black otherwise. Used for the footer links (and
 * their phone contrast-mode text and the desktop strip's tint) and the header
 * subtitle, which goes white at full opacity on a dark background — black at
 * 0.8 measured 1.3:1 on the Ocean preset (Oct 2026) — and the header's glass
 * buttons (the toolbar group and ☰), whose navy was near-unreadable on the
 * Dark Ocean and Forest presets until Nov 2026. The default blue gradient
 * keeps the stylesheets' fixed colours.
 *
 * A vocab theme paints a GRADIENT, not one colour ('linear-gradient(160deg,
 * #c87132 0%, #5c2800 100%)'). Until Dec 2026 that string was treated as an
 * unreadable colour, so every theme's footer kept the default dark navy on the
 * gradient's dark end: 1.6-2.1:1 measured on all four. The footer sits at the
 * bottom and the subtitle and header buttons at the top, so each is now chosen
 * against its own end of the gradient.
 *
 * Pure: no DI, no state; it imports only core/constants.js (itself a leaf).
 * preferencesManager sets these on <html> beside the
 * --pref-* vars; themeManager sets them on <body> for a vocab theme (body wins
 * while the vocab theme is active, and clears them when it ends).
 *
 * @module utils/readableText
 */

import { COLORS } from '../core/constants.js';

/** The custom properties this module owns on an element's inline style. */
export const READABLE_TEXT_VARS = Object.freeze([
    '--footer-text', '--footer-text-contrast', '--footer-strip-bg', '--footer-strip-border', '--footer-strip-text',
    '--pref-subtitle-color', '--pref-subtitle-opacity', '--pref-chrome-ink', '--pref-chrome-glass',
    '--pref-corner-auto-ink', '--pref-corner-auto-glass'
]);

/** The corner buttons' derived colours (applyCornerButtonColors). */
export const CORNER_BUTTON_VARS = Object.freeze(['--pref-corner-ink', '--pref-corner-glass']);

const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#111111';
const AA_NORMAL_TEXT = 4.5;
const AA_NON_TEXT = 3;   // WCAG 1.4.11: icons and other graphics
const NAVY_GLASS = 'rgba(10, 25, 60, 0.43)';
// The header buttons' frost under white text. Their usual frost is white, and
// white over the page lowers white text's contrast: on Berry it fell to 4:1,
// and to 2.7:1 under High Contrast's stronger frost. A dark frost can only raise it.
const CHROME_DARK_GLASS = 'rgba(10, 25, 60, 0.25)';

/**
 * WCAG relative luminance of a 6-digit hex colour, or null when unreadable.
 * @param {string} hex
 * @returns {number|null}
 */
export function relativeLuminance(hex) {
    const h = String(hex || '').trim().replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    const channel = (i) => {
        const c = parseInt(h.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/**
 * WCAG contrast ratio between two hex colours, or null when either is unreadable.
 * @param {string} hexA
 * @param {string} hexB
 * @returns {number|null}
 */
export function contrastRatio(hexA, hexB) {
    const a = relativeLuminance(hexA);
    const b = relativeLuminance(hexB);
    if (a === null || b === null) return null;
    const [hi, lo] = a > b ? [a, b] : [b, a];
    return (hi + 0.05) / (lo + 0.05);
}

/**
 * White or near-black, whichever reads on a solid colour (white where it
 * clears 4.5:1). Null for an unreadable colour.
 * @param {string|null} hex
 * @returns {string|null}
 */
export function readableTextOn(hex) {
    const white = contrastRatio(LIGHT_TEXT, hex);
    if (white === null) return null;
    return white >= AA_NORMAL_TEXT ? LIGHT_TEXT : DARK_TEXT;
}

/**
 * Is this solid colour a dark one, i.e. does white text read on it (4.5:1)?
 * False for an unreadable colour.
 * @param {string|null} hex
 * @returns {boolean}
 */
export function isDarkColor(hex) {
    const white = contrastRatio(LIGHT_TEXT, hex);
    return white !== null && white >= AA_NORMAL_TEXT;
}

/** Where along a top-to-bottom gradient the footer sits (0 = top end, 1 = bottom end). */
const FOOTER_SPAN = Object.freeze([0.6, 0.7, 0.8, 0.9, 1]);
/** …and the header: subtitle, toolbar group and ☰. */
const HEADER_SPAN = Object.freeze([0, 0.1, 0.2, 0.3, 0.35]);
/** The dark subtitle's default opacity (header.css, critical.css). */
const SUBTITLE_SOFT_OPACITY = 0.8;

/**
 * The colours a CSS background value names, top end first: one for a hex, the
 * stops for a linear gradient (reversed when it runs upward). Evenly spaced
 * stops are assumed, which is what every theme uses. `sideways` is true when
 * the gradient runs left to right, where top and bottom see every stop.
 * @param {string|null} bg
 * @returns {{stops: string[], sideways: boolean}}
 */
export function backgroundStops(bg) {
    const text = String(bg || '');
    const stops = text.match(/#[0-9a-f]{6}(?![0-9a-f])/gi) || [];
    if (stops.length < 2) return { stops, sideways: false };
    // CSS angles: 0deg points up, 180deg down. No angle means "to bottom".
    const angle = /linear-gradient\(\s*(-?[\d.]+)deg/i.exec(text);
    const towardTop = /linear-gradient\(\s*to\s+top/i.test(text);
    const down = angle ? -Math.cos(Number(angle[1]) * Math.PI / 180) : (towardTop ? -1 : 1);
    return { stops: down < 0 ? stops.slice().reverse() : stops, sideways: Math.abs(down) < 0.2 };
}

/** The colour `t` of the way from the first stop to the last. */
function colorAlong(stops, t) {
    if (stops.length === 1) return stops[0];
    const at = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
    const i = Math.min(Math.floor(at), stops.length - 2);
    return rgbToHex(mixRgb(hexToRgb(stops[i + 1]), hexToRgb(stops[i]), at - i));
}

/**
 * White or near-black for text over `colors`: white where it clears 4.5:1 on
 * all of them, else the dark where that does, else whichever reads better at
 * its worst. On one colour this is the rule it always was.
 * @param {string[]} colors
 * @returns {{white: boolean, clears: boolean}} clears = the choice reaches 4.5:1 everywhere
 */
function pickText(colors) {
    const worst = (text) => Math.min(...colors.map((c) => contrastRatio(text, c)));
    const white = worst(LIGHT_TEXT);
    const dark = worst(DARK_TEXT);
    if (white >= AA_NORMAL_TEXT) return { white: true, clears: true };
    if (dark >= AA_NORMAL_TEXT) return { white: false, clears: true };
    return { white: white >= dark, clears: false };
}

/**
 * Set the footer and subtitle colours for a solid app background on `el`'s
 * inline style, or clear them (null / unreadable colour) so the stylesheets'
 * defaults return.
 * @param {HTMLElement} el - <html> (preferences) or <body> (vocab theme)
 * @param {string|null} appBg - a hex colour, or a linear gradient of hex stops
 * @returns {boolean} true when white is the footer's readable choice (false when dark, or when cleared)
 */
export function applyReadableTextColors(el, appBg) {
    if (!el?.style) return false;
    const { stops, sideways } = backgroundStops(appBg);
    if (!stops.length) {
        READABLE_TEXT_VARS.forEach((v) => el.style.removeProperty(v));
        return false;
    }
    const span = (ts) => (sideways ? stops : ts.map((t) => colorAlong(stops, t)));
    const whiteReads = pickText(span(FOOTER_SPAN)).white;
    // The header's own end of the gradient. White only where it clears 4.5:1
    // there; otherwise the stylesheets' dark subtitle and navy buttons stay.
    const headerColors = span(HEADER_SPAN);
    const header = pickText(headerColors);
    const headerWhite = header.white && header.clears;
    // The stylesheets soften the dark subtitle to 0.8. On a mid-tone that
    // drops it under 4.5:1 (3.8-4.6 on three vocab themes), so it goes solid.
    const softReads = headerColors.every((c) => {
        const soft = rgbToHex(mixRgb(BLACK_RGB, hexToRgb(c), SUBTITLE_SOFT_OPACITY));
        return contrastRatio(soft, c) >= AA_NORMAL_TEXT;
    });
    el.style.setProperty('--footer-text', whiteReads ? LIGHT_TEXT : DARK_TEXT);
    el.style.setProperty('--footer-text-contrast', whiteReads ? LIGHT_TEXT : DARK_TEXT);
    // The backing strip (prefers-contrast, High Contrast, a user-picked colour):
    // navy glass under white text, light glass under dark text.
    el.style.setProperty('--footer-strip-bg', whiteReads ? NAVY_GLASS : 'rgba(255, 255, 255, 0.72)');
    el.style.setProperty('--footer-strip-border', whiteReads ? 'rgba(255, 255, 255, 0.35)' : 'rgba(0, 0, 0, 0.3)');
    // The strip's own text: the strip rule hands it to the links (footer.css).
    el.style.setProperty('--footer-strip-text', whiteReads ? LIGHT_TEXT : DARK_TEXT);
    // The header's glass buttons keep their navy on a light frost unless the
    // background is dark enough for white; then white on a dark frost.
    if (headerWhite) {
        el.style.setProperty('--pref-subtitle-color', LIGHT_TEXT);
        el.style.setProperty('--pref-subtitle-opacity', '1');
        el.style.setProperty('--pref-chrome-ink', LIGHT_TEXT);
        el.style.setProperty('--pref-chrome-glass', CHROME_DARK_GLASS);
    } else {
        el.style.removeProperty('--pref-subtitle-color');
        if (softReads) el.style.removeProperty('--pref-subtitle-opacity');
        else el.style.setProperty('--pref-subtitle-opacity', '1');
        el.style.removeProperty('--pref-chrome-ink');
        el.style.removeProperty('--pref-chrome-glass');
    }
    // The two corner buttons sit at the page's bottom corners, beside the
    // footer. Their navy on a white frost vanished on a dark page (Mono, Dark
    // Ocean, Forest, the themes' dark ends: Dec 2026), so there they go white
    // on the dark frost, like the header's buttons. A colour the user picked
    // for them (--pref-corner-btn) still wins in the stylesheet.
    if (whiteReads) {
        el.style.setProperty('--pref-corner-auto-ink', LIGHT_TEXT);
        el.style.setProperty('--pref-corner-auto-glass', CHROME_DARK_GLASS);
    } else {
        el.style.removeProperty('--pref-corner-auto-ink');
        el.style.removeProperty('--pref-corner-auto-glass');
    }
    return whiteReads;
}

/**
 * Keep the corner buttons' icons readable in whatever colour the user picked
 * for them (Personalization → Corner Button Colour). Solid style fills the
 * circle with that colour, so its icon is white or near-black, whichever
 * clears 3:1 on it. Frosted style draws the icon IN that colour on white
 * glass; a colour too light for that gets the footer strip's navy glass
 * instead, so the colour the user chose still shows. Until Nov 2026 a pale
 * pick left a white icon on a pale circle in either style.
 * @param {HTMLElement} el - <html> (preferences)
 * @param {string|null} cornerHex - the chosen colour, or null to clear
 */
export function applyCornerButtonColors(el, cornerHex) {
    if (!el?.style) return;
    const onWhite = cornerHex ? contrastRatio(LIGHT_TEXT, cornerHex) : null;
    if (onWhite === null) {
        CORNER_BUTTON_VARS.forEach((v) => el.style.removeProperty(v));
        return;
    }
    const readsOnWhite = onWhite >= AA_NON_TEXT;
    el.style.setProperty('--pref-corner-ink', readsOnWhite ? LIGHT_TEXT : DARK_TEXT);
    if (readsOnWhite) el.style.removeProperty('--pref-corner-glass');
    else el.style.setProperty('--pref-corner-glass', NAVY_GLASS);
}

/** A colour at least this light is shown as picked on the glass Complete / Clear button. */
const LIGHT_ACTION_TEXT = 0.5;
/** How much of the pick survives the usual darkening (the color-mix below). */
const ACTION_TEXT_KEEP = 0.4;
/** The glass Complete / Clear button's frost: white at this alpha (buttons.css --glass-btn-bg). */
const ACTION_GLASS_ALPHA = 0.25;
/**
 * …and on a page dark enough for white text: the lighter frost dark mode uses
 * (--glass-btn-bg-dark). A quarter white over a dark mid-tone lands where
 * neither white nor black reads: Forest's Complete Cycle could not pass 4.2:1
 * in any colour (Dec 2026).
 */
const ACTION_GLASS_ALPHA_DARK_PAGE = 0.08;
/** The buttons' own colours when the user picked none (--color-navy, --color-todo-btn). */
const ACTION_DEFAULT_PICKS = Object.freeze({ complete: COLORS.ACTION_COMPLETE_DEFAULT, clear: COLORS.ACTION_CLEAR_DEFAULT });
/**
 * What the words must reach on the MODELLED glass. Above 4.5 on purpose: the
 * drawn glass also carries the page pattern, a white rim and a blur, and came
 * out lighter than the model, so text tuned to exactly 4.5 measured 4.1-4.2
 * on Forest, Mono and Dark Ocean (Dec 2026).
 */
const ACTION_TEXT_TARGET = 6;
/** Steps tried between the pick and black / white when the usual colour does not read. */
const ACTION_TEXT_STEPS = 40;

const WHITE_RGB = Object.freeze([255, 255, 255]);
const BLACK_RGB = Object.freeze([0, 0, 0]);

function hexToRgb(hex) {
    const h = String(hex || '').trim().replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function rgbToHex(rgb) {
    return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/** `a` at weight `t` over `b`. */
function mixRgb(a, b, t) {
    return a.map((v, i) => v * t + b[i] * (1 - t));
}

/**
 * `rgb` moved toward black or white, in small steps, only as far as it takes
 * to reach `target`:1 on `bgHex` (the better of the two directions at the first
 * step where either gets there). Plain white or near-black when no step does.
 * @param {number[]} rgb
 * @param {string} bgHex
 * @param {number} target
 * @returns {string} hex
 */
function nudgedToRead(rgb, bgHex, target) {
    const reads = (candidate) => contrastRatio(rgbToHex(candidate), bgHex) >= target;
    for (let step = 1; step <= ACTION_TEXT_STEPS; step++) {
        const keep = 1 - step / ACTION_TEXT_STEPS;
        const passing = [mixRgb(rgb, BLACK_RGB, keep), mixRgb(rgb, WHITE_RGB, keep)].filter(reads);
        if (passing.length) {
            const hexes = passing.map(rgbToHex);
            return hexes.sort((x, y) => contrastRatio(y, bgHex) - contrastRatio(x, bgHex))[0];
        }
    }
    return contrastRatio(LIGHT_TEXT, bgHex) >= contrastRatio(DARK_TEXT, bgHex) ? LIGHT_TEXT : DARK_TEXT;
}

/**
 * The pick, moved toward black or white only as far as it takes to read on
 * `glass`. The usual darkened colour is kept wherever it already reads, so
 * a preset that was legible looks exactly as it did.
 * @param {number[]} pick
 * @param {number[]} glass - the button's frost composited over the page
 * @returns {string} hex
 */
function readableOnGlass(pick, glass) {
    const glassHex = rgbToHex(glass);
    const usual = relativeLuminance(rgbToHex(pick)) >= LIGHT_ACTION_TEXT
        ? pick
        : mixRgb(pick, BLACK_RGB, ACTION_TEXT_KEEP);
    if (contrastRatio(rgbToHex(usual), glassHex) >= ACTION_TEXT_TARGET) return rgbToHex(usual);
    return nudgedToRead(pick, glassHex, ACTION_TEXT_TARGET);
}

/** The "Stats" heading's colour, where the Stats text colour does not read on the panel itself. */
export const STATS_HEADING_VAR = '--pref-stats-heading';

/**
 * Set or clear the "Stats" heading colour on `el`.
 *
 * Every other line of the stats panel sits on a card. The heading sits on the
 * panel itself: the Stats background at `panelAlpha` over the page. Over a dark
 * page that is a mid-tone, and the dark Stats text of Forest, Mono and Berry
 * read 3.3-3.7:1 there until Dec 2026. The heading keeps the Stats text colour
 * wherever that reads; otherwise it takes the nearest shade of it that does.
 * @param {HTMLElement} el - <html>
 * @param {{text?: (string|null), panel?: (string|null), page?: (string|null), panelAlpha?: number}} [colors]
 *   hex colours; anything missing clears the var
 */
export function applyStatsHeadingColor(el, { text = null, panel = null, page = null, panelAlpha = 1 } = {}) {
    if (!el?.style) return;
    const known = [text, panel, page].every((hex) => relativeLuminance(hex) !== null);
    if (!known) {
        el.style.removeProperty(STATS_HEADING_VAR);
        return;
    }
    const behind = rgbToHex(mixRgb(hexToRgb(panel), hexToRgb(page), panelAlpha));
    if (contrastRatio(text, behind) >= AA_NORMAL_TEXT) el.style.removeProperty(STATS_HEADING_VAR);
    else el.style.setProperty(STATS_HEADING_VAR, nudgedToRead(hexToRgb(text), behind, ACTION_TEXT_TARGET));
}

/**
 * The glass Complete Cycle / Clear button's words in a colour the user picked.
 * A mid or dark colour is darkened for legibility on near-clear glass. A light
 * one is shown exactly: darkening has no hue to preserve there, and until Nov
 * 2026 it turned a white pick gray.
 *
 * With the page's solid background colour, the result is measured on the glass
 * as it is drawn (its white frost over that colour) and moved toward black or
 * white until it clears 4.5:1. Until Nov 2026 it was not measured at all: Dark
 * Ocean's Complete Cycle read 1.45:1 and Golden Glow's Clear 1.01:1.
 * @param {string|null} hex
 * @param {string|null} [appBgHex] - the solid page colour, or null (the default gradient)
 * @returns {string|null} a CSS colour, or null when there is no usable pick
 */
export function actionTextColor(hex, appBgHex = null) {
    const luminance = relativeLuminance(hex);
    if (luminance === null) return null;
    const bg = hexToRgb(appBgHex);
    if (bg) return readableOnGlass(hexToRgb(hex), mixRgb(WHITE_RGB, bg, actionGlassAlpha(appBgHex)));
    if (luminance >= LIGHT_ACTION_TEXT) return hex;
    return globalThis.CSS?.supports?.('color', 'color-mix(in srgb, red, blue)')
        ? `color-mix(in srgb, ${hex} 40%, var(--color-black))`
        : hex;
}

/**
 * The white frost the glass button wears over a solid page colour: the usual
 * quarter, or the lighter dark-mode frost where the page is dark enough for
 * white text.
 * @param {string|null} appBgHex
 * @returns {number} alpha
 */
function actionGlassAlpha(appBgHex) {
    const white = appBgHex ? contrastRatio(LIGHT_TEXT, appBgHex) : null;
    return white !== null && white >= AA_NORMAL_TEXT ? ACTION_GLASS_ALPHA_DARK_PAGE : ACTION_GLASS_ALPHA;
}

/**
 * The text for a button the user picked no colour for, on a solid page colour:
 * null where the stylesheet's own default already reads on the glass (navy
 * for Complete Cycle, the darkened blue for Clear), so it is left alone.
 * @param {'complete'|'clear'} name
 * @param {string} appBgHex
 * @returns {string|null} hex, or null to keep the stylesheet's default
 */
function defaultActionText(name, appBgHex) {
    const glass = mixRgb(WHITE_RGB, hexToRgb(appBgHex), actionGlassAlpha(appBgHex));
    const pick = hexToRgb(ACTION_DEFAULT_PICKS[name]);
    const drawn = name === 'clear' ? mixRgb(pick, BLACK_RGB, ACTION_TEXT_KEEP) : pick;
    if (contrastRatio(rgbToHex(drawn), rgbToHex(glass)) >= ACTION_TEXT_TARGET) return null;
    return readableOnGlass(pick, glass);
}

/**
 * Set or clear `<prefix>-complete-text`, `<prefix>-clear-text` and
 * `<prefix>-action-glass` on `el`.
 *
 * With a solid page colour and no button colour picked, the buttons' own
 * defaults are measured the same way: until Dec 2026 a dark page colour on its
 * own left Complete Cycle navy on dark glass.
 * @param {HTMLElement} el - <html> (live) or the Personalization preview
 * @param {string} prefix - '--pref' or '--preview'
 * @param {{complete: (string|null), clear: (string|null)}} picks
 * @param {string|null} [appBgHex] - the solid page colour the button sits on
 */
export function applyActionTextColors(el, prefix, { complete, clear }, appBgHex = null) {
    if (!el?.style) return;
    const onPage = relativeLuminance(appBgHex) !== null;
    const glassVar = `${prefix}-action-glass`;
    if (onPage && actionGlassAlpha(appBgHex) === ACTION_GLASS_ALPHA_DARK_PAGE) {
        el.style.setProperty(glassVar, `rgba(255, 255, 255, ${ACTION_GLASS_ALPHA_DARK_PAGE})`);
    } else {
        el.style.removeProperty(glassVar);
    }
    for (const [name, pick] of [['complete', complete], ['clear', clear]]) {
        const color = pick || !onPage ? actionTextColor(pick, appBgHex) : defaultActionText(name, appBgHex);
        const cssVar = `${prefix}-${name}-text`;
        if (color) el.style.setProperty(cssVar, color);
        else el.style.removeProperty(cssVar);
    }
}

/**
 * The empty routine's text colours: on the list frost in Home View, on the
 * frost over the dimmed page in Focus View, and on the dimmed page alone (the
 * Focus View Task panel, which drops its card when the routine is empty).
 */
export const EMPTY_STATE_INK_VARS = Object.freeze(['--empty-state-ink', '--empty-state-ink-focus', '--empty-state-ink-dimmed']);

/** The default page gradient's stops (--theme-bg-gradient, variables.css), for a list colour picked over it. */
const DEFAULT_PAGE_STOPS = Object.freeze(['#4c79ff', '#74c0fc']);
/** The routine card's frost when no list colour is picked (--task-list-panel-bg, variables.css). */
const DEFAULT_LIST_FROST = Object.freeze({ rgb: WHITE_RGB, alpha: 0.15 });
/** Focus View dims the page under the card with black at this alpha (body.focus-mode::after, focus-mode.css). */
const FOCUS_DIM_ALPHA = 0.4;
/** …and thins the card's frost when no list colour is picked (--task-list-panel-bg, focus-mode.css). */
const FOCUS_LIST_FROST_ALPHA = 0.08;
/**
 * Pure black, not DARK_TEXT: over any one colour either white or black reaches
 * 4.58:1 (the worst case is the luminance where the two tie), while white or
 * #111 can both fall to 4.35:1 on a mid-tone, and the page, the list frost and
 * Focus View's dimming make mid-tones common (Golden in Focus View: white
 * 4.3:1, #111 4.4:1).
 */
const BLACK_TEXT = '#000000';

/** A hex or rgb()/rgba() colour as { rgb, alpha }, or null. */
function parseColor(value) {
    const text = String(value || '').trim();
    const rgb = hexToRgb(text);
    if (rgb) return { rgb, alpha: 1 };
    const m = /^rgba?\(([^()]*)\)$/i.exec(text);
    const parts = m ? m[1].split(',').map((v) => Number(v.trim())) : [];
    if ((parts.length !== 3 && parts.length !== 4) || !parts.every(Number.isFinite)) return null;
    return { rgb: parts.slice(0, 3), alpha: parts.length === 4 ? parts[3] : 1 };
}

/** White or black, whichever reads better at its worst over `hexes`. */
function bestInk(hexes) {
    const worst = (text) => Math.min(...hexes.map((c) => contrastRatio(text, c)));
    return worst(LIGHT_TEXT) >= worst(BLACK_TEXT) ? LIGHT_TEXT : BLACK_TEXT;
}

/**
 * Set or clear the empty routine's text colours on `el`.
 *
 * "Your routine is empty" and its lines sit with no card of their own on the
 * routine's list frost, over the page (and in Focus View over the page's black
 * dimming too). The stylesheet's navy (Home) and white (Focus) are measured on
 * the default gradient only. On a preset or a picked colour they read
 * 1.6-4.3:1 (Dec 2026), and a mid-tone defeats any fixed colour, so the
 * surface is modelled here and the text is whichever of white and black reads
 * better on it. With nothing picked the vars are cleared and the stylesheet's
 * colours stand.
 * @param {HTMLElement} el - <html> (Personalization) or <body> (a vocab theme)
 * @param {{page?: (string|null), list?: (string|null)}} [colors] - the page
 *   colour (hex, or a linear gradient of hex stops) and the list's background
 *   as applied (hex, or rgba() with its frost alpha)
 */
export function applyEmptyStateInk(el, { page = null, list = null } = {}) {
    if (!el?.style) return;
    const picked = backgroundStops(page).stops;
    const frost = parseColor(list);
    if (!picked.length && !frost) {
        EMPTY_STATE_INK_VARS.forEach((v) => el.style.removeProperty(v));
        return;
    }
    const pages = (picked.length ? picked : DEFAULT_PAGE_STOPS).map(hexToRgb);
    const { rgb, alpha } = frost || DEFAULT_LIST_FROST;
    const dimmed = pages.map((p) => mixRgb(BLACK_RGB, p, FOCUS_DIM_ALPHA));
    const home = pages.map((p) => rgbToHex(mixRgb(rgb, p, alpha)));
    const focus = dimmed.map((p) => rgbToHex(mixRgb(rgb, p, frost ? alpha : FOCUS_LIST_FROST_ALPHA)));
    el.style.setProperty(EMPTY_STATE_INK_VARS[0], bestInk(home));
    el.style.setProperty(EMPTY_STATE_INK_VARS[1], bestInk(focus));
    el.style.setProperty(EMPTY_STATE_INK_VARS[2], bestInk(dimmed.map(rgbToHex)));
}
