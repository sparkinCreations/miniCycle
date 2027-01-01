/**
 * Task Search Module (DI-Pure)
 *
 * Provides inline task search/filter functionality:
 * - Shows search icon when 3+ tasks exist
 * - Expands to inline search input on click
 * - Filters tasks in real-time as user types
 * - Filter chips: All | Incomplete | Completed | Priority | Due Date | Recurring
 * - Sort chips: Default | A–Z | Priority First | Due Date
 * - Each routine keeps its own search, filter and sort (its "view"), saved
 *   with the user's data in state.appState.routineViews, so switching
 *   routines or reloading brings back what that routine was showing
 *   (Dec 2026; until then one search followed the user into every routine)
 *
 * @module modules/ui/taskSearch
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_SELECTORS, DOM_CLASSES, DATA_SELECTORS, EVENTS, LIMITS, DEBOUNCE, LABEL_BINDING } from '../core/constants.js';
import { compareTasksBySort, SORT_DIRECTION, TASK_SORT_DATASET_KEY, TASK_SORT_DIRECTION_DATASET_KEY } from '../utils/taskSort.js';
import { getLabel } from '../labels/labelResolver.js';
import { bindLabel } from '../labels/labelBinding.js';
import { getActiveRoutine, getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import { prefersReducedMotion } from '../utils/motionPreference.js';
import { taskMatchesView } from '../utils/routineView.js';
import { announce } from '../utils/announce.js';

// ============================================================================
// CONSTANTS
// ============================================================================

const TASK_THRESHOLD = LIMITS.TASK_SEARCH_MIN_TASKS; // Show search when this many tasks exist

/** @returns {boolean} True on touch-primary devices (phones/tablets) */
function _isMobileTouch() {
    return ('ontouchstart' in window || navigator.maxTouchPoints > 0)
        && window.matchMedia('(pointer: coarse)').matches;
}

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('TaskSearch', {
    // The Priority chip and "Priority First" read the task's LEVEL from state
    // (utils/priorityLevel.js, through utils/routineView.js and taskSort.js) —
    // the DOM's high-priority class is only on/off and cannot put Medium
    // before Low. (vocabThemeManager was required for that read until Dec
    // 2026; its getTaskPriorityLevel is the same getPriorityLevel.)
    AppState: required(),
    getElementById: optional((id) => document.getElementById(id)),
    querySelectorAll: optional((sel) => document.querySelectorAll(sel)),
    getBody: optional(() => document.body),
    safeAddEventListener: optional(null)
});

/**
 * Set dependencies for TaskSearch module
 * @param {Object} dependencies - Injected dependencies
 */
export const setTaskSearchDependencies = (dependencies) => di.setDependencies(dependencies);

// ============================================================================
// MODULE STATE
// ============================================================================

let isSearchExpanded = false;
let isInitialized = false;
let currentFilter = 'all';        // persists across open/close
let currentSort = 'default';      // persists across open/close
let currentSortDirection = SORT_DIRECTION.ASC;   // tapping the active chip again flips it
let domSorted = false;            // the list's rows are in a sort's order, not the routine's own
let filterGroupCollapsed = true;  // filter chips show only active chip when true
let _pageOverlay = null;          // mobile-only: full-page edit-focus overlay
let _innerOverlay = null;         // mobile-only: inner overlay inside task list container
let _searchOverlayDismissTimer = null; // debounce overlay removal on blur → refocus
let lastShownCount = 0;            // tasks the last filter pass kept on screen (its own decisions)
let _titleReachObserver = null;    // keeps the title clear of the search button as it changes width
let _refilterQueued = false;       // one re-filter per burst of state changes (see onTaskStateChange)
let _subscribed = false;           // the AppState subscription is live
let _listeners = [];               // [element, event, handler] for every listener initTaskSearch added
let _viewRoutineId = null;         // the routine whose view the search controls hold (syncRoutineView)
let _viewSaveTimer = null;         // a change to that view waiting to be saved (scheduleViewSave)
let _showingView = false;          // the controls are being set from a saved view: not a change to save
let _noMatchKey = '';              // the label of the "No tasks match" message on screen ('' = none)

/** AppState subscription key: a task change re-runs an active search, filter or sort. */
const SUBSCRIBER_KEY = 'taskSearch';

/** A routine nobody has searched, filtered or sorted. Not saved: it is what "no saved view" means. */
const CLEAN_VIEW = Object.freeze({ query: '', filter: 'all', sort: 'default', direction: SORT_DIRECTION.ASC, open: false });

// ============================================================================
// MODULE IMPLEMENTATION
// ============================================================================

/**
 * Initialize task search functionality
 * Sets up event listeners for search button, input, clear, filter chips, sort chips
 */
