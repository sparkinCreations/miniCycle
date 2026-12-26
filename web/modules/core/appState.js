/**
 * miniCycle State Management Module
 *
 * Central state manager for the application using the Schema 2.6 document.
 * Handles loading, updating, and persisting state to localStorage with
 * debounced saves, subscriber notifications, and concurrent modification detection.
 *
 * @module core/appState
 * @see {@link file://docs/reference/DATA_SCHEMA_GUIDE.md} - Schema reference
 * @see {@link file://docs/working-on-code/DI_PATTERNS.md} - Dependency injection
 * @see {@link file://docs/architecture/ARCHITECTURE_OVERVIEW.md} - Architecture
 */

/**
 * @typedef {import('./types.js').Schema25Data} Schema25Data
 * @typedef {import('./types.js').Task} Task
 * @typedef {import('./types.js').Cycle} Cycle
 * @typedef {import('./types.js').Settings} Settings
 * @typedef {import('./types.js').StateChangeCallback} StateChangeCallback
 */

// Import constants
import {
    DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS,
    DEFAULT_RECURRING_DELETE_SETTINGS,
    DEBOUNCE,
    DOM_IDS,
    STORAGE_KEYS,
    UI_TIMEOUTS,
    DOM_CLASSES,
    SCHEMA
} from './constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { recoverCorruptedData, saveTextAsFile } from '../utils/dataRecovery.js';
import { classifyStoredVersion } from '../utils/schemaVersion.js';
import { getRoutines, getActiveRoutine, getActiveRoutineId, setActiveRoutineId } from '../utils/cycleMode.js';
import { migrateSchema_2_5_to_2_6, repairRoutineKeys, isRoutineKeyedById, retireLegacyColorTheme, isLegacyColorTheme } from '../routine/schemaMigration26.js';
import { GlobalUtils } from '../utils/globalUtils.js';
import { THEME_DEFINITIONS } from '../labels/themes.js';
import { collectSwatchSets } from '../utils/priorityLevel.js';

// Where an older document is kept, byte for byte, before it is migrated —
// beside the `<DATA>_corrupted_<ts>` copies dataRecovery keeps. The factory
// reset sweeps it like every other miniCycle-prefixed key, and Settings → Data
// Management offers it back to the user (backupRestoreManager).
import { PRE_MIGRATION_BACKUP_PREFIX } from './constants.js';

// NOTE: The in-app test runner now executes on a SEPARATE ORIGIN (test.minicycle.app),
// so its storage is physically isolated from real user data. The former test-mode
// detection / save-gate / IndexedDB-backup machinery here has been removed — isolation
// is by construction, not by runtime cleanup. See docs/developer-guides and the
// separate-origin test runner (tests/module-test-suite.html).

// NOTE: Uses plain _deps instead of createDIModule() because AppState is Phase 1 core
// infrastructure loaded in coreBoot before the manifest/moduleLoader system runs.
// DI is handled via constructor injection in createStateManager(), not setDependencies.
let _deps = {};

/**
 * Set dependencies for AppState (call before createStateManager)
 * @param {Object} dependencies - Dependencies to inject
 * @param {Function} [dependencies.showNotification] - Notification display function
 * @param {Storage} [dependencies.storage] - Storage interface (defaults to localStorage)
 * @param {Function} [dependencies.loadInitialData] - Function to load initial data
 * @param {Function} [dependencies.createInitialData] - Function to create initial state
 * @param {Object} [dependencies.AppMeta] - Application metadata containing version
 */
export function setAppStateDependencies(dependencies) {
    if (!dependencies || typeof dependencies !== 'object') return;
    // defineProperties, not spread: a spread evaluates getter-style deps at
    // call time and freezes the value, which breaks late binding. Same rule as
    // every other setter (CLAUDE.md #2; STATE_TRUTH_MIGRATION #12).
    Object.defineProperties(_deps, Object.getOwnPropertyDescriptors(dependencies));
}

/**
 * Central state manager for miniCycle application
 *
 * Manages the Schema 2.6 state document with:
 * - Debounced localStorage persistence
 * - Subscriber pattern for reactive updates
 * - Concurrent modification detection
 * - Race condition prevention during initialization
 *
 * @class MiniCycleState
 * @see {@link file://docs/reference/DATA_SCHEMA_GUIDE.md#how-data-flows}
 */
class MiniCycleState {
    /**
     * Create a new MiniCycleState instance
     * @param {Object} [dependencies={}] - Dependency overrides
     * @param {Function} [dependencies.showNotification] - Notification function
     * @param {Storage} [dependencies.storage] - Storage interface (localStorage)
     * @param {Function} [dependencies.loadInitialData] - Initial data loader
     * @param {Function} [dependencies.createInitialData] - Initial state creator
     * @param {Object} [dependencies.AppMeta] - App metadata with version
     */
    constructor(dependencies = {}) {
        // Merge injected deps with constructor deps (constructor takes precedence)
        const mergedDeps = { ..._deps, ...dependencies };

        // ✅ Add dependency injection with fallbacks
        this.deps = {
            showNotification: mergedDeps.showNotification || (() => {}),
            storage: mergedDeps.storage || localStorage,
            loadInitialData: mergedDeps.loadInitialData || (() => null),
            // Wired by coreBoot to migrationManager.createInitialSchemaData, but
            // nothing in this class ever calls it — and that function writes
            // miniCycleData to storage rather than returning it, so a caller would
            // get undefined anyway. Kept as a pass-through so the boot wiring stays
            // valid. The old local-fallback method it used to point at is gone: a
            // 114-line duplicate of the initial shape that had already drifted badly
            // from the real factory (missing unlockedThemes, most tour steps, the
            // whole accessibility block) and that nothing could reach.
            createInitialData: mergedDeps.createInitialData || null,
            addWindowListener: mergedDeps.addWindowListener || ((evt, fn) => window.addEventListener(evt, fn)),
            // Saves the held damaged original as a file (share sheet / download).
            // Injectable so tests do not download a real file.
            saveFile: mergedDeps.saveFile || saveTextAsFile
        };

        this.data = null;
        this.isDirty = false;
        this.saveTimeout = null;
        this.listeners = new Map();
        this.SAVE_DELAY = DEBOUNCE.STATE_SAVE; // Debounce for faster persistence
        // Instance version - uses injected AppMeta (no hardcoded fallback)
        this.version = mergedDeps.AppMeta?.version;
        this.isInitialized = false; // Guards against re-initialization
        this._initPromise = null; // Track in-flight initialization to prevent duplicate init
        // One notification per quota episode: without this, every debounced
        // save during a full-store episode stacks another PERSISTENT warning
        // while the user keeps working (review F-001). Reset on successful
        // save so a later episode notifies again.
        this._quotaNotified = false;
        // Set when storage holds data written by a NEWER app version. While set,
        // this build neither adopts that data nor writes over it — see
        // _blockOnNewerData(). Cleared only by a reload into a build that reads it.
        this.blockedByNewerData = null;
        // The raw text of damaged saved data that could NOT be copied aside
        // before repair (storage full). While set, nothing is saved — saving
        // would overwrite the only copy — until the user saves it as a file.
        // See _holdDamagedOriginal().
        this.heldDamagedOriginal = null;
        this._heldWarningUntil = 0;
        this._savingIndicatorTimeout = null; // For hiding indicator after save
        this._persistenceListenersRegistered = false; // Guard against duplicate global listeners on re-init
        // Per-tab identity for concurrent-modification detection: timestamps alone
        // can't distinguish "another tab saved" from "our own rapid-fire saves",
        // so every save stamps metadata.lastModifiedBy with this id.
        this._tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        // Which stored document this tab holds. Every save() names its write
        // (metadata.saveId) and the write it was based on (metadata.basedOn);
        // _syncedSaveId is the id of the document this tab last read, wrote or
        // adopted, _lastWriteId this tab's own last write. Times cannot order
        // two tabs' saves: metadata.lastModified is the EDIT time and saves are
        // debounced, and each tab keeps its own copy of localStorage that hears
        // of the other's write a moment later, so two tabs saving at once both
        // read the old value and both wrote. The later edit's tab kept its task,
        // the other adopted that copy with nothing unsaved to warn about, and a
        // task vanished without a word (Dec 2026 review).
        this._syncedSaveId = null;
        this._lastWriteId = null;
        // Set when another tab cleared the saved data (a factory reset or a
        // restore) while this tab was open; a refresh starts a new page without
        // it. The state can be adopted again afterwards, but the screen still
        // shows what was there before, so the Full Diagnostic reports it.
        this._clearedElsewhere = false;
    }

