/**
 * Backup & Restore Manager (DI-Pure)
 * Handles backup creation, restore, and factory reset operations
 *
 * NO window.* globals - all dependencies must be injected
 * NO legacy fallbacks - strict DI only
 *
 * @module ui/backupRestoreManager
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { isSupportedStoredVersion } from '../utils/schemaVersion.js';
import { UI_TIMEOUTS, DOM_IDS, DOM_CLASSES, STORAGE_KEYS, SCHEMA, PRE_MIGRATION_BACKUP_PREFIX, EVENTS, APP_VERSION, LIMITS, BACKUP_TRIGGERS } from '../core/constants.js';
import { getRoutines } from '../utils/cycleMode.js';
import { getLabel } from '../labels/labelResolver.js';
// Pure, DI-free: names backups by the user's calendar day, not UTC's.
import { formatLocalDate } from '../recurring/recurringDateUtils.js';
// The iOS / Android app runs in a WebView that does not handle downloads: an
// <a download> click there goes nowhere. The share sheet (with "Save to Files")
// is the destination picker on those platforms — same path the routine export
// and share already take.
import { isNativeApp, getNativePlatform, shareRoutineFileNative, saveFileToDocumentsNative, saveFileAsNative, cancelNativeReminderSeries, cancelNativeDueDateNotifications } from '../platform/capacitorBridge.js';
import { isDesktopApp } from '../platform/desktopBridge.js';
// The Chrome extension holds scheduled notifications too (with Chrome, for its
// background worker); the factory reset clears them like the phone's.
import { cancelExtensionNotifications, EXTENSION_NOTIFICATION_KINDS } from '../platform/extensionBridge.js';
// Pure, DI-free module (same known-acceptable dual-instance pattern as
// appState's static import of it) — shared payload validation with the
// testing modal's IndexedDB restore.
import { validateStatePayloadString } from '../utils/dataRecovery.js';
// The `plugins` section of the document: a restore keeps this device's plugin
// data unless the backup carries its own (pure module, no DI).
import { describePluginsInBackup, listPluginIdsWithData, preparePluginsForRestore } from '../utils/pluginData.js';
import { listAvailablePlugins } from '../other/pluginCatalog.js';
import { formatDateTime } from '../utils/timeFormat.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('BackupRestoreManager', {
    AppState: required(),
    showNotification: required(),
    showConfirmationModal: required(),
    safeAddEventListener: required(),
    BackupManager: optional(null),  // For safety backups before restore
    BackupFolder: optional(null),   // Daily backup files in the device folder (desktop / Android)
    StoragePersistence: optional(null),  // Getter: whether the browser granted persistent storage (Settings line)
    AppMeta: optional(null),  // For version info
    loadMiniCycle: optional(null),  // In-place UI refresh: a factory reset, and a restore that cannot reload (finishRestore)
    showLoader: optional(null),  // Loading overlay from uiBoot
    hideLoader: optional(null),  // Loading overlay from uiBoot
    hideMainMenu: optional(null),  // Close settings menu after restore/reset
    closeAllModals: optional(null),  // Close all open modals after restore/reset
    appInit: optional(null),  // For full re-init after factory reset (triggers onboarding)
    showPromptModal: optional(null),  // For naming backups
    // Factory reset closes undo's IndexedDB connection before deleting the
    // databases, then reopens it so a SECOND reset works without a page reload.
    closeUndoIndexedDB: optional(null),
    initUndoIndexedDB: optional(null),
    // Restoring the pre-migration copy: undo snapshots were taken of the state
    // being replaced, so an undo afterwards would put one back over the copy.
    clearAllUndoHistory: optional(null)
});

/** @type {{AppState: Object, showNotification: Function, showConfirmationModal: Function, safeAddEventListener: Function, BackupManager: Object|null, AppMeta: Object|null, loadMiniCycle: Function|null, showLoader: Function|null, hideLoader: Function|null, hideMainMenu: Function|null, closeAllModals: Function|null, appInit: Object|null}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Inject dependencies for the backup/restore manager module.
 * @param {Object} dependencies - Dependencies including AppState, showNotification, etc.
 * @returns {void}
 */
export function setBackupRestoreManagerDependencies(dependencies) {
    di.setDependencies(dependencies);
}

// ============================================================================
// IDEMPOTENCY GUARDS
// ============================================================================

const _initialized = {
    backupButton: false,
    restoreButton: false,
    resetButton: false,
    preMigration: false,
    autoBackups: false,
    storageStatus: false
};

const LITE_STORAGE_KEYS = Object.freeze([
    STORAGE_KEYS.LITE_DATA,
    STORAGE_KEYS.LITE_MODE,
    STORAGE_KEYS.LITE_THEME,
    STORAGE_KEYS.LITE_CYCLES,
    STORAGE_KEYS.LITE_LIFETIME_COMPLETED,
    STORAGE_KEYS.LITE_TODO_DELETED,
    STORAGE_KEYS.LITE_CELEBRATED_BADGES,
    STORAGE_KEYS.LITE_CELEBRATED_CLEARED_BADGES,
    STORAGE_KEYS.LITE_NOTIFICATIONS,
    STORAGE_KEYS.LITE_FOCUS_MODE
]);

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Show loading overlay, reload AppState + UI in place, then hide overlay.
 * Faster than location.reload() and avoids iOS PWA offline issues where
 * reload can bypass the service worker in standalone mode.
 * @param {string} logContext - Console label for the operation (e.g. 'Restore')
 * @param {Object} [options] - Optional behaviour flags
 * @param {boolean} [options.fullReinit=false] - When true, runs appInit.runInitialSetup()
 *   instead of loadMiniCycle(). Used after factory reset to trigger onboarding flow.
 * @param {boolean} [options.armFirstRunChoice=false] - The choice screen is up and IS the
 *   loader; leave it alone.
 * @param {boolean} [options.reloadPageAfter=false] - Once the in-place re-init is done,
 *   finish with a real page load if one is safe (reloadAfterReset).
 * @returns {void}
 */
function reloadWithLoader(logContext, options = {}) {
    const { fullReinit = false, armFirstRunChoice = false, reloadPageAfter = false } = options;

    // Close all open modals and the settings menu BEFORE showing the loader
    _deps.closeAllModals?.();
    _deps.hideMainMenu?.();

    // Show loading overlay via DI (from uiBoot)
    // When the choice screen is up it IS the loader — showing the import spinner
    // over it would replace the buttons with "Loading routines...".
    if (!armFirstRunChoice) _deps.showLoader?.(getLabel('notify.importLoading'));

    setTimeout(async () => {
        try {

            // ── Render the DATALESS state ──────────────────────────────────
            // This function re-renders IN PLACE; there is no page reload. Every
            // surface below is written by a routine-scoped updater that only runs
            // when a cycle EXISTS, and a factory reset produces exactly the state
            // none of them handle — so each one keeps showing the deleted
            // routine's values until something else happens to re-render it.
            //
            // Two of these were fixed one at a time after they reached users (the
            // task list, then the title). They are grouped here so the next
            // surface is a line in this block rather than a third bug report.

            // Clear the task list DOM so stale tasks don't linger
            const taskList = document.getElementById(DOM_IDS.TASK_LIST);
            if (taskList) {
                taskList.innerHTML = '';
                document.body.classList.add(DOM_CLASSES.TASKS_EMPTY);
            }

            // The completed list is a SEPARATE element — clearing #taskList does
            // not touch it, so a completed task outlived the routine it belonged to.
            const completedList = document.getElementById(DOM_IDS.COMPLETED_TASK_LIST);
            if (completedList) completedList.innerHTML = '';

            // ...and the routine title, for the same reason. Both title writers
            // only run when a cycle EXISTS — routineLoader.updateCycleUIState()
            // takes one as an argument, and appInit returns early on
            // `if (!currentCycle)`. A factory reset produces exactly the state
            // neither handles, so the header kept showing the name of the
            // routine that had just been deleted while state read activeCycleId
            // = null. Cleared here beside the task list, which had the same
            // problem and the same fix.
            const titleEl = document.getElementById(DOM_IDS.MINI_CYCLE_TITLE);
            if (titleEl) titleEl.textContent = getLabel('routine.untitledCycle');

            const AppState = getAppStateInstance();
            AppState?.reload?.();

            // Stats counters. updateStatsPanel() ALREADY computes zeros correctly
            // when there is no active cycle — it just was not being called here, so
            // three counters kept reading the deleted routine's cycle count
            // (measured Aug 2026: "42 cycles Completed" with empty storage). Call
            // it rather than writing "0" by hand, which would duplicate the label
            // formatting and drift from it.
            try {
                await _deps.updateStatsPanel?.();
            } catch (e) {
                console.warn('Could not refresh stats after reset:', e);
            }

            // The progress bar holds its fill in an INLINE style
            // (progressBar.style.transform = scaleX(...)), so clearing the task
            // lists above does not touch it — it kept showing the deleted
            // routine's completion until a manual reload (reported Aug 2026,
            // measured at scaleX(0.666667) with zero task rows).
            //
            // updateProgressBar() reads the active routine from AppState, so it runs
            // AFTER AppState.reload() above and reflects whatever state settled on.
            // After a factory reset that is no data at all (neutralizeAppState nulled
            // it and reload() finds nothing in storage), so the bar resolves to 0 with
            // no special empty-state branch; after a restore it shows the restored
            // routine's progress.
            try {
                _deps.updateProgressBar?.();
            } catch (e) {
                console.warn('Could not reset the progress bar after reset:', e);
            }

            if (fullReinit && _deps.appInit?.runInitialSetup) {
                // Full re-init: creates fresh data if needed, checks onboarding, loads UI
                await _deps.appInit.runInitialSetup();
            } else if (typeof _deps.loadMiniCycle === 'function') {
                _deps.loadMiniCycle();
            }
        } catch (error) {
            console.error(`❌ ${logContext} reload failed:`, error);
        } finally {
            // Leave it up when it is hosting the choice screen — the pick's own
            // handler hides it (see rearmFirstRunChoiceScreen).
            if (!armFirstRunChoice) _deps.hideLoader?.();
            // The copy may have appeared (an older document was just restored and
            // migrated) or gone (factory reset); keep the Settings block truthful.
            refreshPreMigrationCopyControls();
            if (reloadPageAfter) reloadAfterReset();
        }
    }, 400);
}

const APP_DATABASES = ['miniCycle_backups', 'miniCycleUndoHistory', 'miniCycleBackgroundDB', 'miniCycleTestResultsDB'];

/**
 * Which of the app's databases still exist. Used to verify a factory reset
 * rather than assume it: deleteDatabase can be blocked by an open connection and
 * the reset's handler settles on `blocked` and continues.
 *
 * indexedDB.databases() is unsupported on Firefox and older Safari, and can
 * throw anywhere. Both cases report `supported: false` rather than an empty
 * `remaining` — an empty list from an enumeration that never ran is
 * indistinguishable from a clean reset, and the caller used to read it as one
 * and announce success on exactly the browsers it could not check.
 * @returns {Promise<{supported: boolean, remaining: string[]}>}
 */
async function listRemainingAppDatabases() {
    try {
        if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') {
            return { supported: false, remaining: [] };
        }
        const present = await indexedDB.databases();
        const names = present.map(d => d?.name).filter(Boolean);
        return { supported: true, remaining: APP_DATABASES.filter(name => names.includes(name)) };
    } catch (e) {
        console.warn('Could not enumerate databases after reset:', e);
        return { supported: false, remaining: [] };
    }
}