export function initTaskSearch() {
    if (isInitialized) return { destroy: destroyTaskSearch };

    const deps = di.resolve();

    const container = deps.getElementById(DOM_IDS.TASK_SEARCH_CONTAINER);
    const searchBtn = deps.getElementById(DOM_IDS.TASK_SEARCH_BTN);
    const searchInput = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT);
    const clearBtn = deps.getElementById(DOM_IDS.TASK_SEARCH_CLEAR);
    const inputRow = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT_ROW);
    const filterRow = deps.getElementById(DOM_IDS.TASK_FILTER_SORT_ROW);

    if (!container || !searchBtn || !searchInput || !clearBtn || !inputRow) {
        console.warn('⚠️ TaskSearch: Required DOM elements not found');
        return;
    }

    const addListener = deps.safeAddEventListener || ((el, evt, fn) => el.addEventListener(evt, fn));
    // Every listener is recorded so destroyTaskSearch can take it off again.
    const safeAdd = (el, evt, fn) => {
        if (!el) return;
        addListener(el, evt, fn);
        _listeners.push([el, evt, fn]);
    };

    // The button changes width with the count and the font: the title's clear
    // space follows it (syncTitleReach). Disconnected by destroyTaskSearch().
    if (typeof ResizeObserver === 'function' && !_titleReachObserver) {
        _titleReachObserver = new ResizeObserver(() => syncTitleReach());
        _titleReachObserver.observe(container);
    }

    // A task change must re-judge the list: checking a task under Incomplete
    // left it on screen (Dec 2026 report), because only a full render or an
    // added task re-ran the filter. Unsubscribed by destroyTaskSearch().
    if (!_subscribed) {
        deps.AppState.subscribe(SUBSCRIBER_KEY, onTaskStateChange);
        _subscribed = true;
    }

    // Toggle search input on button click
    safeAdd(searchBtn, 'click', () => {
        toggleSearchInput();
    });

    // Filter tasks as user types
    safeAdd(searchInput, 'input', (e) => {
        applyFiltersAndSort(e.target.value);
        scheduleViewSave();
    });

    // Clear search on X button click - collapse if already empty
    safeAdd(clearBtn, 'click', () => {
        if (searchInput.value.trim() === '') {
            collapseSearch();
        } else {
            clearSearch();
        }
    });

    // The "No tasks match" message's Clear search words (syncNoMatch)
    const noMatchClear = deps.getElementById(DOM_IDS.TASK_SEARCH_EMPTY)
        ?.querySelector(`.${DOM_CLASSES.TASK_SEARCH_EMPTY_CLEAR}`);
    safeAdd(noMatchClear, 'click', clearNarrowing);

    // Clear search on Escape key
    safeAdd(searchInput, 'keydown', (e) => {
        if (e.key === 'Escape') {
            clearSearch();
            collapseSearch();
        }
    });

    // Mobile: show overlay when search input is focused (keyboard visible)
    // Dims everything behind the search bar for a focused search experience
    safeAdd(searchInput, 'focus', () => {
        if (_isMobileTouch()) {
            // Cancel pending dismiss if focus returned quickly (e.g., after chip tap)
            if (_searchOverlayDismissTimer) {
                clearTimeout(_searchOverlayDismissTimer);
                _searchOverlayDismissTimer = null;
            }
            _showSearchOverlay();
        }
    });

    safeAdd(searchInput, 'blur', () => {
        if (_isMobileTouch()) {
            // Delay overlay removal — if the user tapped a filter/sort chip,
            // focus will return to the input shortly. Without this delay the
            // overlay would flash off and back on.
            _searchOverlayDismissTimer = setTimeout(() => {
                _searchOverlayDismissTimer = null;
                _hideSearchOverlay();
            }, 150);
        }
    });

    // Filter chip click handlers — collapsed by default, expand on click, collapse after selection
    if (filterRow) {
        const filterChipGroup = filterRow.querySelector(DOM_SELECTORS.FILTER_CHIP_GROUP);

        filterRow.querySelectorAll(DOM_SELECTORS.FILTER_CHIP).forEach(btn => {
            safeAdd(btn, 'click', () => {
                if (filterGroupCollapsed) {
                    // Expand to show all options — don't change filter yet
                    filterGroupCollapsed = false;
                    filterChipGroup?.classList.remove(DOM_CLASSES.COLLAPSED);
                    filterChipGroup?.setAttribute('aria-expanded', 'true');
                    return;
                }

                // Expanded: set selected filter + collapse
                currentFilter = btn.dataset.filter;
                filterRow.querySelectorAll(DOM_SELECTORS.FILTER_CHIP).forEach(b => {
                    const selected = b === btn;
                    b.classList.toggle(DOM_CLASSES.ACTIVE, selected);
                    b.setAttribute('aria-pressed', String(selected));
                });
                filterGroupCollapsed = true;
                filterChipGroup?.classList.add(DOM_CLASSES.COLLAPSED);
                filterChipGroup?.setAttribute('aria-expanded', 'false');
                applyFiltersAndSort(searchInput.value || '');
                scheduleViewSave();
            });
        });

        // Sort chip click handlers — tapping the active chip again reverses its direction
        syncSortChipUi(filterRow);
        filterRow.querySelectorAll(DOM_SELECTORS.SORT_CHIP).forEach(btn => {
            safeAdd(btn, 'click', () => {
                const isAlreadyActive = btn.classList.contains(DOM_CLASSES.ACTIVE);
                if (isAlreadyActive && btn.dataset.sort !== 'default') {
                    // Tapping the active chip again reverses it (A–Z ↔ Z–A,
                    // soonest ↔ latest, high ↔ low). Until Oct 2026 this went
                    // back to Default; Default is its own chip for that.
                    currentSortDirection = currentSortDirection === SORT_DIRECTION.DESC
                        ? SORT_DIRECTION.ASC : SORT_DIRECTION.DESC;
                } else {
                    currentSort = btn.dataset.sort;
                    currentSortDirection = SORT_DIRECTION.ASC;
                }
                // Default puts the rows back in the routine's own order
                // (applySortToDOM): nothing to clear here.
                syncSortChipUi(filterRow);
                applyFiltersAndSort(searchInput.value || '');
                scheduleViewSave();
            });
        });
    }

    isInitialized = true;

    // The open routine's saved view (a returning user's search after a
    // reload), then the task count; tasks are already rendered by coreBoot
    // before this runs, so the view is applied to them at once.
    syncRoutineView();
    updateSearchVisibility(getTaskCount());
    reapplyActiveFilter();

    // The loader keeps what init returns and calls its destroy() on a boot
    // retry (destroyAllModules); returning nothing left this module out.
    return { destroy: destroyTaskSearch };
}

/**
 * Toggle search input visibility
 */
function toggleSearchInput() {
    if (isSearchExpanded) {
        collapseSearch();
    } else {
        expandSearch();
    }
}

/**
 * Expand search input and filter/sort row
 */
