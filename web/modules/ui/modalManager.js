/**
 * miniCycle Modal Manager (DI-Pure)
 *
 * Centralized modal management and coordination.
 * Handles all modal dialogs in the application.
 *
 * Uses native <dialog> API (.showModal()/.close()) for modals that have been
 * converted to <dialog> elements, with legacy fallbacks for non-dialog elements.
 * Focus trapping and ESC handling are provided natively by the <dialog> element.
 *
 * Features:
 * - Global modal close functionality
 * - Click-outside-to-close behavior (via backdrop click on <dialog>)
 * - Individual modal setup (feedback, about, settings, reminders)
 * - Modal state tracking
 * - Prompt and confirmation modal APIs
 *
 * @module ui/modalManager
 * @see {@link file://docs/architecture/ARCHITECTURE_OVERVIEW.md} - Architecture
 */

/**
 * @typedef {import('../core/types.js').MiniCycleState} MiniCycleState
 */

/**
 * @typedef {Object} PromptModalConfig
 * @property {string} [title=''] - Modal title
 * @property {string} message - Prompt message
 * @property {string} [placeholder=''] - Input placeholder
 * @property {string} [defaultValue=''] - Default input value
 * @property {string} [confirmText='OK'] - Confirm button text
 * @property {string} [cancelText='Cancel'] - Cancel button text
 * @property {boolean} [required=false] - Whether input is required
 * @property {Function} callback - Called with input value or null if cancelled
 */

/**
 * @typedef {Object} ConfirmationModalConfig
 * @property {string} [title=''] - Modal title
 * @property {string} message - Confirmation message
 * @property {string} [confirmText='Confirm'] - Confirm button text
 * @property {string} [cancelText='Cancel'] - Cancel button text
 * @property {Function} callback - Called with boolean (true if confirmed)
 */

import { createDIModule, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_SELECTORS, DOM_CLASSES, UI_TIMEOUTS, LIMITS, KEYBOARD_SHORTCUTS, shortcutKeyName } from '../core/constants.js';
import { USER_MANUAL_SHORTCUTS_HASH, linkToUserManual } from '../utils/userManualLink.js';
import { MODAL_NAMES, MODAL_DEFS } from './modalRegistry.js';
import { getLabel } from '../labels/labelResolver.js';
import { setIconText } from '../utils/icons.js';

// Import for local use within this module
import { hasActiveNotifications, isClickOnNotification, restoreFocusAfterClose } from './modalUtils.js';

// Re-export so existing DI consumers that reference modalManager exports still work.
export { hasActiveNotifications, isClickOnNotification };

import { animateDialogClose } from '../utils/dialogClose.js';
import { isApplePlatform } from '../utils/keyboardNav.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('ModalManager', {
    showNotification: optional(null),
    hideMainMenu: optional(null),
    sanitizeInput: optional(null),
    safeAddEventListener: optional(null),
    waitForCore: optional(() => Promise.resolve(false)),
    AppMeta: optional(null),
    getModal: optional(null),
    AppState: optional(null)   // the Keyboard Shortcuts list shows the single keys only when they are on
});

// Late-binding deps via Proxy
/** @type {{showNotification: Function|null, hideMainMenu: Function|null, sanitizeInput: Function|null, safeAddEventListener: Function|null, waitForCore: Function, AppMeta: Object|null}} */
const _deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Set dependencies for ModalManager
 * Call this after dependencies are available
 * @returns {void}
 */
export function setModalManagerDependencies(deps) {
    di.setDependencies(deps);
}

function replaceStoredEventListener(element, event, key, handler, options) {
    if (!element) return;

    if (typeof element[key] === 'function') {
        element.removeEventListener(event, element[key], options);
    }

    element[key] = handler;
    element.addEventListener(event, handler, options);
}

/**
 * A short fingerprint of a feedback submission (rating + message + email),
 * compared with the last one sent so the same feedback is not sent twice.
 * Not the text itself — only this is kept, in userProgress.lastFeedback.
 * @param {string} rating
 * @param {string} message
 * @param {string} email
 * @returns {string}
 */
export function feedbackSignature(rating, message, email) {
    const text = `${String(rating).trim()}|${String(message).trim().replace(/\s+/g, ' ')}|${String(email).trim().toLowerCase()}`;
    let hash = 5381;
    for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
    return (hash >>> 0).toString(36);
}

/**
 * Coordinates modal lifecycle including open/close, focus trapping,
 * backdrop clicks, escape key handling, and cleanup of event listeners.
 */
