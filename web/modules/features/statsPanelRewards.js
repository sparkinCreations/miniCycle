/**
 * statsPanelRewards.js — vocabulary-theme & milestone unlock messaging for the
 * stats panel (Milestone Rewards section, theme unlock toasts, Themes modal).
 *
 * Facade-style sub-module of statsPanel.js (D-03 split, Aug 2026): loaded via
 * dynamic import with ?v= cache-busting from StatsPanelManager.init(). Do NOT
 * add it to moduleManifests.js — same rule as the settingsManager/taskDOM
 * sub-modules (see HIDDEN_CODEBASE_INSIGHTS).
 *
 * Shared state stays OWNED by the manager (`this.m`); the module-scope DI
 * proxy is reached via `this.m.rawDeps`, and the dynamically-loaded MILESTONES
 * config via `this.m.MILESTONES`. Methods were moved VERBATIM from
 * statsPanel.js with only those ownership rewrites.
 */
import { getLabel, getIcon } from '../labels/labelResolver.js';
import { DOM_CLASSES, DOM_SELECTORS } from '../core/constants.js';
import { getActiveRoutineId, getRoutine } from '../utils/cycleMode.js';
import { themeIconElement, setIconAndText } from '../utils/themeIcon.js';

/**
 * The next vocabulary theme a To-Do user earns by CLEARING tasks: the first
 * theme tier (MILESTONES.TIERS, rewardType 'vocab-theme') not unlocked yet
 * whose cleared-task threshold is still ahead. Themes unlock on cycles OR
 * cleared tasks (achievementsManager), but until Dec 2026 the Milestones tab
 * only ever counted cycles, which To-Do mode never completes. Pure.
 * @param {Array} tiers - MILESTONES.TIERS
 * @param {string[]} unlockedIds - vocabThemeManager.getUnlockedThemeIds()
 * @param {number} cleared - userProgress.totalTasksCompleted
 * @returns {Object|null} the tier, or null when every theme tier is unlocked or passed
 */
export function nextThemeTierByCleared(tiers, unlockedIds, cleared) {
    const unlocked = new Set(unlockedIds || []);
    return (tiers || []).find(t =>
        t.rewardType === 'vocab-theme' && !unlocked.has(t.reward) && cleared < t.tasks
    ) || null;
}

export class StatsPanelRewards {
    constructor(manager) {
        this.m = manager;
    }

    updateThemeUnlockStatus(globalCyclesCompleted) {

        let unlockedThemes = [];
        let unlockedFeatures = [];

        // ✅ Use state-based data access - DI-pure
        const AppState = this.m.dependencies.AppState;
        if (AppState?.isReady?.()) {
            const currentState = AppState.get();
            if (currentState) {
                unlockedThemes = currentState.settings.unlockedThemes || [];
                unlockedFeatures = currentState.settings.unlockedFeatures || [];
            }
        } else {
            // AppState only — same convention as the rest of this module. The
            // stats panel renders post-boot, so not-ready just means empty
            // unlock lists this render; the legacy data-access fallback was
            // retired here (review F-004 migration).
            console.warn('⚠️ AppState not ready - rendering rewards with empty unlock data');
        }

        // Convert to milestone format
        const milestoneUnlocks = {
            taskOrderGame: unlockedFeatures.includes("task-order-game")
        };

        this.updateThemeMessages(globalCyclesCompleted, milestoneUnlocks);
        // Unlock awarding is handled by cycleCompletion.js - statsPanel is read-only

    }

    /**
     * Name each milestone badge by the count that earns it in the current mode:
     * "25 cycles milestone" in the cycle modes, "125 cleared tasks milestone" in
     * To-Do (the same tier's cleared-task threshold). The key and count go on the
     * badge's data attributes too, so themeManager's label sweep keeps them.
     * @param {boolean} isToDoMode
     * @returns {void}
     */
    updateBadgeLabels(isToDoMode) {
        const tiers = this.m.MILESTONES?.TIERS;
        if (!tiers) return;
        const key = isToDoMode ? 'stats.milestoneBadgeAriaCleared' : 'stats.milestoneBadgeAria';
        this.m.rawDeps.querySelectorAll(`${DOM_SELECTORS.BADGES_CONTAINER} ${DOM_SELECTORS.BADGE}`).forEach(badge => {
            const tier = tiers.find(t => t.cycles === Number(badge.dataset.milestone));
            if (!tier) return;
            // The drawn badge in place of the emoji in the markup (once).
            if (!badge.querySelector(`.${DOM_CLASSES.BADGE_ART}`)) {
                const art = themeIconElement(tier, { className: DOM_CLASSES.BADGE_ART });
                if (art) badge.replaceChildren(art);
            }
            const count = String(isToDoMode ? tier.tasks : tier.cycles);
            if (badge.dataset.labelAriaKey === key && badge.dataset.labelCount === count) return;
            badge.dataset.labelAriaKey = key;
            badge.dataset.labelCount = count;
            badge.setAttribute('aria-label', getLabel(key, { vars: { count } }));
        });
    }

