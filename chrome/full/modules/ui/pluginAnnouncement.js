/**
 * pluginAnnouncement.js — tells a returning user, once, about a plugin that
 * arrived after they started using miniCycle.
 *
 * Every platform updates quietly (the Chrome extension most of all), so
 * someone who already has their routines never finds out a plugin exists
 * unless they happen to open Customize Task Buttons or the Plugins window.
 * A catalog entry that carries `announce: { since }` (other/pluginCatalog.js)
 * is therefore offered once, a moment after launch, in the plugin's own
 * introduction (ui/pluginIntroDialog.js, the same slides "How it works"
 * shows) with two ways out: Add, or Not now.
 *
 * WHO SEES IT (findPluginToAnnounce): someone whose document was created
 * before `since` (or is too old to say when), who is past their first run,
 * has not seen this announcement and has never added the plugin. A first-time user does not: the plugin was
 * already there when they started, and onboarding is not the moment.
 *
 * ONCE: `settings.pluginAnnouncementsSeen[pluginId]` is written before the
 * dialog opens, so it travels with a backup and never shows twice. It is NOT
 * written when the announcement could not be shown (another dialog is open,
 * the plugin's module would not load): the next launch tries again.
 *
 * Add turns the plugin on for the open routine through the same function the
 * two plugin lists use (ui/pluginActions.js), and remembers its introduction
 * as seen: the user has just read it. Not now says where to find it later.
 *
 * @module ui/pluginAnnouncement
 */
