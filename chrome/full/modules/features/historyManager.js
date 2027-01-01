/**
 * History Manager Module (DI-Pure)
 *
 * Tracks history events for each routine (cycle completed, tasks cleared, etc.)
 * Per-routine storage - history travels with .mcyc exports.
 *
 * @module features/historyManager
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { getPriorityLevel, getLevelColor, hasPriority } from '../utils/priorityLevel.js';
import { COLORS, DOM_IDS, DOM_SELECTORS, DOM_CLASSES, DEFAULT_PRIORITY_SWATCHES } from '../core/constants.js';
import { getLabel, getIcon } from '../labels/labelResolver.js';
import { getIcon as getSvgIcon, createIconElement } from '../utils/icons.js';
import { handleVerticalArrowNav, handleHorizontalArrowNav } from '../utils/keyboardNav.js';
import { isClickOnNotification, restoreFocusAfterClose, installDialogTabWrap } from '../ui/modalUtils.js';
// Local-midnight parse for date-only "YYYY-MM-DD" dueDates — new Date() reads
// them as UTC midnight, showing the previous day in negative UTC offsets.
import { parseDateAsLocal } from '../recurring/recurringDateUtils.js';
import {  } from '../utils/styleValidators.js';
import { getActiveRoutineId, getAutoClearSettings, getRoutine } from '../utils/cycleMode.js';
import { landOnTasks } from '../utils/landOnTasks.js';
import { createHistoryEvent, appendHistoryEvent } from '../utils/historyEvents.js';
import { getHistoryTabsForRoutine, showHistoryTab, refreshHistoryTab, hideHistoryTab } from './historyTabRegistry.js';
import { formatTimeOfDay } from '../utils/timeFormat.js';

// ============================================================================
// DEPENDENCY INJECTION
// ============================================================================

const di = createDIModule('HistoryManager', {
    AppState: required(),
    appInit: required(),
    showNotification: required(),
    safeAddEventListener: optional(null),
    showConfirmationModal: optional(null),
    clearedTasksManager: optional(null),
    updateStatsPanel: optional(null),
    updateHelpWindow: optional(null),
    addTask: optional(null),
    // Carousel → Routine tab, so a recreated task lands in view (landOnTasks).
    showTaskView: optional(null),
    showHistoryTourNotification: optional(null),
    showClearedTasksTourNotification: optional(null)
});

export const setHistoryManagerDependencies = di.setDependencies;

// ============================================================================
// HISTORY MANAGER CLASS
// ============================================================================

/**
 * Manages history events for routines
 */
export class HistoryManager {
    constructor(overrides = {}) {
        this.deps = di.resolve(overrides);
        this.modalOverlay = null;
        this.activeTab = 'events'; // 'events', 'cleared', or the id of a plugin's tab (historyTabRegistry.js)
        /** The plugin tabs offered while the modal is open, as listed when it opened. */
        this._pluginTabs = [];
        this.isRecreateMode = false;
        this.selectedTasks = new Set();
    }

    // ========================================================================
    // CORE METHODS
    // ========================================================================

    /**
     * Log a history event to the current routine
     * @param {string} type - Event type: 'cycle_completed', 'tasks_cleared', 'cycle_reset', 'achievement_unlocked'
     * @param {Object} details - Event-specific details
     * @returns {void}
     */
    logEvent(type, details = {}) {
        const state = this.deps.AppState.get();
        const activeCycleId = getActiveRoutineId(state);

        if (!activeCycleId) {
            console.warn('HistoryManager: No active cycle to log event');
            return;
        }

        // Snapshot the themed label + icon at log time so history preserves
        // the vocabulary that was active (e.g. "Workout Completed" stays even
        // if the user later switches to a different theme).
        //
        // This is also why the habit-tracker theme's old "Streak Extended"
        // wording still appears in EXISTING history for users who had it: those
        // entries recorded the label that was live when they were written, and
        // rewriting them would falsify the record. Only new entries use the
        // corrected "Check-in Completed" vocabulary.
        const labelMap = {
            'cycle_completed': 'history.cycleCompleted',
            'tasks_cleared': 'history.tasksCleared',
            'cycle_reset': 'history.cycleReset',
            'achievement_unlocked': 'history.achievementUnlocked',
            'task_added': 'history.taskAdded',
            'task_deleted': 'history.taskDeleted',
            'task_edited': 'history.taskEdited',
            'recurring_tasks_removed': 'history.recurringTasksRemoved',
            'recurring_tasks_returned': 'history.recurringTasksReturned',
            'recurring_tasks_unchecked': 'history.recurringTasksUnchecked',
            'tasks_removed_on_reset': 'history.tasksRemovedOnReset',
            'tasks_auto_unchecked': 'history.tasksAutoUnchecked',
            'task_priority_set': 'history.taskPrioritySet',
            'task_priority_removed': 'history.taskPriorityRemoved',
            'task_priority_color_changed': 'history.taskPriorityColorChanged',
            'theme_changed': 'history.themeChanged'
        };
        const iconMap = {
            'cycle_completed': 'cycleComplete'
        };
        if (labelMap[type]) {
            details._eventLabel = getLabel(labelMap[type]);
        }
        if (iconMap[type]) {
            details._eventIcon = getIcon(iconMap[type]);
        }
        if (type === 'cycle_completed') {
            details._cycleNoun = getLabel('noun.cycle', { count: 1 });
        }
        // Same snapshot-at-log-time rule as _eventLabel above: a cycle finished
        // under the Fitness lens keeps that wording after the user switches away.
        if (type === 'cycle_completed' && details.autoCount !== undefined) {
            details._checkedLabel = getLabel('history.checkedByYou');
            details._buttonLabel = getLabel('history.completedByButton', {
                vars: { action: getLabel('action.completeCycle') }
            });
            // Snapshot the collapsed forms too — the renderer picks one of the
            // three shapes, and all of them must survive a later lens switch.
            if (details.manualCount === 0) {
                details._allByButtonLabel = getLabel('history.allByButton', {
                    vars: {
                        count: details.autoCount,
                        noun: getLabel('noun.task', { count: details.autoCount }),
                        action: getLabel('action.completeCycle')
                    }
                });
            } else if (details.autoCount === 0) {
                details._allCheckedOffLabel = getLabel('history.allCheckedOff', {
                    vars: {
                        count: details.manualCount,
                        noun: getLabel('noun.task', { count: details.manualCount })
                    }
                });
            }
        }
        if (type === 'tasks_cleared' && details.tasksCleared !== undefined) {
            details._taskNoun = getLabel('noun.task', { count: details.tasksCleared });
            details._clearedLabel = getLabel('history.clearedTaskNames');
        }
        if ((type === 'recurring_tasks_removed' || type === 'tasks_removed_on_reset') && details.count !== undefined) {
            details._taskNoun = getLabel('noun.task', { count: details.count });
        }

        const event = createHistoryEvent(type, details);

        this.deps.AppState.update(s => {
            // Newest first, kept within LIMITS.HISTORY_MAX_EVENTS (utils/historyEvents.js).
            appendHistoryEvent(getRoutine(s, activeCycleId), event);
        }, true);

    }

