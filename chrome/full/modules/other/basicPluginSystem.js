/**
 * ==========================================
 * 🔌 BASIC PLUGIN SYSTEM FOR MINICYCLE (DI-Pure)
 * ==========================================
 *
 * A lightweight plugin architecture that works with your existing modular structure.
 * This provides the foundation for extending miniCycle functionality.
 *
 * @module basicPluginSystem
 */

import { createDIModule, optional } from '../core/diBase.js';
import { getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import { getPluginNamespace, getPluginSetting, isValidPluginId, setPluginNamespace, getTaskPluginData, setTaskPluginData } from '../utils/pluginData.js';
import { syncTemplateFromTask } from '../recurring/recurringTemplate.js';
import { EXTENSION_NOTIFICATIONS, NOTICE_REPLAY_ACTIONS, SETTINGS_SECTIONS, SOUND_FILES, SYSTEM_NOTIFICATIONS } from '../core/constants.js';
import { isNativeApp, scheduleNativePluginNotice, cancelNativePluginNotice } from '../platform/capacitorBridge.js';
import { canScheduleExtensionNotifications, scheduleExtensionNotifications, cancelExtensionNotifications } from '../platform/extensionBridge.js';
import { postSystemNotification } from '../utils/systemNotifications.js';
import { registerTaskOption, refreshTaskOption } from '../task/taskOptionRegistry.js';
import { registerRoutineFooter, renderRoutineFooters } from '../ui/routineFooterRegistry.js';
import { registerHistoryTab, refreshHistoryTab, getHistoryTab } from '../features/historyTabRegistry.js';
import { registerHelpLine, refreshHelpLines, isHelpWindowOn } from '../ui/helpLineRegistry.js';
import { registerPluginIntro } from '../ui/pluginIntroRegistry.js';
import { registerPluginReset } from '../ui/pluginResetRegistry.js';
import { registerTaskNote, refreshTaskNote } from '../task/taskNoteRegistry.js';
import { derivePluginEvents, derivePluginVisibilityEvents, PLUGIN_EVENT, PLUGIN_EVENT_SOURCE } from './pluginEvents.js';

const di = createDIModule('BasicPluginSystem', {
    appInit: optional(null),
    showNotification: optional(null),
    AppState: optional(null),
    // Read at event time to tell a reset or an undo apart from a user action
    // (isResetting / isPerformingUndoRedo). Optional: without it every event
    // is reported with source 'user'.
    AppGlobalState: optional(null),
    // For host.confirm(): a plugin asks before it deletes its own data.
    showConfirmationModal: optional(null),
    // For host.choose(): a question with named answers that can be put off
    // (Task Timer's "keep running, or stop at 1:36 PM?").
    showChoiceModal: optional(null),
    // For host.openHistoryTab(): the History modal, opened on a plugin's tab.
    openHistoryModal: optional(null),
    // Settings on a section (settingsManager): host.openPluginSettings, a
    // plugin notice's way to Settings → Plugins.
    openSettingsModal: optional(null),
    // The Reminders window (reminders.js): a plugin notice's way to the
    // System Notifications switch (host.notify opensReminders).
    openRemindersModal: optional(null),
    // For host.playSound() / prepareSound(): features/soundEffects (later
    // phase; it follows Settings → Sound effects). Task Timer's ding at 0:00.
    playSound: optional(null),
    prepareSound: optional(null)
});

export const setBasicPluginSystemDependencies = di.setDependencies;

/**
 * Options for a plugin's AppState writes. `system` tells the undo wrapper
 * (undoRedoManager.wrapAppStateForUndo) not to take a snapshot: plugin data is
 * outside what Undo restores, so a snapshot here would be a step that undoes
 * nothing — and the timer writes on every Play and Pause.
 */
const PLUGIN_WRITE = Object.freeze({ system: true });

/** AppState subscription key used by the plugin host. */
const HOST_SUBSCRIPTION_KEY = 'pluginHost';

/** How many recent event ids the manager remembers to drop duplicates. */
const DISPATCHED_ID_MEMORY = 500;

/**
 * Simple Event Bus for Plugin Communication
 * Provides publish/subscribe messaging between plugins and the main app.
 */
class EventBus {
    constructor() {
        /** @type {Map<string, Function[]>} */
        this.listeners = new Map();
    }

    /**
     * Subscribe to an event
     * @param {string} event - Event name to listen for
     * @param {Function} callback - Handler called when event fires
     */
    on(event, callback) {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, []);
        }
        this.listeners.get(event).push(callback);
    }

    /**
     * Emit an event to all subscribers
     * @param {string} event - Event name to emit
     * @param {*} data - Data to pass to handlers
     */
    emit(event, data) {
        if (this.listeners.has(event)) {
            this.listeners.get(event).forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`Plugin event error for '${event}':`, error);
                }
            });
        }
    }

    /**
     * Unsubscribe from an event
     * @param {string} event - Event name
     * @param {Function} callback - Handler to remove
     */
    off(event, callback) {
        if (this.listeners.has(event)) {
            const callbacks = this.listeners.get(event);
            const index = callbacks.indexOf(callback);
            if (index > -1) {
                callbacks.splice(index, 1);
            }
        }
    }
}

/**
 * Base Plugin Class (DI-Pure)
 *
 * Integrated with AppInit for proper initialization timing.
 * All plugins automatically wait for core systems before loading.
 * Uses DI container for dependency access.
 */
class MiniCyclePlugin {
    constructor(name, version = '1.0.0') {
        this.name = name;
        this.version = version;
        this.enabled = false;
        this.initialized = false;
        /** @type {Function[]} Cleanups run by the manager whenever the plugin is disabled. */
        this._disposers = [];
        /**
         * What the plugin may do to the app, set by the manager on register()
         * (see PluginManager._createHost): read state, read and write its own
         * data, add a task button. Null until registered.
         * @type {Object|null}
         */
        this.host = null;
    }

