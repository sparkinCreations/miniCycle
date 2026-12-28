/**
 * pluginsWindow.js — the Plugins window: main menu → Rewards & Extras → Plugins.
 *
 * One card per plugin this build offers (other/pluginCatalog.js): its name,
 * what it does, whether it is added, and what can be done with it — Add, or
 * once added: show it in this routine, How it works, its Settings (where its
 * switches live, e.g. Personalization → Layout) and Remove.
 *
 * It is the same choice Customize Task Buttons offers in its Plugins section,
 * in a place people can find without knowing that window. Both read the
 * plugins from the plugin controller and change them through
 * ui/pluginActions.js, so they always agree and say the same things.
 *
 * Built like the app's other self-made dialogs (ui/pluginIntroDialog.js,
 * features/tipArchive.js): the modal frame (.modal > .modal-content
 * .has-corner-logo, a .close-bar at the end), labels from getLabel(), buttons
 * from the button system, every listener on the dialog removed when it closes.
 * The menu button's listener is the one that lives for the app's life;
 * destroy() removes it.
 *
 * @module ui/pluginsWindow
 */
import { createDIModule, required, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_CLASSES, DOM_SELECTORS, PREFERENCES_SECTIONS, SETTINGS_SECTIONS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { getIcon, setIconText } from '../utils/icons.js';
import { getActiveRoutineId } from '../utils/cycleMode.js';
import { listAvailablePlugins, PLUGIN_RESULT, PLUGIN_SETTING_PLACES } from '../other/pluginCatalog.js';
import { getPluginIntro } from './pluginIntroRegistry.js';
import { PLUGIN_ACTION, applyPluginAction, openPluginIntro, closePluginIntro } from './pluginActions.js';
import { isClickOnNotification } from './modalUtils.js';

const di = createDIModule('PluginsWindow', {
    AppState: required(),
    showNotification: required(),
    safeAddEventListener: required(),
    // Instance accessors (moduleLoader depMappings: call them). pluginController
    // is the same phase, loaded first (manifest `after`); without it the menu
    // item stays hidden — the window has nothing to offer.
    pluginController: optional(null),
    // For a plugin's Settings and Layout buttons: the window that holds its
    // switches, opened on their section (SETTING_PLACES below).
    // preferencesManager is an instance accessor; openSettingsModal a function.
    preferencesManager: optional(null),
    openSettingsModal: optional(null),
    hideMainMenu: optional(null)
});

export const setPluginsWindowDependencies = di.setDependencies;

/** The window's own card actions, beside Add / Remove / Show / Hide (PLUGIN_ACTION). */
const WINDOW_ACTION = Object.freeze({ INTRO: 'intro', SETTINGS: 'settings' });

/** The windows a card's settings buttons open (SETTING_PLACES, _opener). */
const SETTING_WINDOW = Object.freeze({ SETTINGS: 'settings', PREFERENCES: 'preferences' });

/**
 * Each place a plugin setting can live (PLUGIN_SETTING_PLACES), as a card
 * button: the window it opens, the section, and the button's words. In this
 * order on the card, one button per place the plugin has switches in.
 */
const SETTING_PLACES = Object.freeze([
    Object.freeze({ place: PLUGIN_SETTING_PLACES.SETTINGS, opens: SETTING_WINDOW.SETTINGS, section: SETTINGS_SECTIONS.BEHAVIOR,
        labelKey: 'taskOptions.pluginSettings', ariaKey: 'taskOptions.pluginSettingsAria' }),
    Object.freeze({ place: PLUGIN_SETTING_PLACES.LAYOUT, opens: SETTING_WINDOW.PREFERENCES, section: PREFERENCES_SECTIONS.LAYOUT,
        labelKey: 'taskOptions.pluginLayout', ariaKey: 'taskOptions.pluginLayoutAria' })
]);

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function button(classes, text, data) {
    const node = el('button', classes, text);
    node.type = 'button';
    Object.assign(node.dataset, data);
    return node;
}

export class PluginsWindow {
    constructor() {
        this.dialog = null;
        this._handlers = [];
        this._menuButton = null;
        this._onMenuClick = () => this.open();
        this._busy = false;
    }

    get deps() {
        return di.resolve();
    }

    /** @returns {Object|null} The plugin controller, once Phase 7 has made it */
    _controller() {
        const get = this.deps.pluginController;
        return typeof get === 'function' ? get() || null : null;
    }

    /** @returns {Object|null} Personalization (preferencesManager) */
    _preferences() {
        const get = this.deps.preferencesManager;
        return typeof get === 'function' ? get() || null : null;
    }

    /**
     * The function that opens a place's window on a section, or null when that
     * window is not here (its card button is then left off).
     * @param {string} opens - One of SETTING_WINDOW
     * @returns {((section: string) => void)|null}
     */
    _opener(opens) {
        if (opens === SETTING_WINDOW.SETTINGS) {
            const openSettings = this.deps.openSettingsModal;
            return typeof openSettings === 'function' ? (section) => openSettings({ section }) : null;
        }
        const preferences = this._preferences();
        return preferences ? (section) => preferences.openModal({ section }) : null;
    }

    /** Wire the menu item, shown only when this build offers a plugin. */
    init() {
        const menuButton = document.getElementById(DOM_IDS.OPEN_PLUGINS_WINDOW);
        if (!menuButton) return;
        const offered = listAvailablePlugins().length > 0 && !!this._controller();
        menuButton.hidden = !offered;
        if (!offered) return;
        this._menuButton = menuButton;
        this.deps.safeAddEventListener(menuButton, 'click', this._onMenuClick);
    }

    /** @returns {string|null} The routine "Show in this routine" is about: the open one */
    _routineId() {
        return getActiveRoutineId(this.deps.AppState.get()) || null;
    }

    /** Open the window (an open one is drawn afresh). */
    open() {
        const controller = this._controller();
        if (!controller) return;
        this.deps.hideMainMenu?.();
        if (this.dialog) {
            this._render();
            return;
        }

        const dialog = document.createElement('dialog');
        dialog.id = DOM_IDS.PLUGINS_MODAL;
        dialog.className = DOM_CLASSES.MODAL;
        dialog.setAttribute('aria-labelledby', DOM_IDS.PLUGINS_MODAL_TITLE);

        const content = el('div', [DOM_CLASSES.MODAL_CONTENT, DOM_CLASSES.PLUGINS_WINDOW_CONTENT, DOM_CLASSES.HAS_CORNER_LOGO].join(' '));
        const title = el('h2');
        title.id = DOM_IDS.PLUGINS_MODAL_TITLE;
        setIconText(title, 'puzzle-piece', getLabel('taskOptions.pluginsWindowTitle'));
        const intro = el('p', DOM_CLASSES.PLUGINS_WINDOW_INTRO, getLabel('taskOptions.pluginsWindowIntro'));
        const list = el('ul', DOM_CLASSES.PLUGINS_WINDOW_LIST);
        const close = button(`${DOM_CLASSES.CLOSE_BAR} ${DOM_CLASSES.MODAL_CLOSE_BAR}`, getLabel('button.close'));
        content.append(title, intro, list, close);
        dialog.appendChild(content);
        document.body.appendChild(dialog);
        this.dialog = dialog;
        this._list = list;

        const on = (target, type, fn) => {
            target.addEventListener(type, fn);
            this._handlers.push([target, type, fn]);
        };
        on(close, 'click', () => this.close());
        on(list, 'click', (event) => this._onListClick(event));
        on(list, 'change', (event) => this._onListChange(event));
        // Escape fires 'cancel': route it through close() so every listener goes.
        on(dialog, 'cancel', (event) => { event.preventDefault(); this.close(); });
        // A click on the dialog element itself is the backdrop.
        on(dialog, 'click', (event) => {
            if (event.target === dialog && !isClickOnNotification(event)) this.close();
        });

        dialog._previousFocus = this._menuButton || document.activeElement;
        this._render();
        dialog.showModal();
        const first = list.querySelector(DOM_SELECTORS.PLUGIN_WINDOW_CONTROL);
        if (first) first.focus({ focusVisible: false });
    }

    /** Close the window and remove every listener it added. */
    close() {
        const dialog = this.dialog;
        if (!dialog) return;
        closePluginIntro();
        this._handlers.forEach(([target, type, fn]) => target.removeEventListener(type, fn));
        this._handlers = [];
        const previous = dialog._previousFocus;
        if (dialog.open) dialog.close();
        dialog.remove();
        this.dialog = null;
        this._list = null;
        // The menu item is hidden with the menu by now; focus goes to it only if it is still there to take it.
        if (previous && previous.isConnected && previous.offsetParent !== null) previous.focus({ focusVisible: false });
    }

    /** Draw one card per offered plugin from the stored state. */
    _render() {
        const controller = this._controller();
        if (!this._list || !controller) return;
        const routineId = this._routineId();
        const cards = controller.listPlugins(routineId).map(plugin => this._card(plugin, routineId));
        this._list.replaceChildren(...cards);
    }

    _card(plugin, routineId) {
        const name = getLabel(plugin.nameKey);
        const card = el('li', DOM_CLASSES.PLUGINS_WINDOW_CARD);
        card.dataset.pluginId = plugin.id;
        const nameId = `plugins-window-${plugin.id}-name`;
        const descId = `plugins-window-${plugin.id}-desc`;
        card.setAttribute('aria-labelledby', nameId);

        const head = el('div', DOM_CLASSES.PLUGINS_WINDOW_HEAD);
        const icon = el('span', DOM_CLASSES.ICON);
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = getIcon(plugin.icon);
        const heading = el('h3', DOM_CLASSES.PLUGINS_WINDOW_NAME, name);
        heading.id = nameId;
        const status = el('span', DOM_CLASSES.PLUGINS_WINDOW_STATUS,
            getLabel(plugin.added ? 'taskOptions.pluginAdded' : 'taskOptions.pluginNotAdded'));
        status.classList.toggle(DOM_CLASSES.PLUGINS_WINDOW_STATUS_ADDED, plugin.added);
        head.append(icon, heading, status);

        const desc = el('p', DOM_CLASSES.PLUGINS_WINDOW_DESC, getLabel(plugin.descriptionKey));
        desc.id = descId;
        card.append(head, desc);

        const compact = (variant) => `${DOM_CLASSES.BTN} ${variant} ${DOM_CLASSES.BTN_SM} ${DOM_CLASSES.BTN_COMPACT}`;
        const actions = el('div', DOM_CLASSES.PLUGINS_WINDOW_ACTIONS);
        if (!plugin.added) {
            const add = button(compact(DOM_CLASSES.BTN_PRIMARY), getLabel('taskOptions.pluginAdd'), { pluginAction: PLUGIN_ACTION.ADD });
            add.setAttribute('aria-label', getLabel('taskOptions.pluginAddAria', { vars: { name } }));
            add.setAttribute('aria-describedby', descId);
            actions.appendChild(add);
            card.appendChild(actions);
            return card;
        }

        if (routineId) {
            const show = el('label', DOM_CLASSES.PLUGINS_WINDOW_SHOW);
            const text = el('span', '', getLabel('taskOptions.pluginShowInRoutine'));
            const toggle = el('span', DOM_CLASSES.TOGGLE_SWITCH);
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = plugin.shownInRoutine;
            input.dataset.pluginToggle = plugin.id;
            input.setAttribute('aria-describedby', nameId);
            toggle.append(input, el('span', DOM_CLASSES.TOGGLE_SLIDER));
            show.append(text, toggle);
            card.appendChild(show);
        }

        if (getPluginIntro(plugin.id)) {
            const how = button(compact(DOM_CLASSES.BTN_SECONDARY), getLabel('taskOptions.pluginHowItWorks'), { pluginAction: WINDOW_ACTION.INTRO });
            how.setAttribute('aria-label', getLabel('taskOptions.pluginIntroAria', { vars: { name } }));
            actions.appendChild(how);
        }
        const places = new Set(plugin.settings.map(setting => setting.place));
        SETTING_PLACES.forEach(target => {
            if (!places.has(target.place) || !this._opener(target.opens)) return;
            const open = button(compact(DOM_CLASSES.BTN_SECONDARY), getLabel(target.labelKey),
                { pluginAction: WINDOW_ACTION.SETTINGS, opens: target.opens, section: target.section });
            open.setAttribute('aria-label', getLabel(target.ariaKey, { vars: { name } }));
            actions.appendChild(open);
        });
        const remove = button(compact(DOM_CLASSES.BTN_SECONDARY), getLabel('taskOptions.pluginRemove'), { pluginAction: PLUGIN_ACTION.REMOVE });
        remove.setAttribute('aria-label', getLabel('taskOptions.pluginRemoveAria', { vars: { name } }));
        actions.appendChild(remove);
        card.appendChild(actions);
        return card;
    }

    _onListClick(event) {
        const target = event.target instanceof Element ? event.target.closest(DOM_SELECTORS.PLUGIN_WINDOW_ACTION) : null;
        const card = target ? target.closest(`.${DOM_CLASSES.PLUGINS_WINDOW_CARD}`) : null;
        if (!target || !card) return;
        const pluginId = card.dataset.pluginId;
        const action = target.dataset.pluginAction;
        if (action === WINDOW_ACTION.INTRO) {
            openPluginIntro({ controller: this._controller(), AppState: this.deps.AppState, routineId: this._routineId(), pluginId });
        } else if (action === WINDOW_ACTION.SETTINGS) {
            const open = this._opener(target.dataset.opens);
            this.close();
            if (open) open(target.dataset.section);
        } else {
            this._change(pluginId, action);
        }
    }

    _onListChange(event) {
        const input = event.target;
        const pluginId = input && input.dataset ? input.dataset.pluginToggle : null;
        if (pluginId) this._change(pluginId, input.checked ? PLUGIN_ACTION.SHOW : PLUGIN_ACTION.HIDE);
    }

    /**
     * Apply one choice, redraw from the stored state, and put focus back on the
     * plugin's card (the pressed control is redrawn). A plugin just added is
     * introduced, the first time.
     */
    async _change(pluginId, action) {
        const controller = this._controller();
        if (!controller || this._busy) return;
        this._busy = true;
        const routineId = this._routineId();
        let result;
        try {
            result = await applyPluginAction({ controller, routineId, pluginId, action, notify: this.deps.showNotification });
        } finally {
            this._busy = false;
        }
        if (!this.dialog) return;
        this._render();
        const card = [...this._list.children].find(item => item.dataset.pluginId === pluginId);
        const focusTarget = card && (action === PLUGIN_ACTION.SHOW || action === PLUGIN_ACTION.HIDE
            ? card.querySelector(DOM_SELECTORS.PLUGIN_WINDOW_TOGGLE)
            : card.querySelector(DOM_SELECTORS.PLUGIN_WINDOW_CONTROL));
        if (focusTarget) focusTarget.focus({ focusVisible: false });
        if (action === PLUGIN_ACTION.ADD && result === PLUGIN_RESULT.OK) {
            await openPluginIntro({ controller, AppState: this.deps.AppState, routineId, pluginId, firstTimeOnly: true });
        }
    }

    /** Boot retry: close the window and let go of the menu item. */
    destroy() {
        this.close();
        if (this._menuButton) this._menuButton.removeEventListener('click', this._onMenuClick);
        this._menuButton = null;
    }
}

let instance = null;

/**
 * Module loader entry point (moduleManifests.js `pluginsWindow`).
 * @param {Object} dependencies
 * @returns {PluginsWindow}
 */
export function initPluginsWindow(dependencies = {}) {
    setPluginsWindowDependencies(dependencies);
    if (instance) instance.destroy();
    instance = new PluginsWindow();
    instance.init();
    return instance;
}
