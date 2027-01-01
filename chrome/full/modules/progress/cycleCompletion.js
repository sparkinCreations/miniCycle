/**
 * Cycle Completion Module (DI-Pure)
 *
 * Handles cycle completion animations, milestone tracking, rewards,
 * progress bar updates, and cycle completion checking.
 *
 * @module progress/cycleCompletion
 *
 * ## Hook Points for Extensions
 *
 * This module provides hook points for history tracking and achievements.
 *
 * ### `incrementCycleCount()` - Lines 199-210
 * Called when a cycle is completed (all tasks done + reset triggered).
 *
 * **Available data at hook point:**
 * - `actualNewCount` - The new cycle count for this routine
 * - `cycleData.title` - The routine name (the state document has no `name` field)
 * - `globalCyclesCompleted` - Total cycles across ALL routines
 * - `totalTasksCompleted` - Total tasks completed (for OR-based achievements)
 *
 * **Current hooks:**
 * ```javascript
 * // Log history event (line 200-205)
 * deps.logHistoryEvent('cycle_completed', {
 *     cycleCount: actualNewCount,
 *     cycleName: cycleData.title || activeCycle
 * });
 *
 * // Check achievements (line 208-209)
 * deps.checkAchievements(globalCyclesCompleted, totalTasksCompleted);
 * ```
 *
 * **To add a new hook:**
 * 1. Add dependency to DI setup (line 29-30)
 * 2. Add hook call after line 210, before showCompletionAnimation()
 *
 * ### `handleMilestoneUnlocks()` - Lines 103-144
 * Called after cycle count increments to check theme/game unlocks.
 *
 * **Available data:**
 * - `globalCyclesCompleted` - Total cycles across all routines
 * - `currentState.settings.unlockedFeatures` - Already unlocked features
 *
 * ### `checkMiniCycle()` - Lines 282-365
 * Called on every task completion to check if cycle is complete.
 * NOT a good hook point - use `incrementCycleCount()` instead.
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { UI_TIMEOUTS, TASK_TIMEOUTS, DOM_IDS, DOM_CLASSES, DOM_SELECTORS, APP_VERSION, SOUNDS, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS, LABEL_BINDING } from '../core/constants.js';
import { prefersReducedMotion } from '../utils/motionPreference.js';
import { getLabel, getIcon } from '../labels/labelResolver.js';
import { bindLabel, unbindLabel } from '../labels/labelBinding.js';
import { themeNotice, cycleCompleteMarkHtml, clearMarkHtml } from '../utils/themeIcon.js';
import { announce } from '../utils/announce.js';
import { applyTaskStatusLabel } from '../task/taskUtils.js';
import { areAllTasksComplete, getActiveRoutine, getActiveRoutineId, getRoutine, tasksRemovedOnReset } from '../utils/cycleMode.js';
import { cycleCompletionMessage } from '../labels/themeWords.js';

// ============================================================================
// DYNAMIC IMPORTS (loaded at init time with version cache-busting)
// ============================================================================

// MILESTONES configuration - dynamically loaded to avoid ES module cache issues
let MILESTONES = null;

// ============================================================================
// DEPENDENCY INJECTION SETUP (using diBase.js)
// ============================================================================

const di = createDIModule('CycleCompletion', {
    // Read unguarded: a wiring miss must throw where it happens instead of silently
    // skipping the work — STATE_TRUTH_MIGRATION #15
    AppState: required(),
    showNotification: optional(null),
    updateStatsPanel: optional(null),
    unlockMiniGame: optional(null),
    renderVocabThemes: optional(null),
    // For updateProgressBar and checkMiniCycle
    getProgressBar: optional(null),        // () => progressBar element
    resetTasks: optional(null),            // () => void
    // History & Achievements hooks
    logHistoryEvent: optional(null),       // (type, details) => void
    checkAchievements: optional(null),     // (cycles, tasks) => Array
    checkBackupReminderOnCycleComplete: optional(null),  // () => void — backup reminder after 25 cycles
    playSound: optional(null),             // (name) => void — features/soundEffects; silent when the setting is off
    // Vocabulary theme system
    vocabThemeManager: optional(null),     // VocabThemeManager singleton
    // Confirmation modal for due date warning
    showConfirmationModal: optional(null)  // ({ title, message, confirmText, cancelText, callback }) => void
});

// Late-binding deps via Proxy
const deps = new Proxy({}, {
    get(_, prop) {
        return di.resolve()[prop];
    }
});

/**
 * Set dependencies for cycle completion functions.
 * @param {Object} dependencies - Injected dependencies
 */
