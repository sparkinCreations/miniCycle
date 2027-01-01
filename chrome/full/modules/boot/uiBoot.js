/**
 * miniCycle UI Boot Module
 *
 * Handles ALL UI setup via the initUIBoot() entrypoint. This is the THIRD
 * phase of the 3-phase boot sequence (core → feature → ui).
 *
 * Responsibilities:
 * - All global DOM event listeners (keyboard shortcuts, clicks)
 * - UI helper functions (loaders, overlays)
 * - Device detection fallback
 * - Task input and menu button listeners
 * - Loader hiding and input focus
 *
 * MAIN ENTRYPOINT:
 * - initUIBoot({ GlobalUtils, deps, appContextMod })
 *   Called by orchestrator.js after data load
 *
 * ARCHITECTURE:
 * - orchestrator.js is a pure sequence controller (no UI logic)
 * - uiBoot.js owns ALL UI setup via initUIBoot()
 * - Zero window.* globals - uses appContext grouped APIs
 *
 * IMPORT RULES:
 * - This file CAN import from coreBoot.js
 * - This file CAN import from featureBoot.js
 * - This file uses appContext.js getters for cross-module access
 *
 * @module boot/uiBoot
 * @version 2.0.0
 * @see {@link module:boot/coreBoot} - First phase (core initialization)
 * @see {@link module:boot/featureBoot} - Second phase (feature initialization)
 */

/**
 * @typedef {Object} UIBootOptions
 * @property {Object} GlobalUtils - GlobalUtils module reference
 * @property {Object} deps - Dependencies container with ui, utils, core
 * @property {Object} appContextMod - appContext module for grouped API access
 */

/**
 * @typedef {Object} FinalizeUIOptions
 * @property {Object} GlobalUtils - GlobalUtils module reference
 * @property {Object} deps - Dependencies container
 * @property {Function} getHandleCompleteAllTasks - Getter for complete all handler
 * @property {Function} getInitializeModeSelector - Getter for mode selector init
 * @property {Function} getUpdateMoveArrowsVisibility - Getter for move arrows update
 * @property {Function} getInitCompletedTasksSection - Getter for completed tasks init
 * @property {Function} getRecurringPanel - Getter for recurring panel
 * @property {Function} getDeviceDetectionManager - Getter for device detection
 */

// ============================================================================
// MODULE-LEVEL DEPS (set via initUIBoot from appContextMod)
// ============================================================================
// NOTE: No appContext fallback - all dependencies come through initUIBoot
// This avoids versioned/unversioned module instance mismatch issues

import { DOM_IDS, DOM_SELECTORS, DOM_CLASSES, UI_TIMEOUTS, BOOT_TIMEOUTS, EVENTS, BACKUP_TRIGGERS, GESTURE, KEYBOARD_SHORTCUTS, SINGLE_KEY_SHORTCUTS, shortcutKeyName, STORAGE_KEYS, LIMITS } from '../core/constants.js';
import { hideLongPressHint, installTitleLongPressHints } from '../utils/longPressHint.js';
import { replayAnimationClass } from '../utils/motionPreference.js';
import { getLabel } from '../labels/labelResolver.js';
import { initNativeShell, isNativeApp } from '../platform/capacitorBridge.js';
import { isDesktopApp } from '../platform/desktopBridge.js';
import { goToLiteVersion } from '../utils/liteVersion.js';
import { featureAvailability } from '../utils/featureAvailability.js';
import { initHeaderLayout } from '../ui/headerLayoutManager.js';
import { isTextEntryTarget, undoRedoShortcut, appShortcutText, undoShortcutText, setShortcutHint } from '../utils/keyboardNav.js';
import { USER_MANUAL_PATH, runsAsInstalledApp } from '../utils/userManualLink.js';
import { createTextLimitCheck } from '../utils/textLimit.js';

let _appContextMod = null;

// Getters that use the injected appContextMod (using grouped APIs)
const getAppState = () => _appContextMod?.state?.()?.AppState || null;
const getShowNotification = () => _appContextMod?.ui?.()?.showNotification || null;
const getStateApi = () => _appContextMod?.state?.() || null;
const getUndoApi = () => _appContextMod?.undo?.() || null;
const getUiApi = () => _appContextMod?.ui?.() || null;
const getCycleApi = () => _appContextMod?.cycle?.() || null;
const getDeviceDetectionManager = () => _appContextMod?.ui?.()?.deviceDetectionManager || null;
const getGetModal = () => _appContextMod?.ui?.()?.getModal || null;

/**
 * Replace a persistent listener on a live element/document across in-page boot retries.
 * Versioned re-imports create fresh function identities, so safeAddEventListener()
 * alone cannot remove the prior boot attempt's handler.
 *
 * @param {EventTarget|null} element
 * @param {string} event
 * @param {string} key
 * @param {Function} handler
 * @param {Object} [options]
 */
function replaceStoredEventListener(element, event, key, handler, options) {
  if (!element) return;

  if (typeof element[key] === 'function') {
    element.removeEventListener(event, element[key], options);
  }

  element[key] = handler;
  element.addEventListener(event, handler, options);
}

/**
 * Remove a listener previously attached via replaceStoredEventListener.
 * Retry-safe: removes by the reference stored on the element, so the newest
 * boot can detach a prior boot's differently-versioned handler.
 *
 * @param {EventTarget|null} element
 * @param {string} event
 * @param {string} key
 * @param {Object} [options]
 */
function removeStoredEventListener(element, event, key, options) {
  if (element && typeof element[key] === 'function') {
    element.removeEventListener(event, element[key], options);
    element[key] = null;
  }
}

// Stored-listener keys for the main-menu document handlers. Keyed attach/detach
// (not plain add/removeEventListener) keeps them retry-safe AND, because the
// handlers are stable module references, guarantees at most one of each is ever
// attached — reopening replaces instead of stacking (July 2026 boot audit, M3).
const MENU_ESC_KEY = '__miniCycleUiBootMenuEscHandler';
const MENU_OUTSIDE_KEY = '__miniCycleUiBootMenuCloseOutsideHandler';

// ============================================================================
// GLOBAL EVENT LISTENERS
// ============================================================================

/** Real-input events that precede every user gesture (click, tap, key press). */
const FIRST_INPUT_EVENTS = Object.freeze(['pointerdown', 'keydown']);
// Stored on `document`, not in a module variable: a boot retry re-imports this module
// under a new version, and only a key on the live element lets the newer boot remove
// the older attempt's listener (same reason as replaceStoredEventListener above).
const FIRST_INPUT_KEY = '__miniCycleUiBootFirstInputUndoHandler';
const FIRST_INPUT_OPTIONS = Object.freeze({ capture: true });

/**
 * Switch undo on at the user's first real input, before that gesture's own handler runs.
 *
 * Undo starts disabled (AppGlobalState.isInitializing) so boot-time writes never
 * become undo steps. Turning it on used to be each gesture's job, and several never
 * did it — measured Sep 2026: with Complete Cycle or a mode switch as the first
 * action after load, Undo did nothing (STATE_TRUTH_MIGRATION #13). A real click, tap
 * or key press always fires a trusted pointerdown or keydown first, so ONE
 * capture-phase listener on the document covers every gesture, including ones added
 * later. Scripted events (isTrusted false) are ignored, so nothing boot dispatches
 * can enable undo early. The listener removes itself after the first real input, and
 * re-arming (boot retry) replaces the previous listener instead of stacking one.
 *
 * @param {Function} enable - Switches undo on (undo API enableOnFirstInteraction)
 * @returns {void}
 */
export function armUndoOnFirstInput(enable) {
  disarmUndoOnFirstInput();
  const handler = (event) => {
    if (!event.isTrusted) return;
    disarmUndoOnFirstInput();
    try {
      enable();
    } catch {
      // Undo API not wired (boot failure path) — the gesture itself must still run
    }
  };
  document[FIRST_INPUT_KEY] = handler;
  FIRST_INPUT_EVENTS.forEach(type => document.addEventListener(type, handler, FIRST_INPUT_OPTIONS));
}

/**
 * Remove the first-input listener, if armed (including one armed by a previous boot).
 * @returns {void}
 */
export function disarmUndoOnFirstInput() {
  const handler = document[FIRST_INPUT_KEY];
  if (typeof handler !== 'function') return;
  document[FIRST_INPUT_KEY] = null;
  FIRST_INPUT_EVENTS.forEach(type => document.removeEventListener(type, handler, FIRST_INPUT_OPTIONS));
}

