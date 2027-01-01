/**
 * ==========================================
 * 🔌 PLUGIN DATA — the optional `plugins` section of the state document
 * ==========================================
 *
 * Plugin-owned data lives in the core document, beside `data` and `settings`:
 *
 *   state.plugins = {
 *     <pluginId>: {
 *       requestedEnabled: boolean,     // the user's choice; not proof the code exists here
 *       enabledRoutineIds: string[],   // per-routine visibility
 *       lastUsedPluginVersion: string|null,
 *       dataVersion: number,           // the plugin's own data version (≥ 1) — independent of
 *                                      // the document's schemaVersion and the task stamp
 *       data: <any JSON>,              // opaque to everything but the plugin
 *       settings?: { <id>: boolean|number }  // the user's choices for this plugin: on/off, or
 *                                      // a length in seconds; absent until one is changed
 *                                      // (pluginCatalog.js lists them and their ranges)
 *     }
 *   }
 *
 * The section is OPTIONAL and additive: a document without it is complete, and
 * adding it needs no migration or version bump. Verified Dec 7 2026 — the load
 * path, saves, validateStatePayloadString, sanitizeImportedData and the 2.5 →
 * 2.6 migration all carry an unknown top-level section through untouched.
 * Being in the document is what puts it in every backup (automatic, manual,
 * safety, backup folder, rescue screen) and in cross-tab sync with no code of
 * its own. See SCHEMA_2_6.md → "Plugins".
 *
 * Rules this module keeps:
 * - Read and write the section only through these helpers (the cycleMode.js
 *   rule): writes happen inside an AppState.update() producer.
 * - A namespace is kept whether or not its plugin is installed, enabled or
 *   known here; unknown ids stay opaque and inert, never executed.
 * - Nothing that arrives from a file can set a prototype or exceed
 *   PLUGIN_STORAGE limits.
 * - A restore never wipes plugin data it does not replace
 *   (preparePluginsForRestore).
 * - Plugin data is not part of the undo signature (buildSnapshotSignature):
 *   Undo is for routine edits, and a recorded time is not undone by
 *   unchecking a task (plan §4 "Task uncheck / undo").
 *
 * Pure: no DOM, no DI, no storage access.
 *
 * @module utils/pluginData
 */

import { PLUGIN_STORAGE } from '../core/constants.js';

const FORBIDDEN_KEYS = Object.freeze(['__proto__', 'constructor', 'prototype']);
const PLUGIN_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

/**
 * @param {*} id
 * @returns {boolean} True for an id that is safe as an object key
 */
export function isValidPluginId(id) {
    return typeof id === 'string' && PLUGIN_ID_PATTERN.test(id) && !FORBIDDEN_KEYS.includes(id);
}

/**
 * True when `value` is plain JSON data: no functions, no class instances, no
 * non-finite numbers, no keys that could set a prototype, nested no deeper
 * than PLUGIN_STORAGE.MAX_DEPTH.
 * @param {*} value
 * @param {number} [depth]
 * @returns {boolean}
 */
export function isJsonSafe(value, depth = 0) {
    if (depth > PLUGIN_STORAGE.MAX_DEPTH) return false;
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) return value.every(item => isJsonSafe(item, depth + 1));
    if (typeof value === 'object') {
        const proto = Object.getPrototypeOf(value);
        if (proto !== Object.prototype && proto !== null) return false;
        for (const key of Object.keys(value)) {
            if (FORBIDDEN_KEYS.includes(key)) return false;
            if (!isJsonSafe(value[key], depth + 1)) return false;
        }
        return true;
    }
    return false;
}

/**
 * Validate and normalize one namespace. Unknown extra fields are dropped and
 * missing optional ones get defaults. Returns null when it cannot be kept.
 * @param {*} ns
 * @returns {Object|null}
 */