export function setCycleCompletionDependencies(dependencies) {
    di.setDependencies(dependencies);
}

/**
 * Returns the active routine's tasks from AppState, or null when there is no state yet.
 * @returns {Array|null} Array of tasks or null
 */
export function getActiveRoutineTasks() {
    return getActiveRoutine(deps.AppState.get())?.tasks ?? null;
}

/**
 * Shows a completion animation when a cycle is finished.
 * Creates a temporary DOM overlay that auto-removes after 1.5s.
 * @returns {void}
 */
export function showCompletionAnimation() {
    const deps = di.resolve();
    const state = deps.AppState.get();
    // The sound is its own setting: turning the toast off must not silence it.
    // In To-Do mode finishing the last task clears the list (the cycle completes
    // and its tasks go), so it is the clear sound there, as on the Clear button.
    deps.playSound?.(getActiveRoutine(state)?.deleteCheckedTasks === true ? SOUNDS.CLEAR : SOUNDS.RESET);
    if (state?.settings?.disableCompletionToast) return;
    // On Focus View's Task tab the card itself celebrates: it glows and shows
    // the cycle's summary (focusTaskPanel._celebrate), so the badge would only
    // cover it (Dec 2026). The card's text is read out by announce() below.
    if (isTaskCardOnScreen()) {
        announce(getLabel('notify.cycleComplete'));
        return;
    }

    const animation = document.createElement("div");
    animation.classList.add(DOM_CLASSES.COMPLETE_ANIMATION);
    animation.setAttribute('role', 'status');
    animation.setAttribute('aria-live', 'assertive');
    // A theme may draw its cycle-complete mark (Cleaning's soap: 🧼 is an empty
    // box on older devices); otherwise its emoji, or the default ✔.
    animation.innerHTML = `<span aria-hidden="true">${cycleCompleteMarkHtml()}</span>`;

    document.body.appendChild(animation);
    centerOnRoutineCard(animation);

    // Announce to screen readers (theme-sensitive: adapts to active vocabulary theme)
    announce(getLabel('notify.cycleComplete'));

    setTimeout(() => {
        animation.remove();
    }, UI_TIMEOUTS.CYCLE_CELEBRATION_BADGE);
}

/**
 * Is Focus View's Task tab (the one-task card) what the user is looking at?
 * Its card celebrates a finished cycle on its own (focusTaskPanel).
 * @returns {boolean}
 */
function isTaskCardOnScreen() {
    const panel = document.getElementById(DOM_IDS.FOCUS_TASK_PANEL);
    return document.body.classList.contains(DOM_CLASSES.FOCUS_MODE) && !!panel?.classList.contains(DOM_CLASSES.SHOW);
}

/**
 * Put a celebration badge (the checkmark, the To-Do clear) over the middle of
 * the routine card it celebrates, not the middle of the screen. The card is
 * usually centred, but the Add-task bar, the Help window or the first-run
 * banner push it down, and on desktop the user can drag it aside in Home
 * View; the badge sat above it or beside it (Dec 2026). The middle of the
 * card's VISIBLE part, so a card scrolled half out of view (the first-run
 * tour) still gets it on screen. Off screen (Focus View on its Task or Stats
 * panel) the badge stays in the middle of the screen.
 * Sets --celebration-x / --celebration-y, which the badge's CSS reads for its
 * top and left (buttons.css); unset means the middle of the screen.
 * @param {HTMLElement} badge
 */
export function centerOnRoutineCard(badge) {
    const card = document.querySelector(`#${DOM_IDS.TASK_VIEW} ${DOM_SELECTORS.TASK_CARD}`);
    if (!card) return;
    const r = card.getBoundingClientRect();
    const left = Math.max(r.left, 0);
    const right = Math.min(r.right, window.innerWidth);
    const top = Math.max(r.top, 0);
    const bottom = Math.min(r.bottom, window.innerHeight);
    if (right - left <= 0 || bottom - top <= 0) return;
    badge.style.setProperty('--celebration-x', `${Math.round((left + right) / 2)}px`);
    badge.style.setProperty('--celebration-y', `${Math.round((top + bottom) / 2)}px`);
}