    /**
     * Register a cleanup (remove a listener, clear a timer, drop a DOM node).
     * The manager runs every registered cleanup when the plugin is disabled —
     * even if onLoad() failed halfway or onUnload() throws — so a plugin cannot
     * leave listeners behind by forgetting its own teardown.
     * @param {Function} fn
     * @returns {Function} The same function, for convenience
     */
    addDisposer(fn) {
        if (typeof fn === 'function') this._disposers.push(fn);
        return fn;
    }

    /**
     * Run and forget every registered cleanup. Each runs in isolation.
     * @returns {number} How many cleanups threw
     */
    _runDisposers() {
        const disposers = this._disposers.splice(0);
        let failures = 0;
        // Reverse order: undo the most recent setup first.
        for (let i = disposers.length - 1; i >= 0; i--) {
            try {
                disposers[i]();
            } catch (error) {
                failures++;
                console.error(`Plugin ${this.name}: cleanup failed`, error);
            }
        }
        return failures;
    }

    /**
     * Receive a lifecycle event derived from an AppState change (see
     * pluginEvents.js for the types, payloads and order). Override in
     * subclasses. May return a Promise; a rejection is logged, never thrown
     * into the app.
     * @param {Object} _event
     */
    onEvent(_event) {}

    // Getter for accessing module-level deps via DI container
    get deps() {
        return di.resolve();
    }

    /**
     * Wait for core systems to be ready (AppState + cycle data)
     * Plugins should call this before accessing AppState or cycle data
     */
    async waitForCore() {
        if (this.deps.appInit) {
            await this.deps.appInit.waitForCore();
        } else {
            console.warn(`⚠️ AppInit not injected for plugin ${this.name}, may load before dependencies ready`);
        }
    }

    /**
     * Wait for full miniCycle app to be ready (all modules initialized)
     */
    async waitForApp() {
        if (this.deps.appInit) {
            await this.deps.appInit.waitForApp();
        } else {
            console.warn(`⚠️ AppInit not injected for plugin ${this.name}`);
        }
    }

    /**
     * Called when the plugin is enabled. Override in subclasses.
     * Automatically waits for core systems before proceeding.
     * @returns {Promise<void>}
     */
    async onLoad() {
        // ✅ Automatically wait for core systems before plugin loads
        await this.waitForCore();
    }

    /**
     * Called when the plugin is disabled. Override in subclasses.
     * @returns {Promise<void>}
     */
    async onUnload() {
    }

    /**
     * Called when a task is added. Override in subclasses.
     * @param {Object} task - The added task object
     */
    onTaskAdded(task) {}

    /**
     * Called when a task is completed. Override in subclasses.
     * @param {Object} task - The completed task object
     */
    onTaskCompleted(task) {}

    /**
     * Called when a task is deleted. Override in subclasses.
     * @param {Object} task - The deleted task object
     */
    onTaskDeleted(task) {}

    /**
     * Called when a cycle is completed. Override in subclasses.
     * @param {Object} cycle - The completed cycle data
     */
    onCycleCompleted(cycle) {}

    /**
     * Called when a cycle is reset. Override in subclasses.
     * @param {Object} cycle - The reset cycle data
     */
    onCycleReset(cycle) {}

    /**
     * Show a notification to the user
     * @param {string} message - Notification message
     * @param {string} [type='info'] - Notification type ('info', 'success', 'error', 'warning')
     */
    addNotification(message, type = 'info') {
        if (this.deps.showNotification) {
            this.deps.showNotification(message, type);
        }
    }

    /**
     * Get the current task list for the active routine
     * @returns {Object[]} Array of task objects
     */
    getCurrentTasks() {
        // NOTE: do not read tasks via the CORE_DEPS `getTaskList` — that shared
        // name is a DOM helper returning the #taskList ELEMENT, not a task array.
        if (this.deps.AppState?.get) {
            const state = this.deps.AppState.get();
            const activeCycleId = getActiveRoutineId(state);
            return getRoutine(state, activeCycleId)?.tasks || [];
        }
        return [];
    }

    /**
     * Get the current active cycle/routine data
     * @returns {Object|null} Cycle data object or null
     */
    getCurrentCycle() {
        if (this.deps.AppState?.get) {
            const state = this.deps.AppState.get();
            const activeCycleId = getActiveRoutineId(state);
            return getRoutine(state, activeCycleId) || null;
        }
        return null;
    }
}

// ---------------------------------------------------------------------------
// A plugin's scheduled system notice (host.scheduleSystemNotice)
// ---------------------------------------------------------------------------

/** The page timer of the notice on the web and desktop app (one, app-wide). */
let pageNoticeTimer = null;
/** The plugin whose notice is pending: a cancel from another leaves it. */
let noticeOwner = null;
/** That notice, kept while the switch is off so turning it on can hand it over. */
let pendingNotice = null;
/** Each plugin's cleanup that drops its notice when it is disabled. */
const noticeDisposers = new WeakMap();

function clearPageNotice() {
    if (pageNoticeTimer !== null) clearTimeout(pageNoticeTimer);
    pageNoticeTimer = null;
}

/**
 * Open Settings on its Plugins section, where the added plugins' settings
 * are: host.openPluginSettings, and the button of a notice that says
 * opensPluginSettings (host.notify).
 * @returns {boolean} False when Settings is not available
 */
function openPluginSettings() {
    const open = di.resolve().openSettingsModal;
    if (typeof open !== 'function') return false;
    return open({ section: SETTINGS_SECTIONS.PLUGINS }) !== false;
}

/**
 * Open the Reminders window, where the System Notifications switch is: the
 * button of a notice that says opensReminders (host.notify).
 * @returns {boolean} False when Reminders is not available
 */
function openReminders() {
    const open = di.resolve().openRemindersModal;
    if (typeof open !== 'function') return false;
    open();
    return true;
}

/**
 * The user's System Notifications switch (Reminders window,
 * state.customReminders.browserNotifications). One switch for everything
 * that reaches the notification center: a plugin's notice carries a task
 * name, which the switch's privacy notice is about. Until Dec 2026 a Timer
 * notice looked only at the permission, so someone who had turned the
 * switch off could still get one on their lock screen.
 * @returns {boolean}
 */