import { createDIModule, required, optional } from '../core/diBase.js';
import { DOM_SELECTORS, UI_TIMEOUTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { getActiveRoutineId } from '../utils/cycleMode.js';
import { wasPluginEverAdded } from '../utils/pluginData.js';
import { listAvailablePlugins, PLUGIN_RESULT } from '../other/pluginCatalog.js';
import { describePluginIntroProblem } from './pluginIntroRegistry.js';
import { pluginIntroDialog } from './pluginIntroDialog.js';
import { PLUGIN_ACTION, applyPluginAction, markPluginIntroSeen } from './pluginActions.js';

const di = createDIModule('PluginAnnouncement', {
    AppState: required(),
    showNotification: required(),
    // 'afterApp' is when the app is on screen; without it nothing is announced.
    appInit: optional(null),
    // Instance accessor (moduleLoader depMappings: call it). Same phase, loaded
    // first (manifest `after`); without it there is no plugin to announce.
    pluginController: optional(null),
    // modalManager's "is any of the app's modals open"; the self-made dialogs
    // it does not know are found as open <dialog> elements.
    isModalOpen: optional(null)
});

export const setPluginAnnouncementDependencies = di.setDependencies;

/**
 * Options for the write that remembers an announcement was shown: `system`
 * tells the undo wrapper not to take a snapshot (a seen flag is not something
 * Undo should step back through).
 */
const SEEN_WRITE = Object.freeze({ system: true });

/** The introduction dialog's wording when it is an announcement (pluginIntroDialog `offer`). */
const ANNOUNCEMENT_OFFER = Object.freeze({
    kickerKey: 'taskOptions.pluginAnnounceKicker',
    acceptKey: 'taskOptions.pluginAnnounceAdd',
    dismissKey: 'taskOptions.pluginAnnounceDismiss'
});

/**
 * The plugin to announce for this document, or null. With several, the newest
 * (one announcement per launch; the others wait for the next).
 * @param {Object|null} state - AppState.get()
 * @param {ReadonlyArray<Object>} [catalog] - Catalog entries offered here
 * @returns {Object|null} A catalog entry
 */
export function findPluginToAnnounce(state, catalog = listAvailablePlugins()) {
    if (!state || typeof state !== 'object') return null;
    const settings = state.settings && typeof state.settings === 'object' ? state.settings : {};
    // Still in their first run (the same test appInit uses): not returning yet.
    if (!settings.onboardingCompleted && !settings.firstRunWelcomeDismissed) return null;
    // Add shows the plugin in the open routine, so there has to be one.
    if (!getActiveRoutineId(state)) return null;
    // When the document was created. Every document a current build creates
    // carries it (first run, _ensureMetadata, the fallback state), and has for
    // over a year; one without it is older than any announcement.
    const createdAt = state.metadata ? state.metadata.createdAt : null;
    const startedAt = typeof createdAt === 'number' && Number.isFinite(createdAt) ? createdAt : 0;

    const seen = settings.pluginAnnouncementsSeen;
    const wasSeen = (id) => !!seen && typeof seen === 'object' && Object.prototype.hasOwnProperty.call(seen, id);
    const due = catalog.filter(entry => {
        const since = entry.announce ? entry.announce.since : null;
        if (typeof since !== 'number' || !Number.isFinite(since) || startedAt >= since) return false;
        // Added at some point (Remove keeps the namespace): they know it. Data
        // that only arrived in an imported routine file is not that.
        return !wasSeen(entry.id) && !wasPluginEverAdded(state, entry.id);
    });
    if (due.length === 0) return null;
    return due.reduce((newest, entry) => (entry.announce.since > newest.announce.since ? entry : newest));
}

export class PluginAnnouncement {
    /**
     * @param {Object} [options]
     * @param {ReadonlyArray<Object>} [options.catalog] - Replace the catalog (tests)
     */
    constructor(options = {}) {
        this._catalog = options.catalog || null;
        this._timer = null;
        this._showing = false;
    }

    get deps() {
        return di.resolve();
    }

    /** The plugin controller, or null when this build has none. */
    _controller() {
        const accessor = this.deps.pluginController;
        return typeof accessor === 'function' ? accessor() : null;
    }

    /**
     * True while something else has the screen: one of the app's modals, or
     * any open dialog (the self-made ones are not in the modal registry).
     * @returns {boolean}
     */
    _busy() {
        const anyModalOpen = this.deps.isModalOpen;
        if (typeof anyModalOpen === 'function' && anyModalOpen()) return true;
        return !!document.querySelector(DOM_SELECTORS.OPEN_DIALOG);
    }

    /**
     * Look once the app is on screen: at boot, and again after an in-place
     * restore or import re-initialises it (the restored document may be an
     * older one that has not seen the announcement).
     */
    init() {
        const appInit = this.deps.appInit;
        if (!appInit || typeof appInit.addHook !== 'function') return;
        appInit.addHook('afterApp', () => this.schedule());
        if (typeof appInit.isAppReady === 'function' && appInit.isAppReady()) this.schedule();
    }

    /** Look a moment from now, so launch messages and dialogs come first. */
    schedule() {
        this._clearTimer();
        this._timer = setTimeout(() => {
            this._timer = null;
            this.announce().catch(error => console.error('Plugin announcement: could not be shown', error));
        }, UI_TIMEOUTS.PLUGIN_ANNOUNCEMENT_DELAY);
    }

    /**
     * Show the announcement that is due, if any, and act on the answer.
     * @returns {Promise<boolean>} True when an announcement was shown
     */
    async announce() {
        if (this._showing) return false;
        const { AppState, showNotification } = this.deps;
        const controller = this._controller();
        if (!controller || typeof controller.previewIntro !== 'function') return false;
        const entry = findPluginToAnnounce(AppState.get(), this._catalog || listAvailablePlugins());
        if (!entry) return false;

        // Never on top of something else. Nothing is remembered, so the next launch tries again.
        if (this._busy()) return false;
        const intro = await controller.previewIntro(entry.id);
        if (!intro || describePluginIntroProblem(intro)) return false;
        // Loading the plugin's module took a moment: look again.
        if (this._busy() || !findPluginToAnnounce(AppState.get(), [entry])) return false;

        const routineId = getActiveRoutineId(AppState.get());
        this._showing = true;
        try {
            await AppState.update(state => {
                if (!state.settings) state.settings = {};
                state.settings.pluginAnnouncementsSeen = { ...(state.settings.pluginAnnouncementsSeen || {}), [entry.id]: true };
            }, true, SEEN_WRITE);

            const added = await pluginIntroDialog.open(intro, { nameKey: entry.nameKey, icon: entry.icon }, { offer: ANNOUNCEMENT_OFFER });
            if (!added) {
                showNotification(getLabel('notify.pluginAnnounceLater', { vars: { name: getLabel(entry.nameKey) } }), 'info', UI_TIMEOUTS.NOTIFICATION_LONG);
                return true;
            }
            const result = await applyPluginAction({ controller, routineId, pluginId: entry.id, action: PLUGIN_ACTION.ADD, notify: showNotification });
            // They have just read the introduction: adding it again later does not show it a second time.
            if (result === PLUGIN_RESULT.OK) await markPluginIntroSeen(AppState, entry.id);
            return true;
        } finally {
            this._showing = false;
        }
    }

    _clearTimer() {
        if (this._timer !== null) clearTimeout(this._timer);
        this._timer = null;
    }

    /** Boot retry / teardown: nothing left waiting, and no announcement left open. */
    destroy() {
        this._clearTimer();
        if (this._showing) pluginIntroDialog.close();
    }
}

let instance = null;

/**
 * Module loader entry point (moduleManifests.js `pluginAnnouncement`).
 * @param {Object} [dependencies]
 * @returns {PluginAnnouncement}
 */
export function initPluginAnnouncement(dependencies = {}) {
    setPluginAnnouncementDependencies(dependencies);
    if (instance) return instance;
    instance = new PluginAnnouncement();
    instance.init();
    return instance;
}

export { instance as pluginAnnouncement };
