/**
 * miniCycle Recurring Tasks - Panel Form Operations
 *
 * Purpose: Form data reading, writing, and utility functions
 *
 * DI PATTERN NOTE: This module uses diBase.js for its callback dependencies
 * (updateRecurringSummary, normalizeRecurringSettings) which are injected by
 * RecurringPanel after dynamic import. The exported utility functions also take
 * explicit `deps` parameters for DOM helpers — this is intentional for the same
 * reasons documented in recurringPanelSetup.js (pure, testable, no manifest overhead).
 *
 * @module recurringPanelForm
 * @version 1.1.0
 */

import { DOM_IDS, DOM_SELECTORS, DOM_CLASSES, RECUR_SPECIFIC_DATES_CHOICE } from '../core/constants.js';
import { createDIModule, optional } from '../core/diBase.js';

// ============================================================================
// DEPENDENCY INJECTION SETUP
// ============================================================================

const di = createDIModule('RecurringPanelForm', {
    updateRecurringSummary: optional(null),
    normalizeRecurringSettings: optional(null),
});

export const setFormActions = di.setDependencies;

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Get tomorrow's date
 * @returns {Date} Tomorrow's date
 */
export function getTomorrow() {
    try {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        // Local midnight, not "this time tomorrow". Every consumer wants a
        // calendar day, and carrying the current clock time is what let the
        // old valueAsDate assignment tip over into the next UTC day.
        tomorrow.setHours(0, 0, 0, 0);

        if (isNaN(tomorrow.getTime()) || tomorrow.getFullYear() > 2100) {
            throw new Error("Invalid date generated");
        }

        return tomorrow;
    } catch (error) {
        console.warn("Error generating tomorrow's date:", error);
        const fallback = new Date();
        fallback.setDate(fallback.getDate() + 1);
        return fallback;
    }
}

/**
 * Parse a native <input type="time"> value ("HH:MM", 24-hour) into the stored
 * recurring time shape { hour, minute, meridiem, military }. The scheduling core
 * (recurringMatcher / recurringCalculators / recurringPanelSummary) reads this
 * shape, so it stays stable — only the form control changed. Empty/invalid input
 * defaults to 12:00 AM (midnight).
 * @param {string} value - "HH:MM" from a native time input
 * @returns {{hour:number, minute:number, meridiem:string, military:boolean}}
 */
export function parseTimeInput(value) {
    const [h = 0, m = 0] = String(value || '').split(':').map(n => parseInt(n, 10) || 0);
    const hour24 = Math.min(23, Math.max(0, h));
    const minute = Math.min(59, Math.max(0, m));
    return {
        hour: (hour24 % 12) || 12,          // 12-hour value (0 → 12, 13 → 1)
        minute,
        meridiem: hour24 < 12 ? 'AM' : 'PM',
        military: false                      // store 12-hour so summaries read "1:00 PM"
    };
}

/**
 * Format the stored recurring time shape into a native <input type="time"> value
 * ("HH:MM", 24-hour). Handles both 12-hour (meridiem) and legacy military-stored
 * templates so existing saved recurring tasks keep loading correctly.
 * @param {{hour:number, minute:number, meridiem?:string, military?:boolean}} time
 * @returns {string} "HH:MM", or "" when no time is set
 */