function expandSearch() {
    const deps = di.resolve();
    const searchInput = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT);
    const inputRow = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT_ROW);

    if (openSearchBar()) {
        scheduleViewSave();

        // Mobile: don't auto-focus — let user tap the search bar to bring up keyboard.
        // Desktop: focus immediately for keyboard-first workflow.
        if (!_isMobileTouch()) {
            searchInput?.focus({ focusVisible: false });
        }

        // Re-apply current filter/sort in case tasks changed while closed
        applyFiltersAndSort(searchInput?.value || '');

        // A list scrolled down would open the bar out of sight at its top:
        // bring it into view (only as far as needed; at once with Reduce Motion).
        inputRow.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
    syncSearchIndicator();
}

/**
 * Open the search bar, and nothing else: no focus, no scroll, no filter
 * pass. expandSearch adds those for the user's tap; a saved view reopening
 * the bar (showView) must not take the focus or move the page.
 * @returns {boolean} True when the bar is there to open
 */
function openSearchBar() {
    const deps = di.resolve();
    const searchBtn = deps.getElementById(DOM_IDS.TASK_SEARCH_BTN);
    const inputRow = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT_ROW);
    const filterRow = deps.getElementById(DOM_IDS.TASK_FILTER_SORT_ROW);
    if (!inputRow || !searchBtn) return false;
    inputRow.classList.remove(DOM_CLASSES.HIDDEN);
    filterRow?.classList.remove(DOM_CLASSES.HIDDEN);
    searchBtn.classList.add(DOM_CLASSES.ACTIVE);
    searchBtn.setAttribute('aria-expanded', 'true');
    isSearchExpanded = true;
    syncNoMatchClear();
    return true;
}

/**
 * Show edit-focus overlays behind the search bar on mobile.
 * Reuses the same two-overlay pattern as taskCRUD inline editing:
 *   1. Full-page overlay dims the entire app
 *   2. Inner overlay dims non-search content within the task card
 *   3. Search input row is raised as edit-focus-target
 */
function _showSearchOverlay() {
    if (_pageOverlay) return;

    const deps = di.resolve();
    const body = deps.getBody();
    const inputRow = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT_ROW);
    const taskView = inputRow?.closest('#' + DOM_IDS.TASK_VIEW);
    const taskListContainer = inputRow?.closest(DOM_SELECTORS.TASK_LIST_CONTAINER);

    // 1. Full-page overlay
    _pageOverlay = document.createElement('div');
    _pageOverlay.className = `${DOM_CLASSES.EDIT_FOCUS_OVERLAY} ${DOM_CLASSES.SEARCH_PAGE_OVERLAY}`;
    // Tapping the overlay blurs the input (dismisses keyboard + overlays)
    _pageOverlay._clickHandler = () => {
        deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT)?.blur();
    };
    _pageOverlay.addEventListener('click', _pageOverlay._clickHandler);
    body.appendChild(_pageOverlay);

    // 2. Raise task-view above the page overlay
    if (taskView) taskView.classList.add(DOM_CLASSES.EDIT_FOCUS_RAISED);

    // 3. Inner overlay inside the task list container
    if (taskListContainer) {
        _innerOverlay = document.createElement('div');
        _innerOverlay.className = `${DOM_CLASSES.EDIT_FOCUS_OVERLAY} ${DOM_CLASSES.EDIT_FOCUS_INNER}`;
        taskListContainer.appendChild(_innerOverlay);
    }

    // 4. Raise search input row above inner overlay
    inputRow?.classList.add(DOM_CLASSES.EDIT_FOCUS_TARGET);

    // Double rAF for smooth fade-in (matches taskCRUD pattern)
    requestAnimationFrame(() => requestAnimationFrame(() => {
        _pageOverlay?.classList.add(DOM_CLASSES.EDIT_FOCUS_ACTIVE);
        _innerOverlay?.classList.add(DOM_CLASSES.EDIT_FOCUS_ACTIVE);
    }));
}

/**
 * Remove edit-focus overlays for mobile search
 */
function _hideSearchOverlay() {
    if (_searchOverlayDismissTimer) {
        clearTimeout(_searchOverlayDismissTimer);
        _searchOverlayDismissTimer = null;
    }

    if (!_pageOverlay) return;

    const deps = di.resolve();
    const inputRow = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT_ROW);
    const taskView = inputRow?.closest('#' + DOM_IDS.TASK_VIEW);

    // Remove target highlight
    inputRow?.classList.remove(DOM_CLASSES.EDIT_FOCUS_TARGET);

    // Remove raised state from task-view
    if (taskView) taskView.classList.remove(DOM_CLASSES.EDIT_FOCUS_RAISED);

    // Remove inner overlay
    if (_innerOverlay) {
        _innerOverlay.remove();
        _innerOverlay = null;
    }

    // Remove page overlay
    _pageOverlay.removeEventListener('click', _pageOverlay._clickHandler);
    _pageOverlay.remove();
    _pageOverlay = null;
}

/**
 * Collapse search input and filter/sort row (keeps chip selections)
 */
function collapseSearch() {
    _hideSearchOverlay();

    const deps = di.resolve();
    const searchBtn = deps.getElementById(DOM_IDS.TASK_SEARCH_BTN);
    const inputRow = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT_ROW);
    const filterRow = deps.getElementById(DOM_IDS.TASK_FILTER_SORT_ROW);

    if (inputRow && searchBtn) {
        inputRow.classList.add(DOM_CLASSES.HIDDEN);
        filterRow?.classList.add(DOM_CLASSES.HIDDEN);
        searchBtn.classList.remove(DOM_CLASSES.ACTIVE);
        searchBtn.setAttribute('aria-expanded', 'false');
        isSearchExpanded = false;

        // Always re-collapse the filter group when search closes
        const filterChipGroup = filterRow?.querySelector(DOM_SELECTORS.FILTER_CHIP_GROUP);
        if (filterChipGroup) {
            filterGroupCollapsed = true;
            filterChipGroup.classList.add(DOM_CLASSES.COLLAPSED);
            filterChipGroup.setAttribute('aria-expanded', 'false');
        }
        scheduleViewSave();
    }
    syncNoMatchClear();
    syncSearchIndicator();
}