    // ✅ Show saving indicator (subtle UI feedback)
    _showSavingIndicator() {
        const indicator = document.getElementById(DOM_IDS.SAVING_INDICATOR);
        if (indicator) {
            // Clear any pending hide timeout
            if (this._savingIndicatorTimeout) {
                clearTimeout(this._savingIndicatorTimeout);
            }
            indicator.classList.add(DOM_CLASSES.VISIBLE);
        }
    }

    // Quota-exceeded handling for save(): returns true when the error was a
    // quota error and has been handled (caller should stop, NOT rethrow).
    // isDirty and saveTimeout deliberately stay set — the data was NOT
    // written, and retrying into a full store won't succeed on its own; the
    // label directs the user to export a backup and free space. Notifies once
    // per episode (review F-001: every debounced save used to stack another
    // PERSISTENT warning); save() re-arms the notifier on the next success.
    _handleQuotaError(storageError) {
        const isQuota = storageError?.name === 'QuotaExceededError' ||
            storageError?.code === 22 ||
            storageError?.code === 1014;
        if (!isQuota) return false;
        console.warn('⚠️ localStorage quota exceeded — continuing with in-memory state', storageError);
        if (!this._quotaNotified) {
            this._quotaNotified = true;
            this.deps.showNotification(
                getLabel('notify.storageFull'),
                'warning',
                UI_TIMEOUTS.NOTIFICATION_PERSISTENT
            );
        }
        this._hideSavingIndicator();
        return true;
    }

    // ✅ Hide saving indicator with brief delay (so it's visible even on fast saves)
    _hideSavingIndicator() {
        const indicator = document.getElementById(DOM_IDS.SAVING_INDICATOR);
        if (indicator) {
            // Keep visible for minimum 300ms so user can see it
            this._savingIndicatorTimeout = setTimeout(() => {
                indicator.classList.remove(DOM_CLASSES.VISIBLE);
                this._savingIndicatorTimeout = null;
            }, 300);
        }
    }

    /**
     * Check if state manager is initialized and has data
     * @returns {boolean} True if ready for operations
     */
    /**
     * Whether another tab cleared the saved data since this page loaded.
     * @returns {boolean}
     */
    wasClearedElsewhere() {
        return this._clearedElsewhere === true;
    }

    isReady() {
        return this.isInitialized && this.data !== null;
    }

    /**
     * Get current state data
     * @returns {Schema25Data|null} Current state or null if not initialized
     * @example
     * const state = AppState.get();
     * const routine = getActiveRoutine(state);
     */
    get() {
        return this.data;
    }

    /**
     * Reload data from localStorage (used after createInitialSchemaData)
     * Unlike init(), this will reload even if already initialized
     * @returns {Schema25Data|null} The loaded data or null if not found/invalid
     */
    reload() {
        try {
            const stored = this.deps.storage.getItem(STORAGE_KEYS.DATA);
            if (stored) {
                let parsed;
                try {
                    parsed = JSON.parse(stored);
                } catch (parseError) {
                    console.warn('⚠️ Corrupted data in localStorage — attempting recovery', parseError);
                    const recovery = recoverCorruptedData(stored, { storage: this.deps.storage });
                    if (recovery.recovered && this.validateStateStructure(recovery.data)) {
                        this.data = this._ensureMetadata(recovery.data);
                        this._persistRecovered(this.data, recovery, stored);
                        this.isInitialized = true;
                        this._registerPersistenceListeners();
                        this._notifyDataRepaired(recovery);
                        return this.data;
                    }
                    this.data = this.createMinimalFallbackState();
                    this._persistRecovered(this.data, recovery, stored);
                    this.isInitialized = true;
                    this._registerPersistenceListeners();
                    this.deps.showNotification(
                        getLabel('notify.dataCorrupted'),
                        'error',
                        UI_TIMEOUTS.NOTIFICATION_OVERLAY
                    );
                    return this.data;
                }
                if (classifyStoredVersion(parsed) === 'newer') {
                    this._blockOnNewerData(parsed.schemaVersion);
                    this.data = null;
                    this.isInitialized = false;
                    return null;
                }
                parsed = this._migrateIfOlder(parsed, stored);
                if (this.validateStateStructure(parsed)) {
                    this.data = this._ensureMetadata(parsed);
                    this.isInitialized = true;
                    this._registerPersistenceListeners();
                    if (this._storedDocChangedThisBoot()) this._persistRepairedData(this.data);
                    return this.data;
                }
            }
            console.warn('⚠️ No valid data found during reload');
            return null;
        } catch (error) {
            console.error('❌ Error reloading AppState:', error);
            return null;
        }
    }

    /**
     * Show the "data repaired" notification, quantified: how many routines the
     * salvage actually recovered, rather than the vague "some recent changes may
     * be missing." The corrupted original is preserved under a
     * `miniCycleData_corrupted_<ts>` key (logged to console by recoverCorruptedData)
     * so recovery is still possible. Note: we can report what was *recovered*, not
     * an "N of M" — the original count can't be trusted from corrupted bytes.
     * (drift-review v2 §2.3)
     * @param {{data: Object|null, backupKey: string|null}} recovery
     * @private
     */
    _notifyDataRepaired(recovery) {
        const count = Object.keys(recovery?.data?.data?.routine || {}).length;
        this.deps.showNotification(
            getLabel('notify.dataRepaired', {
                vars: { count, routines: getLabel('noun.routine', { count }) }
            }),
            'warning',
            UI_TIMEOUTS.NOTIFICATION_OVERLAY
        );
    }

    /**
     * Initialize state manager - loads data from localStorage
     * Uses initialization lock to prevent race conditions
     * @returns {Promise<Schema25Data|null>} Loaded state or null if no valid data
     * @throws {Error} If initialization fails catastrophically
     */
    async init() {
        // Already initialized - return immediately
        if (this.isInitialized) {
            return this.data;
        }

        // Initialization in progress - wait for it
        if (this._initPromise) {
            return this._initPromise;
        }

        // Start new initialization
        this._initPromise = this._initializeInternal();

        try {
            const result = await this._initPromise;
            return result;
        } finally {
            this._initPromise = null;
        }
    }

