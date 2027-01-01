/**
 * Settings UI Manager (DI-Pure)
 * Handles settings menu UI and toggle controls including:
 * - Move arrows toggle
 * - Three-dots menu toggle
 * - Completed tasks dropdown toggle
 * - Debug mode toggle
 * - Reset recurring defaults
 *
 * NO window.* globals - all dependencies must be injected
 * NO legacy fallbacks - strict DI only
 *
 * @module ui/settingsUIManager
 * @see {@link file://docs/working-on-code/DI_PATTERNS.md} - DI patterns
 */

/**
 * @typedef {import('../core/types.js').MiniCycleState} MiniCycleState
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { getDefaultPriorityLevel, getLevelColor } from '../utils/priorityLevel.js';
import { DOM_IDS, DOM_SELECTORS, DOM_CLASSES, DATA_SELECTORS, UI_TIMEOUTS, FONT_SIZE, DEFAULT_PRIORITY_SWATCHES, ROUTINE_OPEN_VIEW, TIME_FORMAT, EVENTS } from '../core/constants.js';
import { getStoredTimeFormat, applyTimeFormat, isTimeFormat } from '../utils/timeFormat.js';
import { getLabel } from '../labels/labelResolver.js';
import { isValidHex, normalizeFontSize } from '../utils/styleValidators.js';
import { loadPanelVisibility } from './panelVisibilityHelpers.js';
import { handleVerticalArrowNav } from '../utils/keyboardNav.js';
import { toggleSectionExpanded, setSectionExpanded, isSectionExpanded, collapseAllSections, usesExclusiveSections, isCollapseAllClick } from '../utils/collapsibleSections.js';
import { isClickOnNotification, restoreFocusAfterClose, installDialogTabWrap } from './modalUtils.js';
import { getRoutine, getActiveRoutineId, getActiveRoutine, getRoutineOpenView } from '../utils/cycleMode.js';
import { getIcon } from '../utils/icons.js';
// The resets plugins offer in Reset Options (Task Timer's Clear Timer History).
import { getPluginResets, getPluginReset } from './pluginResetRegistry.js';
// Where an added plugin's switch is offered; Settings → Plugins draws the SETTINGS ones.
import { PLUGIN_RESULT, PLUGIN_SETTING_PLACES, PLUGIN_SETTING_TYPES } from '../other/pluginCatalog.js';
import { openCountdownDialog, formatLength } from './countdownDialog.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('SettingsUIManager', {
    AppState: required(),
    showNotification: required(),
    safeAddEventListener: required(),
    showConfirmationModal: optional(null),
    hideMainMenu: optional(null),
    setupDarkModeToggle: optional(null),
    setupQuickDarkToggle: optional(null),
    updateMoveArrowsVisibility: optional(null),
    toggleHoverTaskOptions: optional(null),
    refreshTaskListUI: optional(null),
    organizeCompletedTasks: optional(null),
    handleTaskListMovement: optional(null),
    updateCompletedTasksCount: optional(null),
    resetDefaultRecurringSettings: optional(null),
    updateStatsPanel: optional(null),
    enableDebug: optional(null),
    disableDebug: optional(null),
    isDebug: optional(null),
    getModal: optional(null),
    clearAllUndoHistory: optional(null),
    updateHelpWindow: optional(null),
    startGuidedTour: optional(null),
    trackAction: optional(null),
    showSettingsTourNotification: optional(null),
    hasActiveNotifications: optional(null),
    // Accessor for the plugin controller (other/pluginController.js), a later
    // phase: read only when the modal opens, for added plugins' switches.
    pluginController: optional(null)
});

/** @type {{AppState: Object, showNotification: Function, safeAddEventListener: Function, hideMainMenu: Function|null, setupDarkModeToggle: Function|null, setupQuickDarkToggle: Function|null, updateMoveArrowsVisibility: Function|null, toggleHoverTaskOptions: Function|null, refreshTaskListUI: Function|null, organizeCompletedTasks: Function|null, resetDefaultRecurringSettings: Function|null, trackAction: Function|null}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Set dependencies for settings UI manager
 * @param {Object} dependencies - Dependency configuration
 * @param {Object} dependencies.AppState - AppState instance (required)
 * @param {Function} dependencies.showNotification - Notification function (required)
 * @param {Function} dependencies.safeAddEventListener - Event listener helper (required)
 * @param {Function} [dependencies.hideMainMenu] - Menu hide function
 * @param {Function} [dependencies.setupDarkModeToggle] - Dark mode setup
 * @param {Function} [dependencies.updateMoveArrowsVisibility] - Move arrows updater
 * @returns {void}
 */
export function setSettingsUIManagerDependencies(dependencies) {
    di.setDependencies(dependencies);
}

/**
 * The persisted settings, or null before state is ready. Reads AppState
 * directly — the legacy loadMiniCycleData wrapper is gone from this module
 * (STATE_TRUTH_MIGRATION #25); it read AROUND the state manager and could be a
 * debounce window stale.
 * @returns {Object|null}
 */
function currentSettings() {
    const AppState = _deps.AppState();
    return AppState.isReady() ? (AppState.get()?.settings || {}) : null;
}

/**
 * Draw the resets plugins registered (ui/pluginResetRegistry.js) into Reset
 * Options: a button and its description each, styled like the app's own
 * resets. The section is hidden while no plugin offers one.
 */
function renderPluginResets() {
    const container = document.getElementById(DOM_IDS.PLUGIN_RESET_OPTIONS);
    if (!container) return;
    const resets = getPluginResets();
    const parts = [];
    for (const reset of resets) {
        const descId = `plugin-reset-${reset.id.replace(/[^A-Za-z0-9_-]/g, '-')}-desc`;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_DANGER} ${DOM_CLASSES.SETTINGS_BTN}`;
        button.dataset.pluginReset = reset.id;
        button.setAttribute('aria-describedby', descId);
        const icon = document.createElement('span');
        icon.className = DOM_CLASSES.ICON;
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = getIcon(reset.icon);
        button.append(icon, ` ${getLabel(reset.labelKey)}`);
        const desc = document.createElement('p');
        desc.className = `${DOM_CLASSES.SETTINGS_DESC} ${DOM_CLASSES.SETTINGS_BTN_DESC}`;
        desc.id = descId;
        desc.textContent = getLabel(reset.descriptionKey);
        parts.push(button, desc);
    }
    container.replaceChildren(...parts);
    container.hidden = parts.length === 0;
}

/**
 * The added plugins' settings offered in Settings → Plugins
 * (PLUGIN_SETTING_PLACES.SETTINGS): Task Timer's Default Timer Length,
 * Timer Also Starts the Stopwatch, Start the Next Task Automatically. None
 * while no plugin is added.
 * @returns {Array<{plugin: Object, setting: Object}>}
 */
function getSettingsPluginSettings() {
    const controller = _deps.pluginController?.();
    if (!controller) return [];
    const routineId = getActiveRoutineId(_deps.AppState().get());
    const found = [];
    controller.listPlugins(routineId).forEach(plugin => {
        if (!plugin.added) return;
        plugin.settings.forEach(setting => {
            if (setting.place === PLUGIN_SETTING_PLACES.SETTINGS) found.push({ plugin, setting });
        });
    });
    return found;
}

/**
 * Draw the added plugins' settings into Settings → Plugins, from the stored
 * choices, as the app's own switches are drawn (a toggle, its name and the
 * line under it; a length, a button showing it). The whole Plugins section
 * is hidden while there is none. Built with
 * textContent: the names are labels, but nothing here needs HTML.
 */
function renderPluginSettings() {
    const group = document.getElementById(DOM_IDS.SETTINGS_PLUGIN_GROUP);
    const host = document.getElementById(DOM_IDS.SETTINGS_PLUGIN_SETTINGS);
    if (!group || !host) return;
    const rows = [];
    let lastGroup = null;
    getSettingsPluginSettings().forEach(({ plugin, setting }) => {
        // A plugin's settings of one part (Task Timer's Timer, or both parts)
        // under a small heading of that part's name (catalog `groupKey`).
        const group = setting.groupKey ? `${plugin.id}:${setting.groupKey}` : null;
        if (group && group !== lastGroup) rows.push(pluginGroupHeading(setting));
        lastGroup = group;
        rows.push(pluginSettingRow(plugin, setting));
    });
    host.replaceChildren(...rows);
    group.hidden = rows.length === 0;
}

/** The small heading over a plugin's settings of one part: its icon, if any, and name. */
function pluginGroupHeading(setting) {
    const heading = document.createElement('h4');
    heading.className = DOM_CLASSES.SETTINGS_PLUGIN_SUBHEADING;
    if (setting.groupIcon) {
        const icon = document.createElement('span');
        icon.className = DOM_CLASSES.ICON;
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = getIcon(setting.groupIcon);
        heading.appendChild(icon);
    }
    heading.appendChild(document.createTextNode(getLabel(setting.groupKey)));
    return heading;
}

/** One plugin setting's row: a switch, or for a length a button showing it. */
function pluginSettingRow(plugin, setting) {
    const id = `settings-plugin-${plugin.id}-${setting.id}`.replace(/[^A-Za-z0-9_-]/g, '-');
        if (setting.type === PLUGIN_SETTING_TYPES.LENGTH) return pluginLengthRow(plugin, setting, id);
        const row = document.createElement('label');
        row.className = DOM_CLASSES.SETTINGS_OPTION;
        const toggle = document.createElement('span');
        toggle.className = DOM_CLASSES.TOGGLE_SWITCH;
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.name = id;
        input.checked = setting.value === true;
        input.dataset.pluginId = plugin.id;
        input.dataset.pluginSetting = setting.id;
        input.setAttribute('aria-describedby', `${id}-desc`);
        const slider = document.createElement('span');
        slider.className = DOM_CLASSES.TOGGLE_SLIDER;
        toggle.append(input, slider);
        row.append(toggle, settingText(setting, id));
        return row;
}

/** A setting's name and the line under it, stacked (.settings-option-text). */
function settingText(setting, id) {
    const text = document.createElement('span');
    text.className = DOM_CLASSES.SETTINGS_OPTION_TEXT;
    const name = document.createElement('span');
    name.textContent = getLabel(setting.labelKey);
    const desc = document.createElement('span');
    desc.className = DOM_CLASSES.SETTINGS_DESC;
    desc.id = `${id}-desc`;
    desc.textContent = getLabel(setting.descriptionKey);
    text.append(name, desc);
    return text;
}

/**
 * A plugin's length setting (Task Timer's Default Timer Length): in the
 * switch's place, a button that shows the length and opens the Edit timer
 * window (onPluginLengthClick); then its name and line, as a switch has.
 */
function pluginLengthRow(plugin, setting, id) {
    const row = document.createElement('div');
    row.className = `${DOM_CLASSES.SETTINGS_OPTION} ${DOM_CLASSES.SETTINGS_OPTION_LENGTH}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = id;
    button.className = `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.BTN_SM}`;
    button.dataset.pluginId = plugin.id;
    button.dataset.pluginSettingLength = setting.id;
    const time = formatLength(setting.value);
    button.textContent = time;
    button.setAttribute('aria-label', getLabel('settings.pluginLengthAria', { vars: { name: getLabel(setting.labelKey), time } }));
    button.setAttribute('aria-describedby', `${id}-desc`);
    row.append(button, settingText(setting, id));
    return row;
}

