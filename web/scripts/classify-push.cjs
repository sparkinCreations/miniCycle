#!/usr/bin/env node
/**
 * classify-push.cjs — may this push skip the app suites?
 *
 * WHY (Dec 2026): every push to main waited ~30 minutes for the whole app suite
 * before it deployed, including a one-line edit to the product page that no app
 * test reads. The `changes` job in .github/workflows/test.yml runs this, and a
 * site-only push skips the app suites: it runs the site checks (npm run
 * test:site and the header validators) and deploys.
 *
 * LITE PUSHES (Jan 2027): miniCycle Lite and its Chrome Edition have their own
 * releases, and each one waited ~53 minutes for app suites that never open a
 * Lite file (seven pushes on 2027-01-01, two of them a one-line manifest edit).
 * A push that touches only Lite skips the app suites too, and the site job then
 * also runs the two suites that DO read Lite: npm run test:lite (Lite and the
 * Chrome Edition) and npm run test:sw (the service worker precaches Lite's
 * files by name and serves Lite offline; its drift guard fails when the Lite
 * page links a file that LITE_SHELL does not list).
 *
 * THE RULE: a push skips the app suites when EVERY file that changed since the
 * last commit that passed and deployed is on one of the three lists below. One
 * file off them, and the full suite runs.
 *
 * WHY "SINCE THE LAST COMMIT THAT DEPLOYED" and not "in this push": the deploy
 * job publishes the whole tree, app included. If an app push went red (so
 * nothing shipped) and a product-page edit followed, judging only the second
 * push would publish the first one's untested app code. Comparing against the
 * last green commit keeps that code behind the full suite until it passes.
 *
 * EVERY DOUBT ANSWERS "FULL SUITE": no base commit, a base that is not an
 * ancestor of this commit (a force push), an empty diff, a git error. The cost
 * of a wrong "no" is the wait. The cost of a wrong "yes" is untested code live.
 *
 * Usage:
 *   node scripts/classify-push.cjs --base <sha>     # prints the verdict and why
 * In GitHub Actions it also writes two lines to $GITHUB_OUTPUT:
 *   skip_app=true|false   the app suites (lint, test, test-a11y, test-webkit) are skipped
 *   lite=true|false       the site job also runs test:lite and test:sw
 * Always exits 0: a failure to decide is a "no", never a failed job.
 */

'use strict';

const fs = require('fs');
const { execFileSync } = require('child_process');

// Repo-relative. A trailing slash means the whole folder.
//
// Not here on purpose:
//   web/legal/        the apps bundle these pages, and the app suite reads the
//                     user manual (modalManager tests, two journeys)
//   web/assets/       shared with the app
//   web/CHANGELOG.md  written by every app release
//   web/docs/         its own site; validate:docs is its check
const SITE_ONLY_PATHS = Object.freeze([
    'web/pages/',
    'web/blog/',
    'web/blog.html',
    'web/sitemap.xml',
    'web/robots.txt',
    // Headers and redirects. The app suite runs on a local static server and
    // never sees either file, so it cannot catch a mistake in them. What can is
    // in the site checks: validate:cache, validate:csp, test:csp-sync, and the
    // look at the live site after the upload.
    'web/netlify.toml',
    'web/_redirects',
]);

// miniCycle Lite and its Chrome Edition. Checked by test:lite (both) and
// test:sw (Lite's offline shell), which a Lite push runs in the site job.
//
// Not here on purpose:
//   web/service-worker.js   the app's too: LITE_SHELL lives in it, so a Lite
//                           change that edits it gets the full suite
//   web/assets/             shared with the app
//   chrome/full/, chrome/full-*.zip   the full app's extension
const LITE_PATHS = Object.freeze([
    'web/lite/',
    'web/manifest-lite.json',
    'chrome/lite/',
    'chrome/lite.zip',
    // A Lite release rewrites its "Lite Version" row. No test reads this file;
    // its own check, validate:docs, runs in performance.yml on every push.
    'web/docs/PROJECT_STATS.md',
]);

// Kept in the repo, but not part of the site, an app or an extension, and read
// by no test: the store pictures and the store listing text.
const UNSHIPPED_PATHS = Object.freeze([
    'chrome/promo/',
    'chrome/STORE_LISTING.md',
]);

function onList(list, file) {
    return list.some(entry => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));
}

function isSiteOnlyPath(file) {
    return onList(SITE_ONLY_PATHS, file);
}

