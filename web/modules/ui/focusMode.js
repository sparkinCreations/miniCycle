/**
 * Focus Mode Module (DI-Pure)
 *
 * Provides a distraction-free view by hiding UI chrome (header, footer,
 * navigation, help window) while keeping the task list and progress bar.
 *
 * State is persisted to AppState (state.settings.focusModeActive) so
 * focus mode survives page reloads.
 *
 * Pattern: Simple Instance
 * - Single responsibility (focus mode toggle)
 * - Optional dependencies via diBase.js
 *
 * @module ui/focusMode
 */

import { createDIModule, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_CLASSES, DOM_SELECTORS, UI_TIMEOUTS, EVENTS, Z_INDEX, LAYOUT_CHANGES, ROUTINE_OPEN_VIEW, LABEL_BINDING } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { bindLabel } from '../labels/labelBinding.js';
import { getIcon, setIconText } from '../utils/icons.js';
import { getActiveRoutine, getActiveRoutineId, getRoutine, getRoutineOpenView } from '../utils/cycleMode.js';
import { isTextEntryTarget } from '../utils/keyboardNav.js';
import { replayAnimationClass } from '../utils/motionPreference.js';
import { animateDialogClose } from '../utils/dialogClose.js';
import { inputBarToggleLabel } from '../labels/themeWords.js';
import { MODE_PICKER_ICONS } from '../routine/modePicker.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('FocusMode', {
    showNotification: optional(null),
    safeAddEventListener: optional(null),
    AppState: optional(null),
    clearAllTasks: optional(null),
    deleteAllTasks: optional(null),
    switchMiniCycle: optional(null),
    createNewMiniCycle: optional(null),
    // Focus task panel (deferred module): loaded on focus-mode entry;
    // showTaskView returns the carousel to Routine when exiting while
    // the Task panel is active (FOCUS_TASK_VIEW_PLAN D7)
    ensureModuleLoaded: optional(null),
    showTaskView: optional(null),
    // Help window: one-line tip when the pointer rests on the exit button
    showFocusExitTip: optional(null),
    // The Themes item shows once a theme beyond Classic is unlocked
    vocabThemeManager: optional(null),
    getElementById: optional((id) => document.getElementById(id)),
    querySelector: optional((sel) => document.querySelector(sel)),
    getBody: optional(() => document.body),
});

/**
 * Set dependencies for FocusMode (call before initFocusMode)
 * @param {Object} dependencies
 * @returns {void}
 */
export function setFocusModeDependencies(dependencies) {
    di.setDependencies(dependencies);
}

// ============================================================================
// FOCUS MODE CLASS
// ============================================================================

let focusModeInstance = null;

/**
 * Implements focus mode, which hides UI chrome (header, footer,
 * navigation, help window) to reduce visual clutter while keeping
 * the task list and progress bar visible.
 */
export class FocusMode {
    constructor() {
        this._active = false;
        this._button = null;
        this._progressRow = null;
        this._clickHandler = null;
        this._keyHandler = null;
        this._escapeArmedAt = 0;
        this._escapeHint = null;
        this._undoRedoOriginalParent = null;
        this._undoRedoNextSibling = null;
        /** @type {HTMLElement|null} Control that opened focus view; focus returns here on exit. */
        this._focusReturnEl = null;
        this._navDotsOriginalParent = null;
        this._navDotsNextSibling = null;
        this._menuBtn = null;
        this._menu = null;
        this._menuOpen = false;
        this._menuBtnHandler = null;
        this._exitBtn = null;
        this._exitBtnHandler = null;
        this._exitHoverEnterHandler = null;
        this._exitHoverLeaveHandler = null;
        this._exitFocusHandler = null;
        this._exitBlurHandler = null;
        this._exitHoverTimer = null;
        this._panelChangeHandler = null;
        /** Focus View's fixed Complete Cycle / Clear button — its own element. */
        this._actionBtn = null;
        this._actionClickHandler = null;
        this._menuClickHandler = null;
        this._menuOutsideClickHandler = null;
        this._modeItem = null;
        this._routinesItem = null;
        this._inputBarItem = null;
        this._themesItem = null;
        this._modeModal = null;
        this._modeHeading = null;   // its title, re-iconed for the current mode (_setModeModalTitle)
        this._modeModalOpen = false;
        this._modeRadioHandler = null;
        this._modeBackdropHandler = null;
        this._modeCancelHandler = null;
        this._modeClosedHandler = null;
        this._modeDoneHandler = null;
        this._modeFocusReturnTarget = null;
        this._emptyStateHint = null;
        this.initialized = false;
    }

    get deps() {
        return di.resolve();
    }

    /**
     * Initialize focus mode — create button and attach listeners.
     */
    init() {
        if (this.initialized) return;

        this._createButton();
        this._createActionButton();
        this._createMenu();
        this._createExitButton();
        this._injectEmptyStateHint();
        this._attachListeners();
        this.initialized = true;

        // Restore persisted focus mode state
        const state = this.deps.AppState?.get?.();
        if (state?.settings?.focusModeActive) {
            this.activate(true, true); // silent + restoring
        }
    }

    /**
     * Create the focus mode toggle button and insert it into the DOM.
     * Button is absolutely positioned inside #task-view so it never
     * affects layout flow of any child container.
     */
    _createButton() {
        const taskView = this.deps.getElementById(DOM_IDS.TASK_VIEW);
        if (!taskView) {
            console.warn('FocusMode: task-view not found');
            return;
        }

        // Create focus button
        this._button = document.createElement('button');
        this._button.id = DOM_IDS.FOCUS_MODE_BTN;
        this._button.className = DOM_CLASSES.FOCUS_MODE_BTN;
        this._button.title = getLabel('focusMode.enterTitle');
        this._button.setAttribute('aria-label', getLabel('focusMode.enterAria'));
        this._button.innerHTML = getIcon('focusEye');

        // Wrap progress bar and button in a flex row so they stay inline
        const progressContainer = taskView.querySelector(DOM_SELECTORS.PROGRESS_CONTAINER);
        if (progressContainer) {
            this._progressRow = document.createElement('div');
            this._progressRow.className = 'progress-focus-row';
            progressContainer.parentNode.insertBefore(this._progressRow, progressContainer);
            this._progressRow.appendChild(progressContainer);
            this._progressRow.appendChild(this._button);
        } else {
            taskView.appendChild(this._button);
        }
    }

    /**
     * Create Focus View's Complete Cycle / Clear button: a fixed button at the
     * viewport's bottom-right, appended to <body>. Its OWN element since Oct
     * 2026 — it used to be the eye button re-dressed by CSS while Focus View
     * was active, which worked only while the eye sat directly under <body>:
     * once the eye started following the carousel into the (transformed)
     * Stats / Task panels, the transform captured the fixed button and it
     * moved with the panel. Hidden outside Focus View and in Auto Cycle mode
     * (CSS); the mode-specific emoji and caption come from CSS + data-label.
     */
    _createActionButton() {
        const body = this.deps.getBody();
        if (!body) return;
        this._actionBtn = document.createElement('button');
        this._actionBtn.type = 'button';
        this._actionBtn.id = DOM_IDS.FOCUS_ACTION_BTN;
        this._actionBtn.className = DOM_CLASSES.FOCUS_ACTION_BTN;
        body.appendChild(this._actionBtn);
        this._updateActionButtonAria();
        this._watchModeClass(body);
    }

    /**
     * Keep the action button's caption and accessible name on the mode the
     * page is showing. Its icon follows the body's mode class in CSS, at once;
     * the caption and aria-label are written here — and were only re-written
     * from activate(), Focus View's own Switch Mode dialog and a theme change.
     * Every other path (the Alt+Shift+M shortcut, undo / redo of a mode
     * change) flipped the icon and left "Cycle" under a broom until a reload
     * (Nov 2026). Watching that same class closes all of them, including any
     * added later.
     * @param {HTMLElement} body
     */
    _watchModeClass(body) {
        this._modeClassObserver?.disconnect();
        const MODE_CLASSES = [DOM_CLASSES.AUTO_CYCLE_MODE, DOM_CLASSES.MANUAL_CYCLE_MODE, DOM_CLASSES.TODO_MODE_MODE];
        const currentModeClass = () => MODE_CLASSES.find(c => body.classList.contains(c)) || '';
        let last = currentModeClass();
        this._modeClassObserver = new MutationObserver(() => {
            const now = currentModeClass();
            if (now === last) return;
            last = now;
            this._updateActionButtonAria();
        });
        this._modeClassObserver.observe(body, { attributes: true, attributeFilter: ['class'] });
    }

