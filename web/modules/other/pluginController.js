/**
 * Plugin Controller — the user's plugin choices, and turning them into running code.
 *
 * This is the small, always-loaded part of the plugin feature. It knows the
 * catalog (pluginCatalog.js) and the stored choices (the document's `plugins`
 * section, pluginData.js); the plugin system itself (basicPluginSystem.js) and
 * every plugin module stay deferred and are fetched only when a plugin is
 * actually turned on. For an install with no plugin, boot costs one read of
 * `state.plugins`.
 *
 * Two separate choices are stored per plugin (plan §3):
 * - added on this device        → `requestedEnabled`
 * - shown in a given routine    → `enabledRoutineIds`
 * Removing a plugin clears the first and keeps everything else, including its
 * data and the routines it was shown in. Nothing here deletes plugin data.
 *
 * A plugin whose catalog entry says `defaultButton` is, once added, one of a
 * routine's default task buttons: a routine created afterwards shows it
 * (watchNewRoutines) and Default turns it back on (applyDefaultButtons). Both
 * read `requestedEnabled`, so a removed plugin is no longer a default.
 *
 * @module other/pluginController
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { LIMITS } from '../core/constants.js';
import { getActiveRoutineId, getRoutines } from '../utils/cycleMode.js';
import { getPluginNamespace, getPluginSetting, setPluginNamespace } from '../utils/pluginData.js';
import { getCatalogEntry, getPluginSettingDefinitions, isPluginSettingValue, listAvailablePlugins, pluginSettingType, PLUGIN_RESULT, PLUGIN_SETTING_TYPES } from './pluginCatalog.js';

/**
 * Options for every AppState write of the plugins section. `system` tells the
 * undo wrapper (undoRedoManager.wrapAppStateForUndo) not to take a snapshot:
 * plugin data is outside what Undo restores, so a snapshot here would be a
 * step that undoes nothing.
 */
const PLUGIN_WRITE = Object.freeze({ system: true });

const di = createDIModule('PluginController', {
    AppState: required(),
    // Loads the deferred plugin system and plugin modules on demand.
    ensureModuleLoaded: required(),
    appInit: optional(null),
    // Redraws the task list so plugin buttons appear or disappear.
    renderTaskList: optional(null)
});

export const setPluginControllerDependencies = di.setDependencies;

/** The deferred module that holds the PluginManager. */
const PLUGIN_SYSTEM_MODULE = 'basicPluginSystem';

/** This controller's AppState subscription (watchNewRoutines). */
const NEW_ROUTINE_SUBSCRIPTION_KEY = 'pluginController.newRoutines';

/**
 * Routines that first appear in `newState` and were created just now: made,
 * imported or duplicated by the user, each of which stamps createdAt. A
 * routine brought back by a restore keeps its old createdAt and is left out,
 * so a restore never changes where a plugin shows.
 * @param {Object|null} oldState
 * @param {Object|null} newState
 * @param {number} now
 * @returns {string[]}
 */
function justCreatedRoutineIds(oldState, newState, now) {
    const before = getRoutines(oldState);
    const after = getRoutines(newState);
    if (!before || !after) return [];
    return Object.keys(after).filter(id => !Object.prototype.hasOwnProperty.call(before, id)
        && typeof after[id]?.createdAt === 'number'
        && now - after[id].createdAt <= LIMITS.NEW_ROUTINE_MAX_AGE_MS);
}

export class PluginController {
    /**
     * @param {Object} [options]
     * @param {ReadonlyArray<Object>} [options.catalog] - Replace the catalog (tests)
     */
    constructor(options = {}) {
        this._catalogOptions = options.catalog ? { catalog: options.catalog, devHost: true } : undefined;
        /** @type {Set<string>} Plugins this controller has running */
        this._active = new Set();
        /** @type {Map<string, Promise<void>>} Activations in flight, by plugin id */
        this._activating = new Map();
        /** @type {Function|null} The AppState subscriber, while watching for new routines */
        this._onStateChange = null;
    }

    get deps() {
        return di.resolve();
    }