export function normalizePluginNamespace(ns) {
    if (!ns || typeof ns !== 'object' || Array.isArray(ns)) return null;
    const dataVersion = ns.dataVersion === undefined ? 1 : ns.dataVersion;
    if (!Number.isInteger(dataVersion) || dataVersion < 1) return null;
    const data = ns.data === undefined ? null : ns.data;
    if (!isJsonSafe(data)) return null;

    let enabledRoutineIds = [];
    if (ns.enabledRoutineIds !== undefined) {
        if (!Array.isArray(ns.enabledRoutineIds)) return null;
        enabledRoutineIds = ns.enabledRoutineIds.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 200);
    }

    const normalized = {
        requestedEnabled: ns.requestedEnabled === true,
        enabledRoutineIds,
        lastUsedPluginVersion: typeof ns.lastUsedPluginVersion === 'string' ? ns.lastUsedPluginVersion.slice(0, 32) : null,
        dataVersion,
        data
    };
    // Present only when the user changed a setting, so a namespace without
    // one is stored exactly as it was before settings existed.
    const settings = normalizePluginSettings(ns.settings);
    if (settings) normalized.settings = settings;
    return normalized;
}

/** A value a plugin setting may store: on or off, or a whole number of seconds (a length, Dec 2026). */
const isSettingValue = (value) => typeof value === 'boolean'
    || (Number.isInteger(value) && value >= 0 && value <= PLUGIN_STORAGE.MAX_SETTING_NUMBER);

/**
 * A plugin's settings as they may be stored: `{ settingId: boolean|number }`.
 * Anything else in the map is dropped (a setting id is a short identifier, a
 * value is true or false or a whole number up to
 * PLUGIN_STORAGE.MAX_SETTING_NUMBER), and at most PLUGIN_STORAGE.MAX_SETTINGS
 * are kept. Each setting's own range is the catalog's (pluginController).
 * Which settings a plugin offers, and their defaults, are in pluginCatalog.js;
 * a stored id the catalog no longer lists is kept and simply never read.
 * @param {*} settings
 * @returns {Object|null} The map, or null when there is nothing to keep
 */
export function normalizePluginSettings(settings) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return null;
    const out = {};
    let kept = 0;
    for (const id of Object.keys(settings)) {
        if (kept >= PLUGIN_STORAGE.MAX_SETTINGS) break;
        // A setting id is held to the same rule as a plugin id: safe as an object key.
        if (!isValidPluginId(id) || !isSettingValue(settings[id])) continue;
        out[id] = settings[id];
        kept++;
    }
    return kept > 0 ? out : null;
}

/**
 * One stored setting of one plugin, or `fallback` when the user never changed it.
 * @param {Object|null|undefined} state
 * @param {string} pluginId
 * @param {string} settingId
 * @param {boolean|number} [fallback=false] - The setting's default (pluginCatalog.js)
 * @returns {boolean|number}
 */
export function getPluginSetting(state, pluginId, settingId, fallback = false) {
    const ns = getPluginNamespace(state, pluginId);
    const settings = ns && ns.settings && typeof ns.settings === 'object' ? ns.settings : null;
    if (settings && Object.prototype.hasOwnProperty.call(settings, settingId) && isSettingValue(settings[settingId])) {
        return settings[settingId];
    }
    return typeof fallback === 'number' ? fallback : fallback === true;
}

/**
 * A task's plugin section (`task.plugins`, Dec 2026): what a plugin keeps ON A
 * TASK, as part of how the routine is set up — Task Timer's countdown length:
 *
 *   task.plugins = { <pluginId>: <plain JSON> }
 *
 * Unlike a plugin's namespace (its running data: times, history), this travels
 * with the task wherever the task goes: recurring templates and the tasks they
 * bring back, .mcyc files, duplicates, imports, backups. It is optional and
 * additive: a task without it is complete, an older version (or a device
 * without the plugin) carries it untouched or skips it, and nothing core reads
 * it. A plugin writes only its own key, through host.updateTaskData().
 *
 * @param {*} value
 * @returns {Object|null} The section kept (valid plugin ids, plain JSON, within
 *   PLUGIN_STORAGE.MAX_TASK_BYTES), or null when there is nothing to keep
 */