export class ModalManager {
    constructor(dependencies = {}) {
        // Resolve deps from diBase, with constructor overrides
        const resolvedDeps = di.resolve(dependencies);

        // Instance version - uses injected AppMeta (no hardcoded fallback)
        this.version = resolvedDeps.AppMeta?.version;
        this.initialized = false;

        // Store resolved dependencies
        this.deps = {
            showNotification: resolvedDeps.showNotification || this.fallbackNotification.bind(this),
            hideMainMenu: resolvedDeps.hideMainMenu,
            sanitizeInput: resolvedDeps.sanitizeInput,
            safeAddEventListener: resolvedDeps.safeAddEventListener,
            waitForCore: resolvedDeps.waitForCore || (() => Promise.resolve(false)),
            // The feedback limits read and write userProgress.lastFeedback.
            AppState: resolvedDeps.AppState
        };
    }

    /**
     * Fallback notification (console only)
     */
    fallbackNotification(message, type = 'info', duration = 3000) {
    }

    async init() {
        await this.deps.waitForCore();

        this.setupEventListeners();

        this.initialized = true;
    }

    /**
     * Set up all modal event listeners
     */
    setupEventListeners() {
        // ✅ FIX: Idempotency guard to prevent duplicate listeners
        if (this._eventListenersInitialized) {
            return;
        }
        this._eventListenersInitialized = true;

        this.setupFeedbackModal();
        this.setupAboutModal();
        this.setupShortcutsModal();
        this.setupSettingsModalClickOutside();
        this.setupRemindersModalHandlers();
        this.setupGlobalKeyHandlers();

    }

    /**
     * Close all modals and overlays in the app
     */
    closeAllModals() {
        // Close all registry-managed modals
        for (const name of MODAL_NAMES) {
            const def = MODAL_DEFS[name];
            // Skip persistent UI elements (e.g., help window) — not closeable via close-all
            if (def.persistent) continue;

            const modal = _deps.getModal(name);
            if (!modal) continue;

            // A registered element nested INSIDE a <dialog> closes with that
            // dialog, which is registered too. The recurring panel is such an
            // element: a <div> in its overlay dialog. The legacy fallback below
            // set display:none on it, and nothing ever cleared that, so the next
            // open showed the dialog's blurred backdrop with no panel — after an
            // in-place factory reset or restore (reloadWithLoader), or ESC while
            // the help window was showing (Oct 2026).
            if (typeof modal.showModal !== 'function' && modal.parentElement?.closest('dialog')) continue;

            // Native <dialog> elements use animated close (focus restore is the browser's)
            if (typeof modal.showModal === 'function') {
                if (modal.open) {
                    animateDialogClose(modal);
                    // No explicit focus restore here, deliberately. The BROWSER
                    // returns focus to the previously-focused element when a modal
                    // <dialog> closes (HTML spec), and every registry modal is
                    // opened with showModal(). An explicit call at this point could
                    // not work anyway: animateDialogClose() is async (it waits for
                    // the closing animation), so the dialog is still open and the
                    // rest of the document is inert — a focus() here is silently
                    // ignored (verified in-browser, Aug 2026; a `_previousFocus`
                    // call lived here until then, doing nothing). If a modal is
                    // ever opened NON-modally with show(), the native restore does
                    // not apply and that modal needs its own restore on close.
                    // Covered by: "closeAllModals returns focus to the opener".
                    //
                    // Drop the stored opener: a modal can outlive the element that
                    // opened it (deleting a routine from the switcher removes its
                    // own trigger), and holding the reference pins a detached node.
                    modal._previousFocus = null;
                }
            } else {
                // Non-dialog elements: use legacy close methods
                if (def.closeMethod === 'removeVisible') modal.classList.remove(DOM_CLASSES.VISIBLE);
                else if (def.closeMethod === 'addHidden') modal.classList.add(DOM_CLASSES.HIDDEN);
                else modal.style.display = 'none';
            }
        }

        // Close ephemeral dialog overlays (not in registry — created/destroyed per use)
        document.querySelectorAll('dialog.mini-modal-dialog[open]').forEach(el => el.close());
        document.querySelectorAll('dialog.miniCycle-prompt-dialog[open]').forEach(el => el.close());
        document.querySelectorAll(DOM_SELECTORS.ONBOARDING_MODAL).forEach(el => el.style.display = 'none');

        // Close task options
        document.querySelectorAll(DOM_SELECTORS.TASK_OPTIONS).forEach(action => {
            action.classList.add(DOM_CLASSES.TASK_OPTIONS_FORCE_HIDDEN);
        });

        // Reset task states
        document.querySelectorAll(DOM_SELECTORS.TASK).forEach(task => {
            task.classList.remove(DOM_CLASSES.LONG_PRESSED, DOM_CLASSES.DRAGGABLE, DOM_CLASSES.DRAGGING, DOM_CLASSES.SELECTED);
        });

        // Clear any active selections in recurring panels
        document.querySelectorAll(DOM_SELECTORS.RECURRING_TASK_ITEM_SELECTED).forEach(item => {
            item.classList.remove(DOM_CLASSES.SELECTED);
        });

        // Hide recurring settings panel if open
        const recurringSettingsPanel = document.getElementById(DOM_IDS.RECURRING_SETTINGS_PANEL);
        if (recurringSettingsPanel) {
            recurringSettingsPanel.classList.add(DOM_CLASSES.HIDDEN);
        }
    }