/**
 * Attach all global event listeners
 * Called from orchestrator.js after modules are loaded
 * @param {Object} GlobalUtils - GlobalUtils module reference
 * @param {Object} options - Configuration options
 */
export function attachGlobalEventListeners(_GlobalUtils, _options = {}) {
  // ========== First real input switches undo on ==========
  armUndoOnFirstInput(() => _appContextMod?.getUndoApi?.()?.enableOnFirstInteraction?.());

  // ========== Keyboard Shortcuts ==========
  replaceStoredEventListener(
    document,
    'keydown',
    '__miniCycleUiBootGlobalKeydownHandler',
    handleGlobalKeydown
  );
  labelShortcutTargets();
  // Focus View's two buttons are built by focusMode.js, possibly after this
  // runs; label them when the view first changes. Stored key: a boot retry
  // replaces it instead of stacking another.
  replaceStoredEventListener(document, EVENTS.FOCUS_MODE_ACTIVATED, '__miniCycleShortcutLabelOn', labelShortcutTargets);
  replaceStoredEventListener(document, EVENTS.FOCUS_MODE_DEACTIVATED, '__miniCycleShortcutLabelOff', labelShortcutTargets);

  // ========== Global Click: Hide Task Buttons ==========
  replaceStoredEventListener(
    document,
    'click',
    '__miniCycleUiBootTaskButtonsClickHandler',
    handleGlobalClickForTaskButtons
  );

  // ========== Touch tap: Hide Task Buttons (WebKit) ==========
  // iOS WebKit sends NO click for a tap on non-interactive background (measured
  // Oct 2026 in the WebKit journey job: pointerdown, touchstart, pointerup,
  // touchend — and nothing else), so the click above never fired there and an
  // open option row could not be dismissed by tapping elsewhere. A touch that
  // ends where it began is that tap. Running the dismiss twice where a click
  // DOES follow (Chromium) is harmless: it only removes classes.
  replaceStoredEventListener(
    document,
    'pointerdown',
    '__miniCycleUiBootTapStartHandler',
    handleTouchTapStart,
    { passive: true }
  );
  replaceStoredEventListener(
    document,
    'pointerup',
    '__miniCycleUiBootTapEndHandler',
    handleTouchTapEnd,
    { passive: true }
  );

  // ========== Long press shows a control's hover text (touch) ==========
  // Every control with a title answers a hold with the same bubble the
  // icon-only buttons use (utils/longPressHint.js says where it stands aside).
  installTitleLongPressHints();

  // ========== Escape: drop every transient UI state ==========
  replaceStoredEventListener(
    document,
    'keydown',
    '__miniCycleUiBootEscapeResetHandler',
    handleGlobalEscapeReset
  );

  // ========== Reset Notification Position ==========
  replaceStoredEventListener(
    document.getElementById(DOM_IDS.RESET_NOTIFICATION_POSITION),
    'click',
    '__miniCycleUiBootResetNotificationClickHandler',
    handleResetNotificationPosition
  );

  // ========== Reset Task View Layout ==========
  replaceStoredEventListener(
    document.getElementById(DOM_IDS.RESET_TASK_VIEW_LAYOUT),
    'click',
    '__miniCycleUiBootResetTaskViewLayoutClickHandler',
    handleResetTaskViewLayoutClick
  );

  // ========== First Touch Interaction ==========
  replaceStoredEventListener(
    document,
    'touchstart',
    '__miniCycleUiBootFirstTouchHandler',
    handleFirstTouchInteraction,
    { once: true, passive: true }
  );

  // ========== Passive Touchstart (for scroll performance) ==========
  replaceStoredEventListener(
    document,
    'touchstart',
    '__miniCycleUiBootPassiveTouchstartHandler',
    handlePassiveTouchstart,
    { passive: true }
  );

}

/**
 * Attach task input event listeners
 * @param {Object} GlobalUtils - GlobalUtils module reference
 * @param {HTMLElement} taskInput - Task input element
 * @param {HTMLElement} addTaskButton - Add task button element
 * @param {Object} appContextMod - appContext module (versioned import)
 */
