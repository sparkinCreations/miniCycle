/**
 * Plugin Intro Registry — the extension point for a plugin's short
 * introduction: a few slides, each a small diagram with a title and a line or
 * two, shown once when the plugin is added (taskOptionsCustomizer) and again
 * from its "How it works" button.
 *
 * A plugin changes how other parts of the app behave (Task Timer adds a
 * button, a clock in the Help window, times on the rows, a History tab), so it
 * explains itself in its own words and pictures. A first-party plugin
 * REGISTERS its introduction through its host (basicPluginSystem.js):
 *
 *   {
 *     pluginId: 'taskTimer',                  // filled in by the host
 *     slides: [{
 *       titleKey: 'plugin.x' | () => key,     // defaultLabels.js key; a function picks
 *       bodyKey:  'plugin.y' | () => key,     //   one when the slide is drawn (wording
 *                                             //   that depends on the user's setup)
 *       render:   () => HTMLElement           // optional: the slide's diagram,
 *     }]                                      //   a mock-up drawn with theme tokens
 *   }
 *
 * One introduction per plugin. It goes when the plugin is disabled (the host
 * registers it as a disposer), so "How it works" is offered only while the
 * plugin's code is running.
 *
 * Module state, on purpose: this file is only ever imported statically (never
 * through the loader's `?v=` URL), so the plugin system and the customizer
 * share one instance. Do not add it to moduleManifests.js.
 *
 * @module ui/pluginIntroRegistry
 */
import { LIMITS } from '../core/constants.js';
import { isValidPluginId } from '../utils/pluginData.js';

/** @type {Map<string, Object>} Registered introductions, by plugin id */
const intros = new Map();

/**
 * Check an introduction's shape. Also used for one that is shown without
 * being registered (a plugin announced before it is added, ui/pluginAnnouncement.js).
 * @param {*} def
 * @returns {string|null} Why the definition is unusable, or null when it is fine
 */
export function describePluginIntroProblem(def) {
    if (!def || typeof def !== 'object') return 'not an object';
    if (!isValidPluginId(def.pluginId)) return 'invalid pluginId';
    if (!Array.isArray(def.slides) || def.slides.length === 0) return 'slides must be a non-empty array';
    if (def.slides.length > LIMITS.PLUGIN_INTRO_MAX_SLIDES) return `at most ${LIMITS.PLUGIN_INTRO_MAX_SLIDES} slides`;
    for (const slide of def.slides) {
        if (!slide || typeof slide !== 'object') return 'a slide is not an object';
        if (typeof slide.titleKey !== 'string' && typeof slide.titleKey !== 'function') return 'a slide needs a titleKey (a key, or a function returning one)';
        if (typeof slide.bodyKey !== 'string' && typeof slide.bodyKey !== 'function') return 'a slide needs a bodyKey (a key, or a function returning one)';
        if (slide.render !== undefined && typeof slide.render !== 'function') return 'a slide render must be a function';
    }
    return null;
}

/**
 * Register a plugin's introduction. Returns the function that removes it.
 * @param {Object} def - See the module header
 * @returns {Function} Unregister
 * @throws {Error} On an unusable definition, or a plugin that already has one
 */
export function registerPluginIntro(def) {
    const problem = describePluginIntroProblem(def);
    if (problem) throw new Error(`Plugin intro rejected: ${problem}`);
    if (intros.has(def.pluginId)) throw new Error(`Plugin '${def.pluginId}' already has an intro`);
    const stored = Object.freeze({ pluginId: def.pluginId, slides: Object.freeze(def.slides.map(slide => Object.freeze({ ...slide }))) });
    intros.set(stored.pluginId, stored);
    return () => {
        if (intros.get(stored.pluginId) === stored) intros.delete(stored.pluginId);
    };
}

/**
 * @param {string} pluginId
 * @returns {Object|null} The plugin's registered introduction, or null
 */
export function getPluginIntro(pluginId) {
    return intros.get(pluginId) || null;
}

/** Forget every introduction. For boot retry and tests. */
export function clearPluginIntros() {
    intros.clear();
}
