/**
 * _static-pages.cjs: the static pages, and the one invariant they share.
 *
 * Shared by run-layout-overlap-tests.cjs (every page, on every app push) and
 * run-site-tests.cjs (the website's own pages, which is all a site-only push
 * can change). One list, so a page added here is swept by both.
 */

'use strict';

// Static marketing/content pages. These have no app chrome to collide with, so
// the invariant is different and simpler: THE PAGE MUST NOT SCROLL SIDEWAYS.
//
// Added Aug 2026 after minicycleapp.com shipped with 296px of horizontal
// overflow at 1280px and 6-72px between 768 and 900 — for months. The app had
// been swept across 7 viewports this whole time; the marketing page, which is
// the first thing a visitor sees, was covered by nothing.
const STATIC_PAGES = [
    { name: 'product',    path: '/pages/product.html' },
    { name: 'learn-more', path: '/pages/learn_more.html' },
    { name: 'mcyc-format', path: '/pages/mcyc-format.html' },
    // The pages the apps bundle (Nov 2026): the legal pages and the Task Order
    // game. They were written for the website and never swept here.
    { name: 'user-manual', path: '/legal/user-manual.html' },
    { name: 'terms', path: '/legal/terms.html' },
    { name: 'privacy', path: '/legal/privacy.html' },
    { name: 'security', path: '/legal/security.html' },
    { name: 'accessibility', path: '/legal/accessibility.html' },
    { name: 'task-order game', path: '/games/miniCycle-taskOrder.html' }
];

// Width-only matrix: these pages are long documents, so height is irrelevant to
// horizontal overflow. 768 and 900 are here BECAUSE they were the widths that
// broke — three .story-stat cards with min-width:160px stopped fitting the
// content column between them.
const STATIC_WIDTHS = [320, 375, 414, 600, 768, 800, 900, 1024, 1280, 1440];

/**
 * Horizontal overflow, plus the outermost element responsible.
 *
 * Reporting the offender matters: "the page scrolls sideways" sends you hunting,
 * whereas "`.story-stats` reaches 825px in a 753px viewport" is the fix. Elements
 * inside a scroll container (overflow-x auto/scroll/clip/hidden) are excluded —
 * a horizontal carousel legitimately extends past the viewport and is contained.
 */
function measureHorizontalOverflow() {
    const d = document.documentElement;
    const overflowPx = Math.max(0, d.scrollWidth - d.clientWidth);
    if (overflowPx === 0) return { overflowPx: 0, offender: null };

    const contained = (el) => {
        for (let p = el.parentElement; p; p = p.parentElement) {
            const ox = getComputedStyle(p).overflowX;
            if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
        }
        return false;
    };
    const offenders = [...document.querySelectorAll('body *')]
        .filter(el => !contained(el))
        .map(el => ({ el, r: el.getBoundingClientRect() }))
        .filter(x => x.r.width > 0 && x.r.right > d.clientWidth + 1)
        // keep only the OUTERMOST — a child of an offender is not the cause
        .filter((x, _, arr) => !arr.some(y => y.el !== x.el && y.el.contains(x.el)));

    const worst = offenders.sort((a, b) => b.r.right - a.r.right)[0];
    return {
        overflowPx,
        offender: worst
            ? `${worst.el.tagName.toLowerCase()}${worst.el.className && typeof worst.el.className === 'string'
                ? '.' + worst.el.className.trim().split(/\s+/)[0] : ''}`
                + ` reaches ${Math.round(worst.r.right)}px in a ${d.clientWidth}px viewport`
            : 'no un-contained element found (check pseudo-elements or transforms)'
    };
}

module.exports = { STATIC_PAGES, STATIC_WIDTHS, measureHorizontalOverflow };