    /**
     * Create the three-dots menu button + dropdown menu.
     * Both elements are appended directly to <body> and hidden by default;
     * CSS scoped to body.focus-mode reveals them only when focus mode is active.
     */
    _createMenu() {
        const body = this.deps.getBody();
        if (!body) return;

        // Three-dots trigger button
        this._menuBtn = document.createElement('button');
        this._menuBtn.id = DOM_IDS.FOCUS_MODE_MENU_BTN;
        this._menuBtn.className = DOM_CLASSES.FOCUS_MODE_MENU_BTN;
        this._menuBtn.title = getLabel('focusMode.menuTitle');
        this._menuBtn.setAttribute('aria-label', getLabel('focusMode.menuAria'));
        this._menuBtn.setAttribute('aria-haspopup', 'menu');
        this._menuBtn.setAttribute('aria-expanded', 'false');
        this._menuBtn.setAttribute('aria-controls', DOM_IDS.FOCUS_MODE_MENU);
        this._menuBtn.innerHTML = getIcon('ellipsis'); // meatball menu — global/overflow actions
        body.appendChild(this._menuBtn);

        // Dropdown menu
        this._menu = document.createElement('div');
        this._menu.id = DOM_IDS.FOCUS_MODE_MENU;
        this._menu.className = DOM_CLASSES.FOCUS_MODE_MENU;
        this._menu.setAttribute('role', 'menu');
        this._menu.setAttribute('aria-labelledby', DOM_IDS.FOCUS_MODE_MENU_BTN);
        this._menu.hidden = true;

        // Items grouped semantically. A horizontal separator is inserted
        // wherever the `group` value changes between consecutive items.
        // Groups: 'routine' (mode + routine management), 'view' (UI toggles),
        // 'bulk' (task data ops), 'leave' (go elsewhere), 'exit' (dismiss).
        //
        // Settings sits in 'leave' rather than 'view': the 'view' items are
        // in-place toggles that keep you on the card, while Settings opens a
        // full modal over it — the same "go somewhere else" shape as Exit.
        //
        // It belongs in this menu at all because Focus View makes the ⋯ menu the
        // ONLY menu: focus-mode.css gives the main ☰ button `pointer-events:
        // none` and puts this trigger over it, so every other ☰ entry has a
        // counterpart here. Settings was the one that did not, which left a
        // routine run in Focus View no way to reach it without exiting.
        const items = [
            // First, in its own group: leaving for the Welcome Screen is a
            // different KIND of action from the routine/view/bulk items below,
            // and a group of its own is what makes the separator render after it
            // (the loop below emits a divider whenever `group` changes).
            { action: 'welcome-screen',  group: 'welcome', label: getLabel('focusMode.welcomeScreen') },
            { action: 'switch-mode',     group: 'routine', label: '' /* set dynamically in _refreshModeItemLabel */ },
            { action: 'switch-routines', group: 'routine', label: getLabel('focusMode.switchRoutines') },
            { action: 'create-routine',  group: 'routine', label: getLabel('focusMode.createRoutine') },
            { action: 'toggle-input-bar', group: 'view',    label: '' /* set in _refreshInputBarItemLabel */ },
            { action: 'toggle-dark-mode', group: 'view',    label: getLabel('focusMode.toggleDarkMode') },
            // Shown once a theme beyond Classic is unlocked (_refreshThemesItem),
            // as the routine switcher's own theme button is.
            { action: 'themes',          group: 'view',    label: getLabel('focusMode.themes') },
            { action: 'uncheck-all',     group: 'bulk',    label: getLabel('focusMode.uncheckAll') },
            { action: 'delete-all',      group: 'bulk',    label: getLabel('focusMode.deleteAll'), destructive: true },
            { action: 'keyboard-shortcuts', group: 'leave', label: getLabel('focusMode.keyboardShortcuts') },
            { action: 'settings',        group: 'leave',   label: getLabel('focusMode.settings') },
            { action: 'exit',            group: 'exit',    label: getLabel('focusMode.exitItem') },
        ];

        let prevGroup = null;
        for (const { action, group, label, destructive } of items) {
            if (prevGroup !== null && prevGroup !== group) {
                const sep = document.createElement('div');
                sep.className = DOM_CLASSES.FOCUS_MODE_MENU_SEPARATOR;
                sep.setAttribute('role', 'separator');
                this._menu.appendChild(sep);
            }
            prevGroup = group;

            const item = document.createElement('button');
            item.type = 'button';
            item.className = DOM_CLASSES.FOCUS_MODE_MENU_ITEM;
            if (destructive) {
                item.classList.add(DOM_CLASSES.FOCUS_MODE_MENU_ITEM_DESTRUCTIVE);
            }
            item.setAttribute('role', 'menuitem');
            item.dataset.action = action;
            item.textContent = label;
            if (action === 'switch-mode') {
                item.id = DOM_IDS.FOCUS_MODE_MODE_ITEM;
                this._modeItem = item;
            }
            if (action === 'switch-routines') this._routinesItem = item;
            if (action === 'toggle-input-bar') this._inputBarItem = item;
            if (action === 'themes') this._themesItem = item;
            this._menu.appendChild(item);
        }

        body.appendChild(this._menu);
        // Named from the start, not only when the menu first opens: until then
        // the item was an empty button (accessibility audits flag it).
        this._refreshModeItemLabel();
        this._refreshInputBarItemLabel();
        this._refreshThemesItem();

        // Build the mode-switch modal (hidden until opened)
        this._createModeModal();
    }

    /**
     * Create the exit button — top-left counterpart to the three-dots menu.
     * Same styling, single-tap exits focus mode (no menu open required).
     * Appended to <body>, hidden by default; CSS scoped to body.focus-mode
     * reveals it only when focus mode is active.
     */
    _createExitButton() {
        const body = this.deps.getBody();
        if (!body) return;

        this._exitBtn = document.createElement('button');
        this._exitBtn.id = DOM_IDS.FOCUS_MODE_EXIT_BTN;
        this._exitBtn.className = DOM_CLASSES.FOCUS_MODE_EXIT_BTN;
        this._exitBtn.title = getLabel('focusMode.exitTitle');
        this._exitBtn.setAttribute('aria-label', getLabel('focusMode.exitAria'));
        // The inward-pointing brackets mirror the focusEye glyph that opened the
        // view, so enter/exit read as one toggle. It was a bare × until Oct 2026,
        // which read as "close" — the same glyph every toast uses to dismiss.
        this._exitBtn.innerHTML = getIcon('compress');
        // Lives in the progress row's right-hand slot — the exact spot (and size)
        // the eye button occupies in Home View — so the control that opened
        // Focus View is where the control that closes it appears. The eye button
        // vacates that slot on activate (it is reparented to <body> as the
        // mode-action circle), and CSS shows only one of the two per view.
        // Used to be a fixed top-left 52×30 button (Oct 2026).
        (this._progressRow || body).appendChild(this._exitBtn);
    }

    /**
     * Where the eye / × control sits for a carousel panel: BENEATH it, hanging
     * off its lower-right corner, the way the routine card's progress row holds
     * it under the card. The routine card's slot is that row; the Task and Stats
     * panels get a `.panel-action-slot` appended on first use, positioned by CSS
     * just below the panel's box, right-aligned to it — so it follows the
     * panel's own height. Empty slots collapse via CSS.
     * @param {string|null} panelId
     * @returns {HTMLElement|null}
     */
    _panelSlotFor(panelId) {
        if (!panelId || panelId === DOM_IDS.TASK_VIEW) return this._progressRow;
        const panel = this.deps.getElementById(panelId);
        if (!panel) return this._progressRow;
        let slot = null;
        for (const child of panel.children) {
            if (child.classList.contains(DOM_CLASSES.PANEL_ACTION_SLOT)) { slot = child; break; }
        }
        if (!slot) {
            slot = document.createElement('div');
            slot.className = DOM_CLASSES.PANEL_ACTION_SLOT;
            panel.appendChild(slot);
        }
        return slot;
    }

    /**
     * Move the eye and the × into the active panel's slot. One element each —
     * same id, handlers, ARIA and keyboard behaviour wherever they sit; CSS
     * decides which of the two is visible (eye in Home View, × in Focus View).
     * Until Oct 2026 both lived only in the routine card's progress row, so the
     * Stats and Task panels had no way in or out of Focus View of their own.
     * @param {string|null} panelId
     */
    _placeControls(panelId) {
        const slot = this._panelSlotFor(panelId);
        if (!slot) return;
        for (const el of [this._button, this._exitBtn]) {
            if (el && el.parentNode !== slot) slot.appendChild(el);
        }
    }

    /** The panel the carousel currently shows, read from the DOM. */
    _activePanelId() {
        for (const id of [DOM_IDS.FOCUS_TASK_PANEL, DOM_IDS.STATS_PANEL]) {
            if (this.deps.getElementById(id)?.classList.contains(DOM_CLASSES.SHOW)) return id;
        }
        return DOM_IDS.TASK_VIEW;
    }

    /**
     * Inject a focus-mode-specific hint into the task list's #empty-state.
     * Sits alongside the normal `.empty-state-hint`; CSS scoped to
     * body.focus-mode swaps which one is visible. This avoids racing
     * routineManager (which rewrites the normal hint on cycle creation).
     */
    _injectEmptyStateHint() {
        const emptyState = this.deps.getElementById(DOM_IDS.EMPTY_STATE);
        if (!emptyState) {
            console.warn('FocusMode: empty-state not found');
            return;
        }
        // Don't double-inject if init() somehow runs twice
        if (emptyState.querySelector(`.${DOM_CLASSES.EMPTY_STATE_HINT_FOCUS}`)) return;

        // Two focus variants: one for when the input bar is hidden (points at
        // the ⋯ menu) and one for when it is already showing (points at the bar).
        // CSS picks between them on body.input-bar-visible.
        this._emptyStateHint = document.createElement('div');
        this._emptyStateHint.className = DOM_CLASSES.EMPTY_STATE_HINT_FOCUS;
        // Cross-reference the menu item's name (this hint only shows while the bar
        // is hidden) so it stays in sync with the menu; menu glyph passed as a var so
        // we don't bake visual decoration into translatable text.
        this._emptyStateHint.textContent = getLabel('empty.noTasksHintFocus', {
            vars: {
                menuIcon: '⋯',
                showHide: inputBarToggleLabel(false)
            }
        });
        emptyState.appendChild(this._emptyStateHint);

        this._emptyStateHintVisible = document.createElement('div');
        this._emptyStateHintVisible.className = DOM_CLASSES.EMPTY_STATE_HINT_FOCUS_VISIBLE;
        this._emptyStateHintVisible.textContent = getLabel('empty.noTasksHintFocusVisible');
        emptyState.appendChild(this._emptyStateHintVisible);
    }