/**
 * Put the static first-run choice screen (create / sample / learn) back up.
 *
 * A factory reset re-initialises IN PLACE — no page load — so the pre-paint
 * script that normally raises this screen never runs again. Without this,
 * appInit saw no `first-run-mode` on the loader, took its legacy branch, and
 * silently created "Your First Routine": a reset that decided for the user.
 *
 * Restoring the button labels from data-label matters for repeat resets — the
 * click handler overwrites each label with its data-busy text and disables it,
 * so a second reset would otherwise show three dead buttons reading
 * "Setting up your routine…".
 *
 * @returns {boolean} true when the screen is up and appInit should wait for a pick
 */
function rearmFirstRunChoiceScreen() {
    const loader = document.getElementById(DOM_IDS.APP_LOADER);
    const choice = document.getElementById(DOM_IDS.FIRST_RUN_CHOICE);
    if (!loader || !choice) return false;

    document.documentElement.classList.add(DOM_CLASSES.MC_FIRST_RUN);
    // The same state a first-run page load starts in: critical.css hides the
    // app and the footer under .app-loading, which is also what keeps Tab on
    // this screen instead of running into the controls under it. Removed again
    // by the choice handler below.
    document.body.classList.add(DOM_CLASSES.APP_LOADING);
    loader.classList.add(DOM_CLASSES.FIRST_RUN_MODE);
    loader.classList.remove(DOM_CLASSES.FADE_OUT);
    loader.style.display = '';
    loader.setAttribute('data-awaiting-choice', 'true');
    loader.setAttribute('aria-busy', 'false');

    choice.querySelectorAll(`.${DOM_CLASSES.FIRST_RUN_BTN}`).forEach((btn) => {
        btn.disabled = false;
        btn.classList.remove(DOM_CLASSES.FIRST_RUN_BTN_CHOSEN);
        const label = btn.getAttribute('data-label');
        if (label) btn.textContent = label;
    });

    // Bind the pick handler ourselves. The static one in miniCycle.html is
    // installed by a controller that returns early unless <html> carried
    // mc-first-run AT PAGE LOAD — which is false for every in-place reset, so
    // without this the screen came back up with three inert buttons. Guarded by
    // a dataset flag so repeat resets don't stack listeners; harmless when the
    // static handler IS present, because it disables the buttons first and the
    // `btn.disabled` check below then makes this a no-op for that click.
    if (choice.dataset.resetChoiceBound !== '1') {
        choice.dataset.resetChoiceBound = '1';
        choice.addEventListener('click', (e) => {
            const btn = e.target?.closest?.(`.${DOM_CLASSES.FIRST_RUN_BTN}`);
            if (!btn || btn.disabled) return;
            const value = btn.getAttribute('data-choice');
            try { sessionStorage.setItem(STORAGE_KEYS.FIRST_RUN_CHOICE_SESSION, value); }
            catch (err) { /* private mode — routing falls back to the event below */ }
            try { localStorage.setItem(STORAGE_KEYS.FIRST_RUN_CHOICE_MADE, '1'); }
            catch (err) { /* worst case the choice screen re-shows next launch */ }

            choice.querySelectorAll(`.${DOM_CLASSES.FIRST_RUN_BTN}`).forEach((b) => { b.disabled = true; });
            btn.classList.add(DOM_CLASSES.FIRST_RUN_BTN_CHOSEN);
            btn.textContent = btn.getAttribute('data-busy') || btn.textContent;

            document.dispatchEvent(new CustomEvent('firstrun:choice', { detail: { choice: value } }));
        });
    }

    // Nothing else tears the screen down on this path: the pre-paint controller
    // is long gone and boot's fade-out already ran.
    document.addEventListener('firstrun:choice', () => {
        document.documentElement.classList.remove(DOM_CLASSES.MC_FIRST_RUN);
        document.body.classList.remove(DOM_CLASSES.APP_LOADING);
        loader.classList.remove(DOM_CLASSES.FIRST_RUN_MODE);
        loader.setAttribute('data-awaiting-choice', 'false');
        _deps.hideLoader?.();
    }, { once: true });

    // The screen's two rotating lines (the use case under the tagline and the
    // tip at the bottom) are timers in miniCycle.html's inline scripts that
    // stop themselves at the user's first pick — and on a returning-user load
    // the use-case one never started. Re-armed this way, the screen came back
    // with both frozen until the app was relaunched. The inline scripts
    // listen for this and restart them.
    document.dispatchEvent(new CustomEvent(EVENTS.FIRST_RUN_REARM));

    return true;
}

/**
 * Finish a restore with a page reload (Nov 2026). Restore used to re-render in
 * place, and only what reloadWithLoader redraws by hand followed the restored
 * data: anything a module reads once at boot kept the old document until the
 * app was relaunched — the Games menu, for one, stayed hidden after restoring
 * a backup that had it unlocked. A fresh load builds everything from the
 * restored data. The notice that used to show here rides across the reload in
 * sessionStorage and shows once the app is up (showRestoreNoticeAfterReload).
 * Where a reload would not come back (no service worker and no network), it
 * falls back to the in-place re-render, notice included.
 *
 * Safe to reload: the caller has neutralised AppState, so its unload flush
 * has nothing to write over the restored document.
 * @param {string} logContext - Console label (e.g. 'Restore')
 * @param {{message: string, type: string, duration: number}} notice
 * @returns {Promise<void>}
 */
async function finishRestore(logContext, notice) {
    if (await canReloadAfterRestore()) {
        try {
            sessionStorage.setItem(STORAGE_KEYS.RESTORE_NOTICE_SESSION, JSON.stringify(notice));
        } catch {
            // Private mode: the notice is lost; the restored data is not.
        }
        _deps.closeAllModals?.();
        _deps.hideMainMenu?.();
        _deps.showLoader?.(getLabel('boot.restoringBackup'));
        window.location.reload();
        return;
    }
    _deps.showNotification(notice.message, notice.type, notice.duration);
    reloadWithLoader(logContext);
}

/**
 * The notice a restore carried across its reload (finishRestore), shown once
 * the reloaded app is up, then dropped.
 * @returns {void}
 */
function showRestoreNoticeAfterReload() {
    let notice = null;
    try {
        const raw = sessionStorage.getItem(STORAGE_KEYS.RESTORE_NOTICE_SESSION);
        sessionStorage.removeItem(STORAGE_KEYS.RESTORE_NOTICE_SESSION);
        notice = raw ? JSON.parse(raw) : null;
    } catch {
        return;   // sessionStorage blocked, or the entry unreadable: nothing to show
    }
    if (!notice || typeof notice.message !== 'string' || !notice.message) return;
    Promise.resolve(_deps.appInit?.waitForApp?.()).then(() => {
        _deps.showNotification(notice.message, notice.type || 'success', notice.duration || UI_TIMEOUTS.NOTIFICATION_EXTENDED);
    });
}

/**
 * Whether a page reload after a RESTORE will come back up. Unlike a factory
 * reset, a restore leaves the service worker and its caches alone, so while
 * one controls this page it serves the reload, offline too. Without one (a
 * browser that refused it), only the network can — the reset's probe decides.
 * @returns {Promise<boolean>}
 */
async function canReloadAfterRestore() {
    if (isNativeApp() || isDesktopApp()) return true;
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) return true;
    return canReloadAfterReset();
}

/**
 * Whether a page reload after a factory reset will come back up.
 *
 * The reset has just unregistered the service worker and emptied the caches,
 * so a reload is a cold network load; offline it is a blank page, and
 * `navigator.onLine` is not to be trusted for that (it reports online on iOS
 * with no connectivity — see BOOT_TIMEOUTS.SW_READY_WAIT). So: a native or
 * desktop shell serves the page from its own bundle and can always reload;
 * on the web, actually fetch something small and uncached and let the answer
 * decide. `version.js` is the file every load requests anyway.
 *
 * The probe is a HEAD request: an unregistered service worker still controls
 * this page until it navigates, and the worker answers a GET for version.js
 * itself with a synthetic copy — offline, from memory, 200 OK (measured Oct
 * 2026: `fromServiceWorker: true` with no network at all, which would have
 * reloaded an offline PWA into a blank page). The worker ignores non-GET
 * requests altogether, so a HEAD goes straight to the network or fails
 * honestly — and the journey suite can intercept it, which it cannot for a
 * fetch the worker makes on the page's behalf. `_cb=` keeps it unmistakably a
 * probe, and `no-store` keeps the HTTP cache out of the answer.
 * @returns {Promise<boolean>}
 */