    /**
     * One row per plugin this build offers: what Customize Task Buttons lists,
     * and the settings Personalization offers for the added ones.
     * @param {string} routineId - The routine being customized
     * @returns {Array<{id: string, icon: string, nameKey: string, descriptionKey: string,
     *   added: boolean, defaultButton: boolean, shownInRoutine: boolean, newerData: boolean,
     *   settings: Array<{id: string, labelKey: string, descriptionKey: string, place: string,
     *     defaultValue: boolean, value: boolean}>}>}
     *   `settings` holds the plugin's on/off settings with the user's current
     *   choice (the catalog default until one is made) and where each is
     *   offered (PLUGIN_SETTING_PLACES).
     */
    listPlugins(routineId) {
        const state = this.deps.AppState.get();
        return listAvailablePlugins(this._catalogOptions).map(entry => {
            const ns = getPluginNamespace(state, entry.id);
            const added = !!ns && ns.requestedEnabled === true;
            return {
                id: entry.id,
                icon: entry.icon,
                nameKey: entry.nameKey,
                descriptionKey: entry.descriptionKey,
                added,
                defaultButton: entry.defaultButton === true,
                systemNoticeNoteKey: typeof entry.systemNoticeNoteKey === 'string' ? entry.systemNoticeNoteKey : null,
                shownInRoutine: added && ns.enabledRoutineIds.includes(routineId),
                newerData: !!ns && ns.dataVersion > entry.dataVersion,
                settings: getPluginSettingDefinitions(entry).map(setting => {
                    const type = pluginSettingType(setting);
                    const defaultValue = type === PLUGIN_SETTING_TYPES.LENGTH ? setting.default : setting.default === true;
                    const stored = getPluginSetting(state, entry.id, setting.id, defaultValue);
                    return {
                        id: setting.id,
                        type,
                        labelKey: setting.labelKey,
                        descriptionKey: setting.descriptionKey,
                        place: setting.place,
                        groupKey: setting.groupKey || null,
                        groupIcon: setting.groupIcon || null,
                        defaultValue,
                        // A stored value the setting cannot hold reads as its default.
                        value: isPluginSettingValue(setting, stored) ? stored : defaultValue,
                        ...(type === PLUGIN_SETTING_TYPES.LENGTH ? { min: setting.min, max: setting.max, hintKey: setting.hintKey || null } : {})
                    };
                })
            };
        });
    }

    /**
     * @param {string} pluginId
     * @returns {boolean} True while the plugin's code is running here
     */
    isActive(pluginId) {
        return this._active.has(pluginId);
    }

    /**
     * A plugin's introduction before it is added, for the announcement to
     * returning users (ui/pluginAnnouncement.js). Loads the plugin's module
     * (a file of this build, like any other) and asks its definition for the
     * slides; nothing is registered, enabled or stored. A plugin without a
     * `describeIntro` has none to show here.
     * @param {string} pluginId
     * @returns {Promise<{pluginId: string, slides: Array<Object>}|null>}
     */
    async previewIntro(pluginId) {
        const entry = getCatalogEntry(pluginId, this._catalogOptions);
        if (!entry) return null;
        try {
            const definition = await this.deps.ensureModuleLoaded(entry.moduleName);
            if (!definition || definition.id !== entry.id || typeof definition.describeIntro !== 'function') return null;
            const intro = definition.describeIntro(() => this.deps.AppState.get());
            return intro && Array.isArray(intro.slides) ? { pluginId: entry.id, slides: intro.slides } : null;
        } catch (error) {
            console.error(`Plugin ${pluginId}: its introduction could not be loaded`, error);
            return null;
        }
    }

    /**
     * Add a plugin to this device and show it in one routine. Adding it again
     * keeps the routines it was shown in before.
     * @param {string} pluginId
     * @param {string} routineId - The routine the user added it from
     * @returns {Promise<string>} One of PLUGIN_RESULT
     */
    async addPlugin(pluginId, routineId) {
        const entry = getCatalogEntry(pluginId, this._catalogOptions);
        if (!entry) return PLUGIN_RESULT.UNKNOWN;

        const before = getPluginNamespace(this.deps.AppState.get(), pluginId);
        if (before && before.dataVersion > entry.dataVersion) return PLUGIN_RESULT.NEWER_DATA;
        const wasRequested = !!before && before.requestedEnabled === true;

        let saved = false;
        await this.deps.AppState.update(state => {
            const ns = getPluginNamespace(state, pluginId);
            const shownIn = new Set(ns ? ns.enabledRoutineIds : []);
            if (routineId) shownIn.add(routineId);
            saved = setPluginNamespace(state, pluginId, {
                lastUsedPluginVersion: entry.version,
                dataVersion: entry.dataVersion,
                data: null,
                ...ns,
                requestedEnabled: true,
                enabledRoutineIds: [...shownIn]
            });
        }, true, PLUGIN_WRITE);
        if (!saved) return PLUGIN_RESULT.NOT_SAVED;

        try {
            await this._activate(entry);
        } catch (error) {
            console.error(`Plugin ${pluginId} could not be started`, error);
            // The UI must not say "added" for a plugin that is not running.
            if (!wasRequested) await this._setRequested(pluginId, false);
            return PLUGIN_RESULT.LOAD_FAILED;
        }

        await this._redraw();
        return PLUGIN_RESULT.OK;
    }