/**
 * Clear search input and re-apply current filter/sort
 */
function clearSearch() {
    const deps = di.resolve();
    const searchInput = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT);

    if (searchInput) {
        searchInput.value = '';
        applyFiltersAndSort('');
        scheduleViewSave();
    }
}

// ============================================================================
// EACH ROUTINE'S VIEW (search text, filter, sort, bar open)
// ============================================================================

/** @returns {{query: string, filter: string, sort: string, direction: string, open: boolean}} What the controls show now */
function currentView() {
    const input = di.resolve().getElementById(DOM_IDS.TASK_SEARCH_INPUT);
    return {
        query: String(input?.value || '').slice(0, LIMITS.TASK_SEARCH_QUERY_MAX),
        filter: currentFilter,
        sort: currentSort,
        direction: currentSortDirection,
        open: isSearchExpanded
    };
}

/** @returns {boolean} True when the view narrows and orders nothing: there is nothing to keep */
function isCleanView(view) {
    return !view.query.trim() && view.filter === 'all' && view.sort === 'default';
}

/**
 * A routine's saved view, checked: a filter or sort this build has no chip
 * for (an older or newer build saved it) falls back to All / Default, and a
 * routine with nothing saved gets the clean view.
 * @param {Object|null} state
 * @param {string} routineId
 * @returns {Object}
 */
function savedViewFor(state, routineId) {
    const views = state?.appState?.routineViews;
    const raw = views && typeof views === 'object' && Object.prototype.hasOwnProperty.call(views, routineId)
        ? views[routineId] : null;
    if (!raw || typeof raw !== 'object') return CLEAN_VIEW;
    const filterRow = di.resolve().getElementById(DOM_IDS.TASK_FILTER_SORT_ROW);
    const hasChip = (selector, key, value) => typeof value === 'string'
        && !!filterRow && [...filterRow.querySelectorAll(selector)].some(chip => chip.dataset[key] === value);
    return {
        query: typeof raw.query === 'string' ? raw.query.slice(0, LIMITS.TASK_SEARCH_QUERY_MAX) : '',
        filter: hasChip(DOM_SELECTORS.FILTER_CHIP, 'filter', raw.filter) ? raw.filter : 'all',
        sort: hasChip(DOM_SELECTORS.SORT_CHIP, 'sort', raw.sort) ? raw.sort : 'default',
        direction: raw.direction === SORT_DIRECTION.DESC ? SORT_DIRECTION.DESC : SORT_DIRECTION.ASC,
        open: raw.open === true
    };
}

/**
 * Set the controls to a view: the text, the chips, the bar open or closed,
 * and what other views read (the sorted flag that pauses reordering, the
 * published sort the Focus view browses). The rows are filtered by the next
 * reapplyActiveFilter, which every render ends with: at a routine switch the
 * rows on screen may still be the routine being left.
 * @param {Object} view
 */
function showView(view) {
    const deps = di.resolve();
    _showingView = true;
    try {
        const input = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT);
        if (input) input.value = view.query;
        currentFilter = view.filter;
        currentSort = view.sort;
        currentSortDirection = view.direction;
        filterGroupCollapsed = true;
        const filterRow = deps.getElementById(DOM_IDS.TASK_FILTER_SORT_ROW);
        if (filterRow) {
            filterRow.querySelectorAll(DOM_SELECTORS.FILTER_CHIP).forEach(chip => {
                const selected = chip.dataset.filter === currentFilter;
                chip.classList.toggle(DOM_CLASSES.ACTIVE, selected);
                chip.setAttribute('aria-pressed', String(selected));
            });
            syncSortChipUi(filterRow);
            const group = filterRow.querySelector(DOM_SELECTORS.FILTER_CHIP_GROUP);
            if (group) {
                group.classList.add(DOM_CLASSES.COLLAPSED);
                group.setAttribute('aria-expanded', 'false');
            }
        }
        deps.getBody?.()?.classList.toggle(DOM_CLASSES.TASKS_SORTED, currentSort !== 'default');
        publishSort();
        if (view.open) openSearchBar(); else collapseSearch();
    } finally {
        _showingView = false;
    }
}

/**
 * Keep the controls on the open routine's view. Every way the open routine
 * changes (the switcher, a new routine, a deleted one, an import, another
 * tab) ends in a state change and a render, and both come through here
 * first: the AppState subscription, updateSearchVisibility and
 * reapplyActiveFilter. So the view on screen is saved for the routine it
 * belongs to BEFORE anything else touches it; updateSearchVisibility clears
 * the search of a routine too small for one, and would otherwise have
 * cleared the routine being left.
 * @returns {boolean} True when the controls moved to another routine's view
 */
function syncRoutineView() {
    const state = di.resolve().AppState.get();
    const activeId = state ? getActiveRoutineId(state) : null;
    if (!activeId || activeId === _viewRoutineId) return false;
    if (_viewRoutineId !== null) {
        flushViewSave();
        // A routine that is gone (deleted, replaced) takes its view with it.
        if (!getRoutine(state, _viewRoutineId)) saveView(null, CLEAN_VIEW);
    }
    _viewRoutineId = activeId;
    showView(savedViewFor(state, activeId));
    return true;
}

/** The user changed the view: save it once they pause (typing saves once, not per letter). */
function scheduleViewSave() {
    if (_showingView || _viewRoutineId === null) return;
    if (_viewSaveTimer) clearTimeout(_viewSaveTimer);
    _viewSaveTimer = setTimeout(flushViewSave, DEBOUNCE.TASK_SEARCH_VIEW_SAVE);
}

/** Save a waiting change now, for the routine it was made in. */
function flushViewSave() {
    if (!_viewSaveTimer) return;
    clearTimeout(_viewSaveTimer);
    _viewSaveTimer = null;
    saveView(_viewRoutineId, currentView());
}

