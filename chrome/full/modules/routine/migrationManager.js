/**
 * 🔄 miniCycle Migration Manager (DI-Pure)
 *
 * Owns the boot entry every user passes through (initAppWithAutoMigration) and the
 * fresh-install data shape (createInitialSchemaData).
 *
 * The pre-2.5 migration that used to live here — legacy-key detection, the
 * transform, its backups, rollback, "legacy fallback mode" and the task-repair pass
 * over miniCycleStorage — was retired Sep 2026. Pre-2.5 predates the public launch
 * at minicycle.app, so no public user ever had that data, and the Schema 2.6
 * migration goes 2.5 → 2.6 only (docs/archive/SCHEMA_2_6_PLAN.md, "Migration
 * seam"). Legacy keys (miniCycleStorage, lastUsedMiniCycle, miniCycleReminders) are
 * neither read nor deleted: a pre-launch browser that still has them keeps them.
 *
 * CRITICAL: Call setMigrationManagerDependencies() before using any functions!
 *
 * Dependencies: storage, now, initialSetup, onInitialSetupComplete
 *
 * @module modules/routine/migrationManager
 */

import { createDIModule, optional } from '../core/diBase.js';
import { SCHEMA, ROUTINE_OPEN_VIEW, ROUTINE_BROWSER_LAYOUT, BREAKPOINTS, STORAGE_KEYS } from '../core/constants.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('MigrationManager', {
    storage: optional(null),
    initialSetup: optional(null),
    onInitialSetupComplete: optional(null),
    now: optional(null)
});

// Late-binding deps via Proxy (standard: _deps with underscore prefix)
/** @type {{storage: Storage|null, initialSetup: Function|null, onInitialSetupComplete: Function|null, now: Function|null}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Configure migration manager dependencies
 * MUST be called before using any migration functions
 *
 * @param {Object} overrides - Dependency overrides
 * @param {Object} overrides.storage - localStorage reference
 * @param {Function} overrides.initialSetup - App initialization function
 * @param {Function} [overrides.onInitialSetupComplete] - Called after initialSetup resolves
 * @param {Function} overrides.now - Time function (for testing)
 */
export function setMigrationManagerDependencies(overrides = {}) {
    di.setDependencies(overrides);
}

/**
 * Ensure dependency is available (fail-fast)
 *
 * @param {string} name - Dependency name
 * @param {*} value - Dependency value to check
 * @throws {Error} If dependency is missing
 */
function assertInjected(name, value) {
    const isValid = name === 'storage' ? !!value : typeof value === 'function';

    if (!isValid) {
        throw new Error(
            `migrationManager: missing required dependency '${name}'. ` +
            `Call setMigrationManagerDependencies() first.`
        );
    }
}

// ==========================================
// 🆕 FRESH-INSTALL DOCUMENT (SCHEMA.CURRENT)
// ==========================================

/**
 * Create the initial state document for a fresh install (SCHEMA.CURRENT)
 * Used for first-time users or fresh start
 *
 * Only into EMPTY storage. Every caller means "there is no data yet", and the
 * ones that replace bad data remove it first. A document already there belongs
 * to someone — another tab's routine, saved a moment ago — and writing the
 * empty shape over it erased it (Dec 2026: a factory reset with the app open in
 * four tabs; each tab's redraw wrote this over the routine the user had just
 * created). Same outcome for the caller either way: a document is in storage.
 *
 * @public
 * @returns {boolean} true when it wrote the document, false when one was there
 */
