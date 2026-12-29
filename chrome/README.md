# Chrome Extension

This folder contains miniCycle's Chrome (and Chromium-based: Edge, Brave, Arc) browser extension(s), built on **Manifest V3**.

## Editions

| Folder            | Status        | What it is                                                                                |
| ----------------- | ------------- | ----------------------------------------------------------------------------------------- |
| [`lite/`](./lite) | ✅ Working v1 | MV3 popup wrapping the lite version of miniCycle (ES5, self-contained, no service worker) |
| `full/`           | ✅ Generated  | Complete app, built from `web/` by the build script — opens in the side panel             |

The lite-based extension ships the lightweight tier of miniCycle inside a 400×600 popup. It's a coherent product on its own — "lightweight version, right in your toolbar" — not a degraded fallback.

The **full** extension is the entire miniCycle app, opened in the browser **side panel** from the toolbar icon — its mobile-first UI fits the panel's narrow width, and a checklist stays in view alongside the user's work (an in-app "Open in full tab" button is the wide-layout escape hatch). Unlike `lite/` (a hand-maintained port), `full/` is **generated** by `web/scripts/build-chrome-full.cjs` so it never drifts from the actively-developed app. Regenerate it directly:

```bash
cd web
npm run build:chrome-full      # web/ → chrome/full/ (always reflects current web/)
```

Or fold it into a version bump — `update-version.sh` runs the same build behind an opt-in `--chrome` flag (interactive mode prompts for it), **after** the version files are written and **before** the git-tag commit, so the rebuilt extension is included in the release:

```bash
./scripts/update-version.sh --auto --chrome          # bump + rebuild chrome/full
./scripts/update-version.sh --auto --chrome --tag    # bump + rebuild + tag the release
```

### What the build does

MV3 extension pages forbid all inline `<script>` (`script-src 'self'`, no hashes) and don't use page service workers. The transform (content-based, not line-numbers, so it survives HTML edits):

