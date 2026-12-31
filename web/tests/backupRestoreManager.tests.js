/**
 * BackupRestoreManager Tests
 * Tests for modules/ui/backupRestoreManager.js
 */

import { setupTestEnvironment, createProtectedTest, installFakeExtension } from './testHelpers.js';
import { LIMITS } from '../modules/core/constants.js';

export async function runBackupRestoreManagerTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const mod = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>BackupRestoreManager Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('setBackupRestoreManagerDependencies is exported as a function', () => {
        if (typeof mod.setBackupRestoreManagerDependencies !== 'function') throw new Error('Missing export');
    });

    await test('neutralizeAppState is exported as a function', () => {
        if (typeof mod.neutralizeAppState !== 'function') throw new Error('Missing export');
    });

    await test('downloadBackupFile is exported as a function', () => {
        if (typeof mod.downloadBackupFile !== 'function') throw new Error('Missing export');
    });

    await test('isRoutineFile tells a single-routine export from a backup', () => {
        const yes = [{ name: 'Morning', title: 'Morning', tasks: [] }, { name: 'x', tasks: [{ id: 't', text: 'a' }] }];
        const no = [
            null, 'Morning', [], { hello: 'world' }, { name: 'Morning' }, { tasks: [] },
            { schemaVersion: '2.6', miniCycleData: '{}' },
            { name: 'x', tasks: [], miniCycleData: '{}' },
            { type: 'miniCycle-backup', name: 'x', tasks: [], keys: {} }
        ];
        yes.forEach((d) => { if (!mod.isRoutineFile(d)) throw new Error(`should be a routine file: ${JSON.stringify(d)}`); });
        no.forEach((d) => { if (mod.isRoutineFile(d)) throw new Error(`should not be a routine file: ${JSON.stringify(d)}`); });
    });

    await test('setupBackupButton is exported as a function', () => {
        if (typeof mod.setupBackupButton !== 'function') throw new Error('Missing export');
    });

    await test('setupRestoreButton is exported as a function', () => {
        if (typeof mod.setupRestoreButton !== 'function') throw new Error('Missing export');
    });

    await test('setupFactoryResetButton is exported as a function', () => {
        if (typeof mod.setupFactoryResetButton !== 'function') throw new Error('Missing export');
    });

    // Factory Reset offers to keep Lite's data (Dec 2026): what counts as Lite's.
    await test('isLiteStorageKey: Lite\'s listed keys and its prefix-only ones, never the app\'s', () => {
        for (const key of ['miniCycleLite', 'miniCycleLiteCycles', 'miniCycleLite_celebratedBadges', 'miniCycleLiteSound', 'miniCycleLiteSeenLook']) {
            if (!mod.isLiteStorageKey(key)) throw new Error(`${key} is Lite's`);
        }
        for (const key of ['miniCycleData', 'miniCycleForceFullVersion', 'miniCycle_backup_1', 'darkModeEnabled']) {
            if (mod.isLiteStorageKey(key)) throw new Error(`${key} is not Lite's`);
        }
    });

    await test('hasLiteData: true only while a Lite key holds something', () => {
        const saved = localStorage.getItem('miniCycleLite');
        try {
            localStorage.removeItem('miniCycleLite');
            const before = mod.hasLiteData();
            localStorage.setItem('miniCycleLite', '[]');
            if (!mod.hasLiteData()) throw new Error('a stored Lite list is Lite data');
            if (before && localStorage.getItem('miniCycleLiteCycles') === null && localStorage.getItem('miniCycleLiteMode') === null) {
                throw new Error('with no Lite key set it should be false');
            }
        } finally {
            if (saved === null) localStorage.removeItem('miniCycleLite'); else localStorage.setItem('miniCycleLite', saved);
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚙️ DI Setup</h4>';

    await test('injected AppState is used by neutralizeAppState', () => {
        // Prove DI takes effect (not just no-throw): neutralizeAppState mutates the
        // injected AppState to stop auto-save during destructive operations.
        const appState = { data: { routine: {} }, isDirty: true, isInitialized: true };
        mod.setBackupRestoreManagerDependencies({
            AppState: appState,
            showNotification: () => {},
            showConfirmationModal: () => {},
            safeAddEventListener: () => {}
        });
        mod.neutralizeAppState();
        if (appState.data !== null) throw new Error('neutralizeAppState should null the injected AppState.data');
        if (appState.isDirty !== false) throw new Error('neutralizeAppState should clear isDirty');
        if (appState.isInitialized !== false) throw new Error('neutralizeAppState should clear isInitialized');
    });

    await test('setBackupRestoreManagerDependencies accepts an object without throwing', () => {
        // Call after mock deps are set (above) so required deps are already satisfied
        mod.setBackupRestoreManagerDependencies({});
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⚠️ Error Handling</h4>';

    await test('setBackupRestoreManagerDependencies handles null gracefully', () => {
        try {
            mod.setBackupRestoreManagerDependencies(null);
        } catch (e) {
            // Acceptable to throw on null — should not crash the module
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">💾 Backup export — in-memory snapshot</h4>';

    function makeExportableState(taskCount) {
        const tasks = [];
        for (let i = 0; i < taskCount; i++) {
            tasks.push({ id: `t${i + 1}`, text: `Task ${i + 1}`, completed: false });
        }
        return {
            schemaVersion: '2.6',
            metadata: { version: '2.5', schemaVersion: '2.6', lastModified: Date.now(), createdAt: Date.now() },
            settings: {},
            data: { routine: {
                    kitchen: {
                        id: 'kitchen',
                        title: 'Kitchen',
                        tasks,
                        cycleCount: 0,
                        recurringTemplates: {},
                        history: { events: [], maxEvents: 100 },
                        clearedTasks: { entries: [], totalCleared: 0, autoPruneEnabled: false }
                    }
                }
            },
            appState: { activeRoutineId: 'kitchen' },
            userProgress: {},
            achievements: { unlocked: [], seen: {} }
        };
    }

    function captureBackupDownload(run) {
        let payloadText = null;
        const OrigBlob = window.Blob;
        const origClick = HTMLAnchorElement.prototype.click;
        const origCreate = URL.createObjectURL;
        const origRevoke = URL.revokeObjectURL;
        window.Blob = function (parts, opts) {
            if (parts && typeof parts[0] === 'string') payloadText = parts[0];
            return new OrigBlob(parts, opts);
        };
        URL.createObjectURL = () => 'blob:backup-test';
        URL.revokeObjectURL = () => {};
        HTMLAnchorElement.prototype.click = () => {};
        try {
            run();
            return payloadText;
        } finally {
            window.Blob = OrigBlob;
            HTMLAnchorElement.prototype.click = origClick;
            URL.createObjectURL = origCreate;
            URL.revokeObjectURL = origRevoke;
        }
    }

    function wireExportDeps(liveState, { forceSave = () => {} } = {}) {
        mod.setBackupRestoreManagerDependencies({
            AppState: {
                isReady: () => true,
                get: () => liveState,
                forceSave,
                update: () => {}
            },
            showNotification: () => {},
            showConfirmationModal: () => {},
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            AppMeta: { version: '2.523' }
        });
    }

    await test('export includes in-memory edits when localStorage is stale after a quota failure', () => {
        const live = makeExportableState(4);
        const stale = makeExportableState(3);
        localStorage.setItem('miniCycleData', JSON.stringify(stale));

        // Production-shaped quota flush. The real forceSave() is async AND never
        // throws: save() catches QuotaExceededError, raises the persistent
        // storage-full warning and returns (appState.js _handleQuotaError), so
        // the store is simply left at its last-accepted document. A synchronous
        // throw here would exercise a path production cannot reach — it only
        // ever hit the try/catch that used to wrap this call.
        wireExportDeps(live, { forceSave: async () => { /* write rejected; storage untouched */ } });

        const raw = captureBackupDownload(() => {
            if (mod.downloadBackupFile({ skipNamePrompt: true }) !== true) {
                throw new Error('downloadBackupFile should still initiate on quota flush failure');
            }
        });
        if (!raw) throw new Error('no backup blob was created');
        const file = JSON.parse(raw);
        const inner = JSON.parse(file.miniCycleData);
        const stored = JSON.parse(localStorage.getItem('miniCycleData'));
        if (stored.data.routine.kitchen.tasks.length !== 3) {
            throw new Error('fixture: localStorage should remain at the pre-quota 3-task document');
        }
        if (inner.data.routine.kitchen.tasks.length !== 4) {
            throw new Error(`backup used stale storage (${inner.data.routine.kitchen.tasks.length} tasks) instead of live AppState`);
        }
    });

    await test('export succeeds from memory when no previous stored document exists', () => {
        localStorage.removeItem('miniCycleData');
        const live = makeExportableState(4);
        wireExportDeps(live, { forceSave: async () => { /* quota; nothing reaches storage */ } });

        const raw = captureBackupDownload(() => {
            mod.downloadBackupFile({ skipNamePrompt: true });
        });
        if (!raw) throw new Error('no backup blob was created with empty localStorage');
        const inner = JSON.parse(JSON.parse(raw).miniCycleData);
        if (inner.data.routine.kitchen.tasks.length !== 4) {
            throw new Error('empty localStorage should not block an in-memory export');
        }
        if (localStorage.getItem('miniCycleData') !== null) {
            throw new Error('export must not require writing localStorage first');
        }
    });

    await test('healthy-storage export still serializes live AppState (pending edits)', () => {
        const live = makeExportableState(4);
        const stale = makeExportableState(3);
        localStorage.setItem('miniCycleData', JSON.stringify(stale));
        wireExportDeps(live, { forceSave: () => {} });

        const raw = captureBackupDownload(() => {
            mod.downloadBackupFile({ skipNamePrompt: true });
        });
        const inner = JSON.parse(JSON.parse(raw).miniCycleData);
        if (inner.data.routine.kitchen.tasks.length !== 4) {
            throw new Error('healthy flush path still must snapshot live state, not leftover storage');
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📁 Backup — save where the user chooses (saveBackupFileAs)</h4>';

    // Swap window.showSaveFilePicker for the duration of `run` (headless Chromium
    // has the real one, which would open a native dialog and hang the suite).
    async function withSavePicker(picker, run) {
        const had = Object.prototype.hasOwnProperty.call(window, 'showSaveFilePicker');
        const orig = window.showSaveFilePicker;
        if (picker === null) delete window.showSaveFilePicker; else window.showSaveFilePicker = picker;
        try { return await run(); }
        finally { if (had) window.showSaveFilePicker = orig; else delete window.showSaveFilePicker; }
    }
    // Async twin of captureBackupDownload: records what the <a download> fallback would ship.
    async function captureBackupDownloadAsync(run) {
        let payloadText = null; let clicked = 0;
        const OrigBlob = window.Blob, origClick = HTMLAnchorElement.prototype.click;
        const origCreate = URL.createObjectURL, origRevoke = URL.revokeObjectURL;
        window.Blob = function (parts, opts) { if (parts && typeof parts[0] === 'string') payloadText = parts[0]; return new OrigBlob(parts, opts); };
        URL.createObjectURL = () => 'blob:backup-test'; URL.revokeObjectURL = () => {};
        HTMLAnchorElement.prototype.click = () => { clicked++; };
        try { const result = await run(); return { result, payloadText, clicked }; }
        finally { window.Blob = OrigBlob; HTMLAnchorElement.prototype.click = origClick; URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke; }
    }
    const abortError = () => { const e = new Error('The user aborted a request.'); e.name = 'AbortError'; return e; };

    // Dec 2026 review: the name used toISOString(), the UTC day, so an evening
    // backup west of UTC was named for tomorrow. 23:30 and 00:30 local are the
    // two edges where some offset disagrees with UTC.
    await test('backup names carry the local calendar day, not the UTC one', async () => {
        for (const [h, m] of [[23, 30], [0, 30]]) {
            const when = new Date(2026, 11, 10, h, m);
            const name = mod.defaultBackupName(when);
            if (name !== 'mini-cycle-backup-2026-12-10') throw new Error(`${h}:${m} local was named "${name}"`);
        }
    });

    await test('with a Save dialog: writes the backup to the chosen file, suggests a .json name, records the timestamp', async () => {
        let stamped = null; let pickerOpts = null; const written = [];
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(2), forceSave: () => {}, update: (fn) => { const st = { settings: {} }; fn(st); stamped = st.settings.lastFileBackupTimestamp; } },
            showNotification: () => {}, showConfirmationModal: () => {}, safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.583' }
        });
        const picker = async (opts) => { pickerOpts = opts; return { name: 'my-routines.json', createWritable: async () => ({ write: async (b) => { written.push(b); }, close: async () => {} }) }; };
        const { result, clicked } = await captureBackupDownloadAsync(() => withSavePicker(picker, () => mod.saveBackupFileAs()));
        if (result !== 'saved') throw new Error(`expected 'saved', got ${JSON.stringify(result)}`);
        if (!pickerOpts || !/\.json$/.test(pickerOpts.suggestedName)) throw new Error('suggestedName should end in .json: ' + JSON.stringify(pickerOpts));
        if (!pickerOpts.types?.[0]?.accept?.['application/json']) throw new Error('dialog should filter to JSON files');
        if (written.length !== 1) throw new Error(`expected one write to the chosen file, got ${written.length}`);
        const parsed = JSON.parse(await written[0].text());
        if (!parsed.miniCycleData || parsed.backupMetadata?.version !== '2.583') throw new Error('written file is not a miniCycle backup: ' + JSON.stringify(parsed).slice(0, 120));
        if (clicked !== 0) throw new Error('must not ALSO trigger the download fallback');
        if (!stamped) throw new Error('lastFileBackupTimestamp not recorded');
    });

    await test("closing the Save dialog returns 'cancelled': no file, no download fallback, no timestamp", async () => {
        let stamped = false;
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => { stamped = true; } },
            showNotification: () => {}, showConfirmationModal: () => {}, safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.583' }
        });
        const { result, clicked, payloadText } = await captureBackupDownloadAsync(() => withSavePicker(async () => { throw abortError(); }, () => mod.saveBackupFileAs()));
        if (result !== 'cancelled') throw new Error(`expected 'cancelled', got ${JSON.stringify(result)}`);
        if (clicked !== 0 || payloadText !== null) throw new Error('a declined dialog must not fall back to a download');
        if (stamped) throw new Error('a cancelled backup must not record a timestamp');
    });

    await test('a Save dialog that fails for any other reason falls back to the plain download', async () => {
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {} },
            showNotification: () => {}, showConfirmationModal: () => {}, safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.583' }
        });
        const { result, clicked, payloadText } = await captureBackupDownloadAsync(() => withSavePicker(async () => { throw new TypeError('not allowed in this context'); }, () => mod.saveBackupFileAs()));
        if (result !== 'saved') throw new Error(`expected 'saved' via download, got ${JSON.stringify(result)}`);
        if (clicked !== 1 || !payloadText) throw new Error('the download fallback did not run');
    });

    await test('without a Save dialog (Safari/Firefox): downloads, same as before', async () => {
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {} },
            showNotification: () => {}, showConfirmationModal: () => {}, safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.583' }
        });
        const { result, clicked } = await captureBackupDownloadAsync(() => withSavePicker(null, () => mod.saveBackupFileAs()));
        if (result !== 'saved' || clicked !== 1) throw new Error(`expected a download, got result=${JSON.stringify(result)} clicks=${clicked}`);
    });

    await test('Backup All button: opens the Save dialog and skips the in-app name prompt', async () => {
        let prompts = 0; let pickerCalls = 0;
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {} },
            showNotification: () => {}, showConfirmationModal: () => {}, showPromptModal: () => { prompts++; },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.598' }
        });
        let btn = document.getElementById('backup-mini-cycles');
        if (!btn) { btn = document.createElement('button'); btn.id = 'backup-mini-cycles'; document.body.appendChild(btn); }
        mod.setupBackupButton();   // idempotent — binds once for both clicks below
        const picker = async () => { pickerCalls++; return { name: 'chosen.json', createWritable: async () => ({ write: async () => {}, close: async () => {} }) }; };
        const { clicked } = await captureBackupDownloadAsync(() => withSavePicker(picker, async () => { btn.click(); await new Promise(r => setTimeout(r, 30)); }));
        if (pickerCalls !== 1) throw new Error(`the button should open the Save dialog once, opened ${pickerCalls}`);
        if (prompts !== 0) throw new Error('with a Save dialog the in-app name prompt is a second question — it must not show');
        if (clicked !== 0) throw new Error('must not ALSO download');
    });

    await test('Backup All button without a Save dialog: asks for a name in-app, then downloads (unchanged behaviour)', async () => {
        let promptOpts = null;
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {} },
            showNotification: () => {}, showConfirmationModal: () => {}, showPromptModal: (opts) => { promptOpts = opts; },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.598' }
        });
        const btn = document.getElementById('backup-mini-cycles');
        const { clicked: before } = await captureBackupDownloadAsync(() => withSavePicker(null, async () => { btn.click(); await new Promise(r => setTimeout(r, 30)); }));
        if (!promptOpts) throw new Error('without a Save dialog the name prompt must open');
        if (before !== 0) throw new Error('nothing downloads until the prompt is answered');
        const { clicked, payloadText } = await captureBackupDownloadAsync(async () => { promptOpts.callback('my-backup'); });
        if (clicked !== 1 || !payloadText) throw new Error('answering the prompt must download the file');
    });

    // Swap globalThis.Capacitor for the duration of `run` — the bridge reads it
    // through isNativeApp() / isPluginAvailable() / Plugins[name].
    async function withCapacitor(stub, run) {
        const had = Object.prototype.hasOwnProperty.call(globalThis, 'Capacitor');
        const orig = globalThis.Capacitor;
        globalThis.Capacitor = stub;
        try { return await run(); }
        finally { if (had) globalThis.Capacitor = orig; else delete globalThis.Capacitor; }
    }
    const nativeStub = ({ onWrite, onShare, onSaveAs, platform = 'ios' }) => ({
        isNativePlatform: () => true, getPlatform: () => platform,
        // The SaveAs plugin is app-local to the Android shell: present only when a
        // stub supplies it, exactly as isPluginAvailable() reports on device.
        isPluginAvailable: (name) => name !== 'SaveAs' || typeof onSaveAs === 'function',
        Plugins: {
            SaveAs: { saveFile: async (o) => onSaveAs(o) },
            Filesystem: { writeFile: async (o) => { onWrite(o); return { uri: 'file:///cache/' + o.path }; }, getUri: async (o) => ({ uri: 'file:///cache/' + o.path }) },
            Share: { share: async (o) => onShare(o) },
        },
    });

    await test('iPhone / Android app: Backup All goes to the share sheet (Save to Files) — no download, no name prompt, timestamp on success', async () => {
        let prompts = 0; let stamped = null; let written = null; let shared = null; const notes = [];
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(2), forceSave: () => {}, update: (fn) => { const st = { settings: {} }; fn(st); stamped = st.settings.lastFileBackupTimestamp; } },
            showNotification: (msg, type) => { notes.push(type); }, showConfirmationModal: () => {}, showPromptModal: () => { prompts++; },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.599' }
        });
        const btn = document.getElementById('backup-mini-cycles');
        const stub = nativeStub({ onWrite: (o) => { written = o; }, onShare: (o) => { shared = o; } });
        const { clicked } = await captureBackupDownloadAsync(() => withCapacitor(stub, () => withSavePicker(null, async () => { btn.click(); await new Promise(r => setTimeout(r, 50)); })));
        if (!written || !/^mini-cycle-backup-\d{4}-\d{2}-\d{2}\.json$/.test(written.path)) throw new Error('expected the dated backup written for sharing, got ' + JSON.stringify(written && written.path));
        const parsed = JSON.parse(written.data);
        if (!parsed.miniCycleData || parsed.backupMetadata?.version !== '2.599') throw new Error('shared file is not a miniCycle backup');
        if (!shared || !Array.isArray(shared.files) || shared.files[0] !== 'file:///cache/' + written.path) throw new Error('share sheet did not receive the written file: ' + JSON.stringify(shared));
        if (clicked !== 0) throw new Error('must not ALSO click a download the WebView would drop');
        if (prompts !== 0) throw new Error('the share sheet names and places the file — no in-app name prompt');
        if (!stamped || !notes.includes('success')) throw new Error('a completed share must record the timestamp and say so');
    });

    await test('Android app: Backup All opens the system Save As dialog; a chosen location gets the backup and the timestamp', async () => {
        let asked = null; let written = 0; let stamped = null;
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: (fn) => { const st = { settings: {} }; fn(st); stamped = st.settings.lastFileBackupTimestamp; } },
            showNotification: () => {}, showConfirmationModal: () => {}, showPromptModal: () => {},
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.601' }
        });
        const stub = nativeStub({ platform: 'android', onSaveAs: (o) => { asked = o; return { saved: true, uri: 'content://docs/42' }; }, onWrite: () => { written++; }, onShare: () => { written++; } });
        const { result, clicked } = await captureBackupDownloadAsync(() => withCapacitor(stub, () => withSavePicker(null, () => mod.saveBackupFileAs())));
        if (result !== 'saved') throw new Error(`expected 'saved', got ${JSON.stringify(result)}`);
        if (!asked || !/^mini-cycle-backup-.*\.json$/.test(asked.fileName) || !asked.data.includes('miniCycleData')) throw new Error('the dialog must be offered the dated backup: ' + JSON.stringify(asked && asked.fileName));
        if (written !== 0 || clicked !== 0) throw new Error('a chosen location must not ALSO write to Documents, share, or download');
        if (!stamped) throw new Error('a saved backup records the timestamp');
    });

    await test('Android app: backing out of the Save As dialog is an answer — nothing written anywhere, cancelled reported', async () => {
        let elsewhere = 0; let stamped = false;
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => { stamped = true; } },
            showNotification: () => {}, showConfirmationModal: () => {}, showPromptModal: () => {},
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.601' }
        });
        const stub = nativeStub({ platform: 'android', onSaveAs: () => ({ cancelled: true }), onWrite: () => { elsewhere++; }, onShare: () => { elsewhere++; } });
        const { result, clicked } = await captureBackupDownloadAsync(() => withCapacitor(stub, () => withSavePicker(null, () => mod.saveBackupFileAs())));
        if (result !== 'cancelled') throw new Error(`expected 'cancelled', got ${JSON.stringify(result)} — the factory reset would wipe without a backup`);
        if (elsewhere !== 0 || clicked !== 0 || stamped) throw new Error('a declined dialog must not fall through to Documents, the share sheet, a download, or a timestamp');
    });

    await test('Android app without the SaveAs plugin: Backup All writes to the public Documents folder — no share sheet — and says where it went', async () => {
        let written = null; let shared = 0; let stamped = null; const msgs = [];
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: (fn) => { const st = { settings: {} }; fn(st); stamped = st.settings.lastFileBackupTimestamp; } },
            showNotification: (msg) => { msgs.push(msg); }, showConfirmationModal: () => {}, showPromptModal: () => {},
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.601' }
        });
        const stub = nativeStub({ platform: 'android', onWrite: (o) => { written = o; }, onShare: () => { shared++; } });
        const { result, clicked } = await captureBackupDownloadAsync(() => withCapacitor(stub, () => withSavePicker(null, () => mod.saveBackupFileAs())));
        if (result !== 'saved') throw new Error(`expected 'saved', got ${JSON.stringify(result)}`);
        if (!written || written.directory !== 'DOCUMENTS') throw new Error('expected a write into the public Documents folder, got ' + JSON.stringify(written && { path: written.path, directory: written.directory }));
        if (shared !== 0) throw new Error('Android must not open the share sheet when the write succeeded');
        if (clicked !== 0) throw new Error('must not click a download the WebView would drop');
        if (!stamped) throw new Error('a saved backup records the timestamp');
        if (!msgs.some(m => m.includes('Documents/') && m.includes(written.path))) throw new Error('the notice must name the file in Documents, got ' + JSON.stringify(msgs));
    });

    await test('Android app without the SaveAs plugin: if Documents refuses the write (Android 10), the share sheet is still offered', async () => {
        let shared = null;
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {} },
            showNotification: () => {}, showConfirmationModal: () => {}, showPromptModal: () => {},
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.601' }
        });
        const stub = nativeStub({ platform: 'android', onWrite: (o) => { if (o.directory === 'DOCUMENTS') throw new Error('EACCES'); }, onShare: (o) => { shared = o; } });
        const { result } = await captureBackupDownloadAsync(() => withCapacitor(stub, () => withSavePicker(null, () => mod.saveBackupFileAs())));
        if (result !== 'saved' || !shared) throw new Error(`expected the share-sheet fallback, got result=${JSON.stringify(result)} shared=${!!shared}`);
    });

    await test('native app: a dismissed share sheet records nothing, says nothing, and reports cancelled to the factory reset', async () => {
        let stamped = false; const notes = [];
        mod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => { stamped = true; } },
            showNotification: (msg, type) => { notes.push(type); }, showConfirmationModal: () => {}, showPromptModal: () => {},
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn), AppMeta: { version: '2.599' }
        });
        const stub = nativeStub({ onWrite: () => {}, onShare: async () => { throw new Error('Share canceled'); } });
        const { result, clicked } = await captureBackupDownloadAsync(() => withCapacitor(stub, () => withSavePicker(null, () => mod.saveBackupFileAs())));
        if (result !== 'cancelled') throw new Error(`expected 'cancelled', got ${JSON.stringify(result)} — the reset would wipe without a backup`);
        if (stamped || notes.includes('success')) throw new Error('a dismissed sheet must not record a timestamp or claim success');
        if (clicked !== 0) throw new Error('a dismissed sheet must not fall back to a download');
    });

    await test('REGRESSION: factory reset cancels the reminders and due-day notifications the phone holds, before deleting anything', async () => {
        // The phone apps schedule notifications ahead; the phone keeps them
        // through anything the app deletes. The reset wiped everything else and
        // left those, so the phone kept delivering reminders after a reset.
        const cancelled = [];
        const stub = {
            isNativePlatform: () => true,
            isPluginAvailable: () => true,
            registerPlugin: () => ({ cancel: async ({ notifications }) => { cancelled.push(notifications.map(n => n.id)); } })
        };
        await withCapacitor(stub, () => mod.cancelScheduledNotifications());
        const reminderIds = cancelled.find(ids => ids[0] === 100001) || [];
        const dueDateIds = cancelled.find(ids => ids[0] !== 100001) || [];
        if (reminderIds.length !== LIMITS.NATIVE_REMINDER_SCHEDULE_MAX) {
            throw new Error(`reminder series not cancelled: ${JSON.stringify(cancelled)}`);
        }
        if (dueDateIds.length !== LIMITS.NATIVE_DUE_DATE_SCHEDULE_MAX) {
            throw new Error(`due-day notifications not cancelled: ${JSON.stringify(cancelled)}`);
        }

        // ...and the reset runs it first. Running the real reset here would wipe
        // and reload the test page, so this reads the order from the source.
        const src = await (await fetch('/modules/ui/backupRestoreManager.js', { cache: 'no-store' })).text();
        const body = src.slice(src.indexOf('const runFactoryReset = async'));
        const cancelAt = body.indexOf('await cancelScheduledNotifications()');
        const wipeAt = Math.min(body.indexOf('neutralizeAppState()'), body.indexOf('localStorage.removeItem'));
        if (cancelAt < 0 || cancelAt > wipeAt) {
            throw new Error('runFactoryReset must await cancelScheduledNotifications() before it deletes anything');
        }
    });

    // The Chrome extension hands its reminder and due-date moments to Chrome,
    // with each notice's words (task names included). The reset cancelled the
    // phone's and left these to the next boot, so closing the side panel
    // between the wipe and the reload left Chrome holding them.
    await test('factory reset also clears the reminders and due-day notices the Chrome extension scheduled with Chrome', async () => {
        const ext = installFakeExtension();
        try {
            const soon = Date.now() + 60 * 60 * 1000;
            for (const kind of ['reminder', 'dueDate']) {
                ext.alarms.set(`minicycle:${kind}:${soon}`, soon);
                ext.store[`minicycleNotify:${kind}`] = { tag: null, items: [{ at: soon, title: 'Due today', body: 'Pay rent' }] };
            }
            ext.alarms.set('somebody-else', soon);   // not ours: must be left alone
            await mod.cancelScheduledNotifications();
            const left = Array.from(ext.alarms.keys());
            if (left.length !== 1 || left[0] !== 'somebody-else') throw new Error(`alarms left: ${JSON.stringify(left)}`);
            if (Object.keys(ext.store).length !== 0) throw new Error(`notice text left in storage: ${JSON.stringify(ext.store)}`);
        } finally { ext.restore(); }
    });

    await test('factory reset: cancelling scheduled notifications does nothing, and does not throw, on the plain web', async () => {
        if (globalThis.chrome && globalThis.chrome.runtime && globalThis.chrome.runtime.id) return;   // a real extension page: not this case
        const result = await mod.cancelScheduledNotifications();
        if (result !== undefined) throw new Error(`expected no result, got ${JSON.stringify(result)}`);
    });

    await test('factory reset: cancelling the Save dialog deletes nothing and says so without an error tone', async () => {
        const origSWGetRegs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations;
        const origCachesKeys = (typeof window.caches !== 'undefined') && window.caches.keys;
        const origIdbDelete = indexedDB.deleteDatabase;
        if (origSWGetRegs) navigator.serviceWorker.getRegistrations = async () => [];
        if (origCachesKeys) window.caches.keys = async () => [];
        let idbDeleteCalled = false;
        indexedDB.deleteDatabase = () => { idbDeleteCalled = true; const req = {}; setTimeout(() => { if (req.onsuccess) req.onsuccess({}); }, 0); return req; };
        localStorage.setItem('miniCycleData', JSON.stringify({ x: 1 }));
        const resetBtn = document.createElement('button');
        resetBtn.id = 'factory-reset';   // DOM_IDS.FACTORY_RESET
        document.body.appendChild(resetBtn);
        const notifications = [];
        let confirmPromise = null;
        const resetMod = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-resetcancel`);
        resetMod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {}, reload: () => {} },
            showNotification: (msg, type) => { notifications.push({ msg: String(msg), type }); },
            showConfirmationModal: (opts) => { confirmPromise = opts.callback(true); },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            appInit: { runInitialSetup: async () => {} },
            closeAllModals: () => {}, hideMainMenu: () => {}, showLoader: () => {}, hideLoader: () => {}
        });
        try {
            await withSavePicker(async () => { throw abortError(); }, async () => {
                resetMod.setupFactoryResetButton();
                resetBtn.click();
                await confirmPromise;
            });
            if (localStorage.getItem('miniCycleData') === null) throw new Error('a cancelled backup must NOT wipe data');
            if (idbDeleteCalled) throw new Error('a cancelled backup must not reach IndexedDB deletion');
            if (notifications.some(n => n.type === 'error')) throw new Error('declining the dialog is not an error: ' + JSON.stringify(notifications));
            if (!notifications.some(n => n.type === 'info' && /nothing was deleted/i.test(n.msg))) throw new Error('user should be told nothing was deleted: ' + JSON.stringify(notifications));
        } finally {
            indexedDB.deleteDatabase = origIdbDelete;
            if (origSWGetRegs) navigator.serviceWorker.getRegistrations = origSWGetRegs;
            if (origCachesKeys) window.caches.keys = origCachesKeys;
            resetBtn.remove();
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">♻️ Restore — both backup formats</h4>';

    // The app writes TWO backup shapes and, until v2.506, each restore entry point
    // accepted only one of them: Settings took Create Backup's
    // { schemaVersion, miniCycleData }, the first-run screen took the pre-boot
    // rescue screen's { type:'miniCycle-backup', keys:{...} }, and neither took the
    // other's. A user's own backup was rejected on the first-run screen while
    // restoring fine from Settings — reported from a phone, invisible to every test.
    await test('Settings restore accepts a pre-boot rescue-screen backup ({ type, keys })', async () => {
        const inner = JSON.stringify({
            schemaVersion: '2.6',
            metadata: { version: '2.5', schemaVersion: '2.6', lastModified: Date.now(), createdAt: Date.now() },
            settings: { onboardingCompleted: true },
            data: { routine: { rescued: { id: 'rescued', title: 'Rescued Routine', tasks: [], cycleCount: 2,
                recurringTemplates: {}, history: { events: [], maxEvents: 100 },
                clearedTasks: { entries: [], totalCleared: 0, autoPruneEnabled: false } } } },
            appState: { activeRoutineId: 'rescued' },
            userProgress: { cyclesCompleted: 2 },
            achievements: { unlocked: [], seen: {} }
        });
        const rescueFile = JSON.stringify({
            type: 'miniCycle-backup',
            appVersion: '2.5',
            exportedAt: new Date().toISOString(),
            keys: {
                miniCycleData: inner,
                currentTheme: 'dark-ocean',
                // Not a key any exporter collects — must NOT be written back, so a
                // hand-edited file can't use restore to set arbitrary storage.
                evilKey: 'should-not-land'
            }
        });

        localStorage.removeItem('miniCycleData');
        localStorage.removeItem('currentTheme');
        localStorage.removeItem('evilKey');

        const notes = [];
        let undoCleared = false;
        mod.setBackupRestoreManagerDependencies({
            AppState: { get: () => ({}), forceSave: () => {} },
            showNotification: (msg) => notes.push(String(msg)),
            // Confirm both prompts: the restore itself, and the "no safety backup" one
            // that fires because BackupManager is absent here.
            showConfirmationModal: ({ callback }) => callback(true),
            safeAddEventListener: (el, ev, fn, opts) => el.addEventListener(ev, fn, opts),
            clearAllUndoHistory: async () => { undoCleared = true; }
        });

        const btn = document.createElement('button');
        btn.id = 'restore-mini-cycles';   // DOM_IDS.RESTORE_MINI_CYCLES
        document.body.appendChild(btn);

        try {
            mod.setupRestoreButton();
            btn.click();

            const input = document.getElementById('import-cycle-file-input');
            if (!input) throw new Error('restore file input was never created');

            const dt = new DataTransfer();
            dt.items.add(new File([rescueFile], 'rescue.json', { type: 'application/json' }));
            input.files = dt.files;
            input.dispatchEvent(new Event('change'));

            // FileReader + the confirm chain are async; poll rather than fixed-sleep.
            for (let i = 0; i < 60 && localStorage.getItem('miniCycleData') === null; i++) {
                await new Promise(r => setTimeout(r, 50));
            }

            const restored = localStorage.getItem('miniCycleData');
            if (restored !== inner) {
                throw new Error(`miniCycleData not restored from the rescue payload (got ${restored === null ? 'null' : 'different content'})`);
            }
            if (localStorage.getItem('currentTheme') !== 'dark-ocean') {
                throw new Error(`theme key beside miniCycleData was dropped (got ${localStorage.getItem('currentTheme')})`);
            }
            if (localStorage.getItem('evilKey') !== null) {
                throw new Error('a key no exporter collects was written back — the restorable-key filter is not applied');
            }
            // Per-routine undo snapshots cannot undo a whole-document restore; they
            // would half-revert one routine. The stack must be cleared before the write.
            if (!undoCleared) throw new Error('undo history was not cleared before the file restore');
        } finally {
            btn.remove();
            document.getElementById('import-cycle-file-input')?.remove();
        }
    });

    // The pre-2.5 migration was retired Sep 2026 (SCHEMA_2_6_PLAN.md). A legacy
    // backup file must get the same message as any unreadable file — and must not
    // touch current data. The old branch DELETED miniCycleData before converting.
    await test('Settings restore survives a refused write (storage full): says so, keeps the old data, re-arms', async () => {
        // The restore neutralises AppState, then writes the document. A quota
        // error on that write used to escape the confirmation callback: the
        // promise never settled, state stayed neutralised, the app sat dead.
        const previous = JSON.stringify({ schemaVersion: '2.6', data: { routine: {} }, appState: {}, settings: {} });
        localStorage.setItem('miniCycleData', previous);
        const inner = JSON.stringify({
            schemaVersion: '2.6',
            metadata: { version: '2.5', schemaVersion: '2.6', lastModified: Date.now(), createdAt: Date.now() },
            settings: { onboardingCompleted: true },
            data: { routine: { r1: { id: 'r1', title: 'Big', tasks: [], cycleCount: 0,
                recurringTemplates: {}, history: { events: [], maxEvents: 100 },
                clearedTasks: { entries: [], totalCleared: 0, autoPruneEnabled: false } } } },
            appState: { activeRoutineId: 'r1' }, userProgress: {}, achievements: { unlocked: [], seen: {} }
        });
        const file = JSON.stringify({ type: 'miniCycle-backup', appVersion: '2.5', exportedAt: new Date().toISOString(), keys: { miniCycleData: inner } });
        const notes = [];
        // A separate module instance: setupRestoreButton() wires once per module
        // (_initialized.restoreButton), and the rescue test above used this one's.
        const fresh = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-quota`);
        fresh.setBackupRestoreManagerDependencies({
            AppState: { get: () => ({}), forceSave: () => {}, reload: async () => {} },
            showNotification: (msg) => notes.push(String(msg)),
            showConfirmationModal: ({ callback }) => callback(true),
            safeAddEventListener: (el, ev, fn, opts) => el.addEventListener(ev, fn, opts),
            clearAllUndoHistory: async () => {}
        });
        const realSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (key === 'miniCycleData' && value === inner) {
                const err = new Error('quota'); err.name = 'QuotaExceededError'; throw err;
            }
            return realSetItem.call(this, key, value);
        };
        const btn = document.createElement('button');
        btn.id = 'restore-mini-cycles';
        document.body.appendChild(btn);
        try {
            fresh.setupRestoreButton();
            btn.click();
            const input = document.getElementById('import-cycle-file-input');
            if (!input) throw new Error('restore file input was never created');
            const dt = new DataTransfer();
            dt.items.add(new File([file], 'full.json', { type: 'application/json' }));
            input.files = dt.files;
            input.dispatchEvent(new Event('change'));
            for (let i = 0; i < 60 && !notes.some(n => /storage is full/i.test(n)); i++) {
                await new Promise(r => setTimeout(r, 50));
            }
            if (!notes.some(n => /storage is full/i.test(n))) throw new Error(`no storage-full notice; notices: ${notes.join(' | ')}`);
            if (localStorage.getItem('miniCycleData') !== previous) throw new Error('the previous document should be untouched');
            if (notes.some(n => /restored successfully/i.test(n))) throw new Error('must not claim success');
        } finally {
            Storage.prototype.setItem = realSetItem;
            btn.remove();
            document.getElementById('import-cycle-file-input')?.remove();
        }
    });

    await test('Settings restore survives a refused SIDE-KEY write: the document stays restored, the app re-arms, and it does not claim a full restore', async () => {
        // The main write is guarded (above). The theme/progress keys a rescue
        // export carries are written AFTER it; until Oct 2026 a refusal there
        // escaped the callback the same way — routines already restored, promise
        // never settled, app left un-armed.
        const previous = JSON.stringify({ schemaVersion: '2.6', data: { routine: {} }, appState: {}, settings: {} });
        localStorage.setItem('miniCycleData', previous);
        localStorage.removeItem('currentTheme');
        const inner = JSON.stringify({
            schemaVersion: '2.6',
            metadata: { version: '2.5', schemaVersion: '2.6', lastModified: Date.now(), createdAt: Date.now() },
            settings: { onboardingCompleted: true },
            data: { routine: { r1: { id: 'r1', title: 'Restored', tasks: [], cycleCount: 0,
                recurringTemplates: {}, history: { events: [], maxEvents: 100 },
                clearedTasks: { entries: [], totalCleared: 0, autoPruneEnabled: false } } } },
            appState: { activeRoutineId: 'r1' }, userProgress: {}, achievements: { unlocked: [], seen: {} }
        });
        const file = JSON.stringify({ type: 'miniCycle-backup', appVersion: '2.5', exportedAt: new Date().toISOString(),
            keys: { miniCycleData: inner, currentTheme: 'dark-ocean' } });
        const notes = [];
        let reloaded = 0;
        const fresh = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-sidekey`);
        fresh.setBackupRestoreManagerDependencies({
            AppState: { get: () => ({}), forceSave: () => {}, reload: async () => { reloaded++; } },
            showNotification: (msg) => notes.push(String(msg)),
            showConfirmationModal: ({ callback }) => callback(true),
            safeAddEventListener: (el, ev, fn, opts) => el.addEventListener(ev, fn, opts),
            clearAllUndoHistory: async () => {}
        });
        const realSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (key === 'currentTheme') {
                const err = new Error('quota'); err.name = 'QuotaExceededError'; throw err;
            }
            return realSetItem.call(this, key, value);
        };
        const btn = document.createElement('button');
        btn.id = 'restore-mini-cycles';
        document.body.appendChild(btn);
        try {
            fresh.setupRestoreButton();
            btn.click();
            const input = document.getElementById('import-cycle-file-input');
            if (!input) throw new Error('restore file input was never created');
            const dt = new DataTransfer();
            dt.items.add(new File([file], 'rescue.json', { type: 'application/json' }));
            input.files = dt.files;
            input.dispatchEvent(new Event('change'));
            for (let i = 0; i < 60 && !notes.some(n => /routines were restored/i.test(n)); i++) {
                await new Promise(r => setTimeout(r, 50));
            }
            if (!notes.some(n => /routines were restored, but/i.test(n))) throw new Error(`no partial-restore notice; notices: ${notes.join(' | ')}`);
            if (notes.some(n => /restored successfully/i.test(n))) throw new Error('must not claim a full restore');
            if (localStorage.getItem('miniCycleData') !== inner) throw new Error('the restored document should be in storage');
            if (localStorage.getItem('currentTheme') !== null) throw new Error('the refused key must not have landed');
            // reloadWithLoader re-arms AppState on a short timer after the notice.
            for (let i = 0; i < 40 && reloaded === 0; i++) await new Promise(r => setTimeout(r, 50));
            if (reloaded === 0) throw new Error('the app was never re-armed (AppState.reload not called) — the old dead-app shape');
        } finally {
            Storage.prototype.setItem = realSetItem;
            btn.remove();
            document.getElementById('import-cycle-file-input')?.remove();
        }
    });

    // Until Nov 2026 these got the "this will replace all your routines" warning
    // and were refused only after the user confirmed it.
    for (const [label, suffix, fileBody, expected] of [
        ['a routine file', 'routine-file', JSON.stringify({ name: 'r', title: 'R', tasks: [] }), 'single routine file'],
        ['a file that is not JSON', 'not-json', 'GIF89a not json', "isn't a miniCycle backup"],
        ['unrelated JSON', 'unrelated-json', JSON.stringify({ hello: 'world' }), "isn't a miniCycle backup"],
        ['a backup with a broken document', 'broken-doc', JSON.stringify({ schemaVersion: '2.6', miniCycleData: '{}' }), 'corrupt']
    ]) {
        await test(`Settings restore refuses ${label} before warning about replacing data`, async () => {
            const fresh = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-${suffix}`);
            const current = JSON.stringify({ schemaVersion: '2.6', sentinel: 'current-data' });
            localStorage.setItem('miniCycleData', current);

            const notes = [];
            let confirmations = 0;
            fresh.setBackupRestoreManagerDependencies({
                AppState: { get: () => ({}), forceSave: () => {} },
                showNotification: (msg) => notes.push(String(msg)),
                showConfirmationModal: ({ callback }) => { confirmations++; callback(true); },
                safeAddEventListener: (el, ev, fn, opts) => el.addEventListener(ev, fn, opts)
            });

            const btn = document.createElement('button');
            btn.id = 'restore-mini-cycles';   // DOM_IDS.RESTORE_MINI_CYCLES
            document.body.appendChild(btn);
            try {
                fresh.setupRestoreButton();
                btn.click();
                const input = document.getElementById('import-cycle-file-input');
                if (!input) throw new Error('restore file input was never created');
                const dt = new DataTransfer();
                dt.items.add(new File([fileBody], 'not-a-backup.json', { type: 'application/json' }));
                input.files = dt.files;
                input.dispatchEvent(new Event('change'));

                for (let i = 0; i < 60 && !notes.some(n => n.includes(expected)); i++) {
                    await new Promise(r => setTimeout(r, 50));
                }
                if (!notes.some(n => n.includes(expected))) {
                    throw new Error(`expected "${expected}", got: ${JSON.stringify(notes)}`);
                }
                if (confirmations !== 0) throw new Error('the replace-everything warning was shown for an unusable file');
                if (localStorage.getItem('miniCycleData') !== current) throw new Error('current data was changed');
            } finally {
                btn.remove();
                document.getElementById('import-cycle-file-input')?.remove();
            }
        });
    }

    await test('Settings restore rejects a pre-2.5 backup without touching current data', async () => {
        // A separate module instance: setupRestoreButton() wires once per module
        // (_initialized.restoreButton), and the test above already used this one's.
        const fresh = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-legacy`);
        const current = JSON.stringify({ schemaVersion: '2.6', sentinel: 'current-data' });
        localStorage.setItem('miniCycleData', current);
        localStorage.removeItem('miniCycleStorage');
        localStorage.removeItem('lastUsedMiniCycle');
        const legacyFile = JSON.stringify({
            schemaVersion: 'legacy',
            miniCycleStorage: JSON.stringify({ Morning: { title: 'Morning', tasks: [] } }),
            lastUsedMiniCycle: 'Morning'
        });

        const notes = [];
        fresh.setBackupRestoreManagerDependencies({
            AppState: { get: () => ({}), forceSave: () => {} },
            showNotification: (msg) => notes.push(String(msg)),
            showConfirmationModal: ({ callback }) => callback(true),
            safeAddEventListener: (el, ev, fn, opts) => el.addEventListener(ev, fn, opts)
        });

        const btn = document.createElement('button');
        btn.id = 'restore-mini-cycles';   // DOM_IDS.RESTORE_MINI_CYCLES
        document.body.appendChild(btn);
        try {
            fresh.setupRestoreButton();
            btn.click();
            const input = document.getElementById('import-cycle-file-input');
            if (!input) throw new Error('restore file input was never created');
            const dt = new DataTransfer();
            dt.items.add(new File([legacyFile], 'legacy.json', { type: 'application/json' }));
            input.files = dt.files;
            input.dispatchEvent(new Event('change'));

            for (let i = 0; i < 60 && !notes.some(n => n.includes("isn't a miniCycle backup")); i++) {
                await new Promise(r => setTimeout(r, 50));
            }
            if (!notes.some(n => n.includes("isn't a miniCycle backup"))) {
                throw new Error(`expected the unreadable-file message, got: ${JSON.stringify(notes)}`);
            }
            if (localStorage.getItem('miniCycleData') !== current) throw new Error('current data was changed by a rejected legacy restore');
            if (localStorage.getItem('miniCycleStorage') !== null || localStorage.getItem('lastUsedMiniCycle') !== null) {
                throw new Error('legacy keys were written by a rejected restore');
            }
        } finally {
            btn.remove();
            document.getElementById('import-cycle-file-input')?.remove();
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🏭 Factory Reset</h4>';

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🕘 Automatic backups (Settings → Data Management)</h4>';

    const abBlock = document.createElement('div');
    abBlock.innerHTML = '<button id="auto-backups-toggle" aria-expanded="false"><span class="auto-backups-toggle-label">Show</span></button>'
        + '<div id="auto-backups" hidden><p id="auto-backups-folder-note" hidden></p><ul id="auto-backups-list"></ul><p id="auto-backups-empty" hidden></p></div>';
    document.body.appendChild(abBlock);
    const abToggle = document.getElementById('auto-backups-toggle');
    const abPanel = document.getElementById('auto-backups');
    const abList = document.getElementById('auto-backups-list');
    const abEmpty = document.getElementById('auto-backups-empty');
    const abRows = () => [...abList.querySelectorAll('li')];
    const abSettle = async (pred) => { for (let i = 0; i < 40 && !pred(); i++) await new Promise(r => setTimeout(r, 50)); };

    const abDoc = (title, stamp = 2) => ({
        schemaVersion: '2.6',
        metadata: { version: '2.6', schemaVersion: '2.6', createdAt: 1, lastModified: stamp },
        settings: { onboardingCompleted: true },
        data: { routine: { r1: { id: 'r1', title, tasks: [], cycleCount: 0, recurringTemplates: {}, history: { events: [], maxEvents: 100 }, clearedTasks: { entries: [], totalCleared: 0, autoPruneEnabled: true } } } },
        appState: { activeRoutineId: 'r1' },
        userProgress: {},
        achievements: { unlocked: [], seen: {} }
    });
    // A BackupManager double with the real store keying (timestamp; id for manual)
    // and the real portable payload shape.
    const fakeBackupManager = (stores) => {
        const portable = (b) => ({ schemaVersion: '2.6', miniCycleData: JSON.stringify(b.data), backupMetadata: { createdAt: b.timestamp, version: '2.6', schemaVersion: '2.6', includesLiteStorage: false, source: 'test' } });
        const bm = {
            manualCreated: [],
            listAllBackups: async () => ({ auto: stores.auto || [], manual: stores.manual || [], session: stores.session || [], test: stores.test || [] }),
            restoreBackup: async (id, type, { format } = {}) => {
                const b = (stores[type] || []).find(x => (type === 'manual' ? x.id : x.timestamp) === id);
                if (!b) throw new Error('Backup not found: ' + id);
                return format === 'portable' ? portable(b) : b.data;
            },
            createManualBackup: async (name) => { bm.manualCreated.push(name); return true; }
        };
        return bm;
    };
    const wireAb = (bm, over = {}) => mod.setBackupRestoreManagerDependencies({
        AppState: { isReady: () => true, get: () => ({}), forceSave: () => {}, reload: () => {}, update: () => {}, saveTimeout: null },
        showNotification: () => {},
        showConfirmationModal: ({ callback }) => callback(true),
        safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
        BackupManager: () => bm,
        BackupFolder: null,
        AppMeta: { version: String(cacheBuster) },
        ...over
    });

    try {
        await test('automatic backups: the block starts hidden; the toggle opens it, lists newest first, and names every row as automatic', async () => {
            const bm = fakeBackupManager({
                session: [{ timestamp: 1000, data: abDoc('Old', 10), metadata: { cycleCount: 1, size: 2048 } }, { timestamp: 3000, data: abDoc('New', 30), metadata: { cycleCount: 2, size: 4096 } }],
                manual:  [{ id: 'manual_2000', timestamp: 2000, data: abDoc('Safety', 20), metadata: { size: 1024 } }],
                // The daily copy of the SAME document as the newest open snapshot (one
                // modified stamp) must collapse into that row, not show twice.
                auto:    [{ timestamp: 3001, data: abDoc('New', 30), metadata: { size: 4096 } }],
                test:    [{ timestamp: 9000, data: abDoc('Test', 90), metadata: { size: 1 } }]
            });
            wireAb(bm);
            mod.setupAutoBackupsControls();
            if (!abPanel.hidden) throw new Error('the list is visible before the button is pressed');
            const items = await mod.listRecentAutoBackups();
            if (items.map(i => i.timestamp).join(',') !== '3000,2000,1000') throw new Error('not newest first / test store leaked / daily duplicate not collapsed: ' + JSON.stringify(items.map(i => `${i.type}@${i.timestamp}`)));
            if (items[0].type !== 'session') throw new Error('the collapsed row should be the session entry, got ' + items[0].type);
            if (items[1].type !== 'manual' || items[1].key !== 'manual_2000') throw new Error('manual snapshot is not keyed by its id: ' + JSON.stringify(items[1]));
            if (items[2].routines !== 1 || items[1].routines !== 1) throw new Error('routine counts wrong (metadata count and fallback count): ' + JSON.stringify(items.map(i => i.routines)));
            abToggle.click();
            await abSettle(() => abRows().length === 3);
            if (abPanel.hidden || abToggle.getAttribute('aria-expanded') !== 'true') throw new Error('the panel did not open with aria-expanded');
            if (!/hide/i.test(abToggle.textContent)) throw new Error('the button label did not flip to Hide: ' + abToggle.textContent);
            const rows = abRows();
            if (rows.length !== 3) throw new Error('expected 3 rows, got ' + rows.length);
            if (!/automatic/i.test(rows[0].textContent) || !/safety/i.test(rows[1].textContent)) throw new Error('rows do not say what they are: ' + rows.map(r => r.textContent).join(' | '));
            if (!/1 routine\b/.test(rows[2].textContent) || !/2 routines/.test(rows[0].textContent)) throw new Error('routine counts are not pluralised in the rows: ' + rows.map(r => r.textContent).join(' | '));
            const restore = rows[0].querySelector('button');
            if (!restore || restore.dataset.type !== 'session' || restore.dataset.key !== '3000') throw new Error('the Restore button does not carry the store key');
            if (!/automatic backup/i.test(restore.getAttribute('aria-label') || '')) throw new Error('the Restore button has no accessible name naming the automatic backup');
            if (!abEmpty.hidden) throw new Error('the empty note shows beside rows');
            abToggle.click();
            if (!abPanel.hidden || abToggle.getAttribute('aria-expanded') !== 'false') throw new Error('the second press did not hide the panel');
        });

        await test('automatic backups: with nothing stored the list is empty and the empty note shows', async () => {
            wireAb(fakeBackupManager({}));
            abToggle.click();
            await abSettle(() => !abEmpty.hidden);
            if (abRows().length !== 0) throw new Error('rows rendered with nothing stored');
            if (abEmpty.hidden) throw new Error('the empty note is hidden');
            abToggle.click();
        });

        await test('automatic backups: restore confirms with the snapshot date, saves a safety copy, writes the document, re-renders', async () => {
            const ts = Date.UTC(2026, 9, 1, 9, 30);
            const bm = fakeBackupManager({ session: [{ timestamp: ts, data: abDoc('From snapshot'), metadata: { cycleCount: 1, size: 100 } }] });
            localStorage.setItem('miniCycleData', JSON.stringify(abDoc('Current')));
            const confirms = [];
            let rendered = false;
            wireAb(bm, {
                showConfirmationModal: ({ title, message, callback }) => { confirms.push({ title, message }); callback(true); },
                loadMiniCycle: () => { rendered = true; }
            });
            const handed = await mod.restoreAutoBackup('session', String(ts));
            if (!handed) throw new Error('restore reported that the snapshot could not be loaded');
            const stored = JSON.parse(localStorage.getItem('miniCycleData'));
            if (stored?.data?.routine?.r1?.title !== 'From snapshot') throw new Error('the snapshot was not written back: ' + JSON.stringify(stored?.data?.routine?.r1?.title));
            if (confirms.length < 1 || !/automatic backup/i.test(confirms[0].title) || !/2026/.test(confirms[0].message)) throw new Error('the confirmation does not name the automatic backup and its date: ' + JSON.stringify(confirms[0]));
            if (bm.manualCreated.length !== 1) throw new Error('expected one safety copy before the restore, got ' + bm.manualCreated.length);
            await abSettle(() => rendered);
            if (!rendered) throw new Error('the in-place reload did not run');
        });

        await test('automatic backups: a declined confirmation changes nothing', async () => {
            const bm = fakeBackupManager({ session: [{ timestamp: 7000, data: abDoc('From snapshot'), metadata: { size: 100 } }] });
            const current = JSON.stringify(abDoc('Current'));
            localStorage.setItem('miniCycleData', current);
            wireAb(bm, { showConfirmationModal: ({ callback }) => callback(false) });
            await mod.restoreAutoBackup('session', '7000');
            if (localStorage.getItem('miniCycleData') !== current) throw new Error('current data changed after a decline');
            if (bm.manualCreated.length !== 0) throw new Error('a safety copy was taken for a declined restore');
        });

        await test('automatic backups: daily files from the device folder are listed as files, with the folder named, and restore through the pipeline', async () => {
            const bm = fakeBackupManager({ session: [{ timestamp: 1000, data: abDoc('Snapshot', 10), metadata: { cycleCount: 1, size: 100 } }] });
            const fileDoc = JSON.stringify({ schemaVersion: '2.6', miniCycleData: JSON.stringify(abDoc('From file', 77)), backupMetadata: { createdAt: Date.UTC(2026, 9, 14, 8, 0), version: '2.6', schemaVersion: '2.6', includesLiteStorage: false, source: 'miniCycle App', automatic: true } });
            const folder = {
                isAvailable: () => true,
                describeFolder: async () => 'Documents/miniCycle Backups',
                listBackupFiles: async () => [{ name: 'miniCycle-auto-backup-2026-10-14.json', size: fileDoc.length, timestamp: Date.UTC(2026, 9, 14, 8, 0) }],
                readBackupFile: async (name) => { if (name !== 'miniCycle-auto-backup-2026-10-14.json') throw new Error('ENOENT'); return fileDoc; }
            };
            localStorage.setItem('miniCycleData', JSON.stringify(abDoc('Current')));
            const confirms = [];
            wireAb(bm, { BackupFolder: () => folder, showConfirmationModal: ({ title, message, callback }) => { confirms.push({ title, message }); callback(true); } });
            const items = await mod.listRecentAutoBackups();
            const fileRow = items.find(i => i.type === 'file');
            if (!fileRow || fileRow.key !== 'miniCycle-auto-backup-2026-10-14.json') throw new Error('the daily file is not listed: ' + JSON.stringify(items));
            if (items[0].type !== 'file') throw new Error('the newer file should sort first, got ' + items[0].type);
            abToggle.click();
            await abSettle(() => abRows().length === 2);
            const row = abRows().find(li => li.querySelector('button')?.dataset.type === 'file');
            if (!row || !/backup file/i.test(row.textContent) || !/miniCycle Backups/.test(row.textContent)) throw new Error('the file row does not say it is a file in the folder: ' + (row && row.textContent));
            const note = document.getElementById('auto-backups-folder-note');
            if (!note || note.hidden || !/miniCycle Backups/.test(note.textContent) || !/nothing leaves the device/i.test(note.textContent)) throw new Error('the folder note is missing or wrong: ' + (note && note.textContent));
            abToggle.click();
            const handed = await mod.restoreAutoBackup('file', 'miniCycle-auto-backup-2026-10-14.json');
            if (!handed) throw new Error('restore reported the file could not be read');
            const stored = JSON.parse(localStorage.getItem('miniCycleData'));
            if (stored?.data?.routine?.r1?.title !== 'From file') throw new Error('the file was not restored: ' + JSON.stringify(stored?.data?.routine?.r1?.title));
            if (!confirms.length || !/backup file/i.test(confirms[0].title) || !/miniCycle Backups/.test(confirms[0].message) || !/2026/.test(confirms[0].message)) throw new Error('the confirmation does not name the file, its folder and date: ' + JSON.stringify(confirms[0]));
            if (bm.manualCreated.length !== 1) throw new Error('no safety copy before the file restore');
        });

        await test('REGRESSION: on iPhone the folder note does not promise the files outlive the app', async () => {
            // iOS keeps the folder inside the app's own Documents and deletes it
            // with the app; "stay even if the app is removed" was only true on a
            // computer and on Android.
            const bm = fakeBackupManager({ session: [{ timestamp: 1000, data: abDoc('Snapshot', 10), metadata: { cycleCount: 1, size: 100 } }] });
            const folder = { isAvailable: () => true, describeFolder: async () => 'miniCycle/Backups', listBackupFiles: async () => [] };
            const ios = { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: () => false };
            wireAb(bm, { BackupFolder: () => folder });
            const note = document.getElementById('auto-backups-folder-note');
            await withCapacitor(ios, async () => {
                abToggle.click();
                await abSettle(() => note && !note.hidden && /Files app/.test(note.textContent));
            });
            abToggle.click();
            if (!note || note.hidden) throw new Error('the folder note is not shown');
            const text = note.textContent;
            // Leave the block as found: the next test waits for its own row count.
            note.hidden = true;
            document.getElementById('auto-backups-list').replaceChildren();
            if (/even if the app is removed/i.test(text) || !/removed with the app/i.test(text)) {
                throw new Error('the iPhone note is wrong: ' + text);
            }
        });

        await test('automatic backups: without a device folder the folder note stays hidden and no file rows appear', async () => {
            const bm = fakeBackupManager({ session: [{ timestamp: 1000, data: abDoc('Snapshot', 10), metadata: { cycleCount: 1, size: 100 } }] });
            wireAb(bm, { BackupFolder: () => ({ isAvailable: () => false, listBackupFiles: async () => [{ name: 'miniCycle-auto-backup-2026-10-14.json', size: 1, timestamp: 1 }] }) });
            const items = await mod.listRecentAutoBackups();
            if (items.some(i => i.type === 'file')) throw new Error('file rows listed although the folder is unavailable');
            abToggle.click();
            await abSettle(() => abRows().length === 1);
            if (!document.getElementById('auto-backups-folder-note').hidden) throw new Error('the folder note shows without a folder');
            abToggle.click();
        });

        await test('automatic backups: a daily file that cannot be read is reported and nothing is written', async () => {
            const current = JSON.stringify(abDoc('Current'));
            localStorage.setItem('miniCycleData', current);
            const notes = [];
            wireAb(fakeBackupManager({}), { BackupFolder: () => ({ isAvailable: () => true, describeFolder: async () => 'X', listBackupFiles: async () => [], readBackupFile: async () => { throw new Error('ENOENT'); } }), showNotification: (m) => notes.push(m) });
            if (await mod.restoreAutoBackup('file', 'miniCycle-auto-backup-2026-01-01.json')) throw new Error('claimed success for a missing file');
            if (localStorage.getItem('miniCycleData') !== current) throw new Error('current data changed');
            if (!notes.some(n => /backup file/i.test(n))) throw new Error('no notification named the backup file: ' + JSON.stringify(notes));
        });

        await test('automatic backups: a snapshot that cannot be loaded is reported and nothing is written', async () => {
            const current = JSON.stringify(abDoc('Current'));
            localStorage.setItem('miniCycleData', current);
            const notes = [];
            wireAb(fakeBackupManager({}), { showNotification: (m) => notes.push(m) });
            const handed = await mod.restoreAutoBackup('session', '404');
            if (handed) throw new Error('restore claimed success for a missing snapshot');
            if (localStorage.getItem('miniCycleData') !== current) throw new Error('current data changed');
            if (!notes.some(n => /automatic backup/i.test(n))) throw new Error('no notification named the automatic backup: ' + JSON.stringify(notes));
        });
    } finally {
        abBlock.remove();
        // The DI setters MERGE descriptors, so the fake BackupManager would otherwise
        // leak into the groups below (the pre-migration restore expects none).
        mod.setBackupRestoreManagerDependencies({ BackupManager: null, BackupFolder: null });
    }

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🗂️ Pre-migration copy (Settings → Data Management)</h4>';

    const PRE_PREFIX = 'miniCycleData_pre-migration_';   // PRE_MIGRATION_BACKUP_PREFIX
    const legacyDoc = () => JSON.stringify({
        schemaVersion: '2.5',
        metadata: { version: '2.5', schemaVersion: '2.5', createdAt: 1, lastModified: 2 },
        settings: { onboardingCompleted: true },
        data: { cycles: { Morning: { id: 'Morning', title: 'Morning', tasks: [{ id: 't1', text: 'Stretch', completed: false }], cycleCount: 1 } } },
        appState: { activeCycleId: 'Morning' },
        userProgress: {}
    });
    const clearCopies = () => Object.keys(localStorage).filter(k => k.startsWith(PRE_PREFIX)).forEach(k => localStorage.removeItem(k));

    // One block for the whole group: setupPreMigrationCopyControls() wires its
    // listeners once per module instance, so the elements must outlive the tests.
    const preBlock = document.createElement('div');
    preBlock.id = 'pre-migration-copy';
    preBlock.hidden = true;
    preBlock.innerHTML = '<p id="pre-migration-copy-desc"></p>'
        + '<button id="pre-migration-download"></button>'
        + '<button id="pre-migration-restore"></button>'
        + '<button id="pre-migration-delete"></button>';
    document.body.appendChild(preBlock);

    const wirePre = (over = {}) => mod.setBackupRestoreManagerDependencies({
        AppState: { isReady: () => true, get: () => ({}), forceSave: () => {}, reload: () => {}, update: () => {} },
        showNotification: () => {},
        showConfirmationModal: ({ callback }) => callback(true),
        safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
        ...over
    });

    try {
        await test('pre-migration copy: the block stays hidden while no copy exists', () => {
            clearCopies();
            wirePre();
            mod.setupPreMigrationCopyControls();
            if (!preBlock.hidden) throw new Error('block shown with no copy in storage');
        });

        await test('pre-migration copy: the block shows and names the copy date', () => {
            clearCopies();
            const ts = Date.UTC(2026, 8, 19, 12, 0, 0);
            localStorage.setItem(PRE_PREFIX + ts, legacyDoc());
            wirePre();
            mod.refreshPreMigrationCopyControls();
            const desc = document.getElementById('pre-migration-copy-desc').textContent;
            if (preBlock.hidden) throw new Error('block hidden although a copy exists');
            if (!/2026/.test(desc)) throw new Error('description does not carry the copy date: ' + desc);
            const found = mod.findPreMigrationCopy();
            if (!found || found.timestamp !== ts || found.raw !== legacyDoc()) throw new Error('findPreMigrationCopy did not return the stored copy');
        });

        await test('pre-migration copy: the newest of several copies wins', () => {
            clearCopies();
            localStorage.setItem(PRE_PREFIX + '1000', 'older');
            localStorage.setItem(PRE_PREFIX + '2000', legacyDoc());
            localStorage.setItem(PRE_PREFIX + 'garbage', 'x');
            const found = mod.findPreMigrationCopy();
            if (!found || found.timestamp !== 2000) throw new Error('expected the newest numeric copy, got ' + JSON.stringify(found && found.timestamp));
        });

        await test('pre-migration copy: download builds a backup file Restore All Routines reads (raw bytes, 2.5 stamps)', () => {
            clearCopies();
            const raw = legacyDoc();
            localStorage.setItem(PRE_PREFIX + '3000', raw);
            const payload = mod.buildPreMigrationBackupPayload(mod.findPreMigrationCopy());
            if (!payload) throw new Error('no payload built for a readable copy');
            if (payload.miniCycleData !== raw) throw new Error('the document inside the file is not the raw copy');
            if (payload.schemaVersion !== '2.5' || payload.backupMetadata.schemaVersion !== '2.5') throw new Error('file is not stamped 2.5: ' + JSON.stringify(payload.schemaVersion));
            if (payload.backupMetadata.createdAt !== 3000) throw new Error('createdAt is not the copy timestamp');
            if (mod.buildPreMigrationBackupPayload({ timestamp: 1, raw: 'not json' }) !== null) throw new Error('an unreadable copy produced a payload');
        });

        await test('pre-migration copy: restore writes the raw document back, drops the copy, clears undo, re-renders', async () => {
            clearCopies();
            const raw = legacyDoc();
            localStorage.setItem(PRE_PREFIX + '4000', raw);
            localStorage.setItem('miniCycleData', JSON.stringify({ schemaVersion: '2.6', data: { routine: {} }, appState: {}, metadata: {} }));
            let undoCleared = false, reloaded = false, rendered = false;
            const confirms = [];
            wirePre({
                showConfirmationModal: ({ title, callback }) => { confirms.push(title); callback(true); },
                clearAllUndoHistory: async () => { undoCleared = true; },
                AppState: { isReady: () => true, get: () => ({}), forceSave: () => {}, reload: () => { reloaded = true; }, update: () => {} },
                loadMiniCycle: () => { rendered = true; }
            });
            const ok = await mod.restorePreMigrationCopy();
            if (!ok) throw new Error('restore reported failure');
            if (localStorage.getItem('miniCycleData') !== raw) throw new Error('the raw copy was not written back to miniCycleData');
            if (localStorage.getItem(PRE_PREFIX + '4000') !== null) throw new Error('the copy restored from was left behind');
            if (!undoCleared) throw new Error('undo history was not cleared');
            // Two prompts: the restore itself, then "no safety backup" (BackupManager absent here).
            if (confirms.length !== 2) throw new Error('expected 2 confirmations, got ' + confirms.length);
            for (let i = 0; i < 40 && !rendered; i++) await new Promise(r => setTimeout(r, 50));
            if (!reloaded || !rendered) throw new Error('the in-place reload did not run (reload=' + reloaded + ', render=' + rendered + ')');
        });

        await test('pre-migration copy: a declined confirmation changes nothing', async () => {
            clearCopies();
            const raw = legacyDoc();
            const current = JSON.stringify({ schemaVersion: '2.6', data: { routine: {} }, appState: {}, metadata: {} });
            localStorage.setItem(PRE_PREFIX + '5000', raw);
            localStorage.setItem('miniCycleData', current);
            wirePre({ showConfirmationModal: ({ callback }) => callback(false) });
            const ok = await mod.restorePreMigrationCopy();
            if (ok) throw new Error('restore reported success after a decline');
            if (localStorage.getItem('miniCycleData') !== current) throw new Error('current data changed after a decline');
            if (localStorage.getItem(PRE_PREFIX + '5000') !== raw) throw new Error('the copy changed after a decline');
        });

        await test('pre-migration copy: delete removes every copy after confirmation and hides the block', async () => {
            clearCopies();
            localStorage.setItem(PRE_PREFIX + '6000', legacyDoc());
            localStorage.setItem(PRE_PREFIX + '6001', legacyDoc());
            wirePre({ showConfirmationModal: ({ callback }) => callback(false) });
            if (await mod.deletePreMigrationCopy()) throw new Error('deleted after a decline');
            if (Object.keys(localStorage).filter(k => k.startsWith(PRE_PREFIX)).length !== 2) throw new Error('copies changed after a decline');
            wirePre();
            if (!(await mod.deletePreMigrationCopy())) throw new Error('delete reported failure');
            if (Object.keys(localStorage).filter(k => k.startsWith(PRE_PREFIX)).length !== 0) throw new Error('a copy survived the delete');
            mod.refreshPreMigrationCopyControls();
            if (!preBlock.hidden) throw new Error('block still shown after the delete');
        });
    } finally {
        clearCopies();
        preBlock.remove();
    }

    await test('factory reset: the confirmation offers a "skip the backup" opt-out, unchecked by default', async () => {
        const resetBtn = document.createElement('button');
        resetBtn.id = 'factory-reset';   // DOM_IDS.FACTORY_RESET
        document.body.appendChild(resetBtn);
        let confirmOpts = null;
        const resetMod = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-skipoffer`);
        resetMod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {}, reload: () => {} },
            showNotification: () => {},
            showConfirmationModal: (opts) => { confirmOpts = opts; opts.callback(false); },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            appInit: { runInitialSetup: async () => {} },
            closeAllModals: () => {}, hideMainMenu: () => {}, showLoader: () => {}, hideLoader: () => {}
        });
        try {
            resetMod.setupFactoryResetButton();
            resetBtn.click();
            if (!confirmOpts) throw new Error('confirmation modal not shown');
            if (!confirmOpts.checkbox || typeof confirmOpts.checkbox.label !== 'string' || !confirmOpts.checkbox.label) {
                throw new Error('confirmation should carry a checkbox with a label: ' + JSON.stringify(confirmOpts.checkbox));
            }
            if (confirmOpts.checkbox.checked) throw new Error('the skip-backup opt-out must be unchecked by default');
            if (!/skip/i.test(confirmOpts.checkbox.label) || !/cannot be recovered/i.test(confirmOpts.checkbox.label)) {
                throw new Error('label should say it skips the backup and that data cannot be recovered: ' + confirmOpts.checkbox.label);
            }
        } finally {
            resetBtn.remove();
        }
    });

    await test('factory reset: with the opt-out ticked, the wipe runs WITHOUT saving a backup', async () => {
        const origSWGetRegs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations;
        const origCachesKeys = (typeof window.caches !== 'undefined') && window.caches.keys;
        const origIdbDelete = indexedDB.deleteDatabase;
        if (origSWGetRegs) navigator.serviceWorker.getRegistrations = async () => [];
        if (origCachesKeys) window.caches.keys = async () => [];
        indexedDB.deleteDatabase = () => { const req = {}; setTimeout(() => { if (req.onsuccess) req.onsuccess({}); }, 0); return req; };
        localStorage.setItem('miniCycleData', JSON.stringify({ x: 1 }));
        const resetBtn = document.createElement('button');
        resetBtn.id = 'factory-reset';   // DOM_IDS.FACTORY_RESET
        document.body.appendChild(resetBtn);
        const notifications = [];
        let confirmPromise = null;
        let pickerCalls = 0;
        const resetMod = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-skipwipe`);
        resetMod.setBackupRestoreManagerDependencies({
            AppState: { isReady: () => true, get: () => makeExportableState(1), forceSave: () => {}, update: () => {}, reload: () => {} },
            showNotification: (msg, type) => { notifications.push({ msg: String(msg), type }); },
            // The user ticks "skip the backup" and confirms.
            showConfirmationModal: (opts) => { confirmPromise = opts.callback(true, { checked: true }); },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            appInit: { runInitialSetup: async () => {} },
            closeAllModals: () => {}, hideMainMenu: () => {}, showLoader: () => {}, hideLoader: () => {}
        });
        try {
            // If the reset still tried to back up, the picker would be hit (and
            // its abort would cancel the wipe) — so a wipe proves the skip.
            const { clicked } = await captureBackupDownloadAsync(() => withSavePicker(async () => { pickerCalls++; throw abortError(); }, async () => {
                resetMod.setupFactoryResetButton();
                resetBtn.click();
                await confirmPromise;
            }));
            if (pickerCalls !== 0) throw new Error('skip-backup must not open the Save dialog');
            if (clicked !== 0) throw new Error('skip-backup must not fall back to a download either');
            if (localStorage.getItem('miniCycleData') !== null) throw new Error('with the opt-out ticked the data should have been wiped');
            if (notifications.some(n => n.type === 'error')) throw new Error('no error expected: ' + JSON.stringify(notifications));
        } finally {
            indexedDB.deleteDatabase = origIdbDelete;
            if (origSWGetRegs) navigator.serviceWorker.getRegistrations = origSWGetRegs;
            if (origCachesKeys) window.caches.keys = origCachesKeys;
            resetBtn.remove();
        }
    });

    await test('factory reset: a failed pre-wipe backup blocks the wipe instead of deleting unprotected', async () => {
        // The reset destroys localStorage, sessionStorage, caches AND every app
        // IndexedDB database, so the downloaded file is the ONLY thing that can
        // outlive it. If that export produces nothing, wiping anyway is
        // unrecoverable data loss — so the reset must stop and say so.
        const origIdbDelete = indexedDB.deleteDatabase;
        const origSWGetRegs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations;
        const origCachesKeys = (typeof window.caches !== 'undefined') && window.caches.keys;
        if (origSWGetRegs) navigator.serviceWorker.getRegistrations = async () => [];
        if (origCachesKeys) window.caches.keys = async () => [];
        let idbDeleteCalled = false;
        indexedDB.deleteDatabase = () => {
            idbDeleteCalled = true;
            const req = {};
            setTimeout(() => { if (req.onsuccess) req.onsuccess({}); }, 0);
            return req;
        };

        localStorage.setItem('miniCycleData', JSON.stringify({ x: 1 }));

        const resetBtn = document.createElement('button');
        resetBtn.id = 'factory-reset';   // DOM_IDS.FACTORY_RESET
        document.body.appendChild(resetBtn);

        const notifications = [];
        let confirmPromise = null;

        // setupFactoryResetButton() guards against double-init at MODULE scope,
        // so a second test sharing `mod` would silently get a no-op setup and
        // assert against a button with no handler. Fresh import, fresh guard.
        const resetMod = await import(`../modules/ui/backupRestoreManager.js?v=${cacheBuster}-resetblock`);

        resetMod.setBackupRestoreManagerDependencies({
            // isReady() true (so there IS data to lose) but get() returns null,
            // which is exactly how serializeLiveMiniCycleData reports "could not
            // build a backup".
            AppState: { isReady: () => true, get: () => null, forceSave: () => {}, update: () => {}, reload: () => {} },
            showNotification: (msg, type) => { notifications.push({ msg: String(msg), type }); },
            showConfirmationModal: (opts) => { confirmPromise = opts.callback(true); },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            appInit: { runInitialSetup: async () => {} },
            closeAllModals: () => {}, hideMainMenu: () => {},
            showLoader: () => {}, hideLoader: () => {}
        });

        try {
            // No Save dialog here: headless Chromium auto-dismisses the real one,
            // which reads as "cancelled" — this test is about the FAILURE path
            // (nothing exportable), so take the download route.
            await withSavePicker(null, async () => {
                resetMod.setupFactoryResetButton();
                resetBtn.click();
                await confirmPromise;
            });

            if (localStorage.getItem('miniCycleData') === null) {
                throw new Error('a failed backup must NOT wipe data');
            }
            if (idbDeleteCalled) {
                throw new Error('a failed backup must not reach IndexedDB deletion');
            }
            if (!notifications.some(n => n.type === 'error')) {
                throw new Error('a blocked reset must tell the user why');
            }
        } finally {
            indexedDB.deleteDatabase = origIdbDelete;
            if (origSWGetRegs) navigator.serviceWorker.getRegistrations = origSWGetRegs;
            if (origCachesKeys) window.caches.keys = origCachesKeys;
            resetBtn.remove();
        }
    });

    await test('factory reset: cancel keeps data; confirm clears miniCycle localStorage keys + notifies', async () => {
        // Stub the destructive browser globals so the reset does NOT unregister the real
        // service worker or delete real caches / IndexedDB for this shared test origin.
        // localStorage IS cleared, but createProtectedTest snapshots + restores it.
        const origSWGetRegs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations;
        const origCachesKeys = (typeof window.caches !== 'undefined') && window.caches.keys;
        const origIdbDelete = indexedDB.deleteDatabase;
        if (origSWGetRegs) navigator.serviceWorker.getRegistrations = async () => [];
        if (origCachesKeys) window.caches.keys = async () => [];
        indexedDB.deleteDatabase = () => {
            const req = {};
            // Source assigns req.onsuccess synchronously after this returns; fire it next tick.
            setTimeout(() => { if (req.onsuccess) req.onsuccess({}); }, 0);
            return req;
        };

        // Seed: two miniCycle-matching keys + one unrelated (negative control).
        localStorage.setItem('miniCycleData', JSON.stringify({ x: 1 }));
        localStorage.setItem('miniCycle_backup_test', 'b');
        localStorage.setItem('unrelatedKey', 'keep-me');
        // A plugin key the name-matching rule cannot see, and the device-gate
        // override that must OUTLIVE the wipe (clearing it sent old devices to
        // the frozen Lite app with no discoverable way back).
        localStorage.setItem('timeTrackerData', 'plugin-state');
        localStorage.setItem('miniCycleForceFullVersion', 'true');

        const resetBtn = document.createElement('button');
        resetBtn.id = 'factory-reset';   // DOM_IDS.FACTORY_RESET
        document.body.appendChild(resetBtn);

        const notifications = [];
        let confirmValue = false;
        let confirmPromise = null;
        let confirmOpts = null;

        mod.setBackupRestoreManagerDependencies({
            // Production-shaped: the reset now exports a backup BEFORE wiping,
            // and that export reads get() and calls update(). A double without
            // them fails the export, which correctly blocks the wipe — green
            // here would mean testing a path the app cannot take.
            AppState: {
                isReady: () => true,
                get: () => makeExportableState(2),
                forceSave: () => {},
                update: () => {},
                reload: () => {},
                data: { routine: {} }
            },
            showNotification: (msg, type) => { notifications.push({ msg: String(msg), type }); },
            showConfirmationModal: (opts) => { confirmOpts = opts; confirmPromise = opts.callback(confirmValue); },
            safeAddEventListener: (el, ev, fn) => el.addEventListener(ev, fn),
            appInit: { runInitialSetup: async () => {} },
            closeAllModals: () => {}, hideMainMenu: () => {},
            showLoader: () => {}, hideLoader: () => {}
        });

        try {
            mod.setupFactoryResetButton();   // guard is fresh on this cache-busted import

            // --- Cancel path: data must survive, and the confirmation is destructive-flagged ---
            confirmValue = false;
            resetBtn.click();
            await confirmPromise;
            if (confirmOpts.destructive !== true) throw new Error('factory-reset confirmation should be destructive:true');
            if (localStorage.getItem('miniCycleData') === null) throw new Error('cancel must NOT clear data');
            if (!notifications.some(n => n.type === 'info')) throw new Error('cancel should surface an info (cancelled) notification');

            // --- Confirm path: miniCycle-matching keys cleared, unrelated preserved, success notified ---
            // The reset exports a backup BEFORE wiping, so the Save dialog has to be
            // stubbed or the reset correctly refuses to delete anything (headless
            // Chromium rejects the real picker with AbortError, which reads as
            // "the user declined").
            //
            // Supply a WORKING picker rather than deleting the API. Deleting it sends
            // saveBackupFileAs down its `<a download>` fallback — and that fallback
            // really downloads. This suite also runs IN THE LIVE APP from the Testing
            // modal, where that dropped a mini-cycle-backup-<date>.json into the
            // user's Downloads folder on every single run (measured Oct 2026, traced
            // from the anchor click back to this line). A test must not hand the user
            // a file.
            //
            // captureBackupDownloadAsync is both a second line of defence and the
            // assertion: if the picker stub ever stops working, `clicked` catches the
            // regression here instead of a stray file appearing in someone's browser.
            confirmValue = true;
            let pickerUsed = 0;
            const savingPicker = async () => {
                pickerUsed++;
                return {
                    name: 'reset-backup.json',
                    createWritable: async () => ({ write: async () => {}, close: async () => {} })
                };
            };
            const { clicked: fellBackToDownload } = await captureBackupDownloadAsync(() =>
                withSavePicker(savingPicker, async () => {
                    resetBtn.click();
                    await confirmPromise;
                })
            );
            if (pickerUsed === 0) {
                throw new Error('the reset never offered a Save dialog, so its pre-wipe backup gate went unexercised');
            }
            if (fellBackToDownload) {
                throw new Error('the reset fell back to an <a download> — in the live app that hands the user a file on every test run');
            }
            if (localStorage.getItem('miniCycleData') !== null) throw new Error('confirm should remove miniCycleData');
            if (localStorage.getItem('miniCycle_backup_test') !== null) throw new Error('confirm should remove miniCycle_backup_* keys');
            if (localStorage.getItem('unrelatedKey') !== 'keep-me') throw new Error('unrelated keys must be preserved');
            // Completion notice. Success when everything went, warning when a
            // database could not be deleted — and in THIS page both are legitimate:
            // the suite runs inside the live app, which holds its IndexedDB
            // connections open, so deleteDatabase is blocked and the warning is the
            // truthful outcome. What must never happen is silence.
            const completion = notifications.filter(n => n.type === 'success' || n.type === 'warning');
            if (completion.length === 0) throw new Error('confirm should surface a completion notification (success or partial)');

            if (localStorage.getItem('timeTrackerData') !== null) {
                throw new Error('confirm should remove plugin keys the name rule cannot match (timeTrackerData)');
            }
            if (localStorage.getItem('miniCycleForceFullVersion') !== 'true') {
                throw new Error('confirm must PRESERVE the full-version override, or old devices are sent to Lite');
            }
        } finally {
            resetBtn.remove();
            if (origSWGetRegs) navigator.serviceWorker.getRegistrations = origSWGetRegs;
            if (origCachesKeys) window.caches.keys = origCachesKeys;
            indexedDB.deleteDatabase = origIdbDelete;
        }
    });

    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🛡️ Storage status line</h4>';

    await test('the Data Management line says whether the browser may clear the data', async () => {
        const { DOM_IDS } = await import('../modules/core/constants.js');
        const { getLabel } = await import('../modules/labels/labelResolver.js');
        // The suite may run inside the app, whose Settings already has the line.
        const existing = document.getElementById(DOM_IDS.STORAGE_STATUS);
        const line = existing || document.createElement('p');
        const saved = existing ? { hidden: existing.hidden, text: existing.textContent } : null;
        if (!existing) {
            line.id = DOM_IDS.STORAGE_STATUS;
            line.hidden = true;
            document.body.appendChild(line);
        }
        const wire = (persistence) => mod.setBackupRestoreManagerDependencies({
            AppState: { get: () => null },
            showNotification: () => {},
            showConfirmationModal: () => {},
            safeAddEventListener: () => {},
            StoragePersistence: persistence === undefined ? undefined : () => persistence
        });
        try {
            const cases = [
                [{ protectionLevel: () => 'protected', suggestsHomeScreen: () => true }, 'settings.storageProtected'],
                [{ protectionLevel: () => 'unprotected', suggestsHomeScreen: () => false }, 'settings.storageUnprotected'],
                [{ protectionLevel: () => 'unprotected', suggestsHomeScreen: () => true }, 'settings.storageUnprotectedHomeScreen']
            ];
            for (const [persistence, key] of cases) {
                wire(persistence);
                mod.refreshStorageStatus();
                if (line.hidden) throw new Error(`${key}: the line should show`);
                if (line.textContent !== getLabel(key)) throw new Error(`expected ${key}, got "${line.textContent}"`);
            }
            // The iOS / Android / desktop builds, and a boot without the module: hidden.
            wire({ protectionLevel: () => 'app', suggestsHomeScreen: () => false });
            mod.refreshStorageStatus();
            if (!line.hidden) throw new Error('the app builds should not show the browser line');
            wire(undefined);
            line.hidden = false;
            mod.refreshStorageStatus();
            if (!line.hidden) throw new Error('without storagePersistence the line should stay hidden');

            // The storage module's first answer arrives as an event BEFORE the
            // loader registers it (Settings loads a phase earlier): the line is
            // drawn from the event itself, with no instance to look up.
            const { EVENTS } = await import('../modules/core/constants.js');
            let listener = null;
            mod.setBackupRestoreManagerDependencies({
                AppState: { get: () => null }, showNotification: () => {}, showConfirmationModal: () => {},
                safeAddEventListener: (el, type, fn) => { if (el === document && type === EVENTS.STORAGE_PERSISTENCE_CHANGED) listener = fn; }
            });
            mod.setupStorageStatus();
            if (typeof listener !== 'function') {
                // Wired once per page: an earlier setup (the app's own Settings) already holds it.
                listener = null;
            } else {
                listener(new CustomEvent(EVENTS.STORAGE_PERSISTENCE_CHANGED, { detail: { persisted: false, level: 'unprotected', homeScreen: true } }));
                if (line.hidden || line.textContent !== getLabel('settings.storageUnprotectedHomeScreen')) {
                    throw new Error(`the event's own answer should draw the line, got "${line.textContent}"`);
                }
            }
        } finally {
            if (saved) { line.hidden = saved.hidden; line.textContent = saved.text; } else line.remove();
        }
    });

    // ============================================
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;
    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += `<div class="result fail">⚠️ ${total.count - passed.count} test(s) failed</div>`;
    }
    return { passed: passed.count, total: total.count };
}