    /**
     * Draw a Switch Mode description in the active theme's words
     * (themeWordVars), naming the action button by its one-line label when
     * the mode has one. Bound (labels/labelBinding.js), the button's name as a
     * label-valued var: a theme switch re-resolves both — until Dec 2026 it
     * was re-worded only when the dialog opened.
     * @param {HTMLElement} el
     * @param {string} descKey
     * @param {string} [buttonKey] - the button's label key (may hold a \n)
     * @returns {void}
     */
    _bindModeDescription(el, descKey, buttonKey) {
        bindLabel(el, LABEL_BINDING.TEXT, descKey, {
            themeWords: true,
            labelVars: buttonKey ? { button: { key: buttonKey, oneLine: true } } : undefined
        });
    }

    /**
     * Build the mode-switch modal: a <dialog> with three radios. Switching is
     * immediate on radio change; the Close bar, Escape or a click outside the
     * box closes it.
     */
    _createModeModal() {
        const body = this.deps.getBody();
        if (!body) return;

        // A native <dialog> on the house modal frame (modals.css): the theme's
        // glass box, corner logo, centred title and Close bar, like Settings.
        // Until Dec 2026 this was a hand-built dark <div role="dialog"> with its
        // own backdrop and focus trap, the one modal in the app that looked
        // different, and as a non-<dialog> no dialog pass ever opened it.
        // showModal() now makes the page inert and holds focus inside.
        const titleId = `${DOM_IDS.FOCUS_MODE_MODE_MODAL}-title`;
        this._modeModal = document.createElement('dialog');
        this._modeModal.id = DOM_IDS.FOCUS_MODE_MODE_MODAL;
        this._modeModal.className = DOM_CLASSES.MODAL;
        this._modeModal.setAttribute('aria-labelledby', titleId);
        this._modeModal.setAttribute('aria-modal', 'true');

        const content = document.createElement('div');
        content.className = [
            DOM_CLASSES.MODAL_CONTENT,
            DOM_CLASSES.FOCUS_MODE_MODE_MODAL_CONTENT,
            DOM_CLASSES.HAS_CORNER_LOGO
        ].join(' ');

        const heading = document.createElement('h2');
        heading.id = titleId;
        heading.className = DOM_CLASSES.FOCUS_MODE_MODE_MODAL_TITLE;
        content.appendChild(heading);
        this._modeHeading = heading;
        this._setModeModalTitle(this._getCurrentMode());

        // The three radios share a name, so arrow keys move between them; the
        // group carries the dialog's title as its name.
        const options = document.createElement('div');
        options.className = DOM_CLASSES.FOCUS_MODE_MODE_OPTIONS;
        options.setAttribute('role', 'radiogroup');
        options.setAttribute('aria-labelledby', titleId);

        // Descriptions name Focus View's own round button by its label, not
        // Home View's "Complete Cycle" / "Clear Completed" (buttonKey).
        const modeOptions = [
            { value: 'auto-cycle',   nameKey: 'focusMode.modeAutoName',   descKey: 'help.modeAutoShort' },
            { value: 'manual-cycle', nameKey: 'focusMode.modeManualName', descKey: 'focusMode.modeManualDesc', buttonKey: 'focusMode.cycleActionLabel' },
            { value: 'todo-mode',    nameKey: 'focusMode.modeTodoName',   descKey: 'focusMode.modeTodoDesc',   buttonKey: 'focusMode.clearActionLabel' },
        ];
        this._modeDescs = [];

        const radioName = 'focus-mode-mode-radio';
        for (const { value, nameKey, descKey, buttonKey } of modeOptions) {
            const optionLabel = document.createElement('label');
            optionLabel.className = DOM_CLASSES.FOCUS_MODE_MODE_OPTION;

            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = radioName;
            radio.value = value;

            const text = document.createElement('div');
            text.className = DOM_CLASSES.FOCUS_MODE_MODE_OPTION_TEXT;

            const name = document.createElement('div');
            name.className = DOM_CLASSES.FOCUS_MODE_MODE_OPTION_NAME;
            name.textContent = getLabel(nameKey);

            const desc = document.createElement('div');
            desc.className = DOM_CLASSES.FOCUS_MODE_MODE_OPTION_DESC;
            this._bindModeDescription(desc, descKey, buttonKey);
            this._modeDescs.push({ el: desc, descKey, buttonKey });

            text.appendChild(name);
            text.appendChild(desc);

            optionLabel.appendChild(radio);
            optionLabel.appendChild(text);
            options.appendChild(optionLabel);
        }
        content.appendChild(options);

        // The house Close bar, flush along the padded box's bottom edge.
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.id = DOM_IDS.FOCUS_MODE_MODE_DONE_BTN;
        closeBtn.className = `${DOM_CLASSES.CLOSE_BAR} ${DOM_CLASSES.MODAL_CLOSE_BAR}`;
        closeBtn.textContent = getLabel('button.close');
        content.appendChild(closeBtn);

        this._modeModal.appendChild(content);
        body.appendChild(this._modeModal);
    }

