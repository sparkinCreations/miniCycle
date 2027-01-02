#!/usr/bin/env node
/**
 * run-site-tests.cjs — the website's own checks (npm run test:site).
 *
 * WHY (Dec 2026): a push that only changes the website (the product page, the
 * other pages under pages/, the blog, the sitemap, robots.txt, header and
 * redirect rules) skips the app suites and deploys after these checks instead.
 * A push that only changes miniCycle Lite skips them too (Jan 2027), and the
 * site job then adds the Lite tests and the service-worker test.
 * See scripts/classify-push.cjs for what counts as site-only, and the `changes`
 * and `site` jobs in .github/workflows/test.yml for how it is used. The same
 * checks also run on every app push, so the site is never deployed unchecked.
 *
 * Each check is here because the thing it guards has already gone wrong once:
 *
 *   Change detector   classify-push.cjs decides what skips the app suites. A
 *                     hole in it publishes untested app code.
 *   Search            four pages had no canonical tag while Netlify served each
 *                     at two addresses, and the three JSON schemas sat in
 *                     Google's "not indexed" report (Search Console, Dec 2026).
 *   Links             a page that points at a file the deploy does not contain.
 *   Pages load        a script error on a page no app test opens.
 *   Click tracking    the product page logged the label a button changed TO,
 *                     so "Show more" was counted as product-show-less (Dec 2026).
 *   Sideways scroll   the product page shipped 296px too wide for months (the
 *                     same sweep test:layout runs; see _static-pages.cjs).
 *   Blog fonts        the blog's font and icons are self-hosted and its policy
 *                     allows no outside host (Dec 2026). The icon font holds
 *                     only the icons the blog uses, so a new fa- class would
 *                     render as an empty box with no error anywhere.
 *
 * Usage:
 *   npm run test:site            # headless, spawns its own server
 *   npm run test:site -- --headed
 */

'use strict';

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { startStaticServer } = require('./_static-server.cjs');
const { STATIC_PAGES, STATIC_WIDTHS, measureHorizontalOverflow } = require('./_static-pages.cjs');
const { classify, isSiteOnlyPath, kindOf, SITE_ONLY_PATHS, LITE_PATHS, UNSHIPPED_PATHS } = require('../../scripts/classify-push.cjs');

const colors = {
    reset: '\x1b[0m', red: '\x1b[31m', green: '\x1b[32m', blue: '\x1b[34m',
    cyan: '\x1b[36m', gray: '\x1b[90m'
};

const PORT = 8075; // dedicated: the other suites use 8074 and 8076 to 8081
const WEB_ROOT = path.join(__dirname, '..', '..');
const HEADED = process.argv.includes('--headed');
const ORIGIN = 'https://minicycle.app';
const TOL = 1; // sub-pixel rounding in getBoundingClientRect

// The pages a site-only push can change and a visitor can reach. The first
// three come from the shared sweep list; the blog is not in that list.
const SITE_PAGES = [
    ...STATIC_PAGES.filter(pg => pg.path.startsWith('/pages/')),
    { name: 'blog', path: '/blog.html' }
];

// Files the published site must carry "noindex" for: fetched by editors and CI,
// never meant to be search results.
// The last two are the old Lite 2.097 kept to look back at: unlisted on purpose,
// so it must stay out of search and out of robots.txt (which would advertise it).
const NOINDEX_ROUTES = ['/schema/*', '/mcyc.schema.json', '/lite/old-version', '/lite/v2.097/*'];