function systemNoticesOn() {
    const AppState = di.resolve().AppState;
    const state = AppState && typeof AppState.get === 'function' ? AppState.get() : null;
    return !!(state && state.customReminders && state.customReminders.browserNotifications === true);
}

/** Hand the pending notice to whatever delivers it here. */
async function deliverPendingNotice() {
    const notice = pendingNotice;
    if (!notice) return false;
    const { at, title, body } = notice;
    if (isNativeApp()) return scheduleNativePluginNotice({ at, title, body });
    if (canScheduleExtensionNotifications()) {
        return scheduleExtensionNotifications({
            kind: EXTENSION_NOTIFICATIONS.KINDS.PLUGIN, items: [{ at, title, body }],
            maxCount: 1, tag: SYSTEM_NOTIFICATIONS.TAG_PLUGIN
        });
    }
    clearPageNotice();
    if (typeof Notification === 'undefined' || typeof document === 'undefined') return false;
    pageNoticeTimer = setTimeout(() => {
        pageNoticeTimer = null;
        if (!document.hidden || Notification.permission !== 'granted' || !systemNoticesOn()) return;
        postSystemNotification({ title, body, tag: SYSTEM_NOTIFICATIONS.TAG_PLUGIN })
            .catch(error => console.warn('Plugin notice not shown:', error));
    }, Math.max(0, at - Date.now()));
    return true;
}

/** Take back a notice already handed over (the notice itself stays pending). */
async function withdrawNotice() {
    clearPageNotice();
    if (isNativeApp()) await cancelNativePluginNotice();
    else if (canScheduleExtensionNotifications()) await cancelExtensionNotifications(EXTENSION_NOTIFICATIONS.KINDS.PLUGIN);
}

/**
 * Hand a notice to whatever delivers it here (see host.scheduleSystemNotice),
 * while the System Notifications switch is on. Off, it is kept, and handed
 * over if the switch is turned on before it is due (syncSystemNoticeSwitch).
 * Never throws: a notice that cannot be scheduled is simply not shown.
 * @returns {Promise<boolean>} True when it was handed over
 */
async function scheduleSystemNotice(plugin, { at, title, body } = {}) {
    if (!Number.isFinite(at) || typeof title !== 'string') return false;
    noticeOwner = plugin;
    pendingNotice = { at, title, body: body || '' };
    const disposer = noticeDisposers.get(plugin);
    if (!disposer || !plugin._disposers.includes(disposer)) {
        const fresh = () => { cancelSystemNotice(plugin); };
        noticeDisposers.set(plugin, fresh);
        plugin.addDisposer(fresh);
    }
    try {
        if (!systemNoticesOn()) {
            await withdrawNotice();
            return false;
        }
        return await deliverPendingNotice();
    } catch (error) {
        console.warn('Plugin notice not scheduled:', error);
        return false;
    }
}

async function cancelSystemNotice(plugin) {
    if (noticeOwner !== plugin) return;
    noticeOwner = null;
    pendingNotice = null;
    try {
        await withdrawNotice();
    } catch (error) {
        console.warn('Plugin notice not cancelled:', error);
    }
}

/**
 * The switch changed: off takes back a notice already handed over, on hands
 * over one still to come. Called by the host's state listener.
 * @param {boolean} on
 */
async function syncSystemNoticeSwitch(on) {
    if (!pendingNotice) return;
    try {
        if (!on) await withdrawNotice();
        else if (pendingNotice.at > Date.now()) await deliverPendingNotice();
    } catch (error) {
        console.warn('Plugin notice not updated for the notifications switch:', error);
    }
}

/**
 * Plugin Manager — registers, enables, disables, and coordinates plugins.
 * Manages lifecycle and event hook dispatch for all registered plugins.
 */
class PluginManager {
    constructor() {
        /** @type {Map<string, MiniCyclePlugin>} */
        this.plugins = new Map();
        /** @type {EventBus} */
        this.eventBus = new EventBus();
        /** @type {Map<string, Array<{plugin: string, method: Function}>>} */
        this.hooks = new Map();

        // Plugin host — attached to AppState only while at least one plugin is
        // enabled, so an install with no plugin pays nothing.
        /** @type {Object|null} The AppState instance we subscribed to */
        this._hostAppState = null;
        /** @type {Object[]} Events derived but not yet delivered */
        this._eventQueue = [];
        this._flushScheduled = false;
        this._eventSeq = 0;
        /** @type {Set<string>} Recently delivered event ids (duplicate guard) */
        this._dispatchedIds = new Set();
        this._onStateChange = this._onStateChange.bind(this);

        this.initEventHooks();
    }

    /**
     * Initialize built-in event hook channels
     * @private
     */
    initEventHooks() {
        // These events will be triggered by the main app
        this.hooks.set('taskAdded', []);
        this.hooks.set('taskCompleted', []);
        this.hooks.set('taskDeleted', []);
        this.hooks.set('cycleCompleted', []);
        this.hooks.set('cycleReset', []);
    }

    /**
     * Register a plugin (does not enable it)
     * @param {MiniCyclePlugin} plugin - Plugin instance to register
     * @returns {Promise<boolean>} True if registered, false if already exists
     * @throws {Error} If plugin does not extend MiniCyclePlugin
     */
    async register(plugin) {
        if (!(plugin instanceof MiniCyclePlugin)) {
            throw new Error('Plugin must extend MiniCyclePlugin class');
        }

        if (this.plugins.has(plugin.name)) {
            console.warn(`Plugin ${plugin.name} already registered`);
            return false;
        }

        plugin.host = this._createHost(plugin);
        this.plugins.set(plugin.name, plugin);
        return true;
    }