/**
 * Shows a clear animation when tasks are cleared in To-Do mode.
 * Creates a temporary DOM overlay that auto-removes after 1.5s.
 * @returns {void}
 */
export function showClearAnimation() {
    di.resolve().playSound?.(SOUNDS.CLEAR);
    // On Focus View's Task tab the card shows the clear itself (focusTaskPanel,
    // EVENTS.TASKS_CLEARED), as it does a finished cycle.
    if (isTaskCardOnScreen()) {
        announce(getLabel('accessibility.tasksCleared'));
        return;
    }
    const animation = document.createElement("div");
    animation.classList.add(DOM_CLASSES.CLEAR_ANIMATION);
    animation.setAttribute('role', 'status');
    animation.setAttribute('aria-live', 'assertive');
    // The full-colour broom SVG: the 🧹 emoji is an empty box on older devices.
    animation.innerHTML = `<span aria-hidden="true">${clearMarkHtml()}</span>`;

    document.body.appendChild(animation);
    centerOnRoutineCard(animation);

    // Announce to screen readers
    announce(getLabel('accessibility.tasksCleared'));

    setTimeout(() => {
        animation.remove();
    }, UI_TIMEOUTS.CYCLE_CELEBRATION_BADGE);
}

/**
 * Shows a full-screen darkened overlay celebrating a milestone.
 * Reusable for any one-time celebration (first cycle, 100 cycles, 500 tasks, etc.).
 * Auto-dismisses after 10 seconds or on click/tap.
 * @param {string} iconKey - Icon key for getIcon() (e.g., 'celebrate', 'milestoneTrail')
 * @param {string} headingKey - Label key for heading text
 * @param {string} subtitleKey - Label key for subtitle text
 * @returns {void}
 */
export function showMilestoneCelebrationOverlay(iconKey, headingKey, subtitleKey) {
    const overlay = document.createElement('div');
    overlay.className = 'first-cycle-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', getLabel(headingKey));

    // Celebration icon (aria-hidden)
    const icon = document.createElement('span');
    icon.className = 'first-cycle-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = getIcon(iconKey);

    // Main heading
    const heading = document.createElement('p');
    heading.className = 'first-cycle-heading';
    heading.textContent = getLabel(headingKey);

    // Subtitle
    const subtitle = document.createElement('p');
    subtitle.className = 'first-cycle-subtitle';
    subtitle.textContent = getLabel(subtitleKey);

    overlay.appendChild(icon);
    overlay.appendChild(heading);
    overlay.appendChild(subtitle);
    document.body.appendChild(overlay);

    // Announce to screen readers
    announce(getLabel(headingKey));

    // Dismiss on click/tap
    const dismiss = () => overlay.remove();
    overlay.addEventListener('click', dismiss, { once: true });

    // Auto-dismiss after 10 seconds
    setTimeout(dismiss, UI_TIMEOUTS.NOTIFICATION_OVERLAY);
}

/**
 * Checks if a milestone level has been reached and shows a message.
 * @param {number} cycleCount - Cycles completed across ALL routines
 */
function checkForMilestone(cycleCount) {
    if (MILESTONES.ANNOUNCED_CYCLE_COUNTS.includes(cycleCount)) {
        showMilestoneMessage(cycleCount);
    }
}

/**
 * Displays a milestone achievement message.
 *
 * The count is the total across every routine (userProgress.cyclesCompleted),
 * so the message says so and names no routine. Until Dec 2026 it read
 * 'You've completed 25 cycles for "routine-17…"': the active routine's id
 * where its name should be, and the all-routines total as if it were that
 * routine's own count. A theme unlocked at the same moment has its own
 * notice (notify.themeUnlocked), so it is not repeated here.
 * @param {number} cycleCount - Cycles completed across all routines
 */
