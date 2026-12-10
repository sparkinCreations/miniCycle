/**
 * Contrast measurement for the Lite test suite (web/lite/tests/).
 *
 * measureContrast(page) checks what is on screen right now and returns the
 * items below their WCAG minimum:
 *   - text: 4.5:1 (3:1 when large: 24px, or 18.66px bold)
 *   - single glyphs used as icons (× ⋯ +): 3:1
 *   - outlines that carry meaning (unchecked checkbox, text inputs, locked
 *     badges): 3:1 against what is just outside them
 *
 * It measures REAL PIXELS, not declared colours. Half of Lite's text sits on
 * translucent layers over the page blue, so the colour in the stylesheet says
 * little about what is behind the letters. The method (the same one the full
 * app's contrast gate uses for its branded screens):
 *   1. record every visible text run: rect, colour, and the opacity of every
 *      ancestor multiplied together;
 *   2. make all text transparent and screenshot: that is the true backdrop;
 *   3. take the dominant colour behind each run, composite the text colour
 *      over it at its opacity, apply the WCAG formula.
 *
 * Not measured: emoji (they ignore `color`), text clipped by a scrolling
 * ancestor, and anything covered by something else at its centre.
 *
 * Added Dec 2026 with the contrast fixes in miniCycle-lite-polish.css (the
 * "Contrast" section at its end), after an audit found 70+ items below minimum.
 */

const HIDE_TEXT = [
    '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important;',
    '  text-shadow: none !important; text-decoration-color: transparent !important; caret-color: transparent !important; }',
    '::placeholder { color: transparent !important; }',
    '::-webkit-input-placeholder { color: transparent !important; }',
].join('\n');

/** Outlines that must be visible against their surroundings (3:1). */
const OUTLINES = [
    ['.task:not(.task-complete) input[type="checkbox"]', 'unchecked task circle'],
    ['#add-task-modal #modalTaskInput', 'Add Tasks input'],
    ['#edit-task-dialog #editTaskInput', 'Edit Task input'],
    ['#feedback-text', 'feedback text box'],
    ['#feedback-email', 'feedback email field'],
    ['.badge.locked', 'locked badge'],
];

function luminance(rgb) {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}

function ratio(a, b) {
    const x = luminance(a);
    const y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Runs in the page: every visible text run, pseudo-element label and placeholder. */
function collectText() {
    const out = [];
    const opacityOf = (el) => {
        let op = 1;
        for (let n = el; n && n.nodeType === 1; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity);
        return op;
    };
    const rendered = (el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
        for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
            const cs = getComputedStyle(n);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
        }
        return true;
    };
    // Is at least 90% of r inside every ancestor that clips? (Fixed boxes escape all
    // ancestors; absolute ones are clipped only by positioned ancestors.)
    const unclipped = (el, r) => {
        let L = r.left, T = Math.max(r.top, 0), R = r.right, B = Math.min(r.bottom, innerHeight);
        let pos = getComputedStyle(el).position;
        for (let cur = el; cur && pos !== 'fixed';) {
            const n = cur.parentElement;
            if (!n || n === document.documentElement) break;
            const cs = getComputedStyle(n);
            const skips = pos === 'absolute' && cs.position === 'static';
            const clips = cs.overflow !== 'visible' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
            if (clips && !skips) {
                const q = n.getBoundingClientRect();
                L = Math.max(L, q.left); T = Math.max(T, q.top); R = Math.min(R, q.right); B = Math.min(B, q.bottom);
            }
            if (!skips) pos = cs.position;
            cur = n;
        }
        return Math.max(0, R - L) * Math.max(0, B - T) >= 0.9 * r.width * r.height;
    };
    const onTop = (el, r) => {
        const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
        const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const t = document.elementFromPoint(x, y);
        return !t || t === el || el.contains(t) || t.contains(el);
    };
    const nameOf = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase()
        + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''));

    const all = document.body.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
        const el = all[i];
        if (/^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(el.tagName)) continue;
        const cs = getComputedStyle(el);

        // The element's own text nodes.
        const range = document.createRange();
        let text = '';
        let started = false;
        for (let k = 0; k < el.childNodes.length; k++) {
            const c = el.childNodes[k];
            if (c.nodeType !== 3 || !c.textContent.trim()) continue;
            text += c.textContent.trim() + ' ';
            if (!started) { range.setStart(c, 0); started = true; }
            range.setEnd(c, c.textContent.length);
        }
        if (started && rendered(el)) {
            const r = range.getBoundingClientRect();
            const srOnly = parseFloat(cs.width) <= 1 && cs.overflow === 'hidden';
            if (r.width > 1 && r.height > 1 && !srOnly && unclipped(el, r) && onTop(el, r)) {
                out.push({ name: nameOf(el), text: text.trim().slice(0, 40), color: cs.color, opacity: opacityOf(el),
                    px: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || 400, rect: [r.left, r.top, r.width, r.height] });
            }
        }

        // Labels drawn by ::before / ::after (the Tasks | Stats pill).
        ['::before', '::after'].forEach((pseudo) => {
            const ps = getComputedStyle(el, pseudo);
            if (!ps.content || ps.content === 'none' || ps.content === 'normal' || !/[A-Za-z]{3,}/.test(ps.content)) return;
            if (!rendered(el)) return;
            const r = el.getBoundingClientRect();
            if (!onTop(el, r)) return;
            out.push({ name: nameOf(el) + pseudo, text: ps.content.replace(/"/g, ''), color: ps.color,
                opacity: opacityOf(el) * parseFloat(ps.opacity || 1), px: parseFloat(ps.fontSize),
                weight: parseInt(ps.fontWeight, 10) || 400, rect: [r.left + 4, r.top + 3, r.width - 8, r.height - 6] });
        });

        // Placeholders.
        if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.placeholder && !el.value && el.type !== 'hidden' && rendered(el)) {
            const ps = getComputedStyle(el, '::placeholder');
            const r = el.getBoundingClientRect();
            const pad = parseFloat(cs.paddingLeft) || 8;
            const top = el.tagName === 'TEXTAREA' ? r.top + (parseFloat(cs.paddingTop) || 8) + 2 : r.top + r.height / 2 - 7;
            out.push({ name: nameOf(el) + '::placeholder', text: el.placeholder, color: ps.color,
                opacity: opacityOf(el) * parseFloat(ps.opacity || 1), px: parseFloat(ps.fontSize), weight: 400,
                rect: [r.left + pad, top, Math.min(90, r.width - 2 * pad), 14] });
        }
    }
    return out;
}