export function attachTaskInputListeners(_GlobalUtils, taskInput, addTaskButton, appContextMod) {
  // Adding a task through the input bar is a discovery of the add action:
  // modeManager owns the + button's shimmer and the saved flag, so tell it.
  function dismissFirstTimeShimmer() {
    document.getElementById(DOM_IDS.QUICK_ACTIONS_BTN)?.classList.remove(DOM_CLASSES.FIRST_TIME_SHIMMER);
    document.dispatchEvent(new CustomEvent(EVENTS.ADD_TASK_DISCOVERED));
  }

  // Add Task Button (Click)
  if (addTaskButton) {
    replaceStoredEventListener(addTaskButton, 'click', '__miniCycleUiBootAddTaskClickHandler', () => {
      // Enable undo system on first user interaction
      try {
        appContextMod?.getUndoApi?.()?.enableOnFirstInteraction?.();
      } catch {
        // API not ready yet - ok during early boot
      }

      const taskText = taskInput?.value?.trim() || '';
      if (!taskText) {
        console.warn('⚠ Cannot add an empty task.');
        return;
      }

      try {
        const taskApi = appContextMod.getTaskApi();
        taskApi?.add?.(taskText);
        dismissFirstTimeShimmer();
      } catch (e) {
        console.error('❌ Failed to add task:', e);
        getShowNotification()?.('❌ ' + getLabel('notify.taskAddFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
      }
      // No unconditional clear here. taskDOM.finalizeTaskCreation empties the
      // input once the task actually exists; clearing regardless wiped the text
      // whenever validation REJECTED it (over the character limit, task limit
      // reached) and made the user retype the whole thing just to trim it.
    });
  } else {
    console.warn('⚠️ addTaskButton element not found!');
  }

  // Task Input (typing): over the character limit, say so now, not only when
  // the add is rejected (Dec 2026 review). utils/textLimit.js.
  if (taskInput) {
    replaceStoredEventListener(taskInput, 'input', '__miniCycleUiBootTaskInputLimitHandler', createTextLimitCheck(taskInput, {
      limit: LIMITS.TASK_CHARACTER_INPUT,
      onOver: () => getShowNotification()?.(getLabel('notify.taskCharLimit', { vars: { limit: LIMITS.TASK_CHARACTER_INPUT } }), 'warning', UI_TIMEOUTS.NOTIFICATION_SHORT)
    }));
  }

  // Task Input (Enter Key)
  if (taskInput) {
    replaceStoredEventListener(taskInput, 'keypress', '__miniCycleUiBootTaskInputKeypressHandler', (event) => {
      if (event.key === 'Enter') {
        // Enable undo system on first user interaction
        try {
          appContextMod?.getUndoApi?.()?.enableOnFirstInteraction?.();
        } catch {
          // API not ready yet - ok during early boot
        }

        event.preventDefault();
        const taskText = taskInput.value?.trim() || '';
        if (!taskText) {
          console.warn('⚠ Cannot add an empty task.');
          return;
        }

        try {
          const taskApi = appContextMod.getTaskApi();
          taskApi?.add?.(taskText);
          dismissFirstTimeShimmer();
        } catch (e) {
          console.error('❌ Failed to add task:', e);
          getShowNotification()?.('❌ ' + getLabel('notify.taskAddFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        }
        // See the button handler above: the success path clears the input in
        // finalizeTaskCreation; a rejected add must leave the text to edit.
      }
    });
  }

}

/**
 * Attach menu button event listener
 * @param {Object} GlobalUtils - GlobalUtils module reference
 * @param {HTMLElement} menuButton - Menu button element
 * @param {HTMLElement} menu - Menu container element
 */
export function attachMenuButtonListener(_GlobalUtils, menuButton, menu) {
  if (menuButton && menu) {
    replaceStoredEventListener(menuButton, 'click', '__miniCycleUiBootMenuButtonClickHandler', (event) => {
      event.stopPropagation();

      // Sync settings before showing menu
      try {
        getUiApi()?.syncCurrentSettingsToStorage?.();
      } catch {
        // APIs may not be ready - that's ok
      }

      menu.classList.toggle(DOM_CLASSES.VISIBLE);
      const isVisible = menu.classList.contains(DOM_CLASSES.VISIBLE);
      menuButton.setAttribute('aria-expanded', String(isVisible));
      // Mirror menu visibility on body so CSS (backdrop blur, button
      // elevation) can drive off body class — PWA-reliable alternative to
      // :has() per existing project convention (see mode-selector.css).
      document.body.classList.toggle(DOM_CLASSES.MAIN_MENU_OPEN, isVisible);

      if (isVisible) {
        // Re-apply section collapse state on every open. With "open one menu
        // section at a time" on, the menu must open fully collapsed each time —
        // menuManager sets this up once at boot, so without this the second
        // open still showed whatever was left expanded.
        try {
          getUiApi()?.applyMenuSectionOpenState?.();
        } catch {
          // APIs may not be ready - that's ok
        }

        menu._previousFocus = document.activeElement;
        // Focus first focusable element in menu
        const firstFocusable = menu.querySelector('button, [tabindex="0"]');
        // No focusVisible:false: when the menu was opened from the keyboard the
        // first item must show its ring; a pointer open does not show one anyway.
        if (firstFocusable) setTimeout(() => firstFocusable.focus(), UI_TIMEOUTS.FOCUS_DELAY_SHORT);

        // Show menu guided tour prompt (first open only)
        getUiApi()?.showMenuTourNotification?.();

        // Trap Tab focus within the menu while open. Unlike the app's <dialog>
        // modals (which get native top-layer focus trapping via .showModal()),
        // this <nav> overlay does not — so Tab would otherwise walk into the
        // content behind it. Wrap Tab/Shift+Tab at the menu's focusable edges.
        if (menu._trapHandler) menu.removeEventListener('keydown', menu._trapHandler);
        menu._trapHandler = (e) => {
          if (e.key !== 'Tab') return;
          const focusable = [...menu.querySelectorAll(DOM_SELECTORS.FOCUSABLE_ELEMENTS)]
            .filter(el => el.offsetParent !== null && !el.disabled);
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          const active = document.activeElement;
          if (e.shiftKey && (active === first || !menu.contains(active))) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && active === last) {
            e.preventDefault();
            first.focus();
          }
        };
        menu.addEventListener('keydown', menu._trapHandler);

        // Escape + click-outside attached via stored keys. Both handlers are
        // stable module references, so replaceStoredEventListener REPLACES the
        // prior boot/open's listener rather than orphaning a fresh closure —
        // fixing the leak where every open/hideMainMenu cycle stacked another
        // document keydown handler that fired on subsequent Escapes.
        replaceStoredEventListener(document, 'keydown', MENU_ESC_KEY, menuEscHandler);
        replaceStoredEventListener(document, 'click', MENU_OUTSIDE_KEY, closeMenuOnClickOutside);
      } else {
        // Toggle-close — detach all document listeners + trap, restore focus.
        closeMainMenu(menu, menuButton, { restoreFocus: true });
      }
    });
  }
}

// ============================================================================
// EVENT HANDLERS
// ============================================================================

// Mode order for Alt+Shift+M — the order the mode selector lists them.
const SHORTCUT_MODE_ORDER = ['auto-cycle', 'manual-cycle', 'todo-mode'];

// The control each shortcut stands for. aria-keyshortcuts on it lets a screen
// reader that supports the attribute say the key when the control is focused.
const SHORTCUT_TARGETS = Object.freeze({
  NEW_ROUTINE:      [DOM_IDS.NEW_MINI_CYCLE],
  OPEN_ROUTINE:     [DOM_IDS.ROUTINE_SWITCHER_BTN],
  NEXT_MODE:        [DOM_IDS.MODE_PICKER_BTN],
  FOCUS_VIEW:       [DOM_IDS.FOCUS_MODE_BTN, DOM_IDS.FOCUS_MODE_EXIT_BTN],
  TOGGLE_INPUT_BAR: [DOM_IDS.TOGGLE_TASK_INPUT_BTN],
  USER_MANUAL:      [DOM_IDS.OPEN_USER_MANUAL],
  OPEN_SETTINGS:    [DOM_IDS.OPEN_SETTINGS],
  OPEN_MENU:        [DOM_IDS.MENU_BUTTON, DOM_IDS.FOCUS_MODE_MENU_BTN],
  SHOW_SHORTCUTS:   [DOM_IDS.OPEN_SHORTCUTS_MODAL]
});

/**
 * Write aria-keyshortcuts onto each shortcut's control, from KEYBOARD_SHORTCUTS
 * so the advertised key cannot drift from the handled one — and show the key in
 * its tooltip, worded for the platform ("Switch routine (Option+Shift+O)" on a
 * Mac). Until Nov 2026 only a screen reader could learn a shortcut from the
 * control; a sighted user had to find the Keyboard Shortcuts list. Undo and
 * Redo (Ctrl/Cmd, handled in handleGlobalKeydown) get the same. Idempotent;
 * called again when Focus View builds its buttons late (they are created in JS).
 */
function labelShortcutTargets() {
  Object.keys(SHORTCUT_TARGETS).forEach((action) => {
    const keyName = shortcutKeyName(KEYBOARD_SHORTCUTS[action]);
    const keys = `Alt+Shift+${keyName}`;
    const hint = appShortcutText(keyName);
    SHORTCUT_TARGETS[action].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.setAttribute('aria-keyshortcuts', keys);
      setShortcutHint(el, hint);
    });
  });
  const undoBtn = document.getElementById(DOM_IDS.UNDO_BTN);
  const redoBtn = document.getElementById(DOM_IDS.REDO_BTN);
  undoBtn?.setAttribute('aria-keyshortcuts', 'Control+Z Meta+Z');
  redoBtn?.setAttribute('aria-keyshortcuts', 'Control+Y Meta+Shift+Z');
  setShortcutHint(undoBtn, undoShortcutText('undo'));
  setShortcutHint(redoBtn, undoShortcutText('redo'));
}

/**
 * Which app shortcut a keydown is, if any: Alt+Shift+<key> (KEYBOARD_SHORTCUTS),
 * or — only when the user turned them on — a single key (SINGLE_KEY_SHORTCUTS).
 * @param {KeyboardEvent} e
 * @returns {string|null} the action name
 */
function shortcutActionFor(e) {
  if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey) return null;
  if (e.altKey) {
    if (!e.shiftKey) return null;
    return Object.keys(KEYBOARD_SHORTCUTS).find((name) => KEYBOARD_SHORTCUTS[name] === e.code) || null;
  }
  if (getAppState()?.get?.()?.settings?.singleKeyShortcuts !== true) return null;
  const key = typeof e.key === 'string' && e.key.length === 1 ? e.key.toLowerCase() : '';
  if (!Object.prototype.hasOwnProperty.call(SINGLE_KEY_SHORTCUTS, key)) return null;
  // Shift+M is not M (Caps Lock is: it sends "M" with no Shift held). "?"
  // needs Shift on most layouts, so Shift is fine there.
  if (e.shiftKey && key !== '?') return null;
  if (e.target?.closest?.(DOM_SELECTORS.SINGLE_KEY_SKIP)) return null;
  return SINGLE_KEY_SHORTCUTS[key];
}

/**
 * Alt+Shift+<key> app shortcuts (KEYBOARD_SHORTCUTS in constants.js), and the
 * opt-in single keys that stand for some of them (SINGLE_KEY_SHORTCUTS).
 *
 * Each one clicks the control a user would — the same pattern as Quick
 * Actions, the main menu and the Focus View menu — so a shortcut cannot drift
 * from the button it stands for (and is counted the same way in action usage).
 * The buttons exist in the DOM even where they are hidden (Focus View hides the
 * header chrome); a DOM .click() still runs them.
 *
 * Off while typing (a letter shortcut must never eat a character), while a
 * dialog or the menu is open (the shortcut would act behind it), and on the
 * first-run screen (there is no routine yet).
 * @param {KeyboardEvent} e
 * @returns {boolean} true when the key was an app shortcut and was handled
 */
function handleAppShortcut(e) {
  const action = shortcutActionFor(e);
  if (!action) return false;

  // A text field only — a task's checkbox is an <input> too, and a shortcut
  // pressed with a task selected must still work.
  if (isTextEntryTarget(e.target)) return false;
  // The menu key also CLOSES the main menu, which counts as an overlay below
  // — as Escape does, through the same close path, focus going back to where
  // it was. A dialog open on top still wins.
  if (action === 'OPEN_MENU' && !document.querySelector('dialog[open]')) {
    const openMenu = document.querySelector(DOM_SELECTORS.MENU_CONTAINER_VISIBLE);
    if (openMenu) {
      closeMainMenu(openMenu, document.querySelector(DOM_SELECTORS.MENU_BUTTON), { restoreFocus: true });
      e.preventDefault();
      return true;
    }
  }
  if (isOverlayActive()) return false;
  if (document.body.classList.contains(DOM_CLASSES.APP_LOADING)) return false;

  const click = (id) => document.getElementById(id)?.click();
  switch (action) {
    case 'NEW_ROUTINE':      click(DOM_IDS.NEW_MINI_CYCLE); break;
    case 'OPEN_ROUTINE':     click(DOM_IDS.ROUTINE_SWITCHER_BTN); break;
    case 'TOGGLE_INPUT_BAR': click(DOM_IDS.TOGGLE_TASK_INPUT_BTN); break;
    case 'USER_MANUAL':      click(DOM_IDS.OPEN_USER_MANUAL); break;
    case 'OPEN_SETTINGS':    click(DOM_IDS.OPEN_SETTINGS); break;
    case 'SHOW_SHORTCUTS':   click(DOM_IDS.OPEN_SHORTCUTS_MODAL); break;
    case 'OPEN_MENU': {
      // One key for the view you are in: Focus View's ⋯ menu, or the header's
      // ☰ — and a second press closes it (the user's call, Oct 2026; the ☰'s
      // close is above). Opening moves focus into the menu; the ⋯ button
      // toggles, so closing it by a click leaves focus on a hidden item —
      // give it back to the button, as Escape does.
      if (document.body.classList.contains(DOM_CLASSES.FOCUS_MODE)) {
        const wasOpen = document.body.classList.contains(DOM_CLASSES.FOCUS_MODE_MENU_OPEN);
        click(DOM_IDS.FOCUS_MODE_MENU_BTN);
        if (wasOpen) document.getElementById(DOM_IDS.FOCUS_MODE_MENU_BTN)?.focus();
      } else {
        click(DOM_IDS.MENU_BUTTON);
      }
      break;
    }
    // No button to click: there is no control for "the routine before this
    // one". The switcher owns the step (and its frozen order); it opens the
    // routine the way the list does, notification included.
    case 'PREVIOUS_ROUTINE': getCycleApi()?.stepRecent?.(-1); break;
    case 'NEXT_ROUTINE':     getCycleApi()?.stepRecent?.(1); break;
    case 'FOCUS_VIEW':
      click(document.body.classList.contains(DOM_CLASSES.FOCUS_MODE)
        ? DOM_IDS.FOCUS_MODE_EXIT_BTN
        : DOM_IDS.FOCUS_MODE_BTN);
      break;
    case 'NEXT_MODE': {
      // Drive the selector, as Focus View's Switch Mode dialog does: its change
      // handler owns the switch, the save and the notification (which the
      // notification container's live region reads out).
      const selector = document.getElementById(DOM_IDS.MODE_SELECTOR);
      if (!selector) break;
      const next = SHORTCUT_MODE_ORDER[(SHORTCUT_MODE_ORDER.indexOf(selector.value) + 1) % SHORTCUT_MODE_ORDER.length];
      selector.value = next;
      selector.dispatchEvent(new Event('change', { bubbles: true }));
      break;
    }
  }
  e.preventDefault();
  return true;
}

/**
 * Global keyboard shortcut handler
 */
function handleGlobalKeydown(e) {
  if (handleAppShortcut(e)) return;

  // Undo: Ctrl/Cmd+Z. Redo: Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y. Not while typing —
  // undoRedoShortcut() says why.
  const action = undoRedoShortcut(e);
  if (!action) return;
  e.preventDefault();
  try {
    if (action === 'undo') getUndoApi()?.undo?.();
    else getUndoApi()?.redo?.();
  } catch (err) {
    console.warn(`⚠️ ${action} not available:`, err);
  }
}

/**
 * Global click handler — "light dismiss" for task UI states.
 * Clicking empty background clears lingering hover, drag, selection,
 * and task option button states. Excludes modals, menus, and panels.
 */
function handleGlobalClickForTaskButtons(event) {
  const target = event.target;

  // Ignore clicks on interactive surfaces that shouldn't trigger a dismiss
  const isIgnored =
    target.closest(`${DOM_SELECTORS.TASK}, ${DOM_SELECTORS.TASK_OPTIONS}`) ||
    target.closest(`${DOM_SELECTORS.DATA_MODAL}, dialog, ${DOM_SELECTORS.NOTIFICATION}`) ||
    target.closest(`#${DOM_IDS.UNDO_BTN}, #${DOM_IDS.REDO_BTN}, .undo-btn, .redo-btn`) ||
    target.closest(`${DOM_SELECTORS.MENU_CONTAINER}, #${DOM_IDS.QUICK_ACTIONS_WINDOW}, #${DOM_IDS.HELP_WINDOW}`);

  if (isIgnored) return;

  clearTransientTaskState();
}

// Where the current touch began, or null (not a touch, or already handled).
let _touchTapStart = null;

function handleTouchTapStart(event) {
  _touchTapStart = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null;
}

/**
 * A touch that ends within GESTURE.TAP_SLOP of where it began is a tap: run the
 * same light dismiss the click does. See the registration for why a click
 * alone is not enough on WebKit.
 */
function handleTouchTapEnd(event) {
  const start = _touchTapStart;
  _touchTapStart = null;
  if (event.pointerType !== 'touch' || !start) return;
  if (Math.abs(event.clientX - start.x) > GESTURE.TAP_SLOP ||
      Math.abs(event.clientY - start.y) > GESTURE.TAP_SLOP) return;
  handleGlobalClickForTaskButtons(event);
}

/**
 * Escape as a universal "put it back": when Escape reaches the document with
 * nothing to close — no open dialog (the browser closes those itself), no
 * open main menu (menuEscHandler closes it), no text field focused (the
 * field owns Escape) and no handler having claimed the key — drop every
 * transient state the light-dismiss click would: task option reveals,
 * long-press and drag marks, the body classes behind the menu and the
 * +-button backdrops, long-press hints, a stuck user-select; then tell the
 * modules that own state only they can see (tooltips, hover reveals, the
 * +-button dropdown) to drop theirs. The menu backdrop stuck over the page
 * after the task-options customizer (Oct 2026) is the kind of thing this
 * recovers from without a reload.
 */
function handleGlobalEscapeReset(event) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (document.querySelector('dialog[open]')) return;
  if (document.querySelector(DOM_SELECTORS.MENU_CONTAINER_VISIBLE)) return;
  const active = document.activeElement;
  if (active && (active.matches('input, textarea, select') || active.isContentEditable)) return;

  clearTransientTaskState();
  document.body.classList.remove(DOM_CLASSES.MAIN_MENU_OPEN, DOM_CLASSES.QUICK_ACTIONS_OPEN);
  document.body.style.userSelect = '';
  hideLongPressHint();
  document.dispatchEvent(new CustomEvent(EVENTS.UI_ESCAPE_RESET));
}