export function normalizeTaskPlugins(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const out = {};
    let kept = 0;
    for (const id of Object.keys(value)) {
        if (kept >= PLUGIN_STORAGE.MAX_NAMESPACES || !isValidPluginId(id)) continue;
        const data = value[id];
        if (data === undefined || data === null || !isJsonSafe(data)) continue;
        out[id] = JSON.parse(JSON.stringify(data));
        kept++;
    }
    if (kept === 0) return null;
    return JSON.stringify(out).length <= PLUGIN_STORAGE.MAX_TASK_BYTES ? out : null;
}

/**
 * `{ plugins }` to spread into a task (or template) built from `source`, or
 * nothing when `source` has no section to carry — so a task never gains an
 * empty key.
 * @param {Object|null|undefined} source - a task or template
 * @returns {Object}
 */
export function taskPluginFields(source) {
    const plugins = normalizeTaskPlugins(source && source.plugins);
    return plugins ? { plugins } : {};
}

/**
 * @param {Object|null|undefined} task
 * @param {string} pluginId
 * @returns {*} That plugin's value on the task, or null
 */
export function getTaskPluginData(task, pluginId) {
    const plugins = task && task.plugins && typeof task.plugins === 'object' ? task.plugins : null;
    return plugins && isValidPluginId(pluginId) && Object.prototype.hasOwnProperty.call(plugins, pluginId)
        ? plugins[pluginId] : null;
}

/**
 * Set (or with null, remove) one plugin's value on a task, in place.
 * @param {Object} task
 * @param {string} pluginId
 * @param {*} data - plain JSON, or null to remove it
 * @returns {boolean} False when it could not be kept (not plain JSON, over the size)
 */
export function setTaskPluginData(task, pluginId, data) {
    if (!task || typeof task !== 'object' || !isValidPluginId(pluginId)) return false;
    const next = { ...(normalizeTaskPlugins(task.plugins) || {}) };
    if (data === null || data === undefined) delete next[pluginId];
    else if (isJsonSafe(data)) next[pluginId] = JSON.parse(JSON.stringify(data));
    else return false;
    const kept = normalizeTaskPlugins(next);
    if (data !== null && data !== undefined && (!kept || !Object.prototype.hasOwnProperty.call(kept, pluginId))) return false;
    if (kept) task.plugins = kept;
    else delete task.plugins;
    return true;
}

/**
 * Validate a whole `plugins` section (as found in a document or a backup).
 * @param {*} section
 * @returns {{section: Object|null, rejected: string[]}} section is null when
 *   it is not an object at all; `rejected` names namespaces that were dropped
 */
export function normalizePluginsSection(section) {
    if (!section || typeof section !== 'object' || Array.isArray(section)) return { section: null, rejected: [] };
    const ids = Object.keys(section);
    const out = {};
    const rejected = [];
    for (const id of ids) {
        const ns = isValidPluginId(id) ? normalizePluginNamespace(section[id]) : null;
        if (ns && Object.keys(out).length < PLUGIN_STORAGE.MAX_NAMESPACES) out[id] = ns;
        else rejected.push(String(id).slice(0, 64));
    }
    return { section: out, rejected };
}

/**
 * @param {Object|null} section
 * @returns {boolean} True when the serialized section fits PLUGIN_STORAGE.MAX_BYTES
 */
function fitsLimit(section) {
    return JSON.stringify(section).length <= PLUGIN_STORAGE.MAX_BYTES;
}

/**
 * The document's `plugins` section, or null when it has none.
 * @param {Object|null|undefined} state
 * @returns {Object|null} The section itself (not a copy)
 */
export function getPlugins(state) {
    const section = state?.plugins;
    return section && typeof section === 'object' && !Array.isArray(section) ? section : null;
}

/**
 * One plugin's namespace. Own-property lookup: a truthiness lookup on a plain
 * object would "find" `constructor`.
 * @param {Object|null|undefined} state
 * @param {string} pluginId
 * @returns {Object|null} The namespace itself (not a copy), or null
 */
export function getPluginNamespace(state, pluginId) {
    const section = getPlugins(state);
    if (!section || !isValidPluginId(pluginId)) return null;
    return Object.prototype.hasOwnProperty.call(section, pluginId) ? section[pluginId] : null;
}