    /**
     * Attach click and keyboard listeners.
     */
    _attachListeners() {
        if (!this._button) return;

        // Follow the carousel: whichever panel is active hosts the control.
        this._panelChangeHandler = (e) => this._placeControls(e.detail?.id || null);
        document.addEventListener(EVENTS.PANEL_CAROUSEL_CHANGED, this._panelChangeHandler);
        this._placeControls(this._activePanelId());

        this._clickHandler = () => this.toggle();

        // The mode action (Cycle in manual, Clear in to-do) is the action
        // button's job. Auto Cycle hides it via CSS, so that branch is a guard.
        this._actionClickHandler = () => {
            const mode = this._getCurrentMode();
            if (mode === 'auto-cycle') return;
            // Same press animation as Home View's button, on the ::before glyph.
            replayAnimationClass(this._actionBtn, DOM_CLASSES.ACTION_PLAYING,
                mode === 'todo-mode' ? '--anim-action-sweep' : '--anim-action-spin');
            const completeAllBtn = this.deps.getElementById(DOM_IDS.COMPLETE_ALL);
            completeAllBtn?.click();
        };
        if (this._actionBtn) {
            if (this.deps.safeAddEventListener) {
                this.deps.safeAddEventListener(this._actionBtn, 'click', this._actionClickHandler);
            } else {
                this._actionBtn.addEventListener('click', this._actionClickHandler);
            }
        }

        const { safeAddEventListener } = this.deps;
        if (safeAddEventListener) {
            safeAddEventListener(this._button, 'click', this._clickHandler);
        } else {
            this._button.addEventListener('click', this._clickHandler);
        }

        // Three-dots menu button toggles the dropdown
        if (this._menuBtn) {
            this._menuBtnHandler = (e) => {
                e.stopPropagation();
                this._toggleMenu();
            };
            this._menuBtn.addEventListener('click', this._menuBtnHandler);
        }

        // Exit button (progress row, right slot) — single-tap exit
        if (this._exitBtn) {
            this._exitBtnHandler = (e) => {
                e.stopPropagation();
                this.deactivate();
            };
            this._exitBtn.addEventListener('click', this._exitBtnHandler);

            // Resting on the exit button — pointer hover, or keyboard focus —
            // asks the Help window to name what the icon does. Dwell-gated so
            // a sweep across the row or a Tab passing through never fires it;
            // the manager shows it once per page load.
            const armTip = () => {
                clearTimeout(this._exitHoverTimer);
                this._exitHoverTimer = setTimeout(() => {
                    this._exitHoverTimer = null;
                    this.deps.showFocusExitTip?.('hover');
                }, UI_TIMEOUTS.HOVER_TIP_DWELL);
            };
            const cancelTip = () => {
                clearTimeout(this._exitHoverTimer);
                this._exitHoverTimer = null;
            };
            this._exitHoverEnterHandler = armTip;
            this._exitHoverLeaveHandler = cancelTip;
            // Keyboard only: a focus that does not match :focus-visible came
            // from a tap or click, which the pointer path already covers.
            this._exitFocusHandler = () => {
                try {
                    if (this._exitBtn.matches(':focus-visible')) armTip();
                } catch {
                    // Browser without :focus-visible — the hover path still works
                }
            };
            this._exitBlurHandler = cancelTip;
            this._exitBtn.addEventListener('mouseenter', this._exitHoverEnterHandler);
            this._exitBtn.addEventListener('mouseleave', this._exitHoverLeaveHandler);
            this._exitBtn.addEventListener('focus', this._exitFocusHandler);
            this._exitBtn.addEventListener('blur', this._exitBlurHandler);
        }

        // Click on a menu item dispatches the action
        if (this._menu) {
            this._menuClickHandler = (e) => {
                const item = e.target.closest(DOM_SELECTORS.FOCUS_MODE_MENU_ITEM);
                if (!item) return;
                e.stopPropagation();
                this._handleMenuAction(item.dataset.action);
            };
            this._menu.addEventListener('click', this._menuClickHandler);
        }

        // Click outside the menu closes it
        this._menuOutsideClickHandler = (e) => {
            if (!this._menuOpen) return;
            if (this._menu?.contains(e.target)) return;
            if (this._menuBtn?.contains(e.target)) return;
            this._closeMenu();
        };
        document.addEventListener('click', this._menuOutsideClickHandler);

        // Mode modal: radio change → apply mode immediately
        if (this._modeModal) {
            this._modeRadioHandler = (e) => {
                const radio = e.target.closest(DOM_SELECTORS.FOCUS_MODE_MODE_RADIO);
                if (!radio || !radio.checked) return;
                this._setModeModalTitle(radio.value);
                this._applyMode(radio.value);
            };
            this._modeModal.addEventListener('change', this._modeRadioHandler);

            // Close bar closes the modal
            this._modeDoneHandler = () => this._closeModeModal();
            const doneBtn = this.deps.getElementById(DOM_IDS.FOCUS_MODE_MODE_DONE_BTN);
            doneBtn?.addEventListener('click', this._modeDoneHandler);

            // A click on the dialog element itself is outside the box: the
            // dialog fills the screen and the box is centred inside it.
            this._modeBackdropHandler = (e) => {
                if (e.target === this._modeModal) this._closeModeModal();
            };
            this._modeModal.addEventListener('click', this._modeBackdropHandler);

            // Escape fires 'cancel': take it through the animated close. The
            // view's own Escape handler usually gets there first (capture
            // phase); _closeModeModal is idempotent either way.
            this._modeCancelHandler = (e) => {
                e.preventDefault();
                this._closeModeModal();
            };
            this._modeModal.addEventListener('cancel', this._modeCancelHandler);

            // Every way the dialog can close lands here, including another
            // module closing all open dialogs, so the open flag and the focus
            // return never go stale.
            this._modeClosedHandler = () => this._onModeModalClosed();
            this._modeModal.addEventListener('close', this._modeClosedHandler);
        }

        // Escape priority: mode modal → menu → open task actions → a text field
        // → leave focus mode, which takes TWO presses.
        // Registered in the CAPTURE phase so the task-action check runs before
        // the handlers that close that layer (taskButtons' keydown, uiBoot's
        // Escape sweep) have removed its class — otherwise this would see a
        // clean DOM and exit the view on the same key that closed the actions
        // (Oct 2026 audit: Escape with actions open left the view).
        //
        // Why two presses (Oct 2026): Focus View is where new users start and
        // it is remembered across launches, so one stray Escape — often the
        // second press of "close that thing" — changed the view the user would
        // find next time. The first press arms and says how; a second within
        // UI_TIMEOUTS.FOCUS_EXIT_DOUBLE_ESCAPE leaves (VS Code's Zen Mode works
        // the same way). Any Escape another layer consumes disarms — except
        // one that closes a notification, which arms and warns (see below).
        this._keyHandler = (e) => {
            if (e.key !== 'Escape') return;
            if (this._modeModalOpen) {
                this._escapeArmedAt = 0;
                this._closeModeModal();
                return;
            }
            if (this._menuOpen) {
                this._escapeArmedAt = 0;
                this._closeMenu(true); // restore focus to the trigger button
                return;
            }
            // A task's action row is open: that layer owns this Escape. Its own
            // handlers collapse it and return focus to the task; the view stays.
            if (this.deps.querySelector(`.${DOM_CLASSES.TASK_OPTIONS_VISIBLE}`)) {
                this._escapeArmedAt = 0;
                return;
            }
            if (!this._active || this.deps.querySelector('dialog[open]')) {
                this._escapeArmedAt = 0;
                return;
            }
            // A visible toast: modalManager's Escape dismisses toasts, so this
            // press closes them and can never be the one that leaves — "Escape
            // to close that popup" plus one unwarned press must not change the
            // view. It still ARMS, and the hint says to press again: until Dec
            // 2026 it disarmed instead, so with a notice showing (a new user's
            // "You're in Focus View" stays until closed) leaving took three
            // presses while the app asked for two (test report). Our own hint
            // is not such a toast — it is the thing telling the user to press again.
            const toasts = Array.from(document.querySelectorAll(DOM_SELECTORS.NOTIFICATION));
            const closesToast = toasts.some(toast => toast !== this._escapeHint);
            // Typing in a field: this Escape is about the field. It used to
            // leave the view mid-edit (add-task bar, routine title, search).
            // The field's own Escape runs first — the title rename cancels,
            // search closes — and then, if focus is still in the field, this
            // steps out of it, so the next two presses can leave the view.
            const field = e.target;
            if (isTextEntryTarget(field)) {
                this._escapeArmedAt = 0;
                setTimeout(() => {
                    if (document.activeElement === field) field.blur();
                }, 0);
                return;
            }
            const now = Date.now();
            if (!closesToast && this._escapeArmedAt && now - this._escapeArmedAt <= UI_TIMEOUTS.FOCUS_EXIT_DOUBLE_ESCAPE) {
                this._escapeArmedAt = 0;
                this.deactivate();
                return;
            }
            this._escapeArmedAt = now;
            // After this keypress finishes: modalManager dismisses every toast on
            // Escape, and it runs later in this same dispatch, so a hint shown
            // now was wiped as it appeared.
            setTimeout(() => {
                if (!this._active || !this._escapeArmedAt) return;
                this._escapeHint = this.deps.showNotification?.(getLabel('focusMode.escapeAgainToExit'), 'info', UI_TIMEOUTS.FOCUS_EXIT_DOUBLE_ESCAPE) || null;
            }, 0);
        };
        document.addEventListener('keydown', this._keyHandler, { capture: true });
    }

    /**
     * Read the active routine's mode from AppState.
     * @returns {'auto-cycle'|'manual-cycle'|'todo-mode'}
     */
    _getCurrentMode() {
        const state = this.deps.AppState?.get?.();
        const cycle = getActiveRoutine(state);
        if (cycle?.deleteCheckedTasks) return 'todo-mode';
        if (cycle?.autoReset) return 'auto-cycle';
        return 'manual-cycle';
    }

    /**
     * Map a mode key to its short display name.
     * @param {string} mode
     * @returns {string}
     */
    _getModeShortName(mode) {
        switch (mode) {
            case 'auto-cycle':   return getLabel('focusMode.modeAutoName');
            case 'manual-cycle': return getLabel('focusMode.modeManualName');
            case 'todo-mode':    return getLabel('focusMode.modeTodoName');
            default:             return getLabel('focusMode.modeManualName');
        }
    }

    /**
     * Refresh the "Mode: <name> ▸" menu item label to match the current mode.
     */
    /**
     * Name the input bar's menu item for what it will do next.
     * @private
     */
    _refreshInputBarItemLabel() {
        if (!this._inputBarItem) return;
        const isShown = this.deps.getBody().classList.contains(DOM_CLASSES.INPUT_BAR_VISIBLE);
        // Bound (labels/labelBinding.js): "Add Habits" follows a theme switch.
        bindLabel(this._inputBarItem, LABEL_BINDING.TEXT, isShown ? 'nav.hideAddTaskBar' : 'nav.addTasks', { themeWords: true });
    }

    _refreshModeItemLabel() {
        if (!this._modeItem) return;
        const mode = this._getCurrentMode();
        const prefix = getLabel('focusMode.modeItemPrefix');
        // The "▸" arrow is rendered separately via the ::after pseudo
        // so it can be sized independently of the label text.
        this._modeItem.textContent = `${prefix}: ${this._getModeShortName(mode)}`;
    }

    /**
     * "Switch routines" or "Browse routines" — whichever Settings → "When you
     * open routines, show" makes the item open. Read on every menu open, like
     * the mode item, so a change in Settings needs no event.
     */
    _refreshRoutinesItemLabel() {
        if (!this._routinesItem) return;
        const browse = getRoutineOpenView(this.deps.AppState?.get?.()) === ROUTINE_OPEN_VIEW.BROWSE;
        this._routinesItem.textContent = getLabel(browse ? 'focusMode.browseRoutines' : 'focusMode.switchRoutines');
    }

    /**
     * The Themes item only once there is a theme to choose: Classic is always
     * there, so one more unlocked theme is what makes the window worth opening
     * (the routine switcher's theme button follows the same rule). Read on
     * every menu open, so a theme unlocked in Focus View needs no event.
     */
    _refreshThemesItem() {
        if (!this._themesItem) return;
        const vtm = this.deps.vocabThemeManager;
        const unlocked = vtm ? vtm.getUnlockedThemeIds() : [];
        this._themesItem.hidden = !unlocked.some(id => id !== 'classic');
    }

    /**
     * Toggle the three-dots menu open/closed.
     */
    _toggleMenu() {
        if (this._menuOpen) {
            this._closeMenu();
        } else {
            this._openMenu();
        }
    }

    /**
     * Open the three-dots menu.
     */
    _openMenu() {
        if (!this._menu || !this._menuBtn || this._menuOpen) return;
        // Refresh the mode label so it reflects current state every time
        this._refreshModeItemLabel();
        this._refreshInputBarItemLabel();
        this._refreshRoutinesItemLabel();
        this._refreshThemesItem();
        this._menu.hidden = false;
        this._menuBtn.setAttribute('aria-expanded', 'true');
        this._menuOpen = true;
        this.deps.getBody?.()?.classList.add(DOM_CLASSES.FOCUS_MODE_MENU_OPEN);
        // Move focus to first item for keyboard users
        const firstItem = this._menu.querySelector(DOM_SELECTORS.FOCUS_MODE_MENU_ITEM);
        firstItem?.focus();
    }

    /**
     * Open the mode-switch modal. Pre-checks the radio for the current mode
     * and moves focus to the dialog for keyboard users.
     */
    /**
     * The dialog's title, with the icon of the routine's mode in front, as the
     * mode pill and mode picker show it. Until Dec 2026 it carried the sliders
     * icon, which heads settings sections (Global, Behavior), not modes.
     * @param {string} mode - 'auto-cycle' | 'manual-cycle' | 'todo-mode'
     * @private
     */
    _setModeModalTitle(mode) {
        if (!this._modeHeading) return;
        setIconText(this._modeHeading, MODE_PICKER_ICONS[mode] || MODE_PICKER_ICONS['manual-cycle'],
            getLabel('focusMode.modeModalTitle'));
    }