const failures = [];
let passed = 0;
function check(group, name, ok, detail) {
    if (ok) {
        passed++;
        console.log(`   ${colors.green}✅${colors.reset} ${colors.gray}${name}${colors.reset}`);
    } else {
        console.log(`   ${colors.red}❌ ${name} — ${detail}${colors.reset}`);
        failures.push(`${group}: ${name} — ${detail}`);
    }
}
const heading = (text) => console.log(`\n${colors.cyan}▸ ${text}${colors.reset}`);
const read = (rel) => fs.readFileSync(path.join(WEB_ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(WEB_ROOT, rel));

// ── Redirect rules (web/_redirects) ─────────────────────────────────────────
// Only same-site path rules matter here: "/from  /to  status".
function readRedirects() {
    return read('_redirects').split('\n')
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'))
        .map(line => line.split(/\s+/))
        .filter(parts => parts.length >= 2 && parts[0].startsWith('/') && parts[0] !== '/*')
        .map(parts => ({ from: parts[0], to: parts[1], status: parseInt(parts[2], 10) || 301 }));
}

/**
 * The file a site path is served from, or null. Follows the rewrite rules
 * (status 200) the way Netlify does; a redirect (301) is a different address,
 * not this one.
 */
function fileForPath(sitePath, redirects) {
    const clean = sitePath.split('#')[0].split('?')[0];
    const rewrite = redirects.find(rule => rule.from === clean && rule.status === 200);
    const target = rewrite ? rewrite.to : clean;
    const rel = target.replace(/^\/+/, '');
    if (rel && exists(rel) && fs.statSync(path.join(WEB_ROOT, rel)).isFile()) return rel;
    return null;
}

// ── Change detector ─────────────────────────────────────────────────────────
function testChangeDetector() {
    heading('Change detector (scripts/classify-push.cjs)');
    const group = 'change detector';
    // "Site-only" here means: skips the app suites and asks for no Lite checks.
    const siteOnly = (files) => { const v = classify(files); return v.skipApp && !v.lite; };
    const verdict = (files) => { const v = classify(files); return `${v.skipApp ? 'skip' : 'full'}${v.lite ? '+lite' : ''}`; };

    check(group, 'a product page edit is site-only',
        siteOnly(['web/pages/product.html', 'web/pages/product.js']) === true, 'classified as needing the full suite');
    check(group, 'sitemap, robots, headers and redirects are site-only',
        siteOnly(['web/sitemap.xml', 'web/robots.txt', 'web/netlify.toml', 'web/_redirects']) === true,
        'classified as needing the full suite');
    check(group, 'one app file among site files runs the full suite',
        siteOnly(['web/pages/product.html', 'web/modules/core/appState.js']) === false, 'classified site-only');
    check(group, 'the app page runs the full suite',
        siteOnly(['web/miniCycle.html']) === false, 'classified site-only');
    check(group, 'the legal pages run the full suite (the apps bundle them)',
        siteOnly(['web/legal/privacy.html']) === false, 'classified site-only');
    check(group, 'the workflow and this detector run the full suite',
        siteOnly(['.github/workflows/test.yml']) === false && siteOnly(['web/scripts/classify-push.cjs']) === false,
        'classified site-only');
    check(group, 'the site tests themselves run the full suite',
        siteOnly(['web/tests/automated/run-site-tests.cjs']) === false, 'classified site-only');
    check(group, 'nothing changed runs the full suite',
        siteOnly([]) === false, 'an empty change list was classified site-only');
    check(group, 'a name that only starts like a listed file is not on the list',
        isSiteOnlyPath('web/blog.html.bak') === false && isSiteOnlyPath('web/pages-old/x.html') === false
        && isSiteOnlyPath('web/netlify.toml.orig') === false,
        'a look-alike path matched');
    check(group, 'the root netlify.toml (build settings) is not on the list',
        isSiteOnlyPath('netlify.toml') === false, 'matched');

    // Lite pushes (Jan 2027). A Lite push skips the app suites and the site job
    // runs test:lite and test:sw in their place, so "skip" without "+lite" on a
    // Lite file would publish a Lite change nothing tested.
    const liteRelease = ['chrome/lite.zip', 'chrome/lite/miniCycle-lite-scripts.js', 'chrome/lite/miniCycle-lite-styles.css',
        'chrome/lite/miniCycle-lite.html', 'web/docs/PROJECT_STATS.md', 'web/lite/miniCycle-lite-scripts.js',
        'web/lite/miniCycle-lite-styles.css', 'web/lite/miniCycle-lite.html', 'web/manifest-lite.json'];
    check(group, 'a Lite release (the files Lite 2.118 changed) skips the app suites and runs the Lite checks',
        verdict(liteRelease) === 'skip+lite', `classified ${verdict(liteRelease)}`);
    check(group, 'a Lite fix with its test skips the app suites and runs the Lite checks',
        verdict(['web/lite/miniCycle-lite-styles.css', 'web/lite/tests/behavior.cjs']) === 'skip+lite', 'classified otherwise');
    check(group, 'a Chrome Edition change alone (its manifest, its zip) runs the Lite checks',
        verdict(['chrome/lite/manifest.json', 'chrome/lite.zip']) === 'skip+lite', 'classified otherwise');
    check(group, 'a Lite change with a site change (a page and its header rule) runs the Lite checks',
        verdict(['web/lite/old-version.html', 'web/netlify.toml', 'web/_redirects']) === 'skip+lite', 'classified otherwise');
    check(group, 'store pictures and listing text skip the app suites, with no Lite checks',
        verdict(['chrome/promo/minicycle-lite-screenshot-1-routine-1280x800.png', 'chrome/STORE_LISTING.md']) === 'skip',
        'classified otherwise');
    check(group, 'a Lite change that also edits the service worker runs the full suite',
        verdict(['web/lite/miniCycle-lite.html', 'web/service-worker.js']) === 'full', 'the app suites were skipped');
    check(group, 'a Lite change with any app file runs the full suite',
        verdict(['web/lite/miniCycle-lite-scripts.js', 'web/modules/utils/liteVersion.js']) === 'full'
        && verdict(['chrome/lite/manifest.json', 'web/version.js']) === 'full', 'the app suites were skipped');
    check(group, 'the full app\'s extension and the shared assets are not Lite',
        kindOf('chrome/full/manifest.json') === 'app' && kindOf('chrome/full-2.763.zip') === 'app'
        && kindOf('web/assets/images/logo/logo.png') === 'app' && kindOf('web/manifest.json') === 'app', 'matched a Lite or unshipped path');
    check(group, 'a name that only starts like a Lite path is not on the list',
        kindOf('chrome/lite 2.zip') === 'app' && kindOf('chrome/lite.zip.bak') === 'app' && kindOf('web/lite-old/x.html') === 'app'
        && kindOf('web/manifest-lite.json.bak') === 'app' && kindOf('web/docs/PROJECT_STATS.md.orig') === 'app'
        && kindOf('chrome/STORE_LISTING.md.bak') === 'app' && kindOf('chrome/promotion/x.png') === 'app', 'a look-alike path matched');
    check(group, 'no path is on two lists',
        SITE_ONLY_PATHS.concat(LITE_PATHS, UNSHIPPED_PATHS).every((entry, i, all) => all.indexOf(entry) === i), 'a path is listed twice');

    const missing = SITE_ONLY_PATHS.concat(LITE_PATHS, UNSHIPPED_PATHS).filter(entry => !fs.existsSync(path.join(WEB_ROOT, '..', entry)));
    check(group, 'every listed path exists in the repo', missing.length === 0, `not found: ${missing.join(', ')}`);

    // The workflow reads the two outputs by name. A name that drifts leaves the
    // condition comparing an empty string, which quietly means "full suite" for
    // skip_app and "no Lite checks" for lite.
    const workflow = fs.readFileSync(path.join(WEB_ROOT, '..', '.github', 'workflows', 'test.yml'), 'utf8');
    const script = fs.readFileSync(path.join(WEB_ROOT, 'scripts', 'classify-push.cjs'), 'utf8');
    const read = (workflow.match(/needs\.changes\.outputs\.([a-z_]+)/g) || []).map(m => m.split('.').pop());
    const unknown = read.filter((name, i) => read.indexOf(name) === i).filter(name => script.indexOf(`${name}=\${`) === -1);
    check(group, 'every output the workflow reads is one the detector writes',
        read.indexOf('skip_app') !== -1 && read.indexOf('lite') !== -1 && unknown.length === 0,
        `read: ${read.join(', ')}; not written: ${unknown.join(', ')}`);
    check(group, 'the workflow runs the Lite tests and the service-worker test on a Lite push',
        /if: needs\.changes\.outputs\.lite == 'true'\s+working-directory: \.\/web\s+run: npm run test:lite -- --no-visual/.test(workflow)
        && /if: needs\.changes\.outputs\.lite == 'true'\s+working-directory: \.\/web\s+run: npm run test:sw/.test(workflow),
        'a Lite step is missing from the site job, or not tied to the lite output');
}

// ── Search: sitemap, canonical tags, robots, noindex ────────────────────────
function canonicalOf(html) {
    const tag = (html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*>/i) || [])[0];
    return tag ? ((tag.match(/\bhref=["']([^"']+)["']/i) || [])[1] || null) : null;
}

