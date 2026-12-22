/**
 * titleScreen.js — the Welcome Screen.
 *
 * NAMING: the identifier is `titleScreen`; the user-facing name is "Welcome
 * Screen". `welcome` is already the codebase's word for first-run onboarding
 * (20 FIRST_RUN_WELCOME_* classes, first-run-welcome.css, onboardingCarousel),
 * so reusing it in code would collide. See WELCOME_SCREEN_PLAN.md.
 *
 * WHAT IT IS
 * A full-screen overlay carrying the app's brand and its primary destinations —
 * the place a user can leave a routine FOR. Every destination already exists in
 * the main menu; this surface exposes them without three levels of drawer.
 *
 * ONE SURFACE, TWO MODULES
 * This is meant to look identical to the first-run choice screen — to a user
 * there is one branded screen, met on day one and returned to later. It is a
 * separate module because their constraints do not reconcile: the first-run
 * screen is pre-boot, ES5-only, has no getLabel(), and lives in an inline
 * <script> whose CSP hash changes on every edit. Do NOT merge them; share the
 * stylesheet instead.
 *
 * HOW THE LOOK IS SHARED (Dec 2026)
 * The markup below mirrors the first-run screen's, element for element, inside
 * #title-screen-stage. Every first-run rule in critical.css carries a twin
 * selector for that stage, so one declaration block styles both screens: the
 * blue background, the checklist art, the two-column wide layout, the sizes.
 * Change the startup screen there and this screen follows. Only what this
 * screen has and that one lacks (Close, the credit and legal rows, the tip as
 * a button) is styled in title-screen.css.
 *
 * DELEGATION, NOT REIMPLEMENTATION
 * Each action clicks the menu button that already owns that behaviour, using the
 * same shape quickActionsManager uses. Reimplementing routine creation or import
 * here would be a second source of truth for the same state.
 *
 * @module ui/titleScreen
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_CLASSES, UI_TIMEOUTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('TitleScreen', {
    AppState: required(),
    safeAddEventListener: required(),
    showNotification: optional(null),
    hideMainMenu: optional(null),
    // Phase 7, reached only when the user clicks the rotating tip. Routed through
    // depMappings as a lazy opener (the house pattern for cross-phase modals).
    openTipArchive: optional(null),
    // "How cycles work": the onboarding walkthrough, replayed without changing
    // anything (onboardingManager.replayOnboarding).
    replayOnboarding: optional(null)
});

/**
 * Set dependencies for TitleScreen.
 * @param {Object} dependencies - Injected dependencies
 * @returns {void}
 */
export function setTitleScreenDependencies(dependencies) {
    di.setDependencies(dependencies);
}

/**
 * Values for `state.settings.lastSurface`. Persisting which surface the user left
 * on is what makes this a place you can PARK, rather than one you visit.
 */
const SURFACE_TITLE_SCREEN = 'titleScreen';
const SURFACE_ROUTINE = 'routine';

/** Legal pages, in the order they appear in the main menu's Legal section. */
const LEGAL_LINKS = [
    { href: 'legal/privacy.html', labelKey: 'titleScreen.privacy' },
    { href: 'legal/terms.html', labelKey: 'titleScreen.terms' },
    { href: 'legal/accessibility.html', labelKey: 'titleScreen.accessibility' },
    { href: 'legal/security.html', labelKey: 'titleScreen.security' }
];

/** The bulb beside "Tip": the same drawing as the first-run screen's (miniCycle.html). */
const TIP_ICON_PATH = 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V17h5v-1.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z';
const SVG_NS = 'http://www.w3.org/2000/svg';

class TitleScreen {
    constructor() {
        this.initialized = false;
        this.overlay = null;
        this._button = null;
        this._openHandler = null;
        this._handlers = [];
        this._cancelHandler = null;
        this._tips = [];
        this._tipIndex = 0;
        this._tipTimer = null;
        this._useCases = [];
        this._useCaseIndex = 0;
        this._useCaseTimer = null;
        this._useCaseShowingA = true;
    }