/**
 * The shared sweep behind the light-dismiss click and Escape: task option
 * buttons back to their resting visibility, every task row stripped of its
 * long-press / drag / drop marks and (unless the recurring panel is holding a
 * selection) its selection.
 */
function clearTransientTaskState() {
  const threeDotsEnabled = document.body.classList.contains(DOM_CLASSES.SHOW_THREE_DOTS_ENABLED);

  // Reset task option button visibility using CSS classes (not inline styles)
  document.querySelectorAll(DOM_SELECTORS.TASK_OPTIONS).forEach(action => {
    action.classList.remove(DOM_CLASSES.TASK_OPTIONS_VISIBLE);
    if (threeDotsEnabled) {
      action.classList.add(DOM_CLASSES.TASK_OPTIONS_FORCE_HIDDEN);
      // Mirror what TaskOptionsVisibilityController.setVisibility(false) does
      // (this boot module has no controller injected): hidden buttons leave
      // the tab order and the ⋯ trigger stops announcing expanded. Escape with
      // focus still on the trigger took this path and left aria-expanded="true"
      // over options that were gone (Oct 2026 audit).
      action.querySelectorAll('button.task-btn').forEach(btn => { btn.tabIndex = -1; });
      action.closest(DOM_SELECTORS.TASK)?.querySelector(DOM_SELECTORS.THREE_DOTS_BTN)?.setAttribute('aria-expanded', 'false');
    }
    // Clear any lingering inline styles from legacy code paths
    action.style.opacity = '';
    action.style.visibility = '';
    action.style.pointerEvents = '';
  });

  // Hoist recurring panel check outside the loop
  const recurringPanel = getGetModal()?.('recurringOverlay');
  const recurringPanelOpen = recurringPanel && !recurringPanel.classList.contains(DOM_CLASSES.HIDDEN);

  document.querySelectorAll(DOM_SELECTORS.TASK).forEach(task => {
    task.classList.remove(DOM_CLASSES.LONG_PRESSED, DOM_CLASSES.DRAGGABLE, DOM_CLASSES.DRAGGING, DOM_CLASSES.DROP_TARGET);

    // Keep selections while recurring panel is open
    if (!recurringPanelOpen) {
      task.classList.remove(DOM_CLASSES.SELECTED);
    }
  });
}