/**
 * A length setting's button: the Edit timer window, at its length now. The
 * chosen length is stored (pluginController.setSetting) and the row redrawn;
 * focus goes back to the redrawn button.
 * @param {Event} event
 */
async function onPluginLengthClick(event) {
    const button = event.target instanceof Element ? event.target.closest(DOM_SELECTORS.PLUGIN_SETTING_LENGTH_BUTTON) : null;
    if (!button) return;
    const { pluginId, pluginSettingLength: settingId } = button.dataset;
    const found = getSettingsPluginSettings().find(({ plugin, setting }) => plugin.id === pluginId && setting.id === settingId);
    if (!found) return;
    const { setting } = found;
    const seconds = await openCountdownDialog({ taskText: getLabel(setting.labelKey), seconds: setting.value, hintKey: setting.hintKey || undefined });
    if (seconds === null) return;
    const controller = _deps.pluginController?.();
    const wanted = Math.min(Math.max(seconds, setting.min), setting.max);
    const result = controller ? await controller.setSetting(pluginId, settingId, wanted) : PLUGIN_RESULT.NOT_SAVED;
    if (result !== PLUGIN_RESULT.OK) {
        _deps.showNotification(getLabel('notify.pluginNotSaved'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        return;
    }
    renderPluginSettings();
    document.getElementById(button.id)?.focus({ preventScroll: true });
}

/**
 * Store a plugin switch the user flipped. The plugin hears about it as a
 * state change (pluginController.setSetting). If it could not be stored, the
 * switch goes back and says so.
 * @param {Event} event
 */
async function onPluginSettingChange(event) {
    const input = event.target instanceof Element ? event.target.closest(DOM_SELECTORS.PLUGIN_SETTING_INPUT) : null;
    if (!input) return;
    const wanted = input.checked;
    const controller = _deps.pluginController?.();
    const result = controller
        ? await controller.setSetting(input.dataset.pluginId, input.dataset.pluginSetting, wanted)
        : PLUGIN_RESULT.NOT_SAVED;
    if (result === PLUGIN_RESULT.OK) return;
    input.checked = !wanted;
    _deps.showNotification(getLabel('notify.pluginNotSaved'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
}

/** A plugin's reset: ask with its wording, then let the plugin do it. */
function onPluginResetClick(event) {
    const button = event.target instanceof Element ? event.target.closest(DOM_SELECTORS.PLUGIN_RESET_BUTTON) : null;
    if (!button) return;
    const reset = getPluginReset(button.dataset.pluginReset);
    if (!reset) {
        // The plugin was removed while Settings was open.
        renderPluginResets();
        return;
    }
    const run = async () => {
        let ok = false;
        try {
            ok = (await reset.run()) !== false;
        } catch (error) {
            console.error(`Plugin reset '${reset.id}' failed:`, error);
        }
        _deps.showNotification(getLabel(ok ? reset.doneKey : 'notify.pluginResetFailed'), ok ? 'success' : 'error', UI_TIMEOUTS.NOTIFICATION_SHORT);
    };
    const confirm = _deps.showConfirmationModal;
    if (typeof confirm !== 'function') return;
    confirm({
        title: getLabel(reset.confirmTitleKey),
        icon: reset.icon,
        message: getLabel(reset.confirmMessageKey),
        confirmText: getLabel(reset.confirmTextKey),
        cancelText: getLabel('button.cancel'),
        destructive: true,
        callback: (confirmed) => {
            if (confirmed) run();
        }
    });
}

/**
 * Reset initialized state for testing
 * @private - Only for testing purposes
 */
export function _resetForTesting() {
    _openSettings = null;
    _initialized.settingsMenu = false;
    _initialized.moveArrowsToggle = false;
    _initialized.threeDotsToggle = false;
    _initialized.completedDropdownToggle = false;
    _initialized.helpWindowToggle = false;
    _initialized.quickActionsToggle = false;
    _initialized.debugToggle = false;
    _initialized.resetRecurringDefaults = false;
    _initialized.resetAchievementProgress = false;
    _initialized.clearUndoHistory = false;
    _initialized.retakeGuidedTourButton = false;
    _initialized.reducedMotionToggle = false;
    _initialized.highContrastToggle = false;
    _initialized.fontSizeSelect = false;
    _initialized.routineOpenViewRadios = false;
    _initialized.timeFormatSelect = false;
    _initialized.singleKeyShortcutsToggle = false;
    _initialized.confirmUncheckedCycleToggle = false;
    _initialized.soundEffectsToggle = false;
    _initialized.oneSectionAtATimeToggle = false;
    _initialized.scrollToNewTaskToggle = false;
    _initialized.scrollOnLoadToggle = false;
    _initialized.notificationsToggle = false;
    _initialized.newRoutineBarToggles = false;
}

// ============================================================================
// IDEMPOTENCY GUARDS
// ============================================================================

const _initialized = {
    settingsMenu: false,
    moveArrowsToggle: false,
    threeDotsToggle: false,
    completedDropdownToggle: false,
    helpWindowToggle: false,
    quickActionsToggle: false,
    debugToggle: false,
    resetRecurringDefaults: false,
    resetAchievementProgress: false,
    clearUndoHistory: false,
    retakeGuidedTourButton: false,
    reducedMotionToggle: false,
    highContrastToggle: false,
    fontSizeSelect: false,
    routineOpenViewRadios: false,
    timeFormatSelect: false,
    singleKeyShortcutsToggle: false,
    confirmUncheckedCycleToggle: false,
    soundEffectsToggle: false,
    oneSectionAtATimeToggle: false,
    scrollToNewTaskToggle: false,
    scrollOnLoadToggle: false,
    notificationsToggle: false,
    newRoutineBarToggles: false,
};

/** The open handler setupSettingsMenu() built; null until it has run. */
let _openSettings = null;

/**
 * Open Settings, optionally on one section: expanded (the others closed when
 * sections are exclusive), in view, focus on its header — the Plugins
 * window's Settings button. Its plugin switches are scrolled into view too.
 * @param {Object} [options]
 * @param {string} [options.section] - One of SETTINGS_SECTIONS
 * @returns {boolean} False when the modal could not be opened
 */
export function openSettingsModal({ section } = {}) {
    if (!_openSettings) return false;
    _openSettings();
    if (section) revealSettingsSection(section);
    return true;
}

function revealSettingsSection(name) {
    const target = document.querySelector(DATA_SELECTORS.settingsSectionByName(name));
    if (!target) return;
    setSectionExpanded(target, true, {
        siblings: [...document.querySelectorAll(DOM_SELECTORS.SETTINGS_SECTION_COLLAPSIBLE)],
        headerSelector: DOM_SELECTORS.SETTINGS_SECTION_HEADER,
        exclusive: usesExclusiveSections(_deps.AppState().get()?.settings)
    });
    saveSettingsCollapsedStates();
    const header = target.querySelector(DOM_SELECTORS.SETTINGS_SECTION_HEADER);
    header?.focus({ preventScroll: true, focusVisible: false });
    // Scrolled once the section has opened: while it animates its content is
    // still short, and the plugins' switches would be left below the fold.
    // Once, on the first of transitionend or the fallback (0ms transitions
    // under reduced motion fire no transitionend).
    const plugins = target.querySelector(`#${DOM_IDS.SETTINGS_PLUGIN_GROUP}:not([hidden])`);
    let scrolled = false;
    let fallback = null;
    const reveal = () => {
        if (scrolled) return;
        scrolled = true;
        clearTimeout(fallback);
        target.removeEventListener('transitionend', reveal);
        (plugins || target).scrollIntoView({ block: 'nearest' });
    };
    target.addEventListener('transitionend', reveal);
    fallback = setTimeout(reveal, UI_TIMEOUTS.TRANSITION_FALLBACK);
}

function replaceStoredEventListener(element, event, key, handler, options) {
    if (!element) return;

    if (typeof element[key] === 'function') {
        element.removeEventListener(event, element[key], options);
    }

    element[key] = handler;
    element.addEventListener(event, handler, options);
}

// ============================================================================
// MENU MANAGEMENT
// ============================================================================

/**
 * Setup settings menu open/close functionality
 */
export function setupSettingsMenu() {
    // ✅ Idempotency guard
    if (_initialized.settingsMenu) {
        return;
    }

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const settingsModal = _deps.getModal?.('settings') || document.querySelector(DOM_SELECTORS.SETTINGS_MODAL);
    const openSettingsBtn = document.getElementById(DOM_IDS.OPEN_SETTINGS);
    const closeSettingsBtn = document.getElementById(DOM_IDS.CLOSE_SETTINGS);

    // Only lock setup after the live modal path exists so a later retry can recover.
    if (!settingsModal || !openSettingsBtn || !closeSettingsBtn) {
        console.warn('⚠️ Settings modal elements not found');
        return;
    }

    _initialized.settingsMenu = true;
    const isNativeDialog = typeof settingsModal.showModal === 'function';

    const openSettings = (event) => {
        event?.stopPropagation();
        // Retry any toggle whose setup could not finish earlier.
        //
        // settingsManager.init() calls initAllToggles() exactly ONCE, gated on
        // appInit.waitForCore(). Core-ready is NOT state-ready: on a first run
        // AppState deliberately holds `data = null` until the choice screen
        // persists a routine, so a setup that needs settings bails — and nothing
        // ever called it again. Measured Oct 2026: setupThreeDotsToggle logged
        // "State data required for three dots toggle" during boot and the toggle
        // was dead for the whole session (checkbox flipped, nothing persisted).
        //
        // Opening Settings is the right retry point: the user cannot reach it
        // before state exists, and every setup in initAllToggles() carries its own
        // idempotency guard, so this is a no-op for everything already wired and
        // completes exactly the ones that failed. It is cheap for the same reason
        // loadSettingsCollapsedStates() below already runs per open.
        //
        // Do NOT instead make init() await AppState.isReady() — CLAUDE.md records
        // that measured deadlock (state only becomes ready once something writes,
        // and every writer is a UI manager waiting on that gate).
        //
        // Re-entrant via setupSettingsMenu(), which is already latched by the time
        // this handler can run, so that call returns immediately.
        initAllToggles();
        // Plugins come and go while the app runs: draw their resets and
        // switches afresh.
        renderPluginResets();
        renderPluginSettings();
        // Re-apply section state on every open, not just at setup. In accordion
        // mode the modal must open fully collapsed each time; setting it up once
        // meant the second open still showed whatever was left expanded.
        loadSettingsCollapsedStates();
        // Usage tracked by the delegated listener (actionUsage.js, OPEN_SETTINGS).
        if (isNativeDialog && !settingsModal.open) {
            settingsModal._previousFocus = document.activeElement;
            settingsModal.showModal();
            // Show settings tour prompt after modal is open
            _deps.showSettingsTourNotification?.();
        } else if (!isNativeDialog) {
            settingsModal._previousFocus = document.activeElement;
            settingsModal.style.display = 'flex';
            settingsModal.classList.remove(DOM_CLASSES.HIDDEN);
        }
        _deps.hideMainMenu?.();
    };

    // Focus goes to a VISIBLE control on close: the opener is a menu item the
    // menu has hidden by then (the native path's close event does the work).
    const settingsFallbacks = () => [document.getElementById(DOM_IDS.OPEN_SETTINGS)];
    const closeSettings = () => {
        if (isNativeDialog && settingsModal.open) {
            settingsModal.close();
        } else if (!isNativeDialog) {
            settingsModal.style.display = 'none';
            settingsModal.classList.add(DOM_CLASSES.HIDDEN);
            restoreFocusAfterClose(settingsModal, { fallbacks: settingsFallbacks() });
        }
    };

    if (openSettingsBtn) {
        replaceStoredEventListener(openSettingsBtn, "click", "__miniCycleSettingsOpenClickHandler", openSettings);
    }
    _openSettings = openSettings;

    const pluginSettings = document.getElementById(DOM_IDS.SETTINGS_PLUGIN_SETTINGS);
    if (pluginSettings) {
        safeAddEventListener(pluginSettings, 'change', onPluginSettingChange);
        safeAddEventListener(pluginSettings, 'click', onPluginLengthClick);
    }

    const pluginResets = document.getElementById(DOM_IDS.PLUGIN_RESET_OPTIONS);
    if (pluginResets) safeAddEventListener(pluginResets, 'click', onPluginResetClick);

    if (closeSettingsBtn) {
        replaceStoredEventListener(closeSettingsBtn, "click", "__miniCycleSettingsCloseClickHandler", closeSettings);
    }

    // Click outside to close — clicking ::backdrop fires click on dialog element.
    // Guard: don't close if the click overlaps a notification (top-layer popover
    // fires a separate click on the dialog's ::backdrop at the same coordinates).
    replaceStoredEventListener(settingsModal, "click", "__miniCycleSettingsModalClickHandler", (event) => {
        if (event.target === settingsModal && !isClickOnNotification(event)) {
            closeSettings();
        }
    });

    // Restore focus when dialog closes (including native ESC)
    replaceStoredEventListener(settingsModal, "close", "__miniCycleSettingsModalCloseHandler", () => {
        restoreFocusAfterClose(settingsModal, { fallbacks: settingsFallbacks() });
    });
    installDialogTabWrap(settingsModal);

    // Setup collapsible sections
    setupSettingsCollapsibleSections();

    // Keyboard: Enter toggles, Arrow Up/Down navigates between checkboxes
    settingsModal.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
        replaceStoredEventListener(checkbox, 'keydown', '__miniCycleSettingsCheckboxKeydownHandler', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                checkbox.checked = !checkbox.checked;
                checkbox.dispatchEvent(new Event('change', { bubbles: true }));
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                const visible = [...settingsModal.querySelectorAll('input[type="checkbox"]')]
                    .filter(cb => !cb.disabled && cb.offsetParent !== null);
                const idx = visible.indexOf(checkbox);
                if (idx === -1) return;
                const next = e.key === 'ArrowDown'
                    ? (idx + 1) % visible.length
                    : (idx - 1 + visible.length) % visible.length;
                visible[next].focus();
            }
        });
    });

    // Display version number
    updateVersionDisplay();
}