- **Drops** the PWA-only inline blocks: boot-failure cache-clear failsafe, version-change `document.write` reload, and the ~558-line service-worker registration/update machinery.
- **Externalizes** every remaining inline block to `full/ext-boot/NN.js`, replaced in-place so execution order and DOM position are preserved exactly. `version.js` and the `miniCycle-main.js` module entry stay as external refs.
- **Neutralizes** the lite-version fallback redirects (`lite/` isn't bundled; modern Chrome always passes the feature gate anyway).
- **Bundles** the `legal/` pages (privacy/terms/security/accessibility/user-manual) into the extension and rewrites their back-links (`../miniCycle.html` → `../index.html`) so they open in-app instead of bouncing the user out to minicycle.app. Only `pages/` + `tests/` links (not bundled) are rewritten to absolute `https://minicycle.app/…` URLs.
- **Copies** `version.js`, `miniCycle-main.js`, `modules/`, `styles/` verbatim, plus only the **referenced** assets (~0.4 MB of the 1.1 GB `web/assets/`).
- **Generates** the MV3 `manifest.json` (side-panel config; `sidePanel`, `alarms` and `storage` permissions, `notifications` optional; name "miniCycle: Routine Checklist Manager") + `background.js` (enables the side panel and posts scheduled notifications) + `ext-boot/open-fulltab.js` (the escape hatch), and copies icons from `chrome/full-icons/` (the blue-background set).

Only runtime external host is `api.web3forms.com` (feedback form) — covered by `host_permissions`. The default MV3 page CSP suffices otherwise.

> **Full reference:** for the complete web-app-vs-extension differences, the build pipeline,
> and the update/release workflow, see [`BUILD_AND_DIFFERENCES.md`](./BUILD_AND_DIFFERENCES.md).

## Technology

- **Manifest V3** - required for new Chrome Web Store submissions
- **Vanilla JS** (ES5 in the lite popup, intentionally — matches the lite app's compatibility floor)
- **No build step** - load-unpacked development; zip the folder for Web Store upload
- **No background service worker yet** - the popup is fully self-contained
- **Inline SVG icons** - no Font Awesome (CSP would block the CDN anyway)

## Loading for Development

1. Open Chrome → `chrome://extensions`
2. Toggle **Developer mode** on (top-right)
3. Click **Load unpacked**
4. Pick `chrome/lite/` (the folder containing `manifest.json`)
5. Pin the extension via the puzzle-piece toolbar icon
6. Click the icon to open the popup

To pick up code changes, click the reload arrow on the extension card at `chrome://extensions`. To reset state, right-click popup → Inspect → Application → Storage → Clear.

## What `lite/` Contains

```text
chrome/lite/
├── manifest.json                   # MV3 manifest: version + "Chrome Edition vX.Y" (kept by hand)
├── popup.css                       # The popup's own size (kept by hand)
├── icons/                          # Extension toolbar/store icons (kept by hand)
├── assets/                         # Logo files used by the popup (kept by hand)
├── miniCycle-lite.html             # GENERATED: popup HTML, no inline scripts
├── miniCycle-lite-scripts.js       # GENERATED: app logic (ES5)
├── miniCycle-lite-styles.css       # GENERATED: the web Lite stylesheet, unchanged
└── popup-notifications.js          # GENERATED: the toast script web Lite carries inline
```

## How it is built from `web/lite/`

The four generated files come from `web/lite/`. Do not edit them: change `web/lite/`
(or the script) and rebuild.

```bash
cd web
npm run build:chrome-lite              # write chrome/lite/
npm run build:chrome-lite -- --check   # exit 1 if chrome/lite/ is out of date
```

`npm run test:lite` runs the same check, so a change to web Lite that was not followed by a
rebuild fails CI. Until Dec 2026 this folder was a hand-maintained port; when web Lite was
redesigned the popup was left a whole design behind, which is why it is generated now.

The popup is web Lite with these differences, each one step in
`web/scripts/build-chrome-lite.cjs` (a step that no longer finds its place in the web source
stops the build):

- No inline `<script>` blocks (MV3 CSP forbids them): the toast script becomes
  `popup-notifications.js`; the service-worker and update-prompt scripts are dropped
  (extensions don't use page service workers)
- No web-app manifest or install metadata
- Asset paths flattened from `../assets/images/logo/...` to `assets/...`
- `popup.css` loaded after the shared stylesheet (it only sets the popup's 400×600 size)
- The footer shows the edition (`version_name` from `manifest.json`) and links to
  `https://minicycleapp.com`
- "Try Full Version" opens `https://minicycleapp.com` in a new tab via `window.open`
- The empty state points to the full version instead of explaining a redirect

To release: bump `version` and `version_name` in `manifest.json`, rebuild, then zip the folder.
`chrome/lite.zip` is not rebuilt by the script.

## Manifest Permissions

- `host_permissions: ["https://api.web3forms.com/*"]` - allows the feedback form's XHR to bypass CORS

That's it. No `tabs`, `storage`, `notifications`, or other elevated permissions yet — the popup is a self-contained app that uses `localStorage` for persistence.

## Roadmap

Short-term:

- Web Store submission (requires $5 one-time developer fee)
- Edge Add-ons submission (free)

Possible v1.x additions (decide before implementing):

- Toolbar icon badge showing pending task count (needs `chrome.action.setBadgeText` from a service worker)
- `chrome.alarms` + `chrome.notifications` for recurring task reminders
- Keyboard shortcut to open popup (`chrome.commands`)
- Context menu: "Add to miniCycle" on selected text

Future `full/` edition (separate folder when started):

- Full miniCycle data model (multi-cycle, recurring, due dates, themes)
- Dynamically-imported modules like the web version
- IndexedDB storage with optional sync to the live PWA via a content script on miniCycle.app
- Side panel surface (Chrome 114+) as an alternative to the popup

## Distribution

- **Chrome Web Store** - $5 one-time developer fee, primary channel
- **Edge Add-ons** - free, separate submission required
- **Unpacked** - load from `chrome://extensions` for development and side-loading

## Don't

- Don't import from `web/modules/` - the extension's CSP and execution context differ from the PWA
- Don't reintroduce inline `<script>` blocks or remote stylesheets - MV3 CSP will block them
- Don't edit the generated files in `lite/` - change `web/lite/` and run `npm run build:chrome-lite`