/**
 * Write one routine's view (a clean view removes it) and drop the views of
 * routines that no longer exist. Bookkeeping, not an edit to the routine:
 * { system: true }, so it adds no Undo step and leaves Redo alone. Written
 * only when something differs, so a tab that adopts another tab's save never
 * writes back (the overdue-state ping-pong, Nov 2026). Deferred to a
 * microtask: a routine switch reaches here from inside an AppState
 * notification.
 * @param {string|null} routineId - null: only drop the views of routines that are gone
 * @param {Object} view
 */
function saveView(routineId, view) {
    const { AppState } = di.resolve();
    const state = AppState.get();
    if (!state) return;
    const keep = routineId && !isCleanView(view) ? { ...view } : null;
    const views = state.appState?.routineViews && typeof state.appState.routineViews === 'object'
        ? state.appState.routineViews : {};
    const has = routineId && Object.prototype.hasOwnProperty.call(views, routineId) ? views[routineId] : null;
    const gone = Object.keys(views).some(id => !getRoutine(state, id));
    if (!gone && (!routineId || JSON.stringify(has) === JSON.stringify(keep))) return;
    queueMicrotask(() => {
        Promise.resolve(AppState.update(next => {
            if (!next.appState) next.appState = {};
            const current = next.appState.routineViews;
            const updated = current && typeof current === 'object' ? { ...current } : {};
            if (routineId) {
                if (keep) updated[routineId] = keep;
                else delete updated[routineId];
            }
            Object.keys(updated).forEach(id => { if (!getRoutine(next, id)) delete updated[id]; });
            if (Object.keys(updated).length > 0) next.appState.routineViews = updated;
            else delete next.appState.routineViews;
        }, false, { system: true })).catch(error => console.warn('⚠️ TaskSearch: could not save the routine\'s search', error));
    });
}

/**
 * Publish the active sort for other views: body.dataset.taskSort carries the
 * value and EVENTS.TASK_SORT_CHANGED (bubbling from body) says it changed.
 * The Focus view re-renders on it so the Task tab browses the same order.
 */
function publishSort() {
    const deps = di.resolve();
    const body = deps.getBody?.();
    if (!body) return;
    if (body.dataset[TASK_SORT_DATASET_KEY] === currentSort
        && body.dataset[TASK_SORT_DIRECTION_DATASET_KEY] === currentSortDirection) return;
    body.dataset[TASK_SORT_DATASET_KEY] = currentSort;
    body.dataset[TASK_SORT_DIRECTION_DATASET_KEY] = currentSortDirection;
    body.dispatchEvent(new CustomEvent(EVENTS.TASK_SORT_CHANGED, {
        bubbles: true, detail: { sort: currentSort, direction: currentSortDirection }
    }));
}

/**
 * The tooltip's label for a sort chip in a direction — says what it does and
 * that another tap reverses it. A key, not text: the chip binds it
 * (labels/labelBinding.js), since "A to Z by habit name" names the theme's
 * noun and a theme switch must re-resolve it (Dec 2026).
 */
function sortChipTipKey(sort, direction) {
    const desc = direction === SORT_DIRECTION.DESC;
    switch (sort) {
        case 'az':       return desc ? 'action.sortTipZA' : 'action.sortTipAZ';
        case 'priority': return desc ? 'action.sortTipPriorityLow' : 'action.sortTipPriorityHigh';
        case 'due-date': return desc ? 'action.sortTipDueLatest' : 'action.sortTipDueSoonest';
        default:         return 'action.sortTipDefault';
    }
}

/**
 * Chip state → DOM: active class, aria-pressed, the direction arrow
 * (data-direction, drawn by CSS) and the tooltip.
 */
function syncSortChipUi(filterRow) {
    if (!filterRow) return;
    filterRow.querySelectorAll(DOM_SELECTORS.SORT_CHIP).forEach(b => {
        const sort = b.dataset.sort;
        const selected = sort === currentSort;
        b.classList.toggle(DOM_CLASSES.ACTIVE, selected);
        b.setAttribute('aria-pressed', String(selected));
        if (selected && sort !== 'default') b.dataset.direction = currentSortDirection;
        else delete b.dataset.direction;
        bindLabel(b, LABEL_BINDING.TITLE, sortChipTipKey(sort, selected ? currentSortDirection : SORT_DIRECTION.ASC));
    });
}

/**
 * Re-order task DOM elements according to current sort.
 * Non-destructive: Default puts the rows back in the routine's own order.
 * @param {HTMLElement[]} tasks - Current task elements (in current DOM order)
 * @param {HTMLElement} taskList - The <ul> task list element
 * @param {(el: HTMLElement) => Object|undefined} dataFor - The element's state record
 * @param {Array<Object>} routineTasks - The open routine's tasks (state), in its own order
 */
function applySortToDOM(tasks, taskList, dataFor, routineTasks) {
    if (currentSort === 'default') {
        // Default is the routine's own order, read from state. Until Dec 2026
        // the order was a list of ids captured before the first sort, shared
        // by every routine: sorting in one and pressing Default in another
        // restored the first one's ids, found none, and left the list sorted.
        if (domSorted) {
            restoreRoutineOrder(taskList, routineTasks);
            domSorted = false;
        }
        return;
    }
    domSorted = true;

    // One comparator shared with the Focus view (utils/taskSort.js), on STATE
    // records: the Task tab must browse exactly this order. Rows without a
    // state record (none expected) keep their place.
    const sorted = [...tasks].sort((a, b) => {
        const ta = dataFor(a), tb = dataFor(b);
        if (!ta || !tb) return 0;
        return compareTasksBySort(currentSort, ta, tb, currentSortDirection);
    });

    sorted.forEach(el => taskList.appendChild(el));
}

/**
 * Put the rows back in the routine's order (state), the order Default shows.
 * @param {Element} taskList
 * @param {Array<Object>} routineTasks
 */
