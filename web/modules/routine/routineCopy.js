/**
 * routineCopy.js — the one definition of "a copy of this routine" (Duplicate).
 *
 * Duplicate lives in two places: the routine switcher's Duplicate button and
 * the main menu's Duplicate Routine. They used to copy differently — the menu
 * deep-cloned the record as it stood, so the copy shared every task id with
 * the original and started life with the original's cycle count, History and
 * Cleared Tasks (cycles completed in a routine that had never been used).
 * Both now build the copy here.
 *
 * Plugins keep what they know about a routine in their own data, keyed by its
 * id, so the copy's new id leaves all of it behind — right for what a plugin
 * recorded (Task Timer's times), wrong for how the routine is set up with it
 * (which timer buttons it shows). copyRoutinePluginSetup carries the set-up
 * over, in the same AppState.update() that stores the copy.
 *
 * Pure: no DI, no DOM, no storage access — buildRoutineCopy returns the copy
 * for the caller to store, and copyRoutinePluginSetup writes only into the
 * document an AppState.update() producer hands it.
 *
 * @module routine/routineCopy
 */

import { GlobalUtils } from '../utils/globalUtils.js';
import { copyPluginRoutineData, getPluginNamespace } from '../utils/pluginData.js';
import { FIRST_PARTY_PLUGINS } from '../other/pluginCatalog.js';

/**
 * Build a fresh routine from `original`, named `title`.
 *
 * - its own id, and new ids for every task, with `recurringTemplates`
 *   re-keyed in lockstep (the map is keyed by task id and each template
 *   carries its task's id — leaving it un-remapped severed every
 *   task↔template link in the copy);
 * - a fresh start: cycle count 0, no History, an empty Cleared Tasks list
 *   (its auto-prune preference travels), created now, not yet edited or
 *   opened;
 * - everything else — tasks, settings, theme, reminders — as in the original.
 *
 * @param {Object} original - A routine record from state (not mutated)
 * @param {string} title - The copy's name
 * @param {{now?: number, makeId?: () => string}} [options]
 * @returns {Object} the new routine record
 */
export function buildRoutineCopy(original, title, { now = Date.now(), makeId = () => GlobalUtils.generateId('routine') } = {}) {
    const copy = structuredClone(original);
    copy.id = makeId();
    copy.title = title;
    copy.createdAt = now;
    delete copy.lastModified;   // shows "Created" until a real change
    delete copy.lastAccessedAt; // not opened yet — Recent order counts from creation
    copy.cycleCount = 0;

    // Fresh history for a fresh routine — the clone otherwise inherits the
    // original's full event log (cycle completions that never happened here).
    delete copy.history;
    if (copy.clearedTasks && typeof copy.clearedTasks === 'object') {
        copy.clearedTasks = { ...copy.clearedTasks, entries: [], totalCleared: 0 };
    }

    if (Array.isArray(copy.tasks)) {
        const idRemap = new Map();
        copy.tasks = copy.tasks.map((task, index) => {
            const newId = `task-${now}-${index}-${Math.floor(Math.random() * 10000)}`;
            if (task.id) idRemap.set(task.id, newId);
            return { ...task, id: newId };
        });

        if (copy.recurringTemplates && typeof copy.recurringTemplates === 'object') {
            copy.recurringTemplates = Object.fromEntries(
                Object.entries(copy.recurringTemplates)
                    .filter(([, template]) => template && typeof template === 'object')
                    .map(([oldId, template], templateIndex) => {
                        // A template without a live task instance is normal
                        // (deleted instance pending recreation) — keep it,
                        // under a fresh id so the copy never shares ids with
                        // the original routine.
                        const newId = idRemap.get(oldId) || `task-${now}-t${templateIndex}-${Math.floor(Math.random() * 10000)}`;
                        return [newId, { ...template, id: newId }];
                    })
            );
        }
    }

    return copy;
}

/**
 * Give the copy the original's set-up with each plugin: the per-routine
 * entries a catalog entry lists as `routineSetup` (pluginCatalog.js), such as
 * which of Task Timer's buttons the routine shows. What a plugin recorded
 * there is not set-up and stays with the original (no times, as no History).
 * A plugin's data written by a newer build (a higher dataVersion than this
 * build reads) is left alone, as everywhere else. Call inside the same
 * AppState.update() that stores the copy, so the two are one change.
 *
 * Whether the plugin SHOWS in the copy is not copied: a duplicate is a new
 * routine, which shows every added default-button plugin (pluginController.js
 * watchNewRoutines).
 *
 * @param {Object} state - The live document handed to the producer
 * @param {string} fromRoutineId - The original's id
 * @param {string} toRoutineId - The copy's id
 * @param {{catalog?: ReadonlyArray<Object>}} [options] - Replace the catalog (tests)
 * @returns {string[]} Ids of the plugins whose set-up was copied
 */
export function copyRoutinePluginSetup(state, fromRoutineId, toRoutineId, { catalog = FIRST_PARTY_PLUGINS } = {}) {
    const copied = [];
    for (const entry of catalog) {
        if (!entry || !Array.isArray(entry.routineSetup) || entry.routineSetup.length === 0) continue;
        const ns = getPluginNamespace(state, entry.id);
        if (!ns || (Number.isInteger(entry.dataVersion) && ns.dataVersion > entry.dataVersion)) continue;
        if (copyPluginRoutineData(state, entry.id, entry.routineSetup, fromRoutineId, toRoutineId)) copied.push(entry.id);
    }
    return copied;
}
