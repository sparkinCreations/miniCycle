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
 * - A routine file (.mcyc) carries a plugin's data FOR THAT ROUTINE only when
 *   the file carries the routine's history, and only the parts its catalog
 *   entry names (`routineData`): exportRoutinePluginData writes them,
 *   replaceRoutinePluginData files them under the imported routine's id.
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

// ---------------------------------------------------------------------------
// A routine's plugin data in a routine file (.mcyc) — Jan 2027
// ---------------------------------------------------------------------------
//
// A plugin keeps what it recorded for a routine inside its own `data`, in
// stores keyed by routine id (Task Timer: data.cycles[routineId], ...). Its
// catalog entry names those stores (`routineData`, other/pluginCatalog.js), and
// that is all these two functions need: no plugin code runs, so a routine's
// data travels whether or not the plugin is added, on either device.
//
// In the file (root key `plugins`, beside `history`):
//
//   plugins: { <pluginId>: { dataVersion: <integer>, data: { <store>: <that routine's part> } } }
//
// It is the owner's record of what they did, as `history` is, so a file has it
// only where it has history: a download, or a share sent with Include Full
// History (utils/mcycPayload.js). An import takes it only with progress
// (cycleImportManager), and gives the routine a new id, which is why the part
// is lifted out of the store on the way out and filed under the new id on the
// way in.

/** @returns {boolean} True for a plain `{}` object (not an array, not null) */
const isPlainRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const ownKey = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Why replaceRoutinePluginData left a plugin's part of a file out. */
export const ROUTINE_PLUGIN_DATA_SKIPPED = Object.freeze({
    UNKNOWN: 'unknown',     // this version has no such plugin, or it keeps nothing per routine
    UNREADABLE: 'unreadable', // not the shape above, or not plain JSON
    VERSION: 'version',     // written by another data version than this device holds or reads
    SIZE: 'size'            // with it, plugin data would pass PLUGIN_STORAGE.MAX_BYTES
});

/**
 * Whether the user ever added a plugin: it is on, it is shown in a routine, or
 * it was used at a version. A namespace alone does not say so since Jan 2027:
 * importing a routine file that carries a plugin's data stores it for a plugin
 * the user never added (replaceRoutinePluginData), turned off and never used.
 * @param {Object|null|undefined} state
 * @param {string} pluginId
 * @returns {boolean}
 */
export function wasPluginEverAdded(state, pluginId) {
    const ns = getPluginNamespace(state, pluginId);
    if (!ns) return false;
    return ns.requestedEnabled === true
        || (Array.isArray(ns.enabledRoutineIds) && ns.enabledRoutineIds.length > 0)
        || typeof ns.lastUsedPluginVersion === 'string';
}

/**
 * The stores a catalog entry keeps per routine. A store name is held to the
 * plugin-id rule: safe as an object key.
 * @param {Object|null} entry - A pluginCatalog.js entry
 * @returns {string[]}
 */
function routineStoresOf(entry) {
    const list = entry && Array.isArray(entry.routineData) ? entry.routineData : [];
    return list.filter(isValidPluginId);
}

/**
 * A routine's part of a store is a list or a record (Task Timer: a list of
 * cycles, a record of the cycle in progress). null, undefined and an empty one
 * are nothing to carry.
 * @returns {boolean}
 */
const isEmptyRoutinePart = (value) => value === null || value === undefined
    || (typeof value === 'object' && Object.keys(value).length === 0);

/** @returns {boolean} True for a part that can be stored: a list or a record, of plain JSON */
const isRoutinePart = (value) => !!value && typeof value === 'object' && isJsonSafe(value);

/**
 * What the plugins hold for one routine, ready for a routine file, or null
 * when they hold nothing. A copy: nothing in it is the live document.
 * @param {Object|null|undefined} state
 * @param {string} routineId
 * @param {ReadonlyArray<Object>} catalog - pluginCatalog.js FIRST_PARTY_PLUGINS
 * @returns {Object|null} `{ <pluginId>: { dataVersion, data: { <store>: part } } }`
 */