async function canReloadAfterReset() {
    if (isNativeApp() || isDesktopApp()) return true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    try {
        const res = await fetch(`./version.js?_cb=reset-probe-${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
        return !!res.ok;
    } catch {
        return false;
    }
}

/**
 * Finish a factory reset with a real page load when one is safe (see
 * canReloadAfterReset). The in-place re-init has already put the choice screen
 * back, so the user is never left on a dead screen if the probe says no — that
 * path is what an offline iOS PWA gets, and what the reset journey exercises by
 * blocking the probe. A fresh load is still the honest end state: every
 * pre-paint decision (mc-first-run, the inline controller, the rotations) runs
 * exactly as on a new install instead of being re-created by hand.
 * @returns {Promise<boolean>} true when a reload was issued
 */
async function reloadAfterReset() {
    if (!(await canReloadAfterReset())) return false;
    window.location.reload();
    return true;
}

function getAppStateInstance() {
    return typeof _deps.AppState === 'function' ? _deps.AppState() : _deps.AppState;
}

/**
 * The factory reset question. When a plugin has saved something on this device
 * the question says so: a full wipe deletes that too, which is not what
 * removing a plugin does (removing keeps its data).
 * @param {Object|null|undefined} state - The current document
 * @returns {string}
 */
export function buildFactoryResetMessage(state) {
    return listPluginIdsWithData(state).length > 0
        ? getLabel('modal.factoryResetMessageWithPlugins')
        : getLabel('modal.factoryResetMessage');
}

/** describePluginsInBackup() status → the label that words it. */
const RESTORE_PLUGIN_LABELS = Object.freeze({
    restores: 'modal.restorePluginRestores',
    notAdded: 'modal.restorePluginNotAdded',
    newer: 'modal.restorePluginNewer',
    unknown: 'modal.restorePluginUnknown',
    unreadable: 'modal.restorePluginUnreadable'
});

/**
 * The restore question, with the plugins found in the backup and what will
 * happen to each one's data. Worked out from the file alone, before anything
 * is changed and without running plugin code. A plugin this version offers is
 * named by its label; any other by the id in the file (the confirmation modal
 * escapes its message, so the id is shown as text).
 * @param {string} message - The question for this kind of restore
 * @param {string} payload - The document being restored, as a JSON string
 * @param {ReadonlyArray<Object>} [offered] - Override the catalog (tests)
 * @returns {string} `message`, unchanged when the backup holds no plugin data
 */
export function buildRestoreMessage(message, payload, offered = listAvailablePlugins()) {
    const found = describePluginsInBackup(payload, offered);
    if (found.length === 0) return message;
    const list = found.map(({ id, status }) => {
        const entry = offered.find(item => item.id === id);
        return getLabel(RESTORE_PLUGIN_LABELS[status], { vars: { name: entry ? getLabel(entry.nameKey) : id } });
    }).join(', ');
    return `${message} ${getLabel('modal.restorePluginsFound', { vars: { list } })}`;
}

/**
 * Whether miniCycle Lite has saved anything on this device: the same keys a
 * backup carries for it. Factory Reset then offers to keep it (Dec 2026, the
 * owner's ask).
 * @returns {boolean}
 */
export function hasLiteData() {
    try {
        return collectLiteStorageSnapshot() !== null;
    } catch {
        return false;   // storage unavailable: nothing to offer
    }
}

/**
 * One of Lite's own localStorage keys: the listed ones, and any other key Lite
 * names with its prefix (its sound and "new look" flags are not listed). Lite
 * is the owner's frozen version, so the prefix covers keys a later Lite adds.
 * @param {string} key
 * @returns {boolean}
 */
export function isLiteStorageKey(key) {
    return LITE_STORAGE_KEYS.includes(key) || key.startsWith(STORAGE_KEYS.LITE_DATA);
}

function collectLiteStorageSnapshot() {
    const liteStorage = {};
    let hasLiteData = false;

    LITE_STORAGE_KEYS.forEach((key) => {
        const value = localStorage.getItem(key);
        if (value !== null) {
            liteStorage[key] = value;
            hasLiteData = true;
        }
    });

    return hasLiteData ? liteStorage : null;
}

// Keys the exporters themselves collect — mirrors collectBackupEntries() in
// orchestrator.js. Restoring only these means a hand-edited file cannot use a
// backup to write arbitrary localStorage entries.
const RESTORE_EXTRA_KEYS = Object.freeze(['lastUsedMiniCycle', 'milestoneUnlocks', 'darkModeEnabled', 'currentTheme']);

function isRestorableStorageKey(name) {
    return name.startsWith('miniCycle') || name.startsWith('__miniCycle') || RESTORE_EXTRA_KEYS.includes(name);
}

/**
 * Convert the pre-boot rescue screen's export into the canonical backup shape.
 *
 * Two different backup formats exist. Create Backup (above) writes
 * `{ schemaVersion, miniCycleData, liteStorage? }`; orchestrator.js's crash-screen
 * `downloadDataBackup()` writes `{ type: 'miniCycle-backup', keys: {...raw localStorage} }`.
 * Until v2.506 each restore entry point accepted only ONE of them — the first-run
 * screen took the rescue shape and rejected every Settings backup, and this path
 * did the reverse, so a crash-screen export could not be restored from anywhere a
 * user with working data could reach.
 *
 * Normalizing up front (before sanitization) rather than adding a branch below is
 * what keeps sanitize → validate → confirm → restore identical for both formats;
 * a dedicated branch would have restored rescue backups UNSANITIZED, since
 * sanitizeImportedData() only recognizes the canonical and legacy shapes.
 *
 * @param {object} payload - a parsed rescue-screen backup
 * @returns {object} the same data in Create Backup's shape
 */
function rescuePayloadToBackupData(payload) {
    const liteStorage = {};
    const extraStorageKeys = {};
    let hasLite = false;

    for (const [name, value] of Object.entries(payload.keys)) {
        if (typeof value !== 'string' || name === STORAGE_KEYS.DATA) continue;
        if (LITE_STORAGE_KEYS.includes(name)) {
            liteStorage[name] = value;
            hasLite = true;
        } else if (isRestorableStorageKey(name)) {
            extraStorageKeys[name] = value;
        }
    }

    const converted = {
        schemaVersion: SCHEMA.CURRENT,
        miniCycleData: payload.keys[STORAGE_KEYS.DATA],
        backupMetadata: {
            createdAt: payload.exportedAt,
            version: payload.appVersion,
            schemaVersion: SCHEMA.CURRENT,
            source: 'miniCycle rescue screen'
        }
    };
    if (hasLite) converted.liteStorage = liteStorage;
    if (Object.keys(extraStorageKeys).length > 0) converted.extraStorageKeys = extraStorageKeys;
    return converted;
}

/**
 * One follow-on write of a restore. These run AFTER the main document is in,
 * so a refusal here (the same quota error the main write guards against) must
 * not escape: the document is already restored and the caller still has to
 * re-arm the app. Returns whether the write landed.
 * @param {string} key
 * @param {string} value
 * @returns {boolean}
 */
function writeRestoredKey(key, value) {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (err) {
        console.warn(`⚠️ Restore could not write "${key}" (keeping the restored document):`, err);
        return false;
    }
}

/**
 * Write the theme/progress keys a rescue export carries beside miniCycleData.
 * No-op for Create Backup files, which have no such keys.
 * @param {object|undefined} extraStorageKeys
 * @returns {boolean} false when any key could not be written
 */
function restoreExtraStorageKeys(extraStorageKeys) {
    if (!extraStorageKeys || typeof extraStorageKeys !== 'object' || Array.isArray(extraStorageKeys)) {
        return true;
    }
    let ok = true;
    for (const [name, value] of Object.entries(extraStorageKeys)) {
        if (typeof value === 'string' && isRestorableStorageKey(name)) {
            if (!writeRestoredKey(name, value)) ok = false;
        }
    }
    return ok;
}

/**
 * @param {object|undefined} liteStorage
 * @returns {boolean} false when any key could not be written
 */
function restoreLiteStorageSnapshot(liteStorage) {
    if (!liteStorage || typeof liteStorage !== 'object' || Array.isArray(liteStorage)) {
        return true;
    }

    const restorableEntries = Object.entries(liteStorage).filter(([key, value]) =>
        LITE_STORAGE_KEYS.includes(key) && typeof value === 'string'
    );
    if (restorableEntries.length === 0) {
        return true;
    }

    LITE_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));

    let ok = true;
    restorableEntries.forEach(([key, value]) => {
        if (!writeRestoredKey(key, value)) ok = false;
    });
    return ok;
}

/**
 * Neutralize AppState to prevent auto-saving during critical operations
 */
export function neutralizeAppState() {
    const AppState = getAppStateInstance();
    if (!AppState) {
        return;
    }

    try {
        if (AppState.saveTimeout) {
            clearTimeout(AppState.saveTimeout);
            AppState.saveTimeout = null;
        }
        AppState.data = null;
        AppState.isDirty = false;
        AppState.isInitialized = false;
    } catch (e) {
        console.warn('AppState neutralization warning:', e);
    }
}

// ============================================================================
// BACKUP FILE DOWNLOAD (reusable — called by backup button AND backup reminder)
// ============================================================================

/**
 * The state document as a JSON string for a backup, taken from live AppState.
 * Persistence can fail (quota) while memory is still current; the file must
 * still carry what the user sees, including when no previous stored document
 * exists. Do not read localStorage for this — a failed save leaves it stale.
 *
 * @param {Object} AppState
 * @returns {string|null}
 */
function serializeLiveMiniCycleData(AppState) {
    const currentState = AppState?.get?.();
    if (!currentState) return null;
    let payload;
    try {
        payload = JSON.stringify(currentState);
    } catch (serializeError) {
        console.error('Could not serialize in-memory state for backup:', serializeError);
        return null;
    }
    if (!validateStatePayloadString(payload)) {
        console.error('In-memory state failed structure validation for backup');
        return null;
    }
    return payload;
}

/**
 * Build the backup file: the live AppState serialized with its metadata (and the
 * lite-storage snapshot when present), as a Blob plus a safe .json file name.
 * Snapshots at BUILD time, not click time — a name prompt or a save dialog can
 * sit open for minutes, and edits made meanwhile belong in the backup.
 * Returns null (after telling the user) when there is nothing to export.
 * @param {Object} AppState
 * @param {string} fileName - requested name; sanitized, `.json` appended if missing
 * @param {string} defaultName - used when the sanitized name is empty
 * @returns {{ blob: Blob, name: string } | null}
 */
function buildBackupFile(AppState, fileName, defaultName) {
    AppState.forceSave?.();  // best-effort flush; failures are reported by save()
    const miniCycleData = serializeLiveMiniCycleData(AppState);
    if (!miniCycleData) {
        _deps.showNotification(getLabel('notify.backupNoData'), 'error');
        return null;
    }
    const currentState = AppState.get();
    const liteStorage = collectLiteStorageSnapshot();
    const backupData = {
        schemaVersion: SCHEMA.CURRENT,
        miniCycleData,
        backupMetadata: {
            createdAt: Date.now(),
            version: _deps.AppMeta?.version || currentState?.metadata?.version || APP_VERSION,
            schemaVersion: currentState?.metadata?.schemaVersion || SCHEMA.CURRENT,
            includesLiteStorage: Boolean(liteStorage),
            source: 'miniCycle App'
        }
    };
    if (liteStorage) {
        backupData.liteStorage = liteStorage;
    }

    const safeName = String(fileName || '').replace(/[<>:"/\\|?*]/g, '').trim() || defaultName;
    const name = safeName.endsWith('.json') ? safeName : `${safeName}.json`;
    const text = JSON.stringify(backupData, null, 2);
    const blob = new Blob([text], { type: 'application/json' });
    return { blob, name, text };
}

/**
 * Inside the native app, hand the backup to the share sheet so the user picks
 * where it goes ("Save to Files" opens the folder picker on iOS; Drive / Files
 * on Android). Until Oct 2026 the native app took the download path, which the
 * WebView silently drops — and then announced "Backup created successfully!"
 * for a file that was never written.
 *
 * @returns {Promise<'saved'|'cancelled'|null>} null = not inside the native app
 *   or the plugins are unavailable; the caller falls through to its own path.
 */
async function shareBackupNative(AppState, fileName, defaultName) {
    if (!isNativeApp()) return null;
    const file = buildBackupFile(AppState, fileName, defaultName);
    if (!file) return false;

    // Android, in order of preference:
    //  1. the system Save As dialog (app-local SaveAs plugin) — the user picks
    //     the folder, Drive, SD card; a closed dialog is 'cancelled', nothing
    //     else runs (the reset's safety gate relies on that answer);
    //  2. the public Documents folder — "download to device", visible in the
    //     Files app, when the plugin is unavailable or the write failed;
    //  3. the share sheet below, which lists apps rather than a folder and
    //     read as "share this" (reported Oct 2026), as the last resort.
    if (getNativePlatform() === 'android') {
        const picked = await saveFileAsNative({ data: file.text, fileName: file.name });
        if (picked.handled) {
            if (picked.cancelled) return 'cancelled';
            markBackupSaved(AppState);
            return 'saved';
        }
        const saved = await saveFileToDocumentsNative({ data: file.text, fileName: file.name });
        if (saved.handled) {
            _deps.showNotification(getLabel('notify.backupSavedToDocuments', { vars: { name: file.name } }), 'success', UI_TIMEOUTS.NOTIFICATION_LONG);
            AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.lastFileBackupTimestamp = Date.now();
            }, false, { system: true });
            return 'saved';
        }
    }

    const result = await shareRoutineFileNative({
        data: file.text,
        fileName: file.name,
        title: getLabel('noun.backupFileType')
    });
    if (!result.handled) return null;
    if (result.cancelled) return 'cancelled';
    markBackupSaved(AppState);
    return 'saved';
}

/** Tell the user, and record the timestamp the backup-reminder system reads. */
function markBackupSaved(AppState) {
    _deps.showNotification(getLabel('notify.backupCreated'), 'success', UI_TIMEOUTS.NOTIFICATION_LONG);
    AppState.update(state => {
        if (!state.settings) state.settings = {};
        state.settings.lastFileBackupTimestamp = Date.now();
    }, false, { system: true });
}

/**
 * The suggested backup file name, dated by the user's own calendar day.
 *
 * Until Dec 2026 this was `toISOString().slice(0, 10)`, the UTC date: in any
 * negative offset an evening backup was named for tomorrow (found in a review;
 * formatLocalDate's header records the same bug in recurring dates).
 *
 * @param {Date} [date] - When the backup is made (defaults to now)
 * @returns {string} e.g. "mini-cycle-backup-2026-12-10" (no extension)
 */
export function defaultBackupName(date = new Date()) {
    return `mini-cycle-backup-${formatLocalDate(date)}`;
}

/**
 * Save a backup where the USER chooses. Uses the File System Access API's native
 * "Save As" dialog when the browser has it (Chromium, Electron); otherwise, or if
 * the dialog fails for any reason other than the user closing it, falls back to
 * the plain download that downloadBackupFile() performs.
 *
 * Asynchronous by nature (the dialog), so unlike downloadBackupFile() it reports
 * three outcomes — the factory reset needs to tell "user said no" apart from
 * "could not save":
 *   'saved'      a file was written or handed to the browser
 *   'cancelled'  the user closed the Save dialog; nothing was written, no fallback
 *   false        nothing to export, or the export failed
 *
 * @param {Object} [options]
 * @param {string} [options.suggestedName] - file name offered in the dialog (no extension needed)
 * @param {boolean} [options.fallbackNamePrompt=false] - when there is no Save dialog
 *   (Safari, iOS, Android, Firefox), ask for a file name in-app before downloading —
 *   what the Backup All button always did. The native dialog asks for the name
 *   itself, so with it available the in-app prompt would be a second question.
 * @returns {Promise<'saved'|'cancelled'|false>}
 */
export async function saveBackupFileAs(options = {}) {
    const AppState = getAppStateInstance();
    if (!AppState?.isReady?.()) {
        console.error('AppState required for backup');
        _deps.showNotification(getLabel('notify.backupNoData'), 'error');
        return false;
    }
    const defaultName = defaultBackupName();
    const wanted = options.suggestedName || defaultName;

    // Native app: the share sheet IS the "where" — no Save dialog, no name prompt.
    const native = await shareBackupNative(AppState, wanted, defaultName);
    if (native !== null) return native;

    if (typeof window.showSaveFilePicker === 'function') {
        let handle = null;
        try {
            handle = await window.showSaveFilePicker({
                suggestedName: wanted.endsWith('.json') ? wanted : `${wanted}.json`,
                types: [{ description: getLabel('noun.backupFileType'), accept: { 'application/json': ['.json'] } }]
            });
        } catch (error) {
            // AbortError = the user closed the dialog. That is an answer, not a
            // failure — do NOT fall through to a download they just declined.
            if (error?.name === 'AbortError') return 'cancelled';
            console.warn('Save dialog unavailable, falling back to download:', error);
        }
        if (handle) {
            const file = buildBackupFile(AppState, handle.name || wanted, defaultName);
            if (!file) return false;
            try {
                const writable = await handle.createWritable();
                await writable.write(file.blob);
                await writable.close();
                markBackupSaved(AppState);
                return 'saved';
            } catch (error) {
                console.warn('Writing the chosen file failed, falling back to download:', error);
            }
        }
    }

    return downloadBackupFile({ skipNamePrompt: !options.fallbackNamePrompt }) ? 'saved' : false;
}

/**
 * Download the current app state as a .json backup file.
 * This is the core backup logic extracted for reuse by both the
 * settings backup button and the backup reminder module.
 *
 * @param {Object} [options]
 * @param {boolean} [options.skipNamePrompt=false] - Skip the name prompt dialog
 * @returns {boolean} true if backup was initiated, false on error
 */
export function downloadBackupFile(options = {}) {
    const AppState = getAppStateInstance();
    if (!AppState?.isReady?.()) {
        console.error('AppState required for backup');
        _deps.showNotification(getLabel('notify.backupNoData'), 'error');
        return false;
    }

    // Best-effort flush so disk matches memory when storage is writable.
    // Quota (or any other write failure) must not block the export — the file
    // is built from AppState, not from whatever localStorage last accepted.
    // No try/catch: forceSave() is async, so anything that fails inside it
    // surfaces as a rejected promise a synchronous catch could never see.
    // save() reports its own failures — quota raises the persistent
    // storage-full warning that sends the user here in the first place.
    AppState.forceSave?.();

    const defaultName = defaultBackupName();

    // Returns true only when a file was actually handed to the browser. The
    // factory reset's pre-wipe safety net depends on this: it must not wipe
    // after an export that quietly produced nothing.
    const createAndDownload = (fileName) => {
        // Native app: route through the share sheet instead of a download the
        // WebView would drop. Async by nature; markBackupSaved runs inside it
        // only when the sheet was not cancelled. Callers needing the outcome
        // use saveBackupFileAs(), which awaits the same path.
        if (isNativeApp()) {
            shareBackupNative(AppState, fileName, defaultName).catch((e) => {
                console.warn('Native backup share failed:', e);
            });
            return true;
        }
        const file = buildBackupFile(AppState, fileName, defaultName);
        if (!file) return false;

        const backupUrl = URL.createObjectURL(file.blob);
        const a = document.createElement('a');
        a.href = backupUrl;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(backupUrl);

        markBackupSaved(AppState);
        return true;
    };

    // The name prompt is for the plain-download path only: in the native app the
    // share sheet names and places the file (Save to Files asks for both).
    if (!options.skipNamePrompt && _deps.showPromptModal && !isNativeApp()) {
        _deps.showPromptModal({
            title: getLabel('notify.backupNamePrompt'),
            icon: 'download',
            placeholder: getLabel('notify.backupNamePlaceholder'),
            defaultValue: defaultName,
            confirmText: getLabel('settings.backupAll'),
            callback: (name) => {
                if (name !== null) {
                    createAndDownload(name || defaultName);
                }
            }
        });
    } else {
        // Non-interactive path: hand back what actually happened. The prompt
        // path still returns true for "prompt opened" — its result arrives
        // later, in the callback.
        return createAndDownload(defaultName);
    }

    return true;
}

// ============================================================================
// BACKUP FUNCTIONS
// ============================================================================

/**
 * Setup backup button functionality
 */
export function setupBackupButton() {
    // ✅ Idempotency guard
    if (_initialized.backupButton) {
        return;
    }
    _initialized.backupButton = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('BackupRestoreManager: safeAddEventListener dependency not injected');
        return;
    }

    const backupBtn = document.getElementById(DOM_IDS.BACKUP_MINI_CYCLES);
    if (!backupBtn) return;

    // Save where the user chooses. Until Oct 2026 this went straight to the
    // anchor download, so the file landed wherever the browser puts downloads
    // with no say in it — while the factory reset's safety backup, two buttons
    // down, opened a real Save As dialog. Same writer for both now; browsers
    // without the dialog keep the name prompt + download they always had.
    backupBtn._clickHandler = () => {
        saveBackupFileAs({ fallbackNamePrompt: true });
    };

    safeAddEventListener(backupBtn, "click", backupBtn._clickHandler);
}

/**
 * Setup restore button functionality
 */
export function setupRestoreButton() {
    // ✅ Idempotency guard
    if (_initialized.restoreButton) {
        return;
    }
    _initialized.restoreButton = true;

    // Runs once per page load, at boot: the place to show the notice a
    // restore carried across its reload.
    showRestoreNoticeAfterReload();

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('BackupRestoreManager: safeAddEventListener dependency not injected');
        return;
    }

    const restoreBtn = document.getElementById(DOM_IDS.RESTORE_MINI_CYCLES);

    if (!restoreBtn) return;

    let fileInput = null;
    let isPickerOpen = false;

    const resetPicker = () => { isPickerOpen = false; };

    const handleRestore = () => {
        if (isPickerOpen) {
            return;
        }
        isPickerOpen = true;

        if (fileInput) {
            fileInput.remove();
            fileInput = null;
        }

        fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.id = "import-cycle-file-input";
        fileInput.name = "cycleImport";
        fileInput.accept = ".mcyc,.json,application/json,application/octet-stream";
        fileInput.style.display = "none";
        document.body.appendChild(fileInput);

        const onFocusAfterPicker = () => {
            resetPicker();
            window.removeEventListener("focus", onFocusAfterPicker);
            if (fileInput && !fileInput.files?.length) {
                fileInput.remove();
                fileInput = null;
            }
        };

        safeAddEventListener(window, "focus", onFocusAfterPicker, { once: true });

        fileInput._changeHandler = (event) => {
            const file = event.target.files[0];
            if (!file) {
                if (fileInput) {
                    fileInput.remove();
                    fileInput = null;
                }
                resetPicker();
                return;
            }

            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    await processRestoreData(e.target.result);
                } catch (error) {
                    console.error("Backup restore error:", error);
                    _deps.showNotification?.(getLabel('notify.backupRestoreError'), "error", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
                } finally {
                    if (fileInput) {
                        fileInput.remove();
                        fileInput = null;
                    }
                    resetPicker();
                    window.removeEventListener("focus", onFocusAfterPicker);
                }
            };

            reader.readAsText(file);
        };

        safeAddEventListener(fileInput, "change", fileInput._changeHandler, { once: true });
        fileInput.click();
    };

    restoreBtn._restoreHandler = handleRestore;
    safeAddEventListener(restoreBtn, "click", restoreBtn._restoreHandler);
}

/**
 * True for a single-routine export (.mcyc) rather than a whole backup: a name and
 * a task list, and none of a backup's document fields. Mirrored, ES5, in the
 * startup screen's inline restore (miniCycle.html).
 * @param {object} data - Parsed file
 * @returns {boolean}
 */
export function isRoutineFile(data) {
    return !!data && typeof data === 'object'
        && typeof data.name === 'string' && Array.isArray(data.tasks)
        && data.miniCycleData === undefined && data.type !== 'miniCycle-backup';
}

/**
 * The notice a restore ends with. It names what did not land rather than
 * claiming a full restore: plugin data first (it can hold history the user
 * cannot rebuild), then the display settings.
 * @param {boolean} settingsOk - Lite snapshot and extra keys all written
 * @param {string} pluginStatus - preparePluginsForRestore() status
 * @returns {{message: string, type: string, duration: number}}
 */
function restoreNotice(settingsOk, pluginStatus) {
    if (pluginStatus === 'partial') {
        return { message: getLabel('notify.restorePluginDataSkipped'), type: 'warning', duration: UI_TIMEOUTS.NOTIFICATION_PERSISTENT };
    }
    if (!settingsOk) {
        return { message: getLabel('notify.restorePartialSettings'), type: 'warning', duration: UI_TIMEOUTS.NOTIFICATION_PERSISTENT };
    }
    return { message: getLabel('notify.backupRestored'), type: 'success', duration: UI_TIMEOUTS.NOTIFICATION_EXTENDED };
}

/**
 * Process restore data from file
 * @param {string} fileContent - Raw file content
 * @returns {Promise<void>}
 */
async function processRestoreData(fileContent, options = {}) {

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024;
    if (fileContent.length > maxSize) {
        console.error('File too large:', fileContent.length, 'bytes');
        _deps.showNotification(getLabel('notify.fileTooLarge'), "error");
        return;
    }

    let backupData;
    try {
        backupData = JSON.parse(fileContent);
    } catch (parseErr) {
        console.error('JSON parse failed:', parseErr.message);
        _deps.showNotification(getLabel('notify.restoreNotABackup'), "error", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
        return;
    }

    // Validate backup data is an object
    if (typeof backupData !== 'object' || backupData === null) {
        console.error('Invalid backup data type:', typeof backupData);
        _deps.showNotification(getLabel('notify.restoreNotABackup'), "error", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
        return;
    }

    // A single routine (.mcyc, from Share / Download) is the likeliest wrong
    // pick here, so it gets told where it does go. Same test the importer uses
    // to accept one (cycleImportManager.processImportedData), and checked
    // before sanitizing, which could reject it with the generic message.
    if (isRoutineFile(backupData)) {
        console.error('Restore was given a routine file, not a backup');
        _deps.showNotification(getLabel('notify.restoreRoutineFile'), "error", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
        return;
    }

    // Normalize the rescue-screen export into the canonical shape BEFORE anything
    // below inspects it, so sanitize/validate/restore need no second branch.
    if (backupData.type === 'miniCycle-backup' && backupData.keys
        && typeof backupData.keys[STORAGE_KEYS.DATA] === 'string') {
        backupData = rescuePayloadToBackupData(backupData);
    }

    // Sanitize imported data (dynamic import to match settingsManager's versioned import)
    const version = _deps.AppMeta?.version;
    const { sanitizeImportedData } = await import(`../utils/dataSanitizer.js?v=${version}`);
    try {
        sanitizeImportedData(backupData);
    } catch (err) {
        console.error('Sanitization failed:', err);
        _deps.showNotification(getLabel('notify.restoreNotABackup'), 'error', UI_TIMEOUTS.NOTIFICATION_EXTENDED);
        return;
    }

    // Refuse a file this app cannot read BEFORE warning that restoring replaces
    // everything: that warning is only true of a file the restore can use, and until
    // Nov 2026 a routine file or a broken backup got it and failed only afterwards.
    // A pre-2.5 ("legacy") backup lands here too: pre-2.5 predates the public launch,
    // so the migration that converted it was retired Sep 2026
    // (docs/archive/SCHEMA_2_6_PLAN.md). 2.5 and 2.6 pass, and an older document is
    // migrated at the next boot.
    if (!isSupportedStoredVersion(backupData) || !backupData.miniCycleData) {
        console.error('Unrecognized backup format');
        _deps.showNotification(getLabel('notify.restoreNotABackup'), "error", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
        return;
    }

    // Structural validation, shared with the testing modal's IDB restore.
    if (!validateStatePayloadString(backupData.miniCycleData)) {
        console.error('miniCycleData failed structural validation');
        _deps.showNotification(getLabel('notify.backupCorruptData'), "error", UI_TIMEOUTS.NOTIFICATION_EXTENDED);
        return;
    }

    // ✅ Confirm before overwriting current data
    const showConfirmationModal = _deps.showConfirmationModal;
    if (!showConfirmationModal) {
        console.error('BackupRestoreManager: showConfirmationModal not available for restore confirmation');
        return;
    }

    return new Promise((resolve) => {
        showConfirmationModal({
            title: options.title || getLabel('modal.restoreBackupTitle'),
            icon: 'upload',
            message: buildRestoreMessage(options.message || getLabel('modal.restoreBackupMessage'), backupData.miniCycleData),
            confirmText: getLabel('modal.restoreBackupConfirm'),
            cancelText: getLabel('button.cancel'),
            destructive: true,
            callback: async (confirmed) => {
                if (!confirmed) {
                    _deps.showNotification(getLabel('notify.restoreCancelled'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
                    resolve();
                    return;
                }

                // Create safety backup before restore. Success must be TRACKED,
                // not assumed: a throw (IndexedDB unavailable — private mode,
                // quota) OR a missing BackupManager (DI miss, early call) used
                // to warn-and-proceed, overwriting current data with no safety
                // net and no user awareness. safetyBackupOk only flips after
                // the backup call actually succeeds, which covers both paths.
                let safetyBackupOk = false;
                try {
                    const BackupManager = _deps.BackupManager?.();
                    if (BackupManager) {
                        await BackupManager.createManualBackup(getLabel('diagBackup.nameSafety', { vars: { date: formatDateTime(new Date()) } }));
                        safetyBackupOk = true;
                    }
                } catch (backupErr) {
                    console.warn('Could not create safety backup:', backupErr);
                }

                if (!safetyBackupOk) {
                    // Friction only in the exact scenario where friction is
                    // protection: make the user explicitly accept restoring
                    // without a safety net.
                    const proceedAnyway = await new Promise((confirmResolve) => {
                        showConfirmationModal({
                            title: getLabel('modal.restoreNoSafetyBackupTitle'),
                            icon: 'exclamation-triangle',
                            message: getLabel('modal.restoreNoSafetyBackupMessage'),
                            confirmText: getLabel('modal.restoreNoSafetyBackupConfirm'),
                            cancelText: getLabel('button.cancel'),
                            destructive: true,
                            callback: confirmResolve
                        });
                    });
                    if (!proceedAnyway) {
                        _deps.showNotification(getLabel('notify.restoreCancelled'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
                        resolve();
                        return;
                    }
                }

                // Undo snapshots are per routine and hold only that routine's tasks;
                // a restore replaces the whole document. An Undo afterwards would
                // drop one routine's old tasks over the restored data while settings,
                // progress and every other routine stayed restored. The safety backup
                // above is the coherent way back, so the stack goes (as it does at the
                // migration boot and the pre-migration restore).
                try {
                    await _deps.clearAllUndoHistory?.();
                } catch (e) {
                    console.warn('Could not clear undo history before the restore:', e);
                }

                // Plugin data (the document's `plugins` section): a backup
                // made before a plugin existed must not wipe what this device
                // has, and a backup's own section is checked before it lands.
                // Read the device's state NOW — after the confirmation, before
                // AppState is neutralised below.
                const preparedPlugins = preparePluginsForRestore(
                    backupData.miniCycleData,
                    getAppStateInstance()?.get?.() ?? null
                );
                backupData.miniCycleData = preparedPlugins.payload;
                const pluginStatus = preparedPlugins.status;

                // Stop AppState from auto-saving
                neutralizeAppState();

                // The write can be refused (QuotaExceededError on a full
                // store). AppState is already neutralised above, and until
                // Oct 2026 the throw escaped this callback: the outer promise
                // never settled, nothing re-armed state, and the app sat
                // dead. Ordinary saves route quota errors through
                // AppState._handleQuotaError; restore gets its own path.
                // setItem is atomic, so on failure storage still holds the
                // previous document — reloading from it is the recovery.
                try {
                    localStorage.setItem(STORAGE_KEYS.DATA, backupData.miniCycleData);
                } catch (writeErr) {
                    console.error('❌ Restore could not write the document:', writeErr);
                    _deps.showNotification(getLabel('notify.restoreStorageFailed'), "error", UI_TIMEOUTS.NOTIFICATION_PERSISTENT);
                    reloadWithLoader('Restore (write failed)');
                    resolve();
                    return;
                }
                // The document is in. The side keys (Lite snapshot, theme and
                // progress keys) are written one by one and never throw past
                // here — until Oct 2026 a refusal on one of them escaped this
                // callback exactly like the main write used to, with the
                // routines already restored and the app left un-armed. Say
                // what landed instead of claiming a full restore.
                const liteOk = restoreLiteStorageSnapshot(backupData.liteStorage);
                const extrasOk = restoreExtraStorageKeys(backupData.extraStorageKeys);
                finishRestore('Restore', restoreNotice(liteOk && extrasOk, pluginStatus));
                resolve();
            }
        });
    });
}

// ============================================================================
// AUTOMATIC BACKUPS (Settings → Data Management)
// ============================================================================
// BackupManager keeps a snapshot of the state document in IndexedDB on every
// app open (the session store, newest five), plus the safety copies taken before
// a restore or reset (the manual store) and the daily store. Until Oct 2026 the
// only way to see or restore any of them was the Testing modal under Advanced.
// This block lists the newest few under a disclosure button and restores one
// through the same pipeline as Restore All Routines (processRestoreData), so
// the confirmation, the safety copy and the in-place reload are identical. Every
// string names them as the app's automatic backups, not files the user saved.

const AUTO_BACKUP_KIND_LABELS = Object.freeze({
    session: 'settings.autoBackupKindSession',
    sessionHide: 'settings.autoBackupKindSessionHide',
    manual:  'settings.autoBackupKindManual',
    auto:    'settings.autoBackupKindAuto',
    file:    'settings.autoBackupKindFile'
});

function autoBackupKindLabel(item) {
    if (item.type === 'session' && item.trigger === BACKUP_TRIGGERS.HIDE) return AUTO_BACKUP_KIND_LABELS.sessionHide;
    return AUTO_BACKUP_KIND_LABELS[item.type] || AUTO_BACKUP_KIND_LABELS.session;
}

function formatSnapshotDate(timestamp) {
    try {
        return formatDateTime(timestamp);
    } catch {
        return new Date(timestamp).toString();
    }
}

/**
 * The newest automatic backups across the session, manual and daily stores,
 * newest first. The test store is left out: it holds pre-test-run copies.
 * Records that hold the SAME document (the open snapshot and the daily copy
 * taken a moment later carry one modified stamp) collapse into one row, the
 * session entry preferred, so the list never shows one state twice.
 * `key` is what the store is keyed by (the timestamp, or the id for manual
 * backups), so it can be handed straight back to BackupManager.
 * @param {number} [limit]
 * Daily files from the device folder (desktop / Android) are listed too, as
 * `type: 'file'` keyed by file name; they are a separate tier and never collapse
 * into a snapshot row.
 * @returns {Promise<Array<{type: string, key: (number|string), timestamp: number, trigger: (string|undefined), routines: (number|null), size: number}>>}
 */
export async function listRecentAutoBackups(limit = LIMITS.AUTO_BACKUPS_SHOWN) {
    const files = await listBackupFolderItems();
    const BackupManager = _deps.BackupManager?.();
    if (!BackupManager?.listAllBackups) return files;
    const { auto = [], manual = [], session = [] } = await BackupManager.listAllBackups();
    const describe = (list, type) => list.map((b) => ({
        type,
        key: type === 'manual' ? b.id : b.timestamp,
        timestamp: Number(b.timestamp),
        trigger: b.metadata?.trigger,
        stamp: b.data?.metadata?.lastModified,
        routines: typeof b.metadata?.cycleCount === 'number'
            ? b.metadata.cycleCount
            : Object.keys((b.data && getRoutines(b.data)) || {}).length,
        size: b.metadata?.size || 0
    }));
    const seenStamps = new Set();
    // Of copies with the same contents, the safety copy is kept: it was taken
    // on purpose, before a restore, a reset or an import's Replace, and is the
    // one to look for. Until Dec 2026 the session copy from the app's open won,
    // and the copy taken just before a Replace was hidden behind it.
    return [...describe(manual, 'manual'), ...describe(session, 'session'), ...describe(auto, 'auto')]
        .filter((b) => Number.isFinite(b.timestamp))
        .filter((b) => {
            if (!b.stamp) return true;
            if (seenStamps.has(b.stamp)) return false;
            seenStamps.add(b.stamp);
            return true;
        })
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, limit)
        .concat(files)
        .sort((a, b) => b.timestamp - a.timestamp);
}

async function listBackupFolderItems() {
    const BackupFolder = _deps.BackupFolder?.();
    if (!BackupFolder?.isAvailable?.() || !BackupFolder.listBackupFiles) return [];
    try {
        return (await BackupFolder.listBackupFiles()).map((f) => ({
            type: 'file', key: f.name, timestamp: f.timestamp, trigger: undefined, stamp: undefined, routines: null, size: f.size
        }));
    } catch (e) {
        console.warn('Could not list the backup folder:', e);
        return [];
    }
}

function renderAutoBackupsList(items, { folder = null } = {}) {
    const list = document.getElementById(DOM_IDS.AUTO_BACKUPS_LIST);
    const empty = document.getElementById(DOM_IDS.AUTO_BACKUPS_EMPTY);
    if (!list) return;
    list.textContent = '';
    for (const item of items) {
        const li = document.createElement('li');
        li.className = DOM_CLASSES.AUTO_BACKUP_ITEM;

        const meta = document.createElement('div');
        meta.className = DOM_CLASSES.AUTO_BACKUP_META;
        const kind = document.createElement('span');
        kind.className = DOM_CLASSES.AUTO_BACKUP_KIND;
        kind.textContent = getLabel(autoBackupKindLabel(item), { vars: { folder: folder || '' } });
        const when = document.createElement('span');
        when.className = DOM_CLASSES.AUTO_BACKUP_WHEN;
        const date = formatSnapshotDate(item.timestamp);
        const size = Math.max(1, Math.round(item.size / 1024));
        when.textContent = item.type === 'file'
            ? getLabel('settings.autoBackupFileMeta', { vars: { date, size } })
            : getLabel('settings.autoBackupMeta', { vars: {
                date,
                count: item.routines,
                routines: getLabel('noun.routine', { count: item.routines }),
                size
            } });
        meta.append(kind, when);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM} ${DOM_CLASSES.SETTINGS_BTN} ${DOM_CLASSES.SETTINGS_BTN_GHOST} ${DOM_CLASSES.AUTO_BACKUP_RESTORE}`;
        btn.textContent = getLabel('settings.autoBackupRestore');
        btn.setAttribute('aria-label', getLabel('settings.autoBackupRestoreAria', { vars: { date } }));
        btn.dataset.type = item.type;
        btn.dataset.key = String(item.key);

        li.append(meta, btn);
        list.appendChild(li);
    }
    if (empty) empty.hidden = items.length > 0;
}

/**
 * Re-list the snapshots while the block is open. Safe to call at any time.
 * @returns {Promise<Array>} the items rendered (empty while the block is hidden)
 */
export async function refreshAutoBackupsList() {
    const block = document.getElementById(DOM_IDS.AUTO_BACKUPS);
    if (!block || block.hidden) return [];
    let items = [];
    let folder = null;
    try {
        folder = await describeBackupFolder();
        items = await listRecentAutoBackups();
    } catch (e) {
        console.warn('Could not list the automatic backups:', e);
        _deps.showNotification(getLabel('notify.autoBackupsListFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
    }
    const folderNote = document.getElementById(DOM_IDS.AUTO_BACKUPS_FOLDER_NOTE);
    if (folderNote) {
        folderNote.hidden = !folder;
        // iPhone keeps the folder inside the app's own Documents, which iOS
        // deletes with the app — the general note's "stay even if the app is
        // removed" is only true on a computer and on Android.
        const noteKey = getNativePlatform() === 'ios' ? 'settings.autoBackupsFolderNoteIos' : 'settings.autoBackupsFolderNote';
        if (folder) folderNote.textContent = getLabel(noteKey, { vars: { folder } });
    }
    renderAutoBackupsList(items, { folder });
    return items;
}

/** The device folder's user-facing location, or null where there is none. */
async function describeBackupFolder() {
    const BackupFolder = _deps.BackupFolder?.();
    if (!BackupFolder?.isAvailable?.()) return null;
    return (await BackupFolder.describeFolder?.()) || null;
}

/**
 * Wire the disclosure button and the list's Restore buttons. Idempotent.
 * @returns {void}
 */
export function setupAutoBackupsControls() {
    if (_initialized.autoBackups) return;
    const toggle = document.getElementById(DOM_IDS.AUTO_BACKUPS_TOGGLE);
    const block = document.getElementById(DOM_IDS.AUTO_BACKUPS);
    const list = document.getElementById(DOM_IDS.AUTO_BACKUPS_LIST);
    if (!toggle || !block || !list) return;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('BackupRestoreManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.autoBackups = true;

    const labelSpan = toggle.querySelector(`.${DOM_CLASSES.AUTO_BACKUPS_TOGGLE_LABEL}`);
    safeAddEventListener(toggle, 'click', () => {
        const open = block.hidden;
        block.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        if (labelSpan) labelSpan.textContent = getLabel(open ? 'settings.autoBackupsHide' : 'settings.autoBackupsShow');
        if (open) refreshAutoBackupsList();
    });

    safeAddEventListener(list, 'click', (e) => {
        const btn = e.target.closest?.(`.${DOM_CLASSES.AUTO_BACKUP_RESTORE}`);
        if (!btn || !list.contains(btn)) return;
        restoreAutoBackup(btn.dataset.type, btn.dataset.key);
    });
}

/**
 * Hand one snapshot to the restore pipeline. The confirmation names the date
 * the backup was taken; the pipeline then takes the safety copy, writes the
 * document and re-renders in place, exactly as a restored file would.
 * @param {string} type - 'session' | 'manual' | 'auto'
 * @param {string|number} key - the store key from listRecentAutoBackups
 * @returns {Promise<boolean>} false when the snapshot could not be loaded;
 *   true once it was handed to the pipeline (the user may still decline there)
 */
export async function restoreAutoBackup(type, key) {
    if (type === 'file') return restoreBackupFolderFile(key);
    const BackupManager = _deps.BackupManager?.();
    if (!BackupManager?.restoreBackup) {
        _deps.showNotification(getLabel('notify.autoBackupsUnavailable'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        return false;
    }
    const identifier = type === 'manual' ? String(key) : Number(key);
    let payload = null;
    try {
        payload = await BackupManager.restoreBackup(identifier, type, { format: 'portable' });
    } catch (e) {
        console.warn('The automatic backup could not be loaded:', e);
    }
    if (!payload || typeof payload.miniCycleData !== 'string') {
        _deps.showNotification(getLabel('notify.autoBackupUnreadable'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        refreshAutoBackupsList();
        return false;
    }
    const date = formatSnapshotDate(payload.backupMetadata?.createdAt || identifier);
    await processRestoreData(JSON.stringify(payload), {
        title: getLabel('modal.autoBackupRestoreTitle'),
        message: getLabel('modal.autoBackupRestoreMessage', { vars: { date } })
    });
    refreshAutoBackupsList();
    return true;
}

/**
 * Hand one daily file from the device folder to the restore pipeline.
 * @param {string} name - the file name from listRecentAutoBackups
 * @returns {Promise<boolean>} false when the file could not be read
 */
export async function restoreBackupFolderFile(name) {
    const BackupFolder = _deps.BackupFolder?.();
    if (!BackupFolder?.readBackupFile) {
        _deps.showNotification(getLabel('notify.autoBackupsUnavailable'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        return false;
    }
    let text = null;
    try {
        text = await BackupFolder.readBackupFile(name);
    } catch (e) {
        console.warn('The backup file could not be read:', e);
    }
    if (typeof text !== 'string' || !text) {
        _deps.showNotification(getLabel('notify.autoBackupFileUnreadable'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        refreshAutoBackupsList();
        return false;
    }
    let createdAt = 0;
    try { createdAt = Number(JSON.parse(text)?.backupMetadata?.createdAt) || 0; } catch { /* the pipeline reports an unreadable file */ }
    const date = formatSnapshotDate(createdAt || Date.now());
    const folder = (await describeBackupFolder()) || '';
    await processRestoreData(text, {
        title: getLabel('modal.autoBackupFileRestoreTitle'),
        message: getLabel('modal.autoBackupFileRestoreMessage', { vars: { date, folder } })
    });
    refreshAutoBackupsList();
    return true;
}

// ============================================================================
// PRE-MIGRATION COPY (Settings → Data Management)
// ============================================================================
// AppState keeps the raw stored document under `<DATA>_pre-migration_<ts>` before
// migrating it to a newer schema (appState._migrateIfOlder). Until Sep 2026 that
// copy was reachable only by hand, through DevTools or the testing modal. These
// controls let the user download it as an ordinary backup file, restore it (the
// reload migrates it again, with the CURRENT build's migration — the point when
// the original one went wrong), or delete it. The block renders only while a
// copy exists.

/**
 * The newest pre-migration copy in storage, or null.
 * @returns {{key: string, timestamp: number, raw: string}|null}
 */
export function findPreMigrationCopy() {
    let newest = null;
    try {
        for (const key of Object.keys(localStorage)) {
            if (!key.startsWith(PRE_MIGRATION_BACKUP_PREFIX)) continue;
            const timestamp = Number(key.slice(PRE_MIGRATION_BACKUP_PREFIX.length));
            if (!Number.isFinite(timestamp)) continue;
            if (!newest || timestamp > newest.timestamp) {
                newest = { key, timestamp, raw: localStorage.getItem(key) };
            }
        }
    } catch (e) {
        console.warn('Could not read the pre-migration copy:', e);
        return null;
    }
    return newest && typeof newest.raw === 'string' ? newest : null;
}

/**
 * A backup file (the shape Restore All Routines reads) carrying the copy. The
 * document inside is the raw pre-migration bytes, unchanged: restoring the file
 * migrates it exactly as boot would.
 * @param {{timestamp: number, raw: string}} copy
 * @returns {Object|null} null when the copy is not a readable document
 */
export function buildPreMigrationBackupPayload(copy) {
    if (!copy || !validateStatePayloadString(copy.raw)) return null;
    const parsed = JSON.parse(copy.raw);
    const schemaVersion = String(parsed.schemaVersion || parsed.metadata?.schemaVersion || SCHEMA.OLDEST_MIGRATABLE);
    return {
        schemaVersion,
        miniCycleData: copy.raw,
        backupMetadata: {
            createdAt: copy.timestamp,
            version: parsed.metadata?.version || _deps.AppMeta?.version || schemaVersion,
            schemaVersion,
            includesLiteStorage: false,
            source: 'miniCycle App (pre-migration copy)'
        }
    };
}

function formatCopyDate(timestamp) {
    try {
        return new Date(timestamp).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
        return new Date(timestamp).toDateString();
    }
}

// ============================================================================
// STORAGE STATUS (Settings → Data Management)
// ============================================================================

/**
 * Say whether the browser may clear the data on its own: protected, not
 * protected, or — on an iPhone / iPad tab — not protected with the Home Screen
 * way out. Hidden in the iOS, Android and desktop builds (not a browser site;
 * they write a daily backup file instead) and where storagePersistence was not
 * wired. Safe to call at any time.
 * @returns {void}
 */
export function refreshStorageStatus() {
    const getInstance = _deps.StoragePersistence;
    const persistence = typeof getInstance === 'function' ? getInstance() : null;
    renderStorageStatus(persistence?.protectionLevel?.(), persistence?.suggestsHomeScreen?.() === true);
}

/**
 * Draw the storage line for one answer.
 * @param {string|undefined} level - 'protected' | 'unprotected' | 'app' | undefined
 * @param {boolean} homeScreen - suggest the Home Screen (iPhone / iPad tab)
 * @returns {void}
 */
function renderStorageStatus(level, homeScreen) {
    const line = document.getElementById(DOM_IDS.STORAGE_STATUS);
    if (!line) return;
    if (level !== 'protected' && level !== 'unprotected') {
        line.hidden = true;
        return;
    }
    let key = 'settings.storageProtected';
    if (level === 'unprotected') key = homeScreen ? 'settings.storageUnprotectedHomeScreen' : 'settings.storageUnprotected';
    line.textContent = getLabel(key);
    line.hidden = false;
}

/**
 * The storage module's change event carries its answer: the first one fires
 * before the loader has registered the instance, so it cannot be looked up yet.
 * @param {CustomEvent} event
 * @returns {void}
 */
function onStoragePersistenceChanged(event) {
    const detail = event?.detail;
    if (detail && typeof detail.level === 'string') renderStorageStatus(detail.level, detail.homeScreen === true);
    else refreshStorageStatus();
}

/**
 * Draw the storage line and redraw it when the browser's answer changes (a
 * grant often arrives on the first tap, after Settings was built). Idempotent.
 * @returns {void}
 */
export function setupStorageStatus() {
    refreshStorageStatus();
    if (_initialized.storageStatus) return;
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('BackupRestoreManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.storageStatus = true;
    safeAddEventListener(document, EVENTS.STORAGE_PERSISTENCE_CHANGED, onStoragePersistenceChanged);
}

/**
 * Show or hide the Settings block for the copy and fill in its date. Safe to
 * call at any time (after a restore, a factory reset, a delete).
 * @returns {void}
 */
export function refreshPreMigrationCopyControls() {
    const block = document.getElementById(DOM_IDS.PRE_MIGRATION_COPY);
    if (!block) return;
    const copy = findPreMigrationCopy();
    block.hidden = !copy;
    const desc = document.getElementById(DOM_IDS.PRE_MIGRATION_COPY_DESC);
    if (desc && copy) {
        desc.textContent = getLabel('settings.preMigrationCopyDesc', { vars: { date: formatCopyDate(copy.timestamp) } });
    }
}

/**
 * Wire the Download / Restore / Delete buttons for the pre-migration copy.
 * Idempotent; the block stays hidden while there is no copy.
 * @returns {void}
 */
export function setupPreMigrationCopyControls() {
    if (_initialized.preMigration) {
        refreshPreMigrationCopyControls();
        return;
    }

    const block = document.getElementById(DOM_IDS.PRE_MIGRATION_COPY);
    if (!block) return;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('BackupRestoreManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.preMigration = true;

    const downloadBtn = document.getElementById(DOM_IDS.PRE_MIGRATION_DOWNLOAD);
    const restoreBtn = document.getElementById(DOM_IDS.PRE_MIGRATION_RESTORE);
    const deleteBtn = document.getElementById(DOM_IDS.PRE_MIGRATION_DELETE);
    if (downloadBtn) safeAddEventListener(downloadBtn, 'click', () => { downloadPreMigrationCopy(); });
    if (restoreBtn) safeAddEventListener(restoreBtn, 'click', () => { restorePreMigrationCopy(); });
    if (deleteBtn) safeAddEventListener(deleteBtn, 'click', () => { deletePreMigrationCopy(); });

    refreshPreMigrationCopyControls();
}

/**
 * Download the copy as a backup file Restore All Routines can read.
 * @returns {boolean} true when a file was handed to the browser
 */
export function downloadPreMigrationCopy() {
    const copy = findPreMigrationCopy();
    const payload = buildPreMigrationBackupPayload(copy);
    if (!payload) {
        _deps.showNotification(getLabel('notify.preMigrationUnreadable'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        refreshPreMigrationCopyControls();
        return false;
    }
    // The user's calendar day, like every backup name (toISOString() is UTC).
    const stamp = formatLocalDate(new Date(copy.timestamp));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `miniCycle-before-update-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    _deps.showNotification(getLabel('notify.preMigrationDownloaded'), 'success', UI_TIMEOUTS.NOTIFICATION_LONG);
    return true;
}

/**
 * Replace the current data with the copy after a confirmation and a safety
 * backup, then re-render in place. The copy is an OLDER document, so the reload
 * migrates it again and keeps a fresh copy of the same bytes; the one restored
 * from is dropped so there is still exactly one.
 * @returns {Promise<boolean>} true when the copy was written back
 */
export async function restorePreMigrationCopy() {
    const copy = findPreMigrationCopy();
    if (!copy || !validateStatePayloadString(copy.raw)) {
        _deps.showNotification(getLabel('notify.preMigrationUnreadable'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        refreshPreMigrationCopyControls();
        return false;
    }

    const showConfirmationModal = _deps.showConfirmationModal;
    const date = formatCopyDate(copy.timestamp);
    const confirmed = await new Promise((resolve) => showConfirmationModal({
        title: getLabel('modal.preMigrationRestoreTitle'),
        icon: 'upload',
        message: getLabel('modal.preMigrationRestoreMessage', { vars: { date } }),
        confirmText: getLabel('modal.preMigrationRestoreConfirm'),
        cancelText: getLabel('button.cancel'),
        destructive: true,
        callback: resolve
    }));
    if (!confirmed) {
        _deps.showNotification(getLabel('notify.restoreCancelled'), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
        return false;
    }

    // Same safety net as Restore All Routines: a TRACKED backup first, and
    // explicit consent to go on without one.
    let safetyBackupOk = false;
    try {
        const BackupManager = _deps.BackupManager?.();
        if (BackupManager) {
            await BackupManager.createManualBackup(getLabel('diagBackup.nameSafety', { vars: { date: formatDateTime(new Date()) } }));
            safetyBackupOk = true;
        }
    } catch (backupErr) {
        console.warn('Could not create safety backup:', backupErr);
    }
    if (!safetyBackupOk) {
        const proceedAnyway = await new Promise((resolve) => showConfirmationModal({
            title: getLabel('modal.restoreNoSafetyBackupTitle'),
            icon: 'exclamation-triangle',
            message: getLabel('modal.restoreNoSafetyBackupMessage'),
            confirmText: getLabel('modal.restoreNoSafetyBackupConfirm'),
            cancelText: getLabel('button.cancel'),
            destructive: true,
            callback: resolve
        }));
        if (!proceedAnyway) {
            _deps.showNotification(getLabel('notify.restoreCancelled'), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
            return false;
        }
    }

    // Before AppState is neutralized: clearing undo goes through AppGlobalState and
    // IndexedDB, not state, but it must not race a snapshot of the outgoing data.
    try {
        await _deps.clearAllUndoHistory?.();
    } catch (e) {
        console.warn('Could not clear undo history before the restore:', e);
    }

    // The copy predates plugins: keep this device's `plugins` section rather
    // than wiping it. Only that section changes; the rest stays the copy's
    // bytes, and the 2.5 → 2.6 migration carries the section through.
    const restoredRaw = preparePluginsForRestore(copy.raw, getAppStateInstance()?.get?.() ?? null).payload;

    // Stop the debounced save from writing the outgoing state over the copy.
    neutralizeAppState();
    try {
        localStorage.setItem(STORAGE_KEYS.DATA, restoredRaw);
        localStorage.removeItem(copy.key);
    } catch (e) {
        console.error('Could not write the pre-migration copy back:', e);
        // Storage still holds the outgoing document; adopt it again so the app
        // is not left with no state.
        getAppStateInstance()?.reload?.();
        _deps.showNotification(getLabel('notify.preMigrationRestoreFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        return false;
    }

    finishRestore('Pre-migration restore', { message: getLabel('notify.preMigrationRestored'), type: 'success', duration: UI_TIMEOUTS.NOTIFICATION_EXTENDED });
    return true;
}

/**
 * Delete the copy (every copy, should more than one exist) after a confirmation.
 * @returns {Promise<boolean>} true when a copy was removed
 */
export async function deletePreMigrationCopy() {
    const copy = findPreMigrationCopy();
    if (!copy) {
        refreshPreMigrationCopyControls();
        return false;
    }

    const confirmed = await new Promise((resolve) => _deps.showConfirmationModal({
        title: getLabel('modal.preMigrationDeleteTitle'),
        icon: 'trash',
        message: getLabel('modal.preMigrationDeleteMessage', { vars: { date: formatCopyDate(copy.timestamp) } }),
        confirmText: getLabel('modal.preMigrationDeleteConfirm'),
        cancelText: getLabel('button.cancel'),
        destructive: true,
        callback: resolve
    }));
    if (!confirmed) return false;

    try {
        Object.keys(localStorage)
            .filter((key) => key.startsWith(PRE_MIGRATION_BACKUP_PREFIX))
            .forEach((key) => localStorage.removeItem(key));
    } catch (e) {
        console.warn('Could not delete the pre-migration copy:', e);
        return false;
    }
    _deps.showNotification(getLabel('notify.preMigrationDeleted'), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
    refreshPreMigrationCopyControls();
    return true;
}

// ============================================================================
// FACTORY RESET
// ============================================================================

/**
 * Cancel every notification scheduled ahead outside the page — the reminder
 * series and the due-day notifications. The phone apps hand them to the OS and
 * the Chrome extension hands them to Chrome (with each notice's words, task
 * names included); both keep them through anything the app deletes, so a
 * factory reset that skipped this left the phone delivering reminders after
 * "everything" was gone. The extension's were cleared only by the next boot
 * until Dec 2026, so closing the side panel between the wipe and the reload
 * left them standing. No-op on the web and the desktop app; the bridge calls
 * swallow their own errors.
 * @returns {Promise<void>}
 */
export async function cancelScheduledNotifications() {
    const pending = [
        // Each is a no-op off the Chrome extension.
        cancelExtensionNotifications(EXTENSION_NOTIFICATION_KINDS.REMINDER),
        cancelExtensionNotifications(EXTENSION_NOTIFICATION_KINDS.DUE_DATE)
    ];
    if (isNativeApp()) {
        pending.push(
            cancelNativeReminderSeries(LIMITS.NATIVE_REMINDER_SCHEDULE_MAX),
            cancelNativeDueDateNotifications(LIMITS.NATIVE_DUE_DATE_SCHEDULE_MAX)
        );
    }
    await Promise.all(pending);
}

/**
 * Setup factory reset button functionality
 */
export function setupFactoryResetButton() {
    // ✅ Idempotency guard
    if (_initialized.resetButton) {
        return;
    }
    _initialized.resetButton = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('BackupRestoreManager: safeAddEventListener dependency not injected');
        return;
    }

    const resetBtn = document.getElementById(DOM_IDS.FACTORY_RESET);

    if (!resetBtn) return;

    /**
     * @param {{keepLiteData?: boolean}} [options] - keepLiteData: leave Lite's
     *   keys (isLiteStorageKey) in place; the dialog's Lite row, ticked to delete
     */
    const runFactoryReset = async ({ keepLiteData = false } = {}) => {

        // First, before anything is deleted (see cancelScheduledNotifications).
        await cancelScheduledNotifications();

        // Neutralize AppState
        neutralizeAppState();

        // The device-gate override is a DEVICE decision, not user data. It matches
        // the "minicycle" substring rule below, so wiping it silently sent anyone
        // who had opted out of Lite back to Lite on their next load — a one-way
        // door, since getting back needs a ?mode=full URL they have no way to know.
        let forcedFullVersion = null;
        try { forcedFullVersion = localStorage.getItem(STORAGE_KEYS.FORCE_FULL_VERSION); }
        catch (e) { /* storage unavailable — nothing to preserve */ }

        // Local storage cleanup
        try {
            localStorage.removeItem(STORAGE_KEYS.DATA);

            const legacyKeysToRemove = [
                "miniCycleStorage",
                "lastUsedMiniCycle",
                "miniCycleReminders",
                "miniCycleDefaultRecurring",
                "milestoneUnlocks",
                "darkModeEnabled",
                "currentTheme",
                "miniCycleNotificationPosition",
                "miniCycleThreeDots",
                "miniCycleMoveArrows",
                "miniCycleOnboarding",
                "overdueTaskStates",
                "bestRound",
                "bestTime",
                "miniCycleAlwaysShowRecurring",
                "miniCycle_console_logs",
                "miniCycle_console_capture_start",
                "miniCycle_console_capture_enabled",
                // Keys not caught by dynamic "minicycle"/"taskcycle" pattern match
                "lastCompletionCheck",
                "sw-migration-v1327-done",
                "__t",
                // Plugin storage. The dynamic rule below matches on the app's own
                // name, so any key that does not carry it survives a "factory"
                // reset — and the example tracker plugin (removed Dec 2026)
                // named its key exactly like this one. Add any such key HERE.
                // (Plugin data proper lives in the document's `plugins`
                // section and goes with the document.)
                // `npm run validate:reset` now gates this: every STORAGE_KEYS
                // entry must be swept, listed here, or explicitly preserved, so
                // key #26 fails CI instead of silently outliving the reset.
                STORAGE_KEYS.TIME_TRACKER
            ];
            legacyKeysToRemove.forEach(key => localStorage.removeItem(key));

            // Clean up dynamic keys
            const allKeys = Object.keys(localStorage);
            let dynamicKeysRemoved = 0;
            allKeys.forEach(key => {
                // Lite keeps its own list on the same device. Every Lite key
                // contains "miniCycle", so the rule below deleted it without
                // asking until Dec 2026; the dialog now asks (ticked = delete).
                if (keepLiteData && isLiteStorageKey(key)) return;
                if (key.startsWith('miniCycle_backup_') || key.startsWith('pre_migration_backup_')) {
                    localStorage.removeItem(key);
                    dynamicKeysRemoved++;
                    return;
                }
                const keyLower = key.toLowerCase();
                if (keyLower.includes('minicycle') || keyLower.includes('taskcycle')) {
                    localStorage.removeItem(key);
                    dynamicKeysRemoved++;
                }
            });
        } catch (e) {
            console.warn('Local storage cleanup encountered an issue:', e);
        }

        // Put the device-gate override back (see above).
        if (forcedFullVersion !== null) {
            try { localStorage.setItem(STORAGE_KEYS.FORCE_FULL_VERSION, forcedFullVersion); }
            catch (e) { console.warn('Could not preserve full-version override:', e); }
        }

        // Session storage cleanup
        try {
            if (typeof sessionStorage !== 'undefined') {
                sessionStorage.clear();
            }
        } catch (e) {
            console.warn('sessionStorage cleanup failed:', e);
        }

        // Service Worker cleanup
        try {
            if ('serviceWorker' in navigator) {
                const registrations = await navigator.serviceWorker.getRegistrations();
                await Promise.allSettled(registrations.map(async (registration) => {
                    try {
                        if (registration.pushManager && typeof registration.pushManager.getSubscription === 'function') {
                            const sub = await registration.pushManager.getSubscription();
                            if (sub) {
                                await sub.unsubscribe();
                            }
                        }
                    } catch (e) {
                        console.warn('Push unsubscribe failed:', e);
                    }
                    try {
                        await registration.unregister();
                    } catch (e) {
                        console.warn('Service worker unregister failed:', e);
                    }
                }));
            }
        } catch (e) {
            console.warn('Service worker cleanup failed:', e);
        }

        // Cache Storage cleanup
        try {
            if (typeof window.caches !== 'undefined') {
                const cacheNames = await caches.keys();
                await Promise.allSettled(
                    cacheNames.map((cacheName) => {
                        if (cacheName.includes('miniCycle') || cacheName.includes('taskCycle')) {
                            return caches.delete(cacheName);
                        }
                        return Promise.resolve(false);
                    })
                );
            }
        } catch (e) {
            console.warn('Cache cleanup failed:', e);
        }

        // Release our own handle on miniCycleUndoHistory first. undoRedoManager
        // keeps a long-lived connection, and an open connection turns
        // deleteDatabase into `onblocked` — the database survives, the delete
        // request stays pending, and the pending request then blocks every later
        // open of it. Verified: before this call, the DB was still present
        // immediately after a reset that reported success.
        try {
            _deps.closeUndoIndexedDB?.();
        } catch (e) {
            console.warn('Could not close undo IndexedDB connection:', e);
        }

        // IndexedDB cleanup. Every database's outcome is recorded, not just
        // logged: on browsers without indexedDB.databases() these are the ONLY
        // evidence the reset has about what happened, and `blocked`/`error`
        // used to settle indistinguishably from `success`.
        const deleteOutcomes = [];
        try {
            if (typeof indexedDB !== 'undefined') {
                await Promise.allSettled(
                    APP_DATABASES.map(dbName => {
                        return new Promise((resolve) => {
                            // Settle exactly once. A deleteDatabase against a DB the app
                            // still holds open fires `blocked` the FIRST time — but on a
                            // repeat factory reset (a prior blocked delete already pending
                            // on that same open connection) the browser fires NO event at
                            // all. Without the safety timeout that Promise never settles,
                            // Promise.allSettled hangs, and the whole reset stalls before
                            // re-init — leaving the app dataless until a manual refresh.
                            let settled = false;
                            const done = (outcome) => {
                                if (settled) return;
                                settled = true;
                                deleteOutcomes.push({ name: dbName, outcome });
                                resolve();
                            };
                            const timer = setTimeout(() => done('timeout'), UI_TIMEOUTS.INDEXEDDB_DELETE_SAFETY);
                            const finish = (outcome) => { clearTimeout(timer); done(outcome); };
                            const req = indexedDB.deleteDatabase(dbName);
                            req.onsuccess = () => finish('deleted');
                            req.onerror = () => {
                                console.warn(`IndexedDB ${dbName} delete errored:`, req.error);
                                finish('error');
                            };
                            req.onblocked = () => {
                                console.warn(`IndexedDB ${dbName} delete blocked (connections still open)`);
                                finish('blocked');
                            };
                        });
                    })
                );
            }
        } catch (e) {
            console.warn('IndexedDB cleanup failed:', e);
            // The loop is the only writer of deleteOutcomes, so a throw here can
            // leave it short. Mark it unusable rather than let the verdict read
            // the surviving entries as a full, clean sweep.
            deleteOutcomes.push({ name: '(cleanup)', outcome: 'error' });
        }

        // Check BEFORE reopening. initUndoIndexedDB() recreates
        // miniCycleUndoHistory, so verifying afterwards would count our own fresh
        // empty database as a survivor and report every reset as partial.
        const { supported: canEnumerate, remaining: leftovers } = await listRemainingAppDatabases();

        // Two independent sources of truth, and which one is authoritative
        // depends on the browser:
        //
        //  - Enumeration available (Chrome, modern Safari): the leftover list is
        //    definitive. Trust it over the outcomes — a delete can report
        //    `blocked` and still have completed once the blocking connection
        //    closed, and calling that partial would nag on a clean reset.
        //  - Enumeration unavailable (Firefox, older Safari): there is nothing to
        //    check against, so the per-database outcomes are all we have. Any
        //    outcome other than `deleted` means we cannot claim the data is gone.
        const failedDeletes = deleteOutcomes.filter(d => d.outcome !== 'deleted');
        const resetIncomplete = canEnumerate ? leftovers.length > 0 : failedDeletes.length > 0;

        // Reopen undo storage so the app (and any LATER factory reset) has a live
        // connection again. Without this the next reset runs against a stale
        // handle and the feature needs a page reload between uses.
        try {
            await _deps.initUndoIndexedDB?.();
        } catch (e) {
            console.warn('Could not reopen undo IndexedDB:', e);
        }

        // Let the wipe settle before saying it is done. A reload in the first
        // moments after "Reset Complete" was reported to bring the old routines
        // back (Oct 2026, not reproduced in Chromium), so the success message,
        // the re-init and the page reload all wait UI_TIMEOUTS.FACTORY_RESET_SETTLE.
        // A notification covers the pause so the app does not look frozen — not
        // the loader: on the re-armed choice screen the loader IS that screen,
        // and showing/hiding it there stopped the screen's rotating lines.
        _deps.showNotification(getLabel('notify.factoryResetFinishing'), 'info', UI_TIMEOUTS.FACTORY_RESET_SETTLE);
        await new Promise(resolve => setTimeout(resolve, UI_TIMEOUTS.FACTORY_RESET_SETTLE));

        // Say what actually happened. Every cleanup step above only warns on
        // failure, so the success notification was unconditional — it fired even
        // when a database was still sitting there.
        if (resetIncomplete) {
            if (canEnumerate) {
                console.warn('Factory reset: these databases were not removed:', leftovers);
            } else {
                console.warn('Factory reset: these databases could not be confirmed removed:', failedDeletes);
            }
            _deps.showNotification(getLabel('notify.factoryResetPartial'), "warning", UI_TIMEOUTS.NOTIFICATION_LONG);
        } else {
            _deps.showNotification(getLabel('notify.factoryResetComplete'), "success", UI_TIMEOUTS.NOTIFICATION_SHORT);
        }

        // Full re-init. armFirstRunChoice puts the user back on the create /
        // sample / learn screen instead of silently materialising a routine.
        reloadWithLoader('Factory reset', {
            fullReinit: true,
            armFirstRunChoice: rearmFirstRunChoiceScreen(),
            reloadPageAfter: true
        });
    };

    const showConfirmationModal = _deps.showConfirmationModal;
    if (!showConfirmationModal) {
        console.error('BackupRestoreManager: showConfirmationModal dependency not injected');
        return;
    }

    resetBtn._clickHandler = () => {
        // The Lite row only when Lite has data here: ticked by default, so
        // "factory reset" still means everything unless the user keeps it.
        const offerLite = hasLiteData();
        const skipBackupRow = { id: 'skipBackup', label: getLabel('modal.factoryResetSkipBackup'), checked: false };
        showConfirmationModal({
            title: getLabel('modal.factoryResetTitle'),
            icon: 'exclamation-triangle',
            message: buildFactoryResetMessage(getAppStateInstance()?.get?.()),
            confirmText: getLabel('modal.factoryResetConfirm'),
            cancelText: getLabel('button.cancel'),
            destructive: true,
            // Opt-OUT of the safety backup, unchecked by default: the safe path
            // stays one tap, the unrecoverable path takes a deliberate second
            // one. For the user wiping a shared or departing device, a forced
            // backup file is exactly what they wanted gone.
            ...(offerLite
                ? { checkboxes: [{ id: 'deleteLite', label: getLabel('modal.factoryResetDeleteLite'), checked: true }, skipBackupRow] }
                : { checkbox: skipBackupRow }),
            callback: async (confirmed, detail) => {
                if (!confirmed) {
                    _deps.showNotification(getLabel('notify.factoryResetCancelled'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
                    return;
                }
                const skipBackup = offerLite ? detail?.checks?.skipBackup === true : detail?.checked === true;
                const keepLiteData = offerLite && detail?.checks?.deleteLite === false;

                const prevDisabled = resetBtn.disabled;
                resetBtn.disabled = true;
                try {
                    // Safety net before an irreversible wipe. The reset clears
                    // localStorage, sessionStorage, caches AND every app
                    // IndexedDB database, so there is nowhere in the browser a
                    // backup could survive — a downloaded file is the only
                    // recovery path that outlives this click.
                    //
                    // Fail CLOSED on a real export failure: a reset that wipes
                    // after silently failing to save anything is the exact
                    // outcome this guards against. But "no data to export" is
                    // not a failure — someone resetting an empty or broken
                    // install has nothing to lose and must not be trapped, so
                    // that case proceeds.
                    // isReady() is already `isInitialized && data !== null`
                    // (appState.js:174), so it alone answers "is there anything
                    // to lose" — no second read needed.
                    const hasDataToLose = Boolean(getAppStateInstance()?.isReady?.());
                    // skipBackup is the explicit opt-out ticked on the confirmation;
                    // fail-closed below still applies whenever a backup IS attempted.
                    if (hasDataToLose && !skipBackup) {
                        // The user picks where the backup goes (native Save As
                        // where the browser has it; plain download elsewhere).
                        // Closing that dialog means "not now" — stop, delete
                        // nothing, and say so without an error tone.
                        const saved = await saveBackupFileAs();
                        if (saved === 'cancelled') {
                            _deps.showNotification(
                                getLabel('notify.factoryResetBackupCancelled'),
                                'info',
                                UI_TIMEOUTS.NOTIFICATION_LONG
                            );
                            return;
                        }
                        if (!saved) {
                            _deps.showNotification(
                                getLabel('notify.factoryResetBackupFailed'),
                                'error',
                                UI_TIMEOUTS.NOTIFICATION_LONG
                            );
                            return;
                        }
                    }

                    await runFactoryReset({ keepLiteData });
                } finally {
                    resetBtn.disabled = prevDisabled;
                }
            }
        });
    };

    safeAddEventListener(resetBtn, "click", resetBtn._clickHandler);
}