/**
 * Ids of the plugins that have saved something on this device — the namespaces
 * whose `data` is not empty. A namespace holding only the user's choices
 * (added, shown in which routines) does not count. Says nothing about whether
 * the plugin's code exists: a namespace kept for a missing plugin counts too.
 * @param {Object|null|undefined} state
 * @returns {string[]}
 */
export function listPluginIdsWithData(state) {
    const section = getPlugins(state);
    if (!section) return [];
    return Object.keys(section).filter(id => {
        const data = section[id]?.data;
        if (data === null || data === undefined) return false;
        return typeof data !== 'object' || Object.keys(data).length > 0;
    });
}

/**
 * What a restore will do with each plugin found in a backup, worked out from
 * the file alone — no plugin code runs (restore preflight, plan section 7).
 *   restores:   this version offers the plugin and can read its data, and the
 *               backup has it added, so it comes back working
 *   notAdded:   as above, but the backup has the plugin removed; its data is
 *               kept until the user adds it again
 *   newer:      the data was written by a newer plugin than this version has;
 *               kept untouched and not used (never downgraded)
 *   unknown:    this version does not offer the plugin; kept untouched, inert
 *   unreadable: the entry is malformed and will be left out
 * @param {string} payload - The document being restored, as a JSON string
 * @param {ReadonlyArray<{id: string, dataVersion: number}>} offered - The
 *   plugins this version offers (pluginCatalog.listAvailablePlugins())
 * @returns {Array<{id: string, status: 'restores'|'notAdded'|'newer'|'unknown'|'unreadable'}>}
 *   In the backup's own order, unreadable entries last. Empty when the backup
 *   has no plugin section. Never throws.
 */
export function describePluginsInBackup(payload, offered) {
    let doc;
    try {
        doc = JSON.parse(payload);
    } catch {
        return [];
    }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return [];
    if (!Object.prototype.hasOwnProperty.call(doc, 'plugins')) return [];

    const { section, rejected } = normalizePluginsSection(doc.plugins);
    const list = Array.isArray(offered) ? offered : [];
    const found = Object.keys(section || {}).map(id => {
        const ns = section[id];
        const entry = list.find(item => item && item.id === id);
        if (!entry) return { id, status: 'unknown' };
        if (ns.dataVersion > entry.dataVersion) return { id, status: 'newer' };
        return { id, status: ns.requestedEnabled === true ? 'restores' : 'notAdded' };
    });
    return found.concat(rejected.map(id => ({ id, status: 'unreadable' })));
}

/**
 * Write one plugin's namespace. Call inside an AppState.update() producer.
 * Refuses (returns false, changes nothing) an invalid id or namespace, or a
 * write that would take the section past PLUGIN_STORAGE limits.
 * @param {Object} state - The live document handed to the producer
 * @param {string} pluginId
 * @param {Object} namespace
 * @returns {boolean}
 */
export function setPluginNamespace(state, pluginId, namespace) {
    if (!state || typeof state !== 'object' || !isValidPluginId(pluginId)) return false;
    const ns = normalizePluginNamespace(namespace);
    if (!ns) return false;
    const current = getPlugins(state) || {};
    const isNew = !Object.prototype.hasOwnProperty.call(current, pluginId);
    if (isNew && Object.keys(current).length >= PLUGIN_STORAGE.MAX_NAMESPACES) return false;
    const next = { ...current, [pluginId]: ns };
    if (!fitsLimit(next)) return false;
    state.plugins = next;
    return true;
}

/**
 * Remove one plugin's namespace (an explicit "delete this plugin's data").
 * Drops the section when it becomes empty. Call inside an AppState.update().
 * @param {Object} state
 * @param {string} pluginId
 * @returns {boolean} True when something was removed
 */
export function removePluginNamespace(state, pluginId) {
    const section = getPlugins(state);
    if (!section || !Object.prototype.hasOwnProperty.call(section, pluginId)) return false;
    const next = { ...section };
    delete next[pluginId];
    if (Object.keys(next).length === 0) delete state.plugins;
    else state.plugins = next;
    return true;
}