/**
 * @param {string} file - Repo-relative path
 * @returns {'site'|'lite'|'unshipped'|'app'} 'app' is everything not listed
 */
function kindOf(file) {
    if (onList(SITE_ONLY_PATHS, file)) return 'site';
    if (onList(LITE_PATHS, file)) return 'lite';
    if (onList(UNSHIPPED_PATHS, file)) return 'unshipped';
    return 'app';
}

/**
 * @param {string[]} files - Repo-relative paths changed since the last deployed commit
 * @returns {{ skipApp: boolean, lite: boolean, reason: string }}
 *   skipApp: the app suites may be skipped. lite: the site job must also run
 *   the Lite checks (only ever true with skipApp: the full suite runs them itself).
 */
function classify(files) {
    const changed = (files || []).filter(Boolean);
    if (changed.length === 0) {
        return { skipApp: false, lite: false, reason: 'no changed files (a re-run, or nothing to compare)' };
    }
    const other = changed.filter(file => kindOf(file) === 'app');
    if (other.length > 0) {
        const shown = other.slice(0, 5).join(', ') + (other.length > 5 ? `, and ${other.length - 5} more` : '');
        return { skipApp: false, lite: false, reason: `${other.length} file(s) outside the site-only, Lite and unshipped lists: ${shown}` };
    }
    const count = (kind) => changed.filter(file => kindOf(file) === kind).length;
    const parts = [['site', 'site-only'], ['lite', 'Lite'], ['unshipped', 'not shipped']]
        .filter(([kind]) => count(kind) > 0)
        .map(([kind, word]) => `${count(kind)} ${word}`);
    return {
        skipApp: true,
        lite: count('lite') > 0,
        reason: `all ${changed.length} changed file(s) skip the app suites (${parts.join(', ')})`,
    };
}

function verdictTitle(verdict) {
    if (!verdict.skipApp) return 'Full suite';
    return verdict.lite
        ? 'Lite push: app suites skipped, Lite tests and the service-worker test run with the site checks'
        : 'Site-only push: app suites skipped';
}

function git(args) {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

/**
 * Files changed between the last deployed commit and HEAD.
 * @param {string} base - Commit SHA
 * @returns {{ files: string[] } | { error: string }}
 */
function changedSince(base) {
    if (!/^[0-9a-f]{7,40}$/i.test(base || '')) {
        return { error: 'no last deployed commit to compare with' };
    }
    try {
        git(['merge-base', '--is-ancestor', base, 'HEAD']);
    } catch (e) {
        return { error: `${base.slice(0, 8)} is not an ancestor of this commit (force push, or history not fetched)` };
    }
    try {
        // --no-renames: a file moved off the list shows up under both names.
        const out = git(['diff', '--name-only', '--no-renames', `${base}..HEAD`]);
        return { files: out.split('\n').map(line => line.trim()).filter(Boolean) };
    } catch (e) {
        return { error: `git diff failed: ${e.message}` };
    }
}

function main() {
    const args = process.argv.slice(2);
    const baseAt = args.indexOf('--base');
    const base = baseAt !== -1 ? (args[baseAt + 1] || '') : '';

    const diff = changedSince(base);
    const verdict = diff.error ? { skipApp: false, lite: false, reason: diff.error } : classify(diff.files);

    console.log(`skip_app=${verdict.skipApp}`);
    console.log(`lite=${verdict.lite}`);
    console.log(`reason: ${verdict.reason}`);
    const tags = { site: 'site', lite: 'lite', unshipped: 'none', app: 'APP ' };
    if (diff.files) diff.files.forEach(file => console.log(`  ${tags[kindOf(file)]} ${file}`));

    if (process.env.GITHUB_OUTPUT) {
        fs.appendFileSync(process.env.GITHUB_OUTPUT, `skip_app=${verdict.skipApp}\nlite=${verdict.lite}\n`);
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**${verdictTitle(verdict)}** (${verdict.reason})\n`);
    }
}

if (require.main === module) {
    try {
        main();
    } catch (e) {
        console.log('skip_app=false');
        console.log('lite=false');
        console.log(`reason: classifier error: ${e.message}`);
        if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'skip_app=false\nlite=false\n');
    }
}

module.exports = { SITE_ONLY_PATHS, LITE_PATHS, UNSHIPPED_PATHS, isSiteOnlyPath, kindOf, classify, changedSince };
