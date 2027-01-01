/**
 * 🕛 Daily Reset Manager (DI-Pure)
 *
 * Per-routine "Auto-uncheck Daily" feature: on each cycle (routine), the user
 * may opt in to a soft daily reset that unchecks all tasks at a configurable
 * local time. This is independent of the cycle-completion auto-reset:
 *   - It does NOT increment cycleCount or fire achievement/milestone hooks.
 *   - It does NOT animate the reset (silent state mutation).
 *   - It fires globally (any cycle that's due, even if not the active one).
 *   - The user is notified the next time they VIEW the affected routine
 *     (per-routine, like reminders), not at fire time.
 *
 * Catch-up: if the app was closed when the trigger time passed, the next
 * tick (INTERVALS.DAILY_RESET_TICK) or visibility-change event fires the reset on open.
 *
 * Schema (per-cycle):
 *   getRoutine(state, cycleId).autoUncheckDaily = {
 *       enabled: false,
 *       hour: 0,        // 0-23 (local time)
 *       minute: 0,      // 0-59
 *       lastResetDate: null,    // 'YYYY-MM-DD' (local) — null means never fired
 *       pendingNotification: false  // true after fire, cleared on view
 *   }
 *
 * @module dailyResetManager
 */

import { createDIModule, required, optional } from '../core/diBase.js';
import { DOM_IDS, DOM_SELECTORS, DOM_CLASSES, UI_TIMEOUTS, INTERVALS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { formatLocalDate } from '../recurring/recurringDateUtils.js';
import { applyTaskStatusLabel } from './taskUtils.js';
import { getActiveRoutineId, getRoutine, getRoutines } from '../utils/cycleMode.js';
import { getIcon } from '../utils/icons.js';
import { createHistoryEvent, appendHistoryEvent } from '../utils/historyEvents.js';
import { formatClockTime } from '../utils/timeFormat.js';
import { enhanceTimeInput } from '../ui/timeField.js';


const APPSTATE_SUBSCRIBER_KEY = 'dailyResetManager';

const di = createDIModule('DailyResetManager', {
    AppState: required(),
    showNotification: required(),
    safeAddEventListener: optional(null),
    loadMiniCycle: optional(null),
    getElementById: optional((id) => document.getElementById(id)),
    getBody: optional(() => document.body)
});

export const setDailyResetManagerDependencies = di.setDependencies;

// ============================================================================
// HELPERS — pure functions (date math + formatting), no deps
// ============================================================================

/**
 * A routine's name for a notice. Never its id: an untitled routine showed its
 * generated key ("routine-17…") in the auto-uncheck notices until Dec 2026.
 */
function routineName(routine) {
    return routine?.title || getLabel('routine.untitled');
}

/** Local-date YYYY-MM-DD. Avoids UTC timezone bugs around midnight. */
function todayLocal(now = new Date()) {
    return formatLocalDate(now);
}

/** Returns timestamp (ms) for `today @ hour:minute` in local time. */
function localTimeToday(hour, minute, now = new Date()) {
    const t = new Date(now);
    t.setHours(hour, minute, 0, 0);
    return t.getTime();
}

/** Formats h/m for display on the Time Format setting's clock: "12:00 AM" or
 *  "00:00" (utils/timeFormat.js; it always said AM/PM until Dec 2026). Intl
 *  joins the time and AM/PM with a no-break space, so a toast never wraps
 *  "12:00" onto one line and "AM" onto the next. */
function formatDisplayTime(hour, minute) {
    return formatClockTime(hour, minute);
}

/** Formats h/m as "HH:MM" for <input type="time"> value. */
function formatTimeInput(hour, minute) {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Returns a normalized autoUncheckDaily settings object (defaults if missing). */
function readSettings(cycle) {
    const s = cycle?.autoUncheckDaily;
    return {
        enabled: !!s?.enabled,
        hour: Number.isInteger(s?.hour) ? s.hour : 0,
        minute: Number.isInteger(s?.minute) ? s.minute : 0,
        lastResetDate: s?.lastResetDate ?? null,
        pendingNotification: !!s?.pendingNotification
    };
}

// Exported for tests
export const __test__ = { todayLocal, localTimeToday, formatDisplayTime, formatTimeInput, readSettings };

// ============================================================================
// MANAGER CLASS
// ============================================================================

export class DailyResetManager {
    constructor() {
        this._intervalId = null;
        this._currentIntervalMs = null;  // active vs idle tick rate — see _switchInterval()
        this._visibilityHandler = null;
        this._appStateSubscribed = false;
        this._toggleHandler = null;
        this._timeBtnHandler = null;
        this._bannerHandler = null;
        this._lastSyncedCycleId = null;
        this.initialized = false;
    }

    /**
     * State write for BACKGROUND fires — same pattern as the recurring
     * watcher's commitSystemUpdate (§1.2): passes { system: true } so the undo
     * wrapper skips the snapshot for this call. Plain update() here put
     * scheduled unchecks into the undo stack — Undo after a daily fire
     * re-checked the system-cleared tasks. User-initiated settings writes
     * (setEnabled/setTime) stay on plain update() deliberately.
     * (Intent travels with the call, not via the shared isSystemMutation
     * flag — the flag guarded an await window and could mis-tag an
     * interleaving user update; review F-005.)
     * @param {Function} producer - AppState update producer
     * @param {boolean} [immediate] - Immediate-save flag
     * @returns {Promise<*>}
     */
    async _commitSystemUpdate(producer, immediate) {
        return await this.deps.AppState.update(producer, immediate, { system: true });
    }

    get deps() {
        return di.resolve();
    }

    /** Initialize: wire UI, start ticker, subscribe to state, run initial check. */
    async init() {
        if (this.initialized) return;

        this._wireMenuControls();
        this._wireBanner();
        this._startTicker();
        this._subscribeToAppState();

        // Run an initial pass so any pending resets fire on app load
        // and any pending notifications surface for the active routine.
        this.checkAllRoutines();
        this._syncForActiveCycle();

        this.initialized = true;
    }

    /** Tear down all listeners + timers (called by moduleLoader on retry/unload). */
    destroy() {
        if (this._intervalId) {
            clearInterval(this._intervalId);
            this._intervalId = null;
        }
        this._currentIntervalMs = null;
        if (this._visibilityHandler) {
            document.removeEventListener('visibilitychange', this._visibilityHandler);
            this._visibilityHandler = null;
        }
        if (this._appStateSubscribed) {
            this.deps.AppState.unsubscribe?.(APPSTATE_SUBSCRIBER_KEY, this._onAppStateChange);
            this._appStateSubscribed = false;
        }
        const toggle = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_DAILY_TOGGLE);
        const timeBtn = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_DAILY_TIME_BTN);
        const banner = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_BANNER);
        if (toggle && this._toggleHandler) toggle.removeEventListener('change', this._toggleHandler);
        if (timeBtn && this._timeBtnHandler) timeBtn.removeEventListener('click', this._timeBtnHandler);
        if (banner && this._bannerHandler) banner.removeEventListener('click', this._bannerHandler);
        this._toggleHandler = this._timeBtnHandler = this._bannerHandler = null;
        this.initialized = false;
    }

    // ------------------------------------------------------------------------
    // CHECK / FIRE
    // ------------------------------------------------------------------------

    /**
     * Iterate every cycle in state, fire reset for any whose configured
     * trigger time has passed today and hasn't fired yet today.
     * Atomic: state mutations all happen in one AppState.update producer.
     * Async so the commit is awaited before post-update side effects run
     * (UI refresh + toasts must see committed state); callers (ticker,
     * init, wake) remain fire-and-forget.
     */
    async checkAllRoutines() {
        const state = this.deps.AppState.get?.();
        if (!getRoutines(state)) return;

        const now = new Date();
        const today = todayLocal(now);
        const fired = []; // [{ cycleId, name, hour, minute, isActive }]

        for (const [cycleId, cycle] of Object.entries(getRoutines(state))) {
            const s = readSettings(cycle);
            if (!s.enabled) continue;
            if (s.lastResetDate === today) continue;
            if (now.getTime() < localTimeToday(s.hour, s.minute, now)) continue;
            fired.push({
                cycleId,
                name: routineName(cycle),
                hour: s.hour,
                minute: s.minute,
                isActive: cycleId === getActiveRoutineId(state)
            });
        }

        if (fired.length === 0) return;

        // Atomic batch update: uncheck tasks + mark date + set/clear pending flag.
        // For the active cycle we clear pendingNotification immediately AND show
        // the toast (user is watching). For inactive cycles we set the flag and
        // defer the toast to the next view trigger.
        try {
            await this._commitSystemUpdate(s => {
                for (const { cycleId, isActive, hour, minute } of fired) {
                    const cycle = getRoutine(s, cycleId);
                    if (!cycle) continue;
                    const checked = Array.isArray(cycle.tasks) ? cycle.tasks.filter(t => t.completed).length : 0;
                    if (Array.isArray(cycle.tasks)) {
                        cycle.tasks.forEach(t => { t.completed = false; });
                    }
                    // In this routine's History, in this same write: it may not
                    // be the open routine, the History module may not have
                    // loaded yet (a reset due while the app was closed fires
                    // on open), and a scheduled action is no Undo step. Only
                    // when something was unchecked, or every day would log an
                    // entry. Words snapshotted in the routine's theme, as
                    // historyManager.logEvent does.
                    if (checked > 0) {
                        appendHistoryEvent(cycle, createHistoryEvent('tasks_auto_unchecked', {
                            uncheckedCount: checked,
                            time: formatDisplayTime(hour, minute),
                            _taskNoun: getLabel('noun.task', { count: checked, routineId: cycleId }),
                            _eventLabel: getLabel('history.tasksAutoUnchecked', { routineId: cycleId })
                        }));
                    }
                    cycle.autoUncheckDaily = cycle.autoUncheckDaily || {};
                    cycle.autoUncheckDaily.lastResetDate = today;
                    cycle.autoUncheckDaily.pendingNotification = !isActive;
                }
            }, true);
        } catch (e) {
            // Commit failed — nothing was unchecked, so don't refresh or toast.
            console.error('❌ Daily auto-uncheck commit failed:', e);
            return;
        }

        // Post-update side effects: refresh DOM for active cycle, notify if active.
        for (const { name, hour, minute, isActive } of fired) {
            if (isActive) {
                this._refreshActiveCycleUI();
                this.deps.showNotification(
                    getLabel('notify.autoUncheckPending', { vars: { name, time: formatDisplayTime(hour, minute) } }),
                    'info',
                    UI_TIMEOUTS.NOTIFICATION_LONG
                );
            }
        }

        // Banner text doesn't change but icon could in future themes — keep in sync.
        this._syncForActiveCycle();
    }

    /**
     * Show pending-notification toast for the given cycle if one is queued.
     * Called when the user views (switches to / opens app on) a routine.
     */
    showPendingNotificationIfAny(cycleId) {
        const state = this.deps.AppState.get?.();
        const cycle = getRoutine(state, cycleId);
        const s = readSettings(cycle);
        if (!s.pendingNotification) return;

        const name = routineName(cycle);

        // Clear the flag atomically with showing the toast
        this._commitSystemUpdate(st => {
            const c = getRoutine(st, cycleId);
            if (c?.autoUncheckDaily) {
                c.autoUncheckDaily.pendingNotification = false;
            }
        }, true);

        this.deps.showNotification(
            getLabel('notify.autoUncheckPending', { vars: { name, time: formatDisplayTime(s.hour, s.minute) } }),
            'info',
            UI_TIMEOUTS.NOTIFICATION_LONG
        );
    }

    // ------------------------------------------------------------------------
    // USER ACTIONS (toggle, change time)
    // ------------------------------------------------------------------------

    setEnabled(cycleId, enabled) {
        if (!cycleId) return;
        let snapshot = null;
        let name = routineName(null);
        this.deps.AppState.update(s => {
            const c = getRoutine(s, cycleId);
            if (!c) return;
            c.autoUncheckDaily = c.autoUncheckDaily || { hour: 0, minute: 0, lastResetDate: null, pendingNotification: false };
            c.autoUncheckDaily.enabled = !!enabled;
            if (enabled) {
                // The first fire belongs to the NEXT occurrence of the trigger
                // time. If today's trigger has already passed at enable time
                // (always true for the 12:00 AM default), stamp today as done —
                // otherwise the next check would uncheck tasks immediately.
                const cur = readSettings(c);
                if (Date.now() >= localTimeToday(cur.hour, cur.minute)) {
                    c.autoUncheckDaily.lastResetDate = todayLocal();
                }
            }
            snapshot = readSettings(c);
            name = routineName(c);
        }, true);

        this._syncForActiveCycle();
        // Immediate, not via the subscription: turning the feature on should not
        // wait up to the IDLE interval for the first tick at the active rate.
        this._switchInterval();

        if (snapshot?.enabled) {
            const time = formatDisplayTime(snapshot.hour, snapshot.minute);
            this.deps.showNotification(
                getLabel('notify.autoUncheckEnabled', { vars: { name, time } }),
                'info',
                UI_TIMEOUTS.NOTIFICATION_LONG,
                {
                    actionButton: {
                        label: getLabel('menu.changeTime'),
                        onClick: () => this.openTimePickerModal(cycleId)
                    }
                }
            );
        } else {
            this.deps.showNotification(
                getLabel('notify.autoUncheckDisabled', { vars: { name } }),
                'info',
                UI_TIMEOUTS.NOTIFICATION_SHORT
            );
        }
    }

    setTime(cycleId, hour, minute) {
        if (!cycleId) return;
        const h = Math.max(0, Math.min(23, parseInt(hour, 10) || 0));
        const m = Math.max(0, Math.min(59, parseInt(minute, 10) || 0));
        let name = routineName(null);

        this.deps.AppState.update(s => {
            const c = getRoutine(s, cycleId);
            if (!c) return;
            c.autoUncheckDaily = c.autoUncheckDaily || { enabled: false, lastResetDate: null, pendingNotification: false };
            c.autoUncheckDaily.hour = h;
            c.autoUncheckDaily.minute = m;
            // Clear lastResetDate so the user can re-trigger today by setting an
            // earlier time — otherwise an already-fired-today reset would block it.
            // Only clear if the new time is in the future, to avoid re-firing
            // immediately for "I just changed the time and it already passed".
            if (Date.now() < localTimeToday(h, m)) {
                c.autoUncheckDaily.lastResetDate = null;
            }
            name = routineName(c);
        }, true);

        this._syncForActiveCycle();
        this.deps.showNotification(
            getLabel('notify.autoUncheckTimeUpdated', { vars: { name, time: formatDisplayTime(h, m) } }),
            'success',
            UI_TIMEOUTS.NOTIFICATION_SHORT
        );
        // Re-check in case the new time is still in the past today
        this.checkAllRoutines();
    }

    /**
     * Open the time picker modal for the given cycle.
     * Native <input type="time"> for OS picker on mobile.
     */
    openTimePickerModal(cycleId) {
        const state = this.deps.AppState.get?.();
        const cycle = getRoutine(state, cycleId);
        const s = readSettings(cycle);
        const name = routineName(cycle);
        // Defensive escape so a routine titled `<script>` can't break out of HTML
        const safeName = String(name).replace(/[&<>"']/g, ch => (
            { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
        ));
        const title = getLabel('modal.autoUncheckTimeTitle', { vars: { name: safeName } });
        const message = getLabel('modal.autoUncheckTimeMessage', { vars: { name: safeName } });

        const overlay = document.createElement('dialog');
        overlay.className = 'miniCycle-prompt-dialog';
        overlay.setAttribute('aria-labelledby', DOM_IDS.AUTO_UNCHECK_TIME_TITLE);
        overlay.innerHTML = `
            <div class="miniCycle-prompt-box has-corner-logo">
                <h2 id="${DOM_IDS.AUTO_UNCHECK_TIME_TITLE}" class="miniCycle-prompt-title"><span class="icon" aria-hidden="true">${getIcon('clock')}</span> ${title}</h2>
                <p class="miniCycle-prompt-message">${message}</p>
                <input type="time" class="miniCycle-prompt-input auto-uncheck-time-input"
                       value="${formatTimeInput(s.hour, s.minute)}" />
                <div class="miniCycle-prompt-buttons">
                    <button type="button" class="btn btn-secondary miniCycle-btn-cancel">${getLabel('button.cancel')}</button>
                    <button type="button" class="btn btn-primary miniCycle-btn-confirm">${getLabel('button.save')}</button>
                </div>
            </div>
        `;

        this.deps.getBody().appendChild(overlay);
        overlay.showModal();

        const input = overlay.querySelector('.auto-uncheck-time-input');
        // Named here, not in the markup above: the title carries its own
        // quotation marks around the routine's name, and inside aria-label="…"
        // the first one ended the attribute. The field was announced as
        // "Auto-uncheck time for" and the name's words became stray attributes
        // (Jan 2027). setAttribute needs no escaping, so it takes the plain name.
        // Before enhanceTimeInput, which copies this name to its own group.
        input.setAttribute('aria-label', getLabel('modal.autoUncheckTimeTitle', { vars: { name } }));
        const cancelBtn = overlay.querySelector('.miniCycle-btn-cancel');
        const confirmBtn = overlay.querySelector('.miniCycle-btn-confirm');
        // Follows Settings → Display → Time Format (native under Automatic);
        // the value is still read from the input. Dropped with the dialog.
        const timeField = enhanceTimeInput(input);

        setTimeout(() => timeField.focus({ focusVisible: false }), UI_TIMEOUTS.FOCUS_DELAY_SHORT);

        const cleanup = () => {
            cancelBtn.removeEventListener('click', onCancel);
            confirmBtn.removeEventListener('click', onConfirm);
            overlay.removeEventListener('cancel', onEscape);
            overlay.removeEventListener('click', onBackdrop);
            overlay.close();
            timeField.destroy();
            overlay.remove();
        };
        const onCancel = () => cleanup();
        const onEscape = (e) => { e.preventDefault(); cleanup(); };
        const onBackdrop = (e) => { if (e.target === overlay) cleanup(); };
        const onConfirm = () => {
            const value = input.value || '00:00';
            const [h, m] = value.split(':').map(n => parseInt(n, 10));
            cleanup();
            this.setTime(cycleId, h, m);
        };

        cancelBtn.addEventListener('click', onCancel);
        confirmBtn.addEventListener('click', onConfirm);
        overlay.addEventListener('cancel', onEscape);
        overlay.addEventListener('click', onBackdrop);
    }

    // ------------------------------------------------------------------------
    // UI SYNC (menu controls + banner reflect active routine's settings)
    // ------------------------------------------------------------------------

    _syncForActiveCycle() {
        const state = this.deps.AppState.get?.();
        const cycleId = getActiveRoutineId(state);
        if (!cycleId) return;
        const cycle = getRoutine(state, cycleId);
        const s = readSettings(cycle);

        const toggle = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_DAILY_TOGGLE);
        const timeBtn = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_DAILY_TIME_BTN);
        const timeLabel = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_DAILY_TIME_LABEL);
        const banner = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_BANNER);
        const bannerText = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_BANNER_TEXT);

        const time = formatDisplayTime(s.hour, s.minute);

        if (toggle) toggle.checked = s.enabled;
        if (timeBtn) timeBtn.classList.toggle('hidden', !s.enabled);
        if (timeLabel) timeLabel.textContent = time;

        if (banner && bannerText) {
            banner.classList.toggle('hidden', !s.enabled);
            banner.setAttribute('aria-hidden', s.enabled ? 'false' : 'true');
            banner.tabIndex = s.enabled ? 0 : -1;
            banner.setAttribute('aria-label', getLabel('banner.autoUncheckDailyAria'));
            bannerText.textContent = getLabel('banner.autoUncheckDaily', { vars: { time } });
        }

        // If the active cycle changed since last sync, also surface any pending
        // notification for the newly-viewed routine.
        if (cycleId !== this._lastSyncedCycleId) {
            this._lastSyncedCycleId = cycleId;
            this.showPendingNotificationIfAny(cycleId);
        }
    }

    // ------------------------------------------------------------------------
    // INTERNALS — wiring
    // ------------------------------------------------------------------------

    _wireMenuControls() {
        const toggle = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_DAILY_TOGGLE);
        const timeBtn = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_DAILY_TIME_BTN);

        if (toggle) {
            this._toggleHandler = (e) => {
                const cycleId = getActiveRoutineId(this.deps.AppState.get?.());
                if (!cycleId) return;
                this.setEnabled(cycleId, e.target.checked);
            };
            toggle.addEventListener('change', this._toggleHandler);
        }

        if (timeBtn) {
            this._timeBtnHandler = (e) => {
                // Defensive: the button now sits outside the row's <label> (it used to
                // be inside it, where a click activated the label and re-toggled the
                // checkbox). Kept so the row stays click-safe if the markup shifts again.
                e.preventDefault();
                e.stopPropagation();
                const cycleId = getActiveRoutineId(this.deps.AppState.get?.());
                if (!cycleId) return;
                this.openTimePickerModal(cycleId);
            };
            timeBtn.addEventListener('click', this._timeBtnHandler);
        }
    }

    _wireBanner() {
        const banner = this.deps.getElementById(DOM_IDS.AUTO_UNCHECK_BANNER);
        if (!banner) return;
        this._bannerHandler = () => {
            const cycleId = getActiveRoutineId(this.deps.AppState.get?.());
            if (!cycleId) return;
            this.openTimePickerModal(cycleId);
        };
        banner.addEventListener('click', this._bannerHandler);
    }

    /**
     * True when at least one routine has the daily auto-uncheck enabled.
     * Drives the tick rate — see _switchInterval().
     * @returns {boolean}
     */
    _anyRoutineEnabled() {
        const cycles = getRoutines(this.deps.AppState.get?.());
        if (!cycles) return false;
        return Object.values(cycles).some(c => readSettings(c).enabled);
    }

    /**
     * Switch the tick between the active rate and the idle rate, mirroring
     * recurringWatcher.switchInterval().
     *
     * Why this is safe here in a way it would NOT be for the recurring watcher:
     * the recurring watcher's pattern gate asks whether NOW MATCHES the schedule,
     * so a slow tick can miss the matching minute outright. This feature asks an
     * interval question instead — "have we passed today's trigger, and not yet
     * reset?" — which stays true until midnight and is guarded by lastResetDate.
     * init() and the visibilitychange handler both run that same check, so
     * correctness never rests on the tick at all; the tick only shortens the
     * delay for a user sitting on an open tab through their trigger time.
     *
     * Hence: when NO routine has the feature on, there is nothing the tick could
     * ever discover, and 30s wakeups forever buy nothing.
     * @returns {void}
     */
    _switchInterval() {
        const target = this._anyRoutineEnabled()
            ? INTERVALS.DAILY_RESET_TICK
            : INTERVALS.DAILY_RESET_TICK_IDLE;

        if (this._currentIntervalMs === target) return;

        if (this._intervalId) clearInterval(this._intervalId);
        this._intervalId = setInterval(() => this.checkAllRoutines(), target);
        this._currentIntervalMs = target;
    }

    _startTicker() {
        // Rate is adaptive: INTERVALS.DAILY_RESET_TICK while any routine has the
        // feature enabled, INTERVALS.DAILY_RESET_TICK_IDLE when none does.
        // Visibility-change covers the closed-app case (catch-up), and it runs
        // the check unconditionally — so switching to the idle rate can delay a
        // reset for someone watching an open tab, but can never miss one.
        this._switchInterval();

        this._visibilityHandler = () => {
            if (document.visibilityState === 'visible') {
                this.checkAllRoutines();
                this._syncForActiveCycle();
                // Another tab may have enabled the feature while this one slept.
                this._switchInterval();
            }
        };
        document.addEventListener('visibilitychange', this._visibilityHandler);
    }

    _subscribeToAppState() {
        if (!this.deps.AppState.subscribe) return;
        this._onAppStateChange = (newState, oldState) => {
            const newActive = getActiveRoutineId(newState);
            const oldActive = getActiveRoutineId(oldState);
            if (newActive !== oldActive) {
                this._syncForActiveCycle();
            }
            // Enablement can change from anywhere (this tab's toggle, an import,
            // a restore, another tab). Re-evaluating the rate on every state
            // change is cheap — _switchInterval() no-ops unless the target
            // actually differs — and it is the only thing that returns a
            // long-idle watcher to the active rate without a reload.
            this._switchInterval();
        };
        this.deps.AppState.subscribe(APPSTATE_SUBSCRIBER_KEY, this._onAppStateChange);
        this._appStateSubscribed = true;
    }

    /**
     * Re-render the active cycle's UI from state. Use the canonical loadMiniCycle()
     * — it handles checkbox state, .completed class, completed-task dropdown,
     * progress bar, overdue flags, etc. Falls back to a minimal in-place uncheck
     * if loadMiniCycle isn't wired (e.g., in tests).
     */
    _refreshActiveCycleUI() {
        if (typeof this.deps.loadMiniCycle === 'function') {
            try { this.deps.loadMiniCycle(); return; } catch (e) {
                console.warn('dailyResetManager: loadMiniCycle failed, falling back to direct DOM update', e);
            }
        }
        const taskList = this.deps.getElementById(DOM_IDS.TASK_LIST);
        if (!taskList) return;
        // Walk rows, not checkboxes: setting `checked` leaves the row's aria-label
        // behind, so a screen reader keeps announcing "Completed" (or "Overdue")
        // on a box that now reads unchecked — the mismatch applyTaskStatusLabel()
        // exists to prevent. loadMiniCycle() re-renders through taskDOM and gets
        // this for free; this fallback has to do it itself.
        taskList.querySelectorAll(DOM_SELECTORS.TASK).forEach(taskEl => {
            const checkbox = taskEl.querySelector(DOM_SELECTORS.TASK_CHECKBOX);
            if (checkbox) checkbox.checked = false;
            taskEl.classList.remove(DOM_CLASSES.OVERDUE_TASK);
            applyTaskStatusLabel(taskEl, false);
        });
    }
}

// Singleton — exported as `dailyResetManager` so moduleLoader can call .init()
// after dependencies are wired (matches the onboardingManager pattern).
export const dailyResetManager = new DailyResetManager();
export function getDailyResetManager() {
    return dailyResetManager;
}