    /**
     * Build a plugin from a plain definition instead of a subclass:
     *
     *   { id, version, onLoad(host), onUnload(host), onEvent(event, host) }
     *
     * This is how catalog plugins are written (pluginCatalog.js). A plugin
     * module is loaded through the module loader under a `?v=` URL, so it
     * cannot import MiniCyclePlugin from this file: it would get a second copy
     * of the module, and with it a second manager. A definition needs no
     * import at all — everything it may touch arrives as `host`.
     * The result still has to be register()ed and enable()d.
     * @param {Object} definition
     * @returns {MiniCyclePlugin}
     * @throws {Error} On an unusable definition
     */
    definePlugin(definition) {
        if (!definition || typeof definition !== 'object') {
            throw new Error('Plugin definition must be an object');
        }
        if (!isValidPluginId(definition.id)) {
            throw new Error('Plugin definition needs a valid id');
        }
        for (const hook of ['onLoad', 'onUnload', 'onEvent']) {
            if (definition[hook] !== undefined && typeof definition[hook] !== 'function') {
                throw new Error(`Plugin ${definition.id}: ${hook} must be a function`);
            }
        }
        const version = typeof definition.version === 'string' ? definition.version : '1.0.0';

        class DefinedPlugin extends MiniCyclePlugin {
            async onLoad() {
                await super.onLoad();
                if (definition.onLoad) await definition.onLoad(this.host);
            }
            async onUnload() {
                if (definition.onUnload) await definition.onUnload(this.host);
            }
            onEvent(event) {
                return definition.onEvent ? definition.onEvent(event, this.host) : undefined;
            }
        }
        return new DefinedPlugin(definition.id, version);
    }

