/**
 * Focus Task Panel (DI-Pure)
 *
 * One-task-at-a-time card for focus view — the routine's "current step."
 * Carousel panel at index 0 (left of the routine list). Focus-view-only and
 * gated behind onboarding; Phase 2 registers it with the panel carousel.
 * See docs/archive/FOCUS_TASK_VIEW_PLAN.md (Phase 1, decisions D2–D5).
 *
 * Behavior contract:
 *  - Shows the FIRST INCOMPLETE task in list order (D2). ‹ › browse the full
 *    task list — including completed tasks, rendered dimmed (D3/D4) — as a
 *    temporary override that resets on routine switch / cycle reset / clear.
 *  - Completing goes through THE SAME PATH as tapping a task in the list:
 *    enableUndoSystemOnFirstInteraction → checkbox.checked flip →
 *    dispatchEvent('change') → checkMiniCycle (taskEvents.js pattern), so
 *    undo, progress, achievements, and auto-cycle detection all just work.
 *  - Mode-honoring (D5): the always-visible cycle/clear control is focus
 *    view's existing floating action button — NOT duplicated here. This panel
 *    reacts: on a cycle reset (cycleCount bump) while visible it plays a
 *    short card celebration (UI_TIMEOUTS.FOCUS_TASK_CELEBRATION) and then
 *    renders task 1.
 *  - Plugins (Dec 2026) reach the card through the same registries as the
 *    task rows, never with code of their own here: their task buttons are
 *    drawn LABELLED below the arrows (taskOptionRegistry; Task Timer's
 *    Start timer), their notes join the indicators row under the name
 *    (taskNoteRegistry: the card carries the shown task's id) — except a
 *    note a button names as its own (def.noteId), which sits beside that
 *    button, the button then an icon (Task Timer: "0:07" ⏸) — and
 *    while this panel is the one showing, their routine footer (the Timer
 *    Strip, when the user turned it on) sits at the bottom of this card
 *    (routineFooterRegistry), so the panel redraws footers on panel and
 *    view changes.
 *
 * @module ui/focusTaskPanel
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_SELECTORS, DATA_SELECTORS, DOM_CLASSES, UI_TIMEOUTS, GESTURE, EVENTS,
         DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createIconElement } from '../utils/icons.js';
import { cycleCompleteMarkHtml, clearMarkHtml } from '../utils/themeIcon.js';
import { getTaskText } from '../task/taskUtils.js';
import { formatDueLabel } from '../utils/dueDateUtils.js';
import { sortTasksBySort, TASK_SORT_DATASET_KEY, TASK_SORT_DIRECTION_DATASET_KEY } from '../utils/taskSort.js';
import { readRoutineView, nextOpenTaskInView } from '../utils/routineView.js';
import { getActiveRoutine, getActiveRoutineId, getAllDoneHintKey, getCycleMode, getAutoClearMode, getRoutine, getTaskResetIndicator, getAutoClearForMode } from '../utils/cycleMode.js';
// Plugin extension points: static-only modules, shared with the task list (never through `?v=`).
import { getTaskOption, getTaskOptionsForRoutine, applyTaskOptionState } from '../task/taskOptionRegistry.js';
import { renderTaskNotes, clearTaskNotesOn } from '../task/taskNoteRegistry.js';
import { renderRoutineFooters, getRoutineFooterCelebrationLines, onRoutineFootersRendered } from './routineFooterRegistry.js';
import { renderCompleteAllButton } from './completeAllButton.js';
import { replayAnimationClass } from '../utils/motionPreference.js';

// ============================================================================
// DEPENDENCY INJECTION
// ============================================================================

const di = createDIModule('FocusTaskPanel', {
    AppState: required(),
    // Priority accent = the task's LEVEL under the active theme (utils/priorityLevel.js)
    vocabThemeManager: required(),
    appInit: optional(null),
    // Completion-path companions (same trio the task-list tap uses)
    checkMiniCycle: optional(null),
    enableUndoSystemOnFirstInteraction: optional(null),
    safeAddEventListener: optional(null),
    getElementById: optional((id) => document.getElementById(id)),
    querySelector: optional((sel) => document.querySelector(sel)),
    getBody: optional(() => document.body)
});

export const setFocusTaskPanelDependencies = di.setDependencies;

const SUBSCRIBER_KEY = 'focusTaskPanel';

// ============================================================================
// PANEL CLASS
// ============================================================================

export class FocusTaskPanel {
    constructor() {
        this.elements = {};
        this._overrideTaskId = null;   // ‹ › browse override (D2) — null = auto (see _currentTask)
        this._afterTaskId = null;      // the last task completed from the card: auto goes on from it
        this._celebrationTimer = null;
        // The open routine's tasks the last time some were done: the cycle's
        // summary is drawn from it, because the reset (tasks unchecked or
        // cleared) is saved BEFORE the cycle count goes up.
        this._lastDone = null;
        this._boundEndCelebration = () => this._endCelebration();
        // To-Do mode's Clear (the list never clears itself in To-Do mode)
        this._boundTasksCleared = (e) => this._onTasksCleared(e);
        this._subscribed = false;
        this._onStateChange = this._onStateChange.bind(this);
        this._boundComplete = () => this._completeCurrent();
        this._boundAllDoneAction = () => this._runAllDoneAction();
        /** Focus was on the finished card's button when it was pressed: give it to task 1 after. */
        this._refocusAfterAction = false;
        this._boundPrev = () => this._step(-1);
        this._boundNext = () => this._step(1);
        // Vertical swipe-to-skip (touch): swipe up = next, down = previous
        this._touch = { startX: 0, startY: 0, tracking: false };
        this._boundTouchStart = (e) => this._onPanelTouchStart(e);
        this._boundTouchMove = (e) => this._onPanelTouchMove(e);
        this._boundTouchEnd = () => { this._touch.tracking = false; };
        this._boundPluginClick = (e) => this._onPluginActionClick(e);
        /** @type {Map<HTMLElement, MutationObserver>} A plugin item -> the watch on its note slot */
        this._noteSlotObservers = new Map();
        // The Timer Strip follows the panel the user is on (routineFooterRegistry).
        this._boundFootersFollow = () => renderRoutineFooters(this.deps.AppState.get());
        /** The open celebration's own summary phrases, or null (_drawCelebrationSummary) */
        this._celebrationLines = null;
        this._stopFooterWatch = null;
        this.initialized = false;
    }

    get deps() {
        return di.resolve();
    }

    async init() {
        if (this.initialized) return;
        const appInit = this.deps.appInit;
        if (appInit?.waitForCore) {
            await appInit.waitForCore();
        }

        this._cacheElements();
        if (!this.elements.panel) {
            console.warn('⚠️ FocusTaskPanel: #focus-task-panel markup missing — init skipped');
            return;
        }

        this._applyStaticLabels();
        this._attachListeners();
        this._subscribe();
        // Re-render when the sort chip changes so the Task tab is already in
        // the new order when the user swipes to it.
        this._boundSortChanged = () => this.render();
        this.deps.getBody?.()?.addEventListener(EVENTS.TASK_SORT_CHANGED, this._boundSortChanged);
        document.addEventListener(EVENTS.TASKS_CLEARED, this._boundTasksCleared);
        this._stopFooterWatch = onRoutineFootersRendered(() => {
            if (this._celebrationTimer) this._drawCelebrationSummary();
        });
        this.render();
        this.initialized = true;
    }

    /** Tear down listeners/subscription/timers (boot retry via destroyAllModules). */
    destroy() {
        this._cancelCelebration();
        document.removeEventListener(EVENTS.TASKS_CLEARED, this._boundTasksCleared);
        if (this._stopFooterWatch) {
            this._stopFooterWatch();
            this._stopFooterWatch = null;
        }
        if (this._subscribed) {
            this.deps.AppState.unsubscribe(SUBSCRIBER_KEY, this._onStateChange);
            this._subscribed = false;
        }
        if (this._boundSortChanged) {
            this.deps.getBody?.()?.removeEventListener(EVENTS.TASK_SORT_CHANGED, this._boundSortChanged);
            this._boundSortChanged = null;
        }
        const { completeBtn, prevBtn, nextBtn, panel, pluginActions } = this.elements;
        pluginActions?.removeEventListener('click', this._boundPluginClick);
        this._noteSlotObservers.forEach(observer => observer.disconnect());
        this._noteSlotObservers.clear();
        if (typeof document !== 'undefined') {
            for (const name of [EVENTS.PANEL_CAROUSEL_CHANGED, EVENTS.FOCUS_MODE_ACTIVATED, EVENTS.FOCUS_MODE_DEACTIVATED]) {
                document.removeEventListener(name, this._boundFootersFollow);
            }
        }
        completeBtn?.removeEventListener('click', this._boundComplete);
        this.elements.alldoneAction?.removeEventListener('click', this._boundAllDoneAction);
        prevBtn?.removeEventListener('click', this._boundPrev);
        nextBtn?.removeEventListener('click', this._boundNext);
        panel?.removeEventListener('touchstart', this._boundTouchStart);
        panel?.removeEventListener('touchmove', this._boundTouchMove);
        panel?.removeEventListener('touchend', this._boundTouchEnd);
        this.initialized = false;
    }

    /**
     * Clear the ‹ › browse override (D2). Called on routine switch, cycle
     * reset, and when the carousel leaves this panel.
     *
     * Redraws when it changed anything. The card and the arrows must agree on
     * which task is shown: _step() works from _currentTask(), so a card left
     * on the browsed task after the override went made ‹ do nothing (the place
     * had moved back to the first incomplete task, with nothing before it)
     * until some later state change redrew it. Dec 2026, reported by the user.
     */
    clearOverride() {
        // Only the browsing: the task the card goes on from (_afterTaskId) is
        // where the user is in the list, and stays when they look elsewhere.
        if (this._overrideTaskId === null) return;
        this._overrideTaskId = null;
        this.render();
    }

    // ------------------------------------------------------------------
    // Data helpers
    // ------------------------------------------------------------------

    _getActiveCycle(state = null) {
        const s = state || this.deps.AppState.get();
        const cycleId = getActiveRoutineId(s);
        const cycle = cycleId ? getRoutine(s, cycleId) : null;
        return { cycleId: cycleId ?? null, cycle: cycle ?? null };
    }

    /**
     * The routine's tasks in the order the user is looking at: the task-search
     * sort chip (A–Z / Priority / Due Date) published by taskSearch on
     * body.dataset.taskSort, through the same comparator the Routine list uses.
     * Without this the Task tab browsed routine order whatever the chip said.
     */
    _getTasks(state = null) {
        const { cycle } = this._getActiveCycle(state);
        const tasks = Array.isArray(cycle?.tasks) ? cycle.tasks : [];
        const body = this.deps.getBody?.();
        return sortTasksBySort(tasks, body?.dataset?.[TASK_SORT_DATASET_KEY] || 'default',
            body?.dataset?.[TASK_SORT_DIRECTION_DATASET_KEY] || 'asc');
    }

    /**
     * The task the card shows: the browse override if valid; else, after a
     * completion from the card, the task that comes next after it; else the
     * first incomplete task.
     *
     * "Next" is the next unchecked task after the one completed, then the
     * ones left above, skipping what the routine's search hides — the task
     * Task Timer's Start the Next Task Automatically times next
     * (utils/routineView.js), so the card and the timer agree. Browsed to the
     * middle of the list, the card goes on down from there; until Dec 2026 it
     * went back to the first unchecked task. The task it goes on from is the
     * last one checked off in this routine, on the card or anywhere else
     * (_onStateChange), and the next is worked out on every read.
     */
    _currentTask() {
        const tasks = this._getTasks();
        if (this._overrideTaskId) {
            const overridden = tasks.find(t => t.id === this._overrideTaskId);
            if (overridden) return overridden;
            this._overrideTaskId = null; // task gone (deleted/cleared) — fall through
        }
        if (this._afterTaskId) {
            const state = this.deps.AppState.get();
            const { cycleId } = this._getActiveCycle(state);
            const next = nextOpenTaskInView(tasks, readRoutineView(state, cycleId), this._afterTaskId);
            if (next) return next;
        }
        return tasks.find(t => !t.completed) ?? null;
    }

    /** 'auto' | 'manual' | 'todo' — same flag resolution as routineSwitcher. */
    _getMode() {
        return getCycleMode(this._getActiveCycle().cycle);
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------

    render() {
        const { panel, card, position, text, completeBtn, prevBtn, nextBtn,
                alldone, alldoneText, alldoneHint, recurringIndicator, dueIndicator,
                resetIndicator } = this.elements;
        if (!panel) return;

        // A celebration in progress owns the card until its timer ends
        if (this._celebrationTimer) return;
        this.elements.celebration.classList.add(DOM_CLASSES.HIDDEN);

        // Re-resolve ARIA labels/titles every render so vocab-theme switches
        // (which fire a state change → render) retheme them live (Phase 3).
        this._applyStaticLabels();

        const tasks = this._getTasks();
        const task = this._currentTask();

        const taskFacing = this._taskFacingElements();

        if (!task) {
            // All complete (or no tasks): all-done state (D5) — the floating
            // focus action button is the cycle/clear control, we just hint.
            taskFacing.forEach(el => el.classList.add(DOM_CLASSES.HIDDEN));
            alldone.classList.remove(DOM_CLASSES.HIDDEN);
            alldoneText.textContent = tasks.length ? getLabel('focusTask.allDone') : getLabel('empty.noTasks');
            // Three modes, not two. The old binary branch sent AUTO-cycle users
            // to "use the cycle button" — but the floating action button is
            // hidden by CSS in auto mode, so it named a control that is not on
            // screen. getAllDoneHintKey() owns the mapping for both this panel
            // and the home-view empty state.
            // Empty routine: this panel used to render '' here, so it showed the
            // headline with nothing under it. It briefly carried the Routine
            // panel's "open the ⋯ menu and toggle the input bar" copy instead,
            // which was worse than blank — the bar is a child of #task-view, so
            // on THIS panel it is slid off-screen with its container (measured:
            // elementFromPoint at the bar's own rect returns nothing here).
            // Following that advice opened the bar on a panel the user was not
            // looking at. Point at the panel that owns it instead: Task is the
            // run surface, Routine is where a routine gets built.
            alldoneHint.textContent = tasks.length
                ? getLabel(getAllDoneHintKey(this._getActiveCycle().cycle))
                : getLabel('empty.noTasksHintSwipe');
            this._renderAllDoneAction(tasks.length > 0 ? getCycleMode(this._getActiveCycle().cycle) : null);
            card.classList.remove('focus-task-completed');
            // An EMPTY routine gets no card chrome — a white card wrapped around
            // "your routine is empty" is a container drawing attention to its own
            // emptiness. The all-done state keeps the card: there IS a routine
            // there, it is just finished.
            card.classList.toggle(DOM_CLASSES.FOCUS_TASK_EMPTY, tasks.length === 0);
            card.style.removeProperty('--focus-task-priority');
            // No task on the card: no plugin buttons, no task note.
            delete card.dataset.taskId;
            [...(this.elements.pluginActions?.children || [])].forEach(item => this._unwatchNoteSlot(item));
            this.elements.pluginActions?.replaceChildren();
            clearTaskNotesOn(card);
            return;
        }

        alldone.classList.add(DOM_CLASSES.HIDDEN);
        card.classList.remove(DOM_CLASSES.FOCUS_TASK_EMPTY);
        taskFacing.forEach(el => el.classList.remove(DOM_CLASSES.HIDDEN));
        if (this._refocusAfterAction) {
            // The finished card's button had focus and is gone with the card:
            // hand it to the new cycle's first task, not to <body>.
            this._refocusAfterAction = false;
            completeBtn.focus();
        }

        const index = tasks.indexOf(task);
        position.textContent = getLabel('focusTask.position', {
            vars: { current: index + 1, total: tasks.length }
        });
        text.textContent = getTaskText(task);

        // Completed task being browsed via ‹ › (D4) — dimmed, button unchecks
        const isCompleted = !!task.completed;
        card.classList.toggle('focus-task-completed', isCompleted);
        completeBtn.textContent = getLabel(isCompleted ? 'focusTask.uncompleteTask' : 'focusTask.completeTask');

        // Priority accent (border-left via CSS var; transparent when not flagged).
        // The level's swatch under the active theme, never the stored hex — the
        // same rule the task list follows, so the card and the row always agree.
        const priorityColor = this.deps.vocabThemeManager.getTaskPriorityColor(task);
        if (priorityColor) {
            card.style.setProperty('--focus-task-priority', priorityColor);
        } else {
            card.style.removeProperty('--focus-task-priority');
        }

        // Indicators
        recurringIndicator.classList.toggle(DOM_CLASSES.HIDDEN, !task.recurring);
        this._renderResetIndicator(resetIndicator, task);
        // Same wording as the task list's due-date line ("Due Today · 3:00 PM").
        const dueLabel = formatDueLabel(task);
        if (dueLabel) {
            dueIndicator.textContent = getLabel('focusTask.dueLabel', { vars: { date: dueLabel } });
            dueIndicator.classList.remove(DOM_CLASSES.HIDDEN);
        } else {
            dueIndicator.classList.add(DOM_CLASSES.HIDDEN);
        }

        // ‹ › clamp at the list ends
        prevBtn.disabled = index <= 0;
        nextBtn.disabled = index >= tasks.length - 1;

        // Plugins: the card is this task's note host, and its buttons follow it.
        card.dataset.taskId = task.id;
        this._renderPluginActions(task);
        renderTaskNotes(this.deps.AppState.get());
    }

    /**
     * Plugins' task buttons for the shown task, below the arrows, so Complete
     * task and the arrows keep their place with or without plugins. The same
     * definitions as the task rows' buttons, drawn labelled ("Start timer").
     * A button with a note (def.noteId, Task Timer's time) has a slot beside
     * it that the note registry draws that note into instead of under the
     * task's name; while the note shows, the button is an icon ("0:07" ⏸,
     * _watchNoteSlot). An item already there for the same option is kept and
     * updated, so pressing it (the plugin then writes state, and the state
     * change redraws the card) does not drop keyboard focus.
     * @param {Object} task
     */
    _renderPluginActions(task) {
        const host = this.elements.pluginActions;
        if (!host) return;
        const state = this.deps.AppState.get();
        const routineId = getActiveRoutineId(state);
        const ctx = { taskId: task.id, routineId };
        const kept = new Map([...host.children].map(item => [item.dataset.pluginItem, item]));
        const items = getTaskOptionsForRoutine(state, routineId).map(def => {
            let item = kept.get(def.id);
            if (!item) item = this._createPluginItem(def);
            const button = item.querySelector(DATA_SELECTORS.pluginTaskOptionById(def.id));
            // Which task it acts on, for its click and for refreshTaskOption().
            button._pluginOptionContext = ctx;
            applyTaskOptionState(button, def, ctx);
            return item;
        });
        // Two buttons with times (Task Timer's Stopwatch and Timer) share one
        // line: their times are drawn a size smaller (focus-task-panel.css).
        host.classList.toggle(DOM_CLASSES.FOCUS_TASK_PLUGIN_ACTIONS_SEVERAL, items.filter(item => item.querySelector(DOM_SELECTORS.TASK_NOTE_SLOT_FOR)).length > 1);
        const same = items.length === host.children.length && items.every((item, i) => host.children[i] === item);
        if (!same) {
            [...host.children].forEach(item => { if (!items.includes(item)) this._unwatchNoteSlot(item); });
            host.replaceChildren(...items);
        }
    }

    /**
     * One plugin button on the card, in its item: the button, and before it
     * the slot for its note when it has one.
     * @param {Object} def - The task option definition
     * @returns {HTMLElement}
     */
    _createPluginItem(def) {
        const item = document.createElement('div');
        item.className = DOM_CLASSES.FOCUS_TASK_PLUGIN_ITEM;
        item.dataset.pluginItem = def.id;
        const button = document.createElement('button');
        button.type = 'button';
        // A compact small button at the rows' control height
        // (focus-task-panel.css), labelled, or with def.panelIconOnly its
        // icons alone (Task Timer's clock + play pill); beside its note, or
        // as a lone icon, it turns .btn-icon, which sets its own size.
        button.classList.add(DOM_CLASSES.BTN, DOM_CLASSES.BTN_SECONDARY, DOM_CLASSES.BTN_SM, DOM_CLASSES.BTN_COMPACT, DOM_CLASSES.FOCUS_TASK_PLUGIN_BTN);
        button.dataset.pluginOption = def.id;
        button.dataset.pluginOptionLabelled = 'true';
        if (def.noteId) {
            const slot = document.createElement('span');
            slot.className = DOM_CLASSES.FOCUS_TASK_PLUGIN_NOTE;
            slot.dataset.taskNoteSlotFor = def.noteId;
            item.appendChild(slot);
            this._watchNoteSlot(item, slot, button, def.noteHidesButton === true, def.panelIconOnly === true && !def.panelMarkIcon);
        } else if (def.panelIconOnly === true && !def.panelMarkIcon) {
            button.classList.add(DOM_CLASSES.BTN_ICON);
        }
        item.appendChild(button);
        return item;
    }

    /**
     * The button beside a note is an icon while the note shows and labelled
     * while it does not — or, for a definition with noteHidesButton, gone
     * while the note shows. The note comes and goes through the note registry —
     * after a list render, or a plugin's own refreshTaskNote() — not through
     * this panel, so the slot is watched rather than read after a render.
     * childList only: the note's ticking time does not wake it.
     */
    _watchNoteSlot(item, slot, button, noteHidesButton = false, roundAlone = false) {
        // def.noteHidesButton: the note has its own controls, so the button
        // that adds it (Task Timer's "Add timer") goes while it shows.
        // roundAlone: one icon and no label (def.panelIconOnly, no mark), so
        // round without its note too (Task Timer's hourglass).
        const sync = () => {
            const noted = slot.childElementCount > 0;
            button.classList.toggle(DOM_CLASSES.BTN_ICON, noted ? !noteHidesButton : roundAlone);
            button.classList.toggle(DOM_CLASSES.HIDDEN, noted && noteHidesButton);
        };
        sync();
        if (typeof MutationObserver === 'undefined') return;
        const observer = new MutationObserver(sync);
        observer.observe(slot, { childList: true });
        this._noteSlotObservers.set(item, observer);
    }

    _unwatchNoteSlot(item) {
        this._noteSlotObservers.get(item)?.disconnect();
        this._noteSlotObservers.delete(item);
    }

    /** A plugin button on the card was pressed: run its definition for the shown task. */
    async _onPluginActionClick(event) {
        const button = event.target.closest?.(`[data-plugin-option]`);
        if (!button || !this.elements.pluginActions.contains(button)) return;
        const def = getTaskOption(button.dataset.pluginOption);
        const ctx = button._pluginOptionContext;
        if (!def || !ctx) return;
        try {
            await def.onClick(ctx);
        } catch (error) {
            // A failing plugin must not break the card (as on the task rows).
            console.error(`Task option '${def.id}' failed`, error);
        }
        if (button.isConnected) applyTaskOptionState(button, def, ctx);
    }

    // ------------------------------------------------------------------
    // Actions
    // ------------------------------------------------------------------

    /**
     * Complete (or uncheck) the current task via the SAME path as tapping the
     * task in the list (taskEvents.js pattern): flip the real checkbox and
     * dispatch 'change', then run the cycle check. The re-render falls out of
     * the AppState subscription.
     */
    _completeCurrent() {
        const task = this._currentTask();
        if (!task) return;

        const taskEl = document.querySelector(DATA_SELECTORS.taskById(task.id));
        const checkbox = taskEl?.querySelector(DOM_SELECTORS.TASK_CHECKBOX);
        if (!checkbox) {
            console.warn(`⚠️ FocusTaskPanel: task ${task.id} not in the rendered list — cannot complete`);
            return;
        }

        const wasCompleted = checkbox.checked;
        this.deps.enableUndoSystemOnFirstInteraction?.();
        // Auto-advance (D2): drop any browse override BEFORE the change, so the
        // render its state update triggers shows the task that comes next
        // (_currentTask). AppState.update runs its producer and notifies
        // synchronously, so clearing afterwards (as this did until Dec 2026)
        // left the card on the task just completed while _currentTask() had
        // already moved on. Unchecking goes back to the first incomplete task.
        this._overrideTaskId = null;
        this._afterTaskId = wasCompleted ? null : task.id;
        checkbox.checked = !checkbox.checked;
        checkbox.dispatchEvent(new Event('change'));
        this.deps.checkMiniCycle?.({ lastToggledElement: taskEl });

        // Usage metric (plan Phase 3): count completions made THROUGH the
        // card so the feature's real-world use is measurable. Lives in
        // userProgress (stats home), NOT quickActions counts — those drive
        // the quick-actions MRU UI and must only contain action-button ids.
        if (!wasCompleted) {
            this.deps.AppState.update(s => {
                if (!s.userProgress) s.userProgress = {};
                s.userProgress.focusTaskCompletions = (s.userProgress.focusTaskCompletions || 0) + 1;
            });
        }
    }

    /** ‹ › browse (D3/D4): step through the FULL task list, clamped. */
    _step(direction) {
        const tasks = this._getTasks();
        if (!tasks.length) return;
        const current = this._currentTask();
        const currentIndex = current ? tasks.indexOf(current) : -1;
        const target = Math.max(0, Math.min(tasks.length - 1, currentIndex + direction));
        if (target === currentIndex) return;
        this._overrideTaskId = tasks[target].id;
        this.render();
    }

    // ------------------------------------------------------------------
    // State subscription (re-render + reset/celebration detection, D5)
    // ------------------------------------------------------------------

    _subscribe() {
        if (!this.deps.AppState.subscribe) return;
        this.deps.AppState.subscribe(SUBSCRIBER_KEY, this._onStateChange);
        this._subscribed = true;
    }

    _onStateChange(newState, oldState) {
        const newActive = getActiveRoutineId(newState);
        const oldActive = getActiveRoutineId(oldState);

        if (newActive !== oldActive) {
            // Routine switch: override + celebration are meaningless now.
            // The fields, not clearOverride(): the render below draws it once.
            this._overrideTaskId = null;
            this._afterTaskId = null;
            this._cancelCelebration();
            this.render();
            return;
        }

        // Cycle reset detection: cycleCount bump on the active cycle (fires
        // for auto-cycle last-task completion AND the manual Complete Cycle
        // button — both land on task 1, per D5).
        const routine = getRoutine(newState, newActive);
        const newCount = routine?.cycleCount ?? 0;
        const oldCount = getRoutine(oldState, oldActive)?.cycleCount ?? 0;
        if (newCount > oldCount) {
            this._overrideTaskId = null; // drawn by the render or the celebration's end below
            this._afterTaskId = null;    // a new cycle starts at the top (D5)
            const summary = this._cycleSummary(routine, newActive, newCount);
            this._lastDone = null;
            if (this._isPanelVisible()) {
                this._celebrate(summary);
                return; // render happens when the celebration ends
            }
        } else {
            this._rememberDone(routine, newActive);
            // One task checked off anywhere — the card, the list, a keyboard
            // shortcut: the card goes on from it, as Task Timer's Start the
            // Next Task Automatically does from the task it was timing.
            const checked = this._newlyCompleted(getRoutine(oldState, oldActive), routine);
            if (checked) this._afterTaskId = checked;
        }

        this.render();
    }

    /**
     * The id of the one task this change checked off, or null (none, or
     * several at once: Complete All leaves nothing to go on from).
     * @param {Object|null} before - The routine before the change
     * @param {Object|null} after - …and after
     * @returns {string|null}
     */
    _newlyCompleted(before, after) {
        const was = new Map((before?.tasks || []).map(task => [task.id, task.completed === true]));
        const done = (after?.tasks || []).filter(task => task.completed === true && was.get(task.id) === false);
        return done.length === 1 ? done[0].id : null;
    }

    _isPanelVisible() {
        return !!this.elements.panel?.classList.contains(DOM_CLASSES.SHOW);
    }

    // ------------------------------------------------------------------
    // Celebration (D5 — card-visual only; must not fight the existing
    // cycle-complete notification flow)
    // ------------------------------------------------------------------

    /**
     * To-Do mode's Clear removed tasks: while this card is on screen it shows
     * the clear ("3 tasks cleared" under the broom), and the clear badge
     * stays away (cycleCompletion.showClearAnimation).
     * @param {CustomEvent} e - detail { routineId, count }
     * @private
     */
    _onTasksCleared(e) {
        const { routineId, count } = e?.detail || {};
        if (!this._isPanelVisible() || !count) return;
        if (routineId !== getActiveRoutineId(this.deps.AppState.get())) return;
        this._overrideTaskId = null;
        this._afterTaskId = null;
        this._lastDone = null;
        this._celebrate({ todo: true, cycleCount: 0, done: count, cleared: count });
    }

    /**
     * Keep the open routine's tasks while some are done, for the summary.
     * Not overwritten by the reset itself (nothing is done then).
     * @param {Object|null} routine
     * @param {string|null} routineId
     * @private
     */
    _rememberDone(routine, routineId) {
        const tasks = Array.isArray(routine?.tasks) ? routine.tasks : [];
        const done = tasks.filter(task => task?.completed === true).length;
        if (done === 0) return;
        this._lastDone = { routineId, done, ids: tasks.map(task => task?.id).filter(Boolean) };
    }

    /**
     * What the finished cycle did, from state (never the DOM): its number,
     * how many tasks were done, and how many the reset took off the list
     * (Clear on Reset, or every done task in To-Do mode).
     * @param {Object|null} routine - the routine after the reset
     * @param {string|null} routineId
     * @param {number} cycleCount
     * @returns {{todo: boolean, cycleCount: number, done: number, cleared: number}}
     * @private
     */
    _cycleSummary(routine, routineId, cycleCount) {
        const before = this._lastDone && this._lastDone.routineId === routineId ? this._lastDone : null;
        const remaining = new Set((Array.isArray(routine?.tasks) ? routine.tasks : []).map(task => task?.id));
        return {
            todo: getCycleMode(routine) === 'todo',
            cycleCount,
            done: before ? before.done : 0,
            cleared: before ? before.ids.filter(id => !remaining.has(id)).length : 0
        };
    }

    /**
     * The finished cycle, on the card: it glows green and says what was done,
     * then task 1 shows. This stands in for the green check badge while the
     * Task tab is on screen (cycleCompletion.showCompletionAnimation skips the
     * badge then). A tap on the card ends it sooner.
     * @param {{todo: boolean, cycleCount: number, done: number, cleared: number}|null} summary
     * @param {number} [durationMs]
     * @private
     */
    _celebrate(summary = null, durationMs = UI_TIMEOUTS.FOCUS_TASK_CELEBRATION) {
        this._cancelCelebration();
        const { celebration, celebrationText, celebrationMark, alldone, card } = this.elements;
        // The mark the matching Home View badge shows: in To-Do mode a clear,
        // so the clear badge's broom on its blue; otherwise the green check (or
        // the theme's mark). Trusted markup from icons.js / the theme's emoji.
        const isClear = summary?.todo === true;
        if (celebrationMark) {
            celebrationMark.innerHTML = isClear ? clearMarkHtml() : cycleCompleteMarkHtml();
            celebrationMark.classList.toggle(DOM_CLASSES.FOCUS_TASK_CELEBRATION_CLEAR, isClear);
        }
        card?.classList.toggle(DOM_CLASSES.FOCUS_TASK_CELEBRATION_CLEAR, isClear);

        // Hide task-facing content + all-done; show the celebration card.
        // The same list render() shows and hides: the plugin buttons were
        // missing from a copy of it here, so "Start timer" sat on the
        // cycle-complete card (Dec 2026).
        [...this._taskFacingElements(), alldone].filter(Boolean)
            .forEach(el => el.classList.add(DOM_CLASSES.HIDDEN));

        const lines = [];
        const noun = (count) => getLabel('noun.task', { count });
        if (summary?.todo) {
            // To-Do mode clears; it has no cycles to number.
            celebrationText.textContent = summary.cleared > 0
                ? getLabel('focusTask.summaryClearedTodo', { vars: { count: summary.cleared, noun: noun(summary.cleared) } })
                : getLabel('notify.cycleComplete');
        } else {
            celebrationText.textContent = getLabel('notify.cycleComplete');
            if (summary) {
                lines.push(getLabel('focusTask.summaryCycle', { vars: { count: summary.cycleCount } }));
                if (summary.done > 0) lines.push(getLabel('focusTask.summaryDone', { vars: { count: summary.done, noun: noun(summary.done) } }));
                if (summary.cleared > 0) lines.push(getLabel('focusTask.summaryCleared', { vars: { count: summary.cleared } }));
            }
        }
        this._celebrationLines = { lines, cycleNumber: summary && !summary.todo ? summary.cycleCount : null };
        this._drawCelebrationSummary();
        celebration.classList.remove(DOM_CLASSES.HIDDEN);
        // A To-Do routine is empty once its tasks are cleared, and an empty
        // routine has no card (text straight on the page). The summary keeps
        // the card until the render after it puts the empty state back.
        card?.classList.remove(DOM_CLASSES.FOCUS_TASK_EMPTY);
        card?.classList.add(DOM_CLASSES.FOCUS_TASK_CARD_CELEBRATING);
        card?.addEventListener('click', this._boundEndCelebration);

        this._celebrationTimer = setTimeout(() => this._endCelebration(), durationMs);
    }

    /**
     * The finished card's own button: the routine's next step, where the user
     * is already looking (Dec 2026 review — the card said "Use the cycle
     * button" and the user still had to find it at the bottom right). Manual
     * Cycle: Complete Cycle; To-Do: Clear Completed Tasks — Home View's names
     * and glyphs (renderCompleteAllButton), in the theme's words. It replaces
     * the hint that pointed at the button. Auto Cycle resets by itself and an
     * empty routine has nothing to finish: no button, the hint stays.
     * @param {'auto'|'manual'|'todo'|null} mode - null: no tasks
     * @private
     */
    _renderAllDoneAction(mode) {
        const { alldoneAction, alldoneHint } = this.elements;
        if (!alldoneAction) return;
        const offered = mode === 'manual' || mode === 'todo';
        alldoneAction.classList.toggle(DOM_CLASSES.HIDDEN, !offered);
        alldoneHint?.classList.toggle(DOM_CLASSES.HIDDEN, offered);
        if (!offered) return;
        const isToDo = mode === 'todo';
        renderCompleteAllButton(alldoneAction, isToDo, getLabel(isToDo ? 'action.clearCompletedTasks' : 'action.completeCycle'));
        alldoneAction.dataset.mode = mode;
    }

    /**
     * The finished card's button pressed: exactly what Home View's button and
     * Focus View's bottom-right one do — the same #completeAll press, so its
     * confirmation, celebration and Undo come along unchanged.
     * @private
     */
    _runAllDoneAction() {
        const btn = this.elements.alldoneAction;
        if (!btn) return;
        replayAnimationClass(btn, DOM_CLASSES.ACTION_PLAYING,
            btn.dataset.mode === 'todo' ? '--anim-action-sweep' : '--anim-action-spin');
        this._refocusAfterAction = document.activeElement === btn;
        this.deps.getElementById(DOM_IDS.COMPLETE_ALL)?.click();
    }

    /**
     * What the card shows only while it shows a task: position, name, Complete
     * task, the plugins' buttons (and the notes beside them) and the arrows.
     * One list, for render() and the celebration alike.
     * @returns {HTMLElement[]}
     * @private
     */
    _taskFacingElements() {
        const { position, text, completeBtn, pluginActions, prevBtn } = this.elements;
        return [position, text, completeBtn, pluginActions, prevBtn?.parentElement].filter(Boolean);
    }

    /**
     * The summary under "Cycle complete!": the card's own phrases, then the
     * plugins' ("0:03 timed"), in the same style; their strips are hidden
     * while the card celebrates (focus-task-panel.css). Drawn again when a
     * plugin redraws its strip during the celebration, because the timer
     * records the completed cycle just after the card first draws.
     * @private
     */
    _drawCelebrationSummary() {
        const { celebrationSummary } = this.elements;
        if (!celebrationSummary || !this._celebrationLines) return;
        const { lines, cycleNumber } = this._celebrationLines;
        const all = [...lines];
        if (cycleNumber !== null) {
            const state = this.deps.AppState.get();
            all.push(...getRoutineFooterCelebrationLines(state, getActiveRoutineId(state), cycleNumber));
        }
        celebrationSummary.classList.toggle(DOM_CLASSES.HIDDEN, all.length === 0);
        // Unchanged: left alone, so a redraw does not churn the card.
        const shown = [...celebrationSummary.children].map(item => item.textContent);
        if (shown.length === all.length && shown.every((text, i) => text === all[i])) return;
        celebrationSummary.replaceChildren(...all.map((line) => {
            const item = document.createElement('span');
            item.textContent = line;
            return item;
        }));
    }

    /** The celebration's end, on its timer or a tap: task 1 of the new cycle. */
    _endCelebration() {
        if (!this._celebrationTimer) return;
        this._cancelCelebration();
        this.render(); // fresh cycle → task 1
    }

    _cancelCelebration() {
        const { card } = this.elements;
        this._celebrationLines = null;
        card?.removeEventListener('click', this._boundEndCelebration);
        card?.classList.remove(DOM_CLASSES.FOCUS_TASK_CARD_CELEBRATING, DOM_CLASSES.FOCUS_TASK_CELEBRATION_CLEAR);
        if (this._celebrationTimer) {
            clearTimeout(this._celebrationTimer);
            this._celebrationTimer = null;
            this.elements.celebration?.classList.add(DOM_CLASSES.HIDDEN);
        }
    }

    // ------------------------------------------------------------------
    // Wiring
    // ------------------------------------------------------------------

    /**
     * Broom / 📌 — whether this task survives a reset or clear.
     *
     * The rule is NOT "show what deleteWhenComplete says": it differs per mode
     * and special-cases recurring tasks in both directions, so it is derived by
     * getTaskResetIndicator, shared with the routine list (taskDOM). Without
     * that sharing the same task could show 🧹 in the list and nothing here.
     *
     * Given a name rather than aria-hidden (as the recurring glyph is) because
     * this one carries information the card shows nowhere else.
     */
    _renderResetIndicator(el, task) {
        if (!el) return;

        const state = this.deps.AppState.get();
        const cycle = getActiveRoutine(state);
        const mode = getAutoClearMode(cycle);

        const indicator = getTaskResetIndicator({
            autoClear: getAutoClearForMode(task, mode, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS),
            isRecurring: !!task.recurring,
            mode
        });

        if (!indicator) {
            el.classList.add(DOM_CLASSES.HIDDEN);
            el.textContent = '';
            el.removeAttribute('aria-label');
            el.removeAttribute('title');
            return;
        }

        const isClear = indicator === 'clear';
        const name = getLabel(isClear ? 'focusTask.indicatorClear' : 'focusTask.indicatorKeep');
        // The broom is an SVG (🧹 is an emoji older devices cannot draw); 📌 is old enough.
        if (isClear) el.replaceChildren(createIconElement('broom-color'));
        else el.textContent = '📌';
        el.setAttribute('aria-label', name);
        el.setAttribute('title', name);
        el.classList.remove(DOM_CLASSES.HIDDEN);
    }

    _cacheElements() {
        const byId = this.deps.getElementById;
        this.elements = {
            panel: byId(DOM_IDS.FOCUS_TASK_PANEL),
            position: byId(DOM_IDS.FOCUS_TASK_POSITION),
            text: byId(DOM_IDS.FOCUS_TASK_TEXT),
            recurringIndicator: byId(DOM_IDS.FOCUS_TASK_RECURRING_INDICATOR),
            dueIndicator: byId(DOM_IDS.FOCUS_TASK_DUE_INDICATOR),
            resetIndicator: byId(DOM_IDS.FOCUS_TASK_RESET_INDICATOR),
            completeBtn: byId(DOM_IDS.FOCUS_TASK_COMPLETE_BTN),
            pluginActions: byId(DOM_IDS.FOCUS_TASK_PLUGIN_ACTIONS),
            prevBtn: byId(DOM_IDS.FOCUS_TASK_PREV_BTN),
            nextBtn: byId(DOM_IDS.FOCUS_TASK_NEXT_BTN),
            alldone: byId(DOM_IDS.FOCUS_TASK_ALLDONE),
            alldoneText: byId(DOM_IDS.FOCUS_TASK_ALLDONE_TEXT),
            alldoneHint: byId(DOM_IDS.FOCUS_TASK_ALLDONE_HINT),
            alldoneAction: byId(DOM_IDS.FOCUS_TASK_ALLDONE_ACTION),
            celebration: byId(DOM_IDS.FOCUS_TASK_CELEBRATION),
            celebrationText: byId(DOM_IDS.FOCUS_TASK_CELEBRATION_TEXT),
            celebrationSummary: byId(DOM_IDS.FOCUS_TASK_CELEBRATION_SUMMARY),
            celebrationMark: byId(DOM_IDS.FOCUS_TASK_CELEBRATION_MARK)
        };
        this.elements.card = this.elements.panel?.querySelector('.focus-task-card') ?? null;
    }

    /** ARIA labels + titles (getLabel — refreshed values on re-init only;
     *  visible text refreshes every render()). */
    _applyStaticLabels() {
        const { panel, prevBtn, nextBtn, completeBtn } = this.elements;
        panel.setAttribute('aria-label', getLabel('focusTask.panelAria'));
        // render() words it for the current task; until the first render it
        // was an empty button (accessibility audits flag it).
        if (completeBtn && !completeBtn.textContent.trim()) {
            completeBtn.textContent = getLabel('focusTask.completeTask');
        }
        prevBtn.setAttribute('aria-label', getLabel('focusTask.prevTask'));
        prevBtn.title = getLabel('focusTask.prevTask');
        nextBtn.setAttribute('aria-label', getLabel('focusTask.nextTask'));
        nextBtn.title = getLabel('focusTask.nextTask');
    }

    _attachListeners() {
        const add = this.deps.safeAddEventListener
            || ((el, ev, fn, opts) => el.addEventListener(ev, fn, opts));
        add(this.elements.completeBtn, 'click', this._boundComplete);
        if (this.elements.alldoneAction) add(this.elements.alldoneAction, 'click', this._boundAllDoneAction);
        add(this.elements.prevBtn, 'click', this._boundPrev);
        add(this.elements.nextBtn, 'click', this._boundNext);
        // Vertical swipe-to-skip — scoped to the PANEL element (not document),
        // so it can't fight gesturePanelManager's horizontal detection, and
        // pull-to-refresh is gated off while this panel is shown.
        add(this.elements.panel, 'touchstart', this._boundTouchStart, { passive: true });
        add(this.elements.panel, 'touchmove', this._boundTouchMove, { passive: true });
        add(this.elements.panel, 'touchend', this._boundTouchEnd, { passive: true });
        if (this.elements.pluginActions) add(this.elements.pluginActions, 'click', this._boundPluginClick);
        // Panel or view changes move the plugin footer between this card and
        // the routine card (destroy() removes these).
        for (const name of [EVENTS.PANEL_CAROUSEL_CHANGED, EVENTS.FOCUS_MODE_ACTIVATED, EVENTS.FOCUS_MODE_DEACTIVATED]) {
            document.addEventListener(name, this._boundFootersFollow);
        }
    }

    /** Track a vertical swipe unless it starts on an interactive control. */
    _onPanelTouchStart(event) {
        if (event.target.closest('button, input, select, textarea, a[href]')) {
            this._touch.tracking = false;
            return;
        }
        const touch = event.touches?.[0];
        if (!touch) return;
        this._touch = { startX: touch.clientX, startY: touch.clientY, tracking: true };
    }

    /**
     * Swipe up = next task, swipe down = previous (D3 follow-up, plan Phase 3).
     * Requires the move to be predominantly vertical so horizontal panel
     * swipes (handled by gesturePanelManager) are never double-interpreted.
     */
    _onPanelTouchMove(event) {
        if (!this._touch.tracking) return;
        const touch = event.touches?.[0];
        if (!touch) return;
        const dx = touch.clientX - this._touch.startX;
        const dy = touch.clientY - this._touch.startY;
        if (Math.abs(dy) < GESTURE.VERTICAL_SWIPE) return;
        if (Math.abs(dy) < Math.abs(dx) * GESTURE.AXIS_DOMINANCE_RATIO) return; // not vertical enough
        this._touch.tracking = false; // consume — one step per gesture
        this._step(dy < 0 ? 1 : -1);
    }
}

// ============================================================================
// SINGLETON + INIT (dueDates pattern — moduleLoader init-fn branch)
// ============================================================================

let focusTaskPanel = null;

export async function initFocusTaskPanel() {
    if (!focusTaskPanel) focusTaskPanel = new FocusTaskPanel();
    // init() is idempotent (initialized flag) — safe to call again after a
    // destroy() (boot retry) to rebuild listeners + subscription.
    await focusTaskPanel.init();
    return focusTaskPanel;
}

export function getFocusTaskPanel() {
    return focusTaskPanel;
}
