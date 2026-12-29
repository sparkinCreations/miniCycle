#!/usr/bin/env node
/**
 * Build the Chrome Edition of miniCycle lite (chrome/lite/) from web/lite/.
 *
 * Until Dec 2026 chrome/lite/ was a hand-maintained port: every change to
 * web Lite was carried over by hand, and when web Lite was redesigned the
 * popup was left a whole design behind. This script is CLEANUP_PLAN.md's
 * Phase 4: the popup is web Lite with a short, explicit list of differences.
 *
 * GENERATED (overwritten on every run; do not edit them):
 *   chrome/lite/miniCycle-lite.html
 *   chrome/lite/miniCycle-lite-scripts.js
 *   chrome/lite/miniCycle-lite-styles.css
 *   chrome/lite/popup-notifications.js
 *
 * KEPT BY HAND (this script reads them, never writes them):
 *   chrome/lite/manifest.json   version + "Chrome Edition vX.Y" (the label the popup shows)
 *   chrome/lite/popup.css       the popup's own size
 *   chrome/lite/assets/, icons/
 *
 * THE DIFFERENCES (each is one step below; a step that no longer finds its
 * place in the web source stops the build, so a difference cannot be lost
 * silently):
 *   - no inline scripts (Manifest V3 forbids them): the toast script moves to
 *     popup-notifications.js; the service-worker and update-prompt scripts go
 *     (an extension page has no page service worker);
 *   - no web-app manifest or install metadata;
 *   - images come from assets/, not ../assets/images/logo/;
 *   - popup.css is loaded after the shared stylesheet;
 *   - the footer shows the edition, and links to minicycleapp.com;
 *   - Try Full Version opens minicycleapp.com in a new tab;
 *   - the empty state points to the full version instead of explaining a redirect.
 *
 * Usage (from web/):
 *   npm run build:chrome-lite            write chrome/lite/
 *   npm run build:chrome-lite -- --check exit 1 if chrome/lite/ is out of date
 *
 * `npm run test:lite` runs the same check, so a change to web Lite that was not
 * followed by a rebuild fails CI.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.join(__dirname, '..', '..');
const WEB_LITE = path.join(REPO_ROOT, 'web', 'lite');
const CHROME_LITE = path.join(REPO_ROOT, 'chrome', 'lite');
const FULL_VERSION_URL = 'https://minicycleapp.com';

const BANNER = 'GENERATED from web/lite/ by web/scripts/build-chrome-lite.cjs. Do not edit: change web/lite/ (or the script) and rebuild.';

/** Replace `find` (string or RegExp) exactly `times` times, or stop the build. */
function swap(source, find, replacement, what, times = 1) {
    let count = 0;
    const out = typeof find === 'string'
        ? source.split(find).map((part, i, all) => { if (i < all.length - 1) count++; return part; }).join(replacement)
        : source.replace(find, (...args) => { count++; return typeof replacement === 'function' ? replacement(...args) : replacement; });
    if (count !== times) {
        throw new Error(`build-chrome-lite: "${what}" matched ${count} time(s) in the web source, expected ${times}. ` +
            'web/lite/ changed in a way this step does not know: update the step.');
    }
    return out;
}