function showMilestoneMessage(cycleCount) {
    const labelText = getLabel('notify.milestoneAchieved', {
        vars: { count: cycleCount, cycleWord: getLabel('noun.cycle', { count: cycleCount }) }
    });

    const milestonePopup = document.createElement("div");
    milestonePopup.classList.add(DOM_CLASSES.MILESTONE_ANIMATION);
    milestonePopup.setAttribute('role', 'status');
    milestonePopup.setAttribute('aria-live', 'assertive');

    // Emojis kept out of what a screen reader says.
    const leadEmoji = document.createElement('span');
    leadEmoji.setAttribute('aria-hidden', 'true');
    leadEmoji.textContent = getIcon('celebrate') + ' ';
    const trailEmoji = document.createElement('span');
    trailEmoji.setAttribute('aria-hidden', 'true');
    trailEmoji.textContent = ' ' + getIcon('milestoneTrail');
    milestonePopup.appendChild(leadEmoji);
    milestonePopup.appendChild(document.createTextNode(labelText));
    milestonePopup.appendChild(trailEmoji);

    document.body.appendChild(milestonePopup);

    setTimeout(() => {
        milestonePopup.remove();
    }, UI_TIMEOUTS.NOTIFICATION_LONG);
}

/**
 * Handles milestone unlocks (themes, games) based on global cycle count.
 * @param {number} globalCyclesCompleted - Total cycles completed across all routines
 */
function handleMilestoneUnlocks(globalCyclesCompleted) {

    if (!deps.AppState.isReady()) {
        console.error('❌ AppState not ready for milestone unlocks');
        return;
    }

    const currentState = deps.AppState.get();
    if (!currentState) {
        console.error('❌ No state data for milestone unlocks');
        return;
    }

    // Show milestone achievement message based on global cycles
    checkForMilestone(globalCyclesCompleted);

    // Game unlock based on GLOBAL cycle count
    if (globalCyclesCompleted >= MILESTONES.TASK_ORDER_GAME) {
        const unlockedFeatures = currentState.settings?.unlockedFeatures || [];
        const hasGameUnlock = unlockedFeatures.includes("task-order-game");

        if (!hasGameUnlock) {
            if (typeof deps.showNotification === 'function') {
                deps.showNotification(
                    getLabel('notify.gameUnlocked'),
                    "success",
                    6000,
                    {
                        icon: 'gamepad',
                        actionButton: {
                            label: getLabel('action.openGamesModal'),
                            onClick: () => document.getElementById(DOM_IDS.OPEN_GAMES_PANEL)?.click()
                        }
                    }
                );
            }
            if (typeof deps.unlockMiniGame === 'function') {
                deps.unlockMiniGame();
            }
        }
    }

}

/**
 * Increments the cycle count for the active cycle.
 * Updates state, handles milestones, and shows completion animation.
 *
 * @param {string} miniCycleName - Deprecated, kept for backwards compatibility
 * @param {Object} savedMiniCycles - Deprecated, kept for backwards compatibility
 * @returns {void}
 */