    /**
     * The host object handed to one plugin: the whole surface a plugin has on
     * the app. It reads state, reads and writes only its OWN namespace of the
     * document's `plugins` section (pluginData.js), and adds its controls
     * through the registries — task buttons, a note on the task rows, a strip
     * in the routine card, a line in the Help window, a History tab — never by
     * touching the app's own DOM.
     * @param {MiniCyclePlugin} plugin
     * @returns {Object}
     * @private
     */
    _createHost(plugin) {
        const pluginId = plugin.name;
        const getAppState = () => di.resolve().AppState;
        const readState = () => {
            const AppState = getAppState();
            return AppState && typeof AppState.get === 'function' ? AppState.get() : null;
        };

        return Object.freeze({
            pluginId,

            /** @returns {Object|null} The live document. Read only: write through updateData(). */
            getState: readState,

            /** @returns {*} This plugin's stored data, or null when it has none yet */
            getData: () => {
                const ns = getPluginNamespace(readState(), pluginId);
                return ns ? ns.data : null;
            },

            /**
             * Change this plugin's stored data. `producer` receives a COPY of
             * the data (an empty object when there is none) and either mutates
             * it or returns the new value. Nothing is written when the plugin
             * has not been turned on here, the producer throws, or the result
             * is not plain JSON or would exceed PLUGIN_STORAGE limits.
             * @param {Function} producer
             * @param {boolean} [immediate=true] - Save now rather than debounced
             * @returns {Promise<boolean>} True when the data was written
             */
            updateData: async (producer, immediate = true) => {
                const AppState = getAppState();
                if (!AppState || typeof AppState.update !== 'function' || typeof producer !== 'function') return false;
                let written = false;
                await AppState.update(state => {
                    const ns = getPluginNamespace(state, pluginId);
                    if (!ns) return;
                    let next;
                    try {
                        const copy = ns.data && typeof ns.data === 'object'
                            ? JSON.parse(JSON.stringify(ns.data))
                            : {};
                        const result = producer(copy);
                        next = result === undefined ? copy : result;
                    } catch (error) {
                        console.error(`Plugin ${pluginId}: data update failed`, error);
                        return;
                    }
                    written = setPluginNamespace(state, pluginId, {
                        ...ns,
                        data: next,
                        lastUsedPluginVersion: plugin.version
                    });
                    if (!written) console.warn(`Plugin ${pluginId}: data was not saved (invalid or over the size limit)`);
                }, immediate, PLUGIN_WRITE);
                return written;
            },

            /**
             * This plugin's value ON A TASK (task.plugins[pluginId], utils/pluginData.js):
             * part of how the routine is set up, so it travels with the task —
             * templates, .mcyc files, duplicates. Task Timer's countdown length.
             * @param {string} routineId
             * @param {string} taskId
             * @returns {*} The value, or null when the task has none (or is gone)
             */
            getTaskData: (routineId, taskId) => {
                const routine = getRoutine(readState(), routineId);
                const task = Array.isArray(routine?.tasks) ? routine.tasks.find(t => t && t.id === taskId) : null;
                return getTaskPluginData(task, pluginId);
            },

            /**
             * Change this plugin's value on one task. `producer` receives a COPY of
             * the value (null when there is none) and returns the new one, or null
             * to remove it. Only this plugin's own key is written, and a recurring
             * task's template follows, so the task comes back with it. Nothing is
             * written when the plugin is not turned on here, the task is gone, the
             * producer throws, or the value is not plain JSON within
             * PLUGIN_STORAGE.MAX_TASK_BYTES. Like updateData, not an Undo step.
             * @param {string} routineId
             * @param {string} taskId
             * @param {Function} producer
             * @returns {Promise<boolean>} True when the value was written
             */
            updateTaskData: async (routineId, taskId, producer) => {
                const AppState = getAppState();
                if (!AppState || typeof AppState.update !== 'function' || typeof producer !== 'function') return false;
                let written = false;
                await AppState.update(state => {
                    if (!getPluginNamespace(state, pluginId)) return;
                    const routine = getRoutine(state, routineId);
                    const task = Array.isArray(routine?.tasks) ? routine.tasks.find(t => t && t.id === taskId) : null;
                    if (!task) return;
                    let next;
                    try {
                        const current = getTaskPluginData(task, pluginId);
                        next = producer(current === null ? null : JSON.parse(JSON.stringify(current)));
                    } catch (error) {
                        console.error(`Plugin ${pluginId}: task data update failed`, error);
                        return;
                    }
                    written = setTaskPluginData(task, pluginId, next === undefined ? null : next);
                    if (written) syncTemplateFromTask(routine, taskId, { plugins: task.plugins || null });
                    else console.warn(`Plugin ${pluginId}: task data was not saved (invalid or over the size limit)`);
                }, true, PLUGIN_WRITE);
                return written;
            },

            /**
             * Add a button to every task of the routines this plugin is shown
             * in. Removed automatically when the plugin is disabled.
             * @param {Object} definition - See task/taskOptionRegistry.js (pluginId is filled in)
             * @returns {Function} Removes it earlier
             */
            registerTaskOption: (definition) => plugin.addDisposer(registerTaskOption({ ...definition, pluginId })),

            /** Re-draw a registered button from the plugin's current state. */
            refreshTaskOption: (optionId, taskId) => refreshTaskOption(optionId, taskId),

            /**
             * Add a strip at the bottom of the routine card, in the routines
             * this plugin is shown in. Removed automatically, and taken off
             * the page, when the plugin is disabled.
             * @param {Object} definition - See ui/routineFooterRegistry.js (pluginId is filled in)
             * @returns {Function} Removes it earlier
             */
            registerRoutineFooter: (definition) => {
                const unregister = registerRoutineFooter({ ...definition, pluginId });
                return plugin.addDisposer(() => {
                    unregister();
                    renderRoutineFooters(readState());
                });
            },

            /** Re-draw the routine footers from the plugins' current state. */
            refreshRoutineFooters: () => renderRoutineFooters(readState()),

            /**
             * Add a tab to the History modal, in the routines this plugin is
             * shown in. Removed automatically when the plugin is disabled; if
             * the tab is on screen at that moment the modal goes back to Events.
             * @param {Object} definition - See features/historyTabRegistry.js (pluginId is filled in)
             * @returns {Function} Removes it earlier
             */
            registerHistoryTab: (definition) => plugin.addDisposer(registerHistoryTab({ ...definition, pluginId })),

            /**
             * Re-draw this plugin's History tab from its current state. Does
             * nothing unless that tab is the one on screen.
             * @param {string} tabId
             * @returns {boolean} True when it was redrawn
             */
            refreshHistoryTab: (tabId) => {
                const tab = getHistoryTab(tabId);
                return !!tab && tab.pluginId === pluginId && refreshHistoryTab(tabId);
            },

            /**
             * Open the History modal on one of this plugin's tabs.
             * @param {string} tabId
             * @returns {boolean} False when the tab is not this plugin's or the modal is not available
             */
            /**
             * Open Settings on its Plugins section, where the added plugins'
             * settings are: a notice's button that points at one of this
             * plugin's settings.
             * @returns {boolean} False when Settings is not available
             */
            openPluginSettings: () => openPluginSettings(),

            openHistoryTab: (tabId) => {
                const tab = getHistoryTab(tabId);
                const open = di.resolve().openHistoryModal;
                if (!tab || tab.pluginId !== pluginId || typeof open !== 'function') return false;
                open(tabId);
                return true;
            },

            /**
             * Offer a line for the Help window to rest on, in the routines
             * this plugin is shown in. Removed automatically when the plugin
             * is disabled; the window then rests on its status line again.
             * @param {Object} definition - See ui/helpLineRegistry.js (pluginId is filled in)
             * @returns {Function} Removes it earlier
             */
            registerHelpLine: (definition) => plugin.addDisposer(registerHelpLine({ ...definition, pluginId })),

            /** Have the Help window look again: this plugin's line appeared, went or changed kind. */
            refreshHelpLine: () => refreshHelpLines(),

            /** @returns {boolean} True while the user has the Help window switched on (Settings) */
            isHelpWindowOn: () => isHelpWindowOn(readState()),

            /**
             * Put a short note on the task rows, on a line under the task's name, in the
             * routines this plugin is shown in. Removed automatically, and
             * taken off the page, when the plugin is disabled.
             * @param {Object} definition - See task/taskNoteRegistry.js (pluginId is filled in)
             * @returns {Function} Removes it earlier
             */
            registerTaskNote: (definition) => plugin.addDisposer(registerTaskNote({ ...definition, pluginId })),

            /** Re-draw a registered note from the plugin's current state (one task, or every task). */
            refreshTaskNote: (noteId, taskId) => refreshTaskNote(readState(), noteId, taskId),

            /**
             * Give this plugin an introduction: a few slides the user sees once
             * when they add it, and again from its "How it works" button in
             * Customize Task Buttons. Removed automatically when the plugin is
             * disabled.
             * @param {{slides: Array<{titleKey: string, bodyKey: string, render?: Function}>}} definition - See ui/pluginIntroRegistry.js (pluginId is filled in)
             * @returns {Function} Removes it earlier
             */
            registerIntro: (definition) => plugin.addDisposer(registerPluginIntro({ ...definition, pluginId })),

            /**
             * Offer a reset of this plugin's data in Settings → Reset Options.
             * Settings asks first, with the plugin's wording, then calls run().
             * Removed automatically when the plugin is disabled.
             * @param {Object} definition - See ui/pluginResetRegistry.js (pluginId is filled in)
             * @returns {Function} Removes it earlier
             */
            registerResetOption: (definition) => plugin.addDisposer(registerPluginReset({ ...definition, pluginId })),

            /**
             * One of this plugin's on/off settings (the ones its catalog entry
             * lists; the user changes them where its `place` says, e.g.
             * Personalization → Layout).
             * @param {string} settingId
             * @param {boolean} [fallback=false] - The setting's default
             * @returns {boolean}
             */
            getSetting: (settingId, fallback = false) => getPluginSetting(readState(), pluginId, settingId, fallback),

            /**
             * Register a cleanup the manager runs when the plugin is disabled,
             * even if its own onUnload() throws: remove a listener, clear a timer.
             * @param {Function} fn
             * @returns {Function} The same function
             */
            addDisposer: (fn) => plugin.addDisposer(fn),

            /**
             * @param {string} routineId
             * @returns {boolean} True when the user has this plugin shown in that routine
             */
            isShownInRoutine: (routineId) => {
                const ns = getPluginNamespace(readState(), pluginId);
                return !!ns && ns.requestedEnabled === true
                    && Array.isArray(ns.enabledRoutineIds) && ns.enabledRoutineIds.includes(routineId);
            },

            /** @returns {string|null} The plugin version that last wrote this plugin's data (lastUsedPluginVersion), or null */
            getLastUsedVersion: () => {
                const ns = getPluginNamespace(readState(), pluginId);
                return ns ? ns.lastUsedPluginVersion : null;
            },

            /** @returns {number|null} The `dataVersion` of the stored data, or null when the plugin was never added */
            getDataVersion: () => {
                const ns = getPluginNamespace(readState(), pluginId);
                return ns ? ns.dataVersion : null;
            },

            /**
             * Convert stored data written by an older version of this plugin.
             * `migrate` receives a COPY of the data and the version it was
             * saved at, and returns the data for `toVersion`. Data and
             * `dataVersion` are written together, or not at all: when
             * `migrate` throws or returns something that cannot be stored, the
             * old data stays exactly as it was. Does nothing (returns true)
             * when the stored data is already at `toVersion`, and refuses to
             * go backwards.
             * @param {number} toVersion
             * @param {(data: *, fromVersion: number) => *} migrate
             * @returns {Promise<boolean>} True when the data is at `toVersion` afterwards
             */
            migrateData: async (toVersion, migrate) => {
                const AppState = getAppState();
                if (!AppState || typeof AppState.update !== 'function' || typeof migrate !== 'function') return false;
                if (!Number.isInteger(toVersion) || toVersion < 1) return false;
                const current = getPluginNamespace(readState(), pluginId);
                if (!current) return false;
                if (current.dataVersion === toVersion) return true;
                if (current.dataVersion > toVersion) return false;
                let written = false;
                await AppState.update(state => {
                    const ns = getPluginNamespace(state, pluginId);
                    if (!ns || ns.dataVersion >= toVersion) return;
                    let next;
                    try {
                        const copy = ns.data === null || ns.data === undefined ? null : JSON.parse(JSON.stringify(ns.data));
                        next = migrate(copy, ns.dataVersion);
                    } catch (error) {
                        console.error(`Plugin ${pluginId}: data migration failed; the stored data was left as it was`, error);
                        return;
                    }
                    written = setPluginNamespace(state, pluginId, {
                        ...ns,
                        data: next === undefined ? null : next,
                        dataVersion: toVersion,
                        lastUsedPluginVersion: plugin.version
                    });
                }, true, PLUGIN_WRITE);
                return written;
            },

            /**
             * Ask the user to confirm something. Resolves false when they
             * cancel, and when no dialog is available.
             * @param {Object} options - title, message, confirmText, cancelText, destructive (texts through getLabel())
             * @returns {Promise<boolean>}
             */
            confirm: (options = {}) => new Promise(resolve => {
                const show = di.resolve().showConfirmationModal;
                if (typeof show !== 'function') {
                    resolve(false);
                    return;
                }
                show({ ...options, callback: (confirmed) => resolve(confirmed === true) });
            }),

            /**
             * Ask the user to pick one of several answers. Resolves with the
             * chosen value, or null when they put the question off (Cancel,
             * Escape) and when no dialog is available.
             * @param {Object} options - title, message, choices [{ text, value, description? }],
             *   cancelText, icon (texts through getLabel())
             * @returns {Promise<string|null>}
             */
            choose: (options = {}) => new Promise(resolve => {
                const show = di.resolve().showChoiceModal;
                if (typeof show !== 'function') {
                    resolve(null);
                    return;
                }
                show({ ...options, callback: (value) => resolve(typeof value === 'string' ? value : null) });
            }),

            /**
             * Play one of the app's sounds (SOUNDS), when Settings → Sound
             * effects is on. `prepareSound` readies one, from inside a tap,
             * to be played later without one (features/soundEffects.js).
             * @param {string} name
             */
            playSound: (name) => {
                const play = di.resolve().playSound;
                if (typeof play === 'function' && Object.prototype.hasOwnProperty.call(SOUND_FILES, name)) play(name);
            },
            prepareSound: (name) => {
                const prepare = di.resolve().prepareSound;
                if (typeof prepare === 'function' && Object.prototype.hasOwnProperty.call(SOUND_FILES, name)) prepare(name);
            },

            /**
             * Schedule this plugin's system notice — the OS / browser
             * notification that reaches the user with the app locked, in the
             * background or closed (Task Timer: "Time's up"). One at a time,
             * app-wide: a new one replaces it, and it goes when the plugin is
             * disabled. Like reminders, it uses the permission the user
             * already gave and asks for none: the phone apps hand it to the
             * OS, the Chrome extension to its alarms, the web and desktop app
             * keep a page timer that posts it only if the page is hidden at
             * that moment (in front, the plugin's own notice covers it).
             * Only while the user's System Notifications switch (Reminders)
             * is on: off, it is kept and handed over if the switch is turned
             * on before it is due.
             * @param {{at: number, title: string, body: string}} notice - texts through getLabel()
             * @returns {Promise<boolean>} True when it is scheduled
             */
            scheduleSystemNotice: (notice) => scheduleSystemNotice(plugin, notice),

            /** Drop this plugin's scheduled system notice. @returns {Promise<void>} */
            cancelSystemNotice: () => cancelSystemNotice(plugin),

            /** @returns {boolean} True while the System Notifications switch (Reminders) is on */
            areSystemNoticesOn: () => systemNoticesOn(),

            /**
             * Show a notification. `message` must already be through getLabel().
             * `duration` (a UI_TIMEOUTS value) is for a message that takes longer
             * to read; without it the notification keeps the app's usual time.
             * `action` puts one button on it ({ label, onClick }, the label
             * through getLabel()): Task Timer's "Timer added … Change". Only
             * those two reach the notification system. A button that opens
             * Settings on Plugins says so instead ({ label, opensPluginSettings:
             * true }, no onClick), and one that opens the Reminders window
             * says { label, opensReminders: true }: the host opens it, and because that is data
             * rather than a function, the notice keeps its button when a reload
             * cuts it off and it comes back (NOTICE_REPLAY_ACTIONS). A notice
             * with any other button does not come back.
             */
            notify: (message, type = 'info', duration, action) => {
                const show = di.resolve().showNotification;
                if (typeof show !== 'function') return;
                const label = action && typeof action.label === 'string' ? action.label : null;
                let button = null;
                if (label && action.opensPluginSettings === true) {
                    button = {
                        actionButton: { label, onClick: () => openPluginSettings() },
                        replayAction: { type: NOTICE_REPLAY_ACTIONS.OPEN_SETTINGS, section: SETTINGS_SECTIONS.PLUGINS }
                    };
                } else if (label && action.opensReminders === true) {
                    button = {
                        actionButton: { label, onClick: () => openReminders() },
                        replayAction: { type: NOTICE_REPLAY_ACTIONS.OPEN_REMINDERS }
                    };
                } else if (label && typeof action.onClick === 'function') {
                    button = { actionButton: { label, onClick: () => action.onClick() } };
                }
                if (button) show(message, type, typeof duration === 'number' ? duration : null, button);
                else if (typeof duration === 'number') show(message, type, duration);
                else show(message, type);
            }
        });
    }

