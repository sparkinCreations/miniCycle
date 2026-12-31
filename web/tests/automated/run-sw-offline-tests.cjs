/**
 * Service-Worker Offline-Boot Tests
 * =============================================================================
 * Guards the highest-risk change to the highest-risk file: the SW now serves
 * un-versioned app modules NETWORK-FIRST (so app code is fresh, not
 * stale-while-revalidate), protected by the _appCodeNetworkDown circuit breaker.
 * The thing that must NOT regress is offline boot. This test uses the REAL
 * service worker (unlike the layout test, which disables it) and verifies:
 *
 *   1. online, SW-controlled boot still works
 *   2. honest-offline boot (navigator.onLine === false) still boots from cache,
 *      quickly (the offline fast-path serves cache with no network attempt)
 *   3. "navigator.onLine lies" boot — online flag but the network hangs —
 *      still boots within budget, i.e. the circuit breaker bounds the cost to
 *      ~one timeout instead of one-per-module (the documented death spiral)
 *
 * Usage:  npm run test:sw      (spawns its own server; exits non-zero on failure)
 */

const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { startStaticServer } = require('./_static-server.cjs');
const { instrumentBrowser } = require('./_di-warnings.cjs');

const colors = {
    reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m',
    yellow: '\x1b[33m', blue: '\x1b[34m', cyan: '\x1b[36m', gray: '\x1b[90m'
};
const PORT = 8078;
const WEB_ROOT = path.join(__dirname, '..', '..');

// Modules that are intentionally NOT precached — genuinely lazy / dev-only, never
// on the boot path, so they can't break offline boot. Everything else under
// modules/ must be in the SW precache (see assertPrecacheCoversModules).
const PRECACHE_EXEMPT = [
    /^modules\/testing\//,                            // dev testing modal (lazy)
];