function restoreRoutineOrder(taskList, routineTasks) {
    for (const task of routineTasks) {
        const el = taskList.querySelector(DATA_SELECTORS.elementByTaskId(task.id));
        if (el) taskList.appendChild(el);
    }
}

/**
 * Apply both text search and category filter + sort to the task list.
 * @param {string} query - Current text search query
 */
/**
 * True while a search, a filter or a sort still changes the list: they stay
 * applied when search is collapsed (currentFilter / currentSort persist, and
 * the typed text stays in the input).
 * @returns {boolean}
 */
function isListNarrowed() {
    const searchInput = di.resolve().getElementById(DOM_IDS.TASK_SEARCH_INPUT);
    return !!(searchInput && searchInput.value.trim()) || currentFilter !== 'all' || currentSort !== 'default';
}

/**
 * The search button says when a collapsed search is hiding tasks: it becomes
 * a pill with the count, "6 of 12" (task-list.css), and is named "Search
 * tasks, showing 6 of 12". A sort alone hides nothing and keeps the plain
 * icon. Until Dec 2026 a collapsed search looked like no search (hidden tasks
 * seemed to have gone); then, briefly, a red dot.
 *
 * The count is the last filter pass's own decisions; the total is the open
 * routine's task list in state. The name carries numbers, so while the pill
 * shows it is set here and the theme sweep's label keys are taken off the
 * button (a key re-read without its numbers would print "{shown}"); they are
 * put back when the pill goes.
 */
function syncSearchIndicator() {
    const deps = di.resolve();
    const searchBtn = deps.getElementById(DOM_IDS.TASK_SEARCH_BTN);
    if (!searchBtn) return;
    const total = (getActiveRoutine(deps.AppState.get())?.tasks || []).length;
    const filtering = !isSearchExpanded && isListNarrowed() && lastShownCount < total;
    searchBtn.classList.toggle(DOM_CLASSES.TASK_SEARCH_BTN_FILTERING, filtering);
    const count = searchBtn.querySelector(`.${DOM_CLASSES.TASK_SEARCH_COUNT}`);
    if (filtering) {
        const vars = { shown: lastShownCount, total };
        if (count) count.textContent = getLabel('action.searchShowingCount', { vars });
        delete searchBtn.dataset.labelAriaKey;
        delete searchBtn.dataset.labelTitleKey;
        const label = getLabel('action.searchTasksFiltering', { vars });
        searchBtn.setAttribute('aria-label', label);
        searchBtn.title = label;
    } else {
        if (count) count.textContent = '';
        searchBtn.dataset.labelAriaKey = 'action.searchTasks';
        searchBtn.dataset.labelTitleKey = 'action.searchTasks';
        const label = getLabel('action.searchTasks');
        searchBtn.setAttribute('aria-label', label);
        searchBtn.title = label;
    }
    syncTitleReach();
}

/**
 * Keep the routine's title clear of the search button: the title's right
 * side is padded by the button's measured reach (its width plus its offset
 * from the edge, and a gap), set as --title-search-reach on the row. The left
 * side keeps its own padding, so a long title uses that width; a title too
 * long for what is left wraps to the next line instead of running under the
 * button. The reach grows while the
 * "6 of 12" pill shows and goes back to the icon's when it does not. Measured,
 * not a constant: the pill's width follows the count and the font.
 */
function syncTitleReach() {
    const deps = di.resolve();
    const container = deps.getElementById(DOM_IDS.TASK_SEARCH_CONTAINER);
    const row = container?.closest(DOM_SELECTORS.TITLE_ROW);
    if (!row) return;
    const visible = container.offsetParent !== null;
    if (!visible) {
        row.style.removeProperty('--title-search-reach');
        return;
    }
    const rowRect = row.getBoundingClientRect();
    const btnRect = container.getBoundingClientRect();
    // From the row's right edge to the button's left edge (task-list.css adds the gap).
    const reach = Math.ceil(rowRect.right - btnRect.left);
    row.style.setProperty('--title-search-reach', `${reach}px`);
}

function applyFiltersAndSort(query) {
    const deps = di.resolve();
    const taskList = deps.getElementById(DOM_IDS.TASK_LIST);
    if (!taskList) return;
    // However this returns, the button's count follows the state.
    queueMicrotask(syncSearchIndicator);

    const tasks = [...taskList.querySelectorAll(DOM_SELECTORS.TASK)];
    const lowerQuery = query.toLowerCase().trim();

    // State records by id: the text match, every chip and the sort read these.
    const routine = getActiveRoutine(deps.AppState.get());
    const taskById = new Map((routine?.tasks ?? []).map(task => [task.id, task]));
    const dataFor = (el) => taskById.get(el.dataset.taskId);

    // 1. Apply sort (reorders DOM nodes in the active list)
    applySortToDOM(tasks, taskList, dataFor, routine?.tasks ?? []);
    // Flag the sorted view so reordering (drag + move arrows) pauses — see
    // DOM_CLASSES.TASKS_SORTED. Cleared again by Default / resetSearch().
    deps.getBody?.()?.classList.toggle(DOM_CLASSES.TASKS_SORTED, currentSort !== 'default');
    publishSort();

    // 2. Apply text + category filter (show/hide each task) to BOTH the active list
    //    AND the completed-tasks dropdown. When that feature is enabled, completed
    //    tasks live in #completedTaskList — filtering only #taskList would leave them
    //    visible regardless of the search query.
    // The count the search button shows ("6 of 12") is this pass's own
    // decisions, not a later read of which rows are visible.
    lastShownCount = 0;
    const view = { query: lowerQuery, filter: currentFilter };
    const applyTo = (task) => {
        // Decided from the task's record in state, never from its row: a row
        // can be mid-patch and the DOM holds only what is rendered. The same
        // rule as the Timer's "start the next task" (utils/routineView.js).
        const shown = taskMatchesView(dataFor(task), view);
        if (shown) lastShownCount++;
        task.style.display = shown ? '' : 'none';
        return shown;
    };
    const rows = [...taskList.querySelectorAll(DOM_SELECTORS.TASK)];
    const activeShown = rows.filter(applyTo).length;

    const completedList = deps.getElementById(DOM_IDS.COMPLETED_TASK_LIST);
    const completedShown = completedList
        ? [...completedList.querySelectorAll(DOM_SELECTORS.TASK)].filter(applyTo).length : 0;

    syncNoMatch({ query, rows: rows.length, activeShown, completedShown });
}

