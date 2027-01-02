# Build Process (esbuild Release Pipeline)

> **Since v2.294 (July 14 2026)** miniCycle ships a bundled build; **since v2.301–v2.302
> (July 19 2026)** that build is fully **content-hashed** (entry hashing + module map + CSS
> bundle), and v2.302 is the **first VERIFIED bundled production deploy** (see the
> deploy-config discovery below). Plan & history:
> [`docs/archive/BUILD_PIPELINE_PLAN.md`](../archive/BUILD_PIPELINE_PLAN.md).
> This is the operational guide: how it works, how to verify it, and what not to break.

---

## The two worlds

```
DEV   npm start            → python serves web/ — pristine source, ?v= cache-busting,
                              no build step, all tests run against source. UNCHANGED.

PROD  push to main         → GitHub Actions runs the build once the tests pass and
                              uploads web/dist/ to Netlify (bundled, minified, hashed)
```

**Nothing about local development changed.** `dist/` is gitignored and only exists in
the CI deploy job (or when you run the build locally to verify). The `?v=` mechanism now exists
**for dev only** — production cache identity comes from content hashes.

---

## ⚠️ Deploy authority: the ROOT netlify.toml (July 19 2026 discovery)

Netlify reads build config **only from the repo root or the site's base directory**.
`web/netlify.toml`'s `[build]` block was silently ignored for months — production was
publishing the **raw `web/` source tree** while that file's `[[headers]]`/`[[redirects]]`
still applied (it ships inside the published folder, where Netlify processes deploy-file
config). That made the setup look healthy (CSP updates went live!) while the build never ran.

The fix and current contract:

- **Repo-root `netlify.toml`** pins `base = "web"`, `publish = "dist"`, and the build
  command with `npm install --include=dev` (esbuild is a devDependency — survives a
  `NODE_ENV=production` site setting). **This file is the build authority. Do not delete it.**
