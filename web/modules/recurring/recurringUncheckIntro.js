/**
 * recurringUncheckIntro.js — telling returning users, once, that recurring
 * tasks still in the list are now unchecked when due (Dec 2026, the owner's
 * call), and that a pin no longer pauses one.
 *
 * Stored as state.settings.recurringUncheckIntro = { introOwed, pinOwed }:
 * - introOwed: this user had recurring tasks (or had read the recurring
 *   explanation) before the change. Said once, on whichever comes first: the
 *   first notice that unchecked one, or the next task they make recurring.
 * - pinOwed: they also had a recurring task pinned to the list, which used to
 *   hold its schedule. Said once, with the first notice that unchecks or takes
 *   the occurrence of a pinned task.
 * A user who meets the feature new owes neither: their first activation, or a
 * first boot with no recurring history, records { false, false }.
 *
 * A static helper, not a manifest module: no DI, no state of its own — the
 * callers read and write it inside their own AppState producers.
 *
 * @module recurring/recurringUncheckIntro
 */
import { getRoutines } from '../utils/cycleMode.js';
import { isRecurringPinned } from './recurringTemplate.js';

/** state.settings key */
export const UNCHECK_INTRO_SETTING = 'recurringUncheckIntro';

/** The educational tip the recurring notification's ⓘ note records as read (notifications.js). */
const RECURRING_EXPLANATION_TIP = 'recurring-cycle-explanation';

/**
 * What the change owes this user, worked out from what they had before it.
 * @param {Object} state - the whole app state
 * @returns {{introOwed: boolean, pinOwed: boolean}}
 */
export function computeUncheckIntro(state) {
    const routines = Object.values(getRoutines(state) || {});
    const templatesOf = (routine) => Object.values(routine?.recurringTemplates || {});
    const hadRecurring = routines.some(routine => templatesOf(routine).length > 0);
    const readExplanation = state?.settings?.dismissedEducationalTips?.[RECURRING_EXPLANATION_TIP] === true;
    const introOwed = hadRecurring || readExplanation;
    const pinOwed = introOwed && routines.some(routine => templatesOf(routine).some(t => t && isRecurringPinned(routine, t.id)));
    return { introOwed, pinOwed };
}

/**
 * The stored record, or null when it was never worked out.
 * @param {Object|null|undefined} settings - state.settings
 * @returns {{introOwed: boolean, pinOwed: boolean}|null}
 */
export function readUncheckIntro(settings) {
    const record = settings ? settings[UNCHECK_INTRO_SETTING] : null;
    if (!record || typeof record !== 'object') return null;
    return { introOwed: record.introOwed === true, pinOwed: record.pinOwed === true };
}

/**
 * Inside a producer: record it if it was never worked out.
 * @param {Object} draft - the state being updated
 * @param {{introOwed: boolean, pinOwed: boolean}} value
 * @returns {void}
 */
export function ensureUncheckIntro(draft, value) {
    if (!draft) return;
    if (!draft.settings) draft.settings = {};
    if (readUncheckIntro(draft.settings) === null) draft.settings[UNCHECK_INTRO_SETTING] = { ...value };
}

/**
 * Inside a producer: mark one part as said.
 * @param {Object} draft
 * @param {'introOwed'|'pinOwed'} part
 * @returns {void}
 */
export function markUncheckIntroSaid(draft, part) {
    const current = readUncheckIntro(draft?.settings);
    if (!current) return;
    draft.settings[UNCHECK_INTRO_SETTING] = { ...current, [part]: false };
}