function testSearch() {
    heading('Search: sitemap, canonical tags, robots.txt');
    const group = 'search';
    const redirects = readRedirects();
    const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
    check(group, 'the sitemap lists pages', locs.length > 0, 'no <loc> entries found');

    const robots = read('robots.txt');
    const disallowed = [...robots.matchAll(/^Disallow:\s*(\S+)/gm)].map(m => m[1]);
    check(group, 'robots.txt names the sitemap',
        robots.includes(`Sitemap: ${ORIGIN}/sitemap.xml`), `no "Sitemap: ${ORIGIN}/sitemap.xml" line`);

    for (const loc of locs) {
        if (!loc.startsWith(`${ORIGIN}/`)) {
            check(group, `${loc} is on ${ORIGIN}`, false, 'a sitemap may only list this site');
            continue;
        }
        const sitePath = loc.slice(ORIGIN.length);
        const file = fileForPath(sitePath, redirects);
        check(group, `${sitePath} is a page the site serves`, !!file, 'no file and no rewrite rule for it');
        if (!file) continue;
        const canonical = canonicalOf(read(file));
        check(group, `${sitePath} names itself as the address to index`, canonical === loc,
            canonical ? `${file} says ${canonical}` : `${file} has no <link rel="canonical">`);
        const blocker = disallowed.find(rule => sitePath.startsWith(rule));
        check(group, `${sitePath} is open to crawlers`, !blocker, `robots.txt has "Disallow: ${blocker}"`);
    }

    // Every public page with a canonical tag must point at a sitemap entry: a
    // tag naming an address the sitemap does not list sends Google two answers.
    for (const pageDef of SITE_PAGES) {
        const canonical = canonicalOf(read(pageDef.path.slice(1)));
        if (!canonical) continue; // pages left out of the sitemap need not name one
        check(group, `${pageDef.path}: its canonical address is in the sitemap`, locs.includes(canonical),
            `${canonical} is not a <loc> in sitemap.xml`);
    }

    // The JSON schemas: "noindex" on the response, and not blocked in robots.txt
    // (a blocked URL is never fetched, so the header would never be seen).
    const toml = read('netlify.toml');
    for (const route of NOINDEX_ROUTES) {
        const block = toml.split('[[headers]]').find(part => new RegExp(`^\\s*for\\s*=\\s*"${route.replace(/[.*]/g, '\\$&')}"`, 'm').test(part));
        check(group, `${route} is served with X-Robots-Tag: noindex`,
            !!block && /^\s*X-Robots-Tag\s*=\s*"[^"]*noindex[^"]*"/m.test(block),
            block ? 'the header rule has no X-Robots-Tag = "noindex"' : 'no [[headers]] rule for it in netlify.toml');
        const prefix = route.replace(/\*$/, '');
        const blocker = disallowed.find(rule => prefix.startsWith(rule));
        check(group, `${route} is not blocked in robots.txt`, !blocker, `"Disallow: ${blocker}" hides the noindex header`);
    }
}