/**
 * Give one routine a copy of another's per-routine entries in a plugin's data:
 * for each of `keys`, `data[key][fromRoutineId]` is copied to
 * `data[key][toRoutineId]`. The plugin's catalog entry names the keys
 * (pluginCatalog.js `routineSetup`) — only it knows its data, which stays
 * opaque here. What a duplicate of a routine takes with it (routine/routineCopy.js
 * copyRoutinePluginSetup). Call inside an AppState.update().
 *
 * Changes nothing for a plugin without a namespace, data that is not a plain
 * object, a key whose map has no entry for `fromRoutineId`, or a write that
 * setPluginNamespace refuses (the PLUGIN_STORAGE limits).
 * @param {Object} state - The live document handed to the producer
 * @param {string} pluginId
 * @param {ReadonlyArray<string>} keys - Keys of the plugin's data that map routine id → entry
 * @param {string} fromRoutineId
 * @param {string} toRoutineId
 * @returns {boolean} True when something was copied
 */
export function copyPluginRoutineData(state, pluginId, keys, fromRoutineId, toRoutineId) {
    const isKey = (key) => typeof key === 'string' && key.length > 0 && !FORBIDDEN_KEYS.includes(key);
    if (!Array.isArray(keys) || !isKey(fromRoutineId) || !isKey(toRoutineId) || fromRoutineId === toRoutineId) return false;
    const ns = getPluginNamespace(state, pluginId);
    const data = ns && ns.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
    let next = null;
    for (const key of keys) {
        if (!isKey(key) || !own(data, key)) continue;
        const byRoutine = data[key];
        if (!byRoutine || typeof byRoutine !== 'object' || Array.isArray(byRoutine) || !own(byRoutine, fromRoutineId)) continue;
        next = next || { ...data };
        next[key] = { ...byRoutine, [toRoutineId]: structuredClone(byRoutine[fromRoutineId]) };
    }
    return !!next && setPluginNamespace(state, pluginId, { ...ns, data: next });
}

/**
 * Prepare a document that is about to replace the current one (a restore).
 *
 * - The backup has no `plugins` section (made before plugins, or by a device
 *   that never had one): this device's section is carried over. A restore
 *   must not read "absent" as "delete my timer history" (plan §7).
 * - The backup has one: its namespaces replace this device's, namespaces only
 *   this device has are kept, and anything unusable is dropped and reported.
 *
 * Only `plugins` is touched; when nothing needs to change the original string
 * is returned as is (same bytes). Never throws.
 *
 * @param {string} payload - The document being restored, as a JSON string
 * @param {Object|null} currentState - The document it replaces
 * @returns {{payload: string, status: 'none'|'carried'|'restored'|'partial', rejected: string[]}}
 *   none: neither side has plugin data; carried: the device's section was kept;
 *   restored: the backup's section was taken in full; partial: some or all of
 *   the backup's section was unusable and left out
 */
export function preparePluginsForRestore(payload, currentState) {
    let doc;
    try {
        doc = JSON.parse(payload);
    } catch {
        return { payload, status: 'none', rejected: [] };
    }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { payload, status: 'none', rejected: [] };

    const device = normalizePluginsSection(getPlugins(currentState)).section || {};
    const hasBackupSection = Object.prototype.hasOwnProperty.call(doc, 'plugins');

    if (!hasBackupSection) {
        if (Object.keys(device).length === 0) return { payload, status: 'none', rejected: [] };
        doc.plugins = device;
        return { payload: JSON.stringify(doc), status: 'carried', rejected: [] };
    }

    const { section: fromBackup, rejected } = normalizePluginsSection(doc.plugins);
    const allRejected = fromBackup ? rejected : ['plugins'];
    let merged = { ...device, ...(fromBackup || {}) };
    // Over the limit: the backup's own namespaces win over device-only ones.
    if (!fitsLimit(merged) && fromBackup) merged = { ...fromBackup };
    if (!fitsLimit(merged)) {
        merged = {};
        allRejected.push('plugins (too large)');
    }

    if (Object.keys(merged).length === 0) delete doc.plugins;
    else doc.plugins = merged;
    return {
        payload: JSON.stringify(doc),
        status: allRejected.length > 0 ? 'partial' : 'restored',
        rejected: allRejected
    };
}