    /**
     * Get history events for a routine
     * @param {string} [cycleId] - Cycle ID (defaults to active)
     * @returns {Array} History events
     */
    getHistory(cycleId = null) {
        const state = this.deps.AppState.get();
        const id = cycleId || getActiveRoutineId(state);

        if (!id) return [];

        const cycle = getRoutine(state, id);
        return cycle?.history?.events || [];
    }

    /**
     * Clear all history for a routine
     * @param {string} [cycleId] - Cycle ID (defaults to active)
     * @returns {void}
     */
    clearHistory(cycleId = null) {
        const state = this.deps.AppState.get();
        const id = cycleId || getActiveRoutineId(state);

        if (!id) return;

        this.deps.AppState.update(s => {
            const cycle = getRoutine(s, id);
            if (cycle?.history) {
                cycle.history.events = [];
            }
        }, true);

        this.deps.showNotification(getLabel('notify.historyCleared'), 'success');

        // Refresh modal if open
        if (this.modalOverlay) {
            this._renderModalContent();
        }
    }

    /**
     * Reset routine progress (cycle count and cleared tasks count) to 0
     * Does NOT affect global achievements or history/cleared task entries
     * @private
     */
    _resetRoutineProgress() {
        const state = this.deps.AppState.get();
        const cycleId = getActiveRoutineId(state);

        if (!cycleId) return;

        // Store current tab to restore after
        const currentTab = this.activeTab;

        const doReset = () => {
            this.deps.AppState.update(s => {
                const cycle = getRoutine(s, cycleId);
                if (cycle) {
                    // Reset cycle count
                    cycle.cycleCount = 0;
                    // Reset cleared tasks count (but keep entries)
                    if (cycle.clearedTasks) {
                        cycle.clearedTasks.totalCleared = 0;
                    }
                }
            }, true);

            this.deps.showNotification(getLabel('notify.progressReset'), 'success');

            // Refresh stats panel if available
            if (this.deps.updateStatsPanel) {
                this.deps.updateStatsPanel();
            }

            // Refresh help window so cycle count / status reflects the reset
            this.deps.updateHelpWindow?.();
        };

        const confirmModal = this.deps.showConfirmationModal;
        if (confirmModal) {
            // Close history modal first so confirmation appears on top
            this.closeModal();

            confirmModal({
                title: getLabel('modal.resetProgressTitle'),
                message: getLabel('modal.resetProgressMessage'),
                confirmText: getLabel('modal.resetProgressConfirm'),
                cancelText: getLabel('button.cancel'),
                callback: (confirmed) => {
                    if (confirmed) {
                        doReset();
                    }
                    // Re-open history modal after confirmation
                    this.openModal(currentTab);
                }
            });
        } else {
            if (confirm(getLabel('modal.resetProgressMessage'))) {
                doReset();
            }
        }
    }

    // ========================================================================
    // MODAL METHODS
    // ========================================================================

    /**
     * Open the history modal
     * @param {string} [initialTab='events'] - Initial tab to show: 'events', 'cleared', or the id of
     *   a plugin's tab. A plugin tab that is not offered in the open routine falls back to 'events'.
     * @returns {void}
     */
    openModal(initialTab = 'events') {
        if (this.modalOverlay) {
            this.closeModal();
        }

        // Plugin tabs are listed once, here: a tab neither appears nor
        // disappears under the user while the modal is open (it is removed
        // only when its plugin is, see _leavePluginTab).
        const state = this.deps.AppState.get?.();
        this._pluginTabs = getHistoryTabsForRoutine(state, getActiveRoutineId(state));
        const isOwnTab = initialTab === 'events' || initialTab === 'cleared';
        this.activeTab = isOwnTab || this._pluginTabs.some(tab => tab.id === initialTab) ? initialTab : 'events';
        this.isRecreateMode = false;
        this.selectedTasks.clear();

        this.modalOverlay = document.createElement('dialog');
        this.modalOverlay.id = DOM_IDS.HISTORY_MODAL_DIALOG;
        this.modalOverlay.setAttribute('aria-label', getLabel('history.title'));
        this.modalOverlay.setAttribute('aria-modal', 'true');
        this.modalOverlay.style.opacity = '0';
        this.modalOverlay.style.transition = 'opacity 0.2s ease';

        // Get cleared tasks count for badge
        const clearedCount = this._getClearedTasksCount();
        // The tab row appears when there is more than Events to choose from.
        // Cleared Tasks is offered when the routine has any (or was asked for).
        const showClearedTab = clearedCount > 0 || this.activeTab === 'cleared';
        const showTabs = clearedCount > 0 || this._pluginTabs.length > 0;

        this.modalOverlay.innerHTML = `
            <div class="history-modal has-corner-logo">
                <header class="history-header">
                    <h2 class="history-title"><span class="icon" aria-hidden="true">${getSvgIcon('history')}</span> ${getLabel('history.title')}</h2>
                    <button class="history-action-btn history-action-btn--danger">${getLabel('history.clearAll')}</button>
                </header>
                ${showTabs ? `
                <div class="history-tabs" role="tablist" aria-label="${getLabel('history.title')}">
                    <button class="${DOM_CLASSES.HISTORY_TAB}" data-tab="events" role="tab" id="${DOM_IDS.HISTORY_TAB}-events"
                            aria-controls="${DOM_IDS.HISTORY_TABPANEL}" aria-selected="false" tabindex="-1">📜 ${getLabel('history.events')}</button>
                    ${showClearedTab ? `
                    <button class="${DOM_CLASSES.HISTORY_TAB}" data-tab="cleared" role="tab" id="${DOM_IDS.HISTORY_TAB}-cleared"
                            aria-controls="${DOM_IDS.HISTORY_TABPANEL}" aria-selected="false" tabindex="-1">✓ ${getLabel('history.clearedTasks')} <span class="history-tab-badge">${clearedCount}</span></button>
                    ` : ''}
                </div>
                ` : ''}
                <div class="history-modal-content" id="${DOM_IDS.HISTORY_TABPANEL}" role="tabpanel" tabindex="0"></div>
                <div class="history-reset-section">
                    <button class="history-reset-progress-btn">${getLabel('history.resetRoutineProgress')}</button>
                </div>
                <footer class="history-footer">
                    <button class="btn btn-secondary history-cancel-btn">${getLabel('button.cancel')}</button>
                    <button class="btn btn-primary history-confirm-btn">${getLabel('history.recreateSelected', { vars: { count: 0 } })}</button>
                </footer>
                <button class="${DOM_CLASSES.CLOSE_BAR} ${DOM_CLASSES.MODAL_CLOSE_BAR} ${DOM_CLASSES.HISTORY_BACK_BTN}">${getLabel('button.close')}</button>
            </div>
        `;

        // Plugin tabs are built as elements, after the modal's own two.
        const tabList = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_TABS);
        if (tabList) this._pluginTabs.forEach(tab => tabList.appendChild(this._createPluginTabButton(tab)));