    // Internal initialization method (called only once)
    async _initializeInternal() {

        try {
            // Note: Interrupted test recovery is handled by coreBoot.js BEFORE appState loads
            // This ensures localStorage already has the correct data when we read it here

            // ✅ Check if a stored document already exists
            let existingData = null;
            let stored = null;
            try {
                stored = this.deps.storage.getItem(STORAGE_KEYS.DATA);
                if (stored) {
                    // JSON.parse throws land in the catch below, as before.
                    existingData = this._adoptStoredDocument(stored);
                    // A migrated document is written back NOW, not on the next
                    // debounced save: a tab closed before its first edit would
                    // otherwise re-migrate on every boot (and keep a new
                    // pre-migration copy each time).
                    if (existingData && this._storedDocChangedThisBoot()) this._persistRepairedData(existingData);
                }
            } catch (parseError) {
                console.warn('⚠️ Could not parse existing data — attempting recovery:', parseError);
                const recovery = stored ? recoverCorruptedData(stored, { storage: this.deps.storage }) : { recovered: false };
                if (recovery.recovered && this.validateStateStructure(recovery.data)) {
                    existingData = recovery.data;
                    this._persistRecovered(existingData, recovery, stored);
                    this._notifyDataRepaired(recovery);
                } else {
                    existingData = this.createMinimalFallbackState();
                    this._persistRecovered(existingData, recovery, stored);
                    this.deps.showNotification(
                        getLabel('notify.dataCorruptedReset'),
                        'error',
                        UI_TIMEOUTS.NOTIFICATION_OVERLAY
                    );
                }
            }

            // Use existing data or create initial data
            if (existingData) {
                this.data = this._ensureMetadata(existingData);

                // ✅ Initialize autoClear for existing tasks
                let tasksInitialized = 0;
                let templatesInitialized = 0;

                const routines = getRoutines(this.data);
                if (routines) {
                    Object.values(routines).forEach(cycle => {
                        // Initialize settings for regular tasks
                        if (cycle.tasks) {
                            cycle.tasks.forEach(task => {
                                if (!task.autoClear) {
                                    task.autoClear = { ...DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS };
                                    tasksInitialized++;
                                }
                            });
                        }

                        // Initialize settings for recurring templates
                        if (cycle.recurringTemplates) {
                            Object.values(cycle.recurringTemplates).forEach(template => {
                                if (!template.autoClear) {
                                    template.autoClear = { ...DEFAULT_RECURRING_DELETE_SETTINGS };
                                    templatesInitialized++;
                                }
                            });
                        }
                    });
                }

                if (tasksInitialized > 0 || templatesInitialized > 0) {

                    // Defer the save operation to avoid blocking the main thread during init.
                    // Through save(), never a bare setItem: by the time an idle moment comes
                    // another tab may have saved, or a newer build's document may be in
                    // storage, and save() is the path that checks both (and handles a full
                    // store). The bare write it replaced skipped all three.
                    const saveData = () => {
                        this.isDirty = true;
                        this.save();
                    };

                    if (typeof requestIdleCallback !== 'undefined') {
                        requestIdleCallback(saveData, { timeout: DEBOUNCE.STATE_SAVE_IDLE_TIMEOUT });
                    } else {
                        // Fallback for browsers without requestIdleCallback
                        setTimeout(saveData, DEBOUNCE.STATE_SAVE_FALLBACK);
                    }
                }
            } else {
                // ✅ Don't create data if none exists - let the main app handle this.
                // Listeners still get registered below: the first-run path adopts data
                // via reload() (which never registers them), so skipping registration
                // here left brand-new users' entire first session with no unload flush
                // and no multi-tab sync — the exact iOS swipe-away loss the flush trio
                // exists to prevent.
                this.data = null;
                this.isInitialized = false;
                this._registerPersistenceListeners();
                return null;
            }

            this.isInitialized = true;
            this._registerPersistenceListeners();

            return this.data;

        } catch (error) {
            console.error('❌ State initialization failed:', error);
            this.data = null;
            this.isInitialized = false;
            throw error;
        }
    }