/**
 * The list's "No tasks match" message (DOM_IDS.TASK_SEARCH_EMPTY), from the
 * filter pass's own counts. Until Dec 2026 a search or filter that hid every
 * row left the list blank, which read as an empty routine: #empty-state only
 * shows for a list with no rows at all (.task-list:empty), and hidden rows
 * are still rows. A list with no rows keeps #empty-state (it says the
 * routine is empty, or all done with the matches under Completed), so this
 * shows only while #taskList has rows and every one is hidden:
 *  - search text: 'No tasks match "…"', and Clear search;
 *  - a filter alone: 'No tasks match this filter', and Show all tasks
 *    (those two words only while the search bar is closed: syncNoMatchClear);
 *  - every match checked off and in the Completed list (the dropdown on):
 *    it says so, except under the Completed filter, which asked for them.
 * The words follow the routine's theme ({taskWord}). The query is the
 * user's own text: textContent only. Spoken when it appears or changes kind,
 * not on every key typed.
 * @param {{query: string, rows: number, activeShown: number, completedShown: number}} pass
 */
function syncNoMatch({ query, rows, activeShown, completedShown }) {
    const deps = di.resolve();
    const box = deps.getElementById(DOM_IDS.TASK_SEARCH_EMPTY);
    if (!box) return;
    const text = String(query || '').trim();
    const by = text ? 'search' : (currentFilter !== 'all' ? 'filter' : '');
    let key = '';
    if (by && rows > 0 && activeShown === 0) {
        if (completedShown > 0) key = currentFilter === 'completed' ? '' : 'empty.searchOnlyCompleted';
        else key = by === 'search' ? 'empty.searchNoMatch' : 'empty.filterNoMatch';
    }
    box.hidden = !key;
    if (!key) {
        _noMatchKey = '';
        return;
    }
    const message = getLabel(key, { vars: { query: text } });
    const line = box.querySelector(`.${DOM_CLASSES.TASK_SEARCH_EMPTY_TEXT}`);
    if (line && line.textContent !== message) line.textContent = message;
    const button = box.querySelector(`.${DOM_CLASSES.TASK_SEARCH_EMPTY_CLEAR}`);
    const buttonText = getLabel(by === 'search' ? 'empty.searchNoMatchClear' : 'empty.filterNoMatchClear');
    if (button && button.textContent !== buttonText) button.textContent = buttonText;
    syncNoMatchClear();
    if (key !== _noMatchKey) announce(message, { getElementById: deps.getElementById });
    _noMatchKey = key;
}

/**
 * The message's Clear search / Show all words show only while the search bar
 * is closed. Open, the bar's own × and the filter chips sit right above and
 * do the same, so the words would only repeat them; closed (a search and a
 * filter stay on, and each routine keeps its own), they are the one way back
 * on screen.
 */
function syncNoMatchClear() {
    const button = di.resolve().getElementById(DOM_IDS.TASK_SEARCH_EMPTY)
        ?.querySelector(`.${DOM_CLASSES.TASK_SEARCH_EMPTY_CLEAR}`);
    if (button) button.hidden = isSearchExpanded;
}

/**
 * The "No tasks match" message's words: the search text and the filter go
 * (the sort stays). The pressed words go with their message, so focus moves
 * to the search button, which is on screen whenever there is a search.
 */
function clearNarrowing() {
    const deps = di.resolve();
    const input = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT);
    currentFilter = 'all';
    const filterRow = deps.getElementById(DOM_IDS.TASK_FILTER_SORT_ROW);
    filterRow?.querySelectorAll(DOM_SELECTORS.FILTER_CHIP).forEach(b => {
        const isAll = b.dataset.filter === 'all';
        b.classList.toggle(DOM_CLASSES.ACTIVE, isAll);
        b.setAttribute('aria-pressed', String(isAll));
    });
    if (input) input.value = '';
    applyFiltersAndSort('');
    scheduleViewSave();
    deps.getElementById(DOM_IDS.TASK_SEARCH_BTN)?.focus({ preventScroll: true });
}

/**
 * Update search visibility based on task count
 * Called after tasks are rendered
 * @param {number} taskCount - Number of tasks in the list
 */
export function updateSearchVisibility(taskCount) {
    // First: a render for another routine must not clear the view being left.
    syncRoutineView();
    const deps = di.resolve();
    const container = deps.getElementById(DOM_IDS.TASK_SEARCH_CONTAINER);

    if (!container) return;

    // The routine's own count (state), not the rows on screen: with completed
    // tasks moved to their own list, #taskList holds fewer rows than the
    // routine has tasks. The caller's count is the fallback before state.
    const routine = getActiveRoutine(deps.AppState.get());
    const count = routine ? (routine.tasks || []).length : taskCount;
    if (count >= TASK_THRESHOLD) {
        container.style.display = 'flex';
    } else {
        container.style.display = 'none';
        // No button, no search: a collapsed search, filter or sort left on
        // would go on hiding or ordering tasks with nothing on screen to turn
        // it off. Until Dec 2026 only an open search was cleared here.
        if (isSearchExpanded || isListNarrowed()) resetSearch();
    }
    syncTitleReach();
}

/**
 * Get current task count from DOM
 * @returns {number} Number of tasks
 */