    /**
     * Enable a registered plugin — calls onLoad() and registers hooks
     * @param {string} pluginName - Name of the plugin to enable
     * @returns {Promise<boolean>} True if enabled successfully
     */
    async enable(pluginName) {
        const plugin = this.plugins.get(pluginName);
        if (!plugin) {
            console.error(`Plugin ${pluginName} not found`);
            return false;
        }

        if (plugin.enabled) {
            console.warn(`Plugin ${pluginName} already enabled`);
            return true;
        }

        try {
            await plugin.onLoad();
        } catch (error) {
            console.error(`Failed to enable plugin ${pluginName}:`, error);
            // Whatever onLoad set up before it threw must not outlive it.
            plugin._runDisposers();
            return false;
        }

        plugin.enabled = true;
        plugin.initialized = true;
        this.registerPluginHooks(plugin);
        this._syncHost();
        return true;
    }

    /**
     * Disable an enabled plugin — calls onUnload(), unregisters hooks and runs
     * every cleanup the plugin registered with addDisposer().
     *
     * The plugin ends up disabled even when onUnload() throws: a half-disabled
     * plugin would keep receiving events while its UI says it is off. The
     * return value reports whether its own teardown succeeded.
     * @param {string} pluginName - Name of the plugin to disable
     * @returns {Promise<boolean>} True if the plugin's teardown succeeded;
     *   false if it was not enabled, or its onUnload/cleanups reported an error
     */
    async disable(pluginName) {
        const plugin = this.plugins.get(pluginName);
        if (!plugin || !plugin.enabled) {
            return false;
        }

        let ok = true;
        try {
            await plugin.onUnload();
        } catch (error) {
            ok = false;
            console.error(`Failed to disable plugin ${pluginName} cleanly:`, error);
        }

        plugin.enabled = false;
        this.unregisterPluginHooks(plugin);
        if (plugin._runDisposers() > 0) ok = false;
        this._syncHost();
        return ok;
    }