    /**
     * Remove a plugin from this device: its controls disappear everywhere.
     * Its data, and the routines it was shown in, are kept.
     * @param {string} pluginId
     * @returns {Promise<string>} One of PLUGIN_RESULT
     */
    async removePlugin(pluginId) {
        if (!getPluginNamespace(this.deps.AppState.get(), pluginId)) return PLUGIN_RESULT.NOT_ADDED;
        const saved = await this._setRequested(pluginId, false);
        if (!saved) return PLUGIN_RESULT.NOT_SAVED;
        await this._deactivate(pluginId);
        await this._redraw();
        return PLUGIN_RESULT.OK;
    }

    /**
     * Show or hide an added plugin's controls in one routine.
     * @param {string} pluginId
     * @param {string} routineId
     * @param {boolean} shown
     * @returns {Promise<string>} One of PLUGIN_RESULT
     */
    async setShownInRoutine(pluginId, routineId, shown) {
        const current = getPluginNamespace(this.deps.AppState.get(), pluginId);
        if (!current || current.requestedEnabled !== true || !routineId) return PLUGIN_RESULT.NOT_ADDED;

        let saved = false;
        await this.deps.AppState.update(state => {
            const ns = getPluginNamespace(state, pluginId);
            if (!ns) return;
            const shownIn = new Set(ns.enabledRoutineIds);
            if (shown) shownIn.add(routineId);
            else shownIn.delete(routineId);
            saved = setPluginNamespace(state, pluginId, { ...ns, enabledRoutineIds: [...shownIn] });
        }, true, PLUGIN_WRITE);
        if (!saved) return PLUGIN_RESULT.NOT_SAVED;

        await this._redraw();
        return PLUGIN_RESULT.OK;
    }

    /**
     * Change one of an added plugin's settings (the ones its catalog entry
     * lists): on or off for a switch, whole seconds in range for a length. Applies everywhere the plugin is shown, not per routine.
     * The plugin hears about it as an ordinary state change and redraws.
     * @param {string} pluginId
     * @param {string} settingId
     * @param {boolean|number} value
     * @returns {Promise<string>} One of PLUGIN_RESULT
     */
    async setSetting(pluginId, settingId, value) {
        const entry = getCatalogEntry(pluginId, this._catalogOptions);
        const setting = getPluginSettingDefinitions(entry).find(s => s.id === settingId);
        if (!setting || !isPluginSettingValue(setting, value)) return PLUGIN_RESULT.UNKNOWN;
        const current = getPluginNamespace(this.deps.AppState.get(), pluginId);
        if (!current || current.requestedEnabled !== true) return PLUGIN_RESULT.NOT_ADDED;

        let saved = false;
        await this.deps.AppState.update(state => {
            const ns = getPluginNamespace(state, pluginId);
            if (!ns) return;
            saved = setPluginNamespace(state, pluginId, { ...ns, settings: { ...ns.settings, [settingId]: value } });
        }, true, PLUGIN_WRITE);
        if (!saved) return PLUGIN_RESULT.NOT_SAVED;

        await this._redraw();
        return PLUGIN_RESULT.OK;
    }