/**
 * Setup collapsible sections in settings modal
 */
function setupSettingsCollapsibleSections() {
    const sectionHeaders = document.querySelectorAll(DOM_SELECTORS.SETTINGS_SECTION_HEADER);

    // Cache collapsible sections once and reuse in load/save
    const collapsibleSections = document.querySelectorAll(DOM_SELECTORS.SETTINGS_SECTION_COLLAPSIBLE);

    // Every toggle below routes through this. `exclusive` is a getter, not a
    // captured boolean: these handlers are bound once and the setting can change
    // while they are live.
    const opts = {
        siblings: collapsibleSections,
        headerSelector: DOM_SELECTORS.SETTINGS_SECTION_HEADER,
        get exclusive() {
            return usesExclusiveSections(_deps.AppState.get()?.settings);
        }
    };

    // Put the modal into its opening state (all collapsed)
    loadSettingsCollapsedStates(collapsibleSections);

    // Find the settings modal for delegated arrow nav
    const settingsModal = document.querySelector(DOM_SELECTORS.SETTINGS_MODAL);

    // Click the modal's own chrome (not a section) to close everything.
    // Bound to the scroll area rather than the dialog: a click on the dialog
    // element itself is the backdrop, which already closes the modal.
    // Bound to the modal CONTENT, not the scroll area: the title, the tour
    // banner and the footer all sit outside the scroll area, and a click there
    // is just as much "not a section" as a click on the padding below.
    // Not the <dialog> itself — that is the backdrop, which already closes.
    const modalContent = settingsModal?.querySelector(DOM_SELECTORS.SETTINGS_MODAL_CONTENT);
    if (modalContent) {
        replaceStoredEventListener(modalContent, 'click', '__miniCycleSettingsCollapseAllClickHandler', (e) => {
            if (!isCollapseAllClick(e, modalContent, DOM_SELECTORS.SETTINGS_SECTION)) return;
                // Accordion mode only. With it off the user has deliberately
                // opened several sections, and a stray tap on padding would wipe
                // that. This mirrors the carve-out the original light-dismiss
                // convention already had (uiBoot's handleGlobalClickForTaskButtons
                // keeps `selected` while the recurring panel is open): sweep
                // transient decoration, defer to deliberate state.
            if (!usesExclusiveSections(_deps.AppState.get()?.settings)) return;
            collapseAllSections(collapsibleSections, DOM_SELECTORS.SETTINGS_SECTION_HEADER);
            saveSettingsCollapsedStates(collapsibleSections);
        });
    }

    sectionHeaders.forEach(header => {
        replaceStoredEventListener(header, 'click', '__miniCycleSettingsSectionClickHandler', (e) => {
            e.stopPropagation();
            const section = header.closest(DOM_SELECTORS.SETTINGS_SECTION);
            if (section) {
                toggleSectionExpanded(section, opts);
                saveSettingsCollapsedStates(collapsibleSections);
            }
        });

        replaceStoredEventListener(header, 'keydown', '__miniCycleSettingsSectionKeydownHandler', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const section = header.closest(DOM_SELECTORS.SETTINGS_SECTION);
                if (section) {
                    toggleSectionExpanded(section, opts);
                    saveSettingsCollapsedStates(collapsibleSections);
                }
            } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const section = header.closest(DOM_SELECTORS.SETTINGS_SECTION);
                if (!section) return;
                const isCollapsed = !isSectionExpanded(section);
                if (e.key === 'ArrowRight' && isCollapsed) {
                    e.preventDefault();
                    setSectionExpanded(section, true, opts);
                    saveSettingsCollapsedStates(collapsibleSections);
                } else if (e.key === 'ArrowLeft' && !isCollapsed) {
                    e.preventDefault();
                    setSectionExpanded(section, false, opts);
                    saveSettingsCollapsedStates(collapsibleSections);
                }
            } else if (settingsModal && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                handleVerticalArrowNav(e, settingsModal, DOM_SELECTORS.SETTINGS_SECTION_HEADER, {
                    wrap: false, skipHidden: true
                });
            }
        });
    });
}