export function exportRoutinePluginData(state, routineId, catalog) {
    if (typeof routineId !== 'string' || !routineId) return null;
    const out = {};
    for (const entry of Array.isArray(catalog) ? catalog : []) {
        const stores = routineStoresOf(entry);
        const ns = stores.length > 0 ? getPluginNamespace(state, entry.id) : null;
        if (!ns || !isPlainRecord(ns.data)) continue;
        const parts = {};
        for (const store of stores) {
            const byRoutine = ownKey(ns.data, store) ? ns.data[store] : null;
            if (!isPlainRecord(byRoutine) || !ownKey(byRoutine, routineId)) continue;
            const part = byRoutine[routineId];
            if (!isEmptyRoutinePart(part) && isRoutinePart(part)) parts[store] = JSON.parse(JSON.stringify(part));
        }
        if (Object.keys(parts).length === 0) continue;
        out[entry.id] = { dataVersion: Number.isInteger(ns.dataVersion) && ns.dataVersion >= 1 ? ns.dataVersion : 1, data: parts };
    }
    return Object.keys(out).length > 0 ? out : null;
}

/**
 * One plugin's part of a file's `plugins` section, checked.
 * @returns {{dataVersion: number, parts: Object}|null} Null when it is not
 *   usable; `parts` is empty when the entry is well-formed and holds nothing
 */
function readRoutineFilePart(filePart, stores) {
    if (!isPlainRecord(filePart) || !isPlainRecord(filePart.data)) return null;
    const dataVersion = filePart.dataVersion === undefined ? 1 : filePart.dataVersion;
    if (!Number.isInteger(dataVersion) || dataVersion < 1) return null;
    const parts = {};
    for (const store of stores) {
        const part = ownKey(filePart.data, store) ? filePart.data[store] : null;
        if (isEmptyRoutinePart(part)) continue;
        // One store that is there and cannot be stored (not a list or record,
        // not plain JSON, a prototype key inside it) makes the whole entry
        // unreadable: half a routine's times would read as all of them.
        if (!isRoutinePart(part)) return null;
        parts[store] = JSON.parse(JSON.stringify(part));
    }
    return { dataVersion, parts };
}

/**
 * Make the plugins' data for `routineId` what an import says it is. Call
 * inside the AppState.update() producer that writes the imported routine.
 *
 * For every catalog plugin that keeps data per routine, whatever it held under
 * this id goes first: a routine written under an id is a new routine, so what
 * was recorded for the one it replaced (an import's Replace) went with it —
 * whether or not the plugin is added here. Then the file's part, when there is
 * one, is filed under the id. A plugin never added on this device gets a
 * namespace that is not turned on, so its data waits for the user to add it.
 *
 * A part is left out, and named in `skipped`, when it cannot be read, was
 * written by another data version than this device holds (or a newer one than
 * this version reads), or would take plugin data past PLUGIN_STORAGE limits.
 * Never throws.
 *
 * @param {Object} state - The live document handed to the producer
 * @param {string} routineId - The imported routine's id on this device
 * @param {*} fileSection - The file's `plugins` root key; null to bring nothing
 *   (no such key, or an import as a template)
 * @param {ReadonlyArray<Object>} catalog - pluginCatalog.js FIRST_PARTY_PLUGINS
 * @returns {{written: string[], skipped: Array<{id: string, reason: string}>}}
 */