export function toTimeInputValue(time) {
    if (!time) return '';
    const minute = Number.isInteger(time.minute) ? time.minute : 0;
    let hour24;
    if (time.military) {
        hour24 = time.hour;
    } else if (time.meridiem === 'PM') {
        hour24 = time.hour === 12 ? 12 : time.hour + 12;
    } else {
        hour24 = time.hour === 12 ? 0 : time.hour;   // 12 AM → 00
    }
    hour24 = Math.min(23, Math.max(0, hour24 || 0));
    return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Get selected monthly days from DOM
 * @param {Object} deps - Dependencies (querySelectorAll)
 * @returns {number[]} Array of selected day numbers
 */
export function getSelectedMonthlyDays(deps) {
    return Array.from(deps.querySelectorAll(DOM_SELECTORS.MONTHLY_DAY_BOX_SELECTED))
                .map(el => parseInt(el.dataset.day));
}

/**
 * Get selected yearly months from DOM
 * @param {Object} deps - Dependencies (querySelectorAll)
 * @returns {number[]} Array of selected month numbers
 */
export function getSelectedYearlyMonths(deps) {
    return Array.from(deps.querySelectorAll(DOM_SELECTORS.YEARLY_MONTH_BOX_SELECTED))
                .map(el => parseInt(el.dataset.month));
}

/**
 * Update recurring count visibility based on settings
 * @param {Object} deps - Dependencies (getElementById)
 * @returns {void}
 */
export function updateRecurCountVisibility(deps) {
    const isIndefinite = deps.getElementById(DOM_IDS.RECUR_INDEFINITELY)?.checked;
    const isUsingSpecificDates = deps.getElementById(DOM_IDS.RECUR_SPECIFIC_DATES)?.checked;
    const countContainer = deps.getElementById(DOM_IDS.RECUR_COUNT_CONTAINER);

    if (!countContainer) return;

    // Only show if NOT using specific dates AND NOT recurring indefinitely
    const shouldShow = !isUsingSpecificDates && !isIndefinite;
    countContainer.classList.toggle(DOM_CLASSES.HIDDEN, !shouldShow);
}

// ============================================================================
// FORM DATA READING
// ============================================================================

/**
 * The Repeat choice as a frequency. "On specific dates" is a choice in the
 * list, not a frequency (Dec 2026): a dates schedule keeps the last real one,
 * as it always has.
 * @param {Object} deps - Dependencies (getElementById)
 * @returns {string}
 */
function readFrequency(deps) {
    const frequencySelect = deps.getElementById(DOM_IDS.RECUR_FREQUENCY);
    const picked = frequencySelect?.value || "daily";
    return picked === RECUR_SPECIFIC_DATES_CHOICE
        ? (frequencySelect.dataset.lastFrequency || "daily")
        : picked;
}

/**
 * Monthly's settings from the form.
 * @param {Object} deps - Dependencies (getElementById, querySelectorAll)
 * @returns {Object}
 */
function readMonthlySettings(deps) {
    // One choice, two radios (Dec 2026): "Day(s) of the month" with
    // none picked (and not the last day) is the same date each
    // month, as an unticked box was.
    const byDays = deps.getElementById(DOM_IDS.MONTHLY_SPECIFIC_DAYS)?.checked;
    const useWeekOfMonth = !!deps.getElementById(DOM_IDS.MONTHLY_WEEK_OF_MONTH)?.checked;
    const pickedDays = byDays ? Array.from(deps.querySelectorAll(DOM_SELECTORS.MONTHLY_DAY_BOX_SELECTED)).map(el => parseInt(el.dataset.day)) : [];
    const lastDay = byDays ? (deps.getElementById(DOM_IDS.MONTHLY_LAST_DAY)?.checked || false) : false;
    const useSpecificDays = !!byDays && (pickedDays.length > 0 || lastDay);

    return {
        useSpecificDays: useSpecificDays,
        days: useSpecificDays ? pickedDays : [],
        lastDay: useSpecificDays ? lastDay : false,
        useWeekOfMonth: useWeekOfMonth,
        weekOfMonth: useWeekOfMonth ? {
            ordinal: deps.getElementById(DOM_IDS.MONTHLY_WEEK_ORDINAL)?.value || "1",
            day: deps.getElementById(DOM_IDS.MONTHLY_WEEK_DAY)?.value || "Mon"
        } : null
    };
}

/**
 * Build recurring settings from panel form
 * @param {Object} deps - Dependencies (getElementById, querySelectorAll)
 * @param {Object} state - Panel state (selectedYearlyDays)
 * @returns {Object} Recurring settings object
 */
export function buildRecurringSettingsFromPanel(deps, state) {
    try {
        const frequency = readFrequency(deps);

        // Determine duration mode
        const indefinitelyCheckbox = deps.getElementById(DOM_IDS.RECUR_INDEFINITELY);
        const indefinitely = indefinitelyCheckbox?.checked ?? true;

        let count = null;
        let untilDate = null;

        // If not indefinite, check which limited duration option is selected
        if (!indefinitely) {
            const countRadio = deps.getElementById(DOM_IDS.RECUR_COUNT_RADIO);
            const untilRadio = deps.getElementById(DOM_IDS.RECUR_UNTIL_RADIO);

            if (countRadio?.checked) {
                count = parseInt(deps.getElementById(DOM_IDS.RECUR_COUNT_INPUT)?.value) || 1;
            } else if (untilRadio?.checked) {
                untilDate = deps.getElementById(DOM_IDS.RECUR_UNTIL_DATE)?.value || null;
            }
        }

        const settings = {
            frequency,
            indefinitely,
            count,
            untilDate,
            // More options: unchecked when due while still in the list (on unless untick).
            uncheckWhenDue: deps.getElementById(DOM_IDS.RECUR_UNCHECK_WHEN_DUE)?.checked ?? true,
            useSpecificTime: false,
            time: null,
            specificDates: {
                enabled: false,
                dates: []
            },
            daily: {},
            hourly: {},
            weekly: {},
            biweekly: {},
            monthly: {},
            yearly: {}
        };

        // Specific Dates Mode
        if (deps.getElementById(DOM_IDS.RECUR_SPECIFIC_DATES)?.checked) {
            const dateInputs = deps.querySelectorAll(DOM_SELECTORS.SPECIFIC_DATE_INPUT);
            settings.specificDates.enabled = true;
            settings.specificDates.dates = Array.from(dateInputs).map(input => input.value).filter(Boolean);

            if (deps.getElementById(DOM_IDS.SPECIFIC_DATE_SPECIFIC_TIME)?.checked) {
                settings.useSpecificTime = true;
                settings.time = parseTimeInput(deps.getElementById(DOM_IDS.SPECIFIC_DATE_TIME)?.value);
            }
        } else {
            // Time block for non-specific-dates
            const timeEnabled = deps.getElementById(DOM_IDS.freqSpecificTime(frequency))?.checked;

            // Time block for non-specific-dates - EXCLUDE hourly!
            if (frequency !== "hourly" && timeEnabled) {
                settings.useSpecificTime = true;
                settings.time = parseTimeInput(deps.getElementById(DOM_IDS.freqTime(frequency))?.value);
            }

            // Hourly Specific Minute
            if (frequency === "hourly") {
                const useSpecificMinute = deps.getElementById(DOM_IDS.HOURLY_SPECIFIC_TIME)?.checked;
                const minuteEl = deps.getElementById(DOM_IDS.HOURLY_MINUTE);

                settings.hourly = {
                    useSpecificMinute: !!useSpecificMinute,
                    minute: useSpecificMinute && minuteEl ? parseInt(minuteEl.value) || 0 : 0
                };
            }

            // Weekly
            if (frequency === "weekly") {
                // The days show with Weekly (Dec 2026): "specific days" is
                // "some were picked"; none is every week from today, as before.
                const days = Array.from(deps.querySelectorAll(DOM_SELECTORS.WEEKLY_DAY_BOX_SELECTED)).map(el => el.dataset.day);
                settings[frequency] = { useSpecificDays: days.length > 0, days };
            }

            // Biweekly (separate weeks)
            if (frequency === "biweekly") {
                const week1 = Array.from(deps.querySelectorAll(DOM_SELECTORS.BIWEEKLY_WEEK1_SELECTED)).map(el => el.dataset.day);
                const week2 = Array.from(deps.querySelectorAll(DOM_SELECTORS.BIWEEKLY_WEEK2_SELECTED)).map(el => el.dataset.day);
                settings.biweekly = { useSpecificDays: week1.length + week2.length > 0, week1, week2 };
            }

            // Monthly
            if (frequency === "monthly") settings.monthly = readMonthlySettings(deps);

            // Yearly
            if (frequency === "yearly") {
                const applyAll = deps.getElementById(DOM_IDS.YEARLY_APPLY_DAYS_TO_ALL)?.checked;
                // The months show with Yearly (Dec 2026): "specific months" is
                // "some were picked".
                const useMonths = getSelectedYearlyMonths(deps).length > 0;
                const useDays = deps.getElementById(DOM_IDS.YEARLY_SPECIFIC_DAYS)?.checked;

                settings.yearly = {
                    useSpecificMonths: useMonths,
                    months: getSelectedYearlyMonths(deps),
                    useSpecificDays: useDays,
                    daysByMonth: applyAll ? { all: state.selectedYearlyDays["all"] || [] } : { ...state.selectedYearlyDays },
                    applyDaysToAll: applyAll
                };
            }
        }

        // Normalize if action available
        const resolved = di.resolve();
        if (resolved.normalizeRecurringSettings) {
            return resolved.normalizeRecurringSettings(settings);
        }
        return settings;

    } catch (error) {
        console.error('Error building settings from panel:', error);
        return { frequency: 'daily', indefinitely: true };
    }
}

// ============================================================================
// FORM DATA WRITING
// ============================================================================

// Every control the builder above reads is set here, and every one is reset
// first. Until Dec 2026 this wrote back only the frequency, the duration and
// the time, and the reset touched three fields; the builder still read the
// rest from whatever the form held. So a weekly Mon + Wed schedule opened after
// a reload and applied untouched was saved as "weekly on <today>" (the
// normaliser's default for no days), and a box ticked on one task and
// cancelled was saved onto the next (a review reproduced both on the live
// site). The round trip — open a saved schedule, apply it untouched, store the
// same schedule — is pinned in recurringPanelForm.tests.js.

const FREQUENCIES_WITH_TIME = ['daily', 'weekly', 'biweekly', 'monthly', 'yearly'];

/** Tick or untick a checkbox and run its own change handler (visibility, exclusions). */
function setChecked(el, checked) {
    if (!el || el.checked === !!checked) return;
    el.checked = !!checked;
    el.dispatchEvent(new Event('change'));
}

/** Select or clear a day/month box the way its click handler does (class + aria-checked). */
function setBoxSelected(box, selected) {
    box.classList.toggle(DOM_CLASSES.SELECTED, !!selected);
    box.setAttribute('aria-checked', selected ? 'true' : 'false');
}

/**
 * Populate the recurring form with a saved schedule: reset it, then set every
 * field the builder reads.
 * @param {Object} deps - Dependencies (getElementById, querySelector, querySelectorAll)
 * @param {Object} settings - Recurring settings to populate
 * @param {Object} state - Panel state (selectedYearlyDays)
 * @returns {void}
 */
export function populateRecurringFormWithSettings(deps, settings, state) {

    try {
        clearRecurringForm(deps, state);
        if (!settings) return;

        // Specific dates replace the whole frequency UI.
        if (settings.specificDates?.enabled) {
            populateSpecificDates(deps, settings);
        } else {
            const frequencySelect = deps.getElementById(DOM_IDS.RECUR_FREQUENCY);
            if (frequencySelect && settings.frequency) {
                frequencySelect.value = settings.frequency;
                frequencySelect.dispatchEvent(new Event('change'));
            }
            const freq = settings.frequency || 'daily';
            if (freq !== 'hourly' && settings.time && settings.useSpecificTime !== false) {
                setChecked(deps.getElementById(DOM_IDS.freqSpecificTime(freq)), true);
                const timeInput = deps.getElementById(DOM_IDS.freqTime(freq));
                if (timeInput) timeInput.value = toTimeInputValue(settings.time);
            }
            populateFrequencyOptions(deps, settings, state);
        }

        populateDuration(deps, settings);

        // Update the summary display via callback
        di.resolve().updateRecurringSummary?.();

    } catch (error) {
        console.error('Error populating form with settings:', error);
    }
}

function populateSpecificDates(deps, settings) {
    setChecked(deps.getElementById(DOM_IDS.RECUR_SPECIFIC_DATES), true);   // its handler adds the first date input
    const dates = settings.specificDates.dates || [];
    dates.forEach((date, i) => {
        if (i > 0) deps.getElementById(DOM_IDS.ADD_SPECIFIC_DATE)?.click();  // the Add button keeps the cap
        const inputs = deps.querySelectorAll(DOM_SELECTORS.SPECIFIC_DATE_INPUT);
        const input = inputs[inputs.length - 1];
        if (input && inputs.length === i + 1) input.value = date;
    });
    if (settings.useSpecificTime && settings.time) {
        setChecked(deps.getElementById(DOM_IDS.SPECIFIC_DATE_SPECIFIC_TIME), true);
        const timeInput = deps.getElementById(DOM_IDS.SPECIFIC_DATE_TIME);
        if (timeInput) timeInput.value = toTimeInputValue(settings.time);
    }
}

function populateFrequencyOptions(deps, settings, state) {
    const hourly = settings.hourly || {};
    if (hourly.useSpecificMinute) {
        setChecked(deps.getElementById(DOM_IDS.HOURLY_SPECIFIC_TIME), true);
        const minute = deps.getElementById(DOM_IDS.HOURLY_MINUTE);
        if (minute) minute.value = String(hourly.minute ?? 0);
    }

    const weeklyDays = settings.weekly?.days || [];
    if (weeklyDays.length) {
        setChecked(deps.getElementById(DOM_IDS.WEEKLY_SPECIFIC_DAYS), true);
        deps.querySelectorAll(DOM_SELECTORS.WEEKLY_DAY_BOX).forEach(box => setBoxSelected(box, weeklyDays.includes(box.dataset.day)));
    }

    const week1 = settings.biweekly?.week1 || [];
    const week2 = settings.biweekly?.week2 || [];
    if (week1.length || week2.length) {
        setChecked(deps.getElementById(DOM_IDS.BIWEEKLY_SPECIFIC_DAYS), true);
        deps.querySelectorAll(DOM_SELECTORS.BIWEEKLY_DAY_BOX).forEach(box => {
            const days = box.dataset.week === '2' ? week2 : week1;
            setBoxSelected(box, days.includes(box.dataset.day));
        });
    }

    const monthly = settings.monthly || {};
    if (monthly.useWeekOfMonth) {
        setChecked(deps.getElementById(DOM_IDS.MONTHLY_WEEK_OF_MONTH), true);
        const ordinal = deps.getElementById(DOM_IDS.MONTHLY_WEEK_ORDINAL);
        const day = deps.getElementById(DOM_IDS.MONTHLY_WEEK_DAY);
        if (ordinal && monthly.weekOfMonth?.ordinal) ordinal.value = String(monthly.weekOfMonth.ordinal);
        if (day && monthly.weekOfMonth?.day) day.value = monthly.weekOfMonth.day;
    } else {
        // "Day(s) of the month" is the default choice; with none picked it is
        // the same date each month.
        setChecked(deps.getElementById(DOM_IDS.MONTHLY_SPECIFIC_DAYS), true);
    }
    if (!monthly.useWeekOfMonth && monthly.useSpecificDays) {
        const days = (monthly.days || []).map(Number);
        deps.querySelectorAll(DOM_SELECTORS.MONTHLY_DAY_BOX).forEach(box => setBoxSelected(box, days.includes(parseInt(box.dataset.day, 10))));
        const lastDay = deps.getElementById(DOM_IDS.MONTHLY_LAST_DAY);
        if (lastDay) lastDay.checked = !!monthly.lastDay;
    }

    populateYearly(deps, settings.yearly || {}, state);
}

function populateYearly(deps, yearly, state) {
    const months = (yearly.months || []).map(Number);
    if (!months.length) return;
    // The day lists live in panel state, not in the boxes: set them before the
    // months are pressed, since each press redraws the day grid from state.
    const byMonth = yearly.daysByMonth || {};
    const applyAll = yearly.applyDaysToAll !== false && Array.isArray(byMonth.all);
    state.selectedYearlyDays = {};
    if (applyAll) {
        state.selectedYearlyDays.all = [...byMonth.all];
        months.forEach(m => { state.selectedYearlyDays[m] = [...byMonth.all]; });
    } else {
        Object.keys(byMonth).forEach(k => { if (Array.isArray(byMonth[k])) state.selectedYearlyDays[k] = [...byMonth[k]]; });
    }
    setChecked(deps.getElementById(DOM_IDS.YEARLY_SPECIFIC_MONTHS), true);
    // Press each month as a user does: the click handler rebuilds the month
    // dropdown, the day grid and the labels that depend on the selection.
    deps.querySelectorAll(DOM_SELECTORS.YEARLY_MONTH_BOX).forEach(box => {
        if (months.includes(parseInt(box.dataset.month, 10))) box.click();
    });
    if (yearly.useSpecificDays) setChecked(deps.getElementById(DOM_IDS.YEARLY_SPECIFIC_DAYS), true);
    setChecked(deps.getElementById(DOM_IDS.YEARLY_APPLY_DAYS_TO_ALL), applyAll);
}

function populateDuration(deps, settings) {
    // Missing (every template from before Dec 2026) reads as on.
    setChecked(deps.getElementById(DOM_IDS.RECUR_UNCHECK_WHEN_DUE), settings.uncheckWhenDue !== false);
    setChecked(deps.getElementById(DOM_IDS.RECUR_INDEFINITELY), settings.indefinitely !== false);
    if (settings.indefinitely !== false) return;
    if (settings.count) {
        setChecked(deps.getElementById(DOM_IDS.RECUR_COUNT_RADIO), true);
        const countInput = deps.getElementById(DOM_IDS.RECUR_COUNT_INPUT);
        if (countInput) countInput.value = settings.count;
    } else if (settings.untilDate) {
        setChecked(deps.getElementById(DOM_IDS.RECUR_UNTIL_RADIO), true);
        const untilDateInput = deps.getElementById(DOM_IDS.RECUR_UNTIL_DATE);
        if (untilDateInput) untilDateInput.value = settings.untilDate;
    }
}

/**
 * Whether a schedule uses an option the form keeps under More options: a
 * limited duration, or Uncheck when due turned off. (Chosen days, months and
 * patterns show with their frequency since Dec 2026, so they no longer open it.)
 * @param {Object|null} settings
 * @returns {boolean}
 */
export function scheduleUsesAdvancedOptions(settings) {
    if (!settings) return false;
    if (settings.specificDates?.enabled) return settings.uncheckWhenDue === false;
    return settings.indefinitely === false || settings.uncheckWhenDue === false;
}

/**
 * Clear/reset the recurring form: every control the builder reads goes back
 * to how the panel first draws it.
 * @param {Object} deps - Dependencies (getElementById, querySelectorAll)
 * @param {Object} [state] - Panel state (selectedYearlyDays)
 * @returns {void}
 */
export function clearRecurringForm(deps, state) {

    try {
        // Specific dates first: unticking restores the frequency UI.
        setChecked(deps.getElementById(DOM_IDS.RECUR_SPECIFIC_DATES), false);
        const dateList = deps.getElementById(DOM_IDS.SPECIFIC_DATE_LIST);
        if (dateList) dateList.innerHTML = '';
        setChecked(deps.getElementById(DOM_IDS.SPECIFIC_DATE_SPECIFIC_TIME), false);
        const specificTime = deps.getElementById(DOM_IDS.SPECIFIC_DATE_TIME);
        if (specificTime) specificTime.value = '';

        // Reset frequency to default
        const frequencySelect = deps.getElementById(DOM_IDS.RECUR_FREQUENCY);
        if (frequencySelect) {
            frequencySelect.value = 'daily';
            frequencySelect.dispatchEvent(new Event('change'));
        }

        // Time of day, per frequency
        FREQUENCIES_WITH_TIME.forEach(freq => {
            setChecked(deps.getElementById(DOM_IDS.freqSpecificTime(freq)), false);
            const timeInput = deps.getElementById(DOM_IDS.freqTime(freq));
            if (timeInput) timeInput.value = '';
        });

        // Hourly minute
        setChecked(deps.getElementById(DOM_IDS.HOURLY_SPECIFIC_TIME), false);
        const minute = deps.getElementById(DOM_IDS.HOURLY_MINUTE);
        if (minute) minute.value = '';

        // Weekly / biweekly / monthly days
        [DOM_IDS.WEEKLY_SPECIFIC_DAYS, DOM_IDS.BIWEEKLY_SPECIFIC_DAYS]
            .forEach(id => setChecked(deps.getElementById(id), false));
        // Monthly's choice back to its default, "Day(s) of the month".
        setChecked(deps.getElementById(DOM_IDS.MONTHLY_SPECIFIC_DAYS), true);
        setChecked(deps.getElementById(DOM_IDS.MONTHLY_WEEK_OF_MONTH), false);
        [DOM_SELECTORS.WEEKLY_DAY_BOX, DOM_SELECTORS.BIWEEKLY_DAY_BOX, DOM_SELECTORS.MONTHLY_DAY_BOX]
            .forEach(sel => deps.querySelectorAll(sel).forEach(box => setBoxSelected(box, false)));
        const lastDay = deps.getElementById(DOM_IDS.MONTHLY_LAST_DAY);
        if (lastDay) lastDay.checked = false;
        const ordinal = deps.getElementById(DOM_IDS.MONTHLY_WEEK_ORDINAL);
        if (ordinal) ordinal.selectedIndex = 0;
        const weekDay = deps.getElementById(DOM_IDS.MONTHLY_WEEK_DAY);
        if (weekDay) weekDay.selectedIndex = 0;

        // Yearly: unpress the months (their handler rebuilds the dropdown and
        // labels), then drop the day lists and redraw the grid.
        setChecked(deps.getElementById(DOM_IDS.YEARLY_APPLY_DAYS_TO_ALL), false);
        setChecked(deps.getElementById(DOM_IDS.YEARLY_SPECIFIC_DAYS), false);
        deps.querySelectorAll(DOM_SELECTORS.YEARLY_MONTH_BOX_SELECTED).forEach(box => box.click());
        setChecked(deps.getElementById(DOM_IDS.YEARLY_SPECIFIC_MONTHS), false);
        if (state) state.selectedYearlyDays = {};
        deps.querySelectorAll(DOM_SELECTORS.YEARLY_DAY_BOX).forEach(box => setBoxSelected(box, false));

        // Duration, as the template draws it: indefinite, with "a number of
        // times" chosen and set to 1 for when that is unticked. Unchecked when
        // due, as the template draws it too.
        setChecked(deps.getElementById(DOM_IDS.RECUR_UNCHECK_WHEN_DUE), true);
        setChecked(deps.getElementById(DOM_IDS.RECUR_INDEFINITELY), true);
        setChecked(deps.getElementById(DOM_IDS.RECUR_COUNT_RADIO), true);
        const countInput = deps.getElementById(DOM_IDS.RECUR_COUNT_INPUT);
        if (countInput) countInput.value = '1';
        const untilDate = deps.getElementById(DOM_IDS.RECUR_UNTIL_DATE);
        if (untilDate) untilDate.value = '';

    } catch (error) {
        console.error('Error clearing form:', error);
    }
}