export function incrementCycleCount(miniCycleName, savedMiniCycles, completionSplit = null) {

    if (!deps.AppState.isReady()) {
        console.error('❌ AppState not ready for incrementCycleCount');
        return;
    }

    const currentState = deps.AppState.get();
    if (!currentState) {
        console.error('❌ No state data available for incrementCycleCount');
        return;
    }

    const activeCycle = getActiveRoutineId(currentState);
    const cycleData = getActiveRoutine(currentState);

    if (!activeCycle || !cycleData) {
        console.error('❌ No active cycle found for incrementCycleCount');
        return;
    }

    // Update through state module and get the actual new count
    let actualNewCount;
    deps.AppState.update(state => {
        const cycle = getRoutine(state, activeCycle);
        if (cycle) {
            cycle.cycleCount = (cycle.cycleCount || 0) + 1;
            actualNewCount = cycle.cycleCount;

            // Update user progress
            state.userProgress.cyclesCompleted = (state.userProgress.cyclesCompleted || 0) + 1;
        }
    }, true); // immediate save

    // Handle milestone rewards with the global cycle count
    const updatedState = deps.AppState.get();
    const globalCyclesCompleted = updatedState.userProgress?.cyclesCompleted || 0;
    const totalTasksCompleted = updatedState.userProgress?.totalTasksCompleted || 0;

    // Snapshot unlocked themes BEFORE any unlock logic runs.
    // Do not move this below checkAchievements() or the diff will be empty.
    // Both handleMilestoneUnlocks and checkAchievements can unlock themes,
    // so the snapshot must precede both to detect newly added themes correctly.
    const vtm = deps.vocabThemeManager;
    const beforeUnlocked = vtm?.getUnlockedThemeIds ? new Set(vtm.getUnlockedThemeIds()) : null;

    handleMilestoneUnlocks(globalCyclesCompleted);

    // First cycle celebration overlay (one-time only for truly new users)
    // Guard: globalCyclesCompleted must be exactly 1 AND the celebration must not have
    // been shown before. The flag prevents re-showing; the retired pre-2.5
    // migration also set it for users whose cyclesCompleted it carried over.
    // Delayed so the user sees the task reset animation play first.
    if (globalCyclesCompleted === 1 && !updatedState.userProgress?.firstCycleCelebrated) {
        setTimeout(() => {
            showMilestoneCelebrationOverlay('celebrate', 'notify.firstCycleCompleted', 'notify.firstCycleSubtitle');
        }, UI_TIMEOUTS.CELEBRATION_DELAY);
        deps.AppState.update(state => {
            state.userProgress.firstCycleCelebrated = true;
        }, true);
    }

    // ---- Milestone celebration overlays (one-time each) ----
    // Uses >= so backup restores past the threshold still trigger once
    // Delayed so the user sees the task reset animation play first.
    if (globalCyclesCompleted >= MILESTONES.CELEBRATE_CYCLES_100 && !updatedState.userProgress?.celebrated100Cycles) {
        setTimeout(() => {
            showMilestoneCelebrationOverlay('milestoneTrail', 'notify.milestone100Cycles', 'notify.milestone100CyclesSubtitle');
        }, UI_TIMEOUTS.CELEBRATION_DELAY);
        deps.AppState.update(state => {
            if (!state.userProgress) state.userProgress = {};
            state.userProgress.celebrated100Cycles = true;
        }, true);
    }

    if (globalCyclesCompleted >= MILESTONES.CELEBRATE_CYCLES_500 && !updatedState.userProgress?.celebrated500Cycles) {
        setTimeout(() => {
            showMilestoneCelebrationOverlay('milestoneTrail', 'notify.milestone500Cycles', 'notify.milestone500CyclesSubtitle');
        }, UI_TIMEOUTS.CELEBRATION_DELAY);
        deps.AppState.update(state => {
            if (!state.userProgress) state.userProgress = {};
            state.userProgress.celebrated500Cycles = true;
        }, true);
    }

    // Log history event
    if (typeof deps.logHistoryEvent === 'function') {
        const details = {
            cycleCount: actualNewCount,
            // The state document names the field `title`; there is no `name`, so this
            // read was always undefined and every event logged the cycle ID.
            // Harmless to date only because nothing renders cycleName (the one
            // other use is a local in shareManager, which already reads .title).
            cycleName: cycleData.title || activeCycle
        };

        // Present only when the cycle was completed with the Complete Cycle
        // button (taskCycleReset captures it just before the mass-complete). A
        // cycle that completes naturally — the user checks the last box in Auto
        // Cycle mode — carries no breakdown, so ordinary completions stay
        // uncluttered. Either count may legitimately be 0; the renderer collapses
        // those to a one-line summary rather than listing every task.
        if (completionSplit) {
            details.manualCount = completionSplit.manualCount;
            details.autoCount = completionSplit.autoCount;
            details.manualNames = completionSplit.manualNames;
            details.autoNames = completionSplit.autoNames;
        }

        deps.logHistoryEvent('cycle_completed', details);
    }

    // Check for new achievements (OR-based: cycles OR tasks can unlock)
    // NOTE: achievements can also unlock vocab themes via unlockThemeFromAchievement()
    if (typeof deps.checkAchievements === 'function') {
        deps.checkAchievements(globalCyclesCompleted, totalTasksCompleted);
    }

    // Check backup reminder (25-cycle interval)
    deps.checkBackupReminderOnCycleComplete?.();

    // Check for newly unlocked vocabulary themes.
    // Compare against beforeUnlocked (captured before all unlock logic) so themes
    // added by either the achievement path or the cycle-threshold path are detected.
    if (vtm?.getUnlockedThemeIds && beforeUnlocked !== null) {
        vtm.init?.();
        // Run cycle-threshold check (safe no-op if achievement already unlocked the theme)
        if (typeof vtm.checkThemeUnlocks === 'function') {
            vtm.checkThemeUnlocks();
        }

        const afterUnlocked = new Set(vtm.getUnlockedThemeIds());
        const combined = new Set([...afterUnlocked].filter(id => !beforeUnlocked.has(id) && id !== 'classic'));

        if (combined.size > 0) {
            // Refresh themes modal to show newly unlocked themes
            deps.renderVocabThemes?.();

            combined.forEach(themeId => {
                const def = vtm.getThemeDefinition?.(themeId);
                const name = def?.name ?? themeId;
                // The theme's drawn badge as the notification's icon (themeIcon.js).
                const notice = themeNotice(def, getLabel('notify.themeUnlocked', { vars: { name } }), def?.icons?.celebrate ?? '🎨');
                deps.showNotification(
                    notice.message,
                    'success',
                    6000,
                    {
                        icon: notice.icon,
                        actionButton: {
                            label: getLabel('action.openThemesModal'),
                            onClick: () => document.getElementById(DOM_IDS.OPEN_THEMES_PANEL)?.click()
                        }
                    }
                );
            });
        }
    }

    // Show animation + update stats
    showCompletionAnimation();

    if (typeof deps.updateStatsPanel === 'function') {
        deps.updateStatsPanel();
    }
}