export function replaceRoutinePluginData(state, routineId, fileSection, catalog) {
    const result = { written: [], skipped: [] };
    if (!state || typeof state !== 'object' || typeof routineId !== 'string' || !routineId) return result;
    const entries = Array.isArray(catalog) ? catalog : [];
    const file = isPlainRecord(fileSection) ? fileSection : {};
    const skip = (id, reason) => result.skipped.push({ id: String(id).slice(0, 64), reason });

    unknownRoutineFileIds(file, entries).forEach(id => skip(id, ROUTINE_PLUGIN_DATA_SKIPPED.UNKNOWN));

    for (const entry of entries) {
        const stores = routineStoresOf(entry);
        if (stores.length === 0 || !isValidPluginId(entry.id)) continue;
        const ns = getPluginNamespace(state, entry.id);
        const taken = takeRoutineFilePart(file, entry, stores, ns);
        if (taken.reason) skip(entry.id, taken.reason);
        if (taken.untouchable) continue;

        const { data: cleared, changed } = withoutRoutine(ns ? ns.data : null, stores, routineId);
        const base = ns || { requestedEnabled: false, enabledRoutineIds: [], lastUsedPluginVersion: null, dataVersion: taken.part ? taken.part.dataVersion : 1 };
        if (taken.part) {
            if (setPluginNamespace(state, entry.id, { ...base, data: withRoutine(cleared, taken.part.parts, routineId) })) {
                result.written.push(entry.id);
                continue;
            }
            skip(entry.id, ROUTINE_PLUGIN_DATA_SKIPPED.SIZE);
        }
        // Nothing to bring (or it did not fit): what the old routine had still goes.
        if (changed) setPluginNamespace(state, entry.id, { ...base, data: cleared });
    }
    return result;
}

/** The ids in a file's `plugins` section that no catalog plugin with per-routine stores answers to. */
function unknownRoutineFileIds(file, entries) {
    return Object.keys(file).filter(id => {
        const entry = isValidPluginId(id) ? entries.find(item => item && item.id === id) : null;
        return !entry || routineStoresOf(entry).length === 0;
    });
}

/**
 * What a file brings for one plugin, judged against what the device holds.
 * @param {Object} file - The file's `plugins` section (a plain record)
 * @param {Object} entry - The plugin's catalog entry
 * @param {string[]} stores - Its per-routine stores
 * @param {Object|null} ns - The device's namespace for it
 * @returns {{part: ({dataVersion: number, parts: Object}|null), reason: (string|null), untouchable: boolean}}
 *   `untouchable`: the device's data for this plugin must be left exactly as it is
 */
function takeRoutineFilePart(file, entry, stores, ns) {
    const inFile = ownKey(file, entry.id);
    // A namespace whose data is not a record is not ours to reshape, and data
    // from a newer plugin than this version reads is left alone (the
    // catalog's rule for dataVersion).
    const hasData = !!ns && ns.data !== null && ns.data !== undefined;
    if (ns && ((hasData && !isPlainRecord(ns.data)) || ns.dataVersion > entry.dataVersion)) {
        return { part: null, reason: inFile ? ROUTINE_PLUGIN_DATA_SKIPPED.VERSION : null, untouchable: true };
    }
    if (!inFile) return { part: null, reason: null, untouchable: false };
    const part = readRoutineFilePart(file[entry.id], stores);
    if (!part) return { part: null, reason: ROUTINE_PLUGIN_DATA_SKIPPED.UNREADABLE, untouchable: false };
    if (Object.keys(part.parts).length === 0) return { part: null, reason: null, untouchable: false };
    const versionFits = ns ? part.dataVersion === ns.dataVersion : part.dataVersion <= entry.dataVersion;
    return versionFits
        ? { part, reason: null, untouchable: false }
        : { part: null, reason: ROUTINE_PLUGIN_DATA_SKIPPED.VERSION, untouchable: false };
}

/**
 * A copy of a plugin's data with one routine's part taken out of each store.
 * @returns {{data: Object, changed: boolean}}
 */
function withoutRoutine(data, stores, routineId) {
    const copy = isPlainRecord(data) ? JSON.parse(JSON.stringify(data)) : {};
    let changed = false;
    for (const store of stores) {
        if (isPlainRecord(copy[store]) && ownKey(copy[store], routineId)) {
            delete copy[store][routineId];
            changed = true;
        }
    }
    return { data: copy, changed };
}

/** A copy of a plugin's data with a routine's parts filed in their stores. */
function withRoutine(data, parts, routineId) {
    const copy = JSON.parse(JSON.stringify(data));
    for (const store of Object.keys(parts)) {
        if (!isPlainRecord(copy[store])) copy[store] = {};
        copy[store][routineId] = parts[store];
    }
    return copy;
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