/**
 * Load collapsed states from AppState
 * @param {NodeList} [sections] - Cached collapsible section elements
 * @returns {void}
 */
function loadSettingsCollapsedStates(sections) {
    const state = _deps.AppState.get();
    const sectionElements = sections || document.querySelectorAll(DOM_SELECTORS.SETTINGS_SECTION_COLLAPSIBLE);

    if (usesExclusiveSections(state?.settings)) {
        // Accordion: open fully collapsed, ignoring the stored map. The map is
        // still written on every toggle, so turning the setting off restores the
        // old behaviour from real data rather than a blank slate.
        collapseAllSections(sectionElements, DOM_SELECTORS.SETTINGS_SECTION_HEADER);
        return;
    }

    const collapsedStates = state?.settings?.settingsCollapsedSections;
    if (!collapsedStates) return;

    sectionElements.forEach(section => {
        const sectionName = section.dataset.section;
        if (sectionName && collapsedStates[sectionName] !== undefined) {
            setSectionExpanded(section, !collapsedStates[sectionName], {
                headerSelector: DOM_SELECTORS.SETTINGS_SECTION_HEADER,
                exclusive: false
            });
        }
    });
}

/**
 * Save collapsed states to AppState
 * @param {NodeList} [sections] - Cached collapsible section elements
 */
function saveSettingsCollapsedStates(sections) {
    const sectionElements = sections || document.querySelectorAll(DOM_SELECTORS.SETTINGS_SECTION_COLLAPSIBLE);
    const collapsedStates = {};

    sectionElements.forEach(section => {
        const sectionName = section.dataset.section;
        if (sectionName) {
            collapsedStates[sectionName] = section.classList.contains(DOM_CLASSES.COLLAPSED);
        }
    });

    _deps.AppState.update(state => {
        if (!state.settings) state.settings = {};
        state.settings.settingsCollapsedSections = collapsedStates;
    }, false, { system: true });
}

/**
 * Update the version display in settings
 * Uses globalThis.APP_VERSION from version.js (single source of truth)
 */
function updateVersionDisplay() {
    const versionDisplay = document.getElementById(DOM_IDS.SETTINGS_VERSION_DISPLAY);
    // Use globalThis.APP_VERSION directly (set by version.js, updated by update-version.sh)
    const version = globalThis.APP_VERSION;
    if (versionDisplay && version) {
        versionDisplay.textContent = `v${version}`;
    }
}

/**
 * Setup dark mode toggle
 */
export function setupDarkModeToggle() {
    _deps.setupDarkModeToggle?.("darkModeToggle", ["darkModeToggle", "darkModeToggleThemes"]);
    _deps.setupQuickDarkToggle?.();
}

/**
 * Setup move arrows toggle
 */
export function setupMoveArrowsToggle() {
    // ✅ Idempotency guard
    if (_initialized.moveArrowsToggle) {
        return;
    }
    _initialized.moveArrowsToggle = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const moveArrowsToggle = document.getElementById(DOM_IDS.TOGGLE_MOVE_ARROWS);
    if (!moveArrowsToggle) return;

    // Load current state
    let moveArrowsEnabled = false;
    const AppState = _deps.AppState();
    if (AppState?.isReady?.()) {
        const currentState = AppState.get();
        moveArrowsEnabled = currentState?.ui?.moveArrowsVisible || false;
    }

    moveArrowsToggle.checked = moveArrowsEnabled;

    moveArrowsToggle._changeHandler = async () => {
        const enabled = moveArrowsToggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.ui) state.ui = {};
                state.ui.moveArrowsVisible = enabled;
            }, true);
        } else {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            moveArrowsToggle.checked = !enabled;
            return;
        }

        _deps.updateMoveArrowsVisibility?.();

        // Sync with customizer modal if open
        const customizerModal = document.getElementById(DOM_IDS.TASK_OPTIONS_CUSTOMIZER_MODAL);
        if (customizerModal) {
            const moveArrowsCheckbox = customizerModal.querySelector('[data-option="moveArrows"]');
            if (moveArrowsCheckbox) {
                moveArrowsCheckbox.checked = enabled;
            }
        }
    };

    safeAddEventListener(moveArrowsToggle, "change", moveArrowsToggle._changeHandler);
}

/**
 * Setup three-dots menu toggle
 */
export function setupThreeDotsToggle() {
    // ✅ Idempotency guard — see the latch placement note below.
    if (_initialized.threeDotsToggle) {
        return;
    }

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const threeDotsToggle = document.getElementById(DOM_IDS.TOGGLE_THREE_DOTS);
    if (!threeDotsToggle) return;

    const settings = currentSettings();
    if (!settings) {
        // Expected on every first run, not a fault: state is not ready until the
        // choice screen persists a routine. Stay unlatched and return quietly —
        // openSettings() re-runs initAllToggles(), and the user cannot reach this
        // toggle before state exists. Logging console.error here made every brand-
        // new user's console show an error for a condition the retry handles.
        return;
    }

    // ⚠️ LATCH HERE, NOT ON ENTRY. Every guard that can abort this function is
    // above this line, so reaching it means the wiring really is about to happen.
    //
    // This used to sit directly under the guard at the top, which turned the
    // TRANSIENT failure above into a PERMANENT one: `core-ready does not mean
    // state-ready`, so on a first run `currentSettings()` is legitimately empty
    // when the settings UI initialises, this returned early, and the already-set
    // flag then short-circuited every later call. The change handler was never
    // attached for the life of the session.
    //
    // Measured Oct 2026: the checkbox flipped to checked:true, showThreeDots
    // stayed false in storage, the body class never applied, zero three-dots
    // buttons were built — with only a console.error (since removed) as a signal. It was
    // found by hand, not by a gate, because a flipped checkbox looks like success.
    //
    // A missing ELEMENT (above) is effectively permanent, so latching past it
    // would be harmless; a missing STATE never is. Latching last covers both and
    // costs only a redundant re-wire attempt.
    _initialized.threeDotsToggle = true;

    const threeDotsEnabled = settings.showThreeDots || false;
    threeDotsToggle.checked = threeDotsEnabled;
    document.body.classList.toggle(DOM_CLASSES.SHOW_THREE_DOTS_ENABLED, threeDotsEnabled);

    threeDotsToggle._changeHandler = async () => {
        const enabled = threeDotsToggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.showThreeDots = enabled;
            }, true);
        } else {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            threeDotsToggle.checked = !enabled;
            return;
        }

        document.body.classList.toggle(DOM_CLASSES.SHOW_THREE_DOTS_ENABLED, enabled);
        _deps.toggleHoverTaskOptions?.(!enabled);
        _deps.refreshTaskListUI?.();

        // Show tip when disabling on touch devices
        if (!enabled && ('ontouchstart' in window)) {
            setTimeout(() => {
                _deps.showNotification(getLabel('notify.threeDotsDisabledTip'), 'info', UI_TIMEOUTS.NOTIFICATION_EXTENDED, { icon: 'lightbulb' });
            }, 300);
        }
    };

    safeAddEventListener(threeDotsToggle, "change", threeDotsToggle._changeHandler);
}

/**
 * Setup completed dropdown toggle
 */