    get deps() {
        return di.resolve();
    }

    /**
     * Bind the main-menu entry. Called automatically by moduleLoader.
     * @returns {Promise<void>}
     */
    async init() {
        if (this.initialized) return;

        this._button = document.getElementById(DOM_IDS.MENU_OPEN_TITLE_SCREEN);
        if (this._button) {
            // Target the label span by class. iconInit.js swaps the <i> for its
            // own <span class="icon"><svg/></span>, so a bare querySelector('span')
            // hits the icon wrapper and replaces the glyph with text.
            const labelSpan = this._button.querySelector(`.${DOM_CLASSES.MENU_ITEM_LABEL}`);
            if (labelSpan) labelSpan.textContent = getLabel('titleScreen.menuItem');
            this._button.title = getLabel('titleScreen.menuItemTitle');
            this._button.setAttribute('aria-label', getLabel('titleScreen.openAria'));

            this._openHandler = () => { this.open(); };
            this._button.addEventListener('click', this._openHandler);
        }

        this.initialized = true;

        // Restore the parked surface. No pre-paint CSS is involved: #app-loader
        // still covers the viewport at this point (hideAppLoader runs at the END
        // of uiBoot, and waits another 500ms), and a showModal() dialog sits in
        // the TOP LAYER — above the loader's z-index — so the overlay is already
        // up before the loader fades out behind it. The user never sees the
        // routine flash past.
        if (this._parkedHere()) this.open();
    }

    /**
     * Did the user leave the app on this surface?
     *
     * Reads through isReady(): on a first run AppState.get() is null, which is
     * also exactly when there is no preference to restore.
     *
     * @returns {boolean}
     */
    _parkedHere() {
        const AppState = this.deps.AppState;
        if (!AppState.isReady()) return false;
        return AppState.get()?.settings?.lastSurface === SURFACE_TITLE_SCREEN;
    }

    /**
     * Remember which surface the user is on.
     *
     * Gated on isReady() deliberately: AppState.update() is a documented no-op
     * before state exists — it awaits its own init(), finds no data, warns and
     * returns WITHOUT running the producer. Calling it anyway would look like it
     * worked.
     *
     * @param {string} surface - SURFACE_TITLE_SCREEN or SURFACE_ROUTINE
     * @returns {void}
     */
    _rememberSurface(surface) {
        const AppState = this.deps.AppState;
        if (!AppState.isReady()) return;
        AppState.update((state) => {
            state.settings.lastSurface = surface;
        }, true, { system: true });
    }

    /**
     * Track a listener so closing can remove every one of them.
     * @param {EventTarget} el
     * @param {string} type
     * @param {Function} fn
     * @returns {void}
     */
    _bind(el, type, fn) {
        el.addEventListener(type, fn);
        this._handlers.push([el, type, fn]);
    }