function buildHtml(html, extracted) {
    let out = html;

    // No page service worker, install prompt or web-app manifest in an extension popup.
    out = swap(out, /<script>\s*\/\/ ES5-only SW & PWA helpers for Lite[\s\S]*?<\/script>\n/, '', 'head service-worker script');
    out = swap(out, /<!-- ✅ ADD: Web App Manifest and Theme -->\n<link rel="manifest"[^\n]*\n<link rel="apple-touch-icon"[^\n]*\n/, '', 'web-app manifest links');
    out = swap(out, /<meta name="mobile-web-app-capable"[^\n]*\n<meta name="apple-mobile-web-app-capable"[^\n]*\n<meta name="apple-mobile-web-app-status-bar-style"[^\n]*\n/, '', 'install metadata');

    out = swap(out, '<meta charset="UTF-8">\n', `<meta charset="UTF-8">\n<!-- ${BANNER} -->\n`, 'charset line');

    // Shared stylesheet, then the popup's own.
    out = swap(out, /<link rel="stylesheet" href="miniCycle-lite-styles\.css\?v=[\d.]+">/,
        '<link rel="stylesheet" href="miniCycle-lite-styles.css">\n<link rel="stylesheet" href="popup.css">', 'stylesheet link');

    // Manifest V3: no inline scripts. The toast script becomes a file; the update prompt is for a service worker.
    out = swap(out, /<script src="miniCycle-lite-scripts\.js\?v=[\d.]+"><\/script>/, '<script src="miniCycle-lite-scripts.js"></script>', 'main script tag');
    out = swap(out, /<script>\n(\/\/ ES5 toast implementation[\s\S]*?)<\/script>/, (_, code) => {
        extracted.toast = code;
        return '<script src="popup-notifications.js"></script>';
    }, 'inline toast script');
    out = swap(out, /<script>\n\/\/ ES5 modal helper for update prompts[\s\S]*?<\/script>\n/, '', 'inline update-prompt script');

    // Images ship inside the extension.
    const images = (out.match(/\.\.\/assets\/images\/logo\//g) || []).length;
    out = swap(out, /\.\.\/assets\/images\/logo\//g, 'assets/', 'image paths', images);

    out = swap(out, '<a href="../pages/product.html" class="footer-product-link">',
        `<a href="${FULL_VERSION_URL}" target="_blank" rel="noopener" class="footer-product-link">`, 'footer product link');

    return out;
}

function buildScript(js, editionLabel) {
    let out = `// ${BANNER}\n${js}`;

    // The popup names its edition where web Lite shows its version.
    // (Lite's own version number changes with each Lite release: match any.)
    out = swap(out, /^(var currentVersion = '[\d.]+'; *\n)/m, (line) => `${line}var editionLabel = ${JSON.stringify(editionLabel)};\n`, 'version variable');
    out = swap(out, "'v' + currentVersion;", 'editionLabel;', 'footer version text', 2);

    // The sounds are packed beside the popup's images.
    out = swap(out, /'\.\.\/assets\/sounds\//g, "'assets/", 'sound paths', SOUNDS.length);

    // The full version is a website to open, not a page to redirect this one to.
    out = swap(out, /function handleTryFullVersion\(\) \{[\s\S]*?\n(?=\/\/ ✅ MODIFY your existing DOMContentLoaded)/, [
        '// Open the full miniCycle web app in a new tab (extension popup version)',
        'function handleTryFullVersion() {',
        '  // Close menu if open',
        "  var menuContainer = document.querySelector('.menu-container');",
        "  if (menuContainer && hasClass(menuContainer, 'visible')) {",
        "    removeClass(menuContainer, 'visible');",
        '  }',
        '',
        `  window.open(${JSON.stringify(FULL_VERSION_URL)}, '_blank');`,
        '}',
        '',
        '',
    ].join('\n'), 'Try Full Version handler');

    // Nobody is redirected into a popup: point to the full version instead.
    out = swap(out, [
        "        'This is the Lite version: one list, built for speed on any device. ',",
        "        'You may have been sent here because the full version could not load.',",
    ].join('\n'), [
        "        'This is the lightweight version, right in your toolbar. The full version is at ',",
        `        '<a href="${FULL_VERSION_URL}" target="_blank" rel="noopener">minicycleapp.com</a>.',`,
    ].join('\n'), 'empty-state note');

    return out;
}

/** Sound files copied, byte for byte, from web/assets/sounds/ to chrome/lite/assets/. */
const SOUNDS = ['reset.mp3', 'clear.mp3'];
const soundSource = (name) => path.join(WEB_LITE, '..', 'assets', 'sounds', name);
const soundTarget = (name) => path.join(CHROME_LITE, 'assets', name);

/** Everything the build writes, as { file name: content }. */
function generate() {
    const manifest = JSON.parse(fs.readFileSync(path.join(CHROME_LITE, 'manifest.json'), 'utf8'));
    const editionLabel = manifest.version_name;
    if (!/^Chrome Edition v\d+\.\d+$/.test(editionLabel || '')) {
        throw new Error(`build-chrome-lite: manifest.json version_name must read "Chrome Edition vX.Y" (got ${JSON.stringify(editionLabel)})`);
    }
    const read = (name) => fs.readFileSync(path.join(WEB_LITE, name), 'utf8');

    const extracted = {};
    const html = buildHtml(read('miniCycle-lite.html'), extracted);
    const leftover = html.match(/<script(?![^>]*\bsrc=)[^>]*>/);
    if (leftover) throw new Error(`build-chrome-lite: an inline script is left in the popup HTML (${leftover[0]}); Manifest V3 forbids it`);
    const handler = html.replace(/<script[\s\S]*?<\/script>/g, '').match(/<[a-z][^>]*\son[a-z]+\s*=/i);
    if (handler) throw new Error(`build-chrome-lite: an inline event handler is left in the popup HTML (${handler[0]})`);

    return {
        'miniCycle-lite.html': html,
        'miniCycle-lite-scripts.js': buildScript(read('miniCycle-lite-scripts.js'), editionLabel),
        'miniCycle-lite-styles.css': `/* ${BANNER} */\n${read('miniCycle-lite-styles.css')}`,
        'popup-notifications.js': `// ${BANNER}\n${extracted.toast}`,
    };
}

/** Names of generated files whose copy on disk differs from what the build would write. */
function outOfDate() {
    const files = generate();
    const stale = Object.keys(files).filter((name) => {
        const target = path.join(CHROME_LITE, name);
        return !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== files[name];
    });
    SOUNDS.forEach((name) => {
        if (!fs.existsSync(soundTarget(name)) || !fs.readFileSync(soundTarget(name)).equals(fs.readFileSync(soundSource(name)))) {
            stale.push(`assets/${name}`);
        }
    });
    return stale;
}

function main() {
    const check = process.argv.includes('--check');
    if (check) {
        const stale = outOfDate();
        if (stale.length) {
            console.error(`❌ chrome/lite/ is out of date with web/lite/: ${stale.join(', ')}\n   Run: npm run build:chrome-lite`);
            process.exit(1);
        }
        console.log('✅ chrome/lite/ matches web/lite/');
        return;
    }
    const files = generate();
    Object.keys(files).forEach((name) => {
        fs.writeFileSync(path.join(CHROME_LITE, name), files[name]);
        console.log(`   wrote chrome/lite/${name} (${files[name].split('\n').length} lines)`);
    });
    SOUNDS.forEach((name) => {
        fs.copyFileSync(soundSource(name), soundTarget(name));
        console.log(`   copied chrome/lite/assets/${name}`);
    });
    console.log('✅ Chrome Edition built from web/lite/');
}

if (require.main === module) main();

module.exports = { generate, outOfDate };