    /**
     * Bring the running plugins in line with the stored document: start every
     * plugin it asks for and this build offers, stop any that it no longer
     * asks for. Runs after boot and again after an in-place restore or import
     * replaces the document. A plugin that cannot start is logged and left
     * requested: its data is untouched and the next run tries again.
     * @returns {Promise<string[]>} Ids that are running afterwards
     */
    async syncWithState() {
        const state = this.deps.AppState.get();
        // First run: there is no document yet, so nothing can be requested.
        if (!state) return [];

        const wanted = listAvailablePlugins(this._catalogOptions).filter(entry => {
            const ns = getPluginNamespace(state, entry.id);
            return !!ns && ns.requestedEnabled === true && ns.dataVersion <= entry.dataVersion;
        });
        const wantedIds = new Set(wanted.map(entry => entry.id));
        const toStop = [...this._active].filter(id => !wantedIds.has(id));
        const toStart = wanted.filter(entry => !this._active.has(entry.id));
        if (toStop.length === 0 && toStart.length === 0) return [...this._active];

        for (const id of toStop) await this._deactivate(id);

        const started = [];
        for (const entry of toStart) {
            try {
                await this._activate(entry);
                started.push(entry.id);
            } catch (error) {
                console.error(`Plugin ${entry.id} could not be started`, error);
            }
        }

        // The task list was drawn before this ran. Redraw if a plugin stopped,
        // or one that the open routine shows has just started.
        const now = this.deps.AppState.get();
        const activeRoutineId = getActiveRoutineId(now);
        const startedVisible = started.some(id => {
            const ns = getPluginNamespace(now, id);
            return !!ns && ns.enabledRoutineIds.includes(activeRoutineId);
        });
        if (toStop.length > 0 || startedVisible) await this._redraw();
        return [...this._active];
    }

    /**
     * Default in Customize Task Buttons, for the plugin rows: each added plugin
     * is shown in the routine if its catalog entry makes it a default button,
     * and hidden if not. A plugin that is not added is left alone.
     * @param {string} routineId
     * @returns {Promise<boolean>} True when a plugin's place changed
     */
    async applyDefaultButtons(routineId) {
        if (!routineId) return false;
        let changed = false;
        await this.deps.AppState.update(state => {
            for (const entry of listAvailablePlugins(this._catalogOptions)) {
                const ns = getPluginNamespace(state, entry.id);
                if (!ns || ns.requestedEnabled !== true) continue;
                const shownIn = new Set(ns.enabledRoutineIds);
                const shown = entry.defaultButton === true;
                if (shownIn.has(routineId) === shown) continue;
                if (shown) shownIn.add(routineId);
                else shownIn.delete(routineId);
                changed = setPluginNamespace(state, entry.id, { ...ns, enabledRoutineIds: [...shownIn] }) || changed;
            }
        }, true, PLUGIN_WRITE);
        if (changed) await this._redraw();
        return changed;
    }

    /**
     * Show each added default-button plugin in the routines the user creates
     * from now on. The subscriber only notices (it runs inside the update that
     * made the routine) and writes afterwards, as its own system write.
     * Another tab's adopted save is left alone: that tab made the routine and
     * wrote its own choice.
     * @returns {void}
     */
    watchNewRoutines() {
        if (this._onStateChange) return;
        this._onStateChange = (newState, oldState, meta) => {
            if (meta?.external) return;
            const routineIds = justCreatedRoutineIds(oldState, newState, Date.now());
            if (routineIds.length === 0) return;
            const wanted = listAvailablePlugins(this._catalogOptions).filter(entry => {
                if (entry.defaultButton !== true) return false;
                const ns = getPluginNamespace(newState, entry.id);
                return !!ns && ns.requestedEnabled === true;
            });
            if (wanted.length === 0) return;
            queueMicrotask(() => {
                this._showInNewRoutines(wanted, routineIds)
                    .catch(error => console.error('Plugin controller: could not show plugins in a new routine', error));
            });
        };
        this.deps.AppState.subscribe(NEW_ROUTINE_SUBSCRIPTION_KEY, this._onStateChange);
    }

    /**
     * Boot-retry teardown (moduleLoader.destroyAllModules). The retry builds a
     * new plugin system; forget what this one had running so it starts again.
     */
    destroy() {
        if (this._onStateChange) {
            this.deps.AppState.unsubscribe(NEW_ROUTINE_SUBSCRIPTION_KEY, this._onStateChange);
            this._onStateChange = null;
        }
        this._active.clear();
        this._activating.clear();
    }

    // ------------------------------------------------------------------

