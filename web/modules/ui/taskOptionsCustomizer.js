/**
 * @module taskOptionsCustomizer
 * @pattern Simple Instance 🎯
 * @description Manages customization of task option button visibility per cycle
 *
 * Allows users to customize which task option buttons appear for each cycle.
 * Settings are stored per-cycle in taskOptionButtons property.
 *
 * Features:
 * - Per-cycle button visibility customization
 * - Modal UI for selecting visible buttons
 * - Instant UI updates when settings change
 * - Persistent settings in AppState
 * - Sensible defaults for new cycles
 */

import { createDIModule, optional } from '../core/diBase.js';
import { UI_TIMEOUTS, DOM_IDS, DOM_SELECTORS, DOM_CLASSES, BREAKPOINTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { getIcon } from '../utils/icons.js';
import { isClickOnNotification } from './modalUtils.js';
import { isTouchCapable } from '../utils/deviceDetection.js';
import { getActiveRoutine, getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import { PLUGIN_RESULT } from '../other/pluginCatalog.js';
// Add / Remove / Show / Hide and the introduction, shared with the Plugins
// window (pluginsWindow.js) so the two always do the same thing.
import { applyPluginAction, openPluginIntro, closePluginIntro } from './pluginActions.js';
// Whether a plugin has an introduction (registered by its running code), for
// its "How it works" button. closeModal() closes an open one.
import { getPluginIntro } from './pluginIntroRegistry.js';
// A plugin's buttons that are chosen per routine (Task Timer's Stopwatch and Timer).
import { getTaskOptionChoices, isTaskOptionChosen } from '../task/taskOptionRegistry.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================
// NOTE: No appContext fallback - all dependencies must come through DI
// This avoids versioned/unversioned module instance mismatch issues

const di = createDIModule('TaskOptionsCustomizer', {
    // The shared close route for the main menu (menuManager.hideMainMenu): it
    // also clears body.main-menu-open, which the menu's blurred backdrop keys on.
    hideMainMenu: optional(null),
    AppState: optional(null),
    showNotification: optional(null),
    renderTaskList: optional(null),
    updateMoveArrowsVisibility: optional(null),
    startReminders: optional(null),
    stopReminders: optional(null),
    modeManager: optional(null),
    appInit: optional(null),
    DEFAULT_TASK_OPTION_BUTTONS: optional(null),
    safeAddEventListener: optional(null),
    getModal: optional(null),
    showTaskOptionsTourNotification: optional(null),
    // Accessor for the plugin controller (other/pluginController.js): lists the
    // plugins this build offers and applies the user's choices. Without it the
    // modal simply has no plugins section.
    pluginController: optional(null)
});

/**
 * Set dependencies for TaskOptionsCustomizer (call before creating instance)
 * @param {Object} dependencies - { AppState, showNotification, renderTaskList, etc. }
 */
export function setTaskOptionsCustomizerDependencies(dependencies) {
    di.setDependencies(dependencies);
}

// Inline fallback for DEFAULT_TASK_OPTION_BUTTONS (used if not injected)
const FALLBACK_TASK_OPTION_BUTTONS = {
    customize: true,
    moveArrows: false,
    highPriority: true,
    rename: true,
    delete: true,
    recurring: false,
    dueDate: false,
    reminders: false,
    deleteWhenComplete: false
};

// SVG icons for the customizer modal (same as taskButtons.js)
const CUSTOMIZER_ICONS = {
    'flag': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 448 512" fill="currentColor"><path d="M64 32C64 14.3 49.7 0 32 0S0 14.3 0 32L0 64 0 368 0 480c0 17.7 14.3 32 32 32s32-14.3 32-32l0-128 64.3-16.1c41.1-10.3 84.6-5.5 122.5 13.4c44.2 22.1 95.5 24.8 141.7 7.4l34.7-13c12.5-4.7 20.8-16.6 20.8-30l0-247.7c0-23-24.2-38-44.8-27.7l-9.6 4.8c-46.3 23.2-100.8 23.2-147.1 0c-35.1-17.6-75.4-22-113.5-12.5L64 48l0-16z"/></svg>',
    'edit': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 512 512" fill="currentColor"><path d="M471.6 21.7c-21.9-21.9-57.3-21.9-79.2 0L362.3 51.7l97.9 97.9 30.1-30.1c21.9-21.9 21.9-57.3 0-79.2L471.6 21.7zm-299.2 220c-6.1 6.1-10.8 13.6-13.5 21.9l-29.6 88.8c-2.9 8.6-.6 18.1 5.8 24.6s15.9 8.7 24.6 5.8l88.8-29.6c8.2-2.7 15.7-7.4 21.9-13.5L437.7 172.3 339.7 74.3 172.4 241.7zM96 64C43 64 0 107 0 160V416c0 53 43 96 96 96H352c53 0 96-43 96-96V320c0-17.7-14.3-32-32-32s-32 14.3-32 32v96c0 17.7-14.3 32-32 32H96c-17.7 0-32-14.3-32-32V160c0-17.7 14.3-32 32-32h96c17.7 0 32-14.3 32-32s-14.3-32-32-32H96z"/></svg>',
    'trash': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 448 512" fill="currentColor"><path d="M135.2 17.7L128 32H32C14.3 32 0 46.3 0 64S14.3 96 32 96H416c17.7 0 32-14.3 32-32s-14.3-32-32-32H320l-7.2-14.3C307.4 6.8 296.3 0 284.2 0H163.8c-12.1 0-23.2 6.8-28.6 17.7zM416 128H32L53.2 467c1.6 25.3 22.6 45 47.9 45H346.9c25.3 0 46.3-19.7 47.9-45L416 128z"/></svg>',
    'repeat': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 512 512" fill="currentColor"><path d="M0 224c0 17.7 14.3 32 32 32s32-14.3 32-32c0-53 43-96 96-96H320v32c0 12.9 7.8 24.6 19.8 29.6s25.7 2.2 34.9-6.9l64-64c12.5-12.5 12.5-32.8 0-45.3l-64-64c-9.2-9.2-22.9-11.9-34.9-6.9S320 19.1 320 32V64H160C71.6 64 0 135.6 0 224zm512 64c0-17.7-14.3-32-32-32s-32 14.3-32 32c0 53-43 96-96 96H192V352c0-12.9-7.8-24.6-19.8-29.6s-25.7-2.2-34.9 6.9l-64 64c-12.5 12.5-12.5 32.8 0 45.3l64 64c9.2 9.2 22.9 11.9 34.9 6.9s19.8-16.6 19.8-29.6V448H352c88.4 0 160-71.6 160-160z"/></svg>',
    'calendar-alt': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 448 512" fill="currentColor"><path d="M152 24c0-13.3-10.7-24-24-24s-24 10.7-24 24V64H64C28.7 64 0 92.7 0 128v16 48V448c0 35.3 28.7 64 64 64H384c35.3 0 64-28.7 64-64V192 144 128c0-35.3-28.7-64-64-64H344V24c0-13.3-10.7-24-24-24s-24 10.7-24 24V64H152V24zM48 192H400V448c0 8.8-7.2 16-16 16H64c-8.8 0-16-7.2-16-16V192z"/></svg>',
    'bell': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 448 512" fill="currentColor"><path d="M224 0c-17.7 0-32 14.3-32 32V51.2C119 66 64 130.6 64 208v18.8c0 47-17.3 92.4-48.5 127.6l-7.4 8.3c-8.4 9.4-10.4 22.9-5.3 34.4S19.4 416 32 416H416c12.6 0 24-7.4 29.2-18.9s3.1-25-5.3-34.4l-7.4-8.3C401.3 319.2 384 273.9 384 226.8V208c0-77.4-55-142-128-156.8V32c0-17.7-14.3-32-32-32zm45.3 493.3c12-12 18.7-28.3 18.7-45.3H224 160c0 17 6.7 33.3 18.7 45.3s28.3 18.7 45.3 18.7s33.3-6.7 45.3-18.7z"/></svg>'
};

// Button configuration with label keys, icons, and scope
// Labels and descriptions are resolved via getLabel() at render time
const BUTTON_CONFIG = [
    {
        key: 'customize',
        labelKey: 'taskOptions.customizeLabel',
        icon: '+/-',
        disabled: true,
        scope: 'global',
        descriptionKey: 'taskOptions.customizeDescription'
    },
    {
        key: 'moveArrows',
        labelKey: 'taskOptions.moveArrowsLabel',
        icon: '▲▼',
        scope: 'global',
        descriptionKey: 'taskOptions.moveArrowsDescription'
    },
    {
        key: 'threeDots',
        labelKey: 'taskOptions.threeDotsLabel',
        icon: '⋮',
        scope: 'global',
        descriptionKey: 'taskOptions.threeDotsDescription'
    },
    {
        key: 'highPriority',
        labelKey: 'taskOptions.highPriority',
        icon: CUSTOMIZER_ICONS['flag'],
        scope: 'cycle',
        category: 'core',
        descriptionKey: 'taskOptions.highPriorityDescription'
    },
    {
        key: 'rename',
        labelKey: 'taskOptions.renameTask',
        icon: CUSTOMIZER_ICONS['edit'],
        scope: 'cycle',
        category: 'core',
        descriptionKey: 'taskOptions.renameDescription'
    },
    {
        key: 'delete',
        labelKey: 'taskOptions.deleteTask',
        icon: CUSTOMIZER_ICONS['trash'],
        scope: 'cycle',
        category: 'core',
        descriptionKey: 'taskOptions.deleteDescription'
    },
    {
        key: 'recurring',
        labelKey: 'taskOptions.recurringTask',
        icon: CUSTOMIZER_ICONS['repeat'],
        scope: 'cycle',
        category: 'scheduling',
        descriptionKey: 'taskOptions.recurringDescription'
    },
    {
        key: 'dueDate',
        labelKey: 'taskOptions.setDueDate',
        icon: CUSTOMIZER_ICONS['calendar-alt'],
        scope: 'cycle',
        category: 'scheduling',
        descriptionKey: 'taskOptions.dueDateDescription'
    },
    {
        key: 'reminders',
        labelKey: 'taskOptions.taskReminders',
        icon: CUSTOMIZER_ICONS['bell'],
        scope: 'cycle',
        category: 'scheduling',
        descriptionKey: 'taskOptions.remindersDescription'
    },
    {
        key: 'deleteWhenComplete',
        labelKey: 'taskOptions.clearOnReset',
        icon: getIcon('broom-color'),
        scope: 'cycle',
        category: 'cleanup',
        descriptionKey: 'taskOptions.clearOnResetDescription'
    }
];

/**
 * Manages the task options customizer modal, allowing users to toggle
 * which action buttons appear on each task item.
 */
export class TaskOptionsCustomizer {
    constructor() {
        this._refreshTimeout = null;
        this._refreshDebounceMs = 150;
        this._modalRemoveTimerId = null;

    }

    /**
     * Schedule a debounced refresh of task buttons
     * Prevents multiple rapid renders when toggling checkboxes quickly
     */
    scheduleRefresh() {
        if (this._refreshTimeout) {
            clearTimeout(this._refreshTimeout);
        }
        this._refreshTimeout = setTimeout(() => {
            this._refreshTimeout = null;
            this.refreshAllTaskButtons();
        }, this._refreshDebounceMs);
    }

    get deps() {
        const resolved = di.resolve();
        return {
            ...resolved,
            DEFAULT_TASK_OPTION_BUTTONS: resolved.DEFAULT_TASK_OPTION_BUTTONS || FALLBACK_TASK_OPTION_BUTTONS
        };
    }

    /**
     * Setup event listeners for opening customizer from settings
     */
    setupEventListeners() {
        // ✅ Idempotency guard to prevent duplicate listeners
        if (this._eventListenersInitialized) {
            return;
        }
        this._eventListenersInitialized = true;

        // Use safeAddEventListener (prefer injected, fallback inline)
        const safeAdd = this.deps.safeAddEventListener;

        // Wait for DOM to be ready, then attach listener
        const attachListener = () => {
            const openButton = document.getElementById(DOM_IDS.OPEN_TASK_OPTIONS_CUSTOMIZER);
            if (openButton) {
                openButton._clickHandler = () => {
                    const state = this.deps.AppState?.get();
                    const currentCycleId = getActiveRoutineId(state);

                    if (currentCycleId) {
                        // Close the settings modal first
                        const settingsModal = this.deps.getModal?.('settings') || document.querySelector(DOM_SELECTORS.SETTINGS_MODAL);
                        if (settingsModal?.open) {
                            settingsModal.close();
                        }

                        // Then open the customization modal
                        this.showCustomizationModal(currentCycleId);
                    } else {
                        this.deps.showNotification?.(getLabel('notify.selectCycleFirst'), 'warning');
                    }
                };
                safeAdd(openButton, 'click', openButton._clickHandler);
            } else {
                console.warn('⚠️ open-task-options-customizer button not found');
            }

            // Also attach listener for menu button (quick access from main menu)
            const menuButton = document.getElementById(DOM_IDS.MENU_TASK_OPTIONS);
            if (menuButton) {
                menuButton._clickHandler = () => {
                    const state = this.deps.AppState?.get();
                    const currentCycleId = getActiveRoutineId(state);

                    if (currentCycleId) {
                        // Close the menu first — through its own close route. Stripping
                        // the menu's class here left body.main-menu-open behind, and the
                        // menu backdrop (a fixed, blurred, dimmed layer keyed on that
                        // class) stayed over the whole page after the customizer closed;
                        // only the hamburger button, lifted above it, stayed crisp
                        // (reported Oct 2026 on 2.605).
                        if (this.deps.hideMainMenu) {
                            this.deps.hideMainMenu();
                        } else {
                            const menuContainer = document.querySelector(DOM_SELECTORS.MENU_CONTAINER);
                            if (menuContainer) {
                                menuContainer.classList.remove(DOM_CLASSES.VISIBLE);
                            }
                            document.body.classList.remove(DOM_CLASSES.MAIN_MENU_OPEN);
                        }

                        // Then open the customization modal
                        this.showCustomizationModal(currentCycleId);
                    } else {
                        this.deps.showNotification?.(getLabel('notify.selectRoutineFirst'), 'warning');
                    }
                };
                safeAdd(menuButton, 'click', menuButton._clickHandler);
            }

            // ✅ Check if we need to re-open customizer after page reload
            this.checkAndReopenAfterReload();
        };

        // Try immediately, and also on DOMContentLoaded
        if (document.readyState === 'loading') {
            document._taskCustomizerDOMContentLoaded = attachListener;
            safeAdd(document, 'DOMContentLoaded', document._taskCustomizerDOMContentLoaded);
        } else {
            attachListener();
        }
    }

    /**
     * Check if customizer should re-open after page reload
     * Called after page loads to restore customizer modal if user was customizing before reload
     */
    async checkAndReopenAfterReload() {
        const shouldReopen = sessionStorage.getItem('reopenTaskCustomizer');
        if (shouldReopen === 'true') {
            // Clear the flag
            sessionStorage.removeItem('reopenTaskCustomizer');

            // Wait a bit for everything to be ready
            await new Promise(resolve => setTimeout(resolve, UI_TIMEOUTS.MODAL_ANIMATION));

            // Get current cycle and re-open modal
            const state = this.deps.AppState?.get();
            const currentCycleId = getActiveRoutineId(state);

            if (currentCycleId) {
                this.showCustomizationModal(currentCycleId);
            }
        }
    }

    /**
     * Show customization modal for a specific cycle
     * @param {string} cycleId - The cycle ID to customize
     */
    async showCustomizationModal(cycleId) {
        // DI-pure: use injected appInit
        const appInitModule = this.deps.appInit;
        if (appInitModule?.waitForCore) {
            await appInitModule.waitForCore();
        }

        if (!this.deps.AppState?.isReady?.()) {
            console.error('❌ AppState not ready');
            return;
        }

        const state = this.deps.AppState.get();
        const cycle = getRoutine(state, cycleId);

        if (!cycle) {
            console.error(`❌ Cycle not found: ${cycleId}`);
            return;
        }

        const currentOptions = cycle.taskOptionButtons || { ...this.deps.DEFAULT_TASK_OPTION_BUTTONS };

        // ✅ Sync move arrows with global setting
        // Move arrows should always reflect the global state.ui.moveArrowsVisible setting
        const globalMoveArrowsEnabled = state.ui?.moveArrowsVisible || false;
        currentOptions.moveArrows = globalMoveArrowsEnabled;

        // ✅ Sync three dots with global setting
        // Three dots should always reflect the global state.settings.showThreeDots setting
        const globalThreeDotsEnabled = state.settings?.showThreeDots || false;
        currentOptions.threeDots = globalThreeDotsEnabled;

        // Create and show modal
        this.createModal(cycleId, cycle.title, currentOptions);
    }

    /**
     * Create the customization modal
     * @param {string} cycleId - The cycle ID
     * @param {string} cycleTitle - The cycle title for display
     * @param {Object} currentOptions - Current button visibility settings
     */
    createModal(cycleId, cycleTitle, currentOptions) {
        // Remove any existing modal
        const existing = document.getElementById(DOM_IDS.TASK_OPTIONS_CUSTOMIZER_MODAL);
        if (existing) existing.remove();

        // Create modal HTML
        const modal = document.createElement('dialog');
        modal.id = DOM_IDS.TASK_OPTIONS_CUSTOMIZER_MODAL;

        // Fix #39: Escape cycleTitle to prevent XSS
        const escapeHtml = (str) => {
            if (typeof str !== 'string') return '';
            return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/\//g, '&#x2F;');
        };

        modal.setAttribute('aria-labelledby', 'task-options-customizer-title');

        modal.innerHTML = `
            <div class="modal-content task-options-modal has-corner-logo">
                <div class="modal-header">
                    <div class="modal-header-text">
                        <h2 id="task-options-customizer-title"><span class="icon" aria-hidden="true">${getIcon('plus-minus')}</span> ${getLabel('taskOptions.title')}</h2>
                        <!-- SECURITY: escapeHtml(cycleTitle) is load-bearing — cycleTitle is a
                             user-controlled routine title and this getLabel result lands in raw
                             modal.innerHTML (getLabel does NOT escape vars). Do not remove the
                             escapeHtml() wrapper (notifications-review audit, Aug 2026). -->
                        <p class="modal-subtitle">${getLabel('taskOptions.subtitle', { vars: { name: escapeHtml(cycleTitle) } })}</p>
                    </div>
                </div>

                <div class="modal-body">
                    <div class="task-options-container">
                        <div class="task-options-list-column">
                            <div class="task-options-list">
                                ${this.buildOptionsList(currentOptions)}
                                <div id="${DOM_IDS.TASK_OPTIONS_PLUGINS}">${this.buildPluginsSection(cycleId)}</div>
                            </div>
                            <p class="modal-footer-note">${getLabel('taskOptions.changesApply')}</p>
                        </div>
                        <div class="task-option-preview">
                            <div class="preview-header">
                                <span class="preview-icon icon" aria-hidden="true">${getIcon('info-circle')}</span>
                                <h3>${getLabel('taskOptions.optionDetails')}</h3>
                            </div>
                            <div id="${DOM_IDS.OPTION_PREVIEW_CONTENT}" class="preview-content">
                                <p class="preview-placeholder"><span class="desktop-text">${getLabel('taskOptions.previewHover')}</span><span class="mobile-text">${getLabel('taskOptions.previewTap')}</span> ${getLabel('taskOptions.previewInstruction')}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="modal-footer">
                    <div class="modal-footer-row">
                        <button id="${DOM_IDS.RESET_TASK_OPTIONS_BTN}">
                            <span class="icon" aria-hidden="true">${getIcon('redo')}</span> ${getLabel('taskOptions.resetDefault')}
                        </button>
                    </div>
                    <button id="${DOM_IDS.CLOSE_TASK_OPTIONS_BTN}" class="close-bar close-button-fullwidth">
                        ${getLabel('button.close')}
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Attach event listeners
        this.attachModalListeners(modal, cycleId);
        this.attachPluginListeners(modal, cycleId);

        // Show modal using native dialog API
        modal._previousFocus = document.activeElement;
        modal.showModal();

        // Sync preview height to match the options list (desktop only —
        // on mobile the preview is a compact single-line bar below the list)
        requestAnimationFrame(() => {
            if (window.innerWidth <= BREAKPOINTS.MOBILE_MAX) return;
            const list = modal.querySelector(DOM_SELECTORS.TASK_OPTIONS_LIST);
            const preview = modal.querySelector(DOM_SELECTORS.TASK_OPTION_PREVIEW);
            if (list && preview) {
                preview.style.height = `${list.offsetHeight}px`;
                preview.style.overflowY = 'auto';
            }
        });
        // Focus first interactive element
        const firstFocusable = modal.querySelector('input:not([disabled]), button');
        if (firstFocusable) setTimeout(() => firstFocusable.focus({ focusVisible: false }), UI_TIMEOUTS.FOCUS_DELAY);

        // Show tour prompt after modal is open
        this.deps.showTaskOptionsTourNotification?.();
    }

    /**
     * Build the options list HTML with sections for global and per-cycle options
     * @param {Object} currentOptions - Current button visibility settings
     * @returns {string} HTML for options list
     */
    buildOptionsList(currentOptions) {
        const globalOptions = BUTTON_CONFIG.filter(opt => opt.scope === 'global');
        const coreOptions = BUTTON_CONFIG.filter(opt => opt.scope === 'cycle' && opt.category === 'core');
        const schedulingOptions = BUTTON_CONFIG.filter(opt => opt.scope === 'cycle' && opt.category === 'scheduling');
        const cleanupOptions = BUTTON_CONFIG.filter(opt => opt.scope === 'cycle' && opt.category === 'cleanup');

        const defaultButtons = this.deps.DEFAULT_TASK_OPTION_BUTTONS;
        const escapeAttr = (str) => String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        const buildOption = (option) => {
            const isChecked = currentOptions[option.key] ?? defaultButtons[option.key];
            const isDisabled = option.disabled || false;
            let label = getLabel(option.labelKey);
            let description = getLabel(option.descriptionKey);

            // Mode-aware labels for deleteWhenComplete
            if (option.key === 'deleteWhenComplete') {
                const state = this.deps.AppState?.get?.();
                const activeCycle = getActiveRoutine(state);
                if (activeCycle?.deleteCheckedTasks === true) {
                    label = getLabel('taskOptions.markedForClearing');
                    description = getLabel('taskOptions.markedForClearingDescription');
                }
            }

            // Store the icon index instead of HTML to avoid escaping issues
            const iconIndex = BUTTON_CONFIG.findIndex(cfg => cfg.key === option.key);

            return `
                <div class="task-option-item ${isDisabled ? 'disabled' : ''}"
                     data-option-key="${option.key}"
                     data-option-index="${iconIndex}"
                     data-option-label="${escapeAttr(label)}"
                     data-option-description="${escapeAttr(description)}">
                    <div class="option-checkbox-container">
                        <input
                            type="checkbox"
                            id="option-${option.key}"
                            name="option-${option.key}"
                            data-option="${option.key}"
                            ${isChecked ? 'checked' : ''}
                            ${isDisabled ? 'disabled' : ''}
                            class="option-checkbox"
                            aria-labelledby="option-${option.key}-label"
                            aria-describedby="option-${option.key}-description"
                        >
                        <span class="custom-checkbox"></span>
                    </div>
                    <div class="option-compact-content">
                        <span class="option-icon">${option.icon}</span>
                        <span class="option-label" id="option-${option.key}-label">${label}</span>
                        ${isDisabled ? `<span class="always-visible-badge">${getLabel('taskOptions.alwaysBadge')}</span>` : ''}
                        <span id="option-${option.key}-description" class="sr-only">${description}</span>
                    </div>
                </div>
            `;
        };

        return `
            <div class="options-section">
                <div class="section-header">
                    <h3><span class="icon" aria-hidden="true">${getIcon('list')}</span> ${getLabel('taskOptions.coreActions')}</h3>
                </div>
                <div class="section-options">
                    ${coreOptions.map(buildOption).join('')}
                </div>
            </div>
            <div class="options-section">
                <div class="section-header">
                    <h3><span class="icon" aria-hidden="true">${getIcon('calendar-alt')}</span> ${getLabel('taskOptions.scheduling')}</h3>
                </div>
                <div class="section-options">
                    ${schedulingOptions.map(buildOption).join('')}
                </div>
            </div>
            <div class="options-section">
                <div class="section-header">
                    <h3><span class="icon" aria-hidden="true">${getIcon('eraser')}</span> ${getLabel('taskOptions.cleanup')}</h3>
                </div>
                <div class="section-options">
                    ${cleanupOptions.map(buildOption).join('')}
                </div>
            </div>
            <div class="options-section">
                <div class="section-header">
                    <h3><span class="icon" aria-hidden="true">${getIcon('sliders-h')}</span> ${getLabel('taskOptions.global')}</h3>
                </div>
                <div class="section-options">
                    ${globalOptions.map(buildOption).join('')}
                </div>
            </div>
        `;
    }

    /**
     * Attach event listeners to modal elements
     * @param {HTMLElement} modal - The modal element
     * @param {string} cycleId - The cycle ID
     */
    attachModalListeners(modal, cycleId) {
        const closeBtn = modal.querySelector(`#${DOM_IDS.CLOSE_TASK_OPTIONS_BTN}`);
        const resetBtn = modal.querySelector(`#${DOM_IDS.RESET_TASK_OPTIONS_BTN}`);
        // Built-in options only: `[data-option]` / `[data-option-key]` leave out the
        // plugin rows, which are saved through the plugin controller and wired
        // in attachPluginListeners(). Swept up here, a plugin checkbox would be
        // written into the routine's taskOptionButtons.
        const checkboxes = modal.querySelectorAll('input[type="checkbox"][data-option]');
        const optionItems = modal.querySelectorAll(`${DOM_SELECTORS.TASK_OPTION_ITEM}[data-option-key]`);
        const clearSelection = () => {
            modal.querySelectorAll(DOM_SELECTORS.TASK_OPTION_ITEM_SELECTED)
                .forEach(i => i.classList.remove(DOM_CLASSES.SELECTED));
        };
        const previewContent = modal.querySelector(`#${DOM_IDS.OPTION_PREVIEW_CONTENT}`);

        // Use safeAddEventListener (prefer injected, fallback inline)
        const safeAdd = this.deps.safeAddEventListener;

        // ✅ Real-time saving: Save immediately when any checkbox changes
        checkboxes.forEach(checkbox => {
            checkbox._changeHandler = () => {
                this.saveCustomization(cycleId, checkboxes, checkbox);
            };
            safeAdd(checkbox, 'change', checkbox._changeHandler);

            // Keyboard: Enter toggles, Arrow Up/Down navigates between options
            checkbox._keydownHandler = (e) => this.handleOptionCheckboxKeydown(e, checkbox, modal);
            safeAdd(checkbox, 'keydown', checkbox._keydownHandler);
        });

        // ✅ Preview panel: Update on hover/tap
        // Debounce hidePreview to prevent flicker when moving between adjacent items.
        // Touch guard suppresses simulated mouse events after a tap to avoid double-fire.
        let hidePreviewTimer = null;
        let recentTouch = false;
        // Double-tap/click on the label (info) zone also applies the option — handled
        // manually in the click handler so it works on BOTH mouse and touch (native
        // dblclick is unreliable on touch and triggers pinch-zoom).
        let lastTapTime = 0;
        let lastTapItem = null;
        const DOUBLE_TAP_MS = 300;

        const showPreview = (item) => {
            // Cancel any pending hide — user moved to another item
            if (hidePreviewTimer) {
                clearTimeout(hidePreviewTimer);
                hidePreviewTimer = null;
            }

            const optionIndex = parseInt(item.dataset.optionIndex);
            const label = item.dataset.optionLabel;
            const description = item.dataset.optionDescription;

            // Get icon from BUTTON_CONFIG to avoid HTML escaping issues. A plugin
            // row carries its catalog icon NAME instead (trusted, never user text).
            const icon = item.dataset.pluginIcon
                ? getIcon(item.dataset.pluginIcon)
                : (BUTTON_CONFIG[optionIndex]?.icon || '');

            const achievementNote = item.dataset.optionKey === 'deleteWhenComplete'
                ? `<p class="preview-option-note">${getLabel('taskOptions.achievementNote')}</p>`
                : '';

            previewContent.innerHTML = `
                <div class="preview-option-icon">${icon}</div>
                <h4 class="preview-option-title">${label}</h4>
                <p class="preview-option-description">${description}</p>
                ${achievementNote}
            `;
        };

        const hidePreview = () => {
            hidePreviewTimer = setTimeout(() => {
                hidePreviewTimer = null;
                // If an item is selected, show its preview instead of placeholder
                const selectedItem = modal.querySelector(DOM_SELECTORS.TASK_OPTION_ITEM_SELECTED);
                if (selectedItem) {
                    showPreview(selectedItem);
                } else {
                    previewContent.innerHTML = `<p class="preview-placeholder"><span class="desktop-text">${getLabel('taskOptions.previewHover')}</span><span class="mobile-text">${getLabel('taskOptions.previewTap')}</span> ${getLabel('taskOptions.previewInstruction')}</p>`;
                }
            }, 80);
        };

        // The plugin rows are redrawn when a plugin is added or removed, so they
        // reach the preview through the modal rather than through closures
        // bound to nodes that no longer exist.
        modal._showPreview = showPreview;
        modal._hidePreview = hidePreview;
        modal._clearSelection = clearSelection;

        optionItems.forEach(item => {
            // Desktop: hover (suppressed after touch to prevent simulated mouse events)
            item._mouseenterHandler = () => { if (!recentTouch) showPreview(item); };
            item._mouseleaveHandler = () => { if (!recentTouch) hidePreview(); };
            safeAdd(item, 'mouseenter', item._mouseenterHandler);
            safeAdd(item, 'mouseleave', item._mouseleaveHandler);

            // Keyboard: show preview when checkbox receives focus
            const checkbox = item.querySelector(DOM_SELECTORS.OPTION_CHECKBOX);
            if (checkbox) {
                checkbox._focusHandler = () => showPreview(item);
                safeAdd(checkbox, 'focus', checkbox._focusHandler);
            }

            // Touch/click: show preview on tap (touch guard prevents mouse echo)
            item._touchstartHandler = () => {
                recentTouch = true;
                setTimeout(() => { recentTouch = false; }, 400);
            };
            safeAdd(item, 'touchstart', item._touchstartHandler, { passive: true });

            item._clickHandler = (e) => {
                const isLabelClick = e.target.closest(DOM_SELECTORS.OPTION_LABEL);
                const checkbox = item.querySelector(DOM_SELECTORS.OPTION_CHECKBOX);

                if (!isLabelClick && checkbox && !checkbox.disabled) {
                    // Left zone (checkbox + icon area): toggle the checkbox only
                    if (!e.target.classList.contains(DOM_CLASSES.OPTION_CHECKBOX)) {
                        checkbox.checked = !checkbox.checked;
                        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                    return; // Don't select/preview
                }

                // Right zone (label text): double-tap/click APPLIES (toggles); single shows preview.
                const now = Date.now();
                if (lastTapItem === item && (now - lastTapTime) < DOUBLE_TAP_MS) {
                    lastTapItem = null;
                    lastTapTime = 0;
                    if (checkbox && !checkbox.disabled) {
                        checkbox.checked = !checkbox.checked;
                        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                    return;
                }
                lastTapItem = item;
                lastTapTime = now;

                // Single tap: show preview and mark selected
                showPreview(item);
                clearSelection();
                item.classList.add(DOM_CLASSES.SELECTED);
            };
            safeAdd(item, 'click', item._clickHandler);
        });

        // Close button
        closeBtn._clickHandler = () => {
            this.closeModal(modal);
        };
        safeAdd(closeBtn, 'click', closeBtn._clickHandler);

        // Reset button - now applies immediately
        resetBtn._clickHandler = () => {
            this.resetToDefaults(checkboxes);
            // Save after resetting — pass 'reset' flag for specific notification
            this.saveCustomization(cycleId, checkboxes, 'reset');
            // The plugin rows have their own default: a plugin that is a default
            // button (Task Timer) comes back on. Saved through the controller.
            this.resetPluginsToDefaults(modal, cycleId);
        };
        safeAdd(resetBtn, 'click', resetBtn._clickHandler);

        // Deselect when clicking empty modal space (not on items, buttons, or preview)
        const modalContent = modal.querySelector(DOM_SELECTORS.TASK_OPTIONS_MODAL);
        if (modalContent) {
            modalContent._deselectHandler = (e) => {
                const isOnItem = e.target.closest(DOM_SELECTORS.TASK_OPTION_ITEM);
                const isOnPreview = e.target.closest(DOM_SELECTORS.TASK_OPTION_PREVIEW);
                const isOnButton = e.target.closest('button');
                if (!isOnItem && !isOnPreview && !isOnButton) {
                    clearSelection();
                    previewContent.innerHTML = `<p class="preview-placeholder"><span class="desktop-text">${getLabel('taskOptions.previewHover')}</span><span class="mobile-text">${getLabel('taskOptions.previewTap')}</span> ${getLabel('taskOptions.previewInstruction')}</p>`;
                }
            };
            safeAdd(modalContent, 'click', modalContent._deselectHandler);
        }

        // Close on overlay click
        modal._overlayClickHandler = (e) => {
            if (e.target === modal && !isClickOnNotification(e)) {
                this.closeModal(modal);
            }
        };
        safeAdd(modal, 'click', modal._overlayClickHandler);

        // Handle ESC via native dialog cancel event
        safeAdd(modal, 'cancel', (e) => {
            e.preventDefault(); // Prevent native close to do our cleanup
            this.closeModal(modal);
        });
    }

    /**
     * Keyboard handling shared by every checkbox in the list, plugin rows
     * included: Enter toggles, Arrow Up/Down moves between the options.
     * @param {KeyboardEvent} e
     * @param {HTMLInputElement} checkbox
     * @param {HTMLElement} modal
     */
    handleOptionCheckboxKeydown(e, checkbox, modal) {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (!checkbox.disabled) {
                checkbox.checked = !checkbox.checked;
                checkbox.dispatchEvent(new Event('change', { bubbles: true }));
            }
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const visible = [...modal.querySelectorAll('input[type="checkbox"]:not(:disabled)')]
                .filter(cb => cb.offsetParent !== null);
            const idx = visible.indexOf(checkbox);
            if (idx === -1) return;
            const next = e.key === 'ArrowDown'
                ? (idx + 1) % visible.length
                : (idx - 1 + visible.length) % visible.length;
            visible[next].focus();
        }
    }

    // ------------------------------------------------------------------
    // Plugins (first-party plugins — other/pluginController.js)
    // ------------------------------------------------------------------

    /**
     * The "Plugins" section for one routine, or an empty string
     * when this build offers no plugin (a released build before Task Timer
     * ships) — the modal then looks exactly as it did before plugins existed.
     *
     * A plugin that is not added shows an Add button. Once added it shows a
     * checkbox — show its button in THIS routine — and a Remove button, which
     * takes it off the device (its data is kept). A plugin's own on/off
     * settings are NOT here (Task Timer's "Timer Strip" is in
     * Personalization → Layout): this window chooses which buttons a task has,
     * and a setting is offered where the app's own switches of its kind are
     * (PLUGIN_SETTING_PLACES, other/pluginCatalog.js; Dec 2026).
     * @param {string} cycleId - The routine being customized
     * @returns {string} HTML. Every interpolated value is a label or a catalog
     *   constant; nothing here is user text.
     */
    buildPluginsSection(cycleId) {
        const controller = this.deps.pluginController?.();
        const plugins = controller ? controller.listPlugins(cycleId) : [];
        if (plugins.length === 0) return '';

        const escapeAttr = (str) => String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        const rows = plugins.map(plugin => {
            const name = getLabel(plugin.nameKey);
            const description = getLabel(plugin.descriptionKey);
            const baseId = `plugin-option-${plugin.id}`;
            // "How it works": an added plugin that has an introduction (its code
            // is running and registered one). Icon-only, named by its label.
            const introLabel = escapeAttr(getLabel('taskOptions.pluginIntroAria', { vars: { name } }));
            const introButton = plugin.added && getPluginIntro(plugin.id) ? `
                        <button type="button" class="btn btn-secondary btn-sm btn-compact plugin-row-btn plugin-intro-btn"
                                data-plugin-intro="${plugin.id}"
                                aria-label="${introLabel}" title="${introLabel}"><span class="icon" aria-hidden="true">${getIcon('question-circle')}</span></button>` : '';
            const shared = `
                        <span class="option-icon">${getIcon(plugin.icon)}</span>
                        <span class="option-label" id="${baseId}-label">${name}</span>
                        <span id="${baseId}-description" class="sr-only">${description}</span>`;

            if (!plugin.added) {
                return `
                <div class="task-option-item plugin-option-item"
                     data-plugin-id="${plugin.id}"
                     data-plugin-icon="${escapeAttr(plugin.icon)}"
                     data-option-label="${escapeAttr(name)}"
                     data-option-description="${escapeAttr(description)}">
                    <div class="option-compact-content">${shared}
                        <button type="button" class="btn btn-primary btn-sm btn-compact plugin-row-btn"
                                data-plugin-add="${plugin.id}"
                                aria-label="${escapeAttr(getLabel('taskOptions.pluginAddAria', { vars: { name } }))}"
                                aria-describedby="${baseId}-description">${getLabel('taskOptions.pluginAdd')}</button>
                    </div>
                </div>`;
            }

            const removeButton = `
                        <button type="button" class="btn btn-secondary btn-sm btn-compact plugin-row-btn"
                                data-plugin-remove="${plugin.id}"
                                aria-label="${escapeAttr(getLabel('taskOptions.pluginRemoveAria', { vars: { name } }))}">${getLabel('taskOptions.pluginRemove')}</button>`;

            // A plugin whose buttons are chosen one by one (Task Timer's Stopwatch
            // and Timer, Dec 2026): its own box — name, How it works, Remove —
            // with a checkbox row per button inside, the same row as the
            // built-in buttons'. A button is on in this routine when the plugin
            // is shown here and its own choice says so.
            const choices = getTaskOptionChoices(plugin.id);
            if (choices.length > 0) {
                const choiceRows = choices.map(def => {
                    const choiceId = `${baseId}-${def.id.replace(/[^A-Za-z0-9_-]/g, '-')}`;
                    const choiceName = getLabel(def.choice.nameKey);
                    const choiceDescription = def.choice.descriptionKey ? getLabel(def.choice.descriptionKey) : '';
                    const checked = plugin.shownInRoutine && isTaskOptionChosen(def, cycleId);
                    return `
                    <div class="task-option-item plugin-choice-item"
                         data-plugin-choice="${escapeAttr(def.id)}"
                         data-plugin-icon="${escapeAttr(def.choice.icon)}"
                         data-option-label="${escapeAttr(choiceName)}"
                         data-option-description="${escapeAttr(choiceDescription)}">
                        <div class="option-checkbox-container">
                            <input
                                type="checkbox"
                                id="${choiceId}"
                                name="${choiceId}"
                                data-plugin-choice-toggle="${escapeAttr(def.id)}"
                                data-plugin-id="${plugin.id}"
                                ${checked ? 'checked' : ''}
                                class="option-checkbox"
                                aria-labelledby="${choiceId}-label"
                                aria-describedby="${choiceId}-description"
                            >
                            <span class="custom-checkbox"></span>
                        </div>
                        <div class="option-compact-content">
                            <span class="option-icon">${getIcon(def.choice.icon)}</span>
                            <span class="option-label" id="${choiceId}-label">${choiceName}</span>
                            <span id="${choiceId}-description" class="sr-only">${choiceDescription}</span>
                        </div>
                    </div>`;
                }).join('');
                return `
                <div class="task-option-item plugin-option-item ${DOM_CLASSES.PLUGIN_OPTION_BOX}"
                     data-plugin-id="${plugin.id}"
                     data-plugin-icon="${escapeAttr(plugin.icon)}"
                     data-option-label="${escapeAttr(name)}"
                     data-option-description="${escapeAttr(description)}">
                    <div class="option-compact-content">${shared}${introButton}${removeButton}
                    </div>
                    <div class="plugin-choice-list">${choiceRows}
                    </div>
                </div>`;
            }

            return `
                <div class="task-option-item plugin-option-item"
                     data-plugin-id="${plugin.id}"
                     data-plugin-icon="${escapeAttr(plugin.icon)}"
                     data-option-label="${escapeAttr(name)}"
                     data-option-description="${escapeAttr(description)}">
                    <div class="option-checkbox-container">
                        <input
                            type="checkbox"
                            id="${baseId}"
                            name="${baseId}"
                            data-plugin-toggle="${plugin.id}"
                            ${plugin.shownInRoutine ? 'checked' : ''}
                            class="option-checkbox"
                            aria-labelledby="${baseId}-label"
                            aria-describedby="${baseId}-description"
                        >
                        <span class="custom-checkbox"></span>
                    </div>
                    <div class="option-compact-content">${shared}${introButton}${removeButton}
                    </div>
                </div>`;
        });

        return `
            <div class="options-section plugins-section">
                <div class="section-header">
                    <h3><span class="icon" aria-hidden="true">${getIcon('plus')}</span> ${getLabel('taskOptions.plugins')}</h3>
                </div>
                <div class="section-options">
                    ${rows.join('')}
                </div>
            </div>
        `;
    }

    /**
     * Wire the plugins section. One set of delegated listeners on its
     * container, because the rows inside are redrawn after every Add / Remove;
     * closeModal() removes them.
     * @param {HTMLElement} modal
     * @param {string} cycleId
     */
    attachPluginListeners(modal, cycleId) {
        const host = modal.querySelector(`#${DOM_IDS.TASK_OPTIONS_PLUGINS}`);
        if (!host) return;
        const safeAdd = this.deps.safeAddEventListener;
        // A button's row inside a plugin's box first, then a plugin's own row.
        const rowOf = (target) => target.closest?.(DOM_SELECTORS.PLUGIN_CHOICE_ITEM) || target.closest?.(DOM_SELECTORS.PLUGIN_OPTION_ITEM);

        host._clickHandler = (e) => {
            const introBtn = e.target.closest('[data-plugin-intro]');
            if (introBtn) {
                this.showPluginIntro(cycleId, introBtn.dataset.pluginIntro);
                return;
            }
            const addBtn = e.target.closest('[data-plugin-add]');
            if (addBtn) {
                this.changePlugin(modal, cycleId, addBtn.dataset.pluginAdd, 'add');
                return;
            }
            const removeBtn = e.target.closest('[data-plugin-remove]');
            if (removeBtn) {
                this.changePlugin(modal, cycleId, removeBtn.dataset.pluginRemove, 'remove');
                return;
            }

            const row = rowOf(e.target);
            if (!row || e.target.classList.contains(DOM_CLASSES.OPTION_CHECKBOX)) return;
            // A plugin's box is not a switch: its rows are. Its name line only
            // shows the plugin's description.
            if (row.classList.contains(DOM_CLASSES.PLUGIN_OPTION_BOX)) {
                modal._showPreview?.(row);
                return;
            }
            const checkbox = row.querySelector(DOM_SELECTORS.OPTION_CHECKBOX);
            if (checkbox && !e.target.closest(DOM_SELECTORS.OPTION_LABEL)) {
                // Left zone (checkbox + icon area) toggles, like the built-in rows
                checkbox.checked = !checkbox.checked;
                checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                return;
            }
            // Label: show the description and mark the row selected
            modal._showPreview?.(row);
            modal._clearSelection?.();
            row.classList.add(DOM_CLASSES.SELECTED);
        };
        safeAdd(host, 'click', host._clickHandler);

        host._changeHandler = (e) => {
            const choice = e.target.dataset?.pluginChoiceToggle;
            if (choice) {
                this.changePluginChoice(modal, cycleId, e.target.dataset.pluginId, choice, e.target.checked);
                return;
            }
            const pluginId = e.target.dataset?.pluginToggle;
            if (pluginId) this.changePlugin(modal, cycleId, pluginId, e.target.checked ? 'show' : 'hide');
        };
        safeAdd(host, 'change', host._changeHandler);

        host._keydownHandler = (e) => {
            if (e.target.dataset?.pluginToggle || e.target.dataset?.pluginChoiceToggle) this.handleOptionCheckboxKeydown(e, e.target, modal);
        };
        safeAdd(host, 'keydown', host._keydownHandler);

        // Preview on hover and on keyboard focus. mouseover/mouseout bubble
        // (mouseenter does not), so moving within one row is filtered out.
        host._mouseoverHandler = (e) => {
            const row = rowOf(e.target);
            if (row && !row.contains(e.relatedTarget)) modal._showPreview?.(row);
        };
        host._mouseoutHandler = (e) => {
            const row = rowOf(e.target);
            if (row && !row.contains(e.relatedTarget)) modal._hidePreview?.();
        };
        host._focusinHandler = (e) => {
            const row = rowOf(e.target);
            if (row) modal._showPreview?.(row);
        };
        safeAdd(host, 'mouseover', host._mouseoverHandler);
        safeAdd(host, 'mouseout', host._mouseoutHandler);
        safeAdd(host, 'focusin', host._focusinHandler);
    }

    /**
     * Apply one plugin choice, tell the user what happened, and redraw the
     * section from stored state (never from what the row looked like).
     * @param {HTMLElement} modal
     * @param {string} cycleId
     * @param {string} pluginId
     * @param {'add'|'remove'|'show'|'hide'} action
     * @returns {Promise<void>}
     */
    async changePlugin(modal, cycleId, pluginId, action) {
        const controller = this.deps.pluginController?.();
        if (!controller || modal._pluginChangeInFlight) return;
        modal._pluginChangeInFlight = true;

        let result;
        try {
            result = await applyPluginAction({ controller, routineId: cycleId, pluginId, action, notify: this.deps.showNotification });
        } finally {
            modal._pluginChangeInFlight = false;
        }

        // The modal may have been closed while the plugin was loading.
        const host = modal.isConnected ? modal.querySelector(`#${DOM_IDS.TASK_OPTIONS_PLUGINS}`) : null;
        if (!host) return;
        host.innerHTML = this.buildPluginsSection(cycleId);

        // The control that was pressed is gone after the redraw; put focus on
        // the row's new first control so keyboard users are not dropped.
        const row = [...host.querySelectorAll(DOM_SELECTORS.PLUGIN_OPTION_ITEM)]
            .find(item => item.dataset.pluginId === pluginId);
        row?.querySelector('input, button')?.focus({ focusVisible: false });

        // Just added: introduce it, the first time (it is about to change how
        // other parts of the app behave). Focus returns to the row afterwards.
        if (action === 'add' && result === PLUGIN_RESULT.OK) {
            await this.showPluginIntro(cycleId, pluginId, { firstTimeOnly: true });
        }
    }

    /**
     * Turn one of a plugin's chosen buttons on or off in this routine (Task
     * Timer's Stopwatch / Timer). The choice is the plugin's own record; the
     * plugin itself is shown here as soon as one of its buttons is on, and
     * hidden when the last one goes off. The choice is written before the
     * plugin is shown, so showing it does not bring back the Stopwatch the
     * user did not ask for (the timer does that only when none is on).
     * The task list is redrawn, then the section, from stored state.
     * @param {HTMLElement} modal
     * @param {string} cycleId
     * @param {string} pluginId
     * @param {string} optionId - the button (task option id)
     * @param {boolean} on
     * @returns {Promise<void>}
     */
    async changePluginChoice(modal, cycleId, pluginId, optionId, on) {
        const controller = this.deps.pluginController?.();
        if (!controller || modal._pluginChangeInFlight) return;
        const def = getTaskOptionChoices(pluginId).find(choice => choice.id === optionId);
        if (!def) return;
        modal._pluginChangeInFlight = true;
        try {
            const shownHere = controller.listPlugins(cycleId).some(plugin => plugin.id === pluginId && plugin.shownInRoutine);
            const saved = await def.choice.setShown(cycleId, on);
            if (!saved) {
                this.deps.showNotification?.(getLabel('notify.pluginNotSaved'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
            } else if (on && !shownHere) {
                await applyPluginAction({ controller, routineId: cycleId, pluginId, action: 'show', notify: this.deps.showNotification });
            } else if (!on && !getTaskOptionChoices(pluginId).some(choice => isTaskOptionChosen(choice, cycleId))) {
                await applyPluginAction({ controller, routineId: cycleId, pluginId, action: 'hide', notify: this.deps.showNotification });
            } else {
                await this.deps.renderTaskList?.();
            }
        } catch (error) {
            console.error('Task options: could not change a plugin button', error);
        } finally {
            modal._pluginChangeInFlight = false;
        }
        const host = modal.isConnected ? modal.querySelector(`#${DOM_IDS.TASK_OPTIONS_PLUGINS}`) : null;
        if (!host) return;
        host.innerHTML = this.buildPluginsSection(cycleId);
        host.querySelector(`[data-plugin-choice-toggle="${optionId}"]`)?.focus({ focusVisible: false });
    }

    /**
     * Show a plugin's introduction (pluginIntroRegistry; Task Timer's three
     * slides). With firstTimeOnly, only if it has not been shown on this
     * device yet: settings.pluginIntrosSeen remembers it per plugin, and
     * turning tour prompts on clears that (guidedTourManager.enableTourPrompts),
     * so the next Add shows it again. The row's "How it works" button shows it
     * any time.
     * @param {string} cycleId
     * @param {string} pluginId
     * @param {{firstTimeOnly?: boolean}} [options]
     * @returns {Promise<void>} Resolves when the introduction is closed (or was not shown)
     */
    async showPluginIntro(cycleId, pluginId, { firstTimeOnly = false } = {}) {
        await openPluginIntro({
            controller: this.deps.pluginController?.(), AppState: this.deps.AppState,
            routineId: cycleId, pluginId, firstTimeOnly
        });
    }

    /**
     * Save customization to AppState
     * @param {string} cycleId - The cycle ID
     * @param {NodeList} checkboxes - Checkbox elements
     * @param {HTMLInputElement} [changedCheckbox] - The specific checkbox that triggered the save
     */
    async saveCustomization(cycleId, checkboxes, changedCheckbox) {
        // ✅ Collect all checkbox values
        const allOptions = {};
        checkboxes.forEach(cb => {
            allOptions[cb.dataset.option] = cb.checked;
        });

        // Ensure customize button is always enabled
        allOptions.customize = true;

        // ✅ Separate global options from cycle options
        // Global options should NOT be stored in cycle.taskOptionButtons
        const globalKeys = ['moveArrows', 'threeDots', 'customize'];
        const cycleOnlyOptions = {};
        for (const [key, value] of Object.entries(allOptions)) {
            if (!globalKeys.includes(key)) {
                cycleOnlyOptions[key] = value;
            }
        }
        // Keep customize in cycle options (it's always true anyway)
        cycleOnlyOptions.customize = true;

        // ✅ Get current state ONCE before update
        const currentState = this.deps.AppState.get();
        const currentGlobalMoveArrows = currentState.ui?.moveArrowsVisible || false;
        const currentThreeDots = currentState.settings?.showThreeDots || false;
        const cycle = getRoutine(currentState, cycleId);
        const currentRemindersEnabled = cycle?.reminders?.enabled || false;

        // ✅ New values from checkboxes
        const newMoveArrows = allOptions.moveArrows || false;
        const newThreeDots = allOptions.threeDots || false;
        const newRemindersEnabled = allOptions.reminders || false;

        // ✅ Track what changed for post-update side effects
        const moveArrowsChanged = newMoveArrows !== currentGlobalMoveArrows;
        const threeDotsChanged = newThreeDots !== currentThreeDots;
        const remindersChanged = newRemindersEnabled !== currentRemindersEnabled;

        // ✅ SINGLE AppState.update() - all changes in one atomic transaction
        await this.deps.AppState.update(state => {
            // Save cycle-only options (without global keys)
            if (getRoutine(state, cycleId)) {
                getRoutine(state, cycleId).taskOptionButtons = cycleOnlyOptions;
            }

            // Sync move arrows global setting
            if (moveArrowsChanged) {
                if (!state.ui) state.ui = {};
                state.ui.moveArrowsVisible = newMoveArrows;
            }

            // Sync three dots global setting
            if (threeDotsChanged) {
                if (!state.settings) state.settings = {};
                state.settings.showThreeDots = newThreeDots;
            }

            // Sync reminders enabled for this cycle
            if (remindersChanged && getRoutine(state, cycleId)?.reminders) {
                getRoutine(state, cycleId).reminders.enabled = newRemindersEnabled;
            }

        }, true); // immediate save

        // ✅ Post-update side effects (DOM syncing)

        // Move arrows DOM updates
        if (moveArrowsChanged) {
            const updateMoveArrowsVisibility = this.deps.updateMoveArrowsVisibility;
            if (typeof updateMoveArrowsVisibility === 'function') {
                updateMoveArrowsVisibility();
            }
            const settingsMoveArrowsToggle = document.getElementById(DOM_IDS.TOGGLE_MOVE_ARROWS);
            if (settingsMoveArrowsToggle) {
                settingsMoveArrowsToggle.checked = newMoveArrows;
            }
        }

        // Three dots DOM updates
        if (threeDotsChanged) {
            const settingsThreeDotsToggle = document.getElementById(DOM_IDS.TOGGLE_THREE_DOTS);
            if (settingsThreeDotsToggle) {
                settingsThreeDotsToggle.checked = newThreeDots;
            }
            document.body.classList.toggle(DOM_CLASSES.SHOW_THREE_DOTS_ENABLED, newThreeDots);

            // Show tip when disabling on touch devices
            if (!newThreeDots && ('ontouchstart' in window)) {
                setTimeout(() => {
                    this.deps.showNotification?.(getLabel('notify.threeDotsDisabledTip'), 'info', UI_TIMEOUTS.NOTIFICATION_EXTENDED, { icon: 'lightbulb' });
                }, 300);
            }
        }

        // Reminders DOM updates and system start/stop
        if (remindersChanged) {
            const enableRemindersCheckbox = document.getElementById(DOM_IDS.ENABLE_REMINDERS);
            if (enableRemindersCheckbox) {
                enableRemindersCheckbox.checked = newRemindersEnabled;
                const frequencySection = document.getElementById(DOM_IDS.FREQUENCY_SECTION);
                if (frequencySection) {
                    frequencySection.classList.toggle(DOM_CLASSES.HIDDEN, !newRemindersEnabled);
                }
            }

            // Start/stop reminders system
            if (newRemindersEnabled) {
                const startReminders = this.deps.startReminders;
                if (typeof startReminders === 'function') {
                    setTimeout(() => startReminders(), UI_TIMEOUTS.ANIMATION_SHORT);
                }
            } else {
                const stopReminders = this.deps.stopReminders;
                if (typeof stopReminders === 'function') {
                    stopReminders();
                }
            }
        }

        // ✅ Refresh task list UI (debounced)
        this.scheduleRefresh();

        // Show informative notification about what changed
        if (changedCheckbox === 'reset') {
            this.deps.showNotification?.(getLabel('notify.taskOptionsReset'), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
        } else if (changedCheckbox) {
            const optionLabel = changedCheckbox.closest('[data-option-label]')?.dataset.optionLabel || changedCheckbox.dataset.option;
            const labelKey = changedCheckbox.checked ? 'notify.taskOptionEnabled' : 'notify.taskOptionDisabled';
            this.deps.showNotification?.(getLabel(labelKey, { vars: { option: optionLabel } }), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
        } else {
            this.deps.showNotification?.(getLabel('notify.taskOptionsUpdated'), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
        }
    }

    /**
     * Reset all checkboxes to default values
     * @param {NodeList} checkboxes - Checkbox elements
     */
    resetToDefaults(checkboxes) {
        const defaultButtons = this.deps.DEFAULT_TASK_OPTION_BUTTONS;
        const threeDotsDefault = this.threeDotsDefault();
        checkboxes.forEach(cb => {
            const defaultValue = cb.dataset.option === 'threeDots'
                ? threeDotsDefault
                : defaultButtons[cb.dataset.option];
            cb.checked = defaultValue ?? false;
        });

        this.deps.showNotification?.(getLabel('notify.taskOptionsReset'), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT, { icon: 'sync' });
    }

    /**
     * Three dots' default: how they started (settings.threeDotsAtStart, set when
     * the document was first made, migrationManager), so Default puts back what
     * the user began with on any device it is restored to (the user's call,
     * Dec 2026). A document made before that has no record; then the device
     * decides, by the same rule a new document uses — touch has no hover to
     * reveal the options.
     * @returns {boolean}
     */
    threeDotsDefault() {
        const atStart = this.deps.AppState?.get?.()?.settings?.threeDotsAtStart;
        return typeof atStart === 'boolean' ? atStart : isTouchCapable();
    }

    /**
     * Default for the plugin rows: an added plugin that is one of the default
     * task buttons (its catalog entry's `defaultButton`, Task Timer) is shown
     * in this routine again, any other added plugin is hidden, and a plugin's
     * chosen buttons take their defaults (Stopwatch on, Timer off). A plugin that
     * is not added stays out — removing it ends it being a default. The
     * section is then redrawn from stored state, as changePlugin does.
     * @param {HTMLElement} modal
     * @param {string} cycleId
     * @returns {Promise<void>}
     */
    async resetPluginsToDefaults(modal, cycleId) {
        const controller = this.deps.pluginController?.();
        if (!controller || modal._pluginChangeInFlight) return;
        modal._pluginChangeInFlight = true;
        let changed = false;
        try {
            changed = await controller.applyDefaultButtons(cycleId);
            // A plugin's chosen buttons go back to theirs too (Task Timer:
            // Stopwatch on, Timer off).
            for (const plugin of controller.listPlugins(cycleId)) {
                if (!plugin.added) continue;
                for (const def of getTaskOptionChoices(plugin.id)) {
                    const wanted = def.choice.defaultShown === true;
                    if (isTaskOptionChosen(def, cycleId) !== wanted && await def.choice.setShown(cycleId, wanted)) changed = true;
                }
            }
            if (changed) await this.deps.renderTaskList?.();
        } catch (error) {
            console.error('Task options: could not restore the plugin buttons\' defaults', error);
        } finally {
            modal._pluginChangeInFlight = false;
        }
        if (!changed) return;
        const host = modal.isConnected ? modal.querySelector(`#${DOM_IDS.TASK_OPTIONS_PLUGINS}`) : null;
        if (host) host.innerHTML = this.buildPluginsSection(cycleId);
    }

    /**
     * Close and remove modal
     * @param {HTMLElement} modal - The modal element
     */
    closeModal(modal) {
        // A plugin's introduction is opened on top of this modal: it goes with it.
        closePluginIntro();

        // Restore focus to previously focused element
        modal._previousFocus?.focus({ focusVisible: false });

        // Clear pending debounced refresh
        if (this._refreshTimeout) {
            clearTimeout(this._refreshTimeout);
            this._refreshTimeout = null;
        }

        // Clear any pending modal removal from a previous close
        if (this._modalRemoveTimerId) {
            clearTimeout(this._modalRemoveTimerId);
            this._modalRemoveTimerId = null;
        }

        // Clean up stored handlers on child elements before removal
        modal.querySelectorAll('input[type="checkbox"]').forEach(cb => {
            if (cb._changeHandler) { cb.removeEventListener('change', cb._changeHandler); cb._changeHandler = null; }
            if (cb._focusHandler) { cb.removeEventListener('focus', cb._focusHandler); cb._focusHandler = null; }
            if (cb._keydownHandler) { cb.removeEventListener('keydown', cb._keydownHandler); cb._keydownHandler = null; }
        });
        modal.querySelectorAll(DOM_SELECTORS.TASK_OPTION_ITEM).forEach(item => {
            if (item._mouseenterHandler) { item.removeEventListener('mouseenter', item._mouseenterHandler); item._mouseenterHandler = null; }
            if (item._mouseleaveHandler) { item.removeEventListener('mouseleave', item._mouseleaveHandler); item._mouseleaveHandler = null; }
            if (item._touchstartHandler) { item.removeEventListener('touchstart', item._touchstartHandler); item._touchstartHandler = null; }
            if (item._clickHandler) { item.removeEventListener('click', item._clickHandler); item._clickHandler = null; }
        });
        if (modal._overlayClickHandler) { modal.removeEventListener('click', modal._overlayClickHandler); modal._overlayClickHandler = null; }
        const pluginsHost = modal.querySelector(`#${DOM_IDS.TASK_OPTIONS_PLUGINS}`);
        if (pluginsHost) {
            [['click', '_clickHandler'], ['change', '_changeHandler'], ['keydown', '_keydownHandler'],
                ['mouseover', '_mouseoverHandler'], ['mouseout', '_mouseoutHandler'], ['focusin', '_focusinHandler']
            ].forEach(([type, key]) => {
                if (pluginsHost[key]) { pluginsHost.removeEventListener(type, pluginsHost[key]); pluginsHost[key] = null; }
            });
        }
        modal._showPreview = null;
        modal._hidePreview = null;
        modal._clearSelection = null;
        const modalContent = modal.querySelector(DOM_SELECTORS.TASK_OPTIONS_MODAL);
        if (modalContent?._deselectHandler) { modalContent.removeEventListener('click', modalContent._deselectHandler); modalContent._deselectHandler = null; }

        modal.close();
        this._modalRemoveTimerId = setTimeout(() => {
            this._modalRemoveTimerId = null;
            modal.remove();
        }, 300);
    }

    /**
     * Refresh task button visibility for all tasks
     * Re-renders the entire task list with updated button visibility
     */
    async refreshAllTaskButtons() {
        // allow checkbox event + AppState listeners to finish
        await Promise.resolve();

        // DI-pure: use injected renderTaskList
        const renderFn = this.deps.renderTaskList;

        if (typeof renderFn === "function") {
            await renderFn();
            return;
        }

        // Fallback: rebuild just the option buttons if renderer not found (DI-pure)
        const modeManager = this.deps.modeManager;
        if (modeManager?.refreshTaskButtonsForModeChange) {
            modeManager.refreshTaskButtonsForModeChange();
            return;
        }

        console.warn("⚠️ No valid task refresh function found");
    }

    /**
     * Get button visibility settings for a cycle
     * Merges cycle-specific options with global settings
     * @param {string} cycleId - The cycle ID
     * @returns {Object} Button visibility settings
     */
    getButtonVisibility(cycleId) {
        const defaultButtons = this.deps.DEFAULT_TASK_OPTION_BUTTONS;
        const state = this.deps.AppState?.get?.();
        if (!state) return { ...defaultButtons };

        const cycle = getRoutine(state, cycleId);
        const cycleOptions = cycle?.taskOptionButtons || {};

        // ✅ Merge cycle options with global settings
        // Global options are stored separately, not in cycle.taskOptionButtons
        return {
            ...defaultButtons,
            ...cycleOptions,
            // Always read global options from their canonical locations
            moveArrows: state.ui?.moveArrowsVisible || false,
            threeDots: state.settings?.showThreeDots || false,
            customize: true // Always enabled
        };
    }
}

// ============================================
// Global Instance
// ============================================

let taskOptionsCustomizer = null;

/**
 * Initialize the task options customizer
 * @param {Object} dependencies - Dependency injection object
 * @returns {TaskOptionsCustomizer} The initialized instance
 */
export async function initTaskOptionsCustomizer() {
    if (taskOptionsCustomizer) {
        console.warn('⚠️ TaskOptionsCustomizer already initialized');
        return taskOptionsCustomizer;
    }

    taskOptionsCustomizer = new TaskOptionsCustomizer();

    // Setup event listeners for settings button
    taskOptionsCustomizer.setupEventListeners();

    // Phase 3 - No window.* exports (main script handles exposure)
    return taskOptionsCustomizer;
}

export { taskOptionsCustomizer };

// DI-pure module (no window.* fallbacks)