export function getTaskCount() {
    const deps = di.resolve();
    const tasks = deps.querySelectorAll(`#${DOM_IDS.TASK_LIST} ${DOM_SELECTORS.TASK}`);
    return tasks.length;
}

/**
 * Re-apply the active filter/sort after the task list is re-rendered.
 *
 * Filtering is implemented as inline `display: none` on each task element and
 * sorting as DOM node order — both live only in the DOM. taskRenderer rebuilds
 * the list with `replaceChildren`, so both are discarded, leaving every task
 * visible in state order while the search box and chips still read as active.
 * Newly appended tasks have the same problem: they arrive unfiltered.
 *
 * Reproduced Aug 2026: filter 4 tasks down to 1, press Undo (the only
 * cross-module `type: 'full'` request — undoRedoManager), and all 4 come back
 * while the input still shows the query. Adding a task under an active filter
 * likewise renders it visible regardless of the query.
 *
 * Called by taskRenderer after a full render and by taskCRUD after an append,
 * and by onTaskStateChange after any other change to the routine — a ticked
 * box, a priority, a due date, a rename — which re-renders nothing.
 */
export function reapplyActiveFilter() {
    syncRoutineView();
    const deps = di.resolve();
    const input = deps.getElementById(DOM_IDS.TASK_SEARCH_INPUT);
    const query = input?.value || '';

    // Read the module's own state, NOT the DOM. The "All" chip ships with
    // class="filter-chip active" in the markup, so a
    // `querySelector('.filter-chip.active')` test is ALWAYS true and would
    // never let this return early — turning the guard into dead code and
    // running a full DOM pass on every render. Sort is checked too: a
    // non-default sort is lost by the same mechanism.
    if (!query && currentFilter === 'all' && currentSort === 'default') {
        // Nothing narrows the list: the search button's dot must not linger,
        // nor a "No tasks match" message.
        syncSearchIndicator();
        syncNoMatch({ query: '', rows: 0, activeShown: 0, completedShown: 0 });
        return;
    }

    applyFiltersAndSort(query);
}

/**
 * AppState subscriber: re-run an active search, filter or sort after the
 * routine changes. Nothing narrows the list → nothing to do (no DOM pass, no
 * layout read on every save). A burst of updates in one task (a completion
 * writes several) is judged once, after the last, in a microtask — before
 * the browser paints, so a task never flashes in a list it no longer belongs to.
 * @returns {void}
 */
function onTaskStateChange() {
    // A switch can come with no render of its own yet: move the controls to
    // the routine now open before judging whether its list is narrowed.
    syncRoutineView();
    if (_refilterQueued || !isListNarrowed()) return;
    _refilterQueued = true;
    queueMicrotask(() => {
        _refilterQueued = false;
        reapplyActiveFilter();
    });
}

/**
 * Undo initTaskSearch: its listeners, the observer keeping the title clear of
 * the search button, the state subscription and the mobile overlays.
 * Afterwards initTaskSearch can run again. Called by destroyAllModules on a
 * boot retry (through the handle init returns), and by tests.
 */
export function destroyTaskSearch() {
    _listeners.forEach(([el, evt, fn]) => el.removeEventListener(evt, fn));
    _listeners = [];
    if (_viewSaveTimer) {
        clearTimeout(_viewSaveTimer);
        _viewSaveTimer = null;
    }
    _viewRoutineId = null;
    if (_titleReachObserver) {
        _titleReachObserver.disconnect();
        _titleReachObserver = null;
    }
    if (_subscribed) {
        di.resolve().AppState.unsubscribe(SUBSCRIBER_KEY, onTaskStateChange);
        _subscribed = false;
    }
    _hideSearchOverlay();   // also cancels its pending dismiss timer
    _refilterQueued = false;
    isInitialized = false;
}

/**
 * Put the open routine's view back to clean: no text, All, Default, bar
 * closed, rows in the routine's own order. The clean view is saved, which
 * removes the routine's saved view. Called when the search button hides
 * (updateSearchVisibility), and by tests. A routine SWITCH does not call it:
 * each routine keeps its own view (syncRoutineView).
 */
export function resetSearch() {
    const deps = di.resolve();

    // Reset filter/sort state; clearSearch's pass below puts the rows back
    // in the routine's order (applySortToDOM with Default).
    currentFilter = 'all';
    currentSort = 'default';
    currentSortDirection = SORT_DIRECTION.ASC;
    deps.getBody?.()?.classList.remove(DOM_CLASSES.TASKS_SORTED);
    publishSort();
    filterGroupCollapsed = true;

    // Reset chip visual state to defaults
    const filterRow = deps.getElementById(DOM_IDS.TASK_FILTER_SORT_ROW);
    if (filterRow) {
        filterRow.querySelectorAll(DOM_SELECTORS.FILTER_CHIP).forEach(b => {
            const isAll = b.dataset.filter === 'all';
            b.classList.toggle(DOM_CLASSES.ACTIVE, isAll);
            b.setAttribute('aria-pressed', String(isAll));
        });
        syncSortChipUi(filterRow);
        // Re-collapse the filter chip group
        const filterChipGroup = filterRow.querySelector(DOM_SELECTORS.FILTER_CHIP_GROUP);
        if (filterChipGroup) {
            filterChipGroup.classList.add(DOM_CLASSES.COLLAPSED);
            filterChipGroup.setAttribute('aria-expanded', 'false');
        }
    }

    clearSearch();
    collapseSearch();
}

// No import-time self-init. The module loader calls initTaskSearch() itself, AFTER
// setTaskSearchDependencies (findInitFunction picks it up by name). The
// DOMContentLoaded / readyState block that used to live here ran init on import —
// before any dependency existed — so every boot logged "TaskSearch missing
// required deps: AppState, vocabThemeManager", the loader's own init call then hit
// the isInitialized guard and did nothing, and the listeners were attached by the
// fallback addEventListener rather than safeAddEventListener (measured on
// production, Sep 2026, via a stack trace on the DI warning).