// ── Links: every local href/src points at something the site serves ─────────
function testLinks() {
    heading('Links: local files the pages point at');
    const group = 'links';
    const redirects = readRedirects();
    const redirectSources = new Set(redirects.map(rule => rule.from));

    for (const pageDef of SITE_PAGES) {
        const html = read(pageDef.path.slice(1)).replace(/<!--[\s\S]*?-->/g, '');
        const refs = [...html.matchAll(/<(?:a|link|script|img|source|video|iframe)\b[^>]*?\s(?:href|src|poster)=["']([^"']+)["']/gi)]
            .map(m => m[1].trim());
        const broken = [];
        let checked = 0;
        for (const ref of new Set(refs)) {
            if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) continue; // another site, mailto:, data:, same-page anchor
            const resolved = new URL(ref, `${ORIGIN}${pageDef.path}`);
            if (resolved.origin !== ORIGIN) continue;
            checked++;
            const sitePath = decodeURIComponent(resolved.pathname);
            if (redirectSources.has(sitePath)) continue;            // a rewrite or redirect answers it
            if (fileForPath(sitePath, redirects)) continue;
            if (sitePath.endsWith('/') && fileForPath(`${sitePath}index.html`, redirects)) continue;
            broken.push(ref);
        }
        check(group, `${pageDef.path}: ${checked} local link(s) resolve`, broken.length === 0,
            `nothing is served at ${broken.join(', ')}`);
    }
}