    /**
     * Set up feedback modal
     */
    setupFeedbackModal() {
        const feedbackModal = _deps.getModal('feedback');
        const openFeedbackBtn = document.getElementById(DOM_IDS.OPEN_FEEDBACK_MODAL);
        const closeFeedbackBtn = document.querySelector(DOM_SELECTORS.CLOSE_FEEDBACK_MODAL);
        const feedbackForm = document.getElementById(DOM_IDS.FEEDBACK_FORM);
        const feedbackText = document.getElementById(DOM_IDS.FEEDBACK_TEXT);
        const submitButton = document.getElementById(DOM_IDS.SUBMIT_FEEDBACK);
        const thankYouMessage = document.getElementById(DOM_IDS.THANK_YOU_MESSAGE);

        if (!feedbackModal || !openFeedbackBtn || !closeFeedbackBtn) {
            console.warn('⚠️ Feedback modal elements not found');
            return;
        }

        // Populate labels from label system (replacing hardcoded HTML strings)
        const titleEl = feedbackModal.querySelector(`#${DOM_IDS.FEEDBACK_MODAL_TITLE}`);
        const descEl = feedbackModal.querySelector(`#${DOM_IDS.FEEDBACK_MODAL_TITLE} + p`);
        const textareaLabel = feedbackModal.querySelector('label[for="feedback-text"]');
        const emailLabel = feedbackModal.querySelector('label[for="feedback-email"]');
        const emailInput = document.getElementById(DOM_IDS.FEEDBACK_EMAIL);

        setIconText(titleEl, 'comment', getLabel('feedback.title'));
        if (descEl) descEl.textContent = getLabel('feedback.description');
        if (closeFeedbackBtn) closeFeedbackBtn.setAttribute('aria-label', getLabel('feedback.closeAria'));
        if (feedbackText) feedbackText.placeholder = getLabel('feedback.placeholder');
        if (textareaLabel) textareaLabel.textContent = getLabel('feedback.feedbackLabel');
        if (emailLabel) emailLabel.textContent = getLabel('feedback.emailLabel');
        if (emailInput) emailInput.placeholder = getLabel('feedback.email');
        if (submitButton) submitButton.textContent = getLabel('feedback.submit');
        if (thankYouMessage) {
            const icon = document.createElement('span');
            icon.setAttribute('aria-hidden', 'true');
            icon.textContent = '\u2705';
            thankYouMessage.replaceChildren(icon, ' ' + getLabel('feedback.thanks'));
        }

        // Use safeAddEventListener to prevent duplicate listeners
        const safeAdd = _deps.safeAddEventListener;

        // Open Modal
        openFeedbackBtn._clickHandler = () => {
            feedbackModal._previousFocus = document.activeElement;
            if (!feedbackModal.open) feedbackModal.showModal();
            if (this.deps.hideMainMenu) {
                this.deps.hideMainMenu();
            }
            if (thankYouMessage) {
                thankYouMessage.style.display = "none";
            }
        };
        safeAdd(openFeedbackBtn, "click", openFeedbackBtn._clickHandler);

        // Close Modal
        closeFeedbackBtn._clickHandler = () => {
            feedbackModal.close();
            restoreFocusAfterClose(feedbackModal);
        };
        safeAdd(closeFeedbackBtn, "click", closeFeedbackBtn._clickHandler);

        // Close Modal on Outside Click (backdrop click fires on the dialog element)
        feedbackModal._outsideClickHandler = (event) => {
            if (event.target === feedbackModal && !isClickOnNotification(event)) {
                feedbackModal.close();
                restoreFocusAfterClose(feedbackModal);
            }
        };
        safeAdd(feedbackModal, "click", feedbackModal._outsideClickHandler);

        // Restore focus when dialog closes (including native ESC)
        safeAdd(feedbackModal, "close", () => {
            restoreFocusAfterClose(feedbackModal);
        });

        // Handle Form Submission via AJAX (Prevent Page Refresh)
        if (feedbackForm) {
            feedbackForm._submitHandler = (event) => {
                event.preventDefault(); // Prevent default form submission

                // Manual validation (novalidate on form prevents browser flicker).
                // A star rating (hidden input filled by uxRatings.js) makes the
                // message optional — star-only submissions are allowed.
                const hasRating = !!document.getElementById(DOM_IDS.FEEDBACK_RATING_VALUE)?.value;
                if (feedbackText && feedbackText.value.trim().length < 10 && !hasRating) {
                    this.deps.showNotification(getLabel('feedback.minLengthOrRate'), "warning", UI_TIMEOUTS.NOTIFICATION_LONG);
                    feedbackText.focus();
                    return;
                }

                // Optional email, but an entered one must be an address. The
                // form is novalidate, so the browser's own type="email" check
                // never ran ("test123@" was accepted) — ask the input directly.
                if (emailInput?.value.trim() && !emailInput.checkValidity()) {
                    emailInput.setAttribute('aria-invalid', 'true');
                    this.deps.showNotification(getLabel('feedback.emailInvalid'), "warning", UI_TIMEOUTS.NOTIFICATION_LONG);
                    emailInput.focus();
                    return;
                }
                emailInput?.removeAttribute('aria-invalid');

                // Limits (Nov 2026 QA report): the same feedback again is not
                // re-sent, and a second submission right after the last waits.
                // Only a timestamp and a fingerprint are kept, never the text.
                const signature = feedbackSignature(
                    document.getElementById(DOM_IDS.FEEDBACK_RATING_VALUE)?.value || '',
                    feedbackText?.value || '',
                    emailInput?.value || '');
                const last = this.deps.AppState?.get?.()?.userProgress?.lastFeedback;
                const sinceLast = last?.at ? Date.now() - last.at : Infinity;
                if (last?.signature === signature && sinceLast < LIMITS.FEEDBACK_DUPLICATE_WINDOW_MS) {
                    this.deps.showNotification(getLabel('feedback.alreadySent'), "info", UI_TIMEOUTS.NOTIFICATION_LONG);
                    return;
                }
                if (sinceLast < LIMITS.FEEDBACK_COOLDOWN_MS) {
                    this.deps.showNotification(getLabel('feedback.tooSoon'), "warning", UI_TIMEOUTS.NOTIFICATION_LONG);
                    return;
                }

                // Disable button while sending
                if (submitButton) {
                    submitButton.disabled = true;
                    submitButton.textContent = getLabel('feedback.sending');
                }

                // Prepare Form Data
                const formData = new FormData(feedbackForm);

                // Send request to Web3Forms API
                fetch("https://api.web3forms.com/submit", {
                    method: "POST",
                    body: formData,
                })
                .then(response => response.json())
                .then(data => {
                    if (data.success) {
                        this.deps.AppState?.update?.((state) => {
                            if (!state.userProgress) state.userProgress = {};
                            state.userProgress.lastFeedback = { at: Date.now(), signature };
                        }, true);

                        // Show Thank You Message
                        if (thankYouMessage) {
                            thankYouMessage.style.display = "block";
                        }

                        // Clear Textarea
                        if (feedbackText) {
                            feedbackText.value = "";
                        }

                        // Hide Form After Submission
                        setTimeout(() => {
                            if (thankYouMessage) {
                                thankYouMessage.style.display = "none";
                            }
                            feedbackModal.close();
                            restoreFocusAfterClose(feedbackModal);
                        }, 2000);
                    } else {
                        this.deps.showNotification(getLabel('feedback.errorSend'), "error");
                    }
                })
                .catch(error => {
                    this.deps.showNotification(getLabel('feedback.errorNetwork'), "error");
                })
                .finally(() => {
                    if (submitButton) {
                        submitButton.disabled = false;
                        submitButton.textContent = getLabel('feedback.submit');
                    }
                });
            };
            safeAdd(feedbackForm, "submit", feedbackForm._submitHandler);
        }

        // Setup footer feedback button
        this.setupFeedbackFooterButton();
    }