    /**
     * @returns {boolean} True if any registered plugin is enabled
     */
    hasEnabledPlugins() {
        for (const plugin of this.plugins.values()) {
            if (plugin.enabled) return true;
        }
        return false;
    }

    /**
     * Boot-retry teardown (moduleLoader.destroyAllModules). Detaches the host
     * from the AppState it subscribed to; plugin state is left as is, because
     * the retry boots a fresh AppState and the user's choice to enable a
     * plugin is not a module's to undo.
     */
    destroy() {
        if (this._hostAppState) {
            this._hostAppState.unsubscribe(HOST_SUBSCRIPTION_KEY, this._onStateChange);
            this._hostAppState = null;
        }
        this._eventQueue.length = 0;
    }

    /**
     * @returns {boolean} True while the host is subscribed to AppState
     */
    isHostAttached() {
        return this._hostAppState !== null;
    }

    // ------------------------------------------------------------------
    // Plugin host: AppState change → derived events → plugin.onEvent()
    // ------------------------------------------------------------------

    /**
     * Subscribe to AppState while any plugin is enabled; unsubscribe when the
     * last one is disabled. Safe to call at any time.
     * @private
     */
    _syncHost() {
        const wanted = this.hasEnabledPlugins();
        if (wanted && !this._hostAppState) {
            const AppState = di.resolve().AppState;
            if (AppState && typeof AppState.subscribe === 'function') {
                AppState.subscribe(HOST_SUBSCRIPTION_KEY, this._onStateChange);
                this._hostAppState = AppState;
            } else {
                console.warn('⚠️ Plugin host: AppState not injected — plugins will receive no events');
            }
        } else if (!wanted && this._hostAppState) {
            this._hostAppState.unsubscribe(HOST_SUBSCRIPTION_KEY, this._onStateChange);
            this._hostAppState = null;
            // Nothing is listening any more; drop what was not delivered yet.
            this._eventQueue.length = 0;
        }
    }

    /**
     * Where this change came from, read at the moment it happens.
     * @param {Object} [meta] - The third argument AppState passes to subscribers
     * @returns {string} One of PLUGIN_EVENT_SOURCE
     * @private
     */
    _sourceFor(meta) {
        if (meta && meta.external) return PLUGIN_EVENT_SOURCE.EXTERNAL;
        const gs = di.resolve().AppGlobalState;
        if (gs && gs.isPerformingUndoRedo) return PLUGIN_EVENT_SOURCE.UNDO;
        if (gs && gs.isResetting) return PLUGIN_EVENT_SOURCE.RESET;
        return PLUGIN_EVENT_SOURCE.USER;
    }

    /**
     * AppState subscriber. Runs synchronously inside AppState.update(), so it
     * only DERIVES the events here — while newState is still exactly the state
     * this update produced — and delivers them in a microtask, after the update
     * has returned. Plugins never run inside the core's update.
     * @param {Object} newState
     * @param {Object} oldState
     * @param {Object} [meta]
     * @private
     */
    _onStateChange(newState, oldState, meta) {
        const noticesWere = !!(oldState && oldState.customReminders && oldState.customReminders.browserNotifications === true);
        const noticesAre = !!(newState && newState.customReminders && newState.customReminders.browserNotifications === true);
        if (noticesWere !== noticesAre) syncSystemNoticeSwitch(noticesAre);
        let events;
        try {
            events = derivePluginEvents(oldState, newState, {
                source: this._sourceFor(meta),
                makeId: () => `plugin-evt-${Date.now()}-${this._eventSeq++}`
            });
        } catch (error) {
            console.error('Plugin host: could not derive events', error);
            return;
        }
        try {
            const enabledIds = [...this.plugins.values()].filter(p => p.enabled).map(p => p.name);
            events.push(...derivePluginVisibilityEvents(oldState, newState, enabledIds, {
                source: this._sourceFor(meta),
                makeId: () => `plugin-evt-${Date.now()}-${this._eventSeq++}`
            }));
        } catch (error) {
            console.error('Plugin host: could not derive visibility events', error);
        }
        if (events.length === 0) return;
        this._eventQueue.push(...events);
        this._scheduleFlush();
    }