    /**
     * Load the plugin system and the plugin's module, register and enable it.
     * Concurrent calls for the same plugin share one activation.
     * @param {Object} entry - Catalog entry
     * @returns {Promise<void>}
     * @private
     */
    _activate(entry) {
        if (this._active.has(entry.id)) return Promise.resolve();
        const inFlight = this._activating.get(entry.id);
        if (inFlight) return inFlight;

        const run = (async () => {
            const ensure = this.deps.ensureModuleLoaded;
            const manager = await ensure(PLUGIN_SYSTEM_MODULE);
            if (!manager || typeof manager.definePlugin !== 'function') {
                throw new Error('The plugin system could not be loaded');
            }
            if (!manager.plugins.has(entry.id)) {
                const definition = await ensure(entry.moduleName);
                if (!definition || definition.id !== entry.id) {
                    throw new Error(`Module '${entry.moduleName}' did not return the '${entry.id}' plugin`);
                }
                await manager.register(manager.definePlugin({ ...definition, version: entry.version }));
            }
            if (!(await manager.enable(entry.id))) {
                throw new Error(`Plugin '${entry.id}' failed to load`);
            }
            this._active.add(entry.id);
        })();

        this._activating.set(entry.id, run);
        const done = () => { this._activating.delete(entry.id); };
        run.then(done, done);
        return run;
    }

    /**
     * Stop a running plugin. The manager runs its cleanups, which removes its
     * task buttons from the registry.
     * @param {string} pluginId
     * @returns {Promise<void>}
     * @private
     */
    async _deactivate(pluginId) {
        // An activation still in flight must finish first, or it would switch
        // the plugin back on after this returns.
        const inFlight = this._activating.get(pluginId);
        if (inFlight) await inFlight.catch(() => {});
        if (!this._active.has(pluginId)) return;
        const manager = await this.deps.ensureModuleLoaded(PLUGIN_SYSTEM_MODULE);
        if (manager) await manager.disable(pluginId);
        this._active.delete(pluginId);
    }

    /**
     * @param {string} pluginId
     * @param {boolean} requested
     * @returns {Promise<boolean>} True when it was stored
     * @private
     */
    async _setRequested(pluginId, requested) {
        let saved = false;
        await this.deps.AppState.update(state => {
            const ns = getPluginNamespace(state, pluginId);
            if (!ns) return;
            saved = setPluginNamespace(state, pluginId, { ...ns, requestedEnabled: requested });
        }, true, PLUGIN_WRITE);
        return saved;
    }

    /**
     * @param {Array<Object>} entries - Catalog entries of added default-button plugins
     * @param {string[]} routineIds - Routines just created
     * @returns {Promise<void>}
     * @private
     */
    async _showInNewRoutines(entries, routineIds) {
        let changed = false;
        await this.deps.AppState.update(state => {
            for (const entry of entries) {
                const ns = getPluginNamespace(state, entry.id);
                // Removed in the meantime: no longer a default.
                if (!ns || ns.requestedEnabled !== true) continue;
                const shownIn = new Set(ns.enabledRoutineIds);
                const before = shownIn.size;
                routineIds.forEach(id => { if (getRoutines(state)?.[id]) shownIn.add(id); });
                if (shownIn.size === before) continue;
                changed = setPluginNamespace(state, entry.id, { ...ns, enabledRoutineIds: [...shownIn] }) || changed;
            }
        }, true, PLUGIN_WRITE);
        if (changed && routineIds.includes(getActiveRoutineId(this.deps.AppState.get()))) await this._redraw();
    }

    /** @private */
    async _redraw() {
        const render = this.deps.renderTaskList;
        if (typeof render === 'function') await render();
    }
}

let pluginController = null;

/**
 * Module-loader entry point. Starts the plugins the stored document asks for
 * once the app is ready; with none requested that is a single state read and
 * the plugin system is never fetched.
 * @param {Object} [dependencies]
 * @returns {PluginController}
 */
export function initPluginController(dependencies = {}) {
    setPluginControllerDependencies(dependencies);
    if (pluginController) return pluginController;
    pluginController = new PluginController();

    const controller = pluginController;
    controller.watchNewRoutines();
    const sync = () => {
        controller.syncWithState().catch(error => console.error('Plugin controller: could not sync plugins', error));
    };
    // 'afterApp' runs when boot finishes and again after an in-place restore or
    // import re-initialises the app (the same hook reminders re-arm from).
    // appInit awaits its hooks, so the sync is started, not awaited: loading
    // plugin code must never hold up app-ready.
    const appInit = controller.deps.appInit;
    if (appInit && typeof appInit.addHook === 'function') {
        appInit.addHook('afterApp', sync);
        if (typeof appInit.isAppReady === 'function' && appInit.isAppReady()) sync();
    }

    return pluginController;
}

export { pluginController };