    /**
     * Update theme unlock messages based on current mode
     * Shows cycle-based text in Cycle mode, task-based text in To-Do mode
     * @param {number} globalCyclesCompleted - Total cycles across all routines
     * @param {Object} milestoneUnlocks - Current unlock status
     * @returns {void}
     */
    updateThemeMessages(globalCyclesCompleted, milestoneUnlocks) {
        const { themeUnlockMessage, goldenUnlockMessage, gameUnlockMessage } = this.m.elements;

        // Get total tasks cleared and current mode from state
        let totalTasksCleared = 0;
        let isToDoMode = false;
        const AppState = this.m.dependencies.AppState;
        if (AppState?.isReady?.()) {
            const state = AppState.get();
            totalTasksCleared = state?.userProgress?.totalTasksCompleted || 0;
            // Check current mode from active cycle
            const activeCycleId = getActiveRoutineId(state);
            const currentCycle = activeCycleId ? getRoutine(state, activeCycleId) : null;
            isToDoMode = currentCycle?.deleteCheckedTasks || false;
        }

        // Resolve vtm once — shared across all three message blocks.
        // To-Do mode never completes a cycle, so there the next theme and the
        // count still needed come from the cleared-task thresholds instead.
        const vtm = this.m.dependencies.vocabThemeManager;
        const tiers = this.m.MILESTONES?.TIERS || null;
        const byCleared = isToDoMode && !!vtm && !!tiers;
        const clearedTier = byCleared
            ? nextThemeTierByCleared(tiers, vtm.getUnlockedThemeIds(), totalTasksCleared)
            : null;
        let nextVocabTheme = null;
        if (vtm) {
            nextVocabTheme = byCleared
                ? (clearedTier ? vtm.getThemeDefinition(clearedTier.reward) : null)
                : vtm.getNextLockedTheme(globalCyclesCompleted);
        }
        const allVocabUnlocked = vtm ? !nextVocabTheme : false;
        const gameTier = tiers ? tiers.find(t => t.rewardType === 'game') : null;

        // All unlocked vocabulary theme rewards (excludes 'classic' — always available by default)
        // Updates immediately after checkThemeUnlocks() writes to state before updateStatsPanel() runs

        if (themeUnlockMessage) {
            if (vtm) {
                const unlockedIds = vtm.getUnlockedThemeIds()
                    .filter(id => id !== 'classic' && vtm.getThemeDefinition(id) !== null);
                if (unlockedIds.length > 0) {
                    // One element per theme: a line each, or on an upright phone
                    // one wrapping row with each name kept whole (stats-panel.css).
                    themeUnlockMessage.replaceChildren(...unlockedIds.map(id => {
                        const def = vtm.getThemeDefinition(id);
                        // badge (not celebrate) so the list matches the badge row
                        // and the manual — 💪 Fitness, 📚 Scholar (drift-review B-03)
                        const icon = def?.icons?.badge ?? def?.icons?.celebrate ?? '✅';
                        const item = document.createElement('span');
                        item.className = DOM_CLASSES.THEME_UNLOCK_ITEM;
                        // The drawn badge (themeIcon.js), else the emoji.
                        setIconAndText(item, def, def.name, { emoji: icon });
                        return item;
                    }));
                    themeUnlockMessage.classList.toggle(DOM_CLASSES.UNLOCKED_MESSAGE, true);
                    themeUnlockMessage.classList.add(DOM_CLASSES.VISIBLE);
                } else {
                    themeUnlockMessage.textContent = "";
                    themeUnlockMessage.classList.remove(DOM_CLASSES.UNLOCKED_MESSAGE, DOM_CLASSES.VISIBLE);
                }
            } else {
                themeUnlockMessage.textContent = "";
                themeUnlockMessage.classList.remove(DOM_CLASSES.UNLOCKED_MESSAGE, DOM_CLASSES.VISIBLE);
            }
        }

        // Next vocabulary theme to unlock (with emoji)
        if (goldenUnlockMessage) {
            if (vtm) {
                if (nextVocabTheme) {
                    const nextIcon = nextVocabTheme.icons?.badge ?? nextVocabTheme.icons?.celebrate ?? '';
                    let themeUnlockText;
                    if (byCleared) {
                        const tasksNeeded = Math.max(0, clearedTier.tasks - totalTasksCleared);
                        const taskWord = getLabel('noun.task', { count: tasksNeeded });
                        themeUnlockText = getLabel('unlock.nextThemeUnlockCleared', { vars: { name: nextVocabTheme.name, count: tasksNeeded, taskWord } });
                    } else {
                        const cyclesNeeded = Math.max(0, nextVocabTheme.unlockAt.cycles - globalCyclesCompleted);
                        const cycleWord = getLabel('noun.cycle', { count: cyclesNeeded });
                        themeUnlockText = getLabel('unlock.nextThemeUnlock', { vars: { name: nextVocabTheme.name, count: cyclesNeeded, cycleWord } });
                    }
                    setIconAndText(goldenUnlockMessage, nextVocabTheme, themeUnlockText, { emoji: nextIcon });
                    goldenUnlockMessage.classList.remove(DOM_CLASSES.UNLOCKED_MESSAGE);
                    goldenUnlockMessage.classList.add(DOM_CLASSES.VISIBLE);
                } else {
                    goldenUnlockMessage.textContent = getLabel('unlock.allThemesUnlocked');
                    goldenUnlockMessage.classList.toggle(DOM_CLASSES.UNLOCKED_MESSAGE, true);
                    goldenUnlockMessage.classList.add(DOM_CLASSES.VISIBLE);
                }
            } else {
                goldenUnlockMessage.textContent = "";
                goldenUnlockMessage.classList.remove(DOM_CLASSES.UNLOCKED_MESSAGE, DOM_CLASSES.VISIBLE);
            }
        }

        // Task Order Game — only shown once all vocab themes are unlocked
        if (gameUnlockMessage) {
            if (!allVocabUnlocked) {
                // Still vocab themes to unlock — hide game message entirely
                gameUnlockMessage.textContent = "";
                gameUnlockMessage.classList.remove(DOM_CLASSES.UNLOCKED_MESSAGE, DOM_CLASSES.VISIBLE);
            } else if (milestoneUnlocks.taskOrderGame) {
                // No trailing padlock icon — "unlocked!" followed by any lock glyph
                // reads as still-locked (drift-review B-02).
                gameUnlockMessage.textContent = `${getIcon('game')} ${getLabel('unlock.gameUnlocked')}`;
                gameUnlockMessage.classList.toggle(DOM_CLASSES.UNLOCKED_MESSAGE, true);
                gameUnlockMessage.classList.add(DOM_CLASSES.VISIBLE);
            } else {
                if (isToDoMode) {
                    const tasksNeeded = Math.max(0, (gameTier?.tasks ?? 500) - totalTasksCleared);
                    const taskWord = getLabel('noun.task', { count: tasksNeeded });
                    gameUnlockMessage.textContent = `${getIcon('locked')} ${getLabel('unlock.game', { vars: { count: tasksNeeded, taskWord } })}`;
                } else {
                    const cyclesNeeded = Math.max(0, (gameTier?.cycles ?? 100) - globalCyclesCompleted);
                    const cycleWord = getLabel('noun.cycle', { count: cyclesNeeded });
                    gameUnlockMessage.textContent = `${getIcon('locked')} ${getLabel('unlock.gameCycles', { vars: { count: cyclesNeeded, cycleWord } })}`;
                }
                gameUnlockMessage.classList.remove(DOM_CLASSES.UNLOCKED_MESSAGE);
                gameUnlockMessage.classList.add(DOM_CLASSES.VISIBLE);
            }
        }
    }