/**
 * Toggle: "Open one menu section at a time".
 *
 * One switch for the main menu, the settings modal and the personalization
 * modal — nobody wants the menu to accordion while settings remembers.
 *
 * ON  — one section open at a time, every surface opens fully collapsed.
 * OFF — the pre-v2.452 behaviour: open as many as you like, and each surface
 *       reopens showing whatever you left open.
 *
 * Takes effect the next time each surface OPENS, deliberately. Applying it live
 * would collapse the Display section out from under the finger that just
 * flipped this toggle.
 *
 * Persistence is unaffected either way: every surface keeps writing its
 * *CollapsedSections map on each toggle, so switching this off restores the old
 * behaviour from real data rather than a blank slate.
 * @returns {void}
 */
export function setupOneSectionAtATimeToggle() {
    if (!_deps.safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const toggle = document.getElementById(DOM_IDS.SETTINGS_TOGGLE_ONE_SECTION);
    if (!toggle) return;

    const AppState = _deps.AppState();
    if (AppState?.isReady?.()) {
        toggle.checked = usesExclusiveSections(AppState.get()?.settings);
    }

    // Wired once: initAllToggles() runs on every Settings open, and a fresh
    // handler per call is never removed (safeAddEventListener drops only the
    // same function), so each open stacked another save. The value above is
    // re-synced every time.
    if (_initialized.oneSectionAtATimeToggle) return;
    _initialized.oneSectionAtATimeToggle = true;

    toggle._changeHandler = async () => {
        const enabled = toggle.checked;
        const AppState = _deps.AppState();
        if (!AppState?.isReady?.()) {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !enabled;
            return;
        }
        await AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.oneMenuSectionAtATime = enabled;
        }, true);
    };

    _deps.safeAddEventListener(toggle, 'change', toggle._changeHandler);
}

export function setupCompletedDropdownToggle() {
    // ✅ Idempotency guard
    if (_initialized.completedDropdownToggle) {
        return;
    }
    _initialized.completedDropdownToggle = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const completedDropdownToggle = document.getElementById(DOM_IDS.TOGGLE_COMPLETED_DROPDOWN);
    if (!completedDropdownToggle) return;

    let completedDropdownEnabled = false;
    const AppState = _deps.AppState();
    if (AppState?.isReady?.()) {
        const currentState = AppState.get();
        completedDropdownEnabled = currentState?.settings?.showCompletedDropdown || false;
    }

    completedDropdownToggle.checked = completedDropdownEnabled;

    completedDropdownToggle._changeHandler = async () => {
        const enabled = completedDropdownToggle.checked;

        const AppState = _deps.AppState();
        if (!AppState?.isReady?.()) {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            completedDropdownToggle.checked = !enabled;
            return;
        }

        // When disabling: move tasks back BEFORE updating state (while isEnabled() still returns true)
        if (!enabled) {
            const completedList = document.getElementById(DOM_IDS.COMPLETED_TASK_LIST);
            if (completedList) {
                const completedTasks = Array.from(completedList.querySelectorAll(DOM_SELECTORS.TASK));
                completedTasks.forEach(task => {
                    _deps.handleTaskListMovement?.(task, false);
                });
            }
        }

        // Update state
        await AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.showCompletedDropdown = enabled;
        }, true);

        // When enabling: organize completed tasks into dropdown
        if (enabled) {
            _deps.organizeCompletedTasks?.();
        }

        _deps.updateCompletedTasksCount?.();
    };

    safeAddEventListener(completedDropdownToggle, "change", completedDropdownToggle._changeHandler);
}

/**
 * Setup help window visibility toggle (syncs with personalization modal toggle)
 */
export function setupHelpWindowToggle() {
    if (_initialized.helpWindowToggle) {
        return;
    }
    _initialized.helpWindowToggle = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) return;

    const toggle = document.getElementById(DOM_IDS.SETTINGS_TOGGLE_HELP_WINDOW);
    if (!toggle) return;

    // Load current state
    const AppState = _deps.AppState();
    if (AppState?.isReady?.()) {
        const currentState = AppState.get();
        loadPanelVisibility(currentState?.settings?.customColors);
    }

    toggle._changeHandler = async () => {
        const visible = toggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                if (!state.settings.customColors) state.settings.customColors = {};
                state.settings.customColors.showHelpWindow = visible;
            }, true);
        } else {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !visible;
            return;
        }

        document.body.classList.toggle(DOM_CLASSES.HIDE_HELP_WINDOW, !visible);

        // Sync personalization modal toggle
        const prefToggle = document.getElementById(DOM_IDS.TOGGLE_HELP_WINDOW);
        if (prefToggle) prefToggle.checked = visible;
    };

    safeAddEventListener(toggle, "change", toggle._changeHandler);
}

/**
 * Setup quick actions visibility toggle (syncs with personalization modal toggle)
 */
export function setupQuickActionsToggle() {
    if (_initialized.quickActionsToggle) {
        return;
    }
    _initialized.quickActionsToggle = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) return;

    const toggle = document.getElementById(DOM_IDS.SETTINGS_TOGGLE_QUICK_ACTIONS);
    if (!toggle) return;

    // Load current state
    const AppState = _deps.AppState();
    if (AppState?.isReady?.()) {
        const currentState = AppState.get();
        loadPanelVisibility(currentState?.settings?.customColors);
    }

    toggle._changeHandler = async () => {
        const visible = toggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                if (!state.settings.customColors) state.settings.customColors = {};
                state.settings.customColors.showQuickActions = visible;
            }, true);
        } else {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !visible;
            return;
        }

        document.body.classList.toggle(DOM_CLASSES.HIDE_QUICK_ACTIONS, !visible);

        // Sync personalization modal toggle
        const prefToggle = document.getElementById(DOM_IDS.TOGGLE_QUICK_ACTIONS);
        if (prefToggle) prefToggle.checked = visible;
    };

    safeAddEventListener(toggle, "change", toggle._changeHandler);
}

/**
 * Setup scroll to new task toggle
 */
export function setupScrollToNewTaskToggle() {
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const scrollToggle = document.getElementById(DOM_IDS.TOGGLE_SCROLL_TO_NEW_TASK);
    if (!scrollToggle) return;

    // Default to true (enabled) if not set
    let scrollEnabled = true;
    const AppState = _deps.AppState();
    if (AppState?.isReady?.()) {
        const currentState = AppState.get();
        // Use nullish coalescing - default to true if undefined
        scrollEnabled = currentState?.settings?.scrollToNewTask ?? true;
    }

    scrollToggle.checked = scrollEnabled;

    // Wired once: initAllToggles() runs on every Settings open, and a fresh
    // handler per call is never removed (safeAddEventListener drops only the
    // same function), so each open stacked another save. The value above is
    // re-synced every time.
    if (_initialized.scrollToNewTaskToggle) return;
    _initialized.scrollToNewTaskToggle = true;

    scrollToggle._changeHandler = async () => {
        const enabled = scrollToggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.scrollToNewTask = enabled;
            }, true);
        } else {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            scrollToggle.checked = !enabled;
            return;
        }
    };

    safeAddEventListener(scrollToggle, "change", scrollToggle._changeHandler);
}

/**
 * The two "Open the Add Task Bar on New Routines" toggles (Dec 2026): one for
 * a routine created in Home View (settings.newRoutineInputBarHome) and one for
 * Focus View (settings.newRoutineInputBarFocus), both on by default.
 * routineManager reads them when it creates a routine. Synced on every open,
 * wired once (as setupScrollToNewTaskToggle).
 * @returns {void}
 */
export function setupNewRoutineBarToggles() {
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) return;
    const toggles = [
        { el: document.getElementById(DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_HOME), key: 'newRoutineInputBarHome', fallback: true },
        { el: document.getElementById(DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_FOCUS), key: 'newRoutineInputBarFocus', fallback: true }
    ].filter((t) => t.el);
    if (toggles.length === 0) return;

    const AppState = _deps.AppState();
    const settings = AppState?.isReady?.() ? (AppState.get()?.settings || {}) : {};
    toggles.forEach(({ el, key, fallback }) => {
        el.checked = typeof settings[key] === 'boolean' ? settings[key] : fallback;
    });

    if (_initialized.newRoutineBarToggles) return;
    _initialized.newRoutineBarToggles = true;

    toggles.forEach(({ el, key }) => {
        el._changeHandler = async () => {
            const enabled = el.checked;
            const appState = _deps.AppState();
            if (!appState?.isReady?.()) {
                _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
                el.checked = !enabled;
                return;
            }
            await appState.update((state) => {
                if (!state.settings) state.settings = {};
                state.settings[key] = enabled;
            }, true);
        };
        safeAddEventListener(el, 'change', el._changeHandler);
    });
}

/**
 * Setup scroll on load toggle
 */
export function setupScrollOnLoadToggle() {
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const scrollToggle = document.getElementById(DOM_IDS.TOGGLE_SCROLL_ON_LOAD);
    if (!scrollToggle) return;

    // Default to false (disabled for performance)
    let scrollEnabled = false;
    const AppState = _deps.AppState();
    if (AppState?.isReady?.()) {
        const currentState = AppState.get();
        scrollEnabled = currentState?.settings?.scrollOnLoad || false;
    }

    scrollToggle.checked = scrollEnabled;

    // Wired once: initAllToggles() runs on every Settings open, and a fresh
    // handler per call is never removed (safeAddEventListener drops only the
    // same function), so each open stacked another save. The value above is
    // re-synced every time.
    if (_initialized.scrollOnLoadToggle) return;
    _initialized.scrollOnLoadToggle = true;

    scrollToggle._changeHandler = async () => {
        const enabled = scrollToggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.scrollOnLoad = enabled;
            }, true);
        } else {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            scrollToggle.checked = !enabled;
            return;
        }
    };

    safeAddEventListener(scrollToggle, "change", scrollToggle._changeHandler);
}

