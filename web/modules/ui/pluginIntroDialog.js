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
     * @returns {Promise<void>}
     */
    open(intro, plugin) {
        this.close();
        this._intro = intro;
        this._index = 0;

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
        kicker.textContent = getLabel('taskOptions.pluginIntroKicker');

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
        nextBtn.className = `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_PRIMARY}`;
        actions.append(backBtn, nextBtn);

        // The frame's Close bar, as every information modal ends: a way out on
        // any slide, without Escape (phones have none).
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = `${DOM_CLASSES.CLOSE_BAR} ${DOM_CLASSES.MODAL_CLOSE_BAR}`;
        closeBtn.textContent = getLabel('button.close');

        content.append(title, kicker, stage, dots, actions, closeBtn);
        dialog.appendChild(content);
        document.body.appendChild(dialog);
        this.dialog = dialog;
        this._els = { diagram, slideTitle, slideBody, position, dots, backBtn, nextBtn };

        const on = (el, type, fn) => {
            el.addEventListener(type, fn);
            this._handlers.push([el, type, fn]);
        };
        on(closeBtn, 'click', () => this.close());
        on(backBtn, 'click', () => this._step(-1));
        on(nextBtn, 'click', () => {
            if (this._index >= this._intro.slides.length - 1) this.close();
            else this._step(1);
        });
        // Escape fires 'cancel': route it through close() so every listener goes.
        on(dialog, 'cancel', (event) => { event.preventDefault(); this.close(); });
        // A click on the dialog element itself is the backdrop.
        on(dialog, 'click', (event) => { if (event.target === dialog) this.close(); });
        // Arrow keys move between slides, as in the other carousels.
        on(dialog, 'keydown', (event) => {
            if (event.key === 'ArrowLeft') this._step(-1);
            else if (event.key === 'ArrowRight') this._step(1);
        });

        dialog._previousFocus = document.activeElement;
        dialog.showModal();
        this._render();
        nextBtn.focus({ focusVisible: false });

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
        const { diagram, slideTitle, slideBody, position, dots, backBtn, nextBtn } = this._els;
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
        backBtn.classList.toggle(DOM_CLASSES.HIDDEN, this._index === 0);
        nextBtn.textContent = getLabel(last ? 'button.gotIt' : 'button.next');
        // Back disappears on the first slide; keep the keyboard on the dialog.
        if (focusWasOnBack && this._index === 0) nextBtn.focus({ focusVisible: false });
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

    /** Close the introduction and remove every listener it added. */
    close() {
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
        resolve?.();
    }

    /** Boot retry / teardown. */
    destroy() {
        this.close();
    }
}

export const pluginIntroDialog = new PluginIntroDialog();