    /**
     * Run a destination by clicking the menu control that already owns it.
     *
     * Same shape as quickActionsManager: close this surface, defer a tick so the
     * teardown settles, then click. A missing target warns rather than failing
     * mute — the button is only ever absent if the menu markup changed.
     *
     * keepOpen leaves this screen up underneath: the restore uses it, because a
     * rejected file used to drop the user into the app with the error instead of
     * back where they were. A restore that goes through reloads the app, which
     * takes this screen with it; the file picker, the confirmation and the
     * error toast all sit above it (NotificationDialogHost moves the toast into
     * the top dialog, which is this one).
     *
     * @param {string} targetId - DOM_IDS entry of the control to activate
     * @param {boolean} [keepOpen=false] - Leave this screen open
     * @returns {void}
     */
    _delegate(targetId, keepOpen = false) {
        if (!keepOpen) this.close();
        setTimeout(() => {
            try {
                const btn = document.getElementById(targetId);
                if (btn) {
                    btn.click();
                } else {
                    console.warn(`⚠️ TitleScreen: no control found for '${targetId}'`);
                    this.deps.showNotification?.(
                        getLabel('titleScreen.actionFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG
                    );
                }
            } catch (err) {
                console.error('❌ TitleScreen action failed:', err);
                this.deps.showNotification?.(
                    getLabel('titleScreen.actionFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG
                );
            }
        }, 0);
    }

    /**
     * Build one primary action button.
     * @param {string} id - DOM_IDS entry for the new button
     * @param {string} labelKey - getLabel key for its text
     * @param {string} targetId - DOM_IDS entry of the control it delegates to
     * @param {string} [className='first-run-btn'] - Visual tier for this action
     * @param {boolean} [keepOpen=false] - Leave this screen open (see _delegate)
     * @returns {HTMLButtonElement}
     */
    _buildAction(id, labelKey, targetId, className = 'first-run-btn', keepOpen = false) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = id;
        btn.className = className;
        btn.textContent = getLabel(labelKey);
        this._bind(btn, 'click', () => this._delegate(targetId, keepOpen));
        return btn;
    }

    /**
     * "How cycles work": close this screen and replay the onboarding of the
     * view the user is in (Focus View: the welcome banner; Home View: the
     * three-step modal). Not a delegated menu click: the one control that already
     * owns onboarding (Settings → Reset Onboarding) re-arms it for the NEXT
     * launch, and the first-run screen's "Show How Cycles Work" sets up a
     * Getting Started routine, which a returning user did not ask for.
     * @returns {HTMLButtonElement}
     */
    _buildReplayLink() {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = DOM_IDS.TITLE_SCREEN_HOW_CYCLES_WORK;
        btn.className = 'first-run-restore';
        btn.textContent = getLabel('titleScreen.howCyclesWork');
        this._bind(btn, 'click', () => {
            this.close();
            // Same tick as _delegate: let the dialog's teardown settle first.
            setTimeout(() => {
                // true = shown; false or undefined (module not loaded) = say so.
                if (this.deps.replayOnboarding() !== true) {
                    this.deps.showNotification?.(
                        getLabel('titleScreen.actionFailed'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG
                    );
                }
            }, 0);
        });
        return btn;
    }

    /**
     * Load the in-app tip pool and start rotating.
     *
     * The first-run screen rotates USE CASES ("pre-flight checklists") — that is
     * positioning, aimed at a stranger deciding whether to start. This screen has
     * the same slot and the same rhythm but rotates TIPS, because its audience
     * already uses the app and needs discovery, not persuasion.
     *
     * Same loading-tips.json both readers share; failure is silent on purpose —
     * a missing tip line costs nothing, and this surface's job is the buttons.
     *
     * @param {HTMLElement} tipBtn - The tip button; its text line rotates
     * @returns {Promise<void>}
     */
    async _startTips(tipBtn) {
        try {
            const data = await (await fetch('/modules/labels/loading-tips.json')).json();
            this._tips = Array.isArray(data?.inApp) ? data.inApp : [];
            this._useCases = Array.isArray(data?.useCases) ? data.useCases : [];
        } catch {
            this._tips = [];
            this._useCases = [];
        }
        this._startUseCases();
        if (!this._tips.length || !this.overlay) return;

        const el = tipBtn.querySelector(`.${DOM_CLASSES.FIRST_RUN_TIP_TEXT}`);
        if (!el) return;

        this._tipIndex = Math.floor(Math.random() * this._tips.length);
        el.textContent = this._tips[this._tipIndex];
        // The tip is laid out from the start (it reserves its two lines) and
        // fades in once there is a tip to read, as on the first-run screen.
        tipBtn.classList.add(DOM_CLASSES.VISIBLE);

        if (this._tips.length < 2) return;
        this._tipTimer = setInterval(() => {
            // The overlay can be gone without close() having run (boot retry), so
            // never assume the element is still attached.
            if (!this.overlay) { this._stopTips(); return; }
            this._tipIndex = (this._tipIndex + 1) % this._tips.length;
            el.textContent = this._tips[this._tipIndex];
        }, UI_TIMEOUTS.TIP_ARCHIVE_SLIDE_HOLD);
    }

    /**
     * Rotate the use-case line.
     *
     * TRUE crossfade, like the first-run screen: two stacked layers share one
     * grid cell, and the incoming layer fades in while the outgoing fades out —
     * so a line is always on screen and there is never a blank frame.
     *
     * @returns {void}
     */
    _startUseCases() {
        if (!this.overlay || this._useCases.length < 2) return;

        const a = this.overlay.querySelector(`#${DOM_IDS.TITLE_SCREEN_USECASE_A}`);
        const b = this.overlay.querySelector(`#${DOM_IDS.TITLE_SCREEN_USECASE_B}`);
        if (!a || !b) return;

        this._useCaseIndex = Math.floor(Math.random() * this._useCases.length);
        a.textContent = this._useCases[this._useCaseIndex];
        a.classList.add(DOM_CLASSES.IS_ACTIVE);
        this._useCaseShowingA = true;

        this._useCaseTimer = setInterval(() => {
            if (!this.overlay) { this._stopUseCases(); return; }
            this._useCaseIndex = (this._useCaseIndex + 1) % this._useCases.length;
            const incoming = this._useCaseShowingA ? b : a;
            const outgoing = this._useCaseShowingA ? a : b;
            incoming.textContent = this._useCases[this._useCaseIndex];
            incoming.classList.add(DOM_CLASSES.IS_ACTIVE);
            outgoing.classList.remove(DOM_CLASSES.IS_ACTIVE);
            this._useCaseShowingA = !this._useCaseShowingA;
        }, UI_TIMEOUTS.TITLE_SCREEN_USECASE_HOLD);
    }

    /**
     * Stop the use-case rotation. Safe when no timer is running.
     * @returns {void}
     */
    _stopUseCases() {
        if (this._useCaseTimer) {
            clearInterval(this._useCaseTimer);
            this._useCaseTimer = null;
        }
    }

    /**
     * Stop the tip rotation. Safe when no timer is running.
     * @returns {void}
     */
    _stopTips() {
        if (this._tipTimer) {
            clearInterval(this._tipTimer);
            this._tipTimer = null;
        }
    }

    /**
     * Open the Welcome Screen.
     * @returns {void}
     */
    open() {
        if (this.overlay) return;

        try {
            this.deps.hideMainMenu?.();
        } catch {
            // Menu API not ready — the overlay still opens correctly.
        }

        this.overlay = document.createElement('dialog');
        this.overlay.id = DOM_IDS.TITLE_SCREEN;
        this.overlay.className = DOM_CLASSES.TITLE_SCREEN;
        this.overlay.setAttribute('aria-label', getLabel('titleScreen.name'));
        this.overlay.setAttribute('aria-modal', 'true');

        // The stage plays the part #app-loader plays on the first-run screen:
        // critical.css's first-run rules carry a twin selector for it.
        const stage = document.createElement('div');
        stage.id = DOM_IDS.TITLE_SCREEN_STAGE;
        stage.className = DOM_CLASSES.TITLE_SCREEN_STAGE;

        // Logo above the wordmark, a sibling of the column as .loader-logo is on
        // the first-run screen (the wide grid places it on its own row).
        // Decorative here: the wordmark beneath already names the app, so alt is
        // empty and a screen reader is not told "miniCycle" twice.
        const logo = document.createElement('img');
        logo.src = 'assets/images/logo/minicycle_logo_icon.png';
        logo.alt = '';
        logo.width = 120;
        logo.height = 96;
        logo.className = DOM_CLASSES.TITLE_SCREEN_LOGO;
        stage.appendChild(logo);

        const inner = document.createElement('div');
        inner.className = DOM_CLASSES.TITLE_SCREEN_INNER;

        // Brand block — same classes as the first-run screen so the two match.
        const brand = document.createElement('div');
        brand.className = 'first-run-brand';
        const wordmark = document.createElement('div');
        wordmark.className = 'first-run-wordmark';
        wordmark.textContent = getLabel('titleScreen.wordmark');
        const descriptor = document.createElement('div');
        descriptor.className = 'first-run-descriptor';
        descriptor.textContent = getLabel('titleScreen.descriptor');
        brand.append(wordmark, descriptor);
        inner.appendChild(brand);

        const headline = document.createElement('p');
        headline.className = 'first-run-headline';
        headline.textContent = getLabel('titleScreen.headline');
        inner.appendChild(headline);

        const tagline = document.createElement('p');
        tagline.className = 'first-run-tagline';
        tagline.textContent = getLabel('titleScreen.tagline');
        inner.appendChild(tagline);

        // Rotating use-case hook, same slot and same classes as the first-run
        // screen. aria-hidden: decorative reinforcement — the tagline above
        // already tells a screen reader what the app is.
        const useCase = document.createElement('p');
        useCase.className = 'first-run-usecase';
        useCase.setAttribute('aria-hidden', 'true');
        const useCaseA = document.createElement('span');
        useCaseA.id = DOM_IDS.TITLE_SCREEN_USECASE_A;
        useCaseA.className = 'first-run-usecase-text';
        const useCaseB = document.createElement('span');
        useCaseB.id = DOM_IDS.TITLE_SCREEN_USECASE_B;
        useCaseB.className = 'first-run-usecase-text';
        useCase.append(useCaseA, useCaseB);
        inner.appendChild(useCase);

        // The checklist picture (critical.css paints it): a band under the use
        // case on a phone, the top-right corner on a wide screen.
        const art = document.createElement('div');
        art.className = 'first-run-art';
        art.setAttribute('aria-hidden', 'true');
        inner.appendChild(art);

        const actions = document.createElement('div');
        actions.className = `first-run-actions ${DOM_CLASSES.TITLE_SCREEN_ACTIONS}`;
        // One solid button and two outlined ones, as on the first-run screen.
        // Creating a routine leads: it is the one act with no other short way in.
        const buttons = document.createElement('div');
        buttons.className = 'first-run-buttons';
        buttons.append(
            this._buildAction(DOM_IDS.TITLE_SCREEN_CREATE_ROUTINE, 'titleScreen.createRoutine', DOM_IDS.NEW_MINI_CYCLE, 'first-run-btn first-run-btn-primary'),
            this._buildAction(DOM_IDS.TITLE_SCREEN_OPEN_ROUTINE, 'titleScreen.openRoutine', DOM_IDS.OPEN_MINI_CYCLE, 'first-run-btn first-run-btn-secondary'),
            this._buildAction(DOM_IDS.TITLE_SCREEN_USER_MANUAL, 'titleScreen.userManual', DOM_IDS.OPEN_USER_MANUAL, 'first-run-btn first-run-btn-secondary')
        );
        actions.appendChild(buttons);

        // Close sits with the actions, straight under the three buttons: the
        // slot the first-run screen keeps for its "Try the Lite version" link.
        // It comes before the secondary group in the markup so the Tab order
        // matches what is seen on a phone and on a wide screen alike.
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.id = DOM_IDS.TITLE_SCREEN_CLOSE;
        closeBtn.textContent = getLabel('titleScreen.close');
        closeBtn.setAttribute('aria-label', getLabel('titleScreen.closeAria'));
        this._bind(closeBtn, 'click', () => this.close());
        actions.appendChild(closeBtn);

        // The secondary group: tip, quiet links, credit and legal. Stacked
        // under the buttons on a phone; the right-hand column behind the
        // divider on a wide screen (.first-run-side in critical.css).
        const side = document.createElement('div');
        side.className = 'first-run-side';

        // The tip line doubles as the way into the full archive — this surface was
        // meant to be where a user catches tips they missed, not just a menu.
        const tipBtn = document.createElement('button');
        tipBtn.type = 'button';
        tipBtn.id = DOM_IDS.TITLE_SCREEN_TIP_BTN;
        tipBtn.className = `first-run-tip ${DOM_CLASSES.TITLE_SCREEN_TIP}`;
        tipBtn.setAttribute('aria-label', getLabel('titleScreen.tipAria'));
        const tipHeader = document.createElement('div');
        tipHeader.className = 'first-run-tip-header';
        const tipIcon = document.createElementNS(SVG_NS, 'svg');
        tipIcon.setAttribute('class', 'first-run-tip-icon');
        tipIcon.setAttribute('aria-hidden', 'true');
        tipIcon.setAttribute('viewBox', '0 0 24 24');
        tipIcon.setAttribute('width', '18');
        tipIcon.setAttribute('height', '18');
        tipIcon.setAttribute('fill', 'none');
        tipIcon.setAttribute('stroke', 'currentColor');
        tipIcon.setAttribute('stroke-width', '1.8');
        tipIcon.setAttribute('stroke-linecap', 'round');
        tipIcon.setAttribute('stroke-linejoin', 'round');
        const tipIconPath = document.createElementNS(SVG_NS, 'path');
        tipIconPath.setAttribute('d', TIP_ICON_PATH);
        tipIcon.appendChild(tipIconPath);
        tipHeader.append(tipIcon, getLabel('titleScreen.tipHeader'));
        const tipText = document.createElement('div');
        tipText.className = DOM_CLASSES.FIRST_RUN_TIP_TEXT;
        tipBtn.append(tipHeader, tipText);
        this._bind(tipBtn, 'click', () => {
            // Optional + cross-phase: if the archive never loaded, the tip line is
            // still readable, it just does not expand.
            this.close();
            setTimeout(() => this.deps.openTipArchive?.(), 0);
        });
        side.appendChild(tipBtn);
        this._startTips(tipBtn);

        // Restoring a backup is a RECOVERY path, not a daily action — same tier
        // and same treatment as "Restore from a backup file" on the first-run
        // screen, which sits below the pills as a quiet link.
        //
        // Delegates to RESTORE_MINI_CYCLES ("Restore All Routines"), NOT to
        // IMPORT_MINI_CYCLE. They are different features and the ids read alike:
        // #import-mini-cycle takes ONE .mcyc routine and adds it alongside the
        // existing ones; #restore-mini-cycles takes a whole backup file and
        // replaces everything, which is what the first-run link does and what a
        // user arriving here to recover their data is asking for. This shipped
        // pointed at the import for two releases — the delegation guard below in
        // titleScreen.tests.js only checked the id was a real non-empty string,
        // which IMPORT_MINI_CYCLE is, so nothing failed. The guard now pins the
        // target, not just its shape.
        //
        // #restore-mini-cycles lives in SETTINGS_MODAL_HTML, but orchestrator
        // injects that template before Phase 2 and backupRestoreManager binds the
        // listener at init — so this works without Settings ever being opened
        // (verified live, not assumed).
        // Quiet links, one line: "How cycles work" (a returning user who
        // skipped onboarding, or forgot, has no other short way back to the
        // cycle demo) and the restore path above.
        const links = document.createElement('div');
        links.className = DOM_CLASSES.TITLE_SCREEN_LINKS;
        if (typeof this.deps.replayOnboarding === 'function') {
            links.appendChild(this._buildReplayLink());
        }
        links.appendChild(this._buildAction(
            DOM_IDS.TITLE_SCREEN_RESTORE_BACKUP,
            'titleScreen.restoreBackup',
            DOM_IDS.RESTORE_MINI_CYCLES,
            'first-run-restore',
            true
        ));
        side.appendChild(links);

        // Credit line, after #copyright in the app footer:
        //   © <year> sparkinCreations · miniCycle™
        // The website lives here rather than as a primary button — it is
        // reference material, the same tier as the legal links beneath it.
        // Both rows are .first-run-links, the first-run screen's About row, so
        // they take its size, its dots and its focus ring.
        const sep = () => {
            const dot = document.createElement('span');
            dot.className = 'first-run-links-sep';
            dot.setAttribute('aria-hidden', 'true');
            dot.textContent = '·';
            return dot;
        };

        const credit = document.createElement('p');
        credit.className = `first-run-links ${DOM_CLASSES.TITLE_SCREEN_CREDIT}`;
        const year = document.createElement('span');
        year.textContent = getLabel('titleScreen.copyright', { vars: { year: new Date().getFullYear() } });
        credit.appendChild(year);

        const company = document.createElement('a');
        company.id = DOM_IDS.TITLE_SCREEN_WEBSITE;
        company.href = 'https://sparkincreations.com';
        company.target = '_blank';
        company.rel = 'noopener noreferrer';
        company.title = getLabel('titleScreen.companyTitle');
        company.textContent = getLabel('titleScreen.company');
        credit.appendChild(company);

        credit.appendChild(sep());

        const product = document.createElement('a');
        product.href = 'pages/product.html';
        product.target = '_blank';
        product.rel = 'noopener noreferrer';
        product.title = getLabel('titleScreen.productTitle');
        product.textContent = getLabel('titleScreen.product');
        const tm = document.createElement('sup');
        tm.textContent = '™';
        product.appendChild(tm);
        credit.appendChild(product);

        const legal = document.createElement('nav');
        legal.className = `first-run-links ${DOM_CLASSES.TITLE_SCREEN_LEGAL}`;
        legal.setAttribute('aria-label', getLabel('titleScreen.legalAria'));
        LEGAL_LINKS.forEach(({ href, labelKey }, index) => {
            if (index > 0) legal.appendChild(sep());
            const a = document.createElement('a');
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = getLabel(labelKey);
            legal.appendChild(a);
        });

        // Reference tier LAST: the legal pages, then the credit line closing the
        // screen, where a copyright line conventionally sits (MJ, Dec 2026; it
        // was credit first until then, after the app footer's #copyright).
        // Part of the secondary group, as the first-run screen's About row is:
        // under everything on a phone, the foot of the right-hand column on a
        // wide screen. (Until Dec 2026 it was a row pinned to the bottom of the
        // overlay, centred under a single column.)
        const footer = document.createElement('div');
        footer.className = DOM_CLASSES.TITLE_SCREEN_FOOTER;
        footer.append(legal, credit);
        side.appendChild(footer);

        actions.appendChild(side);
        inner.appendChild(actions);

        stage.appendChild(inner);
        this.overlay.appendChild(stage);
        document.body.appendChild(this.overlay);

        this.overlay._previousFocus = document.activeElement;
        this.overlay.showModal();

        this._rememberSurface(SURFACE_TITLE_SCREEN);

        // Escape fires 'cancel' on <dialog>; route it through close() so the
        // listener teardown always runs. Without this the dialog closes but every
        // handler above stays attached to a detached element.
        this._cancelHandler = (event) => {
            event.preventDefault();
            this.close();
        };
        this.overlay.addEventListener('cancel', this._cancelHandler);

        closeBtn.focus({ focusVisible: false });
    }

    /**
     * Close the Welcome Screen and remove every listener it added.
     * @returns {void}
     */
    close() {
        if (!this.overlay) return;

        const overlay = this.overlay;
        this.overlay = null;

        this._rememberSurface(SURFACE_ROUTINE);

        this._stopTips();
        this._stopUseCases();

        this._handlers.forEach(([el, type, fn]) => el.removeEventListener(type, fn));
        this._handlers = [];

        if (this._cancelHandler) {
            overlay.removeEventListener('cancel', this._cancelHandler);
            this._cancelHandler = null;
        }

        overlay._previousFocus?.focus({ focusVisible: false });

        if (overlay.open) overlay.close();
        overlay.remove();
    }

    /**
     * Full teardown — called by destroyAllModules() on boot retry.
     * @returns {void}
     */
    destroy() {
        this.close();

        if (this._button && this._openHandler) {
            this._button.removeEventListener('click', this._openHandler);
        }
        this._openHandler = null;
        this._button = null;
        this.initialized = false;
    }
}

export const titleScreen = new TitleScreen();
