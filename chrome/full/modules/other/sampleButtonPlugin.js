/**
 * Sample Button Plugin — a harmless plugin for exercising the plugin system.
 *
 * Listed in pluginCatalog.js as dev-only: it appears in Customize Task Buttons
 * on the local dev server and nowhere else. It adds one toggle button (a star)
 * to each task of the routines it is shown in, and remembers which tasks are
 * starred in its own data namespace. It changes nothing about a task.
 *
 * It is also the reference for how a catalog plugin is written:
 * - a plain definition — no imports from the plugin system (see
 *   PluginManager.definePlugin for why);
 * - everything it may do arrives as `host`;
 * - its data is keyed by stable routine and task ids, never by titles;
 * - its button's state comes from its data, never from the DOM.
 *
 * @module other/sampleButtonPlugin
 */

const OPTION_ID = 'sampleButton.star';

/**
 * @param {Object} host
 * @param {{taskId: string, routineId: string}} ctx
 * @returns {boolean} True when this task is starred
 */
function isStarred(host, ctx) {
    const starred = host.getData()?.starred?.[ctx.routineId];
    return Array.isArray(starred) && starred.includes(ctx.taskId);
}

const definition = Object.freeze({
    id: 'sampleButton',

    onLoad(host) {
        host.registerTaskOption({
            id: OPTION_ID,
            icon: 'star',
            labelKey: (ctx) => isStarred(host, ctx) ? 'plugin.sampleButtonUnstar' : 'plugin.sampleButtonStar',
            isPressed: (ctx) => isStarred(host, ctx),
            onClick: async (ctx) => {
                await host.updateData(data => {
                    if (!data.starred) data.starred = {};
                    const list = Array.isArray(data.starred[ctx.routineId]) ? data.starred[ctx.routineId] : [];
                    data.starred[ctx.routineId] = list.includes(ctx.taskId)
                        ? list.filter(id => id !== ctx.taskId)
                        : [...list, ctx.taskId];
                });
                host.refreshTaskOption(OPTION_ID, ctx.taskId);
            }
        });
    },

    // A removed task takes its star with it; everything else is left alone.
    async onEvent(event, host) {
        if (event.type !== 'taskRemoved') return;
        if (!isStarred(host, { routineId: event.routineId, taskId: event.taskId })) return;
        await host.updateData(data => {
            data.starred[event.routineId] = data.starred[event.routineId].filter(id => id !== event.taskId);
        });
    }
});

/**
 * Module-loader entry point: returns the definition the plugin controller
 * hands to PluginManager.definePlugin().
 * @returns {Object}
 */
export function initSampleButtonPlugin() {
    return definition;
}