/**
 * Animate progress bar to full (used at start of reset)
 * @returns {Promise} Resolves when animation completes
 */
export function animateProgressBarFill() {
    return new Promise(resolve => {
        const progressBar = deps.getProgressBar?.();
        if (progressBar) {
            const reducedMotion = prefersReducedMotion();
            const duration = reducedMotion ? '0ms' : '0.2s';
            progressBar.style.transition = `width ${duration} ease-out`;
            progressBar.style.setProperty('--progress', '1');
        }
        setTimeout(resolve, UI_TIMEOUTS.STATS_UPDATE_DELAY); // Wait for animation + small buffer
    });
}

/**
 * Animate progress bar to empty (used after reset completes)
 * @returns {void}
 */
export function animateProgressBarEmpty() {
    const progressBar = deps.getProgressBar?.();
    if (progressBar) {
        const reducedMotion = prefersReducedMotion();
        const duration = reducedMotion ? '0ms' : '0.3s';
        progressBar.style.transition = `width ${duration} ease-in`;
        progressBar.style.setProperty('--progress', '0');
        progressBar.classList.remove(DOM_CLASSES.PROGRESS_COMPLETE);
        progressBar.setAttribute('aria-valuenow', '0');
        describeProgress(progressBar, 0, (getActiveRoutineTasks() ?? []).length);
        // Clear transition after animation completes (300ms + buffer)
        setTimeout(() => {
            progressBar.style.transition = "";
        }, 350);
    }
}

/**
 * Say what the bar shows: "3 of 12 tasks done (25%)" as a tooltip on the
 * visible track and as the bar's spoken value. It had neither, so a sighted
 * user saw an unlabelled track that read like a slider (Nov 2026 QA report),
 * and a screen reader heard only a bare percentage.
 * @param {HTMLElement} progressBar - the fill (#progressBar)
 * @param {number} done
 * @param {number} total
 * @returns {void}
 */
function describeProgress(progressBar, done, total) {
    const track = progressBar.parentElement;
    if (total <= 0) {
        unbindLabel(progressBar, LABEL_BINDING.VALUETEXT);
        progressBar.removeAttribute('aria-valuetext');
        if (track) {
            unbindLabel(track, LABEL_BINDING.TITLE);
            track.removeAttribute('title');
        }
        return;
    }
    // Bound (labels/labelBinding.js): "1 of 2 habits done" names the theme's
    // noun, so a theme switch re-resolves it. The noun is a label-valued var
    // (singular or plural for the total), never the resolved word.
    const label = {
        vars: { done, total, percent: Math.round((done / total) * 100) },
        labelVars: { taskWord: { key: 'noun.task', count: total } }
    };
    bindLabel(progressBar, LABEL_BINDING.VALUETEXT, 'accessibility.routineProgress', label);
    if (track) bindLabel(track, LABEL_BINDING.TITLE, 'accessibility.routineProgress', label);
}

