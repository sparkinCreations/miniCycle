#!/usr/bin/env node
/**
 * smoke-live.cjs — is the live site actually up, and is it the release we built?
 *
 * WHY (Dec 2026): v2.693 went live without its redirect rules. Netlify ran a Git
 * build of its own (Netlify builds were meant to be off via `ignore = "exit 0"`;
 * that time they were not), and that deploy served the files but processed no
 * `_redirects`, so `/` and `/app` answered 404 for about 30 minutes. Every
 * check before the deploy was green, and nothing looked at the live site
 * afterwards: the owner found it by opening the page.
 *
 * Usage:
 *   node scripts/smoke-live.cjs                     # shape checks against https://minicycle.app
 *   node scripts/smoke-live.cjs --expect-version    # also: live version.js === web/version.js
 *   node scripts/smoke-live.cjs --base https://example.netlify.app
 *   node scripts/smoke-live.cjs --attempts 8 --wait 15   # retry while a deploy settles
 *
 * Exit 0 = every check passed on one attempt. Exit 1 = still failing after the
 * last attempt (each failure is printed, and annotated for GitHub Actions).
 * Read-only: GET requests only, no credentials.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
    const i = args.indexOf(name);
    return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

const BASE = argValue('--base', 'https://minicycle.app').replace(/\/+$/, '');
const ATTEMPTS = Math.max(1, Number(argValue('--attempts', '1')) || 1);
const WAIT_S = Math.max(0, Number(argValue('--wait', '10')) || 0);
const TIMEOUT_MS = 20000;

function localVersion() {
    const src = fs.readFileSync(path.join(__dirname, '..', 'version.js'), 'utf8');
    const m = src.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
    if (!m) throw new Error('could not read APP_VERSION from web/version.js');
    return m[1];
}
const EXPECT_VERSION = args.includes('--expect-version') ? localVersion() : null;

// Every request carries a unique query so no CDN or proxy answers from cache.
// Netlify keeps the query across a redirect, so Location still names the path.
async function get(p) {
    const url = `${BASE}${p}${p.includes('?') ? '&' : '?'}smoke=${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const res = await fetch(url, {
        redirect: 'manual',
        headers: { 'cache-control': 'no-cache', 'user-agent': 'miniCycle-smoke-check' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = res.status >= 300 && res.status < 400 ? '' : await res.text();
    const location = res.headers.get('location') || '';
    let locationPath = '';
    try { locationPath = location ? new URL(location, BASE).pathname : ''; } catch (_) { /* unparseable Location: reported by the check */ }
    return { status: res.status, body, locationPath };
}

// The app page as the release build ships it: hashed bundles under /build/.
// The raw source tree has no /build/ (see docs/deployment/BUILD_PROCESS.md).
const isBuiltApp = (body) => /src="\/build\/[^"]+\.js"/.test(body) && /version\.js\?v=/.test(body);

const CHECKS = [
    {
        name: '/ serves the product page',
        run: async () => {
            const r = await get('/');
            if (r.status !== 200) return `status ${r.status} (the root is a _redirects rewrite: a 404 here means the redirect rules were not processed)`;
            if (isBuiltApp(r.body)) return 'got the app shell, not the product page';
            return /miniCycle/.test(r.body) ? null : 'the page does not mention miniCycle';
        },
    },
    {
        name: '/app serves the built app',
        run: async () => {
            const r = await get('/app');
            if (r.status !== 200) return `status ${r.status} (/app is a _redirects rewrite)`;
            return isBuiltApp(r.body) ? null : 'no /build/ bundle or version.js?v= in the page: not the release build';
        },
    },
    {
        name: '/minicycle redirects to /app',
        run: async () => {
            const r = await get('/minicycle');
            if (r.status !== 301) return `status ${r.status}, expected 301 (a forced _redirects rule)`;
            return r.locationPath === '/app' ? null : `redirects to "${r.locationPath}"`;
        },
    },
    {
        name: 'an unknown path falls back to the app with a 404',
        run: async () => {
            const r = await get(`/smoke-check-no-such-page-${Date.now()}`);
            if (r.status !== 404) return `status ${r.status}, expected 404`;
            return isBuiltApp(r.body) ? null : "got the host's own 404 page, not the app (the /* fallback in _redirects did not apply)";
        },
    },
    {
        name: '/version.js answers' + (EXPECT_VERSION ? ` ${EXPECT_VERSION}` : ''),
        run: async () => {
            const r = await get('/version.js');
            if (r.status !== 200) return `status ${r.status}`;
            const m = r.body.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
            if (!m) return 'no APP_VERSION in the file';
            if (EXPECT_VERSION && m[1] !== EXPECT_VERSION) return `live is ${m[1]}, this build is ${EXPECT_VERSION}`;
            return null;
        },
    },
    {
        name: 'source files are not published (/package.json 404)',
        run: async () => {
            const r = await get('/package.json');
            return r.status === 404 ? null : `status ${r.status}: the raw web/ tree is being served, not dist/`;
        },
    },
];

async function attempt() {
    const results = [];
    for (const check of CHECKS) {
        let problem;
        try {
            problem = await check.run();
        } catch (e) {
            problem = `request failed: ${e.message}`;
        }
        results.push({ name: check.name, problem });
    }
    return results;
}

(async () => {
    console.log(`🔎 Live smoke check: ${BASE}${EXPECT_VERSION ? ` (expecting ${EXPECT_VERSION})` : ''}`);
    let results = [];
    for (let i = 1; i <= ATTEMPTS; i++) {
        results = await attempt();
        const failed = results.filter(r => r.problem);
        if (failed.length === 0) {
            results.forEach(r => console.log(`   ✅ ${r.name}`));
            console.log(`✅ Live site OK${ATTEMPTS > 1 ? ` (attempt ${i} of ${ATTEMPTS})` : ''}`);
            process.exit(0);
        }
        if (i < ATTEMPTS) {
            console.log(`   attempt ${i} of ${ATTEMPTS}: ${failed.length} check(s) failing, retrying in ${WAIT_S}s`);
            await new Promise(r => setTimeout(r, WAIT_S * 1000));
        }
    }
    results.forEach(r => console.log(r.problem ? `   ❌ ${r.name}: ${r.problem}` : `   ✅ ${r.name}`));
    const inActions = process.env.GITHUB_ACTIONS === 'true';
    results.filter(r => r.problem).forEach(r => {
        if (inActions) console.log(`::error title=Live site check failed::${r.name}: ${r.problem}`);
    });
    console.log(`❌ The live site at ${BASE} is not right. Check Netlify's Deploys page: which deploy is published, and did it process the redirect rules?`);
    process.exit(1);
})();