// ── Blog fonts and icons ────────────────────────────────────────────────────
// Every file that writes blog markup: the index, the posts, the post template,
// the generator and the two scripts that set icon classes.
function blogSources() {
    const posts = fs.readdirSync(path.join(WEB_ROOT, 'blog/posts'))
        .filter(name => name.endsWith('.html')).map(name => `blog/posts/${name}`);
    return ['blog.html', ...posts, 'blog/docs/post_template.html',
        'blog/scripts/build.mjs', 'blog/scripts/index.js', 'blog/scripts/prefs.js'];
}
const BLOG_PAGES = (sources) => sources.filter(rel => rel.endsWith('.html') || rel.endsWith('build.mjs'));
const FA_STYLES = new Set(['fa-regular', 'fa-solid']);

/** Each `fa-style fa-name` pair the blog writes, as "style name". */
function blogIconPairs(sources) {
    const pairs = new Set();
    for (const rel of sources) {
        for (const m of read(rel).matchAll(/\b(fa-regular|fa-solid|fa-brands|fa)\s+(fa-[a-z0-9-]+)/g)) {
            pairs.add(`${m[1]} ${m[2]}`);
        }
    }
    return [...pairs];
}

function testBlogFonts() {
    heading('Blog: fonts and icons are served from this site');
    const group = 'blog fonts';
    const sources = blogSources();
    const css = read('blog/styles/fonts.css');

    for (const rel of BLOG_PAGES(sources)) {
        const html = read(rel).replace(/<!--[\s\S]*?-->/g, '');
        const outside = [...html.matchAll(/<link\b[^>]*\bhref=["'](https?:)?\/\/[^"']+["'][^>]*>/gi)]
            .map(m => m[0]).filter(tag => /\brel=["']stylesheet["']/i.test(tag));
        check(group, `${rel}: no outside stylesheet`, outside.length === 0, outside.join(' '));
        check(group, `${rel}: links fonts.css`, /href=["'][^"']*styles\/fonts\.css["']|\$\{FONTS_PATH\}/.test(html),
            'the page would render in a fallback font with blank icons');
    }

    const defined = new Set([...css.matchAll(/\.(fa-[a-z0-9-]+)::?before\s*\{/g)].map(m => m[1]));
    const pairs = blogIconPairs(sources);
    const undefinedIcons = pairs.filter(pair => {
        const [style, name] = pair.split(' ');
        return !FA_STYLES.has(style) || !defined.has(name);
    });
    check(group, `${pairs.length} icon(s) the blog uses are all in styles/fonts.css`, undefinedIcons.length === 0,
        `not in the self-hosted set: ${undefinedIcons.join(', ')} — see web/blog/README.md, "Fonts and icons"`);

    // One [[headers]] block at a time: a route without its own policy (such as
    // /blog/docs/*) takes the site-wide one, which names no font or style host.
    const blocks = read('netlify.toml').split('[[headers]]');
    const policies = blocks
        .map(block => [(block.match(/for = "(\/blog[^"]*)"/) || [])[1], (block.match(/Content-Security-Policy = "([^"]+)"/) || [])[1]])
        .filter(([route, policy]) => route && policy);
    check(group, 'the blog routes have their own security policy', policies.length >= 3,
        `found ${policies.length}; expected /blog, /blog.html and /blog/posts/*`);
    for (const [route, policy] of policies) {
        const hosts = policy.match(/https?:\/\/[^\s;]+/g) || [];
        check(group, `${route}: the security policy names no outside host`, hosts.length === 0, hosts.join(', '));
    }
}

/**
 * Each icon the blog uses must be a glyph in the subset font, not the empty
 * box a missing one falls back to. A canvas draws the code point in the icon
 * font and in a family that does not exist: the same pixels mean the font did
 * not have it.
 */
async function testBlogIconGlyphs(context, baseURL) {
    heading('Blog: every icon is drawn from the self-hosted icon font');
    const group = 'blog icons';
    const pairs = blogIconPairs(blogSources());
    const page = await context.newPage();
    await page.goto(`${baseURL}/blog.html`, { waitUntil: 'load', timeout: 20000 });
    const results = await page.evaluate(async (pairList) => {
        const out = [];
        for (const pair of pairList) {
            const [style, name] = pair.split(' ');
            const el = document.createElement('i');
            el.className = `${style} ${name}`;
            document.body.appendChild(el);
            const cs = getComputedStyle(el);
            const before = getComputedStyle(el, '::before').content;
            const ch = (before.match(/^"(.*)"$/) || [])[1] || '';
            const weight = cs.fontWeight;
            const family = cs.fontFamily;
            await document.fonts.load(`${weight} 40px ${family}`, ch);
            const draw = (fam) => {
                const c = document.createElement('canvas');
                c.width = 60; c.height = 60;
                const g = c.getContext('2d');
                g.font = `${weight} 40px ${fam}`;
                g.fillText(ch, 5, 45);
                return Array.from(g.getImageData(0, 0, 60, 60).data).join(',');
            };
            const inked = draw(family);
            out.push({ pair, ch: ch ? ch.codePointAt(0).toString(16) : '', drawn: !!ch && inked !== draw('"no-such-font-xyz"') });
            el.remove();
        }
        return out;
    }, pairs);
    for (const r of results) {
        check(group, `${r.pair} (U+${r.ch.toUpperCase() || '?'}) is in the font`, r.drawn,
            'renders as an empty box — rebuild the subset with this code point (web/blog/README.md)');
    }
    await page.close();
}

// ── Browser checks ──────────────────────────────────────────────────────────
function slug(text) {
    return String(text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function testPagesLoad(context, baseURL) {
    heading('Pages load without errors');
    const group = 'pages load';
    for (const pageDef of SITE_PAGES) {
        const page = await context.newPage();
        const problems = [];
        page.on('pageerror', (err) => problems.push(`script error: ${err.message}`));
        page.on('response', (res) => {
            if (res.url().startsWith(baseURL) && res.status() >= 400) {
                problems.push(`${res.status()} for ${res.url().slice(baseURL.length)}`);
            }
        });
        await page.goto(`${baseURL}${pageDef.path}`, { waitUntil: 'load', timeout: 20000 });
        await page.waitForTimeout(400); // deferred scripts and their first fetches
        const title = await page.title();
        check(group, `${pageDef.path} loads clean`, problems.length === 0, problems.join('; '));
        check(group, `${pageDef.path} has a title`, title.trim().length > 0, 'empty <title>');
        await page.close();
    }
}

async function testClickTracking(context, baseURL, sent) {
    heading('Product page: a click is logged under the label the visitor saw');
    const group = 'click tracking';
    const page = await context.newPage();
    await page.goto(`${baseURL}/pages/product.html`, { waitUntil: 'load', timeout: 20000 });

    // Click a button twice (open, then close) and compare what was logged with
    // what the button read at the moment of each click.
    const pressTwice = async (selector, what) => {
        const button = page.locator(selector).first();
        const found = await button.count() > 0;
        check(group, `${what} is on the page`, found, `no element matches ${selector}`);
        if (!found) return;
        await button.scrollIntoViewIfNeeded();
        for (let i = 0; i < 2; i++) {
            const shown = (await button.textContent()).trim();
            sent.length = 0;
            await button.click();
            await page.waitForTimeout(150);
            const expected = `product-${slug(shown)}`;
            const logged = sent.filter(entry => entry.type === 'click').map(entry => entry.event);
            check(group, `"${shown}" is logged as ${expected}`, logged.length === 1 && logged[0] === expected,
                logged.length ? `logged ${logged.join(', ')}` : 'nothing was logged');
        }
    };

    await pressTwice('#timelineMoreBtn', 'the timeline\'s Show more button');
    await pressTwice('#changelogToggleBtn', 'the changelog button');
    // The changelog loads CHANGELOG.md, then draws its own Show older button.
    await page.locator('#changelogToggleBtn').click();
    await page.locator('.show-more-btn').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    await pressTwice('.show-more-btn', 'the changelog\'s Show older versions button');

    // A link with an explicit name keeps that name, whatever its text says.
    sent.length = 0;
    await page.evaluate(() => {
        document.addEventListener('click', (event) => {
            if (event.target.closest && event.target.closest('a')) event.preventDefault();
        }, true);
        document.querySelector('a[data-track="app-launch"]').click();
    });
    await page.waitForTimeout(150);
    const launch = sent.filter(entry => entry.type === 'click').map(entry => entry.event);
    check(group, 'the Try Now link is logged as product-app-launch',
        launch.length === 1 && launch[0] === 'product-app-launch', launch.length ? `logged ${launch.join(', ')}` : 'nothing was logged');
    await page.close();
}

async function testSidewaysScroll(context, baseURL) {
    heading('No sideways scroll at any width');
    const group = 'sideways scroll';
    const page = await context.newPage();
    for (const pageDef of SITE_PAGES) {
        await page.goto(`${baseURL}${pageDef.path}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
        const wide = [];
        for (const width of STATIC_WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForTimeout(350); // media queries and reveal animations
            const { overflowPx, offender } = await page.evaluate(measureHorizontalOverflow);
            if (overflowPx > TOL) wide.push(`${overflowPx}px at ${width}px wide (${offender})`);
        }
        check(group, `${pageDef.path} fits at ${STATIC_WIDTHS.length} widths`, wide.length === 0, wide.join('; '));
    }
    await page.close();
}

async function run() {
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);
    console.log(`${colors.blue}🌐 miniCycle Site Tests${colors.reset}`);
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);

    // Static checks first: no browser, and they name the file to fix.
    testChangeDetector();
    testSearch();
    testLinks();
    testBlogFonts();

    let srv;
    try {
        srv = await startStaticServer(WEB_ROOT, PORT);
    } catch (e) {
        console.error(`${colors.red}❌ Could not start test server: ${e.message}${colors.reset}`);
        process.exit(1);
    }
    const baseURL = srv.url;
    console.log(`\n${colors.gray}   server on ${baseURL} (web/)${colors.reset}`);

    const browser = await chromium.launch({ headless: !HEADED });
    const context = await browser.newContext();
    // The tracking endpoint is a Netlify function: there is none here, and the
    // click-tracking check needs to read what the page tried to send.
    const sent = [];
    await context.route('**/.netlify/functions/**', async (route) => {
        try {
            const body = route.request().postDataJSON();
            if (body) sent.push(body);
        } catch (e) { /* a GET, or a body that is not JSON: nothing to record */ }
        await route.fulfill({ status: 204, body: '' });
    });

    try {
        await testPagesLoad(context, baseURL);
        await testBlogIconGlyphs(context, baseURL);
        await testClickTracking(context, baseURL, sent);
        await testSidewaysScroll(context, baseURL);
    } catch (e) {
        console.error(`\n${colors.red}❌ Test run errored: ${e.message}${colors.reset}`);
        failures.push(`run error: ${e.message}`);
    } finally {
        await context.close();
        await browser.close();
        await srv.close();
    }

    console.log(`\n${colors.blue}${'='.repeat(64)}${colors.reset}`);
    if (failures.length === 0) {
        console.log(`${colors.green}🎉 All ${passed} site checks pass across ${SITE_PAGES.length} pages.${colors.reset}`);
        console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}\n`);
        process.exit(0);
    } else {
        console.log(`${colors.red}⚠️  ${failures.length} site check(s) failed:${colors.reset}`);
        failures.forEach(f => console.log(`   ${colors.red}• ${f}${colors.reset}`));
        console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}\n`);
        process.exit(1);
    }
}

process.on('unhandledRejection', (e) => {
    console.error(`${colors.red}❌ Unhandled: ${e.message}${colors.reset}`);
    process.exit(1);
});

run();