    /**
     * Set up footer feedback button
     */
    setupFeedbackFooterButton() {
        const openFeedbackFooter = document.getElementById(DOM_IDS.OPEN_FEEDBACK_MODAL_FOOTER);
        const feedbackModal = _deps.getModal('feedback');
        const thankYouMessage = document.getElementById(DOM_IDS.THANK_YOU_MESSAGE);

        if (openFeedbackFooter && feedbackModal) {
            const safeAdd = _deps.safeAddEventListener;
            openFeedbackFooter._clickHandler = () => {
                feedbackModal._previousFocus = document.activeElement;
                if (!feedbackModal.open) feedbackModal.showModal();
                if (thankYouMessage) {
                    thankYouMessage.style.display = "none";
                }
            };
            safeAdd(openFeedbackFooter, "click", openFeedbackFooter._clickHandler);
        }
    }

    /**
     * Set up about modal
     */
    setupAboutModal() {
        const aboutModal = _deps.getModal('about');
        const openAboutBtn = document.getElementById(DOM_IDS.OPEN_ABOUT_MODAL);

        if (!aboutModal || !openAboutBtn) {
            console.warn('⚠️ About modal elements not found');
            return;
        }

        const safeAdd = _deps.safeAddEventListener;
        const closeAboutBtn = document.getElementById(DOM_IDS.CLOSE_ABOUT_BTN);

        // Open Modal
        openAboutBtn._clickHandler = () => {
            aboutModal._previousFocus = document.activeElement;

            // Show the ACTUAL running build (the HTML's baked meta app-version),
            // NOT globalThis.APP_VERSION. version.js is served network-first on a
            // version mismatch, so APP_VERSION can read NEWER than the stale HTML
            // actually rendered. The meta tag is the honest "what am I running".
            const aboutSpan = document.getElementById(DOM_IDS.ABOUT_VERSION);
            if (aboutSpan) {
                const metaEl = document.querySelector('meta[name="app-version"]');
                const buildVersion = (typeof globalThis.getBuildVersion === 'function')
                    ? globalThis.getBuildVersion()
                    : ((metaEl && metaEl.getAttribute('content')) || globalThis.APP_VERSION);
                aboutSpan.textContent = buildVersion
                    ? getLabel('about.version', { vars: { version: buildVersion } })
                    : getLabel('about.versionUnknown');
            }

            // Re-query SW for latest cache version. With no worker to answer,
            // the line shows the label's placeholder.
            const swSpan = document.getElementById(DOM_IDS.ABOUT_SW_VERSION);
            const showCache = (text) => { if (swSpan) swSpan.textContent = text; };
            if (!('serviceWorker' in navigator)) showCache(getLabel('about.noValue'));
            else {
                navigator.serviceWorker.getRegistration().then(reg => {
                    if (!reg?.active) { showCache(getLabel('about.noValue')); return; }
                    const ch = new globalThis.MessageChannel();
                    ch.port1.onmessage = (evt) => {
                        if (evt.data) showCache(evt.data.version || getLabel('about.versionUnknown'));
                    };
                    try { reg.active.postMessage({ type: 'GET_VERSION' }, [ch.port2]); } catch (_e) { /* SW comm error */ }
                }).catch(() => {});
            }

            if (!aboutModal.open) aboutModal.showModal();
        };
        safeAdd(openAboutBtn, "click", openAboutBtn._clickHandler);

        // Close Modal
        if (closeAboutBtn) {
            closeAboutBtn._clickHandler = () => {
                aboutModal.close();
                restoreFocusAfterClose(aboutModal);
            };
            safeAdd(closeAboutBtn, "click", closeAboutBtn._clickHandler);
            // Keyboard activation for role="button" span (Enter/Space)
            closeAboutBtn._keydownHandler = (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    closeAboutBtn.click();
                }
            };
            safeAdd(closeAboutBtn, "keydown", closeAboutBtn._keydownHandler);
        }