        document.body.appendChild(this.modalOverlay);
        this.modalOverlay._previousFocus = document.activeElement;
        installDialogTabWrap(this.modalOverlay);
        this.modalOverlay.showModal();

        // Setup event handlers
        this._setupModalHandlers();

        // Update active tab styling
        this._updateTabStyles();

        // Render content
        this._renderModalContent();

        // The header button belongs to the tab: Clear All for Events, Recreate
        // for Cleared Tasks, none for a plugin's tab.
        this._updateActionButton();

        // Animate in and move focus to the Close bar. It was the first focusable
        // element while it sat in the header as a back arrow; now the first one
        // is Clear All, which focus must not land on by default.
        requestAnimationFrame(() => {
            this.modalOverlay.style.opacity = '1';
            this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_MODAL).style.transform = 'translateY(0)';
            const closeBar = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_BACK_BTN);
            if (closeBar) closeBar.focus();

            // Trigger appropriate guided tour
            this._showTourForTab(this.activeTab);
        });
    }

    /**
     * A plugin's tab button. Built as an element: the icon comes from the icon
     * registry and the name goes in as text.
     * @private
     * @param {Object} tab - A definition from historyTabRegistry.js
     * @returns {HTMLButtonElement}
     */
    _createPluginTabButton(tab) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = DOM_CLASSES.HISTORY_TAB;
        button.dataset.tab = tab.id;
        button.id = `${DOM_IDS.HISTORY_TAB}-${tab.id}`;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', DOM_IDS.HISTORY_TABPANEL);
        button.setAttribute('aria-selected', 'false');
        button.setAttribute('tabindex', '-1');
        const icon = document.createElement('span');
        icon.className = DOM_CLASSES.ICON;
        icon.setAttribute('aria-hidden', 'true');
        icon.appendChild(createIconElement(tab.icon));
        button.append(icon, ` ${getLabel(tab.labelKey)}`);
        return button;
    }

    /**
     * @private
     * @param {string} tab
     * @returns {boolean} True for a plugin's tab, false for Events and Cleared Tasks
     */
    _isPluginTab(tab = this.activeTab) {
        return tab !== 'events' && tab !== 'cleared';
    }

    /**
     * The guided tour that belongs to a tab. A plugin's tab has none.
     * @private
     * @param {string} tab
     */
    _showTourForTab(tab) {
        if (tab === 'cleared') {
            this.deps.showClearedTasksTourNotification?.();
        } else if (tab === 'events') {
            this.deps.showHistoryTourNotification?.();
        }
    }

    /**
     * The plugin behind the tab on screen was removed, or its tab drew nothing:
     * take its button away and show Events.
     * @private
     * @param {string} tabId
     */
    _leavePluginTab(tabId) {
        this._pluginTabs = this._pluginTabs.filter(tab => tab.id !== tabId);
        if (!this.modalOverlay) return;
        const button = [...this.modalOverlay.querySelectorAll(DOM_SELECTORS.HISTORY_TAB)].find(tab => tab.dataset.tab === tabId);
        if (button) {
            const tracked = this._tabHandlers?.find(entry => entry.element === button);
            if (tracked) {
                button.removeEventListener('click', tracked.handler);
                this._tabHandlers = this._tabHandlers.filter(entry => entry !== tracked);
            }
            const hadFocus = button === document.activeElement;
            button.remove();
            if (hadFocus) this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_BACK_BTN)?.focus();
        }
        if (this.activeTab !== tabId) return;
        this.activeTab = 'events';
        this._updateTabStyles();
        this._renderModalContent();
        this._updateActionButton();
    }

    /**
     * Re-render modal content if the modal is currently open.
     * Called by undo/redo to refresh cleared tasks tab without closing.
     */
    refreshIfOpen() {
        if (!this.modalOverlay?.open) return;
        // A plugin's tab redraws from its plugin's state and keeps what the
        // user expanded; drawing it afresh here would reset that.
        if (this._isPluginTab()) {
            refreshHistoryTab(this.activeTab);
            return;
        }
        this._renderModalContent();
    }

    /**
     * Close the history modal
     */
    closeModal() {
        if (!this.modalOverlay) return;

        // Focus is handed back AFTER the dialog leaves the top layer (below):
        // while it is open the page is inert, so focusing the opener here was
        // a silent no-op and focus fell to <body> (Oct 2026 audit).
        const closing = this.modalOverlay;

        // Clean up overlay click handler
        if (this._overlayClickHandler) {
            this.modalOverlay.removeEventListener('click', this._overlayClickHandler);
            this._overlayClickHandler = null;
        }

        // Clean up button handlers
        const backBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_BACK_BTN);
        const actionBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_ACTION_BTN);
        const cancelBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_CANCEL_BTN);
        const confirmBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_CONFIRM_BTN);
        if (this._backBtnHandler) { backBtn?.removeEventListener('click', this._backBtnHandler); this._backBtnHandler = null; }
        if (this._actionBtnHandler) { actionBtn?.removeEventListener('click', this._actionBtnHandler); this._actionBtnHandler = null; }
        if (this._cancelBtnHandler) { cancelBtn?.removeEventListener('click', this._cancelBtnHandler); this._cancelBtnHandler = null; }
        if (this._confirmBtnHandler) { confirmBtn?.removeEventListener('click', this._confirmBtnHandler); this._confirmBtnHandler = null; }
        if (this._tabHandlers) {
            this._tabHandlers.forEach(({ element, handler }) => element.removeEventListener('click', handler));
            this._tabHandlers = null;
        }
        if (this._tabKeyHandler) {
            this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_TABS)?.removeEventListener('keydown', this._tabKeyHandler);
            this._tabKeyHandler = null;
        }
        if (this._contentKeyHandler) {
            this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_MODAL_CONTENT)?.removeEventListener('keydown', this._contentKeyHandler);
            this._contentKeyHandler = null;
        }
        if (this._recurringLinkHandler) {
            this.modalOverlay.querySelector(DOM_SELECTORS.CLEARED_VIEW_RECURRING)?.removeEventListener('click', this._recurringLinkHandler);
            this._recurringLinkHandler = null;
        }
        // A plugin's tab is no longer on screen: its plugin stops redrawing it.
        hideHistoryTab(this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_MODAL_CONTENT));

        this.modalOverlay.style.opacity = '0';
        this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_MODAL).style.transform = 'translateY(20px)';

        setTimeout(() => {
            if (closing.open) closing.close();
            closing.remove();
            if (this.modalOverlay === closing) this.modalOverlay = null;
            this.isRecreateMode = false;
            this.selectedTasks.clear();
            restoreFocusAfterClose(closing, { fallbacks: [document.getElementById(DOM_IDS.HISTORY_BTN)] });
        }, 200);
    }

    /**
     * Setup modal event handlers
     * @private
     */
    _setupModalHandlers() {
        if (!this.modalOverlay) return;

        // Back button (store handler for cleanup)
        const backBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_BACK_BTN);
        this._backBtnHandler = () => {
            if (this.isRecreateMode) {
                this.isRecreateMode = false;
                this.selectedTasks.clear();
                this._renderModalContent();
                this._updateFooterVisibility();
                this._updateActionButton();
            } else {
                this.closeModal();
            }
        };
        backBtn?.addEventListener('click', this._backBtnHandler);

        // Action button (Clear All / Recreate) - store handler for cleanup
        const actionBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_ACTION_BTN);
        this._actionBtnHandler = () => {
            if (this.activeTab === 'events') {
                // Clear history
                const confirmModal = this.deps.showConfirmationModal;
                if (confirmModal) {
                    confirmModal({
                        title: getLabel('modal.clearHistoryTitle'),
                        message: getLabel('modal.clearHistoryMessage'),
                        confirmText: getLabel('modal.clearHistoryConfirm'),
                        cancelText: getLabel('button.cancel'),
                        callback: (confirmed) => {
                            if (confirmed) this.clearHistory();
                        }
                    });
                } else {
                    if (confirm(getLabel('modal.clearHistoryMessage'))) {
                        this.clearHistory();
                    }
                }
            } else if (this.activeTab === 'cleared') {
                // Enter recreate mode
                this.isRecreateMode = true;
                this._renderModalContent();
                this._updateFooterVisibility();
                this._updateActionButton();
            }
        };
        actionBtn?.addEventListener('click', this._actionBtnHandler);

        // Tab buttons - store handlers for cleanup
        this._tabHandlers = [];
        this.modalOverlay.querySelectorAll(DOM_SELECTORS.HISTORY_TAB).forEach(tab => {
            const handler = () => {
                const newTab = tab.dataset.tab;
                if (newTab !== this.activeTab) {
                    // Remove existing tour notifications before switching tabs
                    // (not just hide — fully remove from DOM to prevent stacking)
                    this.modalOverlay?.querySelectorAll(DOM_SELECTORS.NOTIFICATION_SHOW)
                        .forEach(n => n.remove());

                    this.activeTab = newTab;
                    this.isRecreateMode = false;
                    this.selectedTasks.clear();
                    this._updateTabStyles();
                    this._renderModalContent();
                    this._updateFooterVisibility();
                    this._updateActionButton();

                    // Trigger appropriate tour for the new tab
                    this._showTourForTab(newTab);
                }
            };
            this._tabHandlers.push({ element: tab, handler });
            tab.addEventListener('click', handler);
        });

        // Arrow key navigation for tabs (Left/Right to switch)
        const tabContainer = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_TABS);
        if (tabContainer) {
            this._tabKeyHandler = (event) => {
                if (handleHorizontalArrowNav(event, tabContainer, DOM_SELECTORS.HISTORY_TAB, { wrap: true })) {
                    // Activate the newly focused tab
                    const focusedTab = document.activeElement;
                    if (focusedTab?.dataset?.tab && focusedTab.dataset.tab !== this.activeTab) {
                        this.activeTab = focusedTab.dataset.tab;
                        this.isRecreateMode = false;
                        this.selectedTasks.clear();
                        this._updateTabStyles();
                        this._renderModalContent();
                        this._updateFooterVisibility();
                        this._updateActionButton();
                    }
                }
            };
            tabContainer.addEventListener('keydown', this._tabKeyHandler);
        }

        // Arrow key navigation for event/entry list (Up/Down)
        const contentArea = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_MODAL_CONTENT);
        if (contentArea) {
            this._contentKeyHandler = (event) => {
                // Navigate history events
                handleVerticalArrowNav(event, contentArea, DOM_SELECTORS.HISTORY_EVENT);
                // Navigate cleared entries
                handleVerticalArrowNav(event, contentArea, DOM_SELECTORS.CLEARED_ENTRY);
            };
            contentArea.addEventListener('keydown', this._contentKeyHandler);
        }

        // Footer cancel button - store handler for cleanup
        const cancelBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_CANCEL_BTN);
        this._cancelBtnHandler = () => {
            this.isRecreateMode = false;
            this.selectedTasks.clear();
            this._renderModalContent();
            this._updateFooterVisibility();
            this._updateActionButton();
        };
        cancelBtn?.addEventListener('click', this._cancelBtnHandler);

        // Footer confirm button - store handler for cleanup
        const confirmBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_CONFIRM_BTN);
        this._confirmBtnHandler = () => {
            this._recreateSelectedTasks();
        };
        confirmBtn?.addEventListener('click', this._confirmBtnHandler);

        // Reset routine progress button
        const resetProgressBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_RESET_PROGRESS_BTN);
        if (resetProgressBtn) {
            const safeAdd = this.deps.safeAddEventListener || ((el, evt, fn) => el.addEventListener(evt, fn));
            safeAdd(resetProgressBtn, 'click', () => {
                this._resetRoutineProgress();
            });
        }

        // Click outside to close (store handler for cleanup in closeModal)
        this._overlayClickHandler = (e) => {
            if (e.target === this.modalOverlay && !isClickOnNotification(e)) {
                this.closeModal();
            }
        };
        this.modalOverlay.addEventListener('click', this._overlayClickHandler);

        // Native dialog cancel event (ESC key)
        this.modalOverlay.addEventListener('cancel', (e) => {
            e.preventDefault();
            if (this.isRecreateMode) {
                this.isRecreateMode = false;
                this.selectedTasks.clear();
                this._renderModalContent();
                this._updateFooterVisibility();
                this._updateActionButton();
            } else {
                this.closeModal();
            }
        });
    }

    /**
     * Render modal content based on active tab
     * @private
     */
    _renderModalContent() {
        const content = this.modalOverlay?.querySelector(DOM_SELECTORS.HISTORY_MODAL_CONTENT);
        if (!content) return;

        if (this._isPluginTab()) {
            this._renderPluginTabContent(content);
            return;
        }
        hideHistoryTab(content);
        if (this.activeTab === 'cleared') {
            this._renderClearedTasksContent(content);
        } else {
            this._renderEventsContent(content);
        }
    }

    /**
     * Hand the panel to the plugin whose tab is active. The plugin draws its
     * own content (historyTabRegistry.js); when it cannot, Events is shown.
     * @private
     * @param {HTMLElement} content - The tab panel
     */
    _renderPluginTabContent(content) {
        const tabId = this.activeTab;
        const state = this.deps.AppState.get?.();
        const drawn = showHistoryTab(tabId, content, {
            routineId: getActiveRoutineId(state),
            onRemoved: () => this._leavePluginTab(tabId)
        });
        if (!drawn) this._leavePluginTab(tabId);
    }

    /**
     * Render events tab content
     * @private
     */
    _renderEventsContent(content) {
        const events = this.getHistory();

        if (events.length === 0) {
            content.innerHTML = `
                <div class="history-empty-state">
                    <div class="history-empty-emoji">📜</div>
                    <p class="history-empty-text">${getLabel('history.noHistoryYet')}</p>
                    <p class="history-empty-hint">${getLabel('history.noHistoryHint')}</p>
                </div>
            `;
            return;
        }

        // Group events by date
        const groups = this._groupEventsByDate(events);

        let html = '';
        for (const [label, groupEvents] of Object.entries(groups)) {
            html += `
                <div class="history-group">
                    <h3 class="history-group-heading">${label}</h3>
                    ${groupEvents.map(evt => this._renderEvent(evt)).join('')}
                </div>
            `;
        }

        // Show achievement note if any cleared task events exist
        const hasClearedEvents = events.some(evt => evt.type === 'tasks_cleared' || evt.type === 'tasks_removed_on_reset');
        if (hasClearedEvents) {
            html += `
                <p class="history-achievement-note">${getLabel('taskOptions.achievementNote')}</p>
            `;
        }

        content.innerHTML = html;
    }

    /**
     * Render cleared tasks tab content
     * @private
     */
    _renderClearedTasksContent(content) {
        const clearedData = this._getClearedTasks();
        const entries = clearedData.entries || [];

        if (entries.length === 0) {
            content.innerHTML = `
                <div class="history-empty-state">
                    <div class="history-empty-emoji">✓</div>
                    <p class="history-empty-text">${getLabel('history.noClearedTasks')}</p>
                    <p class="history-empty-hint">${getLabel('history.noClearedHint')}</p>
                </div>
            `;
            return;
        }

        const html = entries.map(entry => this._renderClearedEntry(entry)).join('');

        // Add recurring tasks note below entries
        const state = this.deps.AppState.get?.();
        const activeCycleId = getActiveRoutineId(state);
        const activeCycle = activeCycleId ? getRoutine(state, activeCycleId) : null;
        const hasRecurring = Object.keys(activeCycle?.recurringTemplates || {}).length > 0;
        const recurringNote = `
            <div class="history-recurring-note">
                <span class="history-recurring-note-icon icon" aria-hidden="true">${getSvgIcon('repeat')}</span>
                ${getLabel('history.recurringNote')}
                ${hasRecurring ? `<br><a href="#" class="cleared-view-recurring">${getLabel('history.viewRecurring')}</a>` : ''}
            </div>
        `;

        content.innerHTML = html + recurringNote;

        // Wire recurring panel link if present
        const recurringLink = content.querySelector(DOM_SELECTORS.CLEARED_VIEW_RECURRING);
        if (recurringLink) {
            this._recurringLinkHandler = (e) => {
                e.preventDefault();
                this.closeModal();
                const recurringBtn = document.getElementById(DOM_IDS.RECURRING_INFO_LINK);
                if (recurringBtn) recurringBtn.click();
            };
            recurringLink.addEventListener('click', this._recurringLinkHandler);
        }

        // Setup click handlers for entries in recreate mode
        if (this.isRecreateMode) {
            content.querySelectorAll(DOM_SELECTORS.CLEARED_ENTRY).forEach(el => {
                const toggle = () => {
                    const id = el.dataset.id;
                    const checkbox = el.querySelector('span');
                    const nowSelected = !this.selectedTasks.has(id);

                    if (nowSelected) this.selectedTasks.add(id);
                    else this.selectedTasks.delete(id);

                    el.classList.toggle(DOM_CLASSES.SELECTED, nowSelected);
                    // The tick is decorative (aria-hidden); aria-checked is what
                    // actually carries the state to assistive tech.
                    if (checkbox) checkbox.textContent = nowSelected ? '✓' : '';
                    el.setAttribute('aria-checked', String(nowSelected));
                    this._updateConfirmButton();
                };

                el.addEventListener('click', toggle);
                // A focusable <div> does not fire click from the keyboard, so a
                // click-only handler left this entirely inoperable without a
                // pointer — measured: Enter and Space both did nothing while the
                // mouse worked. Arrow-key navigation between entries already
                // existed, which is what made the gap easy to miss.
                el.addEventListener('keydown', (event) => {
                    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
                        event.preventDefault(); // Space would otherwise scroll the panel
                        toggle();
                    }
                });
            });
        }
    }

    /**
     * Render a single cleared task entry
     * @private
     */
    _renderClearedEntry(entry) {
        const isSelected = this.selectedTasks.has(entry.id);
        const date = new Date(entry.clearedAt);
        const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
        const timeStr = formatTimeOfDay(date, { hour: '2-digit', minute: '2-digit' });

        return `
            <div class="cleared-entry ${isSelected ? 'selected' : ''} ${this.isRecreateMode ? 'selectable' : ''}"
                 data-id="${this._escapeAttr(entry.id)}"
                 tabindex="0"
                 ${this.isRecreateMode
                     ? `role="checkbox" aria-checked="${isSelected}" aria-label="${this._escapeAttr(entry.taskText)}"`
                     : ''}>
                ${this.isRecreateMode ? `
                    <span class="cleared-entry-checkbox" aria-hidden="true">${isSelected ? '✓' : ''}</span>
                ` : ''}
                <div class="cleared-entry-content">
                    <div class="cleared-entry-text">${this._escapeHtml(entry.taskText)}</div>
                    <div class="cleared-entry-metadata">
                        <span>${dateStr} ${timeStr}</span>
                        ${hasPriority(entry) ? (() => { const safeColor = getLevelColor(getPriorityLevel(entry), DEFAULT_PRIORITY_SWATCHES) || ''; return `<span class="cleared-entry-priority">${getLabel('history.highPriority')} <span class="history-priority-dot" style="background:${safeColor || 'var(--color-error)'};" aria-hidden="true"></span></span>`; })() : ''}
                        ${entry.dueDate ? `<span class="cleared-entry-due-date">${getLabel('history.hasDueDate')} ${(parseDateAsLocal(entry.dueDate) || new Date(entry.dueDate)).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>` : ''}
                        ${entry.remindersEnabled ? `<span class="cleared-entry-reminders">${getLabel('history.hasReminders')}</span>` : ''}
                        ${entry.recurring ? `<span class="cleared-entry-recurring">${getLabel('history.isRecurring')}</span>` : ''}
                        ${entry.clearedInMode ? `<span class="cleared-entry-mode">${entry.clearedInMode === 'todo' ? getLabel('history.clearedInToDoMode') : getLabel('history.clearedInCycleMode')}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Group events by date (Today, Yesterday, Earlier)
     * @private
     */
    _groupEventsByDate(events) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        // Midnight a calendar day back, not 24 hours back — the day the clocks
        // change is 23 or 25 hours long.
        const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();

        const groups = {
            [getLabel('history.dateToday')]: [],
            [getLabel('history.dateYesterday')]: [],
            [getLabel('history.dateEarlier')]: []
        };
        const todayKey = getLabel('history.dateToday');
        const yesterdayKey = getLabel('history.dateYesterday');
        const earlierKey = getLabel('history.dateEarlier');

        for (const event of events) {
            const eventDate = new Date(event.timestamp);
            const eventDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate()).getTime();

            if (eventDay >= today) {
                groups[todayKey].push(event);
            } else if (eventDay >= yesterday) {
                groups[yesterdayKey].push(event);
            } else {
                groups[earlierKey].push(event);
            }
        }

        // Remove empty groups
        for (const key of Object.keys(groups)) {
            if (groups[key].length === 0) {
                delete groups[key];
            }
        }

        return groups;
    }

    /**
     * Render the names of tasks a To-Do mode clear removed.
     *
     * Returns '' for events logged before this shipped, so old history keeps
     * rendering its plain count rather than showing an empty list.
     *
     * @param {Object} details - Event details
     * @returns {string} HTML fragment, or ''
     * @private
     */
    _renderClearedNames(details) {
        const shown = Array.isArray(details?.clearedNames) ? details.clearedNames : [];
        if (shown.length === 0) return '';

        const listed = shown.map(n => this._escapeHtml(n)).join(', ');
        const remainder = (details.tasksCleared ?? shown.length) - shown.length;
        const more = remainder > 0
            ? this._escapeHtml(getLabel('history.andMoreTasks', { vars: { count: remainder } }))
            : '';
        const tail = [listed, more].filter(Boolean).join(', ');
        const label = details._clearedLabel || getLabel('history.clearedTaskNames');

        return `<div class="history-completion-split">`
             + `<div class="history-completion-line">`
             + `<span class="history-completion-label">${this._escapeHtml(label)}</span>`
             + `<span class="history-completion-names">${tail}</span>`
             + `</div></div>`;
    }

    /**
     * Render the manual-vs-button breakdown for a cycle completed with unchecked
     * tasks. Returns '' for ordinary completions, which carry no breakdown.
     *
     * Counts are exact; the name lists are capped at capture time
     * (LIMITS.HISTORY_EVENT_TASK_NAMES) because task text is user data and 100
     * history events holding every name would outgrow the storage quota. Where
     * the list is short, "+N more" reports the remainder.
     *
     * Every task name goes through _escapeHtml — this builds an HTML string and
     * the names are user input.
     *
     * @param {Object} details - Event details
     * @returns {string} HTML fragment, or '' when there is nothing to show
     * @private
     */
    _renderCompletionSplit(details) {
        if (!details || details.autoCount === undefined) return '';

        const line = (labelText, count, names) => {
            if (!count) return '';
            const shown = Array.isArray(names) ? names : [];
            const listed = shown.map(n => this._escapeHtml(n)).join(', ');
            const remainder = count - shown.length;
            const more = remainder > 0
                ? getLabel('history.andMoreTasks', { vars: { count: remainder } })
                : '';
            const tail = [listed, this._escapeHtml(more)].filter(Boolean).join(', ');
            return `<div class="history-completion-line">`
                 + `<span class="history-completion-label">${this._escapeHtml(labelText)} (${count})</span>`
                 + (tail ? `<span class="history-completion-names">${tail}</span>` : '')
                 + `</div>`;
        };

        // All-or-nothing cases collapse to ONE summary line. Listing 20 names to
        // say "the button did all of them" is the same sentence written 20 times,
        // and the names add nothing the count does not already carry.
        const summary = (text) =>
            `<div class="history-completion-split">`
          + `<div class="history-completion-line">`
          + `<span class="history-completion-label">${this._escapeHtml(text)}</span>`
          + `</div></div>`;

        if (details.manualCount === 0 && details.autoCount > 0) {
            return summary(details._allByButtonLabel || getLabel('history.allByButton', {
                vars: {
                    count: details.autoCount,
                    noun: getLabel('noun.task', { count: details.autoCount }),
                    action: getLabel('action.completeCycle')
                }
            }));
        }
        if (details.autoCount === 0 && details.manualCount > 0) {
            return summary(details._allCheckedOffLabel || getLabel('history.allCheckedOff', {
                vars: {
                    count: details.manualCount,
                    noun: getLabel('noun.task', { count: details.manualCount })
                }
            }));
        }

        const checkedLabel = details._checkedLabel || getLabel('history.checkedByYou');
        const buttonLabel = details._buttonLabel || getLabel('history.completedByButton', {
            vars: { action: getLabel('action.completeCycle') }
        });

        const body = line(checkedLabel, details.manualCount, details.manualNames)
                   + line(buttonLabel, details.autoCount, details.autoNames);

        return body ? `<div class="history-completion-split">${body}</div>` : '';
    }

    /**
     * Render a single event
     * @private
     */
    _renderEvent(event) {
        const icons = {
            'cycle_completed': '🔄',
            'tasks_cleared': '✓',
            'cycle_reset': '🔁',
            'achievement_unlocked': '🏆',
            'task_added': '➕',
            'task_deleted': '🗑️',
            'task_edited': '✏️',
            'recurring_tasks_removed': '🔁',
            'recurring_tasks_returned': '🔁',
            'recurring_tasks_unchecked': '🔁',
            'tasks_removed_on_reset': getSvgIcon('broom-color'),   // an SVG: 🧹 is an empty box on older devices
            'tasks_auto_unchecked': '⏰',
            'task_priority_set': '⚠️',
            'task_priority_removed': '➖',
            'task_priority_color_changed': '🎨',
            'theme_changed': '🎨',
            'undo': '↩️',
            'redo': '↪️'
        };

        const labels = {
            'cycle_completed': getLabel('history.cycleCompleted'),
            'tasks_cleared': getLabel('history.tasksCleared'),
            'cycle_reset': getLabel('history.cycleReset'),
            'achievement_unlocked': getLabel('history.achievementUnlocked'),
            'task_added': getLabel('history.taskAdded'),
            'task_deleted': getLabel('history.taskDeleted'),
            'task_edited': getLabel('history.taskEdited'),
            'recurring_tasks_removed': getLabel('history.recurringTasksRemoved'),
            'recurring_tasks_returned': getLabel('history.recurringTasksReturned'),
            'recurring_tasks_unchecked': getLabel('history.recurringTasksUnchecked'),
            'tasks_removed_on_reset': getLabel('history.tasksRemovedOnReset'),
            'tasks_auto_unchecked': getLabel('history.tasksAutoUnchecked'),
            'task_priority_set': getLabel('history.taskPrioritySet'),
            'task_priority_removed': getLabel('history.taskPriorityRemoved'),
            'task_priority_color_changed': getLabel('history.taskPriorityColorChanged'),
            'theme_changed': getLabel('history.themeChanged'),
            'undo': getLabel('history.undo'),
            'redo': getLabel('history.redo')
        };

        const eventDate = new Date(event.timestamp);
        const dateStr = eventDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
        const timeStr = formatTimeOfDay(eventDate, { hour: '2-digit', minute: '2-digit' });
        const time = `${dateStr} ${timeStr}`;

        let detailText = '';
        if (event.details) {
            if (event.type === 'tasks_auto_unchecked' && event.details.uncheckedCount !== undefined) {
                // Type-specific, so first (the priority-dot lesson below). The
                // daily auto-uncheck writes this itself (dailyResetManager), with
                // its words snapshotted in the routine's theme.
                const count = event.details.uncheckedCount;
                detailText = this._escapeHtml(getLabel('history.autoUncheckedDetail', {
                    vars: {
                        count,
                        taskWord: event.details._taskNoun || getLabel('noun.task', { count }),
                        time: event.details.time || ''
                    }
                }));
            } else if (event.details.cycleCount !== undefined) {
                const cycleNoun = this._escapeHtml(event.details._cycleNoun) || getLabel('noun.cycle', { count: 1 });
                const capitalized = cycleNoun.charAt(0).toUpperCase() + cycleNoun.slice(1);
                detailText = `${capitalized} #${event.details.cycleCount}`;
                detailText += this._renderCompletionSplit(event.details);
            } else if (event.details.tasksCleared !== undefined) {
                const taskNoun = this._escapeHtml(event.details._taskNoun) || getLabel('noun.task', { count: event.details.tasksCleared });
                detailText = `${event.details.tasksCleared} ${taskNoun}`;
                // Appended INSIDE this branch, not added as a new one below: a
                // tasks_cleared event always defines tasksCleared, so a later
                // `else if (clearedNames)` branch could never be reached. Same
                // trap as the priority-dot bug noted below.
                detailText += this._renderClearedNames(event.details);
            } else if (event.details.achievementId) {
                 detailText = this._escapeHtml(event.details.achievementName || event.details.achievementId);
            } else if (event.details.oldName !== undefined) {
                detailText = `${this._escapeHtml(event.details.oldName)} → ${this._escapeHtml(event.details.newName)}`;
            } else if (event.type === 'task_priority_set' && event.details.taskName !== undefined) {
                // Type-specific branches MUST precede the generic taskName one:
                // taskCRUD always logs taskName, so anything below that branch
                // is unreachable for events that carry it. Until v2.371 these
                // two sat below it and the priority dot never rendered
                // (features-review finding, Aug 2026).
                // The event carries the LEVEL; the dot shows the level's default swatch.
                const safeColor = getLevelColor(event.details.priority, DEFAULT_PRIORITY_SWATCHES) || COLORS.PRIORITY_DEFAULT;
                detailText = `${this._escapeHtml(event.details.taskName)} <span class="history-priority-dot" style="background:${safeColor};" aria-hidden="true"></span>`;
            } else if (event.type === 'task_priority_removed' && event.details.taskName !== undefined) {
                detailText = this._escapeHtml(event.details.taskName);
            } else if (event.details.taskName !== undefined) {
                detailText = this._escapeHtml(event.details.taskName);
            } else if (event.details.taskNames !== undefined) {
                const count = event.details.count ?? event.details.taskNames.length;
                const names = event.details.taskNames.map(n => this._escapeHtml(n)).join(', ');
                const taskNounPlural = this._escapeHtml(event.details._taskNoun) || getLabel('noun.task', { count });
                detailText = `${count} ${taskNounPlural}: ${names}`;
            } else if (event.details.themeName !== undefined) {
                detailText = this._escapeHtml(event.details.themeName);
            } else if (event.details.description !== undefined) {
                // undo/redo events carry a human description of what was
                // un/re-done ("Mode changed", "2 changes"); it was passed by
                // both call sites but discarded here for lack of a branch.
                // LAST in the chain on purpose: it is the generic fallback,
                // and specific branches must stay above it (see the
                // priority-dot lesson right above).
                detailText = this._escapeHtml(event.details.description);
            }
        }

        return `
            <div class="history-event" tabindex="0">
                <span class="history-event-icon">${this._escapeHtml(event.details?._eventIcon) || icons[event.type] || '📌'}</span>
                <div class="history-event-content">
                    <div class="history-event-title">${this._escapeHtml(event.details?._eventLabel) || labels[event.type] || this._escapeHtml(event.type)}</div>
                    ${detailText ? `<div class="history-event-details">${detailText}</div>` : ''}
                </div>
                <span class="history-event-timestamp">${time}</span>
            </div>
        `;
    }

    // ========================================================================
    // HELPER METHODS
    // ========================================================================

    /**
     * Get cleared tasks count for the current routine
     * @private
     * @returns {number}
     */
    _getClearedTasksCount() {
        if (!this.deps.clearedTasksManager) return 0;
        const data = this.deps.clearedTasksManager.getClearedTasks();
        return data?.entries?.length || 0;
    }

    /**
     * Get cleared tasks data for the current routine
     * @private
     * @returns {Object} { entries: [], totalCleared: 0 }
     */
    _getClearedTasks() {
        if (!this.deps.clearedTasksManager) {
            return { entries: [], totalCleared: 0 };
        }
        return this.deps.clearedTasksManager.getClearedTasks();
    }

    /**
     * Update tab styling to show active tab
     * @private
     */
    _updateTabStyles() {
        if (!this.modalOverlay) return;

        this.modalOverlay.querySelectorAll(DOM_SELECTORS.HISTORY_TAB).forEach(tab => {
            const isActive = tab.dataset.tab === this.activeTab;
            tab.classList.toggle(DOM_CLASSES.ACTIVE, isActive);
            // The active class alone was the ONLY signal of which tab is current,
            // so a screen reader could not tell Events from Cleared Tasks. Roving
            // tabindex matches the arrow-key navigation this container already
            // has: one stop for the group, arrows to move within it.
            tab.setAttribute('aria-selected', String(isActive));
            tab.setAttribute('tabindex', isActive ? '0' : '-1');
        });
        const panel = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_MODAL_CONTENT);
        const activeTab = [...this.modalOverlay.querySelectorAll(DOM_SELECTORS.HISTORY_TAB)].find(tab => tab.dataset.tab === this.activeTab);
        if (panel && activeTab?.id) panel.setAttribute('aria-labelledby', activeTab.id);
    }

    /**
     * Update footer visibility based on mode
     * @private
     */
    _updateFooterVisibility() {
        if (!this.modalOverlay) return;

        const footer = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_FOOTER);
        if (footer) {
            footer.classList.toggle(DOM_CLASSES.VISIBLE, this.isRecreateMode);
        }
    }

    /**
     * Update action button text based on tab and mode
     * @private
     */
    _updateActionButton() {
        if (!this.modalOverlay) return;

        const actionBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_ACTION_BTN);
        if (!actionBtn) return;

        if (this.activeTab === 'events') {
            actionBtn.textContent = getLabel('history.clearAll');
            actionBtn.className = 'history-action-btn history-action-btn--danger';
            actionBtn.hidden = false;
        } else if (this.activeTab === 'cleared') {
            if (this.isRecreateMode) {
                actionBtn.hidden = true;
            } else {
                actionBtn.textContent = getLabel('history.recreateTasks');
                actionBtn.className = 'history-action-btn history-action-btn--primary';
                actionBtn.hidden = false;
            }
        } else {
            // A plugin's tab brings its own controls; Clear All is about events.
            actionBtn.hidden = true;
        }
    }

    /**
     * Update confirm button with selected count
     * @private
     */
    _updateConfirmButton() {
        if (!this.modalOverlay) return;

        const confirmBtn = this.modalOverlay.querySelector(DOM_SELECTORS.HISTORY_CONFIRM_BTN);
        if (confirmBtn) {
            const count = this.selectedTasks.size;
            confirmBtn.textContent = getLabel('history.recreateSelected', { vars: { count } });
            confirmBtn.disabled = count === 0;
        }
    }

    /**
     * Recreate selected tasks from cleared list
     * @private
     */
    async _recreateSelectedTasks() {
        if (this.selectedTasks.size === 0) return;

        const addTask = this.deps.addTask;

        if (!addTask || typeof addTask !== 'function') {
            console.error('❌ HistoryManager: addTask not available');
            this.deps.showNotification(getLabel('notify.recreateUnavailable'), 'error');
            return;
        }

        const clearedData = this._getClearedTasks();
        const entries = clearedData.entries || [];
        const toRecreate = entries.filter(e => this.selectedTasks.has(e.id));

        let created = 0;
        const createdIds = [];
        for (const entry of toRecreate) {
            try {
                const recreateOptions = {
                    priority: getPriorityLevel(entry)
                };
                // Restore preserved attributes (backward-compatible with older entries)
                if (entry.dueDate) {
                    recreateOptions.dueDate = entry.dueDate;
                    recreateOptions.dueTime = entry.dueTime || null;
                }
                if (entry.remindersEnabled) recreateOptions.remindersEnabled = true;
                // Pass the per-mode map only — createOrUpdateTaskData reads it for
                // the current mode
                const entryAutoClear = getAutoClearSettings(entry);
                if (entryAutoClear) recreateOptions.autoClear = structuredClone(entryAutoClear);
                if (entry.recurring) recreateOptions.recurring = true;
                if (entry.recurringSettings) recreateOptions.recurringSettings = structuredClone(entry.recurringSettings);

                const result = await addTask(entry.taskText, recreateOptions);

                if (result) {
                    created++;
                    // addTask resolves with the rendered row (taskCRUD.addTaskImpl); older
                    // callers may get the task record — take the id either way.
                    const newId = result?.dataset?.taskId ?? result?.id;
                    if (newId) createdIds.push(newId);
                    // Note: Entry stays in cleared list as historical record
                    // Recreate ≠ Restore - we're creating a new task, not undoing the clear
                } else {
                    console.warn('⚠️ HistoryManager: addTask returned falsy value');
                }
            } catch (err) {
                console.error('❌ HistoryManager: Failed to recreate task:', err);
            }
        }

        if (created > 0) {
            this.deps.showNotification(
                getLabel('notify.tasksRecreated', { vars: { count: created } }),
                'success'
            );
            // The tasks went into a list the user cannot see from here: close
            // History, go to the Routine tab, scroll to and flash the new rows.
            this.isRecreateMode = false;
            this.selectedTasks.clear();
            this.closeModal();
            landOnTasks(createdIds, { showTaskView: this.deps.showTaskView });
            return;
        }
        this.deps.showNotification(getLabel('notify.clearedRecreateFailed'), 'warning');

        // Reset state and refresh
        this.isRecreateMode = false;
        this.selectedTasks.clear();

        // Check if there are any cleared tasks left
        const newCount = this._getClearedTasksCount();
        if (newCount === 0) {
            // No more cleared tasks, switch to events tab
            this.activeTab = 'events';
        }

        this._renderModalContent();
        this._updateFooterVisibility();
        this._updateActionButton();

        // Re-render the entire modal to update/remove the tabs if needed
        if (newCount === 0) {
            this.closeModal();
            this.openModal('events');
        }
    }

    /**
     * Escape HTML special characters
     * @private
     * @param {string} text
     * @returns {string}
     */
    /**
     * Escape for an HTML ATTRIBUTE value. _escapeHtml is a text-node escaper
     * (textContent → innerHTML) and leaves quotes alone, which is fine between
     * tags and wrong inside `attr="…"`. Imported backups can carry any string
     * as an entry id, and that id used to land in data-id raw (Oct 2026).
     * @param {*} value
     * @returns {string}
     */
    _escapeAttr(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[ch]);
    }

    _escapeHtml(text) {
        if (text == null) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// ============================================================================
// INITIALIZATION
// ============================================================================

let instance = null;

/**
 * Initialize the history manager
 * @param {Object} deps - Dependencies
 * @returns {HistoryManager}
 */
export function initHistoryManager(deps = {}) {
    if (!instance) {
        instance = new HistoryManager(deps);
    }
    return instance;
}

/**
 * Get the history manager instance
 * @returns {HistoryManager|null}
 */
export function getHistoryManager() {
    return instance;
}