    _openModeModal() {
        if (!this._modeModal || this._modeModalOpen) return;

        // Re-word on every open: a vocab theme renames the button
        // ("Cycle" → "Complete Workout") after the dialog was built.
        for (const { el, descKey, buttonKey } of this._modeDescs || []) {
            this._bindModeDescription(el, descKey, buttonKey);
        }

        const currentMode = this._getCurrentMode();
        this._setModeModalTitle(currentMode);
        const radios = this._modeModal.querySelectorAll(DOM_SELECTORS.FOCUS_MODE_MODE_RADIO);
        radios.forEach(r => { r.checked = (r.value === currentMode); });

        this._modeFocusReturnTarget = this.deps.getActiveElement?.() || this._menuBtn;

        this._modeModalOpen = true;
        this._modeModal.showModal();

        // Land on the current selection, as a keyboard user expects; a pointer
        // user sees no ring (focus-visible stays off for a non-keyboard open).
        const checked = this._modeModal.querySelector(`${DOM_SELECTORS.FOCUS_MODE_MODE_RADIO}:checked`);
        (checked || radios[0])?.focus({ focusVisible: false });
    }

    /**
     * Close the mode-switch modal (animated). Focus goes back in the
     * dialog's 'close' handler, _onModeModalClosed.
     */
    _closeModeModal() {
        if (!this._modeModal || !this._modeModalOpen) return;
        this._modeModalOpen = false;
        animateDialogClose(this._modeModal);
    }

    /**
     * The dialog has closed, by any route: sync the flag and return focus to
     * wherever it was before it opened. Opened from the ⋯ menu, that is a
     * menu item the menu has since hidden, which cannot take focus, so the
     * ⋯ button that opened the menu gets it instead.
     */
    _onModeModalClosed() {
        this._modeModalOpen = false;
        const target = this._modeFocusReturnTarget;
        this._modeFocusReturnTarget = null;
        if (target?.isConnected) target.focus?.({ focusVisible: false });
        if (!target || this.deps.getActiveElement?.() !== target) {
            this._menuBtn?.focus?.({ focusVisible: false });
        }
    }

    /**
     * Apply a new mode by driving the existing #mode-selector dropdown.
     * Dispatching a synthetic 'change' event runs the existing change handler
     * (toggle checkboxes, AppState update, UI refresh, notification) so we
     * don't duplicate any mode-switch logic.
     * @param {'auto-cycle'|'manual-cycle'|'todo-mode'} newMode
     */
    _applyMode(newMode) {
        const modeSelector = this.deps.getElementById(DOM_IDS.MODE_SELECTOR);
        if (!modeSelector) return;
        if (modeSelector.value === newMode) return;
        modeSelector.value = newMode;
        modeSelector.dispatchEvent(new Event('change', { bubbles: true }));
        // Refresh action button. Pass newMode explicitly because
        // modeManager's change handler is async (awaits syncTogglesFromMode
        // → syncModeFromToggles before the body class flips), so reading
        // the body class here would return the previous mode and the
        // visible label (data-label) would lag the emoji by one step.
        this._updateActionButtonAria(newMode);
    }

    /**
     * Public refresh hook — called by themeManager.refreshThemeLabels()
     * when vocab theme changes so the action button picks up new
     * cycleActionLabel / clearActionLabel values without waiting for the
     * next mode toggle. No-op when focus mode isn't active.
     */
    refreshActionButton() {
        this._updateActionButtonAria();
    }

    /**
     * Sync the fixed action button's (#focus-action-btn) title + aria-label +
     * caption to the current mode: Cycle in manual, Clear in to-do, hidden in
     * auto-cycle (CSS). The visible label below the circle comes from
     * data-label (set here, rendered by CSS attr()), keeping the text on the
     * label/vocab-theme system. The eye button is no longer involved.
     */
    _updateActionButtonAria(modeOverride) {
        const btn = this._actionBtn;
        if (!btn) return;
        // The visible label below the circle is rendered via CSS
        // `content: attr(data-label)` so vocab themes can override the
        // value through getLabel() (e.g., Fitness theme could rename
        // 'Cycle' to 'Workout'). Title/aria-label come from getLabel() too.
        //
        // Mode resolution:
        // - When called from _applyMode after a user mode-switch, the
        //   caller passes modeOverride because the body class hasn't
        //   flipped yet (modeManager's change handler is async).
        // - All other callers (activate, refreshActionButton on theme
        //   change) leave it undefined; we read the body class instead,
        //   which is the same source the CSS pseudo-elements key off so
        //   emoji + label stay perfectly in sync.
        let mode = modeOverride;
        if (!mode) {
            const body = this.deps.getBody?.();
            const hasTodo = body?.classList.contains(DOM_CLASSES.TODO_MODE_MODE);
            const hasAuto = body?.classList.contains(DOM_CLASSES.AUTO_CYCLE_MODE);
            const hasManual = body?.classList.contains(DOM_CLASSES.MANUAL_CYCLE_MODE);
            if (hasTodo) {
                mode = 'todo-mode';
            } else if (hasAuto) {
                mode = 'auto-cycle';
            } else if (hasManual) {
                mode = 'manual-cycle';
            } else {
                // Boot-time race: focusMode.activate() (restoring saved state)
                // can run before modeManager.syncModeFromToggles() applies the
                // body class. Reading the body would silently fall through to
                // 'manual-cycle' and label the button "Cycle" even in to-do
                // mode. Fall back to AppState — the persisted source of truth.
                const state = this.deps.AppState?.get?.();
                const cycleId = getActiveRoutineId(state);
                const cycle = cycleId ? getRoutine(state, cycleId) : null;
                if (cycle?.deleteCheckedTasks) {
                    mode = 'todo-mode';
                } else if (cycle?.autoReset) {
                    mode = 'auto-cycle';
                } else {
                    mode = 'manual-cycle';
                }
            }
        }
        if (mode === 'todo-mode') {
            btn.title = getLabel('focusMode.clearActionTitle');
            btn.setAttribute('aria-label', getLabel('focusMode.clearActionAria'));
            btn.setAttribute('data-label', getLabel('focusMode.clearActionLabel'));
        } else if (mode === 'manual-cycle') {
            btn.title = getLabel('focusMode.cycleActionTitle');
            btn.setAttribute('aria-label', getLabel('focusMode.cycleActionAria'));
            btn.setAttribute('data-label', getLabel('focusMode.cycleActionLabel'));
        }
        // auto-cycle: button is hidden via CSS; leave the labels as-is
        // (they'd never be announced because the button has display: none).
    }

    /**
     * Close the three-dots menu.
     * @param {boolean} [restoreFocus=false] - If true, return focus to the
     *   trigger button. Set when closing via keyboard (Escape) so focus
     *   doesn't get stranded on a hidden menu item.
     */
    _closeMenu(restoreFocus = false) {
        if (!this._menu || !this._menuBtn || !this._menuOpen) return;
        this._menu.hidden = true;
        this._menuBtn.setAttribute('aria-expanded', 'false');
        this._menuOpen = false;
        this.deps.getBody?.()?.classList.remove(DOM_CLASSES.FOCUS_MODE_MENU_OPEN);
        if (restoreFocus) {
            this._menuBtn.focus();
        }
    }

    /**
     * Run the action associated with a menu item, then close the menu.
     * @param {'switch-mode'|'switch-routines'|'create-routine'|'toggle-input-bar'|'toggle-dark-mode'|'themes'|'uncheck-all'|'delete-all'|'keyboard-shortcuts'|'settings'|'exit'} action
     */
    _handleMenuAction(action) {
        this._closeMenu();

        switch (action) {
            case 'switch-mode':
                this._openModeModal();
                break;
            case 'switch-routines':
                this.deps.switchMiniCycle?.();
                break;
            case 'create-routine':
                this.deps.createNewMiniCycle?.();
                break;
            case 'toggle-input-bar': {
                // Trigger the existing toggle button — same pattern as
                // quickActionsManager (avoids duplicating the toggle logic).
                const btn = this.deps.getElementById(DOM_IDS.TOGGLE_TASK_INPUT_BTN);
                btn?.click();
                break;
            }
            case 'toggle-dark-mode': {
                // Click the existing #quick-dark-toggle button — same pattern
                // as quickActionsManager. The button is `inert` while focus
                // mode is active (it lives in hidden chrome) but programmatic
                // .click() bypasses inert so the toggle still fires.
                const btn = this.deps.getElementById(DOM_IDS.QUICK_DARK_TOGGLE);
                btn?.click();
                break;
            }
            case 'themes': {
                // The main menu's Themes button, same pattern as 'settings'
                // below: a programmatic .click() runs it despite the menu being
                // inert under Focus View, and the Themes window opens with
                // showModal(), in the top layer above the focus chrome.
                const btn = this.deps.getElementById(DOM_IDS.OPEN_THEMES_PANEL);
                btn?.click();
                break;
            }
            case 'uncheck-all':
                this.deps.clearAllTasks?.();
                break;
            case 'delete-all':
                // Wired to menuManager.deleteAllTasks which shows a confirmation modal
                this.deps.deleteAllTasks?.();
                break;
            case 'welcome-screen': {
                // Same pattern as 'settings' below: click the main-menu control,
                // which a programmatic .click() reaches despite the menu being
                // inert under focus mode. The Welcome Screen opens via
                // showModal(), so it lands in the TOP LAYER and paints above the
                // focus chrome — the same property 'settings' and
                // 'switch-routines' already depend on.
                const btn = this.deps.getElementById(DOM_IDS.MENU_OPEN_TITLE_SCREEN);
                btn?.click();
                break;
            }
            case 'keyboard-shortcuts': {
                // The main menu's Keyboard Shortcuts button, same pattern as
                // 'settings' below; the dialog opens in the top layer.
                const btn = this.deps.getElementById(DOM_IDS.OPEN_SHORTCUTS_MODAL);
                btn?.click();
                break;
            }
            case 'settings': {
                // Click the existing #open-settings button, the same pattern
                // quickActionsManager uses and the same one 'toggle-dark-mode'
                // above uses: the button lives in the main menu, which focus
                // mode makes unreachable, but a programmatic .click() bypasses
                // both `inert` and pointer-events and runs the real handler.
                //
                // The settings modal opens via showModal(), so it lands in the
                // browser's TOP LAYER and paints above the focus chrome despite
                // that chrome sitting at z-index 100000 against the modal's
                // 1000. Verified in Focus View, not assumed. 'switch-routines'
                // above already relies on the same property.
                const btn = this.deps.getElementById(DOM_IDS.OPEN_SETTINGS);
                btn?.click();
                break;
            }
            case 'exit':
                this.deactivate();
                break;
        }
    }

