/**
 * MiniCycle Notifications Module (Schema 2.6)
 *
 * Comprehensive notification system with toast messages,
 * educational tips, and modal dialogs.
 *
 * Features:
 * - Toast notifications (info, success, warning, error)
 * - Drag-enabled position persistence
 * - Educational tips with dismissal tracking
 * - Recurring task notifications
 * - Modal dialogs (confirmation & prompt)
 * - State document integration
 *
 * @module utils/notifications
 * @see {@link file://docs/architecture/ARCHITECTURE_OVERVIEW.md} - Architecture
 */

/**
 * @typedef {import('../core/types.js').Schema25Data} Schema25Data
 * @typedef {import('../core/types.js').MiniCycleState} MiniCycleState
 */

/**
 * @typedef {'info'|'success'|'warning'|'error'|'show'} NotificationType
 */

/**
 * @typedef {Object} NotificationOptions
 * @property {string} message - Message to display
 * @property {NotificationType} [type='info'] - Notification type
 * @property {number} [duration=3000] - Display duration in ms
 * @property {string} [tip] - Optional educational tip
 * @property {string} [tipId] - Tip ID for dismissal tracking
 */

import { createDIModule, optional } from '../core/diBase.js';
import { UI_TIMEOUTS, COLORS, DEFAULT_PRIORITY_SWATCHES, DOM_IDS, DOM_SELECTORS, DOM_CLASSES, DATA_SELECTORS, BREAKPOINTS, EVENTS, LIMITS, STORAGE_KEYS, NOTICE_REPLAY_ACTIONS, SETTINGS_SECTIONS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { getLevelForColor } from './priorityLevel.js';
import { reshowPopover } from './popoverUtils.js';
import { announce, openModalDialog } from './announce.js';
import { EducationalTipManager } from './educationalTips.js';
import { getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import { prefersReducedMotion } from './motionPreference.js';
import { createIconElement, getIcon } from './icons.js';

// The close (×) on every toast, as the app's own SVG drawn in currentColor.
// It was the character "✖" (U+2716) until Dec 2026: iOS draws that as an
// EMOJI in its own dark grey whatever the CSS colour, so on an iPhone the ×
// sat dark on the dark teal and blue toasts even though every measurement in
// Chromium, which honours the colour, read it white at 7:1.
const CLOSE_GLYPH = `<span class="close-glyph" aria-hidden="true">${getIcon('times')}</span>`;

// The SVG drawn in front of a notification of each type. Messages carry no
// emoji prefix of their own: the type says success / warning / error, and a
// feature notice names its own icon instead ({ icon: 'bell' }). Info and
// default notices draw none unless they name one.
const TYPE_ICONS = Object.freeze({
  success: 'check-circle',
  warning: 'exclamation-triangle',
  error: 'exclamation-triangle'
});

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================
// NOTE: No appContext fallback - all dependencies must come through DI
// This avoids versioned/unversioned module instance mismatch issues

const di = createDIModule('Notifications', {
  appInit: optional(null),  // AppInit for initialization coordination
  AppState: optional(null),
  generateHashId: optional(null),
  GlobalUtils: optional(null),
  escapeHtml: optional(null),
  applyRecurringToTask: optional(null),
  updateRecurringPanel: optional(null),
  openRecurringSettingsPanelForTask: optional(null),
  safeAddEventListener: optional(null),
  vocabThemeManager: optional(null),
  // The button of a notification that came back after a reload
  // (NOTICE_REPLAY_ACTIONS.OPEN_SETTINGS). Settings loads after this module, so
  // featureBoot hands over a wrapper that reads it when the button is pressed.
  openSettingsModal: optional(null),
  // …and NOTICE_REPLAY_ACTIONS.OPEN_REMINDERS (reminders.js, a later phase).
  openRemindersModal: optional(null)
});

// Late-binding deps via Proxy
/** @type {{appInit: Object|null, AppState: Object|null, generateHashId: Function|null, GlobalUtils: Object|null, escapeHtml: Function|null, applyRecurringToTask: Function|null, updateRecurringPanel: Function|null, openRecurringSettingsPanelForTask: Function|null, safeAddEventListener: Function|null}} */
const _deps = new Proxy({}, {
  get(_, prop) {
    return di.resolve()[prop];
  }
});

/**
 * Safe event listener helper - uses DI safeAddEventListener or falls back to native
 * This ensures the module works even if safeAddEventListener isn't injected
 */
function _safeAddEventListener(element, event, handler, options) {
  const safeAdd = _deps.safeAddEventListener;
  if (typeof safeAdd === 'function') {
    safeAdd(element, event, handler, options);
  } else if (element && typeof element.addEventListener === 'function') {
    element.addEventListener(event, handler, options);
  }
}

/**
 * Single-settle contract for modal dialogs. Returns { settle, disposers }.
 *
 * settle(result) runs AT MOST ONCE: it runs every registered disposer, tears
 * down the overlay, then invokes callback(result). Every exit path of a modal
 * (buttons, ESC→cancel, backdrop click, keyboard handlers) must funnel through
 * settle — never call the callback or remove the overlay directly.
 *
 * Register a disposer for EVERY timer/listener the modal creates outside the
 * overlay itself (overlay-attached listeners are exempt: they die with it).
 * Hand-enumerated cleanup is how the confirmation modal's armed-Enter timer
 * once escaped cancellation and fired callback(true) after dismissal (v2.377).
 */
function createModalSettler(overlay, callback, getDetail = null) {
  let settled = false;
  const disposers = [];
  const settle = (result) => {
    if (settled) return;
    settled = true;
    // Read any extra detail (e.g. a checkbox state) BEFORE the overlay is
    // removed from the DOM, and hand it to the callback as a second argument
    // existing one-argument callbacks simply ignore.
    const detail = typeof getDetail === 'function' ? getDetail() : undefined;
    disposers.forEach(d => d());
    overlay.close();
    overlay.remove();
    callback(result, detail);
  };
  return { settle, disposers };
}

/**
 * Simple hash function for generating stable IDs from strings
 * Used as fallback when generateHashId is not injected via DI
 */
function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Set dependencies for Notifications module (call before creating instance)
 * @param {Object} dependencies - Late-injected dependencies
 */
export function setNotificationsDependencies(dependencies) {
  di.setDependencies(dependencies);
}

/**
 * 🔒 Get escape function from deps (helper for XSS protection)
 * @param {Object} deps - Dependencies object
 * @returns {Function} Escape function
 */
function getEscapeHtml(deps) {
  return deps.GlobalUtils?.escapeHtml
    || deps.escapeHtml
    || ((s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/\//g, '&#x2F;'));
}

let _miniModalSeq = 0;

/**
 * Name a confirmation / choice dialog by its header and describe it by its body.
 * The native <dialog> is the dialog: until Nov 2026 the box inside it ALSO
 * carried role="dialog" and neither had a name, so screen readers announced
 * "dialog" twice and never the question. Ids are numbered because one of these
 * can open over another (a choice, then its confirmation).
 * @param {HTMLDialogElement} overlay
 * @param {HTMLElement} modal - the .mini-modal-box inside it
 */
function nameMiniModal(overlay, modal) {
  const id = `${DOM_IDS.MINI_MODAL_TITLE}-${++_miniModalSeq}`;
  const header = modal.querySelector(DOM_SELECTORS.MINI_MODAL_HEADER);
  const body = modal.querySelector(DOM_SELECTORS.MINI_MODAL_BODY);
  if (header) { header.id = id; overlay.setAttribute('aria-labelledby', id); }
  if (body && body.textContent.trim()) { body.id = `${id}-body`; overlay.setAttribute('aria-describedby', body.id); }
}

/**
 * The icon in front of a question dialog's title ({ icon: 'trash' }), as the
 * big windows' titles carry one (Settings, Themes, History...). The name is
 * looked up in ICONS: an app constant, never user text; an unknown name or
 * none gives no icon. Since Dec 2026 every question dialog names one.
 * @param {string|null|undefined} name
 * @returns {string} markup, or ''
 */
function dialogTitleIcon(name) {
  const svg = typeof name === 'string' ? getIcon(name) : '';
  return svg ? `<span class="icon" aria-hidden="true">${svg}</span> ` : '';
}

/**
 * A notice's replayAction, checked against what can actually be done after a
 * reload (NOTICE_REPLAY_ACTIONS), or null. Read from sessionStorage too, so
 * nothing but a known action and a known Settings section gets through.
 * @param {*} action
 * @returns {{type: string, section?: string}|null}
 */
function validReplayAction(action) {
  if (!action || typeof action !== 'object') return null;
  if (action.type === NOTICE_REPLAY_ACTIONS.OPEN_SETTINGS
      && Object.values(SETTINGS_SECTIONS).includes(action.section)) {
    return { type: action.type, section: action.section };
  }
  if (action.type === NOTICE_REPLAY_ACTIONS.OPEN_REMINDERS) return { type: action.type };
  return null;
}

/**
 * 🔔 Main MiniCycle Notifications Class
 */
// Store instance reference for late dep updates
let _notificationsInstance = null;

/**
 * Manages in-app toast notifications, educational tips, and notification queuing
 */
export class MiniCycleNotifications {
  constructor(dependencies = {}) {
    // Store constructor-provided deps separately
    this._constructorDeps = dependencies;

    // Pass getter function to EducationalTipManager for live deps access
    this.educationalTips = new EducationalTipManager(() => this.deps);
    this.isDraggingNotification = false;
    this._activeListeners = new WeakMap(); // Track cleanup functions per notification
    this._heldForBrowse = [];              // shown once Browse Routines closes (see show())
    this._browseClosedHandler = null;
    // What each notification on screen needs to be shown again after a
    // reload (see _replayRecordFor); saved on pagehide.
    this._replayRecords = new WeakMap();
    this._pagehideHandler = () => this._saveInterruptedNotices();
    window.addEventListener('pagehide', this._pagehideHandler);

    // Store instance reference for late dep updates
    _notificationsInstance = this;
  }

  /** Boot-retry teardown: the one document-level listener this class owns. */
  destroy() {
    if (this._browseClosedHandler) {
      document.removeEventListener(EVENTS.ROUTINE_BROWSER_CLOSED, this._browseClosedHandler);
      this._browseClosedHandler = null;
    }
    this._heldForBrowse = [];
    if (this._pagehideHandler) {
      window.removeEventListener('pagehide', this._pagehideHandler);
      this._pagehideHandler = null;
    }
  }

  /**
   * Browse Routines is a full-screen look at the user's routines; a toast over
   * it covers the routine they are reading (the user's call, Oct 2026). While
   * its dialog is open, every notification but an error is HELD — not dropped:
   * a reminder that falls due then still shows, the moment Browse closes. Read
   * from the dialog itself, so no module has to remember to say it is open.
   * @returns {boolean}
   * @private
   */
  _browseIsOpen() {
    return document.getElementById(DOM_IDS.ROUTINE_BROWSER)?.open === true;
  }

  /** @private */
  _holdForBrowse(args) {
    if (this._heldForBrowse.some(held => held[0] === args[0])) return;   // same text once
    this._heldForBrowse.push(args);
    if (this._browseClosedHandler) return;
    this._browseClosedHandler = () => {
      document.removeEventListener(EVENTS.ROUTINE_BROWSER_CLOSED, this._browseClosedHandler);
      this._browseClosedHandler = null;
      const held = this._heldForBrowse;
      this._heldForBrowse = [];
      held.forEach(heldArgs => this.show(...heldArgs));
    };
    document.addEventListener(EVENTS.ROUTINE_BROWSER_CLOSED, this._browseClosedHandler);
  }

  // Getter that always returns merged deps (live reference to DI-resolved deps)
  // NOTE: Can't spread _deps proxy - must call di.resolve() directly
  get deps() {
    return { ...di.resolve(), ...this._constructorDeps };
  }

  // Helper method to update dragging state (no window.* sync needed)
  setDraggingState(isDragging) {
    this.isDraggingNotification = isDragging;
  }

  /**
   * Ensure notification container is in the browser's top layer above any open
   * <dialog> modals. Native showModal() places dialogs in the top layer;
   * re-showing the popover-attributed container moves it on top.
   * @param {HTMLElement} container
   */
  _ensureAboveDialogs(container) {
    reshowPopover(container);
  }

  /**
   * Speak a notification's text to screen readers.
   *
   * The container is a popover, re-shown (hidePopover + showPopover) for every
   * notification so it stays above open dialogs. A hidden popover leaves the
   * accessibility tree, so each notification landed in a live region that had
   * only just come back — and VoiceOver does not speak a region's content when
   * the region and the content arrive together. Measured with VoiceOver, Nov
   * 2026: "Undone: …" was never spoken. The container is therefore no longer a
   * live region; the text goes through announce(), which writes into a region
   * that already exists — the body's, or one inside the open modal dialog.
   * Controls are left out (Close, actions, the quick-recurring choices): they
   * are reachable on their own, and read aloud they only pad the message.
   * @param {HTMLElement} notification
   * @param {HTMLElement} container
   * @returns {void}
   * @private
   */
  _speak(notification, container) {
    const copy = notification.cloneNode(true);
    copy.querySelectorAll('button, input, select, [role="button"], [role="radio"], [aria-hidden="true"]').forEach((el) => el.remove());
    // Blocks run together in textContent ("…distractions.Click this…").
    copy.querySelectorAll('div, p, li').forEach((el) => { el.prepend(' '); el.append(' '); });
    const text = (copy.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) announce(text, { within: openModalDialog(container) });
  }

  /**
   * Defensive recovery: rebuild the notification container if it's missing
   * from the DOM. This protects against the edge case where a `<dialog>` that
   * held the container (via NotificationDialogHost reparenting) was removed
   * before the close event ran — the container would be orphaned/destroyed
   * with the dialog. Re-creating it on body restores the same ID + popover
   * attributes the original HTML had.
   * @returns {HTMLElement|null} The recovered/created container
   * @private
   */
  _recoverNotificationContainer() {
    try {
      const body = document.body;
      if (!body) return null;
      const recovered = document.createElement('div');
      recovered.id = DOM_IDS.NOTIFICATION_CONTAINER;
      recovered.setAttribute('popover', 'manual');
      body.appendChild(recovered);
      console.warn('⚠️ Notification container was missing — recreated. (Likely cause: a <dialog> that held it was removed before its close event reparented it back.)');
      return recovered;
    } catch (e) {
      console.warn('⚠️ Failed to recover notification container:', e);
      return null;
    }
  }

  /**
   * 🎯 Core notification display function
   */
  show(message, type = "default", duration = null, options = {}) {
    try {
      // Check user preference — errors always show; all others suppressed when disabled
      if (type !== 'error') {
        const AppState = _deps.AppState;
        if (AppState?.isReady?.()) {
          const notificationsEnabled = AppState.get()?.settings?.notificationsEnabled ?? true;
          if (!notificationsEnabled) return;
        }
      }

      // Browse Routines on screen: hold it until Browse closes (errors still
      // show). A caller that names its own container is drawing inside a
      // dialog on purpose and is left alone.
      if (type !== 'error' && !options?.container && this._browseIsOpen()) {
        this._holdForBrowse([message, type, duration, options]);
        return;
      }

      // Optional container override — allows rendering inside a <dialog> where
      // the global notification container is blocked by showModal() inertness.
      // Defensive recovery: if the container has been orphaned (e.g. a dialog
      // that held it via NotificationDialogHost was removed before the close
      // event reparented it back), recreate it on body so the toast still
      // surfaces. Restores the same id/attributes the original HTML element had.
      const notificationContainer = options?.container
        || document.getElementById(DOM_IDS.NOTIFICATION_CONTAINER)
        || this._recoverNotificationContainer();
      if (!notificationContainer) {
        console.warn("⚠️ Notification container not found and could not be recovered.");
        return;
      }

      if (!options?.container) {
        this._ensureAboveDialogs(notificationContainer);
      }

      if (typeof message !== "string" || message.trim() === "") {
        console.warn("⚠️ Invalid or empty message passed to show().");
        message = getLabel('notify.unknownNotification');
      }

      // Generate unique ID (DI-pure) - use simple hash fallback for duplicate detection
      const newId = _deps.generateHashId?.(message) || `notif-${simpleHash(message)}`;
      if ([...notificationContainer.querySelectorAll(DOM_SELECTORS.NOTIFICATION)]
          .some(n => n.dataset.id === newId)) {
        return;
      }

      const notification = document.createElement("div");
      notification.classList.add("notification", DOM_CLASSES.SHOW);
      notification.dataset.id = newId;

      if (["error", "success", "info", "warning", "recurring"].includes(type)) {
        notification.classList.add(type);
      }

      // Optional caller-supplied class for targeted styling (e.g. bold-title
      // variant). Sanitized to prevent injection via the className option.
      if (typeof options?.className === 'string') {
        options.className.split(/\s+/)
          .filter(c => /^[A-Za-z0-9_-]+$/.test(c))
          .forEach(c => notification.classList.add(c));
      }

      // No role here (Nov 2026): the text is spoken through announce() once the
      // notification is in place (_speak). See _speak for why the container
      // itself is not a live region.

      // ✅ XSS PROTECTION: Always escape HTML in message content (DI-pure)
      // Security fix (v1.353): Remove bypass condition to prevent XSS
      // getEscapeHtml() guarantees a complete HTML escaper even when neither
      // GlobalUtils.escapeHtml nor a DI escapeHtml is wired — no raw-`message`
      // fallback. This closes the one notification path that could otherwise
      // interpolate unescaped user content into innerHTML.
      const escapedMessage = getEscapeHtml(this.deps)(message);

      // Titled notifications carry "Title\n\nBody". Wrap the title in its own
      // element rather than relying on CSS ::first-line, which bolds the first
      // RENDERED line — so a title wide enough to wrap got split, and "Welcome to
      // Home View" shipped as a bold "Welcome to Home" above an unbolded "View".
      // Panel width and label length both vary (vocab themes rename things and
      // usually make them longer), so ::first-line was never a safe proxy for
      // "the title". Splitting the ESCAPED string is safe — no unescaped content
      // is reintroduced. Messages with no blank-line separator keep the old
      // ::first-line behaviour, which still holds for short single-line titles.
      const isTitled = String(options?.className || '').split(/\s+/).includes('notification-titled');
      const titleBreak = isTitled ? escapedMessage.indexOf('\n\n') : -1;
      const bodyMarkup = titleBreak > 0
        ? `<span class="notification-title">${escapedMessage.slice(0, titleBreak)}</span>`
          + escapedMessage.slice(titleBreak + 2)
        : escapedMessage;

      // Optional secondary line under a divider: { message, icon }. For a
      // message carrying two separate ideas (the first-run Focus View tip:
      // where you are, then that toasts can be dragged), so the second reads as
      // an optional extra instead of the end of one long sentence. The text is
      // escaped like the message; the icon is looked up by NAME in ICONS
      // (getIcon), so only the trusted SVG set can ever reach innerHTML.
      // `hint` may also be a LIST of them (Nov 2026: Focus View's first-run tip
      // names its exit button, then the drag tip); one divider sits above them all.
      const hintMarkup = (Array.isArray(options?.hint) ? options.hint : [options?.hint])
        .map(h => ({
          text: typeof h?.message === 'string' ? h.message.trim() : '',
          icon: typeof h?.icon === 'string' ? getIcon(h.icon) : '',
          // iconLabel: what a screen reader hears for the icon (e.g. the name of
          // the button it pictures); without it the icon is decorative.
          iconLabel: typeof h?.iconLabel === 'string' ? h.iconLabel.trim() : ''
        }))
        .filter(h => h.text)
        .map(h => {
          const label = h.iconLabel ? `<span class="${DOM_CLASSES.VISUALLY_HIDDEN}">${getEscapeHtml(this.deps)(h.iconLabel)}. </span>` : '';
          const icon = h.icon ? `<span class="notification-hint-icon" aria-hidden="true">${h.icon}</span>` : '';
          return `<div class="notification-hint">${label}${icon}<span class="notification-hint-text">${getEscapeHtml(this.deps)(h.text)}</span></div>`;
        })
        .join('');

      // Leading icon: options.icon names one from ICONS (false: none), else
      // the type's. Looked up by NAME, so only the trusted SVG set reaches
      // innerHTML. Decorative — the role and the text carry the meaning.
      const iconName = options?.icon === false ? null
        : (typeof options?.icon === 'string' ? options.icon : TYPE_ICONS[type]);
      const iconSvg = iconName ? getIcon(iconName) : '';
      const iconMarkup = iconSvg ? `<span class="notification-icon" aria-hidden="true">${iconSvg}</span>` : '';

      // Always escape user content, regardless of structure
      // When an action button or a hint is present, wrap message in a span so
      // they stack in a flex-column under it
      const hasAction = !!(options?.actionButton);
      const contentClass = ['notification-content', hasAction && 'notification-has-action', hintMarkup && 'notification-has-hint']
        .filter(Boolean).join(' ');
      // With an icon, the plain layout's body gets its own span: the content
      // is a flex row, and the icon must not share a flex item with the text.
      const plainBody = iconMarkup ? `${iconMarkup}<span class="notification-text">${bodyMarkup}</span>` : bodyMarkup;
      notification.innerHTML = (hasAction || hintMarkup)
        ? `<div class="${contentClass}">
             <span class="notification-message">${iconMarkup}${bodyMarkup}</span>${hintMarkup}
           </div>
           <button class="close-btn" title="${getLabel('button.close')}" aria-label="${getLabel('notify.closeNotification')}">${CLOSE_GLYPH}</button>`
        : `<div class="notification-content">${plainBody}</div>
           <button class="close-btn" title="${getLabel('button.close')}" aria-label="${getLabel('notify.closeNotification')}">${CLOSE_GLYPH}</button>`;

      // Track cleanup function for timeouts
      let cleanupTimeouts = null;
      let notificationRemoved = false;

      const removeNotification = (reason = 'dismiss') => {
        if (notificationRemoved) return;
        notificationRemoved = true;

        if (cleanupTimeouts) cleanupTimeouts();
        notification.classList.remove(DOM_CLASSES.SHOW);
        setTimeout(() => {
          notification.remove();
          if (reason === 'dismiss' && typeof options?.onDismiss === 'function') {
            options.onDismiss();
          }
        }, UI_TIMEOUTS.NOTIFICATION_FADE);
      };

      // Style and handler for any close button
      const closeBtn = notification.querySelector(DOM_SELECTORS.CLOSE_BTN);
      if (closeBtn) {
        Object.assign(closeBtn.style, {
          position: "absolute",
          top: "6px",
          right: "6px",
          background: "transparent",
          border: "none",
          fontSize: "16px",
          cursor: "pointer",
          // The toast's own text colour (see notifications.css: the x
          // must pass on every toast type, and white failed on warning).
          color: "inherit",
          lineHeight: "1",
          padding: "0"
        });

        // Store handler on element for safeAddEventListener
        closeBtn._clickHandler = (e) => {
          e.stopPropagation();
          removeNotification('dismiss');
        };
        _safeAddEventListener(closeBtn, "click", closeBtn._clickHandler);
      }

      // Optional action button(s) — appended inside notification-has-action.
      // When secondaryActionButton is also provided, both sit in a
      // .notification-actions row container under the message.
      //
      // NOTE: For 3+ action buttons, migrate to `actionButtons: [...]` (array)
      // and delete both `actionButton` + `secondaryActionButton` in the same
      // pass. Don't keep adding ordinal slots (tertiary, quaternary...) —
      // that's the trigger to switch to an array API.
      if (hasAction) {
        const contentDiv = notification.querySelector(DOM_SELECTORS.NOTIFICATION_CONTENT);
        const secondary = options?.secondaryActionButton;
        const hasSecondary = !!(secondary && typeof secondary.label === 'string');
        const { label: btnLabel, onClick } = options.actionButton;

        if (contentDiv && typeof btnLabel === 'string') {
          const makeBtn = (label, handler) => {
            const btn = document.createElement('button');
            btn.className = 'notification-action-btn';
            btn.textContent = label; // textContent for XSS safety
            btn._clickHandler = (e) => {
              e.stopPropagation();
              if (notificationRemoved) return;
              notificationRemoved = true;
              if (cleanupTimeouts) cleanupTimeouts();
              notification.classList.remove(DOM_CLASSES.SHOW);
              setTimeout(() => {
                notification.remove();
                if (typeof handler === 'function') handler();
              }, UI_TIMEOUTS.NOTIFICATION_FADE);
            };
            _safeAddEventListener(btn, 'click', btn._clickHandler);
            return btn;
          };

          const primaryBtn = makeBtn(btnLabel, onClick);
          if (hasSecondary) {
            const row = document.createElement('div');
            row.className = 'notification-actions';
            row.appendChild(primaryBtn);
            row.appendChild(makeBtn(secondary.label, secondary.onClick));
            contentDiv.appendChild(row);
          } else {
            contentDiv.appendChild(primaryBtn);
          }
        }
      }

      // In-dialog: insert after `options.after`, else after the title, else
      // prepend; global: append at bottom.
      if (options?.container) {
        // The modal's title: h2 for most modals, a div for the routine switcher.
        // It is often inside a header row, not a direct child — History's sits
        // beside Clear All — so the notification goes after the container's
        // child that HOLDS the title. Until Dec 2026 only a direct-child title
        // counted, and the rest prepended the prompt into the corner logo's
        // spot, which covered its first letters (editorial review).
        const title = notificationContainer.querySelector('h2')
          || notificationContainer.querySelector(DOM_SELECTORS.MINI_CYCLE_SWITCH_TITLE);
        const childHolding = (el) => {
          let node = el;
          while (node && node.parentNode !== notificationContainer) node = node.parentNode;
          return node;
        };
        const anchor = (options.after && childHolding(options.after)) || (title && childHolding(title));
        if (anchor) {
          notificationContainer.insertBefore(notification, anchor.nextSibling);
        } else {
          notificationContainer.insertBefore(notification, notificationContainer.firstChild);
        }
      } else {
        notificationContainer.appendChild(notification);
        this._rememberForReplay(notification, message, type, options);
      }
      this._speak(notification, notificationContainer);

      // Skip drag/position for in-dialog notifications (custom container)
      if (!options?.container) {
        this.restoreNotificationPosition(notificationContainer);
      }

      // Auto-remove after duration (hover pause)
      // duration=null → default timeout, duration=0 → persistent (no auto-remove)
      const effectiveDuration = duration ?? UI_TIMEOUTS.NOTIFICATION_LONG;
      if (effectiveDuration) {
        cleanupTimeouts = this.setupAutoRemove(notification, effectiveDuration, () => {
          if (notificationRemoved) return;
          notificationRemoved = true;
          if (typeof options?.onDismiss === 'function') {
            options.onDismiss();
          }
        });
      }

      // Skip drag support for in-dialog notifications (custom container)
      if (!options?.container) {
        this.setupNotificationDragging(notificationContainer);
      }

      return notification;

    } catch (err) {
      console.error("❌ Notification show failed:", err);
    }
  }

  // ==========================================================================
  // NOTIFICATIONS A RELOAD CUT OFF (Dec 2026, the owner's call)
  // ==========================================================================
  // An update reloads the app a few seconds after it opens (boot-sw.js), and a
  // notification on screen then vanished before it could be read — a one-time
  // tip for good. Whatever is on screen when the page goes away is saved
  // (pagehide) and shown again for UI_TIMEOUTS.NOTICE_REPLAY once the app is
  // back up. Only what a notice can carry as data is saved: a button's onClick
  // cannot be, so a notice with a button comes back only when it names what
  // the button does (options.replayAction, a NOTICE_REPLAY_ACTIONS type) —
  // an Undo coming back after the reload would undo the wrong thing.

  /**
   * What a notification needs to be shown again after a reload, or null when
   * it must not be: drawn inside a dialog (gone after the reload), opted out
   * (options.replay === false), or carrying a button with no replayAction.
   * @param {string} message
   * @param {string} type
   * @param {Object} options - show()'s options
   * @returns {Object|null}
   * @private
   */
  _replayRecordFor(message, type, options) {
    if (options?.container || options?.replay === false) return null;
    const replayAction = validReplayAction(options?.replayAction);
    const buttonLabel = typeof options?.actionButton?.label === 'string' ? options.actionButton.label : '';
    if (options?.actionButton && !(replayAction && buttonLabel)) return null;
    const hints = (Array.isArray(options?.hint) ? options.hint : [options?.hint])
      .filter(h => typeof h?.message === 'string' && h.message.trim())
      .map(h => ({
        message: h.message,
        icon: typeof h.icon === 'string' ? h.icon : undefined,
        iconLabel: typeof h.iconLabel === 'string' ? h.iconLabel : undefined
      }));
    return {
      message,
      type,
      className: typeof options?.className === 'string' ? options.className : undefined,
      icon: typeof options?.icon === 'string' || options?.icon === false ? options.icon : undefined,
      hint: hints.length ? hints : undefined,
      replayAction: replayAction ? { ...replayAction, label: buttonLabel } : undefined
    };
  }

  /**
   * Keep what a notification just put on screen needs to come back after a
   * reload, or mark it as one that must not.
   * @param {HTMLElement} notification
   * @param {string} message
   * @param {string} type
   * @param {Object} options - show()'s options
   * @returns {void}
   * @private
   */
  _rememberForReplay(notification, message, type, options) {
    const record = this._replayRecordFor(message, type, options);
    if (record) this._replayRecords.set(notification, record);
    // Marked for boot-sw.js: an update reload waits for notices to go, but
    // not for these — a notice that must not come back after a reload is one
    // about that reload ("the app will refresh in a moment").
    if (options?.replay === false) notification.dataset.noReplay = 'true';
  }

  /**
   * pagehide: save the notifications still on screen, newest last, for the
   * page that loads next in this tab. Nothing on screen clears the entry, so
   * an old one can never outlive the visit that left it.
   * @returns {void}
   * @private
   */
  _saveInterruptedNotices() {
    try {
      const container = document.getElementById(DOM_IDS.NOTIFICATION_CONTAINER);
      const notices = container
        ? [...container.querySelectorAll(DOM_SELECTORS.NOTIFICATION)]
            .filter(n => n.classList.contains(DOM_CLASSES.SHOW))
            .map(n => this._replayRecords.get(n))
            .filter(Boolean)
            .slice(-LIMITS.NOTICE_REPLAY_MAX)
        : [];
      if (notices.length) {
        sessionStorage.setItem(STORAGE_KEYS.NOTICE_REPLAY_SESSION, JSON.stringify({ savedAt: Date.now(), notices }));
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.NOTICE_REPLAY_SESSION);
      }
    } catch {
      // sessionStorage blocked or full: the notices are simply not shown again.
    }
  }

  /**
   * Once per page load, at boot: show again what the last page in this tab
   * still had on screen when it went away, then drop it. Waits for the app to
   * be up (a notice behind the loader would be lost a second time), and shows
   * nothing on the first-run choice screen: the page that left them was
   * factory-reset, and they were about data that is gone.
   * @returns {Promise<number>} How many came back
   */
  async replayInterruptedNotices() {
    let saved = null;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEYS.NOTICE_REPLAY_SESSION);
      sessionStorage.removeItem(STORAGE_KEYS.NOTICE_REPLAY_SESSION);
      saved = raw ? JSON.parse(raw) : null;
    } catch {
      return 0;   // sessionStorage blocked, or the entry unreadable
    }
    const age = Date.now() - Number(saved?.savedAt);
    if (!Array.isArray(saved?.notices) || !(age >= 0 && age <= UI_TIMEOUTS.NOTICE_REPLAY_WINDOW)) return 0;
    const appInit = _deps.appInit;
    if (appInit && typeof appInit.waitForApp === 'function' && !(await appInit.waitForApp())) return 0;
    if (document.documentElement.classList.contains(DOM_CLASSES.MC_FIRST_RUN)) return 0;

    let shown = 0;
    saved.notices.slice(-LIMITS.NOTICE_REPLAY_MAX).forEach((notice) => {
      if (typeof notice?.message !== 'string' || !notice.message) return;
      const options = {};
      if (typeof notice.className === 'string') options.className = notice.className;
      if (typeof notice.icon === 'string' || notice.icon === false) options.icon = notice.icon;
      if (Array.isArray(notice.hint)) options.hint = notice.hint;
      const action = validReplayAction(notice.replayAction);
      if (action && typeof notice.replayAction.label === 'string' && notice.replayAction.label) {
        options.replayAction = action;
        options.actionButton = { label: notice.replayAction.label, onClick: () => this._runReplayAction(action) };
      }
      // show() drops a notice whose text is already on screen, so one the
      // reloaded app shows by itself at boot does not appear twice.
      if (this.show(notice.message, typeof notice.type === 'string' ? notice.type : 'default', UI_TIMEOUTS.NOTICE_REPLAY, options)) shown++;
    });
    return shown;
  }

  /**
   * The button of a notice that came back after a reload.
   * @param {{type: string, section?: string}} action - from validReplayAction
   * @returns {void}
   * @private
   */
  _runReplayAction(action) {
    if (action.type === NOTICE_REPLAY_ACTIONS.OPEN_SETTINGS) {
      const open = _deps.openSettingsModal;
      if (typeof open === 'function') open({ section: action.section });
    } else if (action.type === NOTICE_REPLAY_ACTIONS.OPEN_REMINDERS) {
      const open = _deps.openRemindersModal;
      if (typeof open === 'function') open();
    }
  }

  /**
   * 🔧 Enhanced notification with educational tips support
   *
   * ⚠️ SECURITY: By default, content is HTML-escaped to prevent XSS.
   * Pass { trusted: true } as the 5th argument ONLY for pre-built HTML
   * where all user content has already been escaped.
   *
   * @param {string} content - Notification content (escaped by default)
   * @param {string} type - Notification type (default, error, success, etc.)
   * @param {number|null} duration - Auto-dismiss duration in ms
   * @param {string|null} tipId - Educational tip ID
   * @param {Object} options - Options object
   * @param {boolean} options.trusted - If true, content is treated as trusted HTML (DANGEROUS)
   */
  showWithTip(content, type = "default", duration = null, tipId = null, options = {}) {
    try {
      // Same mute check as show() — errors always get through
      if (type !== 'error') {
        const AppState = _deps.AppState;
        if (AppState?.isReady?.()) {
          const notificationsEnabled = AppState.get()?.settings?.notificationsEnabled ?? true;
          if (!notificationsEnabled) return;
        }
      }

      const notificationContainer = document.getElementById(DOM_IDS.NOTIFICATION_CONTAINER);
      if (!notificationContainer) {
        console.warn("⚠️ Notification container not found.");
        return;
      }

      this._ensureAboveDialogs(notificationContainer);

      if (typeof content !== "string" || content.trim() === "") {
        console.warn("⚠️ Invalid or empty message passed to showWithTip().");
        content = getLabel('notify.unknownNotification');
      }

      // ✅ XSS PROTECTION: Escape content by default unless explicitly trusted
      const escape = getEscapeHtml(this.deps);
      const safeContent = options.trusted === true ? content : escape(content);

      const newId = _deps.generateHashId?.(content) || `notif-${simpleHash(content)}`;
      const existing = [...notificationContainer.querySelectorAll(DOM_SELECTORS.NOTIFICATION)];

      // Prevent duplicates
      if (existing.some(n => n.dataset.id === newId)) {
        return;
      }

      // Build notification
      const notification = document.createElement("div");
      notification.classList.add("notification", DOM_CLASSES.SHOW);
      notification.dataset.id = newId;

      if (type === "error") notification.classList.add(DOM_CLASSES.NOTIFICATION_ERROR);
      if (type === "success") notification.classList.add(DOM_CLASSES.NOTIFICATION_SUCCESS);
      if (type === "info") notification.classList.add(DOM_CLASSES.NOTIFICATION_INFO);
      if (type === "warning") notification.classList.add(DOM_CLASSES.NOTIFICATION_WARNING);
      if (type === "recurring") notification.classList.add(DOM_CLASSES.RECURRING);

      // No role here (Nov 2026): the text is spoken through announce() once the
      // notification is in place (_speak). See _speak for why the container
      // itself is not a live region.

      // Check if HTML already has a close button before adding one (only for trusted content)
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = safeContent;
      const hasCloseBtn = options.trusted && tempDiv.querySelector(DOM_SELECTORS.CLOSE_BTN + ", " + DOM_SELECTORS.NOTIFICATION_CLOSE);

      if (hasCloseBtn) {
        notification.innerHTML = safeContent;
      } else {
        notification.innerHTML = `
          <div class="notification-content">${safeContent}</div>
          <button class="notification-close" aria-label="${getLabel('notify.closeNotification')}">${CLOSE_GLYPH}</button>
        `;
      }

      notificationContainer.appendChild(notification);
      this._speak(notification, notificationContainer);

      // Track cleanup function for timeouts
      let cleanupTimeouts = null;
      let notificationRemoved = false;

      const removeNotification = (reason = 'dismiss') => {
        if (notificationRemoved) return;
        notificationRemoved = true;

        if (cleanupTimeouts) cleanupTimeouts();
        notification.classList.remove(DOM_CLASSES.SHOW);
        setTimeout(() => {
          notification.remove();
          if (reason === 'dismiss' && typeof options?.onDismiss === 'function') {
            options.onDismiss();
          }
        }, UI_TIMEOUTS.NOTIFICATION_FADE);
      };

      // Close button click
      const closeBtn = notification.querySelector(DOM_SELECTORS.CLOSE_BTN + ", " + DOM_SELECTORS.NOTIFICATION_CLOSE);
      if (closeBtn) {
        closeBtn._clickHandler = (e) => {
          e.stopPropagation();
          removeNotification('dismiss');
        };
        _safeAddEventListener(closeBtn, "click", closeBtn._clickHandler);
      }

      // Initialize tip listeners if this notification has tips
      if (tipId || notification.querySelector(DOM_SELECTORS.EDUCATIONAL_TIP)) {
        this.educationalTips.initTipListeners(notification);
      }

      // Restore saved position from state
      this.restoreNotificationPosition(notificationContainer);

      // Auto-remove logic with hover pause
      // duration=null → default timeout, duration=0 → persistent (no auto-remove)
      const effectiveDuration = duration ?? UI_TIMEOUTS.NOTIFICATION_LONG;
      if (effectiveDuration) {
        cleanupTimeouts = this.setupAutoRemove(notification, effectiveDuration, () => {
          if (notificationRemoved) return;
          notificationRemoved = true;
          if (typeof options?.onDismiss === 'function') {
            options.onDismiss();
          }
        });
      }

      // Dragging setup
      this.setupNotificationDragging(notificationContainer);

      return notification;

    } catch (err) {
      console.error("❌ showWithTip failed:", err);
    }
  }

  /**
   * 🔄 Reset notification position
   */
  async resetPosition() {

    // Apply the calculated default position (top-right, below logo)
    // setDefaultPosition handles waitForCore + saves position with modified=false
    const container = document.getElementById(DOM_IDS.NOTIFICATION_CONTAINER);
    if (container) {
      await this.setDefaultPosition(container);
    } else {
      console.warn('⚠️ Notification container not found for resetPosition');
    }

  }

  /**
   * 🎯 Restore notification position from state
   */
restoreNotificationPosition(notificationContainer) {
    // A notification arriving mid-drag used to re-apply the saved position
    // under the cursor, and if the pointer went up before the next move the
    // whole drag was lost and the OLD position re-saved.
    if (this.isDraggingNotification) return;
    try {
        // Straight from AppState; before state is ready there is nothing saved to
        // restore (the legacy loadMiniCycleData wrapper is gone — STATE_TRUTH #25).
        const AppState = this.deps.AppState;
        const settings = AppState?.isReady?.() ? AppState.get()?.settings : null;
        if (!settings) {
            this.setDefaultPosition(notificationContainer);
            return;
        }

        const savedPosition = settings.notificationPosition;
        const positionModified = settings.notificationPositionModified;

        // ✅ Only use saved position if user has actually modified it
        // Initial state has {x:0, y:0} with modified=false, which should use calculated default
        if (
            positionModified === true &&
            savedPosition &&
            typeof savedPosition.x === 'number' &&
            typeof savedPosition.y === 'number'
        ) {
            // A position saved on a wide display must not restore off-screen on
            // a narrow one: it did, and only Settings → reset could recover it.
            const clamped = this.clampNotificationPosition(savedPosition.x, savedPosition.y, notificationContainer);
            notificationContainer.style.top = `${clamped.y}px`;
            notificationContainer.style.left = `${clamped.x}px`;
            notificationContainer.style.right = "auto";
        } else {
            // No user-modified position - set a smart default
            this.setDefaultPosition(notificationContainer);
        }
    } catch (posError) {
        console.warn("⚠️ Failed to apply saved notification position.", posError);
        this.setDefaultPosition(notificationContainer);
    }
}

/**
 * Keep the whole panel inside the window, NOTIFICATION_EDGE_MARGIN from its
 * edges. Used on every drag move, on restore, and on resize. Until Nov 2026 only
 * a 40px strip had to stay inside, so a toast could sit almost entirely off
 * screen after a resize. A panel taller or wider than the window pins to the
 * top left, where its start is readable.
 * @param {number} x
 * @param {number} y
 * @param {HTMLElement} container
 * @returns {{x: number, y: number}}
 */
clampNotificationPosition(x, y, container) {
    const margin = UI_TIMEOUTS.NOTIFICATION_EDGE_MARGIN;
    const width = container?.offsetWidth || 0;
    const height = container?.offsetHeight || 0;
    const maxX = Math.max(margin, window.innerWidth - width - margin);
    const maxY = Math.max(margin, window.innerHeight - height - margin);
    return {
        x: Math.min(Math.max(x, margin), maxX),
        y: Math.min(Math.max(y, margin), maxY)
    };
}

/**
 * Put the panel as close as the current window allows to where it belongs.
 * Where it belongs is the spot the user last dragged it to, read from state
 * each time and never written here: what a small window forces is temporary, so
 * widening it again brings the panel back. Without a dragged spot, the panel
 * stays near where it is. Runs on resize and when the panel changes size.
 * @param {HTMLElement} container
 */
fitNotificationOnScreen(container) {
    if (this.isDraggingNotification || !container.isConnected) return;
    const settings = this.deps.AppState?.get?.()?.settings;
    const saved = settings?.notificationPositionModified === true ? settings.notificationPosition : null;
    const hasSaved = Number.isFinite(saved?.x) && Number.isFinite(saved?.y);
    const x = hasSaved ? saved.x : parseFloat(container.style.left);
    const y = hasSaved ? saved.y : parseFloat(container.style.top);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const fitted = this.clampNotificationPosition(x, y, container);
    if (container.style.left !== `${fitted.x}px`) container.style.left = `${fitted.x}px`;
    if (container.style.top !== `${fitted.y}px`) container.style.top = `${fitted.y}px`;
}

/**
 * The y to show the panel at so it does not cover the task input bar.
 *
 * The default spot (below the logo) lands on the input bar in Focus View on a
 * phone, and the first notification a new user sees is shown right then: the
 * "You're in Focus View" tip, while the empty state tells them to type in that
 * bar. A tap on the input hit the tip instead, for the ~8s it stayed up
 * (measured Oct 2026). So when the panel at `y` would overlap the visible bar,
 * it drops NOTIFICATION_INPUT_GAP below it; otherwise `y` is returned as is.
 * Measured at show time, with the panel's real size, so it only moves when it
 * would actually block, at any width or layout.
 *
 * The bar is measured where it will REST, not where it is: on that first-run
 * show, Focus View's entrance is still sliding #task-view in with a transform
 * transition, and the bar sits ~330px above its final spot (measured), so a
 * plain getBoundingClientRect() saw no overlap. See taskInputRestingRect().
 *
 * @param {number} x - Left edge the panel will use
 * @param {number} y - Top edge it would use by default
 * @param {HTMLElement} container - The notification panel (already filled)
 * @returns {number}
 */
clearOfTaskInput(x, y, container) {
    const r = this.taskInputRestingRect();
    if (!r || !container) return y;

    const width = container.offsetWidth;
    const height = container.offsetHeight;
    const overlaps = x < r.right && x + width > r.left && y < r.bottom && y + height > r.top;
    if (!overlaps) return y;

    return this.clampNotificationPosition(x, r.bottom + UI_TIMEOUTS.NOTIFICATION_INPUT_GAP, container).y;
}

/**
 * The task input bar's rectangle once running transitions/animations on it or
 * its ancestors have finished, or null when the bar is not shown.
 *
 * Undoes the translation of every element in the chain that has a RUNNING
 * animation, on the assumption those animations end at no transform — true of
 * the entrance slides this guards against (they animate FROM an offset TO the
 * element's own place). setDefaultPosition re-checks once they finish anyway,
 * so a wrong guess costs one correction, not a blocked bar.
 * @returns {{left:number, right:number, top:number, bottom:number}|null}
 */
taskInputRestingRect() {
    const bar = document.getElementById(DOM_IDS.TASK_INPUT_ROW);
    if (!bar) return null;
    const r = bar.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(bar).visibility === 'hidden') return null;

    let dx = 0, dy = 0;
    for (let el = bar; el && el !== document.documentElement; el = el.parentElement) {
        if (!el.getAnimations?.().some(a => a.playState === 'running')) continue;
        // Computed transforms serialise as matrix(a,b,c,d,tx,ty) or a 16-value
        // matrix3d(...) whose translation is values 13 and 14.
        const inner = /\(([^)]*)\)/.exec(getComputedStyle(el).transform);
        const values = inner ? inner[1].split(',').map(Number) : [];
        if (values.length === 6) {
            dx += values[4];
            dy += values[5];
        } else if (values.length === 16) {
            dx += values[12];
            dy += values[13];
        }
    }
    return { left: r.left - dx, right: r.right - dx, top: r.top - dy, bottom: r.bottom - dy };
}