    /** @private */
    _scheduleFlush() {
        if (this._flushScheduled) return;
        this._flushScheduled = true;
        queueMicrotask(() => {
            this._flushScheduled = false;
            const batch = this._eventQueue.splice(0);
            for (const event of batch) this.dispatchEvent(event);
        });
    }

    /**
     * Deliver one event to every enabled plugin, in registration order.
     * A plugin that throws or rejects is logged and skipped; the others still
     * receive the event. An event id seen recently is not delivered twice.
     * @param {Object} event - See pluginEvents.js
     * @returns {number} How many plugins received it
     */
    dispatchEvent(event) {
        if (!event || typeof event.type !== 'string') return 0;
        if (event.eventId) {
            if (this._dispatchedIds.has(event.eventId)) return 0;
            this._dispatchedIds.add(event.eventId);
            if (this._dispatchedIds.size > DISPATCHED_ID_MEMORY) {
                // Sets iterate in insertion order: drop the oldest id.
                this._dispatchedIds.delete(this._dispatchedIds.values().next().value);
            }
        }

        let delivered = 0;
        for (const plugin of this.plugins.values()) {
            if (!plugin.enabled || typeof plugin.onEvent !== 'function') continue;
            // An event about one plugin (pluginShown / pluginHidden) goes to it alone.
            if (event.pluginId && event.pluginId !== plugin.name) continue;
            delivered++;
            try {
                const result = plugin.onEvent(event);
                if (result && typeof result.then === 'function') {
                    result.then(undefined, (error) => {
                        console.error(`Plugin ${plugin.name} failed on '${event.type}':`, error);
                    });
                }
            } catch (error) {
                console.error(`Plugin ${plugin.name} failed on '${event.type}':`, error);
            }
        }
        return delivered;
    }

    /**
     * Register a plugin's lifecycle hooks into the hook dispatch map
     * @param {MiniCyclePlugin} plugin - Plugin whose hooks to register
     * @private
     */
    registerPluginHooks(plugin) {
        // Register all hook methods from the plugin
        const hookMethods = ['onTaskAdded', 'onTaskCompleted', 'onTaskDeleted', 'onCycleCompleted', 'onCycleReset'];

        hookMethods.forEach(hookName => {
            // Convert 'onTaskAdded' to 'taskAdded' (camelCase, not lowercase)
            const withoutOn = hookName.replace('on', '');
            const eventName = withoutOn.charAt(0).toLowerCase() + withoutOn.slice(1);
            if (this.hooks.has(eventName)) {
                this.hooks.get(eventName).push({
                    plugin: plugin.name,
                    method: plugin[hookName].bind(plugin)
                });
            }
        });
    }

    /**
     * Remove a plugin's hooks from the dispatch map
     * @param {MiniCyclePlugin} plugin - Plugin whose hooks to remove
     * @private
     */
    unregisterPluginHooks(plugin) {
        this.hooks.forEach((hooks, eventName) => {
            this.hooks.set(eventName, hooks.filter(hook => hook.plugin !== plugin.name));
        });
    }

    /**
     * Trigger all plugin hooks for a given event
     * @param {string} eventName - Event name (e.g., 'taskAdded', 'cycleCompleted')
     * @param {*} data - Event data passed to each hook handler
     */
    triggerHook(eventName, data) {
        if (this.hooks.has(eventName)) {
            this.hooks.get(eventName).forEach(hook => {
                try {
                    hook.method(data);
                } catch (error) {
                    console.error(`Plugin hook error in ${hook.plugin} for ${eventName}:`, error);
                }
            });
        }
    }

    /**
     * Get status of all registered plugins
     * @returns {Object<string, {version: string, enabled: boolean, initialized: boolean}>}
     */
    getPluginStatus() {
        const status = {};
        this.plugins.forEach((plugin, name) => {
            status[name] = {
                version: plugin.version,
                enabled: plugin.enabled,
                initialized: plugin.initialized
            };
        });
        return status;
    }

    /**
     * Enable all registered plugins
     * @returns {Promise<boolean[]>} Array of enable results
     */
    async enableAll() {
        const results = [];
        for (const [name, plugin] of this.plugins) {
            if (!plugin.enabled) {
                results.push(await this.enable(name));
            }
        }
        return results;
    }

    /**
     * Disable all enabled plugins
     * @returns {Promise<boolean[]>} Array of disable results
     */
    async disableAll() {
        const results = [];
        for (const [name, plugin] of this.plugins) {
            if (plugin.enabled) {
                results.push(await this.disable(name));
            }
        }
        return results;
    }
}

// ===========================================
// 🌐 MODULE INITIALIZATION (DI-Pure)
// ===========================================

// Create plugin manager instance
const pluginManager = new PluginManager();

/**
 * Module-loader entry point. The module is `deferred` in moduleManifests.js:
 * nothing loads it at boot, so an install with no plugin enabled never parses
 * it. Whatever enables a plugin first calls ensureModuleLoaded('basicPluginSystem'),
 * which wires the deps below and returns the manager.
 * @param {Object} [dependencies]
 * @returns {PluginManager}
 */
export function initBasicPluginSystem(dependencies = {}) {
    setBasicPluginSystemDependencies(dependencies);
    return pluginManager;
}

// Export for module use
export {
    PluginManager,
    MiniCyclePlugin,
    EventBus,
    pluginManager,
    PLUGIN_EVENT,
    PLUGIN_EVENT_SOURCE
};