        // Close Modal on Outside Click (backdrop click fires on the dialog element)
        aboutModal._outsideClickHandler = (event) => {
            if (event.target === aboutModal && !isClickOnNotification(event)) {
                aboutModal.close();
                restoreFocusAfterClose(aboutModal);
            }
        };
        safeAdd(aboutModal, "click", aboutModal._outsideClickHandler);

        // Restore focus when dialog closes (including native ESC)
        safeAdd(aboutModal, "close", () => {
            restoreFocusAfterClose(aboutModal);
        });
    }

    /**
     * Keyboard Shortcuts dialog (main menu → Help & Support; Focus View's ⋯
     * menu clicks the same button). Same open/close/backdrop pattern as the
     * About dialog above. The rows are rebuilt on every open from
     * KEYBOARD_SHORTCUTS and labels, so the list cannot drift from the keys
     * uiBoot and dragDropManager actually handle, and the modifier names match
     * the platform (Option and ⌘ on Apple devices).
     */
    setupShortcutsModal() {
        const modal = _deps.getModal('shortcuts');
        const openBtn = document.getElementById(DOM_IDS.OPEN_SHORTCUTS_MODAL);
        if (!modal || !openBtn) {
            console.warn('⚠️ Keyboard shortcuts modal elements not found');
            return;
        }

        const safeAdd = _deps.safeAddEventListener;
        const closeBtn = document.getElementById(DOM_IDS.CLOSE_SHORTCUTS_BTN);

        const label = openBtn.querySelector(`.${DOM_CLASSES.MENU_ITEM_LABEL}`);
        if (label) label.textContent = getLabel('shortcuts.menuItem');
        openBtn.title = getLabel('shortcuts.menuItemTitle');
        const title = document.getElementById(DOM_IDS.SHORTCUTS_MODAL_TITLE);
        setIconText(title, 'keyboard', getLabel('shortcuts.title'));
        closeBtn?.setAttribute('aria-label', getLabel('shortcuts.closeAria'));

        openBtn._clickHandler = () => {
            modal._previousFocus = document.activeElement;
            this.renderShortcutsList(document.getElementById(DOM_IDS.SHORTCUTS_LIST));
            if (!modal.open) modal.showModal();
        };
        safeAdd(openBtn, "click", openBtn._clickHandler);

        if (closeBtn) {
            closeBtn._clickHandler = () => {
                modal.close();
                restoreFocusAfterClose(modal);
            };
            safeAdd(closeBtn, "click", closeBtn._clickHandler);
        }

        modal._outsideClickHandler = (event) => {
            if (event.target === modal && !isClickOnNotification(event)) {
                modal.close();
                restoreFocusAfterClose(modal);
            }
        };
        safeAdd(modal, "click", modal._outsideClickHandler);

        // Restore focus when the dialog closes (including native Escape)
        safeAdd(modal, "close", () => {
            restoreFocusAfterClose(modal);
        });
    }

    /**
     * Fill the Keyboard Shortcuts list. textContent throughout — no innerHTML.
     *
     * Short on purpose (Oct 2026): it was 28 rows over two screens, "Alt +
     * Shift" eleven times, and in Focus View the keys that matter there came
     * eighteen rows down. Now it is five keys for the view you are in, a link
     * to the user manual's complete list, and — while they are off — one line
     * on where to turn on single keys. The manual is the full reference; a
     * journey checks it lists every KEYBOARD_SHORTCUTS key, so the two cannot
     * drift.
     * @param {HTMLElement|null} container
     */
    renderShortcutsList(container) {
        if (!container) return;
        const apple = isApplePlatform();
        const mod = getLabel(apple ? 'shortcuts.keyOption' : 'shortcuts.keyAlt');
        const shift = getLabel('shortcuts.keyShift');
        const esc = getLabel('shortcuts.keyEscape');
        const space = getLabel('shortcuts.keySpace');
        const app = (name) => [mod, shift, shortcutKeyName(KEYBOARD_SHORTCUTS[name])];
        const focusView = document.body.classList.contains(DOM_CLASSES.FOCUS_MODE);
        const singleKeysOn = _deps.AppState?.get?.()?.settings?.singleKeyShortcuts === true;

        // Each row: [alternatives (each a list of keys pressed together), label key]
        const rows = focusView ? [
            [[[space]], 'shortcuts.toggleTask'],
            [[['↑'], ['↓']], 'shortcuts.moveBetween'],
            [[[shift, '←'], [shift, '→']], 'shortcuts.switchViews'],
            [[[esc]], 'shortcuts.leaveFocus'],
            [[app('SHOW_SHORTCUTS')], 'shortcuts.showList']
        ] : [
            [[app('NEW_ROUTINE')], 'shortcuts.newRoutine'],
            [[app('OPEN_ROUTINE')], 'shortcuts.openRoutine'],
            [[[space]], 'shortcuts.toggleTask'],
            [[['↑'], ['↓']], 'shortcuts.moveBetween'],
            [[app('FOCUS_VIEW')], 'shortcuts.focusView']
        ];

        container.replaceChildren();
        const intro = document.createElement('p');
        intro.className = DOM_CLASSES.SHORTCUTS_INTRO;
        intro.textContent = getLabel('shortcuts.intro');
        container.appendChild(intro);

        const start = document.createElement('section');
        start.className = DOM_CLASSES.SHORTCUTS_START;
        const heading = document.createElement('h3');
        heading.textContent = getLabel('shortcuts.groupStart');
        const list = document.createElement('dl');
        rows.forEach(([alternatives, labelKey]) => {
            const row = document.createElement('div');
            row.className = DOM_CLASSES.SHORTCUTS_ROW;
            const keys = document.createElement('dt');
            alternatives.forEach((combo, i) => {
                if (i > 0) keys.appendChild(document.createTextNode(' / '));
                combo.forEach((k, j) => {
                    if (j > 0) keys.appendChild(document.createTextNode('+'));
                    const kbd = document.createElement('kbd');
                    kbd.textContent = k;
                    keys.appendChild(kbd);
                });
            });
            const what = document.createElement('dd');
            what.textContent = getLabel(labelKey);
            row.append(keys, what);
            list.appendChild(row);
        });
        start.append(heading, list);
        container.appendChild(start);

        // Everything else: the manual, opened the way the menu's User Manual is.
        const more = document.createElement('p');
        more.className = DOM_CLASSES.SHORTCUTS_MORE;
        const link = linkToUserManual(document.createElement('a'), USER_MANUAL_SHORTCUTS_HASH);
        link.textContent = getLabel('shortcuts.allInManual');
        more.appendChild(link);
        container.appendChild(more);

        if (!singleKeysOn) {
            const off = document.createElement('p');
            off.className = DOM_CLASSES.SHORTCUTS_NOTE;
            off.textContent = getLabel('shortcuts.singleKeysOff');
            container.appendChild(off);
        }
    }

    /**
     * Set up settings modal click-outside behavior
     * Note: Main settings modal setup is in setupSettingsMenu()
     * This only handles the click-outside-to-close logic
     */
    setupSettingsModalClickOutside() {
        const settingsModal = _deps.getModal('settings');
        const settingsModalContent = document.querySelector(DOM_SELECTORS.SETTINGS_MODAL_CONTENT);
        const openSettingsBtn = document.getElementById(DOM_IDS.OPEN_SETTINGS);

        if (!settingsModal || !settingsModalContent || !openSettingsBtn) {
            console.warn('⚠️ Settings modal elements not found');
            return;
        }

        // This is handled in setupSettingsMenu, but we track it here for closeAllModals
    }

    /**
     * Compatibility wrapper for reminders modal wiring.
     * reminders.js owns the modal, but we reuse the same element-level keys so
     * either setup path replaces the previous handler instead of stacking it.
     */
    setupRemindersModalHandlers() {
        const remindersModal = _deps.getModal('reminders');
        const closeRemindersBtn = document.getElementById(DOM_IDS.CLOSE_REMINDERS_BTN);

        if (!remindersModal) {
            console.warn('⚠️ Reminders modal not found');
            return;
        }

        if (closeRemindersBtn) {
            replaceStoredEventListener(
                closeRemindersBtn,
                "click",
                "__miniCycleRemindersCloseClickHandler",
                () => {
                    if (remindersModal.open) {
                        remindersModal.close();
                    }
                }
            );
        }

        replaceStoredEventListener(
            remindersModal,
            "click",
            "__miniCycleRemindersModalClickHandler",
            (event) => {
                if (event.target === remindersModal && remindersModal.open && !isClickOnNotification(event)) {
                    remindersModal.close();
                }
            }
        );

        replaceStoredEventListener(
            remindersModal,
            "close",
            "__miniCycleRemindersModalCloseHandler",
            () => {
                restoreFocusAfterClose(remindersModal);
            }
        );
    }

    /**
     * Set up global keyboard handlers (ESC key)
     */
    setupGlobalKeyHandlers() {
        if (this.deps.safeAddEventListener) {
            replaceStoredEventListener(document, "keydown", "__miniCycleModalManagerGlobalKeyHandler", (e) => {
                if (e.key === "Escape") {
                    const hasOpenModal = this.isModalOpen();
                    const notifications = document.querySelectorAll(DOM_SELECTORS.NOTIFICATION);
                    const hasNotification = notifications.length > 0;

                    // Only act if there's something to close
                    if (!hasOpenModal && !hasNotification) return;

                    // When notifications are visible alongside a modal, dismiss notifications
                    // first and keep the modal open. This prevents ESC from closing e.g. the
                    // preferences dialog while a tour prompt notification is showing.
                    if (hasNotification && hasOpenModal) {
                        e.preventDefault(); // Block native <dialog> ESC close
                        // Keyboard focus may be ON the notification (a tour prompt
                        // sits in the top layer above the dialog, so Shift+Tab
                        // reaches its Close). Dismissing it then dropped focus on
                        // <body> (Oct 2026). Put it back inside the dialog.
                        const focusWasInNotification = [...notifications].some(n => n.contains(document.activeElement));
                        notifications.forEach(notification => {
                            if (notification.querySelector(DOM_SELECTORS.CLOSE_BTN)) {
                                notification.querySelector(DOM_SELECTORS.CLOSE_BTN).click();
                            }
                        });
                        if (focusWasInNotification || document.activeElement === document.body) {
                            const dialog = document.querySelector('dialog[open]');
                            const first = dialog?.querySelector('button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
                            first?.focus();
                        }
                        return;
                    }

                    // Native <dialog> elements handle their own ESC, and they rely on
                    // the `cancel` event the browser fires first — the routine-creation
                    // prompt loads a starter routine there so a user who backs out is
                    // not left with nothing. closeAllModals() calls .close() directly,
                    // which fires `close` WITHOUT `cancel`, so routing ESC through it
                    // preempted the browser and silently skipped that fallback:
                    // measured, Cancel produced "Getting Started 🚀" while ESC left
                    // zero routines. Bail out and let the dialog own its own ESC.
                    //
                    // Only ESC takes this exit. A programmatic closeAllModals() still
                    // closes these dialogs, and must — "close everything" is not the
                    // same intent as "the user backed out", and firing cancel there
                    // would create routines during a routine switch.
                    if (document.querySelector('dialog[open]')) return;

                    // This handler covers non-dialog cleanup: task options, recurring panels, notifications, etc.
                    if (hasOpenModal) {
                        this.closeAllModals();
                    }

                    // Dismiss notifications (no modal open)
                    if (hasNotification) {
                        notifications.forEach(notification => {
                            if (notification.querySelector(DOM_SELECTORS.CLOSE_BTN)) {
                                notification.querySelector(DOM_SELECTORS.CLOSE_BTN).click();
                            }
                        });
                    }
                }
            });

        } else {
            console.warn('⚠️ safeAddEventListener not available for global key handlers');
        }
    }

    /**
     * Check if any modal is currently open
     * @returns {boolean} True if any modal is open
     */
    isModalOpen() {
        // Check all registry-managed modals
        for (const name of MODAL_NAMES) {
            const modal = _deps.getModal(name);
            if (!modal) continue;

            // Native <dialog> elements expose the .open property
            if (typeof modal.showModal === 'function') {
                if (modal.open) return true;
            } else {
                // Non-dialog elements: use legacy checks
                const def = MODAL_DEFS[name];
                if (def.closeMethod === 'removeVisible' && modal.classList.contains(DOM_CLASSES.VISIBLE)) return true;
                if (def.closeMethod === 'addHidden' && !modal.classList.contains(DOM_CLASSES.HIDDEN)) return true;
                if (modal.style.display === 'flex' || modal.style.display === 'block') return true;
            }
        }

        // Check ephemeral dialog overlays (not in registry)
        if (document.querySelector('dialog.mini-modal-dialog[open]')) return true;
        if (document.querySelector('dialog.miniCycle-prompt-dialog[open]')) return true;
        if (document.querySelector('.onboarding-modal:not([style*="display: none"])')) return true;

        return false;
    }
}

// Module-level instance (created but NOT auto-initialized)
let modalManager = null;

/**
 * Initialize the ModalManager module
 * @param {Object} dependencies - Dependency injection object
 * @returns {ModalManager} The initialized ModalManager instance
 */
export async function initModalManager(dependencies = {}) {
    if (modalManager && modalManager.initialized) {
        console.warn('⚠️ ModalManager already initialized');
        return modalManager;
    }

    // Set dependencies first
    setModalManagerDependencies(dependencies);

    // Create instance and initialize
    modalManager = new ModalManager(dependencies);
    await modalManager.init();

    return modalManager;
}

/**
 * Get the ModalManager instance (for access after initialization)
 * @returns {ModalManager|null}
 */
export function getModalManager() {
    return modalManager;
}

// Phase 3 - Clean exports (no window.* pollution, no auto-init)

// Named exports only (no default export)
// Note: ModalManager class is already exported at declaration
export { modalManager };