/**
 * Animations currently moving the task input bar (on it or any ancestor).
 * @returns {Animation[]}
 */
taskInputRunningAnimations() {
    const running = [];
    for (let el = document.getElementById(DOM_IDS.TASK_INPUT_ROW); el && el !== document.documentElement; el = el.parentElement) {
        (el.getAnimations?.() || []).forEach(a => { if (a.playState === 'running') running.push(a); });
    }
    return running;
}

/**
 * 📍 Set smart default notification position
 */
async setDefaultPosition(notificationContainer) {
    // Get viewport width for responsive positioning
    const viewportWidth = window.innerWidth;

    // Smart positioning: top-right, below logo
    let defaultX, defaultY;
    const notificationWidth = 320; // Approximate notification width
    const rightMargin = 20; // Gap from right edge

    if (viewportWidth <= BREAKPOINTS.MOBILE_MAX) {
        // Mobile: Right side, below logo area
        defaultX = Math.max(20, viewportWidth - notificationWidth - rightMargin);
        defaultY = 70; // Below logo
    } else {
        // Desktop: Right side, below logo area
        defaultX = viewportWidth - notificationWidth - rightMargin;
        defaultY = 70; // Below logo
    }

    // Apply the position immediately (synchronous). The default spot must not
    // sit on the task input bar; a position the user dragged to never reaches
    // this function, so their choice is left alone.
    notificationContainer.style.top = `${this.clearOfTaskInput(defaultX, defaultY, notificationContainer)}px`;
    notificationContainer.style.left = `${defaultX}px`;
    notificationContainer.style.right = "auto";

    // If the bar is still sliding in, check again where it actually lands. Skipped
    // when the user has since dragged the panel (that position is theirs).
    const moving = this.taskInputRunningAnimations();
    if (moving.length) {
        Promise.all(moving.map(a => a.finished.catch(() => null))).then(() => {
            if (this.isDraggingNotification || !notificationContainer.isConnected) return;
            if (this.deps.AppState?.get?.()?.settings?.notificationPositionModified === true) return;
            if (notificationContainer.style.left !== `${defaultX}px`) return; // repositioned since
            const from = notificationContainer.style.top;
            const to = `${this.clearOfTaskInput(defaultX, defaultY, notificationContainer)}px`;
            if (from === to) return;
            notificationContainer.style.top = to;
            // Focus View's band is measured a frame after the tip is placed, which
            // can shift the bar ~14px (measured): glide the correction, don't jump.
            if (!prefersReducedMotion()) {
                notificationContainer.animate?.([{ top: from }, { top: to }], { duration: UI_TIMEOUTS.ANIMATION_SHORT, easing: 'ease-out' });
            }
        });
    }

    // Save this default position to state so it persists (asynchronous, non-blocking)
    try {
        // ✅ Only save if AppState is available (DI-pure)
        if (!this.deps.AppState || typeof this.deps.AppState.update !== 'function') {
            return;
        }

        // ✅ Wait for core systems to be ready (AppState + data)
        await _deps.appInit?.waitForCore();

        // Every show() lands here while the position is unmodified; writing the
        // same default each time was an immediate persist per notification.
        const stored = this.deps.AppState.get?.()?.settings;
        if (stored && stored.notificationPositionModified === false &&
            stored.notificationPosition?.x === defaultX && stored.notificationPosition?.y === defaultY) {
            return;
        }

        // { system: true }: a notification's screen position is not something the
        // user undoes, so the undo wrapper must not snapshot this call. It was
        // also the update that fired right after a routine rename and tripped
        // the undo system's cycle-mismatch wipe (Oct 2026).
        this.deps.AppState.update((state) => {
            if (state.settings) {
                state.settings.notificationPosition = { x: defaultX, y: defaultY };
                state.settings.notificationPositionModified = false; // Mark as default
            }
        }, true, { system: true });
    } catch (error) { /* settings-listener setup is best-effort — position falls back to default */ }
}
  /**
   * ⏰ Setup auto-remove with hover pause functionality
   * Returns cleanup function to clear timeouts
   */
  setupAutoRemove(notification, duration, onAutoDismiss = null) {
    let hoverPaused = false;
    let focusPaused = false;
    let touchPaused = false;
    let remaining = duration;
    let removeTimeout;
    let removeDelayTimeout; // Track fade-out delay timeout
    let touchResumeTimeout;
    let startTime = Date.now();

    const isPaused = () => hoverPaused || focusPaused || touchPaused;

    const clearNotification = () => {
      notification.classList.remove(DOM_CLASSES.SHOW);
      if (typeof onAutoDismiss === 'function') {
        onAutoDismiss();
      }
      removeDelayTimeout = setTimeout(() => notification.remove(), UI_TIMEOUTS.NOTIFICATION_FADE);
    };

    const startTimer = () => {
      startTime = Date.now();
      removeTimeout = setTimeout(() => {
        if (!isPaused()) clearNotification();
      }, remaining);
    };

    // Only capture remaining time if the timer is actually running (no source paused)
    const pauseIfRunning = () => {
      if (!isPaused()) {
        clearTimeout(removeTimeout);
        remaining -= (Date.now() - startTime);
        if (remaining < 0) remaining = 0;
      }
    };

    // Restart the timer only if all sources are unpaused.
    // Enforce a minimum remaining time so the notification doesn't vanish
    // instantly after the user stops interacting.
    const resumeIfUnpaused = () => {
      if (!isPaused()) {
        if (remaining < UI_TIMEOUTS.NOTIFICATION_RESUME_MIN) {
          remaining = UI_TIMEOUTS.NOTIFICATION_RESUME_MIN;
        }
        startTimer();
      }
    };

    startTimer();

    // Mouse hover pause
    _safeAddEventListener(notification, "mouseenter", () => {
      pauseIfRunning();
      hoverPaused = true;
    });
    _safeAddEventListener(notification, "mouseleave", () => {
      hoverPaused = false;
      resumeIfUnpaused();
    });

    // Keyboard focus pause: keep notification alive while user is tabbing through
    _safeAddEventListener(notification, "focusin", () => {
      pauseIfRunning();
      focusPaused = true;
    });
    _safeAddEventListener(notification, "focusout", () => {
      // Delay check: focusout fires before the new element receives focus
      requestAnimationFrame(() => {
        if (!notification.contains(document.activeElement)) {
          focusPaused = false;
          resumeIfUnpaused();
        }
      });
    });

    // Touch interaction pause: on mobile, mouseenter/mouseleave don't fire
    // reliably. Pause on touchstart; resume after touchend outside the
    // notification (or after a short delay if touch stays inside).
    _safeAddEventListener(notification, "touchstart", () => {
      pauseIfRunning();
      touchPaused = true;
      // Clear any pending touch-resume so repeated taps stay paused
      if (touchResumeTimeout) clearTimeout(touchResumeTimeout);
    }, { passive: true });
    _safeAddEventListener(notification, "touchend", () => {
      // Delay resume slightly — the user may still be reading / about to tap again
      if (touchResumeTimeout) clearTimeout(touchResumeTimeout);
      touchResumeTimeout = setTimeout(() => {
        touchPaused = false;
        resumeIfUnpaused();
      }, UI_TIMEOUTS.NOTIFICATION_RESUME_MIN);
    }, { passive: true });

    // Return cleanup function to clear all timeouts
    return () => {
      if (removeTimeout) clearTimeout(removeTimeout);
      if (removeDelayTimeout) clearTimeout(removeDelayTimeout);
      if (touchResumeTimeout) clearTimeout(touchResumeTimeout);
    };
  }

  /**
   * 🖱️ Setup notification dragging functionality
   */
  setupNotificationDragging(notificationContainer) {
    // Toggle pointer-events based on whether the container has notification children.
    // When empty, pointer-events: none lets clicks pass through to dialog ::backdrop.
    // When populated, has-notifications class restores pointer-events: auto
    // so notifications remain interactive in the top layer.
    if (!notificationContainer._pointerEventsObserver) {
      const updateContainerInteractivity = () => {
        const hasChildren = notificationContainer.querySelector(DOM_SELECTORS.NOTIFICATION) != null;
        notificationContainer.classList.toggle(DOM_CLASSES.HAS_NOTIFICATIONS, hasChildren);
      };
      updateContainerInteractivity();
      const childObserver = new MutationObserver(updateContainerInteractivity);
      childObserver.observe(notificationContainer, { childList: true });
      notificationContainer._pointerEventsObserver = childObserver;
    }

    if (notificationContainer.dragListenersAttached) return;
    notificationContainer.dragListenersAttached = true;

    const interactiveSelectors = [
      DOM_SELECTORS.TIP_CLOSE, DOM_SELECTORS.TIP_TOGGLE,
      '.quick-option', '.radio-circle', '.option-label',
      '.apply-quick-recurring', '.open-recurring-settings', '.show-quick-actions',
      'button', 'input', 'select', 'textarea', 'a[href]'
    ];

    // ✅ Throttle helper: limit saves to every 100ms during drag
    let lastSaveTime = 0;
    let pendingSave = null;
    const THROTTLE_MS = 100;

    // Save position to state via AppState (DI-pure, throttled)
    const savePositionToState = async (x, y) => {
      const now = Date.now();

      // Throttle: skip if called too recently
      if (now - lastSaveTime < THROTTLE_MS) {
        // Schedule a final save for the last position
        if (pendingSave) clearTimeout(pendingSave);
        pendingSave = setTimeout(() => savePositionToState(x, y), THROTTLE_MS);
        return;
      }

      lastSaveTime = now;
      if (pendingSave) {
        clearTimeout(pendingSave);
        pendingSave = null;
      }

      try {
        // ✅ Check if AppState is available before waiting
        if (!this.deps.AppState?.update) {
          // Silently skip if AppState not ready - not critical
          return;
        }

        // ✅ Wait for core systems to be ready (AppState + data)
        await _deps.appInit?.waitForCore();

        // ✅ AppState.update() expects a function, not an object (DI-pure)
        this.deps.AppState.update((state) => {
          if (!state.settings) {
            console.error('❌ Invalid state structure for notification position');
            return;
          }
          state.settings.notificationPosition = { x, y };
          state.settings.notificationPositionModified = true;
        }, true, { system: true }); // Immediate save; system: not undo history

      } catch (error) {
        console.warn("⚠️ Failed to save notification position:", error);
      }
    };

    // Track cleanup functions for this notification
    const cleanupFunctions = [];
    // One gesture at a time: a second finger touching the panel used to run its
    // own pointerdown closure and, on lifting, clear the first finger's drag
    // state while that finger was still moving the panel.
    let activePointerId = null;
    // The per-gesture teardown, replaced each gesture instead of pushed onto
    // cleanupFunctions — every tap on the panel leaked two closures that way.
    let activeGestureCleanup = null;

    // A resize or rotation can leave the panel off screen, and so can the panel
    // itself growing (a taller toast near the bottom edge).
    const onViewportResize = () => this.fitNotificationOnScreen(notificationContainer);
    window.addEventListener('resize', onViewportResize);
    cleanupFunctions.push(() => window.removeEventListener('resize', onViewportResize));
    if (typeof ResizeObserver === 'function') {
      const panelSizeObserver = new ResizeObserver(onViewportResize);
      panelSizeObserver.observe(notificationContainer);
      cleanupFunctions.push(() => panelSizeObserver.disconnect());
    }

    // Unified pointer-based drag (mouse + touch + pen).
    //
    // Why pointer events (not mousedown+touchstart): when a native <dialog>
    // modal is open, everything outside the dialog's subtree is inert, and
    // the browser suppresses mouse/pointer events over inert areas. That
    // used to break drag: the cursor would leave the dialog onto the
    // backdrop, mousemove stops firing, drag freezes. setPointerCapture on
    // pointerdown routes all subsequent pointer events for that gesture to
    // the capturing element regardless of hit-target inertness — drag works
    // anywhere on the viewport, including over the modal backdrop.
    const pointerDownHandler = (e) => {
      // Only primary button for mouse input
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const isInteractive = interactiveSelectors.some(selector =>
        e.target.matches(selector) || e.target.closest(selector)
      );
      if (isInteractive) return;
      if (activePointerId !== null) return;

      let dragStarted = false;
      const startX = e.clientX;
      const startY = e.clientY;
      const dragThreshold = e.pointerType === 'touch' ? 8 : 5;
      const pointerId = e.pointerId;

      const rect = notificationContainer.getBoundingClientRect();
      const offsetX = e.clientX - rect.left;
      const offsetY = e.clientY - rect.top;

      const startDrag = () => {
        if (!dragStarted) {
          dragStarted = true;
          this.setDraggingState(true);
          notificationContainer.classList.add(DOM_CLASSES.DRAGGING);
          if (e.pointerType === 'touch') {
            document.body.style.overflow = 'hidden';
          } else {
            document.body.style.userSelect = 'none';
          }
        }
      };

      // Capture the pointer so move/up events fire on the container regardless
      // of where the cursor is — including over inert modal backdrops.
      try { notificationContainer.setPointerCapture(pointerId); } catch { /* capture unsupported — drag still works */ }
      activePointerId = pointerId;

      const onPointerMove = (ev) => {
        if (ev.pointerId !== pointerId) return;
        // Euclidean, not Manhattan: a 3px diagonal jitter (3+3) used to clear
        // the 5px threshold and turn a click into a drag.
        const moveDistance = Math.hypot(ev.clientX - startX, ev.clientY - startY);
        if (!dragStarted && moveDistance > dragThreshold) startDrag();
        if (dragStarted) {
          ev.preventDefault();
          const clamped = this.clampNotificationPosition(ev.clientX - offsetX, ev.clientY - offsetY, notificationContainer);

          notificationContainer.style.top = `${clamped.y}px`;
          notificationContainer.style.left = `${clamped.x}px`;
          notificationContainer.style.right = "auto";
        }
      };

      const endDrag = (ev) => {
        if (ev.pointerId !== pointerId) return;
        if (dragStarted) {
          this.setDraggingState(false);
          notificationContainer.classList.remove(DOM_CLASSES.DRAGGING);
          document.body.style.userSelect = '';
          document.body.style.overflow = '';

          // Save final position once on drag end (not during movement)
          const finalRect = notificationContainer.getBoundingClientRect();
          savePositionToState(finalRect.left, finalRect.top);
          if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > dragThreshold) {
            ev.preventDefault();
            ev.stopPropagation();
          }

          // After releasing pointer capture, the browser synthesizes a click
          // event on the current hit target — which after dragging across a
          // modal is usually the dialog's ::backdrop. Modal click-outside
          // handlers (modalManager.setupFeedbackModal/setupAboutModal/etc.)
          // would close the modal unexpectedly. Swallow the next click at
          // capture phase so no handler sees it. The setTimeout cleanup
          // unregisters the listener if no click actually fires.
          const swallowClick = (clickEvent) => {
            clickEvent.preventDefault();
            clickEvent.stopPropagation();
            clickEvent.stopImmediatePropagation();
          };
          window.addEventListener('click', swallowClick, { capture: true, once: true });
          setTimeout(() => {
            window.removeEventListener('click', swallowClick, { capture: true });
          }, 50);
        }
        try { notificationContainer.releasePointerCapture(pointerId); } catch { /* ignore — capture may already be gone */ }
        notificationContainer.removeEventListener("pointermove", onPointerMove);
        notificationContainer.removeEventListener("pointerup", endDrag);
        notificationContainer.removeEventListener("pointercancel", endDrag);
        notificationContainer.removeEventListener("lostpointercapture", onLostCapture);
        activePointerId = null;
        activeGestureCleanup = null;
      };

      // A modal opening or closing mid-drag reparents this container
      // (NotificationDialogHost), which drops pointer capture WITHOUT a
      // pointercancel: the pointerup then never arrives and the panel stayed in
      // drag state — and the panel carousel, which defers to that state, stayed
      // dead — until the next full drag. End the gesture where it is.
      const onLostCapture = (ev) => {
        if (ev.pointerId !== pointerId) return;
        endDrag(ev);
      };

      _safeAddEventListener(notificationContainer, "pointermove", onPointerMove);
      _safeAddEventListener(notificationContainer, "pointerup", endDrag);
      _safeAddEventListener(notificationContainer, "pointercancel", endDrag);
      _safeAddEventListener(notificationContainer, "lostpointercapture", onLostCapture);

      // Forced teardown on notification removal — one per live gesture.
      activeGestureCleanup = () => {
        notificationContainer.removeEventListener("pointermove", onPointerMove);
        notificationContainer.removeEventListener("pointerup", endDrag);
        notificationContainer.removeEventListener("pointercancel", endDrag);
        notificationContainer.removeEventListener("lostpointercapture", onLostCapture);
        try { notificationContainer.releasePointerCapture(pointerId); } catch { /* ignore — capture may already be gone */ }
        activePointerId = null;
      };
    };

    _safeAddEventListener(notificationContainer, "pointerdown", pointerDownHandler);
    cleanupFunctions.push(() => {
      notificationContainer.removeEventListener("pointerdown", pointerDownHandler);
    });

    // Watch for notification removal and cleanup listeners
    const cleanup = () => {
      // Clear any pending throttled save
      if (pendingSave) {
        clearTimeout(pendingSave);
        pendingSave = null;
      }
      cleanupFunctions.forEach(fn => fn());
      if (activeGestureCleanup) { activeGestureCleanup(); activeGestureCleanup = null; }
      this._activeListeners.delete(notificationContainer);
    };

    // Store cleanup function in WeakMap
    this._activeListeners.set(notificationContainer, cleanup);

    // Use MutationObserver to detect when the container is TRULY removed
    // from the document (system teardown), not just reparented. `appendChild`
    // to move an element fires a removal mutation on the old parent — we need
    // to distinguish that from an actual removal, or reparenting the container
    // (e.g. NotificationDialogHost moves it into an open modal) would nuke
    // the drag listeners.
    const observer = new MutationObserver((mutations) => {
      // Fast path: if the container is still attached, nothing was actually
      // torn down. The subtree observer fires on every DOM mutation anywhere
      // in the document (task adds, drag reorders, modal content changes,
      // etc.), so this early-exit avoids scanning removedNodes on every one.
      if (notificationContainer.isConnected) return;

      for (const mutation of mutations) {
        for (const node of mutation.removedNodes) {
          if (node === notificationContainer || node.contains(notificationContainer)) {
            // Reparenting: the container is removed from old parent then
            // appended to new parent in the same microtask. Defer the check
            // so we see the final state.
            queueMicrotask(() => {
              if (!notificationContainer.isConnected) {
                cleanup();
                observer.disconnect();
              }
            });
            return;
          }
        }
      }
    });

    // Observe the document root so the observer keeps working when the
    // container is moved to a new parent (e.g., into an open modal dialog).
    observer.observe(document.documentElement, { childList: true, subtree: true });
    cleanupFunctions.push(() => observer.disconnect());

  }

  /**
   * Recurring-task popup: the task, its schedule with an ⓘ that explains how
   * recurring tasks behave, and the quick frequency picker (collapsed/expanded).
   *
   * The explanation is the shared ⓘ pattern (.info-btn, as in the Stats panel)
   * — it replaced a tip banner with its own ✕ plus a 💡 to bring it back (Nov
   * 2026). It starts OPEN the first time anyone makes a task recurring — "it
   * vanishes on reset" looks like a bug unless you have been told — and
   * collapsed after that. The "seen" mark is the old tip's dismissal entry
   * (settings.dismissedEducationalTips), so whoever closed that tip starts
   * collapsed.
   */
  createRecurringNotificationWithTip(assignedTaskId, frequency, pattern, taskText = '', { uncheckIntro = false } = {}) {
    const tipId = 'recurring-cycle-explanation';
    // A returning user's first recurring task after Uncheck when due arrived
    // (Dec 2026, recurringUncheckIntro): the note opens, saying it is new and
    // where to turn it off.
    const tipText = uncheckIntro
      ? getLabel('notify.recurringTipWithUncheckIntro', { vars: { explanation: getLabel('notify.recurringTipExplanation'), intro: getLabel('notify.recurringUncheckIntroOff', { vars: { moreOptions: getLabel('recurring.showAdvanced') } }) } })
      : getLabel('notify.recurringTipExplanation');
    const firstTime = uncheckIntro || !this.educationalTips.isTipDismissed(tipId);
    if (firstTime) this.educationalTips.dismissTip(tipId);
    const infoLabel = getLabel('notify.recurringInfoAria');

    // ✅ XSS PROTECTION: single escape resolver (DI-pure). getEscapeHtml()'s
    // fallback escapes the full set (& < > " ' /), unlike the previous inline
    // fallback here which only handled < and > (missing quotes/ampersand).
    const escape = getEscapeHtml(this.deps);
    const escapedTaskText = escape(taskText);
    // Task ids are constrained at every current source, but interpolating them
    // raw into HTML attributes re-makes the trust assumption the v2.359 import
    // hardening retired. Escaping is round-trip safe: HTML parsing decodes the
    // entities, so the DOM attribute equals the raw id and dataset lookups match.
    const safeTaskId = escape(assignedTaskId);
    const infoNoteId = escape(`${DOM_CLASSES.RECURRING_INFO_NOTE}-${assignedTaskId}`);

    return `
      <div class="main-notification-content"
           data-task-id="${safeTaskId}">

        ${taskText ? `<div class="recurring-task-name">"${escapedTaskText}"</div>` : ''}

        <span id="${escape(DOM_IDS.notificationCurrentSettings(assignedTaskId))}"><span class="icon" aria-hidden="true">${getIcon('repeat')}</span> ${getLabel('notify.recurringStatus', { vars: { frequency: '<strong>' + escape(frequency) + '</strong>', pattern: escape(pattern) } })}</span><button type="button"
                class="${DOM_CLASSES.INFO_BTN} ${DOM_CLASSES.RECURRING_INFO_BTN}"
                aria-label="${infoLabel}" title="${infoLabel}"
                aria-expanded="${firstTime}" aria-controls="${infoNoteId}"><span class="icon" aria-hidden="true">${getIcon('info-circle')}</span></button>
        <p id="${infoNoteId}" class="${DOM_CLASSES.RECURRING_INFO_NOTE}"${firstTime ? '' : ' hidden'}>${tipText}</p>

        <button class="show-quick-actions"
                data-task-id="${safeTaskId}">
          ${getLabel('notify.changeSettings')}
        </button>

        <div class="quick-recurring-container"
             data-task-id="${safeTaskId}">

          <div class="quick-recurring-options" data-task-id="${safeTaskId}" role="radiogroup" aria-label="${getLabel('freq.frequency')}">
            <div class="quick-option" role="radio" tabindex="${frequency === 'hourly' ? '0' : '-1'}" aria-checked="${frequency === 'hourly'}" data-freq="hourly">
              <span class="radio-circle ${frequency === 'hourly' ? 'selected' : ''}" data-freq="hourly" aria-hidden="true"></span>
              <span class="option-label">${getLabel('freq.hourly')}</span>
            </div>
            <div class="quick-option" role="radio" tabindex="${frequency === 'daily' ? '0' : '-1'}" aria-checked="${frequency === 'daily'}" data-freq="daily">
              <span class="radio-circle ${frequency === 'daily' ? 'selected' : ''}" data-freq="daily" aria-hidden="true"></span>
              <span class="option-label">${getLabel('freq.daily')}</span>
            </div>
            <div class="quick-option" role="radio" tabindex="${frequency === 'weekly' ? '0' : '-1'}" aria-checked="${frequency === 'weekly'}" data-freq="weekly">
              <span class="radio-circle ${frequency === 'weekly' ? 'selected' : ''}" data-freq="weekly" aria-hidden="true"></span>
              <span class="option-label">${getLabel('freq.weekly')}</span>
            </div>
            <div class="quick-option" role="radio" tabindex="${frequency === 'monthly' ? '0' : '-1'}" aria-checked="${frequency === 'monthly'}" data-freq="monthly">
              <span class="radio-circle ${frequency === 'monthly' ? 'selected' : ''}" data-freq="monthly" aria-hidden="true"></span>
              <span class="option-label">${getLabel('freq.monthly')}</span>
            </div>
          </div>

          <div class="quick-actions">
            <button class="apply-quick-recurring" data-task-id="${safeTaskId}">${getLabel('button.apply')}</button>
            <button class="open-recurring-settings" data-task-id="${safeTaskId}"><span class="icon" aria-hidden="true">${getIcon('cog')}</span> ${getLabel('notify.moreOptions')}</button>
          </div>
        </div>

        <button class="close-btn"
                data-task-id="${safeTaskId}"
                title="${getLabel('button.close')}"
                aria-label="${getLabel('notify.closeNotification')}">${CLOSE_GLYPH}</button>
      </div>
    `;
  }

  /**
   * Initialize recurring notification listeners (with expand/collapse support)
   */
  initRecurringNotificationListeners(notification) {
    // Close button handler
    const closeBtn = notification.querySelector(DOM_SELECTORS.CLOSE_BTN);
    if (closeBtn) {
      closeBtn._clickHandler = (e) => {
        e.stopPropagation();
        notification.classList.remove(DOM_CLASSES.SHOW);
        setTimeout(() => notification.remove(), UI_TIMEOUTS.NOTIFICATION_FADE);
      };
      _safeAddEventListener(closeBtn, "click", closeBtn._clickHandler);
    }

    // Delegate clicks inside notification
    notification._clickHandler = async (e) => {
      e.stopPropagation();

      // ⓘ: show / hide how recurring tasks work, under the schedule line.
      const infoBtn = e.target.closest(`.${DOM_CLASSES.RECURRING_INFO_BTN}`);
      if (infoBtn) {
        const note = document.getElementById(infoBtn.getAttribute('aria-controls'));
        if (note) {
          note.hidden = !note.hidden;
          infoBtn.setAttribute('aria-expanded', String(!note.hidden));
        }
        return;
      }

      const taskId = e.target.dataset.taskId ||
                     e.target.closest(DATA_SELECTORS.TASK_ID_ELEMENT)?.dataset.taskId;

      // Handle "Change Settings" button - expand quick actions
      if (e.target.classList.contains(DOM_CLASSES.SHOW_QUICK_ACTIONS)) {
        const changeSettingsBtn = e.target;
        const quickContainer = notification.querySelector(DOM_SELECTORS.QUICK_RECURRING_CONTAINER);

        if (quickContainer) {
          // Hide "Change Settings" button
          changeSettingsBtn.classList.add(DOM_CLASSES.HIDDEN);

          // Show and animate quick actions container
          quickContainer.classList.add(DOM_CLASSES.VISIBLE);

          // Focus the currently-selected option (or first) for keyboard users
          const selectedOption = quickContainer.querySelector(`${DOM_SELECTORS.QUICK_OPTION}[aria-checked="true"]`)
            || quickContainer.querySelector(DOM_SELECTORS.QUICK_OPTION);
          selectedOption?.focus({ focusVisible: false });
        }
      }

      // Handle quick option clicks
      if (e.target.closest(DOM_SELECTORS.QUICK_OPTION)) {
        this._selectQuickOption(notification, e.target.closest(DOM_SELECTORS.QUICK_OPTION));
      }

      // Handle apply button clicks
      if (e.target.classList.contains(DOM_CLASSES.APPLY_QUICK_RECURRING)) {
        const selectedCircle = notification.querySelector(DOM_SELECTORS.RADIO_CIRCLE_SELECTED);
        if (!selectedCircle || !taskId) return;

        const newFrequency = selectedCircle.dataset.freq;

        // ✅ Wait for core systems to be ready (AppState + data)
        await _deps.appInit?.waitForCore();

        const state = this.deps.AppState.get();
        const activeCycleId = getActiveRoutineId(state);

        // Apply recurring settings (DI-pure)
        if (this.deps.applyRecurringToTask) {
          await this.deps.applyRecurringToTask(taskId, { frequency: newFrequency });
        }

        // Re-read fresh state after update (state var above is pre-update snapshot)
        const updatedState = this.deps.AppState.get();
        const targetTask = getRoutine(updatedState, activeCycleId)?.tasks.find(t => t.id === taskId);
        const pattern = targetTask?.recurringSettings?.indefinitely ? getLabel('recurring.patternIndefinitely') : getLabel('recurring.patternLimited');
        const currentSettingsText = notification.querySelector(`#${DOM_IDS.notificationCurrentSettings(taskId)}`);

        if (currentSettingsText) {
          currentSettingsText.replaceChildren(createIconElement('repeat'), ` ${getLabel('notify.recurringStatus', { vars: { frequency: newFrequency, pattern } })}`);
          currentSettingsText.style.background = "rgba(255, 255, 255, 0.2)";
          setTimeout(() => currentSettingsText.style.background = "transparent", UI_TIMEOUTS.BG_HIGHLIGHT_RESET);
        }

        e.target.classList.remove(DOM_CLASSES.VISIBLE);
        this.showApplyConfirmation(currentSettingsText);
        if (this.deps.updateRecurringPanel) this.deps.updateRecurringPanel();
      }

      // Handle advanced settings button
      if (e.target.classList.contains(DOM_CLASSES.OPEN_RECURRING_SETTINGS) && taskId) {
        // ✅ Wait for core systems to be ready (AppState + data)
        await _deps.appInit?.waitForCore();

        if (!this.deps.AppState?.get) {
          console.warn('⚠️ AppState not available for recurring settings');
          return;
        }
        const state = this.deps.AppState.get();
        const activeCycleId = getActiveRoutineId(state);
        const task = getRoutine(state, activeCycleId)?.tasks.find(t => t.id === taskId);

        let startingFrequency;
        const selectedCircle = notification.querySelector(DOM_SELECTORS.RADIO_CIRCLE_SELECTED);
        if (selectedCircle) {
          startingFrequency = selectedCircle.dataset.freq;
        } else if (task?.recurringSettings?.frequency) {
          startingFrequency = task.recurringSettings.frequency;
        }

        if (startingFrequency) {
          const freqSelect = document.getElementById(DOM_IDS.RECUR_FREQUENCY);
          if (freqSelect) {
            freqSelect.value = startingFrequency;
            freqSelect.dispatchEvent(new Event("change"));
          }
        }

        // Open recurring settings panel (DI-pure)
        if (this.deps.openRecurringSettingsPanelForTask) {
          this.deps.openRecurringSettingsPanelForTask(taskId);
        }

        const notificationEl = e.target.closest(DOM_SELECTORS.NOTIFICATION);
        if (notificationEl) {
          notificationEl.classList.remove(DOM_CLASSES.SHOW);
          setTimeout(() => notificationEl.remove(), UI_TIMEOUTS.NOTIFICATION_FADE);
        }
      }
    };
    _safeAddEventListener(notification, "click", notification._clickHandler);

    // Keyboard handler: Enter/Space selects radio, Arrow keys navigate radio group
    notification._keyHandler = (e) => {
      // Enter/Space selects a quick option radio
      if (e.key === 'Enter' || e.key === ' ') {
        const quickOption = e.target.closest(DOM_SELECTORS.QUICK_OPTION);
        if (quickOption) {
          e.preventDefault();
          this._selectQuickOption(notification, quickOption);
        }
        return;
      }

      // Arrow keys within radiogroup: move focus AND select (ARIA APG radio pattern)
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const currentRadio = e.target.closest(DOM_SELECTORS.QUICK_OPTION);
        if (currentRadio) {
          e.preventDefault();
          const radios = [...currentRadio.closest(DOM_SELECTORS.QUICK_RECURRING_OPTIONS).querySelectorAll(DOM_SELECTORS.QUICK_OPTION)];
          const idx = radios.indexOf(currentRadio);
          const isForward = e.key === 'ArrowDown' || e.key === 'ArrowRight';
          const next = isForward
            ? (idx + 1) % radios.length
            : (idx - 1 + radios.length) % radios.length;
          this._selectQuickOption(notification, radios[next]);
          radios[next].focus();
          return;
        }

        // Outside radiogroup: Arrow Up/Down navigates between buttons
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const focusable = [...notification.querySelectorAll(
            'button, [role="radio"][tabindex="0"]'
          )].filter(el => el.offsetParent !== null && getComputedStyle(el).display !== 'none');
          if (focusable.length === 0) return;
          const idx = focusable.indexOf(document.activeElement);
          const next = e.key === 'ArrowDown'
            ? (idx + 1) % focusable.length
            : (idx - 1 + focusable.length) % focusable.length;
          focusable[next].focus();
        }
      }
    };
    _safeAddEventListener(notification, "keydown", notification._keyHandler);
  }

  /**
   * Select a quick option radio in the recurring notification
   * @param {HTMLElement} notification - The notification element
   * @param {HTMLElement} quickOption - The .quick-option element to select
   * @private
   */
  _selectQuickOption(notification, quickOption) {
    const radioCircle = quickOption.querySelector(DOM_SELECTORS.RADIO_CIRCLE);
    const quickOptions = quickOption.closest(DOM_SELECTORS.QUICK_RECURRING_OPTIONS);
    const applyButton = notification.querySelector(DOM_SELECTORS.APPLY_QUICK_RECURRING);

    // Update radio circles
    quickOptions.querySelectorAll(DOM_SELECTORS.RADIO_CIRCLE).forEach(circle => {
      circle.classList.remove(DOM_CLASSES.SELECTED);
    });
    radioCircle.classList.add(DOM_CLASSES.SELECTED);

    // Update aria-checked and roving tabindex on all options
    quickOptions.querySelectorAll(DOM_SELECTORS.QUICK_OPTION).forEach(opt => {
      const isSelected = opt === quickOption;
      opt.setAttribute('aria-checked', isSelected.toString());
      opt.setAttribute('tabindex', isSelected ? '0' : '-1');
    });

    applyButton.classList.add(DOM_CLASSES.VISIBLE);
  }

  /**
   * 🎨 Show priority color picker notification
   * Displays a notification with color swatch buttons when a task is set to high priority.
   * The user can pick Red, Yellow, or Green before the notification dismisses.
   * DOM updates happen immediately; persistence is delegated to the onColorSelect callback
   * provided by the caller (taskCRUD.js), which owns AppState for this task.
   *
   * @param {string} currentColor - Current hex color value (#dc3545, #facc15, or #28a745)
   * @param {number} [duration=8000] - How long to show the notification before auto-dismiss
   * @param {string|null} [taskId=null] - Task ID for immediate DOM update
   * @param {Function|null} [onColorSelect=null] - Callback(color) to persist the chosen color
   * @param {{focus?: boolean, returnFocus?: Function|null, returnFocusTo?: HTMLElement|null}} [focusOptions]
   *   focus: move keyboard focus onto the current level (priority toggled with
   *   Enter / Space). The toast sits ~40 tab stops from the task and closes in
   *   8 s, so a keyboard user could not reach the choice it asks for (measured
   *   Nov 2026). Arrows move between levels, Enter / Space picks one, Escape
   *   closes; picking, Escape and Close hand focus back — returnFocus() when
   *   given (taskEvents re-shows the row's buttons first: they hide on
   *   focusout), else returnFocusTo. A mouse toggle leaves focus where it was.
   */
  showPriorityColorPickerNotification(currentColor = COLORS.PRIORITY_DEFAULT, duration = 8000, taskId = null, onColorSelect = null, { focus = false, returnFocus = null, returnFocusTo = null } = {}) {
    // Swatches are LEVELS (High / Medium / Low) in the active theme's colours,
    // from the theme manager — never a theme id read off the DOM — or the shared
    // defaults before the manager is wired. Same source the renderers map
    // through (utils/priorityLevel.js), so picker and list cannot disagree.
    // Selection is by level, so a task coloured under another theme still
    // lights up the matching swatch here.
    const themes = _deps.vocabThemeManager;
    const colorSwatches = (themes?.getPrioritySwatches?.() || DEFAULT_PRIORITY_SWATCHES)
      .map(c => ({ level: c.level, hex: c.hex, label: getLabel(c.labelKey) }));
    // The picker is handed a COLOUR (the swatch the row currently shows); the
    // selected swatch is the one whose level that colour names.
    const currentLevel = themes?.getPriorityLevelForColor?.(currentColor) ?? getLevelForColor(currentColor);
    // Roving tab stop: only the current level (or the first) is in the Tab order.
    const tabStopIndex = Math.max(0, colorSwatches.findIndex(c => c.level === currentLevel));

    const swatchesHTML = colorSwatches.map((c, i) => {
      const isSelected = c.level === currentLevel;
      const dotOpacity = isSelected ? '1' : '0';
      const swatchOutline = isSelected ? '2px solid rgba(255,255,255,0.9)' : '2px solid transparent';
      return `<button class="priority-color-btn"
                       data-color="${c.hex}"
                       data-level="${c.level}"
                       role="radio"
                       aria-checked="${isSelected}"
                       tabindex="${i === tabStopIndex ? 0 : -1}"
                       aria-label="${c.label}"
                       title="${c.label}"
                       style="display:flex;align-items:center;gap:5px;background:none;border:none;cursor:pointer;padding:2px;flex-shrink:0;">
        <span class="priority-radio-dial" style="width:10px;height:10px;border-radius:50%;border:2px solid rgba(255,255,255,0.85);display:flex;align-items:center;justify-content:center;flex-shrink:0;box-sizing:border-box;">
          <span class="priority-radio-dot" style="width:4px;height:4px;border-radius:50%;background:white;display:block;opacity:${dotOpacity};transition:opacity 0.15s;"></span>
        </span>
        <span class="priority-swatch" style="width:20px;height:20px;border-radius:50%;background:${c.hex};display:block;flex-shrink:0;border:1px solid rgba(0,0,0,0.35);outline:${swatchOutline};outline-offset:1px;transition:outline 0.15s;"></span>
        <span class="priority-swatch-label" style="font-size:0.8em;">${c.label}</span>
      </button>`;
    }).join('');

    const html = `
      <div class="priority-color-picker" style="padding:10px 38px 10px 14px;min-width:180px;">
        <div style="margin-bottom:6px;font-size:0.95em;">${getLabel('notify.priorityEnabled')}</div>
        <div style="margin-bottom:6px;font-size:0.82em;opacity:0.85;">${getLabel('notify.priorityColorPicker')}</div>
        <div class="priority-color-options"
             role="radiogroup"
             aria-label="${getLabel('notify.priorityColorPicker')}"
             style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          ${swatchesHTML}
        </div>
        <button class="notification-close"
                style="position:absolute;top:6px;right:6px;background:transparent;border:none;font-size:16px;cursor:pointer;color:#fff;line-height:1;padding:0;"
                aria-label="${getLabel('notify.closeNotification')}">${CLOSE_GLYPH}</button>
      </div>
    `;

    // Dismiss any existing color picker so a second task's picker isn't blocked
    // by the duplicate-ID check (both produce identical HTML → same hash → skipped)
    const notifContainer = document.getElementById(DOM_IDS.NOTIFICATION_CONTAINER);
    if (notifContainer) {
      const existingPicker = notifContainer.querySelector(DOM_SELECTORS.PRIORITY_COLOR_PICKER);
      if (existingPicker) {
        const existingNotif = existingPicker.closest(DOM_SELECTORS.NOTIFICATION);
        if (existingNotif) existingNotif.remove();
      }
    }

    const notification = this.showWithTip(html, 'warning', duration, null, { trusted: true });
    if (!notification) return;

    const radios = [...notification.querySelectorAll(DOM_SELECTORS.PRIORITY_COLOR_BTN)];
    const focusIsInside = () => notification.contains(document.activeElement);
    // Back to the task's priority button — looked up again if the row re-rendered.
    const giveFocusBack = () => {
      if (typeof returnFocus === 'function') { returnFocus(); return; }
      const target = returnFocusTo?.isConnected ? returnFocusTo
        : (taskId ? document.querySelector(DATA_SELECTORS.taskById(taskId))?.querySelector(DOM_SELECTORS.PRIORITY_BTN) : null);
      target?.focus();
    };
    const dismissNow = () => {
      notification.classList.remove(DOM_CLASSES.SHOW);
      setTimeout(() => notification.remove(), UI_TIMEOUTS.NOTIFICATION_FADE);
    };

    // Keyboard: arrows move between levels (one roving tab stop), Escape closes.
    notification._colorPickerKeyHandler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const hadFocus = focusIsInside();
        dismissNow();
        if (hadFocus) giveFocusBack();
        return;
      }
      const at = radios.indexOf(e.target.closest(DOM_SELECTORS.PRIORITY_COLOR_BTN));
      if (at === -1) return;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      const next = step ? (at + step + radios.length) % radios.length
        : e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1 : -1;
      if (next === -1) return;
      e.preventDefault();
      radios.forEach((r, i) => r.setAttribute('tabindex', i === next ? '0' : '-1'));
      radios[next].focus();
    };
    _safeAddEventListener(notification, 'keydown', notification._colorPickerKeyHandler);

    // Close from inside: focus would otherwise fall to <body> with the toast.
    const closeBtn = notification.querySelector(DOM_SELECTORS.NOTIFICATION_CLOSE);
    if (closeBtn) {
      notification._colorPickerCloseHandler = () => {
        if (focusIsInside()) setTimeout(giveFocusBack, 0);
      };
      _safeAddEventListener(closeBtn, 'click', notification._colorPickerCloseHandler);
    }

    if (focus && radios.length) {
      setTimeout(() => radios[tabStopIndex]?.focus(), UI_TIMEOUTS.FOCUS_NEXT_TICK);
    }

    // Attach color-picker interaction
    notification._colorPickerClickHandler = async (e) => {
      const btn = e.target.closest(DOM_SELECTORS.PRIORITY_COLOR_BTN);
      if (!btn) return;
      const hadFocus = focusIsInside();

      const color = btn.dataset.color;

      // Update radio dial and swatch ring for each option
      notification.querySelectorAll(DOM_SELECTORS.PRIORITY_COLOR_BTN).forEach(b => {
        const selected = b === btn;
        const bColor = b.dataset.color;
        // Radio dial inner dot
        const dot = b.querySelector(DOM_SELECTORS.PRIORITY_RADIO_DOT);
        if (dot) dot.style.opacity = selected ? '1' : '0';
        // Swatch selected outline
        const swatch = b.querySelector(DOM_SELECTORS.PRIORITY_SWATCH);
        if (swatch) {
          swatch.style.outline = selected ? '2px solid rgba(255,255,255,0.9)' : '2px solid transparent';
        }
        b.setAttribute('aria-checked', selected.toString());
      });

      // Apply color to the specific task's DOM element immediately (visual-only)
      if (taskId) {
        const taskEl = document.querySelector(DATA_SELECTORS.taskById(taskId));
        if (taskEl) taskEl.style.setProperty('--task-priority-color', color);
      }

      // Delegate persistence to caller — notifications.js has no AppState responsibility here
      if (typeof onColorSelect === 'function') {
        try {
          await onColorSelect(color);
        } catch (err) {
          console.warn('⚠️ onColorSelect callback failed:', err);
        }
      }

      // Chosen from the keyboard: focus goes back to the task now, before the
      // toast fades (focus left inside a removed toast falls to <body>).
      if (hadFocus) giveFocusBack();

      // Auto-dismiss shortly after color selection
      // If hovering, wait for mouseleave first, then dismiss after short delay
      const dismissAfterDelay = () => {
        setTimeout(dismissNow, 1500);
      };
      if (notification.matches(':hover')) {
        notification.addEventListener('mouseleave', dismissAfterDelay, { once: true });
      } else {
        dismissAfterDelay();
      }
    };
    _safeAddEventListener(notification, 'click', notification._colorPickerClickHandler);
  }

  /**
   * ✨ Show confirmation message after applying changes
   */
  showApplyConfirmation(targetElement) {
    const tempConfirm = document.createElement("span");
    tempConfirm.textContent = "✨ " + getLabel('notify.applied');
    tempConfirm.style.color = "var(--color-white)";
    tempConfirm.style.fontWeight = "bold";
    tempConfirm.style.marginLeft = "8px";
    tempConfirm.style.opacity = "0";
    const reducedMotion = this.deps.GlobalUtils?.prefersReducedMotion?.() ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fadeDuration = reducedMotion ? '0ms' : '0.3s';
    tempConfirm.style.transition = `opacity ${fadeDuration} ease`;
    
    if (targetElement) {
      targetElement.appendChild(tempConfirm);
      
      setTimeout(() => {
        tempConfirm.style.opacity = "1";
      }, 100);
      
      setTimeout(() => {
        tempConfirm.style.opacity = "0";
        setTimeout(() => {
          if (tempConfirm.parentNode) {
            tempConfirm.parentNode.removeChild(tempConfirm);
          }
        }, 300);
      }, 2000);
    }
  }

  /**
   * ❓ Show confirmation modal
   *
   * ⚠️ SECURITY: title and message are HTML-escaped by default to prevent XSS.
   * Set trustedHTML: true ONLY if you're passing pre-escaped content.
   *
   * Optional `checkbox: { label, checked = false }` adds one labelled checkbox
   * between the message and the buttons (an opt-in such as "skip the backup").
   * The callback then receives `{ checked }` as its second argument; callbacks
   * that take one argument are unaffected.
   *
   * For more than one, `checkboxes: [{ id, label, checked = false }]` draws
   * them as a group, in order; the second argument is then
   * `{ checked, checks }`, where `checks` maps each id to its state and
   * `checked` is the first one's (Factory Reset's Lite row, Dec 2026).
   *
   * `icon` names an ICONS entry shown before the title (see dialogTitleIcon).
   */
  showConfirmationModal({
    title = getLabel('notify.confirmAction'),
    message = getLabel('notify.areYouSure'),
    confirmText = getLabel('button.yes'),
    cancelText = getLabel('button.cancel'),
    callback = () => {},
    trustedHTML = false,  // Set to true to skip escaping (DANGEROUS - only for pre-escaped content)
    destructive = false,  // Set to true for delete/remove actions (red confirm button)
    checkbox = null,      // { label: string, checked?: boolean } — optional opt-in row
    checkboxes = null,    // [{ id: string, label: string, checked?: boolean }] — several rows
    icon = null           // ICONS name shown before the title
  }) {
    // ✅ XSS PROTECTION: Escape all user-facing strings by default
    const escape = getEscapeHtml(this.deps);
    const safeTitle = trustedHTML ? title : escape(title);
    const safeMessage = trustedHTML ? message : escape(message);
    const safeConfirmText = trustedHTML ? confirmText : escape(confirmText);
    const safeCancelText = trustedHTML ? cancelText : escape(cancelText);
    const isRow = (row) => !!(row && typeof row.label === 'string' && row.label);
    const rows = Array.isArray(checkboxes) ? checkboxes.filter(isRow) : (isRow(checkbox) ? [checkbox] : []);
    const grouped = Array.isArray(checkboxes);
    const hasCheckbox = rows.length > 0;
    // Always escaped: the label (and id) is app text, never pre-escaped HTML.
    const rowHTML = (row) => `<label class="mini-modal-checkbox"><input type="checkbox" class="mini-modal-checkbox-input"${grouped ? ` data-checkbox-id="${escape(row.id || '')}"` : ''}${row.checked ? ' checked' : ''}><span>${escape(row.label)}</span></label>`;
    let checkboxHTML = '';
    if (hasCheckbox) {
      checkboxHTML = grouped
        ? `<div class="mini-modal-checkboxes">${rows.map(rowHTML).join('')}</div>`
        : rowHTML(rows[0]);
    }

    const overlay = document.createElement("dialog");
    overlay.className = "mini-modal-dialog";

    const modal = document.createElement("div");
    modal.className = "mini-modal-box has-corner-logo";
    modal.setAttribute("tabindex", "-1");

    modal.innerHTML = `
      <div class="mini-modal-header">${dialogTitleIcon(icon)}${safeTitle}</div>
      <div class="mini-modal-body">${safeMessage}</div>
      ${checkboxHTML}
      <div class="mini-modal-buttons">
        <button class="btn btn-secondary btn-cancel">${safeCancelText}</button>
        <button class="btn ${destructive ? 'btn-danger btn-destructive' : 'btn-primary'} btn-confirm">${safeConfirmText}</button>
      </div>
    `;

    overlay.appendChild(modal);
    nameMiniModal(overlay, modal);
    document.body.appendChild(overlay);
    overlay.showModal();

    const confirmBtn = modal.querySelector(DOM_SELECTORS.BTN_CONFIRM);
    const cancelBtn = modal.querySelector(DOM_SELECTORS.BTN_CANCEL);
    const checkboxEls = hasCheckbox ? [...modal.querySelectorAll(DOM_SELECTORS.MINI_MODAL_CHECKBOX_INPUT)] : [];
    const readChecks = () => {
      const detail = { checked: !!checkboxEls[0]?.checked };
      if (grouped) {
        detail.checks = {};
        checkboxEls.forEach(el => { detail.checks[el.dataset.checkboxId] = el.checked; });
      }
      return detail;
    };

    const { settle, disposers } = createModalSettler(overlay, callback, hasCheckbox ? readChecks : null);

    const focusTimer = setTimeout(() => cancelBtn.focus({ focusVisible: false }), UI_TIMEOUTS.FOCUS_NEXT_TICK);
    disposers.push(() => clearTimeout(focusTimer));

    // For non-destructive modals, Enter anywhere confirms (armed after a delay
    // to avoid catching the same keypress that opened the modal). For
    // destructive modals, skip this — user must explicitly Tab to Confirm and
    // press Enter.
    if (!destructive) {
      const handleKeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          settle(true);
        }
      };
      const keydownTimer = setTimeout(() => {
        _safeAddEventListener(document, "keydown", handleKeydown);
      }, UI_TIMEOUTS.MODAL_ENTER_ARM_DELAY);
      disposers.push(() => {
        clearTimeout(keydownTimer);
        document.removeEventListener("keydown", handleKeydown);
      });
    }

    overlay.addEventListener('cancel', (e) => {
      e.preventDefault();
      settle(false);
    });

    confirmBtn.onclick = () => settle(true);
    cancelBtn.onclick = () => settle(false);
  }

  /**
   * 🔀 Show choice modal with multiple options
   *
   * Presents a modal with N choice buttons and a cancel button.
   * Used when the user needs to pick between distinct actions (not just confirm/cancel).
   *
   * @param {Object} options
   * @param {string} options.title - Modal title
   * @param {string} options.message - Modal body text
   * @param {Array<{text: string, value: string, description?: string}>} options.choices - Choice buttons
   * @param {string} [options.cancelText] - Cancel button text
   * @param {Function} options.callback - Called with choice value string, or null if cancelled
   * @param {boolean} [options.trustedHTML=false] - Skip HTML escaping (DANGEROUS)
   * @param {string} [options.icon] - ICONS name shown before the title
   */
  showChoiceModal({
    title = '',
    message = '',
    choices = [],
    cancelText = getLabel('button.cancel'),
    callback = () => {},
    trustedHTML = false,
    icon = null
  }) {
    const escape = getEscapeHtml(this.deps);
    const safeTitle = trustedHTML ? title : escape(title);
    const safeMessage = trustedHTML ? message : escape(message);
    const safeCancelText = trustedHTML ? cancelText : escape(cancelText);

    const overlay = document.createElement("dialog");
    overlay.className = "mini-modal-dialog";

    const modal = document.createElement("div");
    modal.className = "mini-modal-box has-corner-logo";
    modal.setAttribute("tabindex", "-1");

    // Build choice buttons HTML
    const choicesHTML = choices.map((choice, i) => {
      const safeText = trustedHTML ? choice.text : escape(choice.text);
      const safeDesc = choice.description ? (trustedHTML ? choice.description : escape(choice.description)) : '';
      return `<button class="btn-choice" data-choice-index="${i}" data-choice-value="${escape(choice.value)}">
        <span class="choice-label">${safeText}</span>
        ${safeDesc ? `<span class="choice-description">${safeDesc}</span>` : ''}
      </button>`;
    }).join('');

    modal.innerHTML = `
      <div class="mini-modal-header">${dialogTitleIcon(icon)}${safeTitle}</div>
      <div class="mini-modal-body">${safeMessage}</div>
      <div class="mini-modal-choices">${choicesHTML}</div>
      <div class="mini-modal-buttons">
        <button class="btn btn-secondary btn-cancel">${safeCancelText}</button>
      </div>
    `;

    overlay.appendChild(modal);
    nameMiniModal(overlay, modal);
    document.body.appendChild(overlay);
    overlay.showModal();

    const cancelBtn = modal.querySelector(DOM_SELECTORS.BTN_CANCEL);
    const choiceBtns = modal.querySelectorAll(DOM_SELECTORS.BTN_CHOICE);

    const { settle, disposers } = createModalSettler(overlay, callback);

    // Focus first choice button
    if (choiceBtns.length > 0) {
      const focusTimer = setTimeout(() => choiceBtns[0].focus({ focusVisible: false }), UI_TIMEOUTS.FOCUS_NEXT_TICK);
      disposers.push(() => clearTimeout(focusTimer));
    }

    // Handle Escape / dialog cancel
    overlay.addEventListener('cancel', (e) => {
      e.preventDefault();
      settle(null);
    });

    // Backdrop click-to-close (clicking outside the modal box)
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        settle(null);
      }
    });

    // Wire choice buttons
    choiceBtns.forEach(btn => {
      btn.onclick = () => settle(btn.dataset.choiceValue);
    });

    cancelBtn.onclick = () => settle(null);
  }

  /**
   * 📝 Show prompt modal
   *
   * ⚠️ SECURITY: All text parameters are HTML-escaped by default to prevent XSS.
   * Set trustedHTML: true ONLY if you're passing pre-escaped content.
   */
  showPromptModal({
    title = getLabel('notify.enterValue'),
    message = "",
    placeholder = "",
    defaultValue = "",
    confirmText = getLabel('button.ok'),
    cancelText = getLabel('button.cancel'),
    required = false,
    callback = () => {},
    trustedHTML = false,  // Set to true to skip escaping (DANGEROUS - only for pre-escaped content)
    icon = null           // ICONS name shown before the title
  }) {
    // ✅ XSS PROTECTION: Escape all user-facing strings by default
    const escape = getEscapeHtml(this.deps);
    const safeTitle = trustedHTML ? title : escape(title);
    const safeMessage = trustedHTML ? message : escape(message);
    const safePlaceholder = trustedHTML ? placeholder : escape(placeholder);
    const safeDefaultValue = trustedHTML ? defaultValue : escape(defaultValue);
    const safeConfirmText = trustedHTML ? confirmText : escape(confirmText);
    const safeCancelText = trustedHTML ? cancelText : escape(cancelText);

    const overlay = document.createElement("dialog");
    overlay.className = "miniCycle-prompt-dialog";
    overlay.setAttribute("aria-labelledby", DOM_IDS.PROMPT_TITLE);

    overlay.innerHTML = `
      <div class="miniCycle-prompt-box has-corner-logo">
        <h2 id="${DOM_IDS.PROMPT_TITLE}" class="miniCycle-prompt-title">${dialogTitleIcon(icon)}${safeTitle}</h2>
        <p class="miniCycle-prompt-message">${safeMessage}</p>
        <input type="text" id="miniCycle-prompt-input" name="miniCycle-prompt-input" class="miniCycle-prompt-input" aria-labelledby="${DOM_IDS.PROMPT_TITLE}" placeholder="${safePlaceholder}" value="${safeDefaultValue}" />
        <div class="miniCycle-prompt-buttons">
          <button type="button" class="btn btn-secondary miniCycle-btn-cancel">${safeCancelText}</button>
          <button type="button" class="btn btn-primary miniCycle-btn-confirm">${safeConfirmText}</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    overlay.showModal();

    const input = overlay.querySelector(DOM_SELECTORS.MINI_CYCLE_PROMPT_INPUT);
    const cancelBtn = overlay.querySelector(DOM_SELECTORS.MINI_CYCLE_BTN_CANCEL);
    const confirmBtn = overlay.querySelector(DOM_SELECTORS.MINI_CYCLE_BTN_CONFIRM);

    const { settle, disposers } = createModalSettler(overlay, callback);

    const focusTimer = setTimeout(() => input.focus({ focusVisible: false }), UI_TIMEOUTS.FOCUS_DELAY_SHORT);
    disposers.push(() => clearTimeout(focusTimer));

    // Validation gate before settling — a required-but-empty value keeps the
    // modal open (deliberately does NOT settle, so the user can try again).
    const submit = () => {
      const value = input.value.trim();
      if (required && !value) {
        input.classList.add(DOM_CLASSES.MINICYCLE_INPUT_ERROR);
        input.focus();
        return;
      }
      settle(value);
    };

    cancelBtn._clickHandler = () => settle(null);
    _safeAddEventListener(cancelBtn, "click", cancelBtn._clickHandler);

    confirmBtn._clickHandler = submit;
    _safeAddEventListener(confirmBtn, "click", confirmBtn._clickHandler);

    overlay.addEventListener('cancel', (e) => {
      e.preventDefault();
      settle(null);
    });

    // Backdrop click-to-close (clicking outside the prompt box)
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        settle(null);
      }
    });

    overlay._keydownHandler = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    };
    _safeAddEventListener(input, "keydown", overlay._keydownHandler);
  }
}

// Phase 2 Step 3 - Clean exports (no window.* pollution)
// RE-EXPORT SEAM (Aug 2026 split): EducationalTipManager now lives in
// ./educationalTips.js. This line is what keeps the test harness's
// `window.EducationalTipManager = mod.EducationalTipManager` and every existing
// importer working through the facade. Drop it and nothing throws here — the
// importer just gets undefined, which is how the v2.347 statsPanel split broke
// three-panel swipe for 40 versions. notifications.tests.js guards it.
export { EducationalTipManager };