/**
 * Settings → Behavior → "Single-Key Shortcuts" (`settings.singleKeyShortcuts`,
 * off unless turned on). uiBoot.handleAppShortcut reads the stored value on
 * every key, so nothing else needs telling. The value is re-synced on EVERY
 * call (initAllToggles runs on each Settings open); the handler is wired once
 * — a fresh handler per call would not be removed by safeAddEventListener,
 * which can only drop the same function.
 */
export function setupSingleKeyShortcutsToggle() {
    const toggle = document.getElementById(DOM_IDS.TOGGLE_SINGLE_KEY_SHORTCUTS);
    if (!toggle) return;

    const AppState = _deps.AppState();
    toggle.checked = AppState?.isReady?.() ? AppState.get()?.settings?.singleKeyShortcuts === true : false;

    if (_initialized.singleKeyShortcutsToggle) return;
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.singleKeyShortcutsToggle = true;

    toggle._changeHandler = async () => {
        const enabled = toggle.checked;
        const AppState = _deps.AppState();
        if (!AppState?.isReady?.()) {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !enabled;
            return;
        }
        await AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.singleKeyShortcuts = enabled;
        }, true);
    };

    safeAddEventListener(toggle, "change", toggle._changeHandler);
}

/**
 * Settings → Behavior → "Ask before completing with unchecked tasks"
 * (`settings.confirmUncheckedCycle`: on for new users since Nov 2026; data from before that has no value and reads as off).
 * handleCompleteAllTasksImpl reads the stored value on every press. Re-synced on
 * every call, wired once: same shape as setupSingleKeyShortcutsToggle above.
 */
export function setupConfirmUncheckedCycleToggle() {
    const toggle = document.getElementById(DOM_IDS.TOGGLE_CONFIRM_UNCHECKED_CYCLE);
    if (!toggle) return;

    const AppState = _deps.AppState();
    toggle.checked = AppState?.isReady?.() ? AppState.get()?.settings?.confirmUncheckedCycle === true : false;

    if (_initialized.confirmUncheckedCycleToggle) return;
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.confirmUncheckedCycleToggle = true;

    toggle._changeHandler = async () => {
        const enabled = toggle.checked;
        const AppState = _deps.AppState();
        if (!AppState?.isReady?.()) {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !enabled;
            return;
        }
        await AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.confirmUncheckedCycle = enabled;
        }, true);
    };

    safeAddEventListener(toggle, "change", toggle._changeHandler);
}

/**
 * Settings → Behavior → "Sound effects" (`settings.soundEffects`: on for new
 * users since Nov 2026; data from before that has no value and reads as off).
 * features/soundEffects reads the stored value on every sound. Re-synced on
 * every call, wired once: same shape as setupConfirmUncheckedCycleToggle above.
 */
export function setupSoundEffectsToggle() {
    const toggle = document.getElementById(DOM_IDS.TOGGLE_SOUND_EFFECTS);
    if (!toggle) return;

    const AppState = _deps.AppState();
    toggle.checked = AppState?.isReady?.() ? AppState.get()?.settings?.soundEffects === true : false;

    if (_initialized.soundEffectsToggle) return;
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.soundEffectsToggle = true;

    toggle._changeHandler = async () => {
        const enabled = toggle.checked;
        const AppState = _deps.AppState();
        if (!AppState?.isReady?.()) {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !enabled;
            return;
        }
        await AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.soundEffects = enabled;
        }, true);
        // Quick Actions shows the state on its 'sound-effects' action.
        document.dispatchEvent(new CustomEvent(EVENTS.SOUND_EFFECTS_CHANGED, { detail: { enabled } }));
    };

    safeAddEventListener(toggle, "change", toggle._changeHandler);
}

/**
 * Setup debug mode toggle
 */
export function setupDebugModeToggle() {
    // ✅ Idempotency guard
    if (_initialized.debugToggle) {
        return;
    }
    _initialized.debugToggle = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const debugModeToggle = document.getElementById(DOM_IDS.TOGGLE_DEBUG_MODE);
    if (!debugModeToggle) return;

    const debugEnabled = _deps.isDebug?.() ?? false;
    debugModeToggle.checked = debugEnabled;

    // App Diagnostics (Validate Schema, Run All Tests, data repair…) is a
    // developer tool, so it is only offered while Debug Mode is on (Nov 2026:
    // a review called out developer tools shown to everyday users).
    const diagnosticsBtn = document.getElementById(DOM_IDS.OPEN_TESTING_MODAL);
    // Its description goes with it (the one its aria-describedby names).
    const diagnosticsDesc = diagnosticsBtn ? document.getElementById(diagnosticsBtn.getAttribute('aria-describedby') || '') : null;
    const syncDiagnosticsButton = (on) => {
        if (diagnosticsBtn) diagnosticsBtn.hidden = !on;
        if (diagnosticsDesc) diagnosticsDesc.hidden = !on;
    };
    syncDiagnosticsButton(debugEnabled);

    debugModeToggle._changeHandler = () => {
        const enabled = debugModeToggle.checked;
        syncDiagnosticsButton(enabled);

        if (enabled) {
            _deps.enableDebug?.();
            _deps.showNotification(getLabel('notify.debugEnabled'), 'success', UI_TIMEOUTS.NOTIFICATION_LONG);
        } else {
            _deps.disableDebug?.();
            _deps.showNotification(getLabel('notify.debugDisabled'), 'info', UI_TIMEOUTS.NOTIFICATION_LONG);
        }
    };

    safeAddEventListener(debugModeToggle, "change", debugModeToggle._changeHandler);
}

/**
 * Setup reset recurring defaults button
 */
export function setupResetRecurringButton() {
    // ✅ Idempotency guard
    if (_initialized.resetRecurringDefaults) {
        return;
    }
    _initialized.resetRecurringDefaults = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const resetRecurringBtn = document.getElementById(DOM_IDS.RESET_RECURRING_DEFAULT);
    if (!resetRecurringBtn) return;

    resetRecurringBtn._clickHandler = async () => {

        const defaultSettings = {
            frequency: "daily",
            indefinitely: true,
            time: null
        };

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.defaultRecurringSettings = defaultSettings;
            }, true);
            _deps.showNotification(getLabel('notify.recurringDefaultReset'), "success");
        } else {
            console.error('AppState not ready - settings not saved');
            _deps.showNotification(getLabel('notify.resetDefaultsFailed'), "error");
        }
    };

    safeAddEventListener(resetRecurringBtn, "click", resetRecurringBtn._clickHandler);
}

/**
 * Setup Reset Achievement Progress button
 * Resets global achievement progress (cycles, cleared tasks, milestones)
 * but keeps individual routine stats intact
 */
export function setupResetAchievementProgressButton() {
    // ✅ Idempotency guard
    if (_initialized.resetAchievementProgress) {
        return;
    }
    _initialized.resetAchievementProgress = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const resetBtn = document.getElementById(DOM_IDS.RESET_ACHIEVEMENT_PROGRESS);
    if (!resetBtn) return;

    resetBtn._clickHandler = async () => {
        const showConfirmationModal = _deps.showConfirmationModal;

        // Use confirmation modal if available, otherwise use browser confirm
        const doReset = async () => {

            const AppState = _deps.AppState();
            if (AppState?.isReady?.()) {
                await AppState.update(state => {
                    // Reset global achievement tracking
                    if (state.userProgress) {
                        state.userProgress.cyclesCompleted = 0;
                        state.userProgress.totalTasksCompleted = 0;
                        // Reset milestone unlocks
                        if (state.userProgress.rewardMilestones) {
                            state.userProgress.rewardMilestones = [];
                        }
                    }

                    // Reset unlocked achievements (re-lock all badges)
                    if (state.achievements) {
                        state.achievements.unlocked = [];
                        state.achievements.seen = {};
                    }
                }, true);

                // Refresh stats panel to reflect changes
                _deps.updateStatsPanel?.();

                _deps.showNotification(getLabel('notify.achievementReset'), "success");
            } else {
                console.error('AppState not ready - achievement reset failed');
                _deps.showNotification(getLabel('notify.achievementResetFailed'), "error");
            }
        };

        if (showConfirmationModal) {
            showConfirmationModal({
                title: getLabel('modal.resetAchievementsTitle'),
                icon: 'trophy',
                message: getLabel('modal.resetAchievementsMessage'),
                confirmText: getLabel('modal.resetAchievementsConfirm'),
                cancelText: getLabel('button.cancel'),
                // Irreversible: userProgress and achievements are not in the
                // undo snapshot (undoRedoManager captures per-cycle data plus
                // settings.taskViewLayout; its only userProgress touch is a
                // delta adjustment on cycle-completion undo, with nothing to
                // restore from). Without this flag Enter anywhere confirms —
                // see notifications.js, which arms that handler only when
                // `destructive` is false. Delete All Tasks is RECOVERABLE and
                // still flagged; these two were the inversion.
                destructive: true,
                callback: async (confirmed) => {
                    if (confirmed) {
                        await doReset();
                    } else {
                        _deps.showNotification(getLabel('notify.achievementResetCancelled'), "info", UI_TIMEOUTS.NOTIFICATION_SHORT);
                    }
                }
            });
        } else {
            // Fallback to browser confirm
            const confirmed = confirm(getLabel('modal.resetAchievementsMessage'));
            if (confirmed) {
                await doReset();
            }
        }
    };

    safeAddEventListener(resetBtn, "click", resetBtn._clickHandler);
}