/**
 * Updates the progress bar to reflect current task completion.
 * Animates the width transition smoothly.
 * Reads task completion from AppState.
 * @returns {void}
 */
export function updateProgressBar() {
    const progressBar = deps.getProgressBar?.();

    if (!progressBar) {
        console.warn('⚠️ updateProgressBar: progressBar not available');
        return;
    }

    const tasks = getActiveRoutineTasks() ?? [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(task => task.completed).length;
    const progress = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    // Add consistent animation for all progress updates
    const reducedMotion = prefersReducedMotion();
    const duration = reducedMotion ? '0ms' : '0.2s';
    // The fill is sized by WIDTH from a --progress custom property (0..1) that
    // progress-bar.css consumes — not transform: scaleX(). A scaled fill
    // squashes its rounded end cap and compresses its gradient at low values;
    // a width keeps both intact at every percentage (Oct 2026 restyle).
    progressBar.style.transition = `width ${duration} ease-out`;
    progressBar.style.setProperty('--progress', String(progress / 100));
    progressBar.setAttribute('aria-valuenow', String(Math.round(progress)));
    describeProgress(progressBar, completedTasks, totalTasks);
    // 100% gets a one-shot sheen (CSS keyframes, off under reduced motion).
    progressBar.classList.toggle(DOM_CLASSES.PROGRESS_COMPLETE, totalTasks > 0 && completedTasks === totalTasks);

    // Clear transition after animation
    setTimeout(() => {
        progressBar.style.transition = "";
    }, 200);
}


// Guard flag to prevent double-modal when checkMiniCycle is called twice per click
// (taskDOM.js change handler + taskEvents.js click handler both call checkMiniCycle)
let _showingDueDateModal = false;

/**
 * Checks if all tasks in the miniCycle are completed.
 * If auto-reset is enabled, resets tasks after completion.
 * Updates progress bar and stats panel.
 * Reads tasks from AppState.
 * @param {Object} [options] - Optional parameters
 * @param {HTMLElement} [options.lastToggledElement] - The task element that was just toggled (for cancel-revert)
 * @returns {void}
 */
export function checkMiniCycle(options = {}) {
    const { lastToggledElement } = options;
    // Early return if AppState not ready to prevent initialization race conditions
    if (!deps.AppState.isReady()) {
        return;
    }

    // Find the active routine in AppState
    const state = deps.AppState.get();
    const activeCycleId = getActiveRoutineId(state);
    const freshCycleData = activeCycleId ? getRoutine(state, activeCycleId) : null;

    if (!freshCycleData) {
        console.warn("⚠️ No active miniCycle found.");
        return;
    }

    // Check if ALL tasks are completed — the same answer the Complete button uses
    const tasks = freshCycleData.tasks ?? [];
    const allCompleted = areAllTasksComplete(freshCycleData);

    updateProgressBar();

    // Only trigger reset if ALL tasks are completed AND autoReset is enabled
    if (allCompleted) {
        const autoResetEnabled = freshCycleData.autoReset;

        // Auto-reset: Only reset if AutoReset is enabled (manual mode = autoReset OFF)
        if (autoResetEnabled) {
            // Check if any tasks have due dates that will be cleared on reset
            const hasDueDates = tasks.some(task => task.dueDate);

            // The prompt for this completion is already up — a second call for
            // the same tap (Focus View's Task card checks after its 'change'
            // runs the list's check). Its answer decides. Falling through here
            // (until Dec 2026) scheduled the no-due-date reset below, which
            // fired under the open prompt: the cycle completed and its due
            // dates were gone before the user chose, so Cancel did nothing.
            if (hasDueDates && _showingDueDateModal) return;

            // Show warning modal if due dates exist
            if (hasDueDates && deps.showConfirmationModal) {
                _showingDueDateModal = true;
                deps.showConfirmationModal({
                    title: getLabel('modal.resetTasksTitle'),
                    icon: 'check-circle',
                    // Names the tasks the reset removes too, as Manual Cycle's does.
                    message: cycleCompletionMessage({
                        removed: tasksRemovedOnReset(freshCycleData, DEFAULT_DELETE_WHEN_COMPLETE_SETTINGS).length,
                        total: tasks.length,
                        hasDueDates
                    }),
                    confirmText: getLabel('modal.resetTasksConfirm'),
                    cancelText: getLabel('button.cancel'),
                    callback: (confirmed) => {
                        _showingDueDateModal = false;
                        if (confirmed) {
                            // Verify cycle hasn't changed during modal
                            const freshState = deps.AppState.get();
                            const currentCycleId = getActiveRoutineId(freshState);
                            if (currentCycleId !== activeCycleId) {
                                console.warn('⚠️ Cycle changed during modal, aborting reset');
                                return;
                            }
                            deps.resetTasks?.();
                        } else if (lastToggledElement) {
                            // Revert the last checked task so cycle doesn't complete
                            const checkbox = lastToggledElement.querySelector(DOM_SELECTORS.TASK_CHECKBOX);
                            if (checkbox) {
                                checkbox.checked = false;
                                // The row's accessible name is written, not read from the
                                // box: without this it kept saying "Completed".
                                applyTaskStatusLabel(lastToggledElement, false);
                                // Update AppState to mark task uncompleted
                                const taskId = lastToggledElement.dataset?.taskId;
                                if (taskId) {
                                    deps.AppState.update(s => {
                                        const cycle = getActiveRoutine(s);
                                        const task = cycle?.tasks?.find(t => t.id === taskId);
                                        if (task) task.completed = false;
                                    });
                                }
                                // Refresh progress bar to reflect the reverted task
                                updateProgressBar();
                            }
                        }
                    }
                });
                return;
            }

            // No due dates — auto-reset after TASK_TIMEOUTS.AUTO_RESET_DELAY
            // Store expected cycle to verify it hasn't changed during delay
            const expectedCycleId = activeCycleId;
            setTimeout(() => {
                // ✅ FIX: Verify cycle hasn't changed and autoReset still enabled during delay
                // A due-date prompt opened meanwhile owns the completion.
                if (_showingDueDateModal) return;
                const freshState = deps.AppState.get();

                // Only validate if we can read fresh state (backwards compatible with tests)
                if (freshState) {
                    const currentCycleId = getActiveRoutineId(freshState);
                    const currentCycleData = currentCycleId ? getRoutine(freshState, currentCycleId) : null;

                    if (currentCycleId !== expectedCycleId) {
                        console.warn('⚠️ Cycle changed during auto-reset delay, aborting stale reset');
                        return;
                    }
                    if (currentCycleData && !currentCycleData.autoReset) {
                        console.warn('⚠️ AutoReset disabled during delay, aborting reset');
                        return;
                    }
                    // Completion must still hold: unchecking a task inside the 1s
                    // window otherwise fired the reset anyway — unchecking
                    // everything, wiping due dates, and incrementing cycleCount
                    // for a cycle that was never completed.
                    const currentTasks = currentCycleData?.tasks;
                    if (Array.isArray(currentTasks) && currentTasks.length > 0 &&
                        !currentTasks.every(task => task?.completed)) {
                        console.warn('⚠️ Task unchecked during auto-reset delay, aborting reset');
                        return;
                    }
                }

                deps.resetTasks?.();
            }, TASK_TIMEOUTS.AUTO_RESET_DELAY);
            return;
        }
    }

    updateProgressBar();

    if (typeof deps.updateStatsPanel === 'function') {
        deps.updateStatsPanel();
    }
}


// ============================================================================
// MODULE INITIALIZATION (for moduleLoader)
// ============================================================================

/**
 * Initialize CycleCompletion module (called by moduleLoader)
 * Dynamically imports MILESTONES with version cache-busting
 * @param {Object} dependencies - Injected dependencies
 * @returns {Promise<Object>} Module exports for registration
 */
export async function initCycleCompletion(dependencies = {}) {
    // Dynamically import MILESTONES with version for cache-busting
    if (!MILESTONES) {
        const version = APP_VERSION;

        const constantsMod = await import(`../core/constants.js?v=${version}`);
        MILESTONES = constantsMod.MILESTONES;

    }

    setCycleCompletionDependencies(dependencies);

    return {
        incrementCycleCount,
        checkMiniCycle,
        updateProgressBar,
        showCompletionAnimation,
        showClearAnimation,
        animateProgressBarFill,
        animateProgressBarEmpty
    };
}