    /**
     * Register the unload-flush trio and the multi-tab storage listener.
     * Idempotent — guarded so re-init (e.g. after neutralizeAppState during a
     * restore) can't stack duplicate global listeners. destroy() clears the flag.
     * @private
     */
    /**
     * Write this.data, named: the write's id and the one it was based on go
     * into the stored copy only, for every tab's unseen-write checks (see
     * _syncedSaveId). Throws what setItem throws (save() handles a full store).
     * @private
     */
    _writeNamedSave() {
        const saveId = `${this._tabId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        this.deps.storage.setItem(STORAGE_KEYS.DATA, JSON.stringify({
            ...this.data,
            metadata: { ...this.data.metadata, saveId, basedOn: this._syncedSaveId }
        }));
        this._syncedSaveId = saveId;
        this._lastWriteId = saveId;
    }

    /**
     * The document to judge for a storage event: the store's current value when
     * it is a named write other than the event's (two tabs writing at once can
     * deliver an event after a later write; an event is never newer than the
     * store), else the event's.
     * @param {string} eventValue - event.newValue
     * @returns {Object} the parsed document
     * @private
     */
    _currentStoredDoc(eventValue) {
        try {
            const current = this.deps.storage.getItem(STORAGE_KEYS.DATA);
            if (current && current !== eventValue) {
                const parsed = JSON.parse(current);
                if (parsed?.metadata?.saveId) return parsed;
            }
        } catch { /* unreadable store: judge the event's copy */ }
        return JSON.parse(eventValue);
    }

    /** @private @returns {boolean} `doc` is the named write this tab holds */
    _holdsDoc(doc) {
        return !!doc?.metadata?.saveId && doc.metadata.saveId === this._syncedSaveId;
    }

    /**
     * Whether the stored `doc` may be another tab's write that save() must not
     * write over: newer by edit time, or a named write this tab has not seen —
     * never the document this tab already holds.
     * @private
     * @param {Object} doc
     * @param {boolean} newerByEditTime
     * @returns {boolean}
     */
    _mayConflict(doc, newerByEditTime) {
        if (this._holdsDoc(doc)) return false;
        return newerByEditTime || this._isUnseenWrite(doc);
    }

    /** @private @returns {boolean} `doc` is a named write this tab has not seen */
    _isUnseenWrite(doc) {
        return !!doc?.metadata?.saveId && doc.metadata.saveId !== this._syncedSaveId;
    }

    /**
     * Whether `doc` replaced this tab's last save without having seen it: this
     * tab held its own write, and `doc` was based on something else.
     * @private
     * @returns {boolean}
     */
    _overwroteOurLastSave(doc) {
        return this._isUnseenWrite(doc) && !!this._lastWriteId
            && this._syncedSaveId === this._lastWriteId
            && doc.metadata.basedOn !== this._lastWriteId;
    }

    /**
     * Record that this tab now holds the stored document `doc` (just read,
     * adopted or written). See _syncedSaveId.
     * @param {Object|null} doc - The stored document
     * @private
     */
    _markSynced(doc) {
        this._syncedSaveId = doc?.metadata?.saveId || null;
    }

    _registerPersistenceListeners() {
        // Every load path ends here with this.data parsed from storage.
        this._markSynced(this.data);
        if (this._persistenceListenersRegistered) return;
        this._persistenceListenersRegistered = true;

        // ✅ Flush pending saves on page unload/hide to prevent data loss.
        // beforeunload is unreliable on iOS — frequently NOT fired when the app
        // is backgrounded or swiped away — so a checked-final-task-then-swipe can
        // drop the debounced write on the platform we screenshot most. Also flush
        // on pagehide and on visibilitychange→hidden, the events that DO fire
        // there. Same iOS-interruption trio taskViewLayoutManager uses for drag
        // cleanup. save() writes synchronously (no async hop), so it completes
        // inside these handlers. (drift-review v2 §1.2)
        this._flushPendingSave = () => {
            if (this.saveTimeout) {
                clearTimeout(this.saveTimeout);
                this.saveTimeout = null;
            }
            if (this.isDirty) {
                this.save();
            }
        };
        // visibilitychange is a document event; only flush on the hidden edge.
        this._visibilityFlushHandler = () => {
            if (document.visibilityState === 'hidden') this._flushPendingSave();
        };
        this.deps.addWindowListener('beforeunload', this._flushPendingSave);
        this.deps.addWindowListener('pagehide', this._flushPendingSave);
        document.addEventListener('visibilitychange', this._visibilityFlushHandler);

        // ✅ Multi-tab sync: Detect changes from other tabs via storage event
        this._storageHandler = (event) => {
            if (event.key !== STORAGE_KEYS.DATA) return;

            // A REMOVAL (newValue === null) is another tab clearing the data —
            // a factory reset, or a restore that clears before writing.
            //
            // This used to `return`, which left this tab holding the whole
            // document in memory. The next save then wrote it all back and
            // silently UNDID the reset. Measured Aug 2026 with two real tabs:
            // storage went empty, this tab kept rendering its routine, and one
            // ordinary edit restored every cycle — while the resetting tab had
            // already reported "Factory Reset Complete".
            //
            // Drop the in-memory copy the same way backupRestoreManager's
            // neutralizeAppState() does for the tab that RAN the reset. Cancel
            // the pending save FIRST: a debounced write already queued would
            // otherwise still land and resurrect the data.
            //
            // Listeners are deliberately NOT notified. They are written for
            // (newState, oldState) with a real newState, and handing them null
            // buys nothing here — the DOM is stale either way, which is what the
            // notification tells the user. A restore's follow-up write arrives as
            // its own event and is adopted below on its own merits.
            if (!event.newValue) {
                if (this.saveTimeout) {
                    clearTimeout(this.saveTimeout);
                    this.saveTimeout = null;
                }
                const hadData = this.data !== null;
                if (hadData) this._clearedElsewhere = true;
                this.data = null;
                this.isDirty = false;
                this.isInitialized = false;
                if (hadData) {
                    console.warn('⚠️ Multi-tab: data cleared in another tab — dropping in-memory state');
                    this.deps.showNotification?.(
                        getLabel('notify.dataClearedElsewhere'),
                        'warning',
                        UI_TIMEOUTS.NOTIFICATION_SLOW
                    );
                }
                return;
            }

            try {
                // The document in storage NOW when it is a named write other
                // than the event's: two tabs writing at once can deliver an event
                // after a later write, and the stored value is the one every tab
                // must end on (an event is never newer than the store).
                const externalData = this._currentStoredDoc(event.newValue);
                // Already the document this tab holds (its own write, or one it adopted).
                if (this._holdsDoc(externalData)) return;
                // Another tab upgraded and wrote a newer document: stop here —
                // do not adopt it, and (via _blockOnNewerData) stop saving over it.
                if (classifyStoredVersion(externalData) === 'newer') {
                    this._blockOnNewerData(externalData.schemaVersion);
                    return;
                }
                // Never adopt malformed external data — a corrupt write from
                // another tab would otherwise replace valid in-memory state.
                if (!this.validateStateStructure(externalData)) {
                    console.warn('⚠️ Multi-tab sync: External data failed schema validation — ignoring');
                    return;
                }
                const externalTimestamp = externalData?.metadata?.lastModified || 0;
                const ourTimestamp = this.data?.metadata?.lastModified || 0;
                // A named write this tab has not seen is the current document,
                // whatever the edit times say...
                const unseenWrite = this._isUnseenWrite(externalData);
                // ...and if it was not based on this tab's own last write, that
                // write was overwritten: this tab's change is gone and must say so.
                const overwroteOurs = this._overwroteOurLastSave(externalData);

                // Reload if external data is newer, or a write this tab has not seen
                if (externalTimestamp > ourTimestamp || unseenWrite) {

                    // If we have unsaved changes, or our last save was written over, warn user
                    if (this.isDirty || overwroteOurs) {
                        console.warn('⚠️ Multi-tab conflict: Local unsaved changes will be overwritten');
                        if (this.deps.showNotification) {
                            // Unsaved edits dropped, or a save of ours written over
                            // by another tab's save made at the same moment.
                            this.deps.showNotification(
                                getLabel(this.isDirty ? 'notify.multiTabConflict' : 'notify.multiTabOverwritten'),
                                'warning',
                                UI_TIMEOUTS.NOTIFICATION_SLOW
                            );
                        }
                    }

                    // Reload state from the new data. Capture the outgoing state
                    // first: notifyListeners(oldData, newData) delivers these to
                    // every subscriber as (newState, oldState), and a bare
                    // notifyListeners() here handed all subscribers
                    // (undefined, undefined) — undoRedoManager guarded on
                    // newState?.data?.cycles and silently skipped its snapshot,
                    // dailyResetManager saw newActive === oldActive (both
                    // undefined) and skipped its resync. Same failure mode the
                    // save-conflict adoption site below already documents.
                    const previousData = this.data;
                    this.data = this._ensureMetadata(externalData);
                    this.isDirty = false;
                    this.lastSavedTimestamp = externalTimestamp;
                    this._markSynced(externalData);

                    // Notify subscribers of the change — marked as another tab's.
                    this.notifyListeners(previousData, this.data, { external: true });

                }
            } catch (error) {
                console.warn('⚠️ Multi-tab sync: Failed to parse external data', error);
            }
        };
        this.deps.addWindowListener('storage', this._storageHandler);
    }

    /**
     * Adopt another tab's newer save NOW, without waiting for its storage event.
     *
     * The storage event reaches this tab some time after the other tab's write
     * returns. Code that has just won a cross-tab lock (the recurring watcher,
     * recurringWatcher.js) must decide from what is in storage at that moment,
     * or it acts on the view from before the other tab's work. This runs the
     * storage-event handler on the stored document, so it adopts on exactly the
     * same terms: only a newer, valid, same-schema document, subscribers told
     * with { external: true }. The late event then finds nothing newer.
     * @returns {boolean} true when a newer document was adopted
     */
    adoptNewerStoredData() {
        if (typeof this._storageHandler !== 'function') return false;
        let stored = null;
        try {
            stored = this.deps.storage.getItem(STORAGE_KEYS.DATA);
        } catch (error) {
            console.warn('⚠️ Multi-tab sync: could not read storage to check for a newer save', error);
            return false;
        }
        // An empty store is the reset case, which the real event handles; never
        // drop in-memory state from a read.
        if (!stored) return false;
        const before = this.data;
        this._storageHandler({ key: STORAGE_KEYS.DATA, newValue: stored });
        return this.data !== before;
    }

    /**
     * Guarantee an adopted state object carries a metadata block. update()
     * hard-dereferences data.metadata.lastModified, but validateStateStructure
     * doesn't require metadata — so restored/salvaged/external data without it
     * would make every subsequent update() throw (app becomes read-only).
     * @param {Schema25Data} data - State object being adopted
     * @returns {Schema25Data} The same object, metadata guaranteed
     * @private
     */
    _ensureMetadata(data) {
        if (!data || typeof data !== 'object') return data;

        if (!data.metadata || typeof data.metadata !== 'object') {
            data.metadata = {
                createdAt: Date.now(),
                lastModified: Date.now(),
                schemaVersion: SCHEMA.CURRENT
            };
        }

        // Normalize the counter every writer increments. The FULL initial state
        // seeds it, but this self-heal and createMinimalFallbackState do not —
        // so a profile that came through corruption recovery reached
        // `metadata.totalCyclesCreated++` with the field undefined, which
        // evaluates to NaN and persists as JSON `null`. types.js declares it
        // optional with a default; six call sites assumed it wasn't. Both are
        // true now: those sites are guarded, and this makes the field real for
        // every reader.
        //
        // Number.isFinite, not typeof: `typeof NaN === 'number'`, so a typeof
        // check would preserve an already-broken NaN. This runs whether the
        // metadata block was just created or already existed, so it REPAIRS
        // profiles that already stored null rather than only preventing new ones.
        if (!Number.isFinite(data.metadata.totalRoutinesCreated)) {
            data.metadata.totalRoutinesCreated = 0;
        }

        return data;
    }

    /**
     * Persist a successfully salvaged/repaired state back to storage so the
     * corrupt original doesn't survive to later readers. AppState's recovery is
     * otherwise in-memory only — any direct localStorage reader would still hit
     * the corrupt string and fail boot.
     * Quota failures are tolerated: the snapshot of the corrupt original was
     * already taken by recoverCorruptedData.
     * @param {Schema25Data} data - Repaired state to persist
     * @private
     */
    /**
     * Decide what a parsed-but-not-yet-adopted stored document becomes at init.
     * Three outcomes: a NEWER-build document is left untouched (blocked, returns
     * null — no "recovery" either, since that rewrites storage); a valid 2.5
     * document is adopted as-is; anything else goes through corruption recovery.
     * Throws on unparseable JSON, which init's catch handles as before.
     * @param {string} stored - Raw storage string
     * @returns {Object|null} The document to adopt, or null for "no data"
     * @private
     */
    _adoptStoredDocument(stored) {
        const parsed = this._migrateIfOlder(JSON.parse(stored), stored);
        if (classifyStoredVersion(parsed) === 'newer') {
            this._blockOnNewerData(parsed.schemaVersion);
            return null;
        }
        // ✅ Validate the structure before using
        if (this.validateStateStructure(parsed)) return parsed;

        // Parsed fine but wrong shape — try to salvage before discarding.
        console.warn('⚠️ Existing data structure is invalid — attempting recovery');
        const recovery = recoverCorruptedData(stored, { storage: this.deps.storage });
        if (recovery.recovered) {
            recovery.data = this._migrateIfOlder(recovery.data, null);
            if (this.validateStateStructure(recovery.data)) {
                this._persistRecovered(recovery.data, recovery, stored);
                this._notifyDataRepaired(recovery);
                return recovery.data;
            }
        }
        return null;
    }

    /**
     * Bring an OLDER stored document up to SCHEMA.CURRENT before it is adopted.
     * Today that is one step, 2.5 -> 2.6 (routine/schemaMigration26.js — the
     * same function the testing modal's dry run exercises on real data). A
     * current document goes through the routine-key repair instead
     * (_repairRoutineKeys); a newer one passes through untouched. Either way
     * the result then goes through _retireLegacyTheme.
     *
     * The raw pre-migration document is kept first under
     * `<DATA>_pre-migration_<timestamp>`, the way corruption recovery keeps the
     * bytes it could not parse, so a bad migration is recoverable by hand; the
     * migrated document is persisted by the caller through the normal path.
     * `migratedThisBoot` tells later boot steps the stored shape changed (the
     * undo system clears its persisted snapshots on it).
     *
     * @param {Object} doc - Parsed stored document
     * @param {string|null} rawStored - The raw storage string, when available
     * @returns {Object} The document to adopt
     * @private
     */
    _migrateIfOlder(doc, rawStored) {
        this._preMigrationCopyKept = false; // one copy per document read, not per instance
        if (classifyStoredVersion(doc) !== 'older') {
            return this._retireLegacyTheme(this._repairRoutineKeys(doc, rawStored), doc, rawStored);
        }
        this._keepPreMigrationCopy(doc, rawStored);
        const migrated = migrateSchema_2_5_to_2_6(doc, {
            makeId: () => GlobalUtils.generateId('routine'),
            swatchSets: collectSwatchSets(THEME_DEFINITIONS)
        });
        this.migratedThisBoot = { from: String(doc.schemaVersion), to: SCHEMA.CURRENT };
        console.warn(`✅ Migrated stored data ${this.migratedThisBoot.from} -> ${this.migratedThisBoot.to}`);
        return this._retireLegacyTheme(migrated, doc, rawStored);
    }

    /**
     * Keep the raw stored document under `<DATA>_pre-migration_<timestamp>`
     * before a boot step rewrites it. Once per document read (_migrateIfOlder
     * resets the latch): the migration and the repairs can all run on the same
     * read, and one copy of the original covers them.
     * @param {Object} doc - The parsed stored document, as read
     * @param {string|null} rawStored - The raw storage string, when available
     * @private
     */
    _keepPreMigrationCopy(doc, rawStored) {
        if (this._preMigrationCopyKept) return;
        this._preMigrationCopyKept = true;
        const newKey = `${PRE_MIGRATION_BACKUP_PREFIX}${Date.now()}`;
        try {
            this.deps.storage.setItem(newKey, rawStored ?? JSON.stringify(doc));
        } catch (error) {
            console.warn('⚠️ Could not keep a pre-migration copy:', error);
            return; // an older copy, if any, is still better than none
        }
        this._removeOlderPreMigrationCopies(newKey);
    }

    /**
     * Keep only the newest pre-migration copy. Each one is a full copy of the
     * user's data in the same storage as the data itself, and Settings only
     * ever shows the newest, so older ones were invisible dead weight eating
     * into the quota every later save needs (decided Nov 2026). Runs only
     * after the new copy was written.
     * @param {string} keepKey - The copy just written
     * @private
     */
    _removeOlderPreMigrationCopies(keepKey) {
        const storage = this.deps.storage;
        try {
            const keys = typeof storage.key === 'function' && typeof storage.length === 'number'
                ? Array.from({ length: storage.length }, (_, i) => storage.key(i))
                : Object.keys(storage);
            keys.filter(key => typeof key === 'string' && key !== keepKey && key.startsWith(PRE_MIGRATION_BACKUP_PREFIX))
                .forEach(key => storage.removeItem(key));
        } catch (error) {
            console.warn('⚠️ Could not remove older pre-migration copies:', error);
        }
    }

    /**
     * Whether a boot step rewrote the stored document (migration or a repair),
     * so the callers write it back at once instead of on the next debounced
     * save: a tab closed before its first edit would otherwise redo the step,
     * and keep a new pre-migration copy, on every boot.
     * @returns {boolean}
     * @private
     */
    _storedDocChangedThisBoot() {
        return !!(this.migratedThisBoot || this.repairedRoutineKeysThisBoot || this.retiredLegacyThemeThisBoot);
    }

    /**
     * Retire a legacy colour theme on a CURRENT document before it is adopted.
     *
     * Until Nov 2026 `settings.theme` could hold golden-glow, dark-ocean or dark,
     * applied at every boot by a stylesheet that is now gone. retireLegacyColorTheme
     * (routine/schemaMigration26.js — the testing modal's dry run reports it too)
     * moves the look to the Personalization preset made from it, or dark mode,
     * keeping colours the user picked themselves. Same safety net as the
     * migration (the raw stored copy, once per boot). `retiredLegacyThemeThisBoot`
     * holds what was done.
     *
     * @param {Object} doc - The document after migration / key repair
     * @param {Object} original - The stored document as read, for the backup
     * @param {string|null} rawStored - The raw storage string, when available
     * @returns {Object} The document to adopt (a repaired copy, or `doc` untouched)
     * @private
     */
    _retireLegacyTheme(doc, original, rawStored) {
        if (classifyStoredVersion(doc) !== 'current') return doc;
        const theme = doc?.settings?.theme;
        if (!isLegacyColorTheme(theme)) return doc;
        this._keepPreMigrationCopy(original, rawStored);
        const repaired = structuredClone(doc);
        this.retiredLegacyThemeThisBoot = retireLegacyColorTheme(repaired);
        console.warn(`✅ Retired the legacy colour theme "${theme}"`);
        return repaired;
    }

    /**
     * Re-key title-keyed routines on a CURRENT (2.6) document before it is adopted.
     *
     * Until Nov 2026 routine creation, import and rename wrote routines under their
     * title even though 2.6 keys them by id, so stored data can mix the two. Each
     * routine whose key is not its own `id` is re-keyed once (repairRoutineKeys in
     * routine/schemaMigration26.js — the same function the testing modal's dry run
     * reports on). The schema stays 2.6: the shape already promises id keys, and a
     * bump would make older platform builds refuse the data.
     *
     * Same safety net as the migration: the raw document is kept first under
     * `<DATA>_pre-migration_<timestamp>`. `repairedRoutineKeysThisBoot` holds the
     * [oldKey, newKey] pairs so later boot steps can act on them: the callers persist
     * the repaired document at once, and the undo system clears the persisted history
     * of the re-keyed routines only (it is filed under their old keys).
     *
     * @param {Object} doc - Parsed stored document
     * @param {string|null} rawStored - The raw storage string, when available
     * @returns {Object} The document to adopt (a repaired copy, or `doc` untouched)
     * @private
     */
    _repairRoutineKeys(doc, rawStored) {
        if (classifyStoredVersion(doc) !== 'current') return doc;
        const routines = doc?.data?.routine;
        if (!routines || typeof routines !== 'object') return doc;
        const needsRepair = Object.entries(routines).some(([key, routine]) =>
            routine && typeof routine === 'object' && !isRoutineKeyedById(key, routine));
        if (!needsRepair) return doc;
        this._keepPreMigrationCopy(doc, rawStored);
        const repaired = structuredClone(doc);
        const keyMap = repairRoutineKeys(repaired, () => GlobalUtils.generateId('routine'));
        this.repairedRoutineKeysThisBoot = keyMap;
        console.warn(`✅ Re-keyed ${keyMap.length} title-keyed routine(s) by id`);
        return repaired;
    }

    /**
     * Storage holds a document written by a newer build than this one.
     * Latches the block, warns once, and offers a reload — the only way out is
     * a build that reads that version. Never touches storage.
     * @param {*} version - The stored document's schemaVersion, for the message
     * @private
     */
    _blockOnNewerData(version) {
        if (this.blockedByNewerData) return;
        this.blockedByNewerData = { version: String(version ?? '?') };
        console.warn(`⚠️ Stored data is schema ${this.blockedByNewerData.version}, newer than this build (${SCHEMA.CURRENT}) — not adopting it and not writing over it`);
        this.deps.showNotification?.(
            getLabel('notify.dataFromNewerVersion', { vars: { version: this.blockedByNewerData.version } }),
            'warning',
            UI_TIMEOUTS.NOTIFICATION_OVERLAY,
            {
                actionButton: {
                    label: getLabel('button.reload'),
                    onClick: () => globalThis.location?.reload?.()
                }
            }
        );
    }

    /**
     * True when storage currently holds a newer-version document; latches the
     * block as a side effect so later saves refuse without re-parsing.
     * @returns {boolean}
     * @private
     */
    _refuseIfStoredIsNewer() {
        if (this.blockedByNewerData) return true;
        try {
            const stored = this.deps.storage.getItem(STORAGE_KEYS.DATA);
            if (!stored) return false;
            const parsed = JSON.parse(stored);
            if (classifyStoredVersion(parsed) !== 'newer') return false;
            this._blockOnNewerData(parsed.schemaVersion);
            return true;
        } catch {
            // Unparseable storage is the corruption path's business, not this one's.
            return false;
        }
    }

    /**
     * Whether this build is refusing to touch storage because it holds data from
     * a newer app version. Callers show the reload notice instead of first-run.
     * @returns {{version: string}|null}
     */
    isBlockedByNewerData() {
        return this.blockedByNewerData;
    }

    _persistRepairedData(data) {
        try {
            this.deps.storage.setItem(STORAGE_KEYS.DATA, JSON.stringify(data));
        } catch (persistError) {
            console.warn('⚠️ Could not persist repaired data (continuing in-memory):', persistError?.message || persistError);
        }
    }

    /**
     * Persist repaired (or fallback) data — but only once the damaged original
     * is safe. recoverCorruptedData() copies the raw text aside first; when that
     * copy failed (backupKey null — storage full, the very thing that often
     * damages a save), writing the repair would overwrite the ONLY copy. Then
     * nothing is written and saving is held instead (_holdDamagedOriginal).
     * @param {Object} data - Repaired state
     * @param {{backupKey?: string|null}} recovery - recoverCorruptedData() result
     * @param {string} raw - The damaged original as read from storage
     * @private
     */
    _persistRecovered(data, recovery, raw) {
        if (!recovery?.backupKey && raw) {
            this._holdDamagedOriginal(raw);
            return;
        }
        this._persistRepairedData(data);
    }

    /**
     * Hold all saving and ask the user to save the damaged original as a file.
     * Nothing is lost while held: storage keeps the original, the app runs on
     * the repaired copy in memory, and edits wait (dirty) for the hold to lift.
     * @param {string} raw - The damaged original
     * @private
     */
    _holdDamagedOriginal(raw) {
        this.heldDamagedOriginal = raw;
        console.warn('⚠️ Damaged data could not be copied aside (storage full?) — holding saves until it is saved as a file');
        this._warnDamagedOriginalHeld();
    }

    /**
     * True while saving is held for the damaged original (see save()). Says so
     * again once the last warning has gone: an edit that is not being saved
     * should never pass silently.
     * @returns {boolean}
     * @private
     */
    _isHoldingForDamagedOriginal() {
        if (this.heldDamagedOriginal === null) return false;
        if (Date.now() >= this._heldWarningUntil) this._warnDamagedOriginalHeld();
        return true;
    }

    /** @private */
    _warnDamagedOriginalHeld() {
        this._heldWarningUntil = Date.now() + UI_TIMEOUTS.NOTIFICATION_PERSISTENT;
        this.deps.showNotification?.(
            getLabel('notify.damagedDataHeld'),
            'warning',
            UI_TIMEOUTS.NOTIFICATION_PERSISTENT,
            {
                actionButton: {
                    label: getLabel('button.saveCopy'),
                    onClick: () => { this.saveHeldDamagedOriginal(); }
                }
            }
        );
    }

    /**
     * Save the held damaged original as a file, then lift the hold and save the
     * repaired state. If the file was not saved (share sheet closed), the hold
     * stays and the warning comes back.
     * @returns {Promise<boolean>} true when the hold was lifted
     */
    async saveHeldDamagedOriginal() {
        const raw = this.heldDamagedOriginal;
        if (raw === null) return true;
        const saved = await this.deps.saveFile({
            text: raw,
            fileName: `miniCycle-damaged-data-${Date.now()}.txt`,
            title: getLabel('noun.backupFileType')
        });
        if (!saved) {
            this._warnDamagedOriginalHeld();
            return false;
        }
        this.heldDamagedOriginal = null;
        this.isDirty = true;
        this.save();
        this.deps.showNotification?.(getLabel('notify.damagedDataSaved'), 'success', UI_TIMEOUTS.NOTIFICATION_LONG);
        return true;
    }

    /**
     * Validate that data conforms to the state document structure (Schema 2.6)
     * @param {Object} data - Data to validate
     * @returns {boolean} True for the CURRENT stored shape (SCHEMA.CURRENT, 2.6)
     * @private
     */
    validateStateStructure(data) {
        // Renamed in Oct 2026 (the old name carried a 2.5 suffix): the shape it checks
        // is the CURRENT one. An older document is migrated BEFORE it gets
        // here (_migrateIfOlder), so this is a strict "current shape" check.
        try {
            return data &&
                   classifyStoredVersion(data) === 'current' &&
                   data.data &&
                   typeof data.data.routine === 'object' &&
                   data.appState &&
                   typeof data.appState === 'object';
        } catch (error) {
            console.warn('⚠️ Structure validation failed:', error);
            return false;
        }
    }
    
    /**
     * Create minimal fallback state for recovery scenarios
     * @returns {Schema25Data} Minimal valid state for SCHEMA.CURRENT
     * @private
     */
    createMinimalFallbackState() {
        return {
            schemaVersion: SCHEMA.CURRENT,
            metadata: {
                createdAt: Date.now(),
                lastModified: Date.now(),
                schemaVersion: SCHEMA.CURRENT,
                // Seeded here as well as in _ensureMetadata: one caller of this
                // function (the corruption-recovery branch in init) assigns the
                // result straight to this.data and returns WITHOUT passing it
                // through _ensureMetadata, so the backfill there would miss it.
                totalRoutinesCreated: 0
            },
            settings: {
                theme: 'default',
                darkMode: false,
                showTaskInput: false,
                debugMode: false,
                testingModalResultsHeight: null,
                modeDescriptionCollapsed: false
            },
            data: { routine: {} },
            appState: { activeRoutineId: null },
            userProgress: { cyclesCompleted: 0 },
            customReminders: { enabled: false }
        };
    }
    
    /**
     * Update state with a producer function
     *
     * The producer function receives the current state and can mutate it directly.
     * Changes are automatically persisted to localStorage (debounced by default).
     *
     * @param {function(Schema25Data): *} updateFn - Function that mutates state
     * @param {boolean} [immediate=false] - If true, save immediately without debounce
     * @returns {Promise<*>} Result from updateFn (if any)
     * @throws {Error} If state not initialized or updateFn throws
     * @example
     * // Toggle dark mode
     * await AppState.update(state => {
     *     state.settings.darkMode = !state.settings.darkMode;
     * });
     *
     * // Add a task (immediate save)
     * await AppState.update(state => {
     *     state.data.cycles[cycleId].tasks.push(newTask);
     * }, true);
     * @see {@link file://docs/reference/DATA_SCHEMA_GUIDE.md#how-data-flows}
     */
    async update(updateFn, immediate = false) {
        if (!this.isInitialized) {
            await this.init();
        }
        
        if (!this.data) {
            console.warn('⚠️ State not ready for updates');
            return;
        }

        const oldData = structuredClone(this.data);

        try {
            // ✅ FIXED: Call updateFn with this.data, not as async
            //
            // Callers depend on this running SYNCHRONOUSLY once initialized: with
            // no await before it, a caller that does not await update() still sees
            // the change on its very next line. taskDOM's checkbox handler and
            // markAllTasksCompleteImpl both call checkMiniCycle straight after an
            // unawaited update and read completion from state. Never add an await
            // between the top of this method and this call on the initialized path.
            const result = updateFn(this.data);

            this.isDirty = true;
            this._ensureMetadata(this.data);
            this.data.metadata.lastModified = Date.now();
            this.data.metadata.lastModifiedBy = this._tabId;

            this.scheduleSave(immediate);
            this.notifyListeners(oldData, this.data);

            return result; // Return any result from updateFn
        } catch (error) {
            console.error('❌ State update failed:', error);
            // The producer may have half-mutated the live tree before throwing.
            // Restore the clone, then tell subscribers — without this the screen
            // stayed on a mutation that had already been undone
            // (STATE_TRUTH_MIGRATION #7).
            const abandoned = this.data;
            this.data = oldData;
            this.notifyListeners(abandoned, this.data);
            this.deps.showNotification(getLabel('notify.stateUpdateFailed'), 'error');
            throw error; // Re-throw so caller knows update failed
        }
    }

    /**
     * Schedule a save operation (debounced unless immediate)
     * @param {boolean} [immediate=false] - If true, save synchronously
     * @private
     */
    scheduleSave(immediate = false) {
        // NOTE: No test-mode save-gate. The in-app test runner runs on a separate origin
        // (test.minicycle.app), so it cannot write to this origin's storage — there is
        // nothing to gate against.
        if (this.saveTimeout) {
            clearTimeout(this.saveTimeout);
            this.saveTimeout = null;
        }

        if (immediate) {
            // ✅ Synchronous save() — a quick refresh right after an immediate update
            //    still flushes (no async hop before the write). Return save()'s
            //    result so forceSave()'s await keeps working if save() ever
            //    becomes async (drift-review C-11).
            return this.save();
        } else {
            // ✅ For normal saves, use debounce delay
            this.saveTimeout = setTimeout(() => {
                this.save();
            }, this.SAVE_DELAY);
        }
    }

    /**
     * Persist current state to localStorage
     * Includes concurrent modification detection to prevent data loss
     * @private
     */
    save() {
        if (!this.isDirty) {
            return;
        }

        if (!this.data) {
            return;
        }

        // Never write over data a NEWER build saved. A tab left open across a
        // release still holds valid old-version state in memory; measured Sep
        // 2026, its debounced save replaced the newer document — routine and all
        // — because the version gate below only knew "invalid". The edits stay
        // dirty in memory (honest: they were not saved) and the user is told.
        if (this._refuseIfStoredIsNewer()) {
            return;
        }

        // Damaged data that could not be copied aside is still the only copy in
        // storage: hold every save until the user has saved it as a file. The
        // edits stay dirty in memory and go out when the hold lifts.
        if (this._isHoldingForDamagedOriginal()) {
            return;
        }

        // Show saving indicator
        this._showSavingIndicator();

        try {
            // Check for concurrent modifications before saving
            const currentStored = this.deps.storage.getItem(STORAGE_KEYS.DATA);
            if (currentStored) {
                try {
                    const storedData = JSON.parse(currentStored);
                    const storedTimestamp = storedData?.metadata?.lastModified || 0;
                    const ourTimestamp = this.data?.metadata?.lastModified || 0;
                    // If stored data is newer, or is a write this tab has not seen,
                    // check if it's a real conflict or just rapid saves. The
                    // document this tab already holds never is, whatever its time.
                    if (this._mayConflict(storedData, storedTimestamp > ourTimestamp)) {
                        const diff = storedTimestamp - ourTimestamp;

                        // A real conflict is a newer write from ANOTHER tab. When the
                        // stored data carries a tab identity, use it directly — two
                        // actively-editing tabs almost always save within the timestamp
                        // threshold, so the time window alone silently last-writer-wins.
                        // The threshold remains as fallback for data without the stamp
                        // (rapid-fire saves from this session are same-tab and exempt).
                        const storedTabId = storedData?.metadata?.lastModifiedBy;
                        const isForeignWrite = storedTabId
                            ? storedTabId !== this._tabId
                            : diff > DEBOUNCE.CONCURRENT_MOD_CONFLICT;

                        // Never adopt malformed stored data — overwriting it with our
                        // valid state is the correct outcome in that case.
                        if (isForeignWrite && this.validateStateStructure(storedData)) {
                            console.warn('⚠️ Real concurrent modification detected!', {
                                storedTimestamp,
                                ourTimestamp,
                                diff
                            });

                            // Another context saved newer data while we still had
                            // unsaved changes (save() only runs when isDirty, so our
                            // edits are the ones being discarded here). Adopt the newer
                            // data to avoid clobbering it — and mirror the storage-event
                            // handler above: warn the user their in-flight changes were
                            // superseded, and NOTIFY subscribers so the UI redraws
                            // against the adopted state. Skipping the notify (the prior
                            // bug) left the UI showing edits that had already been
                            // dropped — they vanished at the next unrelated render with
                            // no explanation (same failure mode as the undo rollback-UI
                            // bug: state swapped under a UI never told to redraw).
                            const previousData = this.data;
                            if (this.deps.showNotification) {
                                this.deps.showNotification(
                                    getLabel('notify.multiTabConflict'),
                                    'warning',
                                    UI_TIMEOUTS.NOTIFICATION_SLOW
                                );
                            }
                            this.data = this._ensureMetadata(storedData);
                            this.isDirty = false;
                            this.lastSavedTimestamp = storedTimestamp;
                            this._markSynced(storedData);
                            this._hideSavingIndicator();
                            this.notifyListeners(previousData, this.data, { external: true });
                            return;
                        } else {
                            // Small diff - just our own rapid saves, proceed with save
                        }
                    }
                } catch (parseError) {
                    console.warn('⚠️ Could not parse stored data for conflict check:', parseError);
                    // Continue with save if we can't parse stored data
                }
            }

            try {
                this._writeNamedSave();
            } catch (storageError) {
                if (this._handleQuotaError(storageError)) return;
                throw storageError;
            }
            this.isDirty = false;
            this.saveTimeout = null;
            this._quotaNotified = false; // store writable again — next episode re-notifies

            this._hideSavingIndicator();
        } catch (error) {
            console.error('❌ Save failed:', error);
            this.deps.showNotification(getLabel('notify.saveFailed'), 'error');
            this._hideSavingIndicator();
        }
    }

    /**
     * Force an immediate save, bypassing debounce
     * @returns {Promise<void>} Resolves when save completes
     */
    async forceSave() {
        await this.scheduleSave(true);
    }

    /**
     * Subscribe to state changes
     * @param {string} key - Subscription identifier (for grouping/debugging)
     * @param {StateChangeCallback} callback - Called with (newState, oldState) on changes
     * @example
     * AppState.subscribe('myModule', (newState, oldState) => {
     *     if (newState.settings.darkMode !== oldState.settings.darkMode) {
     *         updateTheme();
     *     }
     * });
     */
    subscribe(key, callback) {
        if (!this.listeners.has(key)) {
            this.listeners.set(key, []);
        }
        this.listeners.get(key).push(callback);
    }

    /**
     * Unsubscribe a callback from state changes
     * @param {string} key - Subscription identifier
     * @param {StateChangeCallback} callback - The callback to remove
     * @returns {boolean} True if callback was found and removed
     */
    unsubscribe(key, callback) {
        if (!this.listeners.has(key)) {
            console.warn(`⚠️ No listeners found for key: ${key}`);
            return false;
        }
        
        const callbacks = this.listeners.get(key);
        const index = callbacks.indexOf(callback);
        
        if (index === -1) {
            console.warn(`⚠️ Callback not found for key: ${key}`);
            return false;
        }
        
        callbacks.splice(index, 1);
        
        // Clean up empty listener arrays
        if (callbacks.length === 0) {
            this.listeners.delete(key);
        }
        
        return true;
    }

    /**
     * Safe subscribe - removes existing callback before adding (prevents duplicates)
     * @param {string} key - Subscription identifier
     * @param {StateChangeCallback} callback - The callback to add
     */
    safeSubscribe(key, callback) {
        // Remove any existing instance of this callback first
        this.unsubscribe(key, callback);
        // Then add it fresh
        this.subscribe(key, callback);
    }

    /**
     * Unsubscribe all listeners for a key
     * @param {string} key - Subscription identifier
     * @returns {number} Number of callbacks removed
     */
    unsubscribeAll(key) {
        if (this.listeners.has(key)) {
            const count = this.listeners.get(key).length;
            this.listeners.delete(key);
            return count;
        }
        console.warn(`⚠️ No listeners found for key: ${key}`);
        return 0;
    }

    /**
     * Get listener count (for debugging)
     * @param {string} [key] - Specific key, or omit for total count
     * @returns {number} Number of listeners
     */
    getListenerCount(key) {
        if (key) {
            return this.listeners.has(key) ? this.listeners.get(key).length : 0;
        }
        // Return total count across all keys
        let total = 0;
        this.listeners.forEach(callbacks => total += callbacks.length);
        return total;
    }

    /**
     * Notify all subscribers of state change
     * @param {Schema25Data} oldData - State before change
     * @param {Schema25Data} newData - State after change
     * @param {{external?: boolean}} [meta] - `external: true` when the new state
     *   was ADOPTED from another tab's save rather than made here
     * @private
     */
    notifyListeners(oldData, newData, meta = {}) {
        this.listeners.forEach((callbacks, key) => {
            callbacks.forEach(callback => {
                try {
                    callback(newData, oldData, meta);
                } catch (error) {
                    console.error(`❌ Listener error for ${key}:`, error);
                }
            });
        });
    }

    /**
     * Get the currently active cycle
     * @returns {Cycle|null} Active cycle or null if not available
     */
    getActiveCycle() {
        return getActiveRoutine(this.data);
    }

    /**
     * Get tasks from the active cycle
     * @returns {Task[]} Array of tasks (empty if no active cycle)
     */
    getTasks() {
        const cycle = this.getActiveCycle();
        return cycle?.tasks || [];
    }

    /**
     * Update tasks in the active cycle
     * @param {Array} taskUpdates - New tasks array to replace existing tasks
     * @deprecated Use update() with direct task manipulation instead
     */
    updateActiveTasks(taskUpdates) {
        // Refuse non-arrays outright (and before update() runs, so a bad call
        // doesn't burn a save/notify cycle). The old fallback "repaired" the
        // input via Object.values(), which writes an arbitrary-ordered,
        // arbitrary-shaped array into tasks — silent mangling is strictly
        // worse than refusing on a @deprecated path.
        if (!Array.isArray(taskUpdates)) {
            console.warn('updateActiveTasks: taskUpdates must be an array, received:', typeof taskUpdates, '— ignoring call');
            return;
        }
        this.update(state => {
            const routine = getActiveRoutine(state);
            // Fix #1: Use array assignment instead of Object.assign which corrupts arrays
            if (routine) routine.tasks = taskUpdates;
        });
    }

    /**
     * Set the active cycle
     * @param {string} cycleId - Cycle ID to make active
     */
    setActiveCycle(cycleId) {
        this.update(state => {
            setActiveRoutineId(state, cycleId);
        });
    }


    /**
     * Tear down this instance: remove global listeners, flush pending saves,
     * clear subscribers. Called by orchestrator on boot retry and by
     * resetStateManager() for tests.
     */
    destroy() {
        if (this._flushPendingSave) {
            window.removeEventListener('beforeunload', this._flushPendingSave);
            window.removeEventListener('pagehide', this._flushPendingSave);
            this._flushPendingSave = null;
        }
        if (this._visibilityFlushHandler) {
            document.removeEventListener('visibilitychange', this._visibilityFlushHandler);
            this._visibilityFlushHandler = null;
        }
        if (this._storageHandler) {
            window.removeEventListener('storage', this._storageHandler);
            this._storageHandler = null;
        }
        if (this.saveTimeout) {
            clearTimeout(this.saveTimeout);
            this.saveTimeout = null;
        }
        if (this.isDirty) {
            this.save();
        }
        if (this.listeners) {
            this.listeners.clear();
        }
        this._persistenceListenersRegistered = false;
        this.isInitialized = false;
    }
}

// ============================================================================
// EXPORTED HELPER FUNCTIONS
// ============================================================================

/**
 * Get current cycle variables from AppState
 * Used by cycleCompletion and other modules that need cycle info
 * @returns {{lastUsedMiniCycle: string|null, savedMiniCycles: Object.<string, Cycle>}} Cycle data
 */
export function assignCycleVariables() {

    if (!AppState?.isReady?.()) {
        console.error('❌ AppState not ready for assignCycleVariables');
        return { lastUsedMiniCycle: null, savedMiniCycles: {} };
    }

    const currentState = AppState.get();
    if (!currentState) {
        console.error('❌ No state data available for assignCycleVariables');
        return { lastUsedMiniCycle: null, savedMiniCycles: {} };
    }

    return {
        lastUsedMiniCycle: getActiveRoutineId(currentState),
        savedMiniCycles: getRoutines(currentState)
    };
}

// ============================================================================
// SINGLETON MANAGEMENT
// ============================================================================

/** @type {MiniCycleState|null} */
let AppState = null;

/** Properties that exist on state DATA (accessed via .get()), not on the manager */
const STATE_DATA_PROPERTIES = ['appState', 'settings', 'cycles', 'schemaVersion'];

/**
 * Wrap AppState manager in a proxy that warns when state data properties
 * are accessed directly on the manager instead of via .get()
 * @param {MiniCycleState} manager - The state manager instance
 * @returns {MiniCycleState} Proxy-wrapped manager
 * @private
 */
function createValidatedAppStateProxy(manager) {
    const warnedProps = new Set();

    return new Proxy(manager, {
        get(target, prop) {
            // Warn once per property if accessing state data property on manager
            if (STATE_DATA_PROPERTIES.includes(prop) && !warnedProps.has(prop)) {
                console.warn(
                    `⚠️ AppState: Accessing '.${prop}' on manager - did you mean AppState.get().${prop}? ` +
                    `The manager has methods like .get(), .update(), .isReady(). ` +
                    `Call .get() first to access state data.`
                );
                warnedProps.add(prop);
            }
            return target[prop];
        }
    });
}

/**
 * Create or get the singleton state manager
 * @param {Object} [dependencies={}] - Dependencies to inject
 * @returns {MiniCycleState} The state manager instance
 */
export function createStateManager(dependencies = {}) {
    if (!AppState) {
        const manager = new MiniCycleState(dependencies);
        AppState = createValidatedAppStateProxy(manager);
    }
    return AppState;
}

/**
 * Reset state manager singleton — used for testing and boot retries.
 * Removes global window listeners, clears subscriber listeners, and
 * nulls the singleton so createStateManager() can create a fresh instance.
 * @returns {void}
 */
export function resetStateManager() {
    if (AppState) {
        AppState.destroy();
    }
    AppState = null;
}

/**
 * Get existing state manager (creates fallback if needed)
 * @returns {MiniCycleState} The state manager instance
 * @deprecated Use createStateManager() with proper dependencies instead
 */
export function getStateManager() {
    if (!AppState) {
        console.warn('⚠️ State manager not initialized with dependencies');
        AppState = new MiniCycleState(); // Fallback with no deps
    }
    return AppState;
}