- **`web/netlify.toml`** keeps headers (update-version.sh's CSP stage writes it); the
  build copies it into `dist/` where its `[[headers]]` keep being processed from the
  deploy files. **Its `[[redirects]]` are NOT processed** (July 31 2026 discovery, docs
  subdomain rollout): redirect rules only take effect from **`web/_redirects`**, which
  is the redirect authority — the toml's minicycleapp.com rules only ever worked via
  their `_redirects` duplicates. New redirects go in `_redirects`, forced (`!`) if they
  must beat static files, and **above** the root/SPA catch-all rules (first match wins).
- A source→dist flip (or any change to what gets published) **requires a version+cache
  bump**: at the same version, the new SW precaches different bytes into the SAME cache
  namespace non-atomically, with no version signal for the heal machinery to detect.
- **Verifying a deploy means checking the ARTIFACT SHAPE, not the version number** —
  version.js reads identically on a source deploy and a dist deploy. Real checks:
  the HTML `<script src>` points into `/build/…`, `/build/` files return 200 with
  `cache-control: … immutable`, `package.json`/`scripts/`/`docs/` return **404**
  (they're excluded from dist; if they're reachable, you're serving raw source).

---

## Deploying without Netlify build minutes (Nov 2026)

The free plan's build minutes ran out in November 2026, which pauses every build on the
team until the next month. The sites stay online, but a push no longer reaches them.
Netlify still accepts finished files, and an upload of already-built files uses no build
minutes, so GitHub Actions now does the building. MasterMath runs the same setup.

### How a push reaches the site

1. A push to `main` starts `.github/workflows/test.yml`. App code still goes through
   `update-version.sh` ([The release rule](#the-release-rule-unchanged) has not changed).
2. The `changes` job decides whether the push may skip the app suites (see
   [Site-only pushes](#site-only-pushes) and [Lite pushes](#lite-pushes) below). The
   `site` job runs either way.
3. On a full push the `deploy` job waits for `site`, `lint`, `test` and `test-a11y`.
   `test-webkit` is informational and does not hold it up. On a site-only or Lite push
   it waits for `site` alone. If a required job fails, nothing deploys.
4. The job runs `npm ci` and `node scripts/build-web.cjs`, then uploads `web/dist` with
   `netlify-cli deploy --no-build --prod`.
5. The service worker on each visitor's device then finds the new version on the server.
   The iOS, Android, desktop and Chrome builds carry their own copy of the app and only
   change when a new build of each one ships.

`ignore = "exit 0"` in the repo-root `netlify.toml` stops Netlify from starting its own
build on each push. The build settings in that file are still the deploy configuration.

### Site-only pushes

Since Dec 2026 a push that only changes the website skips the app suites and deploys in
minutes instead of the ~30 the full suite takes. Site-only means every changed file is
on this list (`SITE_ONLY_PATHS` in `web/scripts/classify-push.cjs`):

| Path | What it is |
|------|------------|
| `web/pages/` | The product page, Learn More, the `.mcyc` format page, the dashboard |
| `web/blog/`, `web/blog.html` | The blog |
| `web/sitemap.xml`, `web/robots.txt` | What search engines are told |
| `web/netlify.toml`, `web/_redirects` | Header and redirect rules |

Anything else runs the full suite, unless it is on the Lite or not-shipped lists
([Lite pushes](#lite-pushes)). The full suite includes `web/legal/` (the apps bundle
those pages and the app suite reads the user manual), `web/assets/`, `web/docs/` and
`web/CHANGELOG.md`.

**What a site-only push is checked by.** The `site` job runs `npm run test:site`
(`web/tests/automated/run-site-tests.cjs`): the sitemap, canonical tags and `robots.txt`
agree, every local link on the site pages resolves, each page loads without a script
error or a missing file, the product page logs clicks under the label the visitor saw,
and no page scrolls sideways at ten widths. Because a site-only push can edit
`web/netlify.toml`, which carries the app's Content-Security-Policy, the job then also
runs `validate:cache`, `test:csp-sync` and `validate:csp`. After the upload, the deploy
job checks the live site as it does for every deploy.

**The comparison is against the last commit that passed and deployed**, not against the
previous push. The deploy publishes the whole tree, app included. If an app push went
red and a product-page edit followed, judging the second push alone would put the first
one's untested app code live. So a site-only edit pushed while an app push is still
running, or after one failed, runs the full suite too.

**Every doubt runs the full suite:** a pull request, a branch other than `main`, a
manual run, no earlier green run, a force push, an error in the script. The run's
summary page says which path it took and why. To check a change before pushing:
`node scripts/classify-push.cjs --base <sha of the last green commit>` from `web/`.

### Lite pushes

Since Jan 2027 a push that only changes miniCycle Lite or its Chrome Edition skips the
app suites as well. Lite has its own releases (`update-version.sh --lite-only`), and on
2027-01-01 each of seven Lite and Chrome Edition pushes waited about 53 minutes for app
suites that never open a Lite file. Two more lists in `web/scripts/classify-push.cjs`
decide it:

| List | Path | What it is |
|------|------|------------|
| `LITE_PATHS` | `web/lite/` | Lite, its tests, and the old-version copy |
| `LITE_PATHS` | `web/manifest-lite.json` | Lite's web app manifest |
| `LITE_PATHS` | `chrome/lite/`, `chrome/lite.zip` | The Chrome Edition and its upload |
| `LITE_PATHS` | `web/docs/PROJECT_STATS.md` | A Lite release rewrites its Lite row |
| `UNSHIPPED_PATHS` | `chrome/promo/`, `chrome/STORE_LISTING.md` | Store pictures and listing text: in no build, read by no test |

A push skips the app suites when every changed file is on one of the three lists. A
push made only of `UNSHIPPED_PATHS` files runs the site checks and nothing more.

**What a Lite push is checked by.** When any changed file is on `LITE_PATHS`, the `site`
job runs everything a site-only push runs, then the two suites that read Lite:

- `npm run test:lite -- --no-visual`: Lite and the Chrome Edition, driven through their
  real controls.
- `npm run test:sw`: the service worker precaches Lite's files by name (`LITE_SHELL`)
  and serves Lite offline. Its drift guard fails when the Lite page links a file that
  `LITE_SHELL` does not list.

**What still gets the full suite.** `web/service-worker.js` is the app's as well, so a
Lite change that edits it (a new file in `LITE_SHELL`, say) runs everything. So does a
Lite change pushed together with any app file, and one pushed after an app push that
has not gone green, for the reason given above. `web/assets/` is shared with the app,
and `chrome/full/` is the full app's extension; neither is on the lists.

`npm run test:site` also runs on every full push, and the deploy needs it there too.

### Setting this up on a repo

1. **Test an upload first.** Build the site, then run the deploy command without `--prod`
   (see below). That makes a draft at its own address and leaves the live site alone.
2. **Add a `deploy` job** that needs the blocking test jobs and carries the site's ID. Use
   the job in `test.yml` as the template. The site ID comes from `netlify sites:list` and
   is not secret. The folder passed to `--dir` is whatever that site's build produces.
3. **Create a personal access token** at <https://app.netlify.com/user/applications>, then
   save it on that repo. The command asks for the value, so it stays out of shell history:

   ```bash
   gh secret set NETLIFY_AUTH_TOKEN --repo OWNER/REPO
   ```

   The token belongs only in GitHub's secrets. Never paste it into a chat, a file or a
   commit. To replace it, make a new one, delete the old one on Netlify, and run the same
   command again.
4. **Turn off Netlify's builds** by adding `ignore = "exit 0"` under `[build]`. Do this
   last, or in the same push as the job, so the site is never left with no way to deploy.

Check the repo's visibility too: GitHub limits free Actions minutes on private repos, and
not on public ones.

### One-time upload from a Mac

Use this when CI cannot deploy, for example when an unrelated test is failing and a change
needs to go out. Run it from the repo root. `git archive` makes a copy of the last commit,
which keeps uncommitted work and untracked files out of the upload.

```bash
CLEAN=$(mktemp -d)
git archive HEAD | tar -x -C "$CLEAN"
(cd "$CLEAN/web" && npm ci && node scripts/build-web.cjs)
cd "$CLEAN"
npx --yes netlify-cli login
npx --yes netlify-cli deploy --no-build --dir=web/dist --site ad0a9a8c-26f4-4084-8404-125e79ec017c
```

That last command publishes a draft and prints its address. Check the draft, then run it
again with `--prod` added. `--prod` publishes straight to minicycle.app.

### What to check on a draft

- **Pages and redirects:** compare `curl -sI` for `/`, `/app`, `/version.js`,
  `/package.json` (must be 404) and a missing page against production. The status,
  `cache-control` and `content-security-policy` should match. On Nov 9 2026 they did.
  A draft also sends `x-robots-tag: noindex`, which is expected.
- **Functions:** the click counter `track` has to run, and being listed is not enough. On
  the draft's address, `curl -X OPTIONS …/.netlify/functions/track` must return 204 and a
  plain `GET` must return 401. A 502 means its packages did not make it into the upload.

### Gotchas

- **`--no-build` is required.** Without it the tool tries to run the build itself.
- **Run the deploy from the repo root,** where it reads `base = "web"` and finds
  `web/netlify/functions`. It needs a real `web/node_modules` to bundle them. A symlink
  to another checkout uploads without any error, but the function then fails on every
  request because `@netlify/blobs` is left out (Nov 9 2026).
- **A red test run now blocks the release.** The `recurringPanelSummary` biweekly tests
  fail on Saturday nights Eastern time, when it is already Sunday in UTC. Re-run the
  workflow from the Actions tab once the date has rolled over; it can be started by hand.
- **`dist/` is over 1 GB,** but only files Netlify does not already have are uploaded.
- **Going back to Netlify builds:** remove the `ignore` line and the `deploy` job in the
  same push. Otherwise each push deploys twice.

---

## The release rule (unchanged)

**Every push to `main` is a production deploy.** But a deploy is NOT a release:

- A bare `git push` of app code produces a **half-dark deploy** — and post-pipeline it's
  worse than half-dark: changed chunk hashes alter the SW precache list, so the SW updates
  and re-precaches **into the same cache namespace, non-atomically**, with no version
  signal — an undetectable mixed cache if interrupted.
- **App-code changes ship ONLY via** `./scripts/update-version.sh --auto --push --changelog`
  (bumps APP_VERSION + CACHE_VERSION, recomputes CSP hashes, commits, tags, pushes).
- Docs-only commits may be pushed directly — they deploy but change nothing users run.

---

## What `scripts/build-web.cjs` does

`npm run build:web` (or the CI deploy job automatically):

1. **Entry points = EVERY module** (`modules/**/*.js` + `miniCycle-main.js`, ~133) — not
   just dynamic-import targets, because the stable-path shims (below) must cover every
   module the production testing modal imports directly. A dynamic-import specifier scan
   still runs as **validation** (build fails loudly on unresolvable specifiers).
2. **Bundles with esbuild** — `format: esm`, `splitting: true`, `minify: true`,
   `keepNames: true`, `sourcemap: true`, target es2020. **The target lowers
   SYNTAX only — built-ins are never polyfilled**: `Object.hasOwn` or `.at()`
   ships verbatim and throws on browsers the feature gate admits (floor = the
   `?.`/`??` syntax canary + `globalThis`: Chrome 80 / Firefox 74 / Safari 13.1).
   Syntax at or below es2020 is exactly what the gate admits — `?.` and `??`
   ship verbatim too, which is why the gate probes them. `npm run validate:builtins` gates
   this in CI; see `docs/working-on-code/VALIDATION_GATES.md`.
   - **ALL hashed output lands under `dist/build/`**: entries as
     `build/[dir]/[name]-[hash].js`, shared chunks as `build/chunks/chunk-[hash].js`,
     and the CSS bundle as `build/styles/main-[hash].css`. One path prefix drives the
     netlify `immutable` header and the SW's cache-first branch.
   - `splitting` keeps shared code single-instance regardless of entry count.
3. **CSS bundle**: `styles/main.css` + its 44 `@import`s → one hashed file. The build
   strips `?v=` from `@import url()`s so esbuild can resolve them; `url()` assets rebase
   via file loaders with `assetNames: '[dir]/[name]'` (same paths as the static copy —
   no duplication). `critical.css` and `fonts.css` stay separate — see step 6.
4. **Module map**: appends `globalThis.__MC_MODULE_MAP = {…}` (source path → hashed URL)
   to `dist/version.js`, and injects the same map into the dist SW (markers) so the SW's
   **synthetic version.js fallback** carries it. The map is the ONLY indirection —
   importers reference source paths, only the map knows hashes, so there is no hash
   cascade. At runtime, `withV()` (coreBoot) resolves through the map and uses hashed
   URLs **BARE** — matching the SW precache key, which is what killed the `?v=`
   page-fetch vs precache double-fetch.
5. **Stable-path shims**: every module also gets a tiny `export * from '<hashed>'` file
   at its original `/modules/…` path so the **production testing modal's** direct
   source-path imports keep working. Shims are not precached.
6. **HTML rewrites** (dist copy only; inline **script** content byte-identical → CSP
   hashes stay valid):
   - `miniCycle-main.js` script src + all `main.css` hrefs → hashed `/build/` URLs
   - **`critical.css` and `fonts.css` are INLINED** as `<style>` blocks (their fetches
     were the render-blocking chain gating LCP; CSP allows inline styles). Their
     relative `url()`s are rebased to root-absolute.
   - The now-dead `@import`-children preload hints are stripped.
7. **SW injections** between marker comments in the dist copy: `BOOT_CRITICAL` (hashed
   entries + chunks), `CSS_FILES` (the hashed bundle), and `MODULE_MAP`. The hand lists
   in source are the DEV lists — do not remove any markers.

8. **Static copy pass** (`copyStatic`): every top-level `web/` entry **not** named in
   `COPY_EXCLUDE` is copied to `dist/` verbatim, recursively. This is
   **allow-everything-by-default** — a file dropped in `web/` becomes a public URL at the
   site root with nothing to stop it. ESLint does not see it, no `validate:*` gate covers
   it, and the build says nothing.
   - **Exclusions are `COPY_EXCLUDE` (exact names) plus any root `*.cjs`.** The `.js`
     filter in the same function applies only to the `modules/` sub-pass, and `.cjs` does
     not match `endsWith('.js')` regardless. Excluded by name: build/dep manifests,
     `eslint.config.js`, `jsconfig.json`, `lighthouserc.json`, `nginx-security.conf` —
     all read from the SOURCE tree by lint/CI, never fetched over HTTP. (`lhci autorun`
     runs with `working-directory: ./web`, so it reads `web/lighthouserc.json`.)
   - **`netlify.toml` and `_redirects` MUST keep shipping — do not "tidy" them into the
     exclusion list.** Netlify applies headers and redirects from the DEPLOYED files, so
     the dist copies are the live config: `netlify.toml` is the header authority (it
     carries the CSP), `_redirects` is the redirect authority. Nothing else catches their
     loss — `validate:cache` reads the SOURCE `web/netlify.toml`, and a site missing its
     CSP still loads fine, so a bad deploy would look healthy. `assertMustPublish()` runs
     right after the copy pass and fails the build instead.
   - **Path filters inside the copy** (logged as `⏭  not published: …`): `lite/tests/`
     and `lite/*.md` (Lite dev-only), and **`assets/images/screenshots/`** — the working
     screenshot folder (~1 GB, 839 files), which shipped and was public until Dec 2026.
     Images the site shows live in `assets/images/manual/` (the user manual) and
     `assets/images/app-screenshots/` (the install screenshots in `manifest.json` /
     `manifest-lite.json`); put a published image there, never in `screenshots/`.
   - **`tests/` IS published** (143 entries) — deliberately, on `test.minicycle.app` with
     its own CSP block in `netlify.toml`. `tests/` is the right home for test scaffolding,
     but it is not a private folder.
   - **HISTORY:** four throwaway Playwright probe scripts from the v2.458–2.459 Quick
     Actions audit were committed to `web/` root and published at the site root by this
     pass. Nothing caught it. The root `*.cjs` exclusion was added in response and logs
     each skip (`⏭  not published: …`) rather than dropping quietly — every legitimate
     `.cjs` lives in `scripts/` or `tests/`, both handled separately.

Output: ~133 entries + ~30 chunks + 1 CSS bundle, **3.4MB JS → ~1.47MB minified**.

### Boot-retry freshness (deliberate exception)

`orchestrator.js` keeps its `${vParam}` tail ON TOP of the mapped URL — the boot-retry
teardown depends on distinct URLs yielding fresh module instances. `vParam` is `''` on a
normal map-world boot (bare URLs) and `?v=<ver>.rN` on retries. `withV()` mirrors this
(bare normally; suffixed on retry, including offline retries — hashed files serve
cache-first from the SW regardless of query).

---

## Docs site (`docs.minicycle.app`)

`docs/` is excluded from the blanket static copy and published by a dedicated pass
(`copyDocs()` in `build-web.cjs`). Since July 31 2026 the docsify site is served on
**its own origin, `docs.minicycle.app`** (a host rewrite in `_redirects` maps the
subdomain onto `/docs/`; old `minicycle.app/docs/*` URLs 301 there). The move exists
for storage isolation: docsify's search plugin stores a multi-MB full-text index in
`localStorage`, and on the app origin it competed with user routines for the same
~5MB quota. The app additionally sweeps orphaned `docsify.*` keys at boot (uiBoot).

**Withheld from the published copy** — still in the repo, still on GitHub, just not on the
product domain:

| Withheld | Why |
|---|---|
| `archive/` | historical snapshots — large, deliberately stale |
| `future-work/` | unshipped plans |
| `incidents/` | internal postmortems |

Two things make a *partial* publish safe, and both are load-bearing:

1. **The sidebar is filtered.** docsify is client-side — it fetches `_sidebar.md` and every
   `.md` over HTTP at runtime. Copying a subset without filtering nav would render entries
   that 404. Sections left with no children are dropped entirely.
2. **Body links into withheld folders are repointed to GitHub.** Prose links (and the odd
   `../../../LICENSE` that escapes `docs/`) would otherwise dangle. The repo is public, so
   the reader still lands on the real document. ~65 links per build.

A **build gate** then walks every published `.md` and fails the build on any dead relative
link — a published nav entry that 404s is worse than no docs site at all.

> **History:** before July 19 2026 Netlify published the raw `web/` tree, so `/docs` worked
> by accident — the same accident that served `package.json` and `scripts/`. Making the
> build authoritative ended that, and `/docs` 404'd until this pass was added.


## Public metrics endpoint (`/stats.json`)

`writeStatsJson()` emits **`dist/stats.json`** — a public, CORS-enabled JSON feed of
project metrics served at `https://minicycle.app/stats.json`. There is no
`web/stats.json`; it exists only as build output, so it can never drift from the
artifact it describes.

**One counter, three surfaces.** Every number comes from `scripts/collect-stats.cjs`:

| Surface | Written by | Shows |
|---|---|---|
| `docs/PROJECT_STATS.md` | `update-version.sh` Stage 5B | human-readable table |
| `dist/stats.json` | this build pass | machine-readable JSON |
| sparkincreations.com | *fetches the endpoint* | homepage figures |

Before August 2026 each of those counted independently, so two public pages could
report different numbers for the same commit. Add a metric to `collect-stats.cjs`, never
to a consumer.

**Why the app origin and not `docs.minicycle.app`,** next to `PROJECT_STATS.md` where it
reads like it belongs: the docs host is a rewrite (`_redirects` maps the subdomain onto
`/docs/`) standing on a manual Netlify alias and a DNS CNAME, and its rule ordering has
broken once already (v2.344). A path-specific header's matching across that rewrite can't
be settled from config — only by deploying and probing. Since a missing
`Access-Control-Allow-Origin` shows up as a silent fetch failure on *someone else's*
site, the endpoint sits on the literal, unambiguous path. `PROJECT_STATS.md` links to it
instead.

Its header block lives in `web/netlify.toml` (`for = "/stats.json"`): CORS plus a
5-minute cache, because the `/*` catch-all would otherwise pin it for a year and freeze
consumers on stale figures. It is deliberately **not** in the SW precache — the app
itself never reads it.

> **Two decisions worth not re-litigating.** `docFiles` counts via `git ls-files`, not
> `find`: `find` ignores `.gitignore`, so a release cut locally published a different
> number than one cut from a clean clone (personal files, iCloud `<name> 2.md`
> duplicates). And the SparkinCreations homepage *fetches* this URL — it used to receive
> a copied file that needed its own commit and deploy in that repo, which got skipped,
> leaving the live page on v2.277 figures from July 3 while miniCycle shipped v2.416.
> Don't reintroduce a local copy as a fallback; a stale fallback reporting old numbers
> as current is the failure that replaced.


## Gotchas — learned the hard way, do not "simplify" these

1. **esbuild does NOT pass template dynamic imports through.** `` import(`./x.js?v=${V}`) ``
   becomes a compiled glob-map lookup that **throws "Module not found in bundle"** at runtime
   when the glob matched nothing (query strings never match files).
2. **`splitting` relocates code into chunks**, so RELATIVE runtime specifiers resolve to the
   wrong place from chunk files.
3. Therefore the build plugin rewrites every runtime specifier to a **root-absolute** path
   wrapped in a `(__MC_MODULE_MAP[abs] || <original form>)` expression — map hit wins, bare;
   miss falls back to the original `?v=` form (dev semantics).
4. **`minify` constant-folds `(0,'x')` and `String('x')` back into literals**, which esbuild
   then tries to bundle-resolve (and fails). Forms verified to survive: property-access
   expressions, templates containing a real `${expr}`, and `['x'].join('')`.
5. `keepNames: true` is mandatory — the DI layer string-matches export/class names.
6. Root-absolute specifiers assume the app is served at the **domain root**.
7. **Font-preload `crossorigin` is REQUIRED even same-origin** (miniCycle.html preloads
   poppins-400/500/600) or the preload is double-fetched and wasted.
8. **Anything you leave at the `web/` root gets published.** The copy pass (step 8 above)
   is an exclusion list, not an inclusion list. Scratch scripts belong in
   `tests/automated/probes/` (see its README) or outside the repo — never `web/` root.

---

## Verifying a build locally

```bash
npm run build:web                 # → web/dist/ in ~4s
npm run preview:dist              # serves dist/ on :8081  (or the miniCycle-dist launch config)
```

Then open it on a **fresh origin** (never-visited port or incognito — a previously-visited
origin's SW serves stale files and will gaslight you). Check: app boots, choice screen /
routing works, recurring panel + settings open (facade dynamic-import chains), testing modal
opens AND its direct module imports resolve (shim path — try a statically-only module like
diBase), no console errors, no 404s, **all `/build/` requests are BARE (no `?v=`)**. The
Boot Timing view (Settings → Testing) shows a NETWORK section — a healthy warm run reads
`networked 0 (0KB)`.

Full source test suite is unaffected by the pipeline and must stay green: `npm test`.

---

## Verifying a LIVE deploy — do not grep source paths

`curl`ing a source path on production tells you almost nothing, and it will
convince you a shipped change is missing. There are **three** layers between
`modules/utils/icons.js` and its code:

```
/modules/utils/icons.js              ~220–450 B  stable-path SHIM  (testing modal only)
   └─ /build/modules/utils/icons-<HASH>.js   ~220 B  re-export STUB
        └─ /build/chunks/chunk-<HASH>.js     ~28 KB  the actual code
```

Both upper layers return **200 with the right content-type**, so a naive check
looks like it worked and a `grep` for your new code finds nothing. Sep 2026: this
produced a false "the lightbulb icon did not ship" scare — the icon was in the
shared chunk the whole time. A second trap sits alongside it: esbuild **code-splits**,
so a module's own hashed file may contain nothing but re-exports, and its hash will
not change even when its source did.

**Verify like this instead:**

1. **Artifact shape first** (the CLAUDE.md rule) — HTML `src` points into `/build/`,
   `/package.json` 404s. This proves a real build, not a half-dark deploy.
2. **Version** — `curl -s https://minicycle.app/app | grep -o 'version.js?v=[0-9.]*'`
   (the app lives at `/app`; the root is the product page since Nov 2026).
3. **Content that lives in the HTML** — inlined `critical.css`, markup, labels. These
   are greppable directly and are the cheapest real evidence.
4. **Module code** — follow the chain, or skip it: open the page and assert the
   behaviour. A browser check is faster and more honest than three hops of `curl`.

**CI runs the first two for you, plus the redirect rules.** `npm run smoke:live`
(`scripts/smoke-live.cjs`) checks that `/` serves the product page, `/app` the built
app, `/minicycle` 301s to `/app`, an unknown path falls back to the app with a 404,
`/package.json` 404s, and (with `--expect-version`) that live `version.js` is this
checkout's version. The deploy job in `test.yml` runs it right after every upload,
and `.github/workflows/live-check.yml` runs it hourly. Dec 2 2026 is why: a Netlify
Git build slipped past `ignore = "exit 0"`, published v2.693 with no redirect rules
processed, and `/` and `/app` answered 404 for ~30 minutes while CI was green.
Netlify's builds are now also set to **Stopped** in the Netlify UI.

Boot modules are the exception: they resolve through `__MC_MODULE_MAP` in
`version.js` (`no-store`), so the map gives you their real hashed URLs directly:

```bash
curl -s "https://minicycle.app/version.js?v=$(date +%s)" | grep -o '"/modules/boot/[^"]*":"[^"]*"'
```

**Superseded hashes are purged.** After a deploy the previous build's hashed URLs
404 immediately (verified live). That is expected — it is also why an old service
worker still resident in a tab logs `CRITICAL: Failed to precache boot files`
during an upgrade; see the comment at that log in `service-worker.js`.

---

## Interactions to keep in mind

| System | Interaction |
|---|---|
| `update-version.sh` | Unchanged duties (versions, CSP hashes, tag, push) — but its `?v=` rewrites now matter for DEV only; prod cache identity is the content hash. Its push triggers the Netlify build. |
| CSP | Build never edits inline **script** content — script hashes stay valid. It DOES add inline `<style>` blocks (allowed: style-src has 'unsafe-inline') and rewrite attributes. |
| Service worker | Source SW = dev lists; dist SW = generated lists + MODULE_MAP. `/build/` paths get a cache-first immutable branch (a changed file always has a new name — mixed old/new module graphs are unrepresentable). First-install `controllerchange` does NOT reload (v2.308) — new visitors boot once. |
| Tests in production | `tests/` is copied into dist; direct source-path imports resolve via the stable-path shims. Source-invariant tests that grep un-minified code may fail on dist — known, acceptable. |
| Netlify functions | Untouched (`netlify/functions`, bundled by Netlify itself). |
| lite/ | Copied as-is (frozen, never bundled). |

## Remaining (optional) — see plan doc

Phase 4 `?v=`-guard cleanup in the SW (careful: dev still uses `?v=`) · CSS hand-purge
(~13KiB, risky with vocab-theme runtime classes) · old-device cold-trace re-measure.