/**
 * Setup Clear Undo History button
 * Clears in-memory stacks, localStorage cache, and IndexedDB undo data for all routines
 */
export function setupClearUndoHistoryButton() {
    if (_initialized.clearUndoHistory) {
        return;
    }
    _initialized.clearUndoHistory = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const btn = document.getElementById(DOM_IDS.CLEAR_UNDO_HISTORY);
    if (!btn) return;

    btn._clickHandler = async () => {
        const showConfirmationModal = _deps.showConfirmationModal;

        const doClear = async () => {
            await _deps.clearAllUndoHistory?.();
            // (No undoSizeBytes zeroing anymore — the field lost its only
            // reader in drift-review C-09 and is no longer written anywhere.)
            _deps.updateHelpWindow?.();
            _deps.showNotification(getLabel('notify.undoHistoryCleared'), 'success');
        };

        if (showConfirmationModal) {
            showConfirmationModal({
                title: getLabel('modal.clearUndoHistoryTitle'),
                icon: 'history',
                message: getLabel('modal.clearUndoHistoryMessage'),
                confirmText: getLabel('modal.clearUndoHistoryConfirm'),
                cancelText: getLabel('button.cancel'),
                // Irreversible by construction — this wipes the in-memory
                // stacks, the localStorage cache, and the IndexedDB undo data
                // for ALL routines, destroying the very mechanism that would
                // reverse it. Must not be one stray Enter away.
                destructive: true,
                callback: async (confirmed) => {
                    if (confirmed) await doClear();
                }
            });
        } else {
            if (confirm(getLabel('modal.clearUndoHistoryMessage'))) await doClear();
        }
    };

    safeAddEventListener(btn, 'click', btn._clickHandler);
}

/**
 * Wire the "Retake Guided Tour" button in settings to reset all tour progress
 * and restart onboarding.
 * @returns {void}
 */
export function setupRetakeGuidedTourButton() {
    if (_initialized.retakeGuidedTourButton) {
        return;
    }
    _initialized.retakeGuidedTourButton = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const btn = document.getElementById(DOM_IDS.RETAKE_GUIDED_TOUR);
    if (!btn) return;

    btn._clickHandler = async () => {
        const appState = _deps.AppState();
        if (!appState?.isReady?.()) {
            _deps.showNotification(getLabel('notify.appStateNotReady'), 'error');
            return;
        }

        // One button, both ways: it reads "Disable Tour Prompts" while they are
        // on (guidedTourManager relabels it). Shared with the main menu's button
        // — see guidedTourManager.enableTourPrompts(), which derives the key
        // list from TOUR_DEFINITIONS so the two call sites cannot drift apart.
        const wasOn = appState.get()?.settings?.tourPromptsEnabled === true;
        await _deps.enableTourPrompts?.(!wasOn);

        document.getElementById(DOM_IDS.CLOSE_SETTINGS)?.click();

        if (wasOn) {
            _deps.showNotification(getLabel('tour.promptsDisabled'), 'info', UI_TIMEOUTS.NOTIFICATION_MEDIUM);
            return;
        }

        // Ask user if they want to start the tour instead of launching immediately
        _deps.showNotification(
            getLabel('tour.promptsEnabled'),
            'info',
            null,
            {
                actionButton: {
                    label: getLabel('tour.startTourAction'),
                    onClick: () => _deps.startGuidedTour?.()
                }
            }
        );
    };

    safeAddEventListener(btn, 'click', btn._clickHandler);
}

/**
 * Sync current settings to storage
 */
export async function syncCurrentSettingsToStorage() {

    const AppState = _deps.AppState();
    if (!AppState?.isReady?.()) {
        console.error('State data required for syncCurrentSettingsToStorage');
        return;
    }

    const activeCycle = getActiveRoutineId(AppState.get());
    const toggleAutoReset = document.getElementById(DOM_IDS.TOGGLE_AUTO_RESET);
    const deleteCheckedTasks = document.getElementById(DOM_IDS.DELETE_CHECKED_TASKS);

    if (!activeCycle || !getActiveRoutine(AppState.get())) {
        console.warn('No active cycle found for settings sync');
        return;
    }

    if (!toggleAutoReset || !deleteCheckedTasks) {
        console.warn('Settings toggles not found');
        return;
    }

    // A resync run on every menu open, not a user action: the toggles' own
    // change handlers save the user's choices. Nothing to write when they
    // already agree, and never an undo step — after a reload that step cleared
    // Redo every time the menu opened (Dec 2026 review).
    const routine = getActiveRoutine(AppState.get());
    if (routine.autoReset === toggleAutoReset.checked && routine.deleteCheckedTasks === deleteCheckedTasks.checked) return;
    await AppState.update(state => {
        const cycle = getRoutine(state, activeCycle);
        if (cycle) {
            cycle.autoReset = toggleAutoReset.checked;
            cycle.deleteCheckedTasks = deleteCheckedTasks.checked;
        }
    }, true, { system: true });
}

/**
 * Font size label map for notification messages
 */
const FONT_SIZE_LABELS = {
    '14': 'settings.fontSizeSmall',
    '16': 'settings.fontSizeDefault',
    '18': 'settings.fontSizeLarge',
    '20': 'settings.fontSizeExtraLarge',
};

/**
 * Setup reduced motion toggle
 * Manual override for CSS animations/transitions.
 * Stacks with OS prefers-reduced-motion preference.
 */
export function setupReducedMotionToggle() {
    // ✅ Idempotency guard
    if (_initialized.reducedMotionToggle) {
        return;
    }
    _initialized.reducedMotionToggle = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const toggle = document.getElementById(DOM_IDS.TOGGLE_REDUCED_MOTION);
    if (!toggle) return;

    const settings = currentSettings() || {};
    const enabled = settings.reducedMotion || false;
    toggle.checked = enabled;
    document.body.classList.toggle(DOM_CLASSES.REDUCED_MOTION, enabled);
    document.documentElement.classList.toggle(DOM_CLASSES.REDUCED_MOTION, enabled);

    toggle._changeHandler = async () => {
        const enabled = toggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.reducedMotion = enabled;
            }, true);
        } else {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !enabled;
            return;
        }

        document.body.classList.toggle(DOM_CLASSES.REDUCED_MOTION, enabled);
        document.documentElement.classList.toggle(DOM_CLASSES.REDUCED_MOTION, enabled);

        _deps.showNotification(
            enabled ? getLabel('notify.reducedMotionEnabled') : getLabel('notify.reducedMotionDisabled'),
            'info',
            UI_TIMEOUTS.NOTIFICATION_SHORT
        );
    };

    safeAddEventListener(toggle, "change", toggle._changeHandler);
}

/**
 * Setup high contrast mode toggle
 * Adds body.high-contrast class for enhanced visual contrast.
 */
export function setupHighContrastToggle() {
    // ✅ Idempotency guard
    if (_initialized.highContrastToggle) {
        return;
    }
    _initialized.highContrastToggle = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const toggle = document.getElementById(DOM_IDS.TOGGLE_HIGH_CONTRAST);
    if (!toggle) return;

    const settings = currentSettings() || {};
    const enabled = settings.highContrast || false;
    toggle.checked = enabled;
    document.body.classList.toggle(DOM_CLASSES.HIGH_CONTRAST, enabled);

    toggle._changeHandler = async () => {
        const enabled = toggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.highContrast = enabled;
            }, true);
        } else {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !enabled;
            return;
        }

        document.body.classList.toggle(DOM_CLASSES.HIGH_CONTRAST, enabled);

        _deps.showNotification(
            enabled ? getLabel('notify.highContrastEnabled') : getLabel('notify.highContrastDisabled'),
            'info',
            UI_TIMEOUTS.NOTIFICATION_SHORT
        );
    };

    safeAddEventListener(toggle, "change", toggle._changeHandler);
}

/**
 * Setup font size select control
 * Sets --font-size-base CSS custom property on :root.
 */