// Note: Switch modal deselection was previously handled here as a fallback.
// Removed in refactor (Apr 2026) — routineSwitcher.setupModalClickOutside()
// owns all deselection logic via _deselectRoutine().

/**
 * Handle reset task view layout click — confirms with the user, then
 * clears every saved position so all elements snap back to defaults.
 */
function handleResetTaskViewLayoutClick() {
  const showNotification = getShowNotification();
  const showConfirmationModal = getUiApi()?.showConfirmationModal;
  const resetTaskViewLayout = getUiApi()?.resetTaskViewLayout;

  if (typeof resetTaskViewLayout !== 'function') {
    console.warn('⚠️ resetTaskViewLayout not available');
    return;
  }

  const doReset = () => {
    try {
      const ok = resetTaskViewLayout();
      if (ok) {
        showNotification?.(getLabel('notify.taskViewLayoutReset'), 'success', UI_TIMEOUTS.NOTIFICATION_SHORT, { icon: 'sync' });
      } else {
        showNotification?.(getLabel('notify.taskViewLayoutResetFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_SHORT);
      }
    } catch (err) {
      console.error('❌ Failed to reset task view layout:', err);
      showNotification?.(getLabel('notify.taskViewLayoutResetFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_SHORT);
    }
  };

  if (typeof showConfirmationModal === 'function') {
    showConfirmationModal({
      title: getLabel('modal.resetTaskViewLayoutTitle'),
      icon: 'arrows-alt',
      message: getLabel('modal.resetTaskViewLayoutMessage'),
      confirmText: getLabel('modal.resetTaskViewLayoutConfirm'),
      callback: (confirmed) => {
        if (confirmed) doReset();
      }
    });
  } else {
    // Confirmation modal not available — proceed without confirmation.
    doReset();
  }
}

/**
 * Handle reset notification position click
 */
async function handleResetNotificationPosition() {

  // Use appContext getters
  const AppState = getAppState();
  const showNotification = getShowNotification();

  if (!AppState?.isReady?.()) {
    console.error('❌ AppState not ready for reset notification position');
    showNotification?.(getLabel('notify.positionResetFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_SHORT);
    return;
  }

  try {
    await AppState.update(state => {
      if (!state?.settings) {
        state.settings = {};
      }
      state.settings.notificationPosition = { x: 0, y: 0 };
      state.settings.notificationPositionModified = false;
    }, true, { system: true });

    // Use grouped API
    try {
      getUiApi()?.resetNotificationPosition?.();
    } catch (e) {
      console.warn('⚠️ Could not reset notification position UI:', e);
    }

    showNotification?.(getLabel('notify.positionReset'), 'success', UI_TIMEOUTS.NOTIFICATION_SHORT, { icon: 'sync' });
  } catch (error) {
    console.error('❌ Failed to reset notification position:', error);
    showNotification?.(getLabel('notify.positionResetFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_SHORT);
  }
}

/**
 * Handle first touch interaction (for enabling audio, etc.)
 */
function handleFirstTouchInteraction() {
  // Use grouped API
  try {
    const stateApi = getStateApi();
    if (stateApi?.AppGlobalState) {
      stateApi.AppGlobalState.hasInteracted = true;
    }
  } catch {
    // stateApi not registered yet - fallback silently
    console.warn('⚠️ First touch before stateApi ready');
  }
}

/**
 * Passive touchstart handler (for scroll performance)
 */
function handlePassiveTouchstart() {
  // Empty - just ensures passive listener is registered
}

/**
 * Detach the main menu's document-level Escape + click-outside handlers and
 * its Tab-trap. Idempotent and retry-safe (removes via the stored keys).
 * @param {HTMLElement|null} menu
 */
function teardownMenuListeners(menu) {
  removeStoredEventListener(document, 'keydown', MENU_ESC_KEY);
  removeStoredEventListener(document, 'click', MENU_OUTSIDE_KEY);
  if (menu?._trapHandler) {
    menu.removeEventListener('keydown', menu._trapHandler);
    menu._trapHandler = null;
  }
}

/**
 * Close the main menu: strip visible state, detach every menu listener, and
 * (optionally) restore focus to whatever was focused before it opened.
 * The single close path for Escape, outside-click, and toggle-close so no
 * caller can leave a partial set of listeners attached.
 * @param {HTMLElement} menu
 * @param {HTMLElement|null} menuButton
 * @param {{restoreFocus?: boolean}} [opts]
 */
function closeMainMenu(menu, menuButton, { restoreFocus = false } = {}) {
  menu.classList.remove(DOM_CLASSES.VISIBLE);
  document.body.classList.remove(DOM_CLASSES.MAIN_MENU_OPEN);
  menuButton?.setAttribute('aria-expanded', 'false');
  teardownMenuListeners(menu);
  // Plain focus: this is the keyboard close (Escape), and the user has to
  // see where they landed. The focusVisible:false hint hid the ring in every
  // browser that honours it (WCAG 2.4.7; Oct 2026 audit).
  if (restoreFocus) menu._previousFocus?.focus();
}

/**
 * Document keydown handler — Escape closes the menu. Stable module-level
 * reference (attached via MENU_ESC_KEY) so reopening never orphans a per-open
 * closure.
 */
function menuEscHandler(event) {
  if (event.key !== 'Escape') return;
  // Escape with a dialog open (the quick-actions picker, a confirmation)
  // belongs to that dialog — the browser closes it; the menu stays.
  if (document.querySelector('dialog[open]')) return;
  const menu = document.querySelector(DOM_SELECTORS.MENU_CONTAINER);
  if (!menu) return;
  const menuButton = document.querySelector(DOM_SELECTORS.MENU_BUTTON);
  // Self-healing: if the menu was already closed by another path
  // (menuManager.hideMainMenu strips only the visible class, leaving this
  // handler attached), detach quietly — never steal focus from whatever the
  // user is interacting with now.
  if (!menu.classList.contains(DOM_CLASSES.VISIBLE)) { teardownMenuListeners(menu); return; }
  closeMainMenu(menu, menuButton, { restoreFocus: true });
}

/**
 * Document click handler — closes the menu when clicking outside it.
 */
function closeMenuOnClickOutside(event) {
  const menu = document.querySelector(DOM_SELECTORS.MENU_CONTAINER);
  if (!menu) return;
  const menuButton = document.querySelector(DOM_SELECTORS.MENU_BUTTON);
  // Self-healing guard (see menuEscHandler): the menu may have been closed by a
  // menu-item click via hideMainMenu, leaving this handler attached. Detach
  // without touching focus instead of yanking it back mid-interaction.
  if (!menu.classList.contains(DOM_CLASSES.VISIBLE)) { teardownMenuListeners(menu); return; }
  // A click inside a <dialog> is not "outside the menu": the quick-actions
  // picker (the + slot) lives in the top layer, attached to <body>, so picking
  // an action used to close the menu underneath it mid-add (Oct 2026). Any
  // dialog, not just an open one: the item's own handler closes the picker
  // before this document listener runs, so `dialog[open]` would already miss.
  // Anything opened from the menu that wants the menu closed closes it itself.
  if (event.target?.closest?.('dialog')) return;
  if (!menu.contains(event.target) && !menuButton?.contains(event.target)) {
    closeMainMenu(menu, menuButton, { restoreFocus: true });
  }
}

// ============================================================================
// UI HELPERS
// ============================================================================

/**
 * Check if any overlay/modal is currently active
 * Used by various modules to determine if UI interactions should be blocked
 * @returns {boolean} True if an overlay is active
 */
export function isOverlayActive() {
  // Catch-all for any open dialog (covers dynamically created dialogs like #badge-detail-overlay)
  if (document.querySelector('dialog[open]')) return true;
  if (document.querySelector(DOM_SELECTORS.MENU_CONTAINER_VISIBLE)) return true;

  // NOTE: do NOT include `.notification-container .notification` here. Toast
  // notifications auto-dismiss in 2-8s and are popovers (not modal blockers) —
  // including them would block swipe gestures every time a toast is visible.
  // The separate `isDraggingNotification` check handles the case where the
  // user is actively dragging a notification.
  //
  // Migrated to <dialog> — the `dialog[open]` check above handles them correctly:
  //  - `#storage-viewer-overlay` (was a div with .hidden toggling)
  //  - `#testing-modal` (was opened via inline `style.display = 'flex'`)
  // Don't re-add their old detection patterns here; they'd over-match because
  // the elements always exist in the DOM regardless of open state.
  const overlaySelectors = [
    '.onboarding-modal:not([style*="display: none"])'
  ];

  return overlaySelectors.some(selector => document.querySelector(selector));
}

/**
 * Update navigation dots for task/stats panel switching
 */
export function updateNavDots() {
  const statsPanel = document.getElementById(DOM_IDS.STATS_PANEL);
  const statsVisible = statsPanel && statsPanel.classList.contains(DOM_CLASSES.SHOW);
  const dots = document.querySelectorAll(DOM_SELECTORS.DOT);

  if (dots.length === 2) {
    dots[0].classList.toggle(DOM_CLASSES.ACTIVE, !statsVisible);
    dots[1].classList.toggle(DOM_CLASSES.ACTIVE, statsVisible);
  }
}

/**
 * Hide the app loader/splash screen
 */
export function hideAppLoader() {
  setTimeout(() => {
    const appLoader = document.getElementById(DOM_IDS.APP_LOADER);

    // First-run choice screen: boot is done but the user hasn't picked yet.
    // Mark the app loaded NOW (so the HTML 60s lite failsafe can't fire while
    // they read the buttons) and defer the actual hide until the inline
    // controller dispatches 'firstrun:choice'. See FIRST_RUN_CHOICE_SCREEN_PLAN.md.
    if (appLoader?.getAttribute('data-awaiting-choice') === 'true') {
      document.documentElement.dataset.appLoaded = 'true';
      document.addEventListener('firstrun:choice', () => dismissAppLoader(appLoader), { once: true });
      return;
    }

    dismissAppLoader(appLoader);
  }, 500);
}

/**
 * Actually fade out and remove the splash (shared by the normal boot path and
 * the deferred first-run-choice path).
 * @param {HTMLElement|null} appLoader
 */
function dismissAppLoader(appLoader) {
  // Remove app-loading class to reveal main content (prevents CLS during boot)
  document.body.classList.remove(DOM_CLASSES.APP_LOADING);

  if (appLoader) {
    appLoader.classList.add(DOM_CLASSES.FADE_OUT);
    setTimeout(() => {
      appLoader.style.display = 'none';
      // Signal successful load via dataset (HTML checks this instead of window.*)
      document.documentElement.dataset.appLoaded = 'true';

      // Update iOS status bar color now that loading is complete
      // (starts black during load, switches to theme color after)
      _appContextMod?.getUiApi?.()?.updateThemeColor?.();
    }, BOOT_TIMEOUTS.LOADER_FADE);   // the CSS fade's own length; 500 left 200ms of dead time
  }
}

/**
 * Show the app splash screen with a custom message.
 * Re-uses #app-loader (the boot splash with logo + progress bar) for a
 * consistent branded experience during import/restore operations.
 * @param {string} message - Loading message to display (e.g. 'Loading routines...')
 */
export function showLoader(message = 'Processing...') {
  const appLoader = document.getElementById(DOM_IDS.APP_LOADER);
  if (!appLoader) return;

  // Hide the tip section (not relevant during import/restore)
  const tip = appLoader.querySelector(`#${DOM_IDS.LOADER_TIP}`);
  if (tip) tip.style.display = 'none';

  // Update the text
  const textElement = appLoader.querySelector(DOM_SELECTORS.LOADER_TEXT);
  if (textElement && message) {
    textElement.textContent = message;
  }

  // Show the splash screen
  appLoader.classList.remove(DOM_CLASSES.FADE_OUT);
  appLoader.style.display = '';
  appLoader.setAttribute('aria-busy', 'true');
}

/**
 * Hide the app splash screen after an operation completes.
 * Restores original text for the next boot.
 */
export function hideLoader() {
  const appLoader = document.getElementById(DOM_IDS.APP_LOADER);
  if (!appLoader) return;

  appLoader.classList.add(DOM_CLASSES.FADE_OUT);
  appLoader.setAttribute('aria-busy', 'false');
  setTimeout(() => {
    appLoader.style.display = 'none';

    // Restore original text and tip visibility for next boot
    const textElement = appLoader.querySelector(DOM_SELECTORS.LOADER_TEXT);
    if (textElement) textElement.textContent = getLabel('boot.loadingApp');
    const tip = appLoader.querySelector(`#${DOM_IDS.LOADER_TIP}`);
    if (tip) tip.style.display = '';
  }, 500);
}

/**
 * Wraps an async operation with loading indicator
 * @param {Function} asyncFunction - Async function to execute
 * @param {string} message - Loading message to display
 * @returns {Promise} - Result of the async function
 */
export async function withLoader(asyncFunction, message = 'Processing...') {
  try {
    showLoader(message);
    const result = await asyncFunction();
    return result;
  } finally {
    hideLoader();
  }
}

// NOTE: Loader functions are accessed via uiApi grouped API, not window.*
// featureBoot.js registers them: getUiApi().showLoader, getUiApi().hideLoader, etc.

// ============================================================================
// DEVICE DETECTION FALLBACK
// ============================================================================

/**
 * Fallback device detection if module fails to load
 */
export function detectDeviceType() {
  // Check if device detection manager loaded via appContext
  try {
    const deviceManager = getDeviceDetectionManager();
    if (deviceManager) {
      return; // Module loaded, use that instead
    }
  } catch {
    // Not registered yet - use fallback
  }

  const isFinePointer = window.matchMedia('(pointer: fine)').matches;
  const isTouchDeviceCheck = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

  if (isFinePointer && !isTouchDeviceCheck) {
    document.body.classList.add(DOM_CLASSES.DESKTOP_MODE);
    document.body.classList.remove(DOM_CLASSES.TOUCH_MODE);
  } else {
    document.body.classList.add(DOM_CLASSES.TOUCH_MODE);
    document.body.classList.remove(DOM_CLASSES.DESKTOP_MODE);
  }

}

/**
 * Check if device is touch-capable
 * @returns {boolean} True if touch device
 */
export function isTouchDevice() {
  return 'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    !window.matchMedia('(pointer: fine)').matches;
}

// NOTE: isTouchDevice is exported and registered via featureBoot to appContext
// Consumers should use it via import or grouped API, not window.*

// ============================================================================
// UI EVENT HANDLERS (Moved from orchestrator.js)
// ============================================================================

/**
 * Handle click on "Try Lite Version" button
 * @param {Object} deps - Dependencies containing showConfirmationModal
 */
export function handleTryLiteVersionClick(deps) {
  const showConfirmationModal = deps?.showConfirmationModal || getUiApi()?.showConfirmationModal;

  try {
    getUiApi()?.hideMainMenu?.();
  } catch {
    // Menu API not ready - ok
  }

  showConfirmationModal?.({
    title: getLabel('modal.liteVersionTitle'),
    message: getLabel('modal.liteVersionMessage'),
    confirmText: getLabel('modal.liteVersionConfirm'),
    cancelText: getLabel('modal.liteVersionCancel'),
    callback: (confirmed) => {
      // goToLiteVersion() no-ops on native; the menu button is also hidden there
      // (see setupTryLiteVersionButton) so this path isn't normally reachable.
      if (confirmed) goToLiteVersion({ reason: 'menu button' });
    }
  });
}

/**
 * Fill every [data-copyright-year] element with the current year.
 *
 * The markup ships a literal year so a no-JS or pre-boot render is still correct
 * rather than blank; this overwrites it once the app is up. Same shape as the
 * about-modal version badge, which also ships a placeholder and is stamped at
 * runtime — see modalManager's ABOUT_VERSION handling.
 *
 * Static pages outside the app (blog, pages/, legal/) still carry hardcoded
 * years; they have no boot to hang this on.
 *
 * @returns {void}
 */
export function stampCopyrightYear() {
  const year = String(new Date().getFullYear());
  document.querySelectorAll(DOM_SELECTORS.COPYRIGHT_YEAR).forEach((el) => {
    el.textContent = year;
  });
}

/**
 * Setup user manual link handler
 * @param {Object} GlobalUtils - GlobalUtils module reference
 */
export function setupUserManual(_GlobalUtils) {
  const openUserManual = document.getElementById(DOM_IDS.OPEN_USER_MANUAL);
  if (!openUserManual) return;

  replaceStoredEventListener(openUserManual, 'click', '__miniCycleUiBootOpenManualClickHandler', () => {
    // Hide the menu when clicking
    try {
      getUiApi()?.hideMainMenu?.();
    } catch {
      // Menu API not ready - ok
    }

    // Disable button briefly to prevent multiple clicks
    openUserManual.disabled = true;

    // In a browser: a new tab, so the app stays open where it was (Alt+Shift+U
    // left the app; user report, Oct 2026). Opened NOW, in the click — a
    // popup blocker refuses window.open from a timer. In the installed app
    // there are no tabs (a new one would throw the user into the browser), so
    // it opens here, as before — and so does a blocked popup.
    if (!runsAsInstalledApp()) {
      const tab = window.open(USER_MANUAL_PATH, '_blank');
      if (tab) {
        tab.opener = null;
        openUserManual.disabled = false;
        return;
      }
    }

    // Redirect to the User Manual page after a short delay
    setTimeout(() => {
      window.location.href = USER_MANUAL_PATH;
      openUserManual.disabled = false;
    }, 200);
  });
}


/**
 * Setup menu "Enable Tour Prompts" button handler (Help & Support section)
 */
export function setupMenuRetakeTours() {
  const btn = document.getElementById(DOM_IDS.MENU_RETAKE_TOURS);
  if (!btn) return;

  replaceStoredEventListener(btn, 'click', '__miniCycleMenuRetakeToursClickHandler', async () => {
    const AppState = getAppState();
    if (!AppState?.isReady?.()) return;

    // One button, both ways: it reads "Disable Tour Prompts" while they are on
    // (guidedTourManager relabels it). Switching ON clears every tour's
    // progress; switching OFF keeps it. The key list used to be spelled out here
    // AND in settingsUIManager's copy of this button; it now derives from
    // TOUR_DEFINITIONS inside guidedTourManager, so a new tour cannot be
    // forgotten by one of the two call sites.
    const wasOn = AppState.get()?.settings?.tourPromptsEnabled === true;
    await getUiApi()?.enableTourPrompts?.(!wasOn);

    // Hide menu
    try {
      getUiApi()?.hideMainMenu?.();
    } catch {
      // Menu API not ready
    }

    const showNotification = getShowNotification();
    if (wasOn) {
      showNotification?.(getLabel('tour.promptsDisabled'), 'info', UI_TIMEOUTS.NOTIFICATION_MEDIUM);
      return;
    }

    // Ask user if they want to start the tour
    showNotification?.(
      getLabel('tour.promptsEnabled'),
      'info',
      null,
      {
        actionButton: {
          label: getLabel('tour.startTourAction'),
          onClick: () => getUiApi()?.startGuidedTour?.()
        }
      }
    );
  });
}

/**
 * Setup lite version button handler
 * @param {Object} GlobalUtils - GlobalUtils module reference
 * @param {Object} deps - Dependencies containing showConfirmationModal
 */
export function setupTryLiteVersionButton(_GlobalUtils, deps) {
  // The lite version is a web-only fallback (old browsers / slow connections).
  // It isn't bundled in the native (Capacitor) build or the desktop app, so
  // don't offer it there — hide the menu entries and skip wiring. No effect on
  // web (both tests are false).
  if (isNativeApp() || isDesktopApp()) {
    for (const id of [DOM_IDS.TRY_LITE_VERSION, DOM_IDS.MENU_LITE_VERSION]) {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    }
    return;
  }

  replaceStoredEventListener(
    document.getElementById(DOM_IDS.TRY_LITE_VERSION),
    'click',
    '__miniCycleUiBootTryLiteClickHandler',
    () => handleTryLiteVersionClick(deps)
  );
  replaceStoredEventListener(
    document.getElementById(DOM_IDS.MENU_LITE_VERSION),
    'click',
    '__miniCycleUiBootTryLiteClickHandler',
    () => handleTryLiteVersionClick(deps)
  );
}

// ============================================================================
// FINALIZE UI
// ============================================================================

/**
 * Finalize UI setup after all modules are loaded.
 * Called by initUIBoot after basic listeners are attached.
 *
 * Initializes:
 * - Complete All button click handler
 * - Mode selector
 * - Move arrows visibility
 * - Completed tasks section
 * - Recurring panel button visibility
 * - Device detection auto-redetect
 *
 * @param {FinalizeUIOptions} options - Configuration options
 * @returns {Promise<void>}
 */
export async function finalizeUI(options) {
  const {
    deps,
    getHandleCompleteAllTasks,
    getInitializeModeSelector,
    getUpdateMoveArrowsVisibility,
    getInitCompletedTasksSection,
    getRecurringPanel,
    getDeviceDetectionManager
  } = options;

  // Complete All button listener
  const completeAllButton = document.getElementById(DOM_IDS.COMPLETE_ALL);
  if (completeAllButton) {
    replaceStoredEventListener(
      completeAllButton,
      'click',
      '__miniCycleUiBootCompleteAllClickHandler',
      () => {
        // The glyph answers the press: the arrows turn once (reset), the
        // broom sweeps (clear). Motion tokens zero it under reduced motion.
        const clearing = document.body.classList.contains(DOM_CLASSES.TODO_MODE_MODE);
        replayAnimationClass(completeAllButton, DOM_CLASSES.ACTION_PLAYING,
          clearing ? '--anim-action-sweep' : '--anim-action-spin');
        getHandleCompleteAllTasks?.()?.();
      }
    );
  }

  // Final module setup — validate getters resolve before calling
  const initModeSelector = getInitializeModeSelector?.();
  const updateArrows = getUpdateMoveArrowsVisibility?.();
  const initCompleted = getInitCompletedTasksSection?.();
  const recurringPanel = getRecurringPanel?.();

  if (typeof initModeSelector === 'function') initModeSelector();
  else console.warn('⚠️ finalizeUI: initializeModeSelector not available');

  if (typeof updateArrows === 'function') updateArrows();
  else console.warn('⚠️ finalizeUI: updateMoveArrowsVisibility not available');

  if (typeof initCompleted === 'function') initCompleted();
  else console.warn('⚠️ finalizeUI: initCompletedTasksSection not available');

  // Publish --header-total-height and keep it in sync with the live header
  // (runs after the mode-selector row is initialized so the measured box is
  // complete). Layout rules centre #task-view below the measured header so the
  // routine title never creeps under the mode selector. The ResizeObserver
  // catches any later layout changes.
  initHeaderLayout();

  recurringPanel?.updateRecurringPanelButtonVisibility?.();

  // Count this boot towards the Lite offer (asked once, on a measurably slow device)
  const deviceManager = getDeviceDetectionManager?.();
  if (deviceManager) {
    await deviceManager.assessBootPerformance();
  }

  // Sync theme-sensitive labels with the active vocab theme.
  // Several DOM elements (e.g. #toggle-task-input-text) are hardcoded in HTML
  // and only get their themed text ("Add habit", "Complete Habits", etc.) via JS.
  // This call must come AFTER initializeModeSelector() because that function is
  // async and resumes after waitForCore(), potentially overwriting labels set
  // earlier. By running last in finalizeUI(), we guarantee the themed values win.
  deps.features?.themeManager?.refreshThemeLabels?.();

  // Surface any OPTIONAL features that failed to load during boot as a single,
  // non-blocking notice — so a silently-missing feature doesn't go unnoticed.
  featureAvailability.showDegradedModeWarning(getShowNotification());

  // Origin hygiene (docs-subdomain move, Jul 2026): Docsify's search plugin
  // used to store a multi-MB full-text index in THIS origin's localStorage
  // when the docs lived at minicycle.app/docs. The docs now live on their own
  // origin (docs.minicycle.app), so docsify.* keys here are permanent orphans
  // squatting on the ~5MB quota that user routines compete for — one user
  // measured 4.28MB used with ~55KB of routines. Deleting is safe: Docsify
  // transparently re-indexes if it ever runs on this origin again.
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('docsify.')) localStorage.removeItem(key);
    }
    // The flag of the retired one-time "moved to /app" redirect (2.663–2.687).
    localStorage.removeItem(STORAGE_KEYS.MOVED_TO_APP_NOTICE);
  } catch { /* storage unavailable — nothing to clean */ }

}

// ============================================================================
// MAIN ENTRYPOINT
// ============================================================================

/**
 * Initialize all UI setup in one call.
 * This is the single entrypoint for orchestrator.js to call after data loads.
 *
 * Sets up:
 * - Task input and menu button listeners
 * - Global event listeners (keyboard shortcuts, clicks)
 * - Complete All button handler
 * - Mode selector, move arrows, completed tasks section
 * - Device detection and app loader hiding
 *
 * @param {UIBootOptions} options - Configuration options
 * @returns {Promise<void>}
 * @example
 * await initUIBoot({
 *     GlobalUtils: deps.utils.GlobalUtils,
 *     deps: deps,
 *     appContextMod: await import('../core/appContext.js')
 * });
 */
/**
 * Wire boot-time stub listeners for DEFERRED feature modules.
 *
 * A deferred module's own init() — which normally attaches its open-button
 * listener — does NOT run at boot, so the entry-point button would be dead.
 * Each stub: on first click, loads the module on-demand (its init then attaches
 * the real listener), removes itself, and re-dispatches the click so the real
 * handler runs. Loads are cached/idempotent, so this only happens once.
 *
 * @param {Object} deps - Dependencies container (uses deps.core.ensureModuleLoaded)
 */
function setupDeferredFeatureTriggers(deps) {
  const ensure = deps.core?.ensureModuleLoaded;
  if (typeof ensure !== 'function') {
    console.warn('⚠️ ensureModuleLoaded unavailable — deferred feature triggers skipped');
    return;
  }

  // Testing modal (#open-testing-modal) — loads testingModal + its integration
  // on first click. Uses DOCUMENT-LEVEL DELEGATION (capture phase) because the
  // settings modal that contains this button is re-rendered after boot, so a
  // listener bound to the specific node would end up on a stale/detached element.
  // The handler removes itself on first match; testingModal.init() then attaches
  // the real open handler, which the re-dispatched click triggers.
  // Both stubs use replaceStoredEventListener (remove-before-add via a stored
  // key on document) instead of plain addEventListener: on boot retry this
  // function runs again with a NEW `ensure` closure, and the plain pattern
  // would stack a second capture listener whose stale `ensure` targets the
  // superseded moduleLoader instance (July 2026 boot audit, M4).
  const onTestingOpenClick = async (e) => {
    const openBtn = e.target.closest?.('#' + DOM_IDS.OPEN_TESTING_MODAL);
    if (!openBtn) return;
    document.removeEventListener('click', onTestingOpenClick, true);
    await ensure('testingModal');             // attaches the real #open-testing-modal handler
    await ensure('testingModalIntegration');
    openBtn.click();                          // real handler (now attached) opens the modal
  };
  replaceStoredEventListener(document, 'click', '_miniCycleTestingOpenStub', onTestingOpenClick, true);

  // gamesManager — games are reachable only through the main menu, so load it on
  // the first menu-button click. Its init() runs checkGamesUnlock(), revealing
  // #games-menu-option (default display:none) if the game is unlocked, and wires
  // the games-panel listeners. Self-removing after the first load.
  const onMenuOpenForGames = (e) => {
    if (!e.target.closest?.(DOM_SELECTORS.MENU_BUTTON)) return;
    document.removeEventListener('click', onMenuOpenForGames, true);
    ensure('gamesManager');  // fire-and-forget; init reveals the menu item if unlocked
  };
  replaceStoredEventListener(document, 'click', '_miniCycleMenuGamesStub', onMenuOpenForGames, true);
}

export async function initUIBoot({ GlobalUtils, deps, appContextMod }) {
  // Store appContextMod for use by module-level getters
  _appContextMod = appContextMod;

  // Register UI helpers to deps for DI access by other modules
  deps.ui.isOverlayActive = isOverlayActive;
  deps.ui.showLoader = showLoader;
  deps.ui.hideLoader = hideLoader;

  // Nav dots and menu setup
  updateNavDots();
  setupUserManual(GlobalUtils);
  setupMenuRetakeTours();
  setupTryLiteVersionButton(GlobalUtils, { showConfirmationModal: deps.utils.showConfirmationModal });

  // Finalize UI (Complete All button, mode selector, device detection, etc.)
  await finalizeUI({
    GlobalUtils,
    deps,
    getHandleCompleteAllTasks: () => appContextMod.getTaskApi?.()?.handleCompleteAll,
    getInitializeModeSelector: () => appContextMod.getCycleApi?.()?.initializeModeSelector,
    getUpdateMoveArrowsVisibility: () => appContextMod.getTaskApi?.()?.updateMoveArrows,
    getInitCompletedTasksSection: () => appContextMod.getUiApi?.()?.initCompletedTasksSection,
    getRecurringPanel: () => appContextMod.getRecurringApi?.()?.panel,
    getDeviceDetectionManager: () => appContextMod.getUiApi?.()?.deviceDetectionManager
  });

  // DOM elements for listeners
  const taskInput = document.getElementById(DOM_IDS.TASK_INPUT);
  const addTaskButton = document.getElementById(DOM_IDS.ADD_TASK_BTN);
  const menuButton = document.querySelector(DOM_SELECTORS.MENU_BUTTON);
  const menu = document.querySelector(DOM_SELECTORS.MENU_CONTAINER);

  // Attach event listeners
  attachTaskInputListeners(GlobalUtils, taskInput, addTaskButton, appContextMod);
  attachMenuButtonListener(GlobalUtils, menuButton, menu);
  attachGlobalEventListeners(GlobalUtils);
  setupDeferredFeatureTriggers(deps);

  stampCopyrightYear();

  // Hide loader and focus input
  hideAppLoader();
  requestAnimationFrame(() => taskInput?.focus({ focusVisible: false }));

  // Native shell setup (Android/Capacitor): status bar theming, splash hide,
  // hardware back button. No-op on the web — self-gated by isNativeApp().
  initNativeShell();

  // ========== AUTOMATIC SNAPSHOTS (non-blocking) ==========
  // On every app open: a session snapshot (newest 5, skipped when nothing changed
  // since the last one) and the daily copy (newest 10, at most one per 24h). Then
  // again whenever the app is hidden — tab switched, window minimised, app
  // backgrounded — so a session that stays open is not unprotected until the
  // next open. Both run after the UI is up so they never block boot, and
  // BackupManager folds the pagehide + visibilitychange pair into one write.
  const takeSnapshots = async (reason) => {
    try {
      const backupManager = deps.storage?.backupManager;
      if (!backupManager?.createSessionBackup) return;
      await backupManager.createSessionBackup({ reason });
      await backupManager.createAutoBackup?.();
      // Desktop / Android: the daily backup FILE in the device folder (no-op elsewhere).
      await deps.storage?.backupFolder?.writeDailyBackupFile?.({ reason });
    } catch (error) {
      console.warn('⚠️ Automatic snapshot failed (non-critical):', error);
    }
  };
  setTimeout(() => takeSnapshots(BACKUP_TRIGGERS.OPEN), UI_TIMEOUTS.SESSION_BACKUP_DELAY);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') takeSnapshots(BACKUP_TRIGGERS.HIDE);
  });
  window.addEventListener('pagehide', () => { takeSnapshots(BACKUP_TRIGGERS.HIDE); });

  // ========== BACKUP REMINDER CHECK (non-blocking) ==========
  // Check if user should be reminded to back up their routines (14-day interval)
  setTimeout(() => {
    try {
      deps.features?.checkBackupReminderOnBoot?.();
    } catch (error) {
      console.warn('⚠️ Backup reminder check failed (non-critical):', error);
    }
  }, 3000); // Delay 3s to avoid interrupting initial UX
}

// ============================================================================
// MODULE INFO
// ============================================================================
