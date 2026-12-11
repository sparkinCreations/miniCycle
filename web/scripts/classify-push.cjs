#!/usr/bin/env node
/**
 * classify-push.cjs — is this push a site-only change?
 *
 * WHY (Dec 2026): every push to main waited ~30 minutes for the whole app suite
 * before it deployed, including a one-line edit to the product page that no app
 * test reads. The `changes` job in .github/workflows/test.yml runs this, and a
 * site-only push skips the app suites: it runs the site checks (npm run
 * test:site and the header validators) and deploys.
 *
 * THE RULE: a push is site-only when EVERY file that changed since the last
 * commit that passed and deployed is on the list below. One file off the list,
 * and the full suite runs.
 *
 * WHY "SINCE THE LAST COMMIT THAT DEPLOYED" and not "in this push": the deploy
 * job publishes the whole tree, app included. If an app push went red (so
 * nothing shipped) and a product-page edit followed, judging only the second
 * push would publish the first one's untested app code. Comparing against the
 * last green commit keeps that code behind the full suite until it passes.
 *
 * EVERY DOUBT ANSWERS "NOT SITE-ONLY": no base commit, a base that is not an
 * ancestor of this commit (a force push), an empty diff, a git error. The cost
 * of a wrong "no" is 30 minutes. The cost of a wrong "yes" is untested code live.
 *
 * Usage:
 *   node scripts/classify-push.cjs --base <sha>     # prints the verdict and why
 * In GitHub Actions it also writes `site_only=true|false` to $GITHUB_OUTPUT.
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

function isSiteOnlyPath(file) {
    return SITE_ONLY_PATHS.some(entry => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));
}

/**
 * @param {string[]} files - Repo-relative paths changed since the last deployed commit
 * @returns {{ siteOnly: boolean, reason: string }}
 */
function classify(files) {
    const changed = (files || []).filter(Boolean);
    if (changed.length === 0) {
        return { siteOnly: false, reason: 'no changed files (a re-run, or nothing to compare)' };
    }
    const other = changed.filter(file => !isSiteOnlyPath(file));
    if (other.length > 0) {
        const shown = other.slice(0, 5).join(', ') + (other.length > 5 ? `, and ${other.length - 5} more` : '');
        return { siteOnly: false, reason: `${other.length} file(s) outside the site-only list: ${shown}` };
    }
    return { siteOnly: true, reason: `all ${changed.length} changed file(s) are site-only` };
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
    const verdict = diff.error ? { siteOnly: false, reason: diff.error } : classify(diff.files);

    console.log(`site_only=${verdict.siteOnly}`);
    console.log(`reason: ${verdict.reason}`);
    if (diff.files) diff.files.forEach(file => console.log(`  ${isSiteOnlyPath(file) ? 'site' : 'APP '} ${file}`));

    if (process.env.GITHUB_OUTPUT) {
        fs.appendFileSync(process.env.GITHUB_OUTPUT, `site_only=${verdict.siteOnly}\n`);
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
            `**${verdict.siteOnly ? 'Site-only push: app suites skipped' : 'Full suite'}** (${verdict.reason})\n`);
    }
}

if (require.main === module) {
    try {
        main();
    } catch (e) {
        console.log('site_only=false');
        console.log(`reason: classifier error: ${e.message}`);
        if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'site_only=false\n');
    }
}

module.exports = { SITE_ONLY_PATHS, isSiteOnlyPath, classify, changedSince };
