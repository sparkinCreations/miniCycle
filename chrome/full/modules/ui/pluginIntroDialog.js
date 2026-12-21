/**
 * pluginIntroDialog.js — a plugin's introduction: a few slides, each a small
 * diagram with a title and a line or two (ui/pluginIntroRegistry.js holds them).
 *
 * Opened by the Customize Task Buttons modal (taskOptionsCustomizer.js): once,
 * when the plugin is added, and again from its row's "How it works" button. It
 * opens ON TOP of that modal — the user is in the middle of setting things up,
 * and the introduction is about what they just turned on. <dialog> stacking
 * does the rest: this one takes focus, Escape closes only it, and focus goes
 * back to the control that opened it.
 *
 * AS AN OFFER (open()'s `offer` option): the same slides for a plugin that is
 * NOT added yet, shown once to a returning user (ui/pluginAnnouncement.js).
 * The dialog then asks a question, so it follows the question-dialog rules:
 * one primary button on every slide (Add), the Close bar reads "Not now",
 * Next is a plain button and the last slide has none, and a click outside
 * does not close it (it is shown once; a stray click must not use it up).
 *
 * Static sub-module of taskOptionsCustomizer (imported, never through the
 * loader): it needs only the DOM and the label system. The customizer's
 * destroy() closes it.
 *
 * Built like the other self-made dialogs (features/tipArchive.js): the modal
 * frame (.modal > .modal-content.has-corner-logo), every listener stored and
 * removed on close, labels from getLabel(), buttons from the button system.
 *
 * @module ui/pluginIntroDialog
 */
import { DOM_IDS, DOM_CLASSES } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { setIconText } from '../utils/icons.js';

class PluginIntroDialog {
    constructor() {
        this.dialog = null;
        this._intro = null;
        this._index = 0;
        this._handlers = [];
        this._resolveClosed = null;
    }

    /** @returns {boolean} True while an introduction is open */
    get isOpen() {
        return !!this.dialog;
    }