export function setupFontSizeSelect() {
    // ✅ Idempotency guard
    if (_initialized.fontSizeSelect) {
        return;
    }
    _initialized.fontSizeSelect = true;

    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }

    const select = document.getElementById(DOM_IDS.FONT_SIZE_SELECT);
    if (!select) return;

    const settings = currentSettings() || {};
    const savedSize = settings.fontSize || String(FONT_SIZE.DEFAULT_PX);
    select.value = savedSize;
    // Validate before it reaches setProperty — settings.fontSize is a plain
    // string in state, and this reads it back rather than reading the <select>.
    // Only a non-default size gets an inline override (see routineLoader).
    const size = normalizeFontSize(savedSize);
    if (size !== null && size !== FONT_SIZE.DEFAULT_PX) {
        document.documentElement.style.setProperty('--font-size-base', `${size}px`);
    }

    select._changeHandler = async () => {
        const size = select.value;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.fontSize = size;
            }, true);
        } else {
            console.error('AppState not ready - setting not saved');
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            select.value = String(FONT_SIZE.DEFAULT_PX);
            return;
        }

        // Selecting "16" (Default) must hand control back to the stylesheet, not
        // pin an inline 16px — otherwise the max-width:480px media query (17px on
        // phones) can never apply once the user has touched this control.
        if (size !== String(FONT_SIZE.DEFAULT_PX)) {
            document.documentElement.style.setProperty('--font-size-base', `${size}px`);
        } else {
            document.documentElement.style.removeProperty('--font-size-base');
        }

        const labelKey = FONT_SIZE_LABELS[size] || 'settings.fontSizeDefault';
        _deps.showNotification(
            getLabel('notify.fontSizeChanged', { vars: { size: getLabel(labelKey) } }),
            'info',
            UI_TIMEOUTS.NOTIFICATION_SHORT
        );
    };

    safeAddEventListener(select, "change", select._changeHandler);
}

/**
 * Initialize all settings UI components
 */
/**
 * "When you open routines, show: List / Browse". Wired once; its value is
 * re-read on EVERY call, and initAllToggles() runs on every Settings open, so
 * the control never shows a stale choice — a brand-new user's value is only
 * written when their first routine is created, after boot ran this, and a
 * restore or import can change it too. The routine button, Quick Action and
 * Focus View menu follow the stored value on their own (routineSwitcher
 * watches it), so this only writes it.
 */
export function setupRoutineOpenViewRadios() {
    const radios = Array.from(document.querySelectorAll(DOM_SELECTORS.ROUTINE_OPEN_VIEW_RADIO));
    if (radios.length === 0) return;
    const check = (view) => radios.forEach(radio => { radio.checked = radio.value === view; });
    if (currentSettings()) check(getRoutineOpenView(_deps.AppState().get()));

    if (_initialized.routineOpenViewRadios) return;
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.routineOpenViewRadios = true;

    const changeHandler = async (event) => {
        if (!event.target.checked) return;
        const view = event.target.value === ROUTINE_OPEN_VIEW.BROWSE ? ROUTINE_OPEN_VIEW.BROWSE : ROUTINE_OPEN_VIEW.LIST;
        const AppState = _deps.AppState();
        if (!AppState?.isReady?.()) {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            check(ROUTINE_OPEN_VIEW.LIST);
            return;
        }
        await AppState.update(state => {
            if (!state.settings) state.settings = {};
            state.settings.routineOpenView = view;
        }, true);
    };

    radios.forEach(radio => {
        radio._changeHandler = changeHandler;
        safeAddEventListener(radio, 'change', changeHandler);
    });
}

/** AppState subscription key: the applied Time Format follows the stored one. */
const TIME_FORMAT_SUBSCRIBER_KEY = 'settingsUIManager.timeFormat';

/** The AppState that followStoredTimeFormat is subscribed to, so it is added once per AppState. */
let _timeFormatFollows = null;

/**
 * A stored Time Format that changed under the page — a restore, an import,
 * another tab's save — is applied here too, and the task list's times redrawn.
 * One function for the life of the module, so subscribing again is harmless.
 * @param {Object} newState
 */
function followStoredTimeFormat(newState) {
    if (applyTimeFormat(getStoredTimeFormat(newState))) _deps.refreshTaskListUI?.();
}

/**
 * Display → Time Format: a dropdown showing the current choice, like Font
 * Size (Dec 2026; three radio cards until the owner asked for this). The
 * choice is applied to <html> (utils/timeFormat.js), which every shown time
 * and time box reads; the head's pre-paint reader applies it before the first
 * render. Wired once, the stored value re-read on every call (initAllToggles
 * runs on each Settings open), so it never shows a stale choice.
 */
export function setupTimeFormatSelect() {
    const select = document.getElementById(DOM_IDS.TIME_FORMAT_SELECT);
    const state = currentSettings() ? _deps.AppState().get() : null;
    if (state) applyTimeFormat(getStoredTimeFormat(state));
    if (select && state) select.value = getStoredTimeFormat(state);

    if (_initialized.timeFormatSelect || !select) return;
    const safeAddEventListener = _deps.safeAddEventListener;
    if (!safeAddEventListener) {
        console.error('SettingsUIManager: safeAddEventListener dependency not injected');
        return;
    }
    _initialized.timeFormatSelect = true;
    // subscribe() appends, and a test reset can bring this back here: once per
    // AppState. (Until Jan 2027 this unsubscribed first to be safe, and
    // unsubscribe() warns about a key it has never seen: one warning on every
    // boot, which Chrome lists on the extension's Errors page.)
    const watched = _deps.AppState();
    if (_timeFormatFollows !== watched) {
        watched.subscribe(TIME_FORMAT_SUBSCRIBER_KEY, followStoredTimeFormat);
        _timeFormatFollows = watched;
    }

    select._changeHandler = async () => {
        const format = isTimeFormat(select.value) ? select.value : TIME_FORMAT.AUTO;
        const AppState = _deps.AppState();
        if (!AppState.isReady()) {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            select.value = TIME_FORMAT.AUTO;
            return;
        }
        await AppState.update(next => {
            if (!next.settings) next.settings = {};
            // Absent means Automatic: a user who goes back to it stores nothing.
            if (format === TIME_FORMAT.AUTO) delete next.settings.timeFormat;
            else next.settings.timeFormat = format;
        }, true);
        if (applyTimeFormat(format)) _deps.refreshTaskListUI?.();
    };
    safeAddEventListener(select, 'change', select._changeHandler);
}

/**
 * Setup notifications toggle
 * When disabled, showNotification() silently skips all notifications.
 */
export function setupNotificationsToggle() {
    if (_initialized.notificationsToggle) return;
    _initialized.notificationsToggle = true;

    const toggle = document.getElementById(DOM_IDS.TOGGLE_NOTIFICATIONS);
    if (!toggle) return;

    const settings = currentSettings() || {};
    // Default true — notifications on unless user has explicitly disabled
    const enabled = settings.notificationsEnabled ?? true;
    toggle.checked = enabled;

    toggle._changeHandler = async () => {
        const enabled = toggle.checked;

        const AppState = _deps.AppState();
        if (AppState?.isReady?.()) {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.notificationsEnabled = enabled;
            }, true);
        } else {
            _deps.showNotification(getLabel('notify.settingSaveFailed'), 'error');
            toggle.checked = !enabled;
            return;
        }

        // Always show this one confirmation regardless of new state
        _deps.showNotification(
            enabled ? getLabel('notify.notificationsEnabled') : getLabel('notify.notificationsDisabled'),
            'info',
            UI_TIMEOUTS.NOTIFICATION_SHORT
        );
    };

    _deps.safeAddEventListener(toggle, 'change', toggle._changeHandler);
}

/**
 * Apply the saved global priority colour on startup: sets --priority-color on
 * :root, the CSS fallback for a flagged task that carries no per-task colour var.
 *
 * Per-task colours are deliberately NOT applied here. The renderers (taskDOM,
 * taskDOMPatch) paint every flagged task from its priority LEVEL under the
 * active theme (vocabThemeManager.getTaskPriorityColor); a startup pass writing
 * the raw stored hex over that would undo the theme mapping for the whole list.
 */
export function applyPriorityColor() {
    const settings = currentSettings();
    if (!settings) return;

    // The default is a LEVEL (settings.defaultPriority); paint it as the active
    // theme's swatch, or the shared default before the theme manager is wired.
    const swatches = _deps.vocabThemeManager?.getPrioritySwatches?.() || DEFAULT_PRIORITY_SWATCHES;
    const globalColor = getLevelColor(getDefaultPriorityLevel(settings), swatches);
    if (isValidHex(globalColor)) {
        document.documentElement.style.setProperty('--priority-color', globalColor);
    }
}

/**
 * Initialize all settings toggles, buttons, and selects by calling each
 * individual setup function. Idempotent (each sub-setup has its own guard).
 * @returns {void}
 */
export function initAllToggles() {
    setupSettingsMenu();
    setupDarkModeToggle();
    setupMoveArrowsToggle();
    setupThreeDotsToggle();
    setupCompletedDropdownToggle();
    setupHelpWindowToggle();
    setupQuickActionsToggle();
    setupOneSectionAtATimeToggle();
    setupScrollToNewTaskToggle();
    setupScrollOnLoadToggle();
    setupNewRoutineBarToggles();
    setupDebugModeToggle();
    setupResetRecurringButton();
    setupResetAchievementProgressButton();
    setupClearUndoHistoryButton();
    setupRetakeGuidedTourButton();
    setupReducedMotionToggle();
    setupHighContrastToggle();
    setupFontSizeSelect();
    setupRoutineOpenViewRadios();
    setupTimeFormatSelect();
    setupSingleKeyShortcutsToggle();
    setupConfirmUncheckedCycleToggle();
    setupSoundEffectsToggle();
    setupNotificationsToggle();
    applyPriorityColor();
}