// Deterministic drift guard. A boot-graph module missing from the SW precache
// works until iOS evicts the dynamic cache, then offline boot dies with
// "Importing binding name '…' is not found" (the goToLiteVersion failure). The
// runtime offline test can't reliably reproduce that eviction, so this static
// check is the real guard: every module file must be precached or exempt.
function assertPrecacheCoversModules() {
    const sw = fs.readFileSync(path.join(WEB_ROOT, 'service-worker.js'), 'utf8');
    const precached = new Set((sw.match(/\.\/modules\/[^'"]+\.js/g) || []).map(s => s.replace(/^\.\//, '')));
    const all = [];
    (function walk(dir) {
        for (const e of fs.readdirSync(path.join(WEB_ROOT, dir), { withFileTypes: true })) {
            const rel = `${dir}/${e.name}`;
            if (e.isDirectory()) { if (!rel.includes('/archive')) walk(rel); }
            else if (e.name.endsWith('.js')) all.push(rel);
        }
    })('modules');
    return all.filter(f => !precached.has(f) && !PRECACHE_EXEMPT.some(re => re.test(f)));
}

// Same guard for CSS: every stylesheet main.css @imports must be in the SW's
// CSS_FILES precache, or it vanishes offline once the dynamic cache is evicted →
// the @import resolves to an empty stub → flash of unstyled content.
function assertPrecacheCoversCss() {
    const css = fs.readFileSync(path.join(WEB_ROOT, 'styles', 'main.css'), 'utf8');
    const imported = (css.match(/@import\s+url\(['"]\.\/[^'")?]+\.css/g) || [])
        .map(s => 'styles/' + s.replace(/^@import\s+url\(['"]\.\//, ''));
    const sw = fs.readFileSync(path.join(WEB_ROOT, 'service-worker.js'), 'utf8');
    const precached = new Set((sw.match(/\.\/styles\/[^'"?]+\.css/g) || []).map(s => s.replace(/^\.\//, '')));
    return imported.filter(f => !precached.has(f));
}

// Same guard for Lite. It is the page the worker serves when the full app cannot
// boot offline (the emergency shell), so a user can land on it without ever
// having loaded it online: whatever its HTML loads must be precached, not left
// to the runtime cache. Dec 2026: its second stylesheet of the time (every
// contrast fix) and the header wordmark were not.
function assertPrecacheCoversLite() {
    const html = fs.readFileSync(path.join(WEB_ROOT, 'lite', 'miniCycle-lite.html'), 'utf8');
    const sw = fs.readFileSync(path.join(WEB_ROOT, 'service-worker.js'), 'utf8');
    const precached = new Set((sw.match(/'\.\/[^'?]+/g) || []).map(s => s.slice(3)));
    const refs = new Set();
    const tag = /<(?:link|script|img)\b[^>]*?\b(?:href|src)="([^"]+)"/g;
    let m;
    while ((m = tag.exec(html))) {
        if (/^(?:[a-z]+:)?\/\//i.test(m[1])) continue;                 // another origin
        const rel = path.posix.normalize('lite/' + m[1].split(/[?#]/)[0]);
        if (rel !== 'service-worker.js') refs.add(rel);
    }
    return [...refs].filter(f => !precached.has(f));
}

// Reload and wait for the app to report booted; returns { ok, ms }.
// The page's recent console lines, for the diagnostics a failure prints.
const consoleTail = new WeakMap();
function watchConsole(page) {
    if (consoleTail.has(page)) return;
    const lines = [];
    consoleTail.set(page, lines);
    const push = (l) => { lines.push(`${new Date().toISOString().slice(17, 23)} ${l}`); if (lines.length > 60) lines.shift(); };
    page.on('console', (m) => push(`${m.type()}: ${m.text().slice(0, 200)}`));
    page.on('pageerror', (e) => push(`pageerror: ${e.message.slice(0, 200)}`));
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) push(`navigated: ${f.url()}`); });
}

// When a boot or an update check times out, say what the page and its workers
// were doing: the URL, every service worker in the context, and the page's last
// console lines. CI is where these show up and it cannot be stepped through.
function dumpDiagnostics(page) {
    try {
        console.log(`${colors.gray}      ↳ url: ${page.url()}${colors.reset}`);
        for (const w of page.context().serviceWorkers()) console.log(`${colors.gray}      ↳ worker: ${w.url()}${colors.reset}`);
        for (const l of (consoleTail.get(page) || []).slice(-30)) console.log(`${colors.gray}      ↳ ${l}${colors.reset}`);
    } catch (e) {
        console.log(`${colors.gray}      ↳ (diagnostics unavailable: ${e.message})${colors.reset}`);
    }
}

async function reloadAndBoot(page, timeoutMs) {
    watchConsole(page);
    const start = Date.now();
    try {
        await page.reload({ waitUntil: 'domcontentloaded', timeout: timeoutMs });
        await page.waitForFunction(
            () => document.documentElement.dataset.appLoaded === 'true',
            { timeout: timeoutMs }
        );
        return { ok: true, ms: Date.now() - start };
    } catch (e) {
        dumpDiagnostics(page);
        return { ok: false, ms: Date.now() - start, err: e.message };
    }
}

async function run() {
    // Watchdog: a navigation that hangs (the 2.621 offline-reopen bug) left later
    // calls without their own timeout waiting forever, so the suite never
    // reported. Fail loudly instead.
    const watchdog = setTimeout(() => {
        console.error(`${colors.red}❌ service-worker suite exceeded 6 minutes — a page is stuck (a hung navigation?)${colors.reset}`);
        process.exit(1);
    }, 6 * 60 * 1000);
    watchdog.unref();
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);
    console.log(`${colors.blue}🛰  miniCycle Service-Worker Offline-Boot Tests${colors.reset}`);
    console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}`);

    const failures = [];

    // ── Static drift guards (deterministic; run before the browser) ─────────
    console.log(`\n${colors.cyan}▸ precache drift guard${colors.reset}`);
    const moduleDrift = assertPrecacheCoversModules();
    const cssDrift = assertPrecacheCoversCss();
    const liteDrift = assertPrecacheCoversLite();
    liteDrift.forEach(f => { console.log(`   ${colors.red}❌ Lite file not precached: ${f}${colors.reset}`); failures.push(`precache missing Lite file: ${f}`); });
    if (liteDrift.length) console.log(`      ${colors.yellow}→ add it to LITE_SHELL in service-worker.js${colors.reset}`);
    else console.log(`   ${colors.green}✅${colors.reset} ${colors.gray}precache covers every file the Lite page loads${colors.reset}`);
    if (moduleDrift.length === 0 && cssDrift.length === 0) {
        console.log(`   ${colors.green}✅${colors.reset} ${colors.gray}precache covers every boot-graph module and @imported stylesheet${colors.reset}`);
    } else {
        moduleDrift.forEach(m => { console.log(`   ${colors.red}❌ module not precached: ${m}${colors.reset}`); failures.push(`precache missing module: ${m}`); });
        cssDrift.forEach(c => { console.log(`   ${colors.red}❌ CSS not precached: ${c}${colors.reset}`); failures.push(`precache missing CSS: ${c}`); });
        console.log(`      ${colors.yellow}→ add modules to BOOT_CRITICAL / CSS to CSS_FILES in service-worker.js (or PRECACHE_EXEMPT if genuinely lazy/dev-only)${colors.reset}`);
    }

    let srv;
    try {
        srv = await startStaticServer(WEB_ROOT, PORT);
    } catch (e) {
        console.error(`${colors.red}❌ Could not start test server: ${e.message}${colors.reset}`);
        process.exit(1);
    }
    const baseURL = srv.url;
    let serverKilled = false;
    console.log(`${colors.gray}   server on ${baseURL} (web/, real service worker enabled)${colors.reset}`);

    const browser = await chromium.launch({ headless: true });
    // A dependency that never arrived does not throw: the app degrades on purpose
    // (ADR-006) and only logs. Collect those lines on every page; any one fails the run.
    const di = instrumentBrowser(browser);
    const context = await browser.newContext();
    const page = await context.newPage();
    watchConsole(page);

    const record = (name, ok, detail) => {
        if (ok) console.log(`   ${colors.green}✅${colors.reset} ${name} ${colors.gray}${detail || ''}${colors.reset}`);
        else { console.log(`   ${colors.red}❌ ${name} — ${detail}${colors.reset}`); failures.push(`${name}: ${detail}`); }
    };

    try {
        // ── Test 0: a FIRST VISIT boots before the worker finishes precaching ─
        // The precache's requests are `cache: 'reload'` (they carry
        // Cache-Control: no-cache); boot's own fetches are not. Delaying only those
        // leaves boot untouched while the precache takes several seconds, so a boot
        // that waited for the install would show up here as a controlled page.
        // (Until Oct 2026 boot awaited serviceWorker.ready — i.e. the whole
        // precache — before its first import; measured 4–9s on the live site.)
        console.log(`\n${colors.cyan}▸ first visit (no worker yet)${colors.reset}`);
        srv.delayMs = (p, req) => (/no-cache/.test(req.headers['cache-control'] || '') && !/version\.js$/.test(p)) ? 150 : 0;
        const firstStart = Date.now();
        await page.goto(`${baseURL}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', { timeout: 30000 });
        const firstMs = Date.now() - firstStart;
        const controlledAtLoad = await page.evaluate(() => navigator.serviceWorker.controller !== null);
        record('first visit boots before the worker finishes precaching', !controlledAtLoad,
            controlledAtLoad ? `the worker already controlled the page at appLoaded (${firstMs}ms): boot waited for the precache` : `appLoaded at ${firstMs}ms, no controller yet`);
        srv.delayMs = null;

        // ── Phase 0: prime the SW + precache ────────────────────────────────
        console.log(`\n${colors.cyan}▸ priming service worker + cache${colors.reset}`);
        await page.goto(`${baseURL}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', { timeout: 20000 });
        await page.evaluate(() => navigator.serviceWorker.ready);
        // Wait until the boot-critical files are actually in a cache (precache done).
        await page.waitForFunction(async () => {
            const names = await caches.keys();
            for (const n of names) {
                const c = await caches.open(n);
                if (await c.match('/modules/core/constants.js') || await c.match('./modules/core/constants.js')) return true;
            }
            return false;
        }, { timeout: 20000 });
        // Take control (clients.claim on activate) — reload to be certain.
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 10000 });
        console.log(`${colors.gray}   SW active + controlling, cache warm${colors.reset}`);

        // ── Test 0b: the install check's offline fetch of start_url ─────────
        // Right after the first install the browser fetches the manifest's
        // start_url (./app) as a plain request, offline, to see whether the app
        // works offline. /app is not cached yet (this harness only ever opened
        // miniCycle.html); until Nov 2026 that request fell through to the
        // catch-all and came back 504 in the console. Offline = the server is
        // DOWN: context.setOffline does not reach the worker's own fetches.
        console.log(`\n${colors.cyan}▸ install check: offline fetch of start_url before it is cached${colors.reset}`);
        await srv.close();
        const startUrl = await page.evaluate(async () => {
            try {
                const res = await fetch('/app');
                const text = await res.text();
                return { status: res.status, shell: text.includes('id="app-root"') };
            } catch (e) { return { status: 'threw ' + e.message }; }
        });
        srv = await startStaticServer(WEB_ROOT, PORT);
        record('start_url (/app) answers offline with the app shell', startUrl.status === 200 && startUrl.shell, JSON.stringify(startUrl));

        // ── Test 1: online, SW-controlled boot ──────────────────────────────
        console.log(`\n${colors.cyan}▸ online (SW-controlled)${colors.reset}`);
        const online = await reloadAndBoot(page, 20000);
        record('online boot works', online.ok, online.ok ? `(${online.ms}ms)` : online.err);

        // ── Test 1a: a page the server answers with an error is not cached ──
        // A navigation the cache has never seen goes to the network; until Dec
        // 2026 the worker stored whatever came back. On v2.693 a deploy without
        // its redirect rules answered /app with a 404 for half an hour, and an
        // app reopened then kept that 404 and served it cache-first on the
        // next open, after the site was fixed. This server 404s any missing file.
        const missing = `/sw-404-probe-${Date.now()}`;
        await page.goto(`${baseURL}${missing}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
        // The worker's cache write is not awaited by the navigation; give it
        // time to land so a pass means "not stored", not "not stored YET".
        await page.waitForTimeout(500);
        const kept404 = await page.evaluate(async (p) => {
            for (const n of await caches.keys()) {
                const hit = await (await caches.open(n)).match(p);
                if (hit) return `${n}: ${hit.status}`;
            }
            return null;
        }, missing);
        record('a navigation answered 404 is not cached', kept404 === null, kept404 ? `cached as ${kept404}` : '');
        await page.goto(`${baseURL}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', { timeout: 20000 });

        // ── Test 1b: a RELEASE reaches the app ──────────────────────────────
        // Bump what the server hands out (version.js, the HTML's version stamps,
        // the worker's bytes) the way a deploy does, then open the app: it must
        // boot at once from the old cache, the new version must be running
        // within the window, and the next open must run it too. HOW it arrives
        // is the version heal's business: since v2.624 the registered worker
        // fetches the release and takes over with the caches kept; when Chrome
        // leaves it in `waiting` the page falls back to the full heal (a plain
        // reload there hangs on slow machines — measured on CI) — see
        // docs/deployment/PWA_OFFLINE_ARCHITECTURE.md.
        console.log(`\n${colors.cyan}▸ release while cached${colors.reset}`);
        const cur = await page.evaluate(() => String(globalThis.APP_VERSION));
        const next = `${cur}-next`;
        const bump = (buf) => buf.toString().split(cur).join(next);
        srv.overrides['/version.js'] = bump;
        srv.overrides['/miniCycle.html'] = bump;
        srv.overrides['/service-worker.js'] = (buf) => bump(buf) + `\n// release ${next}\n`;
        const relStart = Date.now();
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', { timeout: 30000 });
        const relMs = Date.now() - relStart;
        record('the open after a release boots at once from the old cache', relMs < 8000, `${relMs}ms`);
        let arrived = false;
        // 60s: on a CI runner the new worker's precache took over 20s (Oct 2026).
        // Each probe is bounded: an evaluate issued while the page reloads itself
        // (the update's controllerchange / waiting-worker reload) can hang in
        // Playwright instead of rejecting — measured Oct 2026, it wedged this
        // loop until the 6-minute suite watchdog fired, 2 runs in 12 — so a
        // probe that does not answer in 3s is treated like a navigation in flight.
        for (let i = 0; i < 300 && !arrived; i++) {
            try {
                arrived = await Promise.race([
                    page.evaluate((v) => String(globalThis.APP_VERSION) === v && document.documentElement.dataset.appLoaded === 'true', next),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('probe timed out')), 3000)),
                ]);
            } catch (_) { /* a navigation (the update's reload) was in flight */ }
            if (!arrived) await page.waitForTimeout(200);
        }
        record('the release is running within 60s', arrived, arrived ? '' : 'still on the old version after 60s');
        if (!arrived) dumpDiagnostics(page);
        const nextOpen = await reloadAndBoot(page, 20000);
        const after = await page.evaluate(() => ({ version: String(globalThis.APP_VERSION) }));
        record('the next open runs the new version', nextOpen.ok && after.version === next, JSON.stringify({ ...after, ms: nextOpen.ms }));

        // Let the worker registration SETTLE before going offline: the next open
        // above registers the new version's worker URL, which installs again, and
        // on a slow runner it was still mid-update when Test 2 cut the network —
        // so Test 2 measured a half-finished update instead of an offline boot
        // (CI, Oct 2026). Test 4 covers a takeover followed by an offline reopen
        // on purpose; here the question is the plain offline boot.
        let settled = false;
        for (let i = 0; i < 300 && !settled; i++) {
            settled = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active && !r.installing && !r.waiting && navigator.serviceWorker.controller === r.active); }).catch(() => false);
            if (!settled) await page.waitForTimeout(200);
        }
        if (!settled) { console.log(`${colors.gray}   (worker still updating after 60s — diagnostics follow)${colors.reset}`); dumpDiagnostics(page); }
        else { await reloadAndBoot(page, 20000); }   // boot once under the settled worker, online

        // ── Test 2: honest offline (navigator.onLine === false) ─────────────
        console.log(`\n${colors.cyan}▸ honest offline (navigator.onLine = false)${colors.reset}`);
        await context.setOffline(true);
        const offline = await reloadAndBoot(page, 25000);
        record('offline boot from cache', offline.ok, offline.ok ? `(${offline.ms}ms)` : offline.err);
        // Offline boot should be fast — the offline fast-path serves cache with no
        // network attempt. Flag if it crept near the boot budget.
        if (offline.ok) record('offline boot is fast (<15s)', offline.ms < 15000, `${offline.ms}ms`);
        await context.setOffline(false);

        // ── Test 3: navigator-lies (online flag true, server unreachable) ───
        // The real failure mode: iOS reopens a backgrounded PWA OFFLINE but
        // navigator.onLine still returns true. Simulate it by KILLING the server
        // while leaving the online flag set (page.route doesn't intercept the
        // SW's own fetch(), so a dead server is the reliable way to make those
        // fetches fail). The offline fast-path's `!navigator.onLine` guard won't
        // fire here — so the app only boots if the circuit breaker routes the
        // un-versioned modules to cache after the first failure.
        console.log(`\n${colors.cyan}▸ navigator.onLine lies (online flag true, server unreachable) — circuit breaker${colors.reset}`);
        await srv.close();
        serverKilled = true;
        await new Promise(r => setTimeout(r, 600)); // let connections drain
        const lies = await reloadAndBoot(page, 25000);
        record('boots from cache when navigator lies', lies.ok, lies.ok ? `(${lies.ms}ms)` : lies.err);
        // The breaker should bound this well under the boot budget.
        if (lies.ok) record('circuit breaker bounds boot time (<20s)', lies.ms < 20000, `${lies.ms}ms`);
    } catch (e) {
        console.error(`\n${colors.red}❌ Test run errored: ${e.message}${colors.reset}`);
        failures.push(`run error: ${e.message}`);
    } finally {
        await context.close();
        if (!serverKilled && srv) await srv.close();
    }

    // ── Test 4: a version that took over MID-SESSION still serves a reopen
    //    with the network gone ─────────────────────────────────────────────
    // Its own server (another port = another origin = a fresh registration) and
    // context, so the state above cannot leak in. A new worker installs and takes
    // control while the app is open, then the server dies before the next open.
    // 2.621 stopped reloading on that controllerchange ("update ready" instead),
    // which left the new worker's FIRST navigation to happen offline — and that
    // reopen hung: >25s, never loaded (2.620: 1.9s). Measured Oct 2026; this is
    // the iPhone-reopened-offline case after a release landed in the background.
    console.log(`\n${colors.cyan}▸ new version took over mid-session, then reopened with the network gone${colors.reset}`);
    let srv2;
    const ctx2 = await browser.newContext();
    try {
        srv2 = await startStaticServer(WEB_ROOT, PORT + 1);
        const p2 = await ctx2.newPage();
        await p2.goto(`${srv2.url}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await p2.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        await p2.evaluate(() => navigator.serviceWorker.ready);
        await p2.waitForFunction(async () => { for (const n of await caches.keys()) { const c = await caches.open(n); if (await c.match('/modules/core/constants.js') || await c.match('./modules/core/constants.js')) return true; } return false; }, null, { timeout: 30000 });
        await p2.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
        await p2.waitForFunction(() => navigator.serviceWorker.controller !== null && document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        // a new worker arrives and takes over while the app is in use
        srv2.overrides['/service-worker.js'] = (buf) => buf.toString() + `\n// release ${Date.now()}\n`;
        const before = await p2.evaluate(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL);
        await p2.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); });
        // wait until the new worker controls a page in this context (the same
        // page, or the one it reloaded into)
        let tookOver = false;
        for (let i = 0; i < 100 && !tookOver; i++) {
            try {
                tookOver = await p2.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active && !r.installing && !r.waiting && navigator.serviceWorker.controller && navigator.serviceWorker.controller === r.active); })
                    && (await p2.evaluate(() => document.documentElement.dataset.appLoaded === 'true'));
            } catch (_) { /* a reload onto the new version was in flight */ }
            if (!tookOver) await p2.waitForTimeout(200);
        }
        record('fixture: the new version took over while the app was open', tookOver, `controller before: ${before}`);
        await srv2.close();
        srv2 = null;
        await new Promise(r => setTimeout(r, 600));
        const reopen = await reloadAndBoot(p2, 25000);
        record('…and the reopen with the network gone still boots', reopen.ok, reopen.ok ? `(${reopen.ms}ms)` : reopen.err);
    } catch (e) {
        console.error(`\n${colors.red}❌ Test 4 errored: ${e.message}${colors.reset}`);
        failures.push(`mid-session takeover run error: ${e.message}`);
    } finally {
        await ctx2.close();
        if (srv2) await srv2.close();
    }

    // ── Test 4a: a release while a notification is on screen ─────────────────
    // An update used to reload the moment it was ready, over whatever was on
    // screen — the owner, who ships several releases a day, met it on most
    // opens: "it reloaded before I could see the notification" (Dec 2026).
    // The reload now waits while an app notice is on screen, for at most 15s
    // (boot-sw.js whenQuiet), and a notice it still cuts off comes back after
    // it (notifications.js). A notice that never goes away by itself forces
    // the cap, so both halves are measured on one release.
    console.log(`\n${colors.cyan}▸ release while a notification is on screen: the reload waits, the notice comes back${colors.reset}`);
    let srvN;
    const ctxN = await browser.newContext();
    try {
        srvN = await startStaticServer(WEB_ROOT, PORT - 6);
        const pN = await ctxN.newPage();
        await pN.goto(`${srvN.url}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await pN.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        await pN.evaluate(() => navigator.serviceWorker.ready);
        // A returning user: on the first-run choice screen nothing comes back
        // (that page may be a factory reset's), so seed a routine first.
        await pN.waitForSelector('.first-run-btn[data-choice="learn"]', { timeout: 20000 });
        await pN.evaluate(() => document.querySelector('.first-run-btn[data-choice="learn"]').click());
        await pN.waitForFunction(() => {
            try { const d = JSON.parse(localStorage.getItem('miniCycleData') || 'null'); return !!(d && d.data && d.data.routine && Object.keys(d.data.routine).length); } catch { return false; }
        }, null, { timeout: 20000 });
        await pN.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
        await pN.waitForFunction(() => navigator.serviceWorker.controller !== null && document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        await pN.waitForTimeout(1500);
        // Clear the boot's own notices, so the one under test is what is on screen.
        await pN.evaluate(() => document.querySelectorAll('#notification-container .close-btn').forEach(b => b.click()));
        await pN.waitForTimeout(400);
        const NOTICE = 'Release test: a notice still on screen';
        const shownAt = Date.now();
        await pN.evaluate((NOTICE) => {
            window.__sameDocument = true;
            navigator.serviceWorker.addEventListener('controllerchange', () => { window.__controllerChangedAt = Date.now(); });
            document.dispatchEvent(new CustomEvent('app:showNotification', { detail: { message: NOTICE, type: 'info', duration: 0 } }));
        }, NOTICE);
        const cur = await pN.evaluate(() => String(globalThis.APP_VERSION));
        const next = `${cur}-notice`;
        const bump = (buf) => buf.toString().split(cur).join(next);
        srvN.overrides['/version.js'] = bump;
        srvN.overrides['/miniCycle.html'] = bump;
        srvN.overrides['/service-worker.js'] = (buf) => bump(buf) + `\n// release ${next}\n`;
        await pN.evaluate(() => document.dispatchEvent(new Event('app:verifyVersion')));
        // Watch for the document to be replaced (the reload), noting when the
        // new worker took over while the old page was still up.
        let reloadedAt = 0;
        let changedAt = 0;
        for (let i = 0; i < 400 && !reloadedAt; i++) {
            try {
                const st = await Promise.race([
                    pN.evaluate(() => ({ same: window.__sameDocument === true, changedAt: window.__controllerChangedAt || 0 })),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('probe timed out')), 3000)),
                ]);
                if (!st.same) reloadedAt = Date.now();
                else if (st.changedAt) changedAt = st.changedAt;
            } catch (_) { /* the reload was in flight */ }
            if (!reloadedAt) await pN.waitForTimeout(200);
        }
        record('fixture: the release reloaded the page within 80s', !!reloadedAt, 'no reload');
        if (changedAt) {
            const waited = reloadedAt - changedAt;
            record('the reload waits while a notice is on screen (up to its 15s cap)', waited >= 13500, `reloaded ${waited}ms after the new version took over`);
        } else {
            console.log(`${colors.gray}   (the release arrived by the full heal, not a takeover — wait measured from the notice instead)${colors.reset}`);
            record('the reload waits while a notice is on screen', reloadedAt - shownAt >= 13500, `${reloadedAt - shownAt}ms after the notice`);
        }
        await pN.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        const back = await pN.waitForFunction((t) => [...document.querySelectorAll('#notification-container .notification.show')]
            .some(n => n.textContent.includes(t)), NOTICE, { timeout: 10000 }).then(() => true, () => false);
        record('…and the notice the reload cut off comes back after it', back, 'not on screen after the reload');
        const version = await pN.evaluate(() => String(globalThis.APP_VERSION));
        record('…on the new version', version === next, version);
    } catch (e) {
        console.error(`\n${colors.red}❌ Test 4a errored: ${e.message}${colors.reset}`);
        failures.push(`release-with-notice run error: ${e.message}`);
    } finally {
        await ctxN.close();
        if (srvN) await srvN.close();
    }

    // ── Test 4b: Lite offline, never visited online ──────────────────────────
    // The worker serves Lite when the full app cannot boot offline, so its files
    // must come from the precache: this user only ever opened the full app.
    console.log(`\n${colors.cyan}▸ Lite offline, never opened online: script, stylesheet and logo${colors.reset}`);
    let srvL;
    const ctxL = await browser.newContext();
    try {
        srvL = await startStaticServer(WEB_ROOT, PORT - 4);
        const pL = await ctxL.newPage();
        await pL.goto(`${srvL.url}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await pL.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        await pL.evaluate(() => navigator.serviceWorker.ready);
        await pL.waitForFunction(async () => { for (const n of await caches.keys()) { if (await (await caches.open(n)).match('./lite/miniCycle-lite-scripts.js')) return true; } return false; }, null, { timeout: 30000 });
        await pL.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
        await pL.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30000 });
        const liteUrl = `${srvL.url}/lite/miniCycle-lite.html`;
        await srvL.close();
        srvL = null;
        await new Promise(r => setTimeout(r, 600));
        await pL.goto(liteUrl, { waitUntil: 'load', timeout: 25000 }).catch(() => {});
        const lite = await pL.evaluate(() => {
            const rules = (name) => {
                const sheet = Array.prototype.filter.call(document.styleSheets, (s) => (s.href || '').indexOf(name) !== -1)[0];
                try { return sheet ? sheet.cssRules.length : 0; } catch (_) { return 0; }
            };
            const sheets = Array.prototype.map.call(document.querySelectorAll('link[rel="stylesheet"]'), (l) => l.getAttribute('href').split('?')[0]);
            const imgs = Array.prototype.slice.call(document.querySelectorAll('img'));
            return {
                page: !!document.getElementById('mode-selector'),
                script: typeof window.showNotification === 'function' && typeof window.autoSave === 'function',
                sheets: sheets.length,
                unstyled: sheets.filter((href) => rules(href) === 0),
                images: imgs.length,
                broken: imgs.filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src'))
            };
        }).catch(() => ({}));
        record('Lite opens offline with its script', !!(lite.page && lite.script), lite.page ? (lite.script ? '' : 'the script did not load') : 'the Lite page did not load');
        record('…every stylesheet it links', lite.sheets > 0 && lite.unstyled.length === 0, lite.sheets ? (lite.unstyled.join(', ') || `${lite.sheets} loaded`) : 'no stylesheet found');
        record('…and every image', lite.images > 0 && lite.broken.length === 0, lite.images ? (lite.broken.join(', ') || `${lite.images} loaded`) : 'no image found');

        // "/lite" with no slash is the address people share. Offline it opened
        // the FULL app, where a Lite user's list is not (Dec 2026 review).
        await pL.goto(liteUrl.replace('/lite/miniCycle-lite.html', '/lite'), { waitUntil: 'load', timeout: 25000 }).catch(() => {});
        const short = await pL.evaluate(() => {
            const sheet = Array.prototype.filter.call(document.styleSheets, (s) => (s.href || '').indexOf('miniCycle-lite-styles') !== -1)[0];
            let rules = 0;
            try { rules = sheet ? sheet.cssRules.length : 0; } catch (_) { /* unreadable = not loaded */ }
            return { path: location.pathname, page: !!document.getElementById('mode-selector'), script: typeof window.autoSave === 'function', styled: rules > 0 };
        }).catch(() => ({}));
        record('"/lite" offline opens Lite, not the full app, with its script and stylesheet',
            !!(short.page && short.script && short.styled) && short.path === '/lite/miniCycle-lite.html', `landed on ${short.path}`);
    } catch (e) {
        console.error(`\n${colors.red}❌ Test 4b errored: ${e.message}${colors.reset}`);
        failures.push(`Lite offline run error: ${e.message}`);
    } finally {
        await ctxL.close();
        if (srvL) await srvL.close();
    }

    // ── Test 4c: Lite after a release — the new page, not the previous one ────
    // activate keeps the previous release's caches as an offline fallback, and
    // caches.match() searches oldest first, so the previous Lite page was
    // served on every load after a release. Lite has no verifyVersionFresh()
    // to rescue it (Dec 2026: a phone stuck on Lite 2.099 after 2.1 shipped).
    // Here an older cache holding a stale Lite page is planted ahead of the
    // current one, as a release leaves it.
    console.log(`\n${colors.cyan}▸ Lite after a release: served from this release's cache, not the previous one${colors.reset}`);
    let srvU;
    const ctxU = await browser.newContext();
    try {
        srvU = await startStaticServer(WEB_ROOT, PORT - 5);
        const pU = await ctxU.newPage();
        const liteUrl = `${srvU.url}/lite/miniCycle-lite.html`;
        await pU.goto(liteUrl, { waitUntil: 'load', timeout: 30000 });
        await pU.evaluate(() => navigator.serviceWorker.ready);
        await pU.waitForFunction(async () => { for (const n of await caches.keys()) { if (await (await caches.open(n)).match('./lite/miniCycle-lite.html')) return true; } return false; }, null, { timeout: 30000 });
        await pU.reload({ waitUntil: 'load', timeout: 30000 });
        await pU.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30000 });
        const planted = await pU.evaluate(async (url) => {
            const names = (await caches.keys()).filter((k) => k.indexOf('miniCycle-') === 0);
            const current = names.filter((k) => k.indexOf('miniCycle-static-') === 0)[0];
            const cache = await caches.open(current);
            const saved = [];
            for (const req of await cache.keys()) saved.push([req, await cache.match(req)]);
            for (const k of names) await caches.delete(k);
            // Created first, so caches.match() reaches it first.
            const older = await caches.open('miniCycle-static-v0001');
            await older.put(url, new Response('<!DOCTYPE html><html><head><title>stale</title></head><body id="stale-lite-page"></body></html>',
                { headers: { 'Content-Type': 'text/html' } }));
            const again = await caches.open(current);
            for (const pair of saved) await again.put(pair[0], pair[1]);
            return (await caches.keys()).join(', ');
        }, liteUrl);
        await pU.goto(liteUrl, { waitUntil: 'load', timeout: 25000 });
        const served = await pU.evaluate(() => ({
            stale: !!document.getElementById('stale-lite-page'),
            current: !!document.getElementById('mode-selector')
        }));
        record('Lite is served from the current release, with an older copy still cached', served.current && !served.stale,
            served.stale ? `the previous release's page was served (caches: ${planted})` : '');
    } catch (e) {
        console.error(`\n${colors.red}❌ Test 4c errored: ${e.message}${colors.reset}`);
        failures.push(`Lite after-release run error: ${e.message}`);
    } finally {
        await ctxU.close();
        if (srvU) await srvU.close();
    }

    // ── Test 5: Whack-a-Order offline — only once it is unlocked ─────────────
    // The game is network-first and is cached ONLY when the page sends
    // CACHE_UNLOCKED_GAMES (gamesManager does, once the game is unlocked). So
    // offline a locked game gets the app shell, and an unlocked one opens and
    // plays. Before Oct 2026 it never opened offline at all.
    console.log(`\n${colors.cyan}▸ Whack-a-Order offline: locked → app shell, unlocked → the game${colors.reset}`);
    let srv3;
    const ctx3 = await browser.newContext();
    try {
        // Not PORT + 2: that is 8080, the dev server's port (npm start).
        const port3 = PORT - 3;
        srv3 = await startStaticServer(WEB_ROOT, port3);
        const base3 = srv3.url;
        const p3 = await ctx3.newPage();
        const gameUrl = `${base3}/games/miniCycle-taskOrder.html`;
        const openApp = async () => {
            await p3.goto(`${base3}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
            await p3.waitForFunction(() => navigator.serviceWorker.controller !== null && document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        };
        await p3.goto(`${base3}/miniCycle.html`, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await p3.waitForFunction(() => document.documentElement.dataset.appLoaded === 'true', null, { timeout: 30000 });
        await p3.evaluate(() => navigator.serviceWorker.ready);
        await p3.waitForFunction(async () => { for (const n of await caches.keys()) { const c = await caches.open(n); if (await c.match('/modules/core/constants.js') || await c.match('./modules/core/constants.js')) return true; } return false; }, null, { timeout: 30000 });
        await openApp();
        // Visit the game online once while locked: no visit may cache it.
        await p3.goto(gameUrl, { waitUntil: 'load', timeout: 20000 });
        const isGame = () => p3.evaluate(() => !!document.querySelector('#taskWindow') && document.querySelectorAll('#taskWindow .task-btn').length > 0);
        const onlineGame = await isGame();
        record('fixture: the game opens online', onlineGame, onlineGame ? '' : 'no task buttons online');

        // Offline = the server is DOWN (as in Test 3): context.setOffline does
        // not reach the worker's own fetches, so with it the worker still got
        // the game from the network. Each check starts on the app, so a failed
        // navigation cannot leave a previously loaded game on screen.
        const openGameWithServerDown = async () => {
            await openApp();
            await srv3.close();
            srv3 = null;
            await new Promise(r => setTimeout(r, 600));
            await p3.goto(gameUrl, { waitUntil: 'load', timeout: 25000 }).catch(() => {});
            const opened = await isGame().catch(() => false);
            srv3 = await startStaticServer(WEB_ROOT, port3);
            return opened;
        };

        const lockedOffline = await openGameWithServerDown();
        record('locked: the game does NOT open offline (nothing cached it)', !lockedOffline, lockedOffline ? 'the game opened offline while locked' : '(app shell instead)');

        // Unlock: the message gamesManager sends once the game is unlocked.
        await openApp();
        await p3.evaluate(() => navigator.serviceWorker.controller.postMessage({ type: 'CACHE_UNLOCKED_GAMES' }));
        let cachedFiles = 0;
        for (let i = 0; i < 75 && cachedFiles < 3; i++) {
            cachedFiles = await p3.evaluate(async () => {
                const name = (await caches.keys()).find(k => k.indexOf('miniCycle-games-') === 0);
                return name ? (await (await caches.open(name)).keys()).length : 0;
            }).catch(() => 0);
            if (cachedFiles < 3) await p3.waitForTimeout(200);
        }
        record('unlocked: the game files are cached', cachedFiles >= 3, `${cachedFiles} file(s) in the games cache`);

        const unlockedOffline = await openGameWithServerDown();
        record('unlocked: the game opens and deals its buttons offline', unlockedOffline, unlockedOffline ? '' : 'no game offline after the unlock message');
    } catch (e) {
        console.error(`\n${colors.red}❌ Test 5 errored: ${e.message}${colors.reset}`);
        failures.push(`offline game run error: ${e.message}`);
    } finally {
        await ctx3.close();
        await browser.close();
        if (srv3) await srv3.close();
    }
    failures.push(...di.failures());

    console.log(`\n${colors.blue}${'='.repeat(64)}${colors.reset}`);
    if (failures.length === 0) {
        console.log(`${colors.green}🎉 Service worker boots online, offline, and through a lying-online network.${colors.reset}`);
        console.log(`${colors.blue}${'='.repeat(64)}${colors.reset}\n`);
        process.exit(0);
    } else {
        console.log(`${colors.red}⚠️  ${failures.length} service-worker check(s) failed:${colors.reset}`);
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