    /**
     * Open a plugin's introduction. Resolves when it is closed (Got it, Close,
     * Escape or a click outside). An open one is closed first.
     * @param {Object} intro - From pluginIntroRegistry.getPluginIntro()
     * @param {{nameKey: string, icon: string}} plugin - Its catalog name and icon, for the title
     * @param {Object} [options]
     * @param {{kickerKey: string, acceptKey: string, dismissKey: string}} [options.offer] -
     *   Show it as an offer (see the module header): the line under the title,
     *   the primary button (its label gets `{name}`) and the Close bar's wording
     * @returns {Promise<boolean>} True when the offer's button was pressed; false for every other way out
     */
    open(intro, plugin, options = {}) {
        this.close();
        this._intro = intro;
        this._index = 0;
        const offer = options.offer || null;

        const dialog = document.createElement('dialog');
        dialog.id = DOM_IDS.PLUGIN_INTRO_MODAL;
        dialog.className = DOM_CLASSES.MODAL;
        dialog.setAttribute('aria-labelledby', DOM_IDS.PLUGIN_INTRO_TITLE);

        const content = document.createElement('div');
        content.className = [DOM_CLASSES.MODAL_CONTENT, DOM_CLASSES.PLUGIN_INTRO_CONTENT, DOM_CLASSES.HAS_CORNER_LOGO].join(' ');

        const title = document.createElement('h2');
        title.id = DOM_IDS.PLUGIN_INTRO_TITLE;
        setIconText(title, plugin.icon, getLabel(plugin.nameKey));
        const kicker = document.createElement('p');
        kicker.className = DOM_CLASSES.PLUGIN_INTRO_KICKER;
        kicker.textContent = getLabel(offer ? offer.kickerKey : 'taskOptions.pluginIntroKicker');

        // One slide at a time; aria-live reads each as it changes, its title and
        // text together (aria-atomic). The diagram is an illustration of what
        // the text says, so it is hidden from screen readers.
        const stage = document.createElement('div');
        stage.className = DOM_CLASSES.PLUGIN_INTRO_STAGE;
        stage.setAttribute('aria-live', 'polite');
        stage.setAttribute('aria-atomic', 'true');
        const diagram = document.createElement('div');
        diagram.className = DOM_CLASSES.PLUGIN_INTRO_DIAGRAM;
        diagram.setAttribute('aria-hidden', 'true');
        const slideTitle = document.createElement('h3');
        slideTitle.className = DOM_CLASSES.PLUGIN_INTRO_SLIDE_TITLE;
        const slideBody = document.createElement('p');
        slideBody.className = DOM_CLASSES.PLUGIN_INTRO_SLIDE_BODY;
        const position = document.createElement('p');
        position.className = DOM_CLASSES.PLUGIN_INTRO_POSITION;
        stage.append(diagram, slideTitle, slideBody, position);

        // The dots show where you are at a glance; the position line says it.
        const dots = document.createElement('div');
        dots.className = DOM_CLASSES.PLUGIN_INTRO_DOTS;
        dots.setAttribute('aria-hidden', 'true');
        intro.slides.forEach(() => {
            const dot = document.createElement('span');
            dot.className = DOM_CLASSES.PLUGIN_INTRO_DOT;
            dots.appendChild(dot);
        });

        const actions = document.createElement('div');
        actions.className = DOM_CLASSES.PLUGIN_INTRO_ACTIONS;
        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY}`;
        backBtn.textContent = getLabel('button.back');
        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        // An offer's primary button is the offer itself; Next only moves on.
        nextBtn.className = `${DOM_CLASSES.BTN} ${offer ? DOM_CLASSES.BTN_SECONDARY : DOM_CLASSES.BTN_PRIMARY}`;
        actions.append(backBtn, nextBtn);

        // The offer: on every slide, so nobody has to page through to accept.
        let offerBtn = null;
        if (offer) {
            offerBtn = document.createElement('button');
            offerBtn.type = 'button';
            offerBtn.className = `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_PRIMARY} ${DOM_CLASSES.PLUGIN_INTRO_OFFER}`;
            offerBtn.textContent = getLabel(offer.acceptKey, { vars: { name: getLabel(plugin.nameKey) } });
        }

        // The frame's Close bar, as every information modal ends: a way out on
        // any slide, without Escape (phones have none). For an offer it is the
        // other answer.
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = `${DOM_CLASSES.CLOSE_BAR} ${DOM_CLASSES.MODAL_CLOSE_BAR}`;
        closeBtn.textContent = getLabel(offer ? offer.dismissKey : 'button.close');

        content.append(title, kicker, stage, dots, actions, ...(offerBtn ? [offerBtn] : []), closeBtn);
        dialog.appendChild(content);
        document.body.appendChild(dialog);
        this.dialog = dialog;
        this._els = { diagram, slideTitle, slideBody, position, dots, backBtn, nextBtn, offerBtn };

        const on = (el, type, fn) => {
            el.addEventListener(type, fn);
            this._handlers.push([el, type, fn]);
        };
        on(closeBtn, 'click', () => this.close());
        if (offerBtn) on(offerBtn, 'click', () => this.close(true));
        on(backBtn, 'click', () => this._step(-1));
        on(nextBtn, 'click', () => {
            if (this._index >= this._intro.slides.length - 1) this.close();
            else this._step(1);
        });
        // Escape fires 'cancel': route it through close() so every listener goes.
        on(dialog, 'cancel', (event) => { event.preventDefault(); this.close(); });
        // A click on the dialog element itself is the backdrop. An offer stays:
        // it is shown once, and a stray click must not answer it.
        if (!offer) on(dialog, 'click', (event) => { if (event.target === dialog) this.close(); });
        // Arrow keys move between slides, as in the other carousels.
        on(dialog, 'keydown', (event) => {
            if (event.key === 'ArrowLeft') this._step(-1);
            else if (event.key === 'ArrowRight') this._step(1);
        });

        dialog._previousFocus = document.activeElement;
        dialog.showModal();
        this._render();
        // Next, so Enter pages on and never answers an offer by accident; a
        // one-slide offer has no Next.
        (nextBtn.classList.contains(DOM_CLASSES.HIDDEN) ? offerBtn : nextBtn).focus({ focusVisible: false });

        return new Promise(resolve => { this._resolveClosed = resolve; });
    }

    /** Move by one slide, staying within the slides. */
    _step(delta) {
        if (!this._intro) return;
        const next = Math.max(0, Math.min(this._intro.slides.length - 1, this._index + delta));
        if (next === this._index) return;
        this._index = next;
        this._render();
    }

    /** Draw the current slide, the dots, and the buttons for where we are. */
    _render() {
        const { diagram, slideTitle, slideBody, position, dots, backBtn, nextBtn, offerBtn } = this._els;
        const slides = this._intro.slides;
        const slide = slides[this._index];
        let picture = null;
        if (typeof slide.render === 'function') {
            try {
                picture = slide.render();
            } catch (error) {
                // A broken diagram must not take the words with it.
                console.error(`Plugin intro '${this._intro.pluginId}': slide ${this._index + 1} failed to draw`, error);
            }
        }
        diagram.replaceChildren(...(picture instanceof HTMLElement ? [picture] : []));
        diagram.classList.toggle(DOM_CLASSES.HIDDEN, !(picture instanceof HTMLElement));
        slideTitle.textContent = getLabel(this._slideKey(slide, 'titleKey'));
        slideBody.textContent = getLabel(this._slideKey(slide, 'bodyKey'));
        position.textContent = getLabel('taskOptions.pluginIntroPosition', { vars: { current: this._index + 1, total: slides.length } });
        [...dots.children].forEach((dot, i) => dot.classList.toggle(DOM_CLASSES.ACTIVE, i === this._index));

        const last = this._index === slides.length - 1;
        const focusWasOnBack = document.activeElement === backBtn;
        const focusWasOnNext = document.activeElement === nextBtn;
        backBtn.classList.toggle(DOM_CLASSES.HIDDEN, this._index === 0);
        nextBtn.textContent = getLabel(last ? 'button.gotIt' : 'button.next');
        // An offer has no "Got it": its last slide ends in the two answers.
        const nextHidden = !!offerBtn && last;
        nextBtn.classList.toggle(DOM_CLASSES.HIDDEN, nextHidden);
        // A button that disappears must not take the keyboard with it.
        if (focusWasOnNext && nextHidden) offerBtn.focus({ focusVisible: false });
        else if (focusWasOnBack && this._index === 0) (nextHidden ? offerBtn : nextBtn).focus({ focusVisible: false });
    }

    /**
     * A slide's title or text key: the key itself, or the one its function
     * picks now (the plugin's wording for the user's setup). A throwing
     * function gets no text rather than breaking the dialog.
     * @param {Object} slide
     * @param {'titleKey'|'bodyKey'} field
     * @returns {string}
     */
    _slideKey(slide, field) {
        if (typeof slide[field] !== 'function') return slide[field];
        try {
            const key = slide[field]();
            return typeof key === 'string' ? key : '';
        } catch (error) {
            console.error(`Plugin intro '${this._intro.pluginId}': slide ${this._index + 1} could not choose its text`, error);
            return '';
        }
    }

    /**
     * Close the introduction and remove every listener it added.
     * @param {boolean} [accepted=false] - True when the offer's button closed it
     */
    close(accepted = false) {
        const dialog = this.dialog;
        if (!dialog) return;
        this._handlers.forEach(([el, type, fn]) => el.removeEventListener(type, fn));
        this._handlers = [];
        dialog._previousFocus?.focus?.({ focusVisible: false });
        if (dialog.open) dialog.close();
        dialog.remove();
        this.dialog = null;
        this._intro = null;
        this._els = null;
        const resolve = this._resolveClosed;
        this._resolveClosed = null;
        resolve?.(accepted === true);
    }

    /** Boot retry / teardown. */
    destroy() {
        this.close();
    }
}

export const pluginIntroDialog = new PluginIntroDialog();
