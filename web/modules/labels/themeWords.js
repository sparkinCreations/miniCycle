/**
 * The active vocabulary theme's words, for labels that name tasks, cycles or
 * the Complete / Clear buttons in a sentence (Nov 2026).
 *
 * Themes rename tasks ("habits", "exercises"), cycles ("check-ins",
 * "workouts") and the buttons ("Complete Check-in", "Clear Habits"). The
 * help window's status line and tips, its mode descriptions, the mode
 * menu's tooltips, Focus View's Switch Mode dialog and the menu's Mode Info
 * take these as vars instead of saying "task" / "Complete Cycle" under
 * every theme. Read at call time, so they follow a theme or routine change.
 *
 * Pure leaf (labels only) so it can be imported statically.
 */
import { getLabel, themeNounVars } from './labelResolver.js';
import { DOM_CLASSES, DOM_IDS } from '../core/constants.js';

/**
 * @param {Object} [overrides] - e.g. { button } for Focus View's own action label
 * @returns {{tasks: string, taskWord: string, taskOne: string, taskTitle: string, aTask: string, cycles: string, cycleWord: string, cycleOne: string, cycleTitle: string, completeButton: string, clearButton: string}}
 *   tasks — the plural task noun capitalised to open a sentence ("Habits");
 *   taskWord / cycleWord — the plural nouns mid-sentence ("habits", "check-ins");
 *   taskOne / cycleOne — the singular nouns ("habit", "check-in");
 *   cycles / cycleTitle — the cycle nouns capitalised ("Check-ins", "Check-in");
 *   taskTitle — the singular task noun capitalised for a menu item ("Habit");
 *   aTask — the singular with its article ("a habit", "an exercise");
 *   completeButton / clearButton — Home View's button names.
 */
export function themeWordVars(overrides = {}) {
    // The nouns come from the resolver, which also supplies them to any label
    // on its own (Dec 2026); the button names stay here.
    return {
        ...themeNounVars(),
        completeButton: getLabel('action.completeCycle'),
        clearButton: getLabel('action.clearCompletedTasks'),
        ...overrides
    };
}

/**
 * The per-task clearing option's name in a routine's mode, for wording that
 * points at it ("Turn Clear on Reset back on to resume"): Clear on Reset in
 * Auto and Manual Cycle, Marked for Clearing in To-Do. One name everywhere —
 * the undo summary and the recurring pin messages read it from here.
 * @param {string} mode - getCycleMode() or getAutoClearMode(); 'todo' is To-Do
 * @returns {string}
 */
export function clearOptionName(mode) {
    return getLabel(mode === 'todo' ? 'taskOptions.markedForClearing' : 'taskOptions.clearOnReset');
}

/**
 * The Complete Cycle confirmation's message (Auto Cycle's due-date check and
 * Manual Cycle's Complete Cycle alike), so both say the same. When the reset
 * will remove tasks set to Clear on Reset, the message says so first — the
 * bigger loss; until Dec 2026 it named only the due dates being cleared.
 * @param {Object} args
 * @param {number} args.removed - tasks the reset removes (cycleMode.tasksRemovedOnReset)
 * @param {number} args.unchecked - unchecked tasks to warn about (0 = no unchecked warning)
 * @param {number} args.total - the routine's task count
 * @param {boolean} args.hasDueDates
 * @returns {string}
 */
export function cycleCompletionMessage({ removed = 0, unchecked = 0, total = 0, hasDueDates = false }) {
    const vars = { ...themeWordVars(), count: unchecked, total };
    const removal = removed > 0
        ? getLabel('modal.cycleRemovesTasks', { count: removed, vars: { ...themeWordVars(), count: removed, clearOption: clearOptionName('cycle') } })
        : null;
    if (unchecked > 0) {
        if (removal) {
            return getLabel(hasDueDates ? 'modal.uncheckedCycleMessageDueRemoves' : 'modal.uncheckedCycleMessageRemoves', { vars: { ...vars, removal } });
        }
        return getLabel(hasDueDates ? 'modal.uncheckedCycleMessageDue' : 'modal.uncheckedCycleMessage', { vars });
    }
    return removal
        ? getLabel('modal.resetTasksMessageRemoves', { vars: { ...vars, removal } })
        : getLabel('modal.resetTasksMessage');
}

/**
 * What the input bar's toggle does next. The one name for it in all three menus
 * (+ Actions, ☰ and Focus View's ⋯), in the active theme's words.
 * @param {boolean} isVisible - whether the bar is showing now
 * @returns {string}
 */
/** Home View's item for the bar: it always adds ("Add Habits"); the × hides it. */
export function addTasksLabel() {
    return getLabel('nav.addTasks', { vars: themeWordVars() });
}

export function inputBarToggleLabel(isVisible) {
    return getLabel(isVisible ? 'nav.hideAddTaskBar' : 'nav.addTasks', { vars: themeWordVars() });
}

/**
 * An empty-state hint with its "+" shown as the header button's own chip:
 * "Press the [+ Actions] button …". The word "Actions" sits in its own span,
 * hidden (CSS, task-list.css) whenever the header shows the + alone, so a
 * small screen reads "Press the [+] button …". Labels keep "the + button";
 * only the first "+" is wrapped. Safe for innerHTML: all three labels are
 * var-free static strings.
 *
 * The chip is a button that opens the + Actions menu itself (Dec 2026: it
 * named the button but did nothing when pressed). Its name is the header
 * button's, so it reads the same whether or not "Actions" is showing.
 *
 * @param {string} key - e.g. 'empty.noTasksHint', 'empty.firstStepHint'
 * @returns {string} HTML
 */
export function plusButtonHintHtml(key) {
    const word = getLabel('nav.quickActionsShort');
    const name = getLabel('nav.quickActionsAria');
    return getLabel(key).replace('+', `<button type="button" class="${DOM_CLASSES.EMPTY_HINT_PLUS_BTN}" aria-label="${name}" aria-controls="${DOM_IDS.QUICK_ACTIONS_MENU}">+<span class="${DOM_CLASSES.HINT_ACTIONS_WORD}"> ${word}</span></button>`);
}