/** Runs in the page: the first on-screen, uncovered match of each outline selector. */
function collectOutlines(list) {
    const out = [];
    list.forEach((entry) => {
        const el = document.querySelector(entry[0]);
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.width < 3 || r.left < 0 || r.right > innerWidth || r.top < 6 || r.bottom > innerHeight) return;
        const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (t !== el && !el.contains(t)) return;
        out.push({ name: entry[1], rect: [r.left, r.top, r.width, r.height] });
    });
    return out;
}

/** Runs in the page: read colours out of the two screenshots. */
async function sample(input) {
    const load = async (b64) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return { ctx, k: img.width / innerWidth, w: img.width, h: img.height };
    };
    const bare = await load(input.bare);
    const full = await load(input.full);

    // Dominant colours in a rect (anything covering 8%+), most common first.
    const dominant = (shot, r) => {
        const x = Math.max(0, Math.floor(r[0] * shot.k));
        const y = Math.max(0, Math.floor(r[1] * shot.k));
        const w = Math.max(1, Math.min(shot.w - x, Math.ceil(r[2] * shot.k)));
        const h = Math.max(1, Math.min(shot.h - y, Math.ceil(r[3] * shot.k)));
        const d = shot.ctx.getImageData(x, y, w, h).data;
        const counts = {};
        for (let i = 0; i < d.length; i += 4) {
            const key = (d[i] >> 1 << 1) + ',' + (d[i + 1] >> 1 << 1) + ',' + (d[i + 2] >> 1 << 1);
            counts[key] = (counts[key] || 0) + 1;
        }
        const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
        return sorted.slice(0, 8).filter((key, i) => i === 0 || counts[key] >= w * h * 0.08)
            .map((key) => key.split(',').map(Number));
    };
    // A one-pixel column across the top edge of r, from outside to inside.
    const column = (shot, r) => {
        const x = Math.max(0, Math.min(shot.w - 1, Math.round((r[0] + r[2] / 2) * shot.k)));
        const out = [];
        for (let y = Math.round((r[1] - 5) * shot.k); y <= Math.round((r[1] + 6) * shot.k); y++) {
            if (y < 0 || y >= shot.h) continue;
            const d = shot.ctx.getImageData(x, y, 1, 1).data;
            out.push([d[0], d[1], d[2]]);
        }
        return out;
    };
    return {
        text: input.text.map((t) => Object.assign({}, t, { backdrops: dominant(bare, t.rect) })),
        outlines: input.outlines.map((o) => Object.assign({}, o, { column: column(full, o.rect) })),
    };
}

/**
 * Measure the page as it stands.
 * @returns {Promise<{measured:number, failures:string[]}>}
 */
async function measureContrast(page, label) {
    const text = await page.evaluate(collectText);
    const outlines = await page.evaluate(collectOutlines, OUTLINES);
    const full = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    const style = await page.addStyleTag({ content: HIDE_TEXT });
    const bare = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    await style.evaluate((node) => node.parentNode.removeChild(node));
    const data = await page.evaluate(sample, { text, outlines, bare: bare.toString('base64'), full: full.toString('base64') });

    const failures = [];
    let measured = 0;
    data.text.forEach((t) => {
        const m = t.color.match(/rgba?\(([^)]+)\)/);
        if (!m) return;
        const parts = m[1].split(/[, /]+/).map(Number);
        const alpha = (parts.length > 3 ? parts[3] : 1) * t.opacity;
        const isIcon = /^[×✕✖⋯+←→↑↓]$/.test(t.text);
        if (!isIcon && /^[^\x00-\x7F]+$/.test(t.text)) return; // emoji only
        const backdrop = t.backdrops[0];
        const ink = parts.slice(0, 3).map((v, i) => Math.round(v * alpha + backdrop[i] * (1 - alpha)));
        const large = t.px >= 24 || (t.px >= 18.66 && t.weight >= 700);
        const need = (large || isIcon) ? 3 : 4.5;
        const got = ratio(ink, backdrop);
        measured++;
        if (got < need) {
            failures.push(`${label}: ${t.name} "${t.text}" is ${got.toFixed(2)}:1, needs ${need}:1 `
                + `(rgb(${ink.join(',')}) on rgb(${backdrop.join(',')}), ${t.px}px/${t.weight})`);
        }
    });
    data.outlines.forEach((o) => {
        const outside = o.column[0];
        let best = 1;
        o.column.forEach((p) => { best = Math.max(best, ratio(p, outside)); });
        measured++;
        if (best < 3) failures.push(`${label}: outline of ${o.name} is ${best.toFixed(2)}:1 against rgb(${outside.join(',')}), needs 3:1`);
    });
    return { measured, failures };
}

module.exports = { measureContrast };