    /**
     * Unlock themes if user is eligible based on GLOBAL cycles completed
     * @param {number} globalCyclesCompleted - Total cycles across all routines
     * @param {Object} milestoneUnlocks - Current unlock status
     * @returns {Promise<void>}
     */
    async unlockThemesIfEligible(globalCyclesCompleted, milestoneUnlocks) {
        // ✅ Use AppState only (no localStorage fallback) - DI-pure
        const AppState = this.m.dependencies.AppState;
        if (!AppState?.isReady?.()) {
            console.error('❌ AppState not ready for unlockThemesIfEligible');
            return;
        }

        let needsUpdate = false;

        await AppState.update(state => {
            // Ensure arrays exist
            if (!state.settings) state.settings = {};
            if (!state.settings.unlockedThemes) state.settings.unlockedThemes = [];
            if (!state.settings.unlockedFeatures) state.settings.unlockedFeatures = [];
            if (!state.userProgress) state.userProgress = {};
            if (!state.userProgress.rewardMilestones) state.userProgress.rewardMilestones = [];

            // Unlock Task Order Game at 100 GLOBAL cycles
            if (globalCyclesCompleted >= this.m.MILESTONES.TASK_ORDER_GAME && !milestoneUnlocks.taskOrderGame) {
                if (!state.settings.unlockedFeatures.includes("task-order-game")) {
                    state.settings.unlockedFeatures.push("task-order-game");
                    state.userProgress.rewardMilestones.push("task-order-game-100");
                    needsUpdate = true;
                }
            }
        }, true); // Fix #35: needsUpdate evaluated before callback - always save immediately

    }

    // openThemesPanel() / closeThemesPanel() were removed in the Aug 2026 seam audit.
    // They bound a SECOND handler to the same buttons themeManager already owns, which
    // made both the modal's hydration and its focus-restore target depend on listener
    // registration order. themeManager is the single owner now; nothing here should
    // reach for those buttons again.

    // ==========================================
    // 📜 HISTORY & ACHIEVEMENTS MODAL METHODS
    // ==========================================

    /**
     * Open the history modal
     */
}