    /**
     * Toggle focus mode on/off.
     */
    toggle() {
        if (this._active) {
            this.deactivate();
        } else {
            this.activate();
        }
    }

    /**
     * Put keyboard focus on focus view's primary control after activation.
     *
     * Preference order: the focus-view actions menu button (its own entry point),
     * then the task input, then the task list. All are outside the inert chrome, so
     * whichever exists is a valid landing spot. Falls back to doing nothing rather
     * than focusing something inert — that would drop focus to <body> again.
     * @returns {void}
     */
    _moveFocusIntoFocusView() {
        const { getElementById } = this.deps;
        const candidates = [
            getElementById(DOM_IDS.FOCUS_MODE_MENU_BTN),
            getElementById(DOM_IDS.TASK_INPUT),
            getElementById(DOM_IDS.TASK_LIST)
        ];
        for (const el of candidates) {
            if (!el || el.inert || el.closest('[inert]')) continue;
            if (typeof el.checkVisibility === 'function' &&
                !el.checkVisibility({ visibilityProperty: true })) continue;
            try { el.focus({ preventScroll: true }); } catch { continue; }
            if (document.activeElement === el) return;
        }
    }

    /**
     * Hand focus back to whatever opened focus view.
     *
     * Exiting used to leave activeElement on <body> (measured on the menu-item exit
     * path), so a keyboard user's next Tab restarted from the top of the document
     * instead of resuming near the control they came from.
     * @returns {void}
     */
    _restoreFocusAfterExit() {
        const target = this._focusReturnEl;
        this._focusReturnEl = null;
        const usable = (el) => el && el.isConnected && !el.inert && !el.closest('[inert]') &&
            (typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty: true }));
        const fallback = this.deps.getElementById(DOM_IDS.FOCUS_MODE_BTN);
        for (const el of [target, fallback]) {
            if (!usable(el)) continue;
            try { el.focus({ preventScroll: true }); } catch { continue; }
            if (document.activeElement === el) return;
        }
    }

    /**
     * Collect the chrome elements that are visually hidden in focus mode.
     * Returned elements get `inert` toggled so keyboard / screen-reader
     * users don't tab into invisible chrome.
     * @returns {HTMLElement[]}
     */
    /**
     * Developer diagnostic overlay for the Focus View clearance geometry.
     *
     * Renders ONLY when the URL carries ?layoutdebug=1, so it costs nothing in
     * normal use. It exists because the clearance arithmetic depends on values
     * that cannot be reproduced off-device: env(safe-area-inset-top) is 0 in
     * every headless browser, and whether iOS RESOLVES the max-height calc at
     * all (as opposed to dropping it as invalid) is not observable from here.
     * The decisive line is `view.maxHeight` — a length means the cap applied,
     * `none` means the declaration was dropped and the card sizes to content.
     *
     * Text here is developer-facing diagnostic output, not product copy, so it
     * is deliberately not routed through getLabel().
     */
    _renderLayoutDebug() {
        if (!this._layoutDebugEnabled()) return;

        const overlay = this._ensureLayoutDebugOverlay();
        if (!overlay) return;
        overlay.textContent = this._collectLayoutDebugLines().join('\n');
    }

    _layoutDebugEnabled() {
        try {
            return new URLSearchParams(globalThis.location?.search || '').has('layoutdebug');
        } catch {
            return false;
        }
    }

    _ensureLayoutDebugOverlay() {
        let overlay = document.getElementById(DOM_IDS.LAYOUT_DEBUG_OVERLAY);
        if (overlay) return overlay;

        overlay = document.createElement('pre');
        overlay.id = DOM_IDS.LAYOUT_DEBUG_OVERLAY;
        overlay.setAttribute('aria-hidden', 'true');
        overlay.style.cssText = [
            'position:fixed', 'left:4px', 'right:4px', 'bottom:4px',
            'margin:0', 'padding:8px', 'border-radius:8px',
            'background:rgba(0,0,0,0.82)', 'color:#0f0',
            'font:11px/1.35 ui-monospace,Menlo,monospace',
            'white-space:pre', 'overflow:auto', 'max-height:45dvh',
            'pointer-events:auto', `z-index:${Z_INDEX.DEBUG}`
        ].join(';');

        // Tap to dismiss. Tracked so destroy()/deactivate() can remove it.
        this._layoutDebugDismiss = () => this._removeLayoutDebug();
        overlay.addEventListener('click', this._layoutDebugDismiss);

        // Values change with rotation and with the dynamic viewport.
        this._layoutDebugResize = () => this._renderLayoutDebug();
        globalThis.addEventListener('resize', this._layoutDebugResize);
        globalThis.visualViewport?.addEventListener('resize', this._layoutDebugResize);

        document.body.appendChild(overlay);
        return overlay;
    }

    _collectLayoutDebugLines() {
        const round = (n) => (typeof n === 'number' && isFinite(n) ? Math.round(n) : n);
        const rect = (el) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { top: round(r.top), bottom: round(r.bottom), h: round(r.height) };
        };

        // env() is only resolvable by asking the engine to lay something out.
        const meter = document.createElement('div');
        meter.style.cssText = 'position:fixed;top:0;left:0;width:1px;visibility:hidden;'
            + 'height:env(safe-area-inset-top, 0px)';
        document.body.appendChild(meter);
        const safeTop = round(meter.getBoundingClientRect().height);
        meter.remove();

        const view = document.getElementById(DOM_IDS.TASK_VIEW);
        const card = view?.querySelector(DOM_SELECTORS.TASK_CARD);
        const exitBtn = document.getElementById(DOM_IDS.FOCUS_MODE_EXIT_BTN);
        const viewCS = view ? getComputedStyle(view) : null;
        const rootCS = getComputedStyle(document.documentElement);

        const viewBox = rect(view);
        const cardBox = rect(card);
        const exitBox = rect(exitBtn);

        return [
            `miniCycle ${globalThis.APP_VERSION} cache ${globalThis.CACHE_VERSION}`,
            `viewport      ${round(globalThis.innerWidth)}x${round(globalThis.innerHeight)}`
                + `  visual ${round(globalThis.visualViewport?.height)}`,
            `env safe-top  ${safeTop}`,
            `--focus-top-chrome  ${rootCS.getPropertyValue('--focus-top-chrome').trim() || '(unset)'}`,
            `view.maxHeight      ${viewCS?.maxHeight ?? '(no #task-view)'}   <-- none = cap dropped`,
            `view.height/top     ${viewCS?.height} / ${viewCS?.top}`,
            `view.position       ${viewCS?.position}`,
            `view.transform      ${viewCS?.transform}`,
            `view  rect   ${JSON.stringify(viewBox)}`,
            `card  rect   ${JSON.stringify(cardBox)}`,
            `exit  rect   ${JSON.stringify(exitBox)}`,
            `inset(view->card)   ${viewBox && cardBox ? cardBox.top - viewBox.top : 'n/a'}`,
            `CLEARANCE           ${cardBox && exitBox ? cardBox.top - exitBox.bottom : 'n/a'}`,
            '(tap to dismiss)'
        ];
    }

    _removeLayoutDebug() {
        const overlay = document.getElementById(DOM_IDS.LAYOUT_DEBUG_OVERLAY);
        if (overlay && this._layoutDebugDismiss) {
            overlay.removeEventListener('click', this._layoutDebugDismiss);
        }
        if (this._layoutDebugResize) {
            globalThis.removeEventListener('resize', this._layoutDebugResize);
            globalThis.visualViewport?.removeEventListener('resize', this._layoutDebugResize);
            this._layoutDebugResize = null;
        }
        this._layoutDebugDismiss = null;
        overlay?.remove();
    }

    _getInertChromeElements() {
        const { getElementById, querySelector } = this.deps;
        const elements = [
            // The header's chrome children, NOT .fixed-header-container itself —
            // `inert` on the container would also make .header-branding inert, and
            // inertness cannot be cancelled from inside. Keep this list in step with
            // the focus-mode hide list in styles/components/focus-mode.css.
            querySelector(DOM_SELECTORS.MENU_BUTTON),
            querySelector(DOM_SELECTORS.MODE_SELECTOR_WRAPPER),
            getElementById(DOM_IDS.SAVING_INDICATOR),
            getElementById(DOM_IDS.SLIDE_LEFT),
            getElementById(DOM_IDS.SLIDE_RIGHT),
            getElementById(DOM_IDS.QUICK_ACTIONS_WINDOW),
            getElementById(DOM_IDS.FOOTER_CONTAINER),
            getElementById(DOM_IDS.PERSONALIZATION_BTN),
            getElementById(DOM_IDS.QUICK_DARK_TOGGLE),
        ];
        return elements.filter(Boolean);
    }

    /**
     * Activate focus mode — hide chrome.
     * Reparents button to document.body so position:fixed works
     * (escapes #task-view's transform containing block).
     */
    /**
     * @param {boolean} [silent=false] - Suppress the "focus mode on" notification
     * @param {boolean} [restoring=false] - True only for the boot-time restore of
     *        persisted focusModeActive. Carried on the FOCUS_MODE_ACTIVATED event
     *        so listeners can tell "the app is coming back up in focus mode" from
     *        "the user just switched it on" — statsPanelGestures restores the
     *        remembered panel on the former but must NOT yank the view on the
     *        latter. Kept separate from `silent` deliberately: they happen to
     *        coincide today, and inferring intent from an unrelated flag is how
     *        that quietly stops being true.
     */
    /**
     * Tell a returning user, once, that the button to leave Focus View moved from
     * the top-left corner to under the routine list (v2.594). Only users whose
     * data predates the move ever knew the old spot; everyone else, and anyone
     * who has seen this, gets the flag set silently so it never fires. A
     * notification, not a modal: it points, it has a close, it does not block
     * the view the user just entered. Shown on the first entry after the
     * update, including a restored session at boot.
     * @returns {boolean} true if the notice was shown
     */
    _maybeShowExitMovedNotice() {
        const AppState = this.deps.AppState;
        const state = AppState?.get?.();
        if (!state || state.settings?.focusExitMovedNoticeSeen) return false;
        const createdAt = Number(state.metadata?.createdAt) || 0;
        const knewTheOldSpot = createdAt > 0 && createdAt < LAYOUT_CHANGES.FOCUS_EXIT_MOVED_AT;
        if (AppState.isReady?.()) {
            AppState.update(s => {
                if (!s.settings) s.settings = {};
                s.settings.focusExitMovedNoticeSeen = true;
            }, true, { system: true });
        }
        if (!knewTheOldSpot) return false;
        this.deps.showNotification?.(getLabel('focusMode.exitMovedNotice'), 'info', UI_TIMEOUTS.NOTIFICATION_PERSISTENT);
        return true;
    }

    /**
     * Apply a Home <-> Focus layout change with the routine card staying put:
     * the new layout lands at once and the card glides the short distance from
     * where it was. The card's own transitions stay off until the measured
     * header and nav-dot sizes have settled.
     * @param {Function} applyChange - toggles the body class
     * @param {boolean} [glide=true] - false when restoring at boot
     * @private
     */
    _switchLayout(applyChange, glide = true) {
        const body = this.deps.getBody();
        const taskView = this.deps.getElementById(DOM_IDS.TASK_VIEW);
        const before = taskView?.getBoundingClientRect();

        body.classList.add(DOM_CLASSES.VIEW_SWITCHING);
        applyChange();

        clearTimeout(this._viewSwitchTimer);
        this._viewSwitchTimer = setTimeout(() => {
            body.classList.remove(DOM_CLASSES.VIEW_SWITCHING);
        }, UI_TIMEOUTS.TRANSITION_FALLBACK);

        if (!glide || !before || typeof taskView.animate !== 'function') return;
        const duration = parseFloat(getComputedStyle(document.documentElement)
            .getPropertyValue('--view-switch-glide')) || 0;
        const distance = before.top - taskView.getBoundingClientRect().top;
        // A card parked off-screen on another tab has nowhere to glide from.
        const wasOnScreen = before.right > 0 && before.left < globalThis.innerWidth;
        if (!duration || !distance || !wasOnScreen) return;
        taskView.animate(
            [{ translate: `0 ${distance}px` }, { translate: '0 0' }],
            { duration, easing: 'ease-out' }
        );
    }

    activate(silent = false, restoring = false) {
        if (this._active) return;
        this._active = true;

        const body = this.deps.getBody();
        this._switchLayout(() => body.classList.add(DOM_CLASSES.FOCUS_MODE), !silent);

        // Load the deferred focus task panel so the Task tab is functional by
        // the time the user swipes to it. Fire-and-forget: the carousel's
        // isEnabled gate governs reachability, and module init is idempotent —
        // a slow load just means the card renders when the promise resolves.
        // An `undefined` result means the loader wiring is dead (truthy-closure
        // trap) — warn loudly instead of leaving an empty skeleton card.
        const panelLoad = this.deps.ensureModuleLoaded?.('focusTaskPanel');
        if (panelLoad === undefined) {
            console.warn('⚠️ FocusMode: ensureModuleLoaded unavailable — focus task panel will not render');
        } else {
            panelLoad.catch?.(e => console.warn('⚠️ FocusMode: focusTaskPanel load failed:', e));
        }

        // The eye stays where the carousel put it (hidden by CSS while Focus
        // View is active); the fixed action button is its own element.
        this._updateActionButtonAria();

        // Lift undo/redo buttons out of the hidden footer so they remain
        // usable in focus mode. Cache origin so deactivate() can restore.
        const undoRedo = this.deps.getElementById(DOM_IDS.UNDO_REDO_BUTTONS);
        if (undoRedo && undoRedo.parentNode !== body) {
            this._undoRedoOriginalParent = undoRedo.parentNode;
            this._undoRedoNextSibling = undoRedo.nextSibling;
            body.appendChild(undoRedo);
        }

        // Lift nav-dots out of the hidden footer too — in focus mode it's
        // restyled as a minimal "Routine | Stats" text switcher (CSS only).
        const navDots = this.deps.getElementById(DOM_IDS.NAV_DOTS);
        if (navDots && navDots.parentNode !== body) {
            this._navDotsOriginalParent = navDots.parentNode;
            this._navDotsNextSibling = navDots.nextSibling;
            body.appendChild(navDots);
        }

        // Remember who opened focus view so deactivate() can hand focus back.
        // Captured BEFORE the inert sweep below, because the opener is usually
        // #focus-mode-btn, which that sweep is about to remove from the tab order.
        const opener = document.activeElement;
        this._focusReturnEl = (opener && opener !== document.body) ? opener : null;

        // Make hidden chrome inert — removes it from the tab order and the
        // accessibility tree so keyboard / screen-reader users don't land on
        // invisible buttons. Done after undo-redo reparent so the footer's
        // inert state doesn't affect them.
        for (const el of this._getInertChromeElements()) {
            el.inert = true;
        }

        // Hand focus to focus view's own control.
        //
        // Inerting a subtree that CONTAINS the focused element silently drops focus
        // to <body> — measured: activating from the keyboard left activeElement as
        // BODY, so the next Tab restarted from the top of the document and the user
        // got no announcement that the view had changed. `inert` correctly hides the
        // chrome; nothing was picking focus back up afterwards.
        //
        // Deliberately NOT a focus trap: the chrome is already inert, so the tab
        // ring is naturally confined to focus view's live controls. Adding a manual
        // trap on top would be redundant and would fight the browser.
        this._moveFocusIntoFocusView();

        this.deps.AppState?.update?.(state => {
            state.settings.focusModeActive = true;
        }, false, { system: true });

        if (!silent) {
            this.deps.showNotification?.(getLabel('focusMode.activated'), 'info', UI_TIMEOUTS.NOTIFICATION_BRIEF);
        }
        this._maybeShowExitMovedNotice();

        document.dispatchEvent(new CustomEvent(EVENTS.FOCUS_MODE_ACTIVATED, {
            detail: { restoring }
        }));

        // No-op unless ?layoutdebug=1. Deferred past the enter transition so the
        // rects it reports are the settled ones, not mid-animation.
        if (this._layoutDebugEnabled()) {
            this._layoutDebugTimer = setTimeout(
                () => this._renderLayoutDebug(), UI_TIMEOUTS.TRANSITION_FALLBACK);
        }
    }

    /**
     * Deactivate focus mode: restore the chrome and glide the card back, then
     * reparent the button to #task-view once the chrome has faded in.
     */
    deactivate() {
        this._removeLayoutDebug();

        if (!this._active) return;
        this._active = false;
        // If the three-dots menu was open when focus mode was toggled off,
        // clear the body-class flag so the backdrop blur doesn't linger.
        this.deps.getBody?.()?.classList.remove(DOM_CLASSES.FOCUS_MODE_MENU_OPEN);

        // D7: the Task panel only exists inside focus view — if it's the
        // active carousel panel, return to Routine before restoring chrome
        // (goTo('task-view') is always allowed regardless of gates).
        const focusTaskPanel = this.deps.getElementById(DOM_IDS.FOCUS_TASK_PANEL);
        if (focusTaskPanel?.classList.contains(DOM_CLASSES.SHOW)) {
            this.deps.showTaskView?.();
        }

        // Restore chrome to the tab order / accessibility tree.
        for (const el of this._getInertChromeElements()) {
            el.inert = false;
        }

        this._switchLayout(() => this.deps.getBody().classList.remove(DOM_CLASSES.FOCUS_MODE));

        // After the animation completes:
        setTimeout(() => {
            // Restore undo/redo buttons to their original footer location
            const undoRedo = this.deps.getElementById(DOM_IDS.UNDO_REDO_BUTTONS);
            if (undoRedo && this._undoRedoOriginalParent) {
                if (this._undoRedoNextSibling && this._undoRedoNextSibling.parentNode === this._undoRedoOriginalParent) {
                    this._undoRedoOriginalParent.insertBefore(undoRedo, this._undoRedoNextSibling);
                } else {
                    this._undoRedoOriginalParent.appendChild(undoRedo);
                }
                this._undoRedoOriginalParent = null;
                this._undoRedoNextSibling = null;
            }

            // Restore nav-dots to its original footer location
            const navDots = this.deps.getElementById(DOM_IDS.NAV_DOTS);
            if (navDots && this._navDotsOriginalParent) {
                if (this._navDotsNextSibling && this._navDotsNextSibling.parentNode === this._navDotsOriginalParent) {
                    this._navDotsOriginalParent.insertBefore(navDots, this._navDotsNextSibling);
                } else {
                    this._navDotsOriginalParent.appendChild(navDots);
                }
                this._navDotsOriginalParent = null;
                this._navDotsNextSibling = null;
            }

            // Hand focus back to whatever opened focus view — LAST, deliberately.
            // Three things above would each defeat an earlier call: the opener is
            // hidden while body still carries .focus-mode, it sits in a subtree that
            // is inert until the loop above clears it, and this timeout REPARENTS
            // this._button (the usual opener), which blurs it. Restoring here is the
            // first point where the target is visible, focusable and settled.
            this._restoreFocusAfterExit();
        }, 400);

        const settings = this.deps.AppState?.get?.()?.settings;
        const onboardingCompleted = !!settings?.onboardingCompleted;
        // Is this the first-run "graduation" exit? Two first-run shapes reach it:
        //   • learn  → onboardingCompleted is still false until this exit
        //   • create/sample → onboardingCompleted was marked true upfront, but
        //     startFocusViewForNewRoutine set firstRunFocusExitPending at landing
        // Either way the onboarding manager owns the first-exit prompt (merged
        // Home View welcome or the tour prompt), so the generic "Back in Home
        // View" toast would just be redundant noise on that one exit.
        const firstRunFocusExit = !onboardingCompleted || !!settings?.firstRunFocusExitPending;

        this.deps.AppState?.update?.(state => {
            state.settings.focusModeActive = false;
            // One-shot: consume the flag so normal, later exits still toast.
            if (state.settings.firstRunFocusExitPending) {
                state.settings.firstRunFocusExitPending = false;
            }
        }, false, { system: true });

        if (!firstRunFocusExit) {
            this.deps.showNotification?.(getLabel('focusMode.deactivated'), 'info', UI_TIMEOUTS.NOTIFICATION_BRIEF);
        }

        document.dispatchEvent(new CustomEvent(EVENTS.FOCUS_MODE_DEACTIVATED));
    }

    /**
     * Check if focus mode is currently active.
     * @returns {boolean}
     */
    isActive() {
        return this._active;
    }

    /**
     * Clean up all event listeners.
     */
    /**
     * Drop the exit button's dwell listeners (hover and keyboard focus) and
     * any armed timer.
     * @private
     */
    _detachExitHover() {
        if (this._exitBtn && this._exitHoverEnterHandler) {
            this._exitBtn.removeEventListener('mouseenter', this._exitHoverEnterHandler);
            this._exitBtn.removeEventListener('mouseleave', this._exitHoverLeaveHandler);
            this._exitBtn.removeEventListener('focus', this._exitFocusHandler);
            this._exitBtn.removeEventListener('blur', this._exitBlurHandler);
        }
        clearTimeout(this._exitHoverTimer);
        this._exitHoverTimer = null;
        this._exitHoverEnterHandler = null;
        this._exitHoverLeaveHandler = null;
        this._exitFocusHandler = null;
        this._exitBlurHandler = null;
    }

    destroy() {
        this._modeClassObserver?.disconnect();
        this._modeClassObserver = null;
        if (this._panelChangeHandler) {
            document.removeEventListener(EVENTS.PANEL_CAROUSEL_CHANGED, this._panelChangeHandler);
            this._panelChangeHandler = null;
        }
        clearTimeout(this._viewSwitchTimer);
        this.deps.getBody?.()?.classList.remove(DOM_CLASSES.VIEW_SWITCHING);
        if (this._layoutDebugTimer) {
            clearTimeout(this._layoutDebugTimer);
            this._layoutDebugTimer = null;
        }
        this._removeLayoutDebug();
        if (this._actionBtn && this._actionClickHandler) {
            this._actionBtn.removeEventListener('click', this._actionClickHandler);
            this._actionClickHandler = null;
        }
        if (this._button && this._clickHandler) {
            this._button.removeEventListener('click', this._clickHandler);
        }
        if (this._keyHandler) {
            document.removeEventListener('keydown', this._keyHandler, { capture: true });
        }
        if (this._menuBtn && this._menuBtnHandler) {
            this._menuBtn.removeEventListener('click', this._menuBtnHandler);
        }
        if (this._exitBtn && this._exitBtnHandler) {
            this._exitBtn.removeEventListener('click', this._exitBtnHandler);
        }
        this._detachExitHover();
        if (this._menu && this._menuClickHandler) {
            this._menu.removeEventListener('click', this._menuClickHandler);
        }
        if (this._menuOutsideClickHandler) {
            document.removeEventListener('click', this._menuOutsideClickHandler);
        }
        if (this._modeModal && this._modeRadioHandler) {
            this._modeModal.removeEventListener('change', this._modeRadioHandler);
        }
        if (this._modeModal && this._modeBackdropHandler) {
            this._modeModal.removeEventListener('click', this._modeBackdropHandler);
        }
        if (this._modeModal && this._modeCancelHandler) {
            this._modeModal.removeEventListener('cancel', this._modeCancelHandler);
        }
        if (this._modeModal && this._modeClosedHandler) {
            this._modeModal.removeEventListener('close', this._modeClosedHandler);
        }
        if (this._modeDoneHandler) {
            const doneBtn = this.deps.getElementById(DOM_IDS.FOCUS_MODE_MODE_DONE_BTN);
            doneBtn?.removeEventListener('click', this._modeDoneHandler);
        }
        // Remove the menu + modal DOM nodes (they were appended to <body>)
        this._menuBtn?.remove();
        this._menu?.remove();
        this._exitBtn?.remove();
        this._actionBtn?.remove();
        this._actionBtn = null;
        if (this._modeModal?.open) this._modeModal.close();
        this._modeModal?.remove();
        this._emptyStateHint?.remove();

        // Restore undo/redo buttons synchronously so they don't get stranded
        // on <body> if destroy() runs while focus mode is active (boot retry).
        const undoRedo = this.deps.getElementById(DOM_IDS.UNDO_REDO_BUTTONS);
        if (undoRedo && this._undoRedoOriginalParent) {
            if (this._undoRedoNextSibling && this._undoRedoNextSibling.parentNode === this._undoRedoOriginalParent) {
                this._undoRedoOriginalParent.insertBefore(undoRedo, this._undoRedoNextSibling);
            } else {
                this._undoRedoOriginalParent.appendChild(undoRedo);
            }
        }
        const navDots = this.deps.getElementById(DOM_IDS.NAV_DOTS);
        if (navDots && this._navDotsOriginalParent) {
            if (this._navDotsNextSibling && this._navDotsNextSibling.parentNode === this._navDotsOriginalParent) {
                this._navDotsOriginalParent.insertBefore(navDots, this._navDotsNextSibling);
            } else {
                this._navDotsOriginalParent.appendChild(navDots);
            }
        }

        // Clear inert from chrome so a subsequent reinit doesn't start with
        // half the UI unreachable.
        for (const el of this._getInertChromeElements()) {
            el.inert = false;
        }

        this._clickHandler = null;
        this._keyHandler = null;
        this._button = null;
        this._progressRow = null;
        this._undoRedoOriginalParent = null;
        this._undoRedoNextSibling = null;
        this._navDotsOriginalParent = null;
        this._navDotsNextSibling = null;
        this._menuBtn = null;
        this._menu = null;
        this._menuOpen = false;
        this._menuBtnHandler = null;
        this._exitBtn = null;
        this._exitBtnHandler = null;
        this._menuClickHandler = null;
        this._menuOutsideClickHandler = null;
        this._modeItem = null;
        this._routinesItem = null;
        this._inputBarItem = null;
        this._themesItem = null;
        this._modeModal = null;
        this._modeHeading = null;
        this._modeModalOpen = false;
        this._modeRadioHandler = null;
        this._modeBackdropHandler = null;
        this._modeCancelHandler = null;
        this._modeClosedHandler = null;
        this._modeDoneHandler = null;
        this._modeFocusReturnTarget = null;
        this._emptyStateHint = null;
        this._active = false;
        this.initialized = false;
        this.deps.getBody().classList.remove(DOM_CLASSES.FOCUS_MODE);
        // No state write: destroy() is teardown (boot retry, tests), not the user
        // leaving Focus View — that is the exit path, which saves it. Saving
        // "off" here turned the user's Focus View off on every boot retry, and
        // the rebuilt view reads that saved setting to decide whether to open.
    }
}

// ============================================================================
// MODULE INITIALIZATION
// ============================================================================

/**
 * Initialize the FocusMode module.
 * @returns {FocusMode} The initialized instance
 */
export function initFocusMode() {
    if (focusModeInstance) {
        return focusModeInstance;
    }

    focusModeInstance = new FocusMode();
    focusModeInstance.init();
    return focusModeInstance;
}

/**
 * Get the current FocusMode instance.
 * @returns {FocusMode|null}
 */
export function getFocusMode() {
    return focusModeInstance;
}