export function createInitialSchemaData() {
    assertInjected('storage', _deps.storage);
    assertInjected('now', _deps.now);

    if (_deps.storage.getItem(STORAGE_KEYS.DATA)) {
        console.warn('⚠️ createInitialSchemaData: storage already holds a document — left as it is');
        return false;
    }

    // Mirrors isTouchCapable() in deviceDetection.js — deliberately NOT
    // isTouchDevice(). That one returns false as soon as a fine pointer
    // exists, so a touchscreen laptop was treated as mouse-only and started
    // with no three-dots menu. In laptop mode the CSS hover rule still
    // reveals options, but folded into tablet mode there is no trackpad to
    // hover with and the only remaining path is a 500ms long-press nothing
    // advertises. `any-pointer: coarse` is true whenever a touch pointer is
    // available, primary or not, which is the question that matters here.
    const threeDotsAtStart = (window.matchMedia?.('(any-pointer: coarse)')?.matches ?? false)
        || ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;

    const initialData = {
        schemaVersion: SCHEMA.CURRENT,
        metadata: {
            createdAt: _deps.now(),
            lastModified: _deps.now(),
            migratedFrom: null,
            migrationDate: null,
            totalRoutinesCreated: 0,
            totalCyclesCompleted: 0,
            schemaVersion: SCHEMA.CURRENT
        },
        settings: {
            theme: 'default',
            darkMode: false,
            alwaysShowRecurring: false,
            autoSave: true,
            showThreeDots: threeDotsAtStart,
            // How three dots started, kept so Default in Customize Task Buttons
            // returns to it on any device this document is restored to — not to
            // whatever the device it is on now would pick (the user's call, Dec 2026).
            threeDotsAtStart,
            // Opening routines shows Browse Routines (one at a time, swipe
            // through) when touch is the PRIMARY input — `pointer`, not
            // `any-pointer`: a touchscreen laptop is still driven by its
            // trackpad, and the list suits that. Decided once, here, and saved,
            // so it never changes under the user; Settings → "When you open
            // routines, show" changes it. Data from before Browse has no value
            // and keeps the list (routineSwitcher._routineOpenView).
            routineOpenView: (window.matchMedia?.('(pointer: coarse)')?.matches ?? false) ? ROUTINE_OPEN_VIEW.BROWSE : ROUTINE_OPEN_VIEW.LIST,
            // …and on a PHONE, in the Grid layout. Cards shine where the screen
            // shows the neighbours peeking at the sides; at phone width they are
            // parked off-screen, so Cards is one routine at a time while Grid
            // shows them all (Nov 2026). Touch-first AND phone-width: a tablet
            // keeps Cards. Same "decided once" rule as above; existing data has
            // no value and keeps Cards (cycleMode.getRoutineBrowserLayout).
            ...((window.matchMedia?.(`(pointer: coarse) and (max-width: ${BREAKPOINTS.BROWSE_PHONE_MAX}px)`)?.matches ?? false)
                ? { routineBrowserLayout: ROUTINE_BROWSER_LAYOUT.GRID } : {}),
            onboardingCompleted: false,
            guidedTourStep: null,
            statsTourStep: null,
            prefsTourStep: null,
            taskOptionsTourStep: null,
            remindersTourStep: null,
            menuTourStep: null,
            settingsTourStep: null,
            routineSwitcherTourStep: null,
            routineBrowserTourStep: null,
            recurringListTourStep: null,
            recurringSettingsTourStep: null,
            historyTourStep: null,
            clearedTasksTourStep: null,
            achievementsTourStep: null,
            dismissedEducationalTips: {},
            defaultRecurringSettings: {
                frequency: "daily",
                indefinitely: true,
                time: null
            },
            unlockedThemes: [],
            unlockedFeatures: [],
            notificationPosition: { x: 0, y: 0 },
            notificationPositionModified: false,
            reducedMotion: false,
            highContrast: false,
            fontSize: '16',
            // New users start with Manual Cycle's Complete Cycle asking first
            // when tasks are still unchecked (the user's call, Nov 2026). Only
            // fresh data gets it: existing data has no value, which still reads
            // as off, so nobody's current setting changes.
            confirmUncheckedCycle: true,
            // Sound effects on for new users (the user's call, Nov 2026): a
            // short sound when a cycle resets and when To-Do clears. Existing
            // data has no value, which reads as off — nobody starts hearing
            // sounds they never chose.
            soundEffects: true
        },
        data: {
            routine: {} // Empty - user will create their first routine
        },
        appState: {
            activeRoutineId: null, // No active routine yet
            overdueTaskStates: {} // ✅ Add this for overdue task tracking
        },
        userProgress: {
            cyclesCompleted: 0,
            rewardMilestones: []
        },
        customReminders: {
            enabled: false,
            indefinite: false,
            dueDatesReminders: false,
            repeatCount: 0,
            frequencyValue: 30,
            frequencyUnit: "minutes"
        }
    };

    _deps.storage.setItem(STORAGE_KEYS.DATA, JSON.stringify(initialData));
    return true;
}

// ==========================================
// 🚀 APP INITIALIZATION
// ==========================================

/**
 * Boot entry: run the app's initial setup, then mark the app ready.
 *
 * Every boot passes through here (orchestrator, Phase 3). The name is kept from the
 * pre-2.5 migration era because this is where the Schema 2.6 migration will hang.
 * Today it migrates nothing — see the module header for why the pre-2.5 migration
 * was retired and what happens to leftover legacy keys (nothing).
 *
 * @returns {Promise<void>}
 * @public
 */
export async function initAppWithAutoMigration() {
    assertInjected('initialSetup', _deps.initialSetup);

    await _deps.initialSetup();
    _deps.onInitialSetupComplete?.();
}
