/**
 * pluginActions.js — what happens when the user adds, removes, shows or hides
 * a plugin, and how its introduction is shown. Shared by the two places that
 * offer plugins: Customize Task Buttons (taskOptionsCustomizer.js, its Plugins
 * section) and the Plugins window (pluginsWindow.js, from the main menu).
 *
 * Both read the plugins from the plugin controller and both change them only
 * through these functions, so the two can never disagree: what one shows as
 * added, the other shows as added, and the same action gives the same
 * notification in either.
 *
 * Pure helpers: no DI, no module state. The callers pass in the controller,
 * AppState and notifier their own DI gave them. Imported statically by both
 * callers (it is not in moduleManifests.js).
 *
 * @module ui/pluginActions
 */
import { UI_TIMEOUTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { PLUGIN_RESULT } from '../other/pluginCatalog.js';
import { getPluginIntro } from './pluginIntroRegistry.js';
import { pluginIntroDialog } from './pluginIntroDialog.js';

/** The user's plugin actions. */
export const PLUGIN_ACTION = Object.freeze({ ADD: 'add', REMOVE: 'remove', SHOW: 'show', HIDE: 'hide' });

/**
 * Options for the write that remembers an introduction was shown: `system`
 * tells the undo wrapper not to take a snapshot (a seen flag is not something
 * Undo should step back through).
 */
const INTRO_SEEN_WRITE = Object.freeze({ system: true });

/**
 * Apply one plugin action through the controller and tell the user what
 * happened.
 * @param {Object} args
 * @param {Object} args.controller - other/pluginController.js
 * @param {string} args.routineId - The routine the action is for (Add shows it there; Show / Hide)
 * @param {string} args.pluginId
 * @param {string} args.action - One of PLUGIN_ACTION
 * @param {Function} [args.notify] - showNotification
 * @returns {Promise<string>} One of PLUGIN_RESULT
 */
export async function applyPluginAction({ controller, routineId, pluginId, action, notify }) {
    const entry = controller.listPlugins(routineId).find(plugin => plugin.id === pluginId);
    const name = entry ? getLabel(entry.nameKey) : pluginId;
    let result;
    try {
        if (action === PLUGIN_ACTION.ADD) result = await controller.addPlugin(pluginId, routineId);
        else if (action === PLUGIN_ACTION.REMOVE) result = await controller.removePlugin(pluginId);
        else result = await controller.setShownInRoutine(pluginId, routineId, action === PLUGIN_ACTION.SHOW);
    } catch (error) {
        console.error(`Plugin ${pluginId}: '${action}' failed`, error);
        result = PLUGIN_RESULT.NOT_SAVED;
    }

    const okMessage = {
        [PLUGIN_ACTION.ADD]: () => getLabel('notify.pluginAdded', { vars: { name } }),
        [PLUGIN_ACTION.REMOVE]: () => getLabel('notify.pluginRemoved', { vars: { name } }),
        [PLUGIN_ACTION.SHOW]: () => getLabel('notify.taskOptionEnabled', { vars: { option: name } }),
        [PLUGIN_ACTION.HIDE]: () => getLabel('notify.taskOptionDisabled', { vars: { option: name } })
    };
    if (typeof notify === 'function') {
        if (result === PLUGIN_RESULT.OK) {
            notify(okMessage[action](), 'info', UI_TIMEOUTS.NOTIFICATION_SHORT);
        } else if (result === PLUGIN_RESULT.NEWER_DATA) {
            notify(getLabel('notify.pluginNewerData', { vars: { name } }), 'warning', UI_TIMEOUTS.NOTIFICATION_LONG);
        } else if (result === PLUGIN_RESULT.LOAD_FAILED) {
            notify(getLabel('notify.pluginStartFailed', { vars: { name } }), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        } else {
            notify(getLabel('notify.pluginNotSaved'), 'error', UI_TIMEOUTS.NOTIFICATION_LONG);
        }
    }
    return result;
}

/**
 * Show a plugin's introduction (pluginIntroRegistry; Task Timer's three
 * slides). With firstTimeOnly, only if it has not been shown on this device
 * yet: settings.pluginIntrosSeen remembers it per plugin, and turning tour
 * prompts on clears that (guidedTourManager.enableTourPrompts), so the next
 * Add shows it again. "How it works" shows it any time.
 * @param {Object} args
 * @param {Object} args.controller - other/pluginController.js
 * @param {Object} args.AppState
 * @param {string} args.routineId
 * @param {string} args.pluginId
 * @param {boolean} [args.firstTimeOnly=false]
 * @returns {Promise<void>} Resolves when the introduction is closed (or was not shown)
 */
export async function openPluginIntro({ controller, AppState, routineId, pluginId, firstTimeOnly = false }) {
    const intro = getPluginIntro(pluginId);
    const entry = controller ? controller.listPlugins(routineId).find(plugin => plugin.id === pluginId) : null;
    if (!intro || !entry) return;
    const seen = AppState.get()?.settings?.pluginIntrosSeen;
    if (firstTimeOnly && seen && Object.prototype.hasOwnProperty.call(seen, pluginId)) return;
    await markPluginIntroSeen(AppState, pluginId);
    await pluginIntroDialog.open(intro, { nameKey: entry.nameKey, icon: entry.icon });
}

/**
 * Remember that a plugin's introduction was shown on this device
 * (settings.pluginIntrosSeen). Also called by the announcement to returning
 * users (pluginAnnouncement.js) when they add the plugin from it: they have
 * just read the same slides.
 * @param {Object} AppState
 * @param {string} pluginId
 * @returns {Promise<void>}
 */
export async function markPluginIntroSeen(AppState, pluginId) {
    await AppState.update(state => {
        if (!state.settings) state.settings = {};
        state.settings.pluginIntrosSeen = { ...(state.settings.pluginIntrosSeen || {}), [pluginId]: true };
    }, true, INTRO_SEEN_WRITE);
}

/** Close an introduction left open (the window that opened it is closing). */
export function closePluginIntro() {
    pluginIntroDialog.close();
}
