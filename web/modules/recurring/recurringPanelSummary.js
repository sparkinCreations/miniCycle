/**
 * miniCycle Recurring Tasks - Panel Summary Generation
 *
 * Purpose: Generate human-readable summary text from recurring settings
 *
 * DI PATTERN NOTE: This module exports a pure function with no dependencies
 * beyond getLabel() (a static import). It needs no DI wiring — it takes a
 * settings object as input and returns a string. Called by RecurringPanel.
 *
 * @module recurringPanelSummary
 * @version 1.1.0
 */

import { getLabel } from '../labels/labelResolver.js';
import { getDaysBetween, parseDateAsLocal, convert12To24 } from './recurringDateUtils.js';
import { formatClockTime } from '../utils/timeFormat.js';

// ============================================================================
// SUMMARY TEXT GENERATION
// ============================================================================

/**
 * Which week of a biweekly pattern today falls in: 1 or 2. Week 1 starts on
 * the task's start date (`biweekly.referenceDate`) and the two alternate in
 * seven-day blocks, the same count the scheduler uses. Settings not yet saved
 * have no start date; saving gives them today, so today is Week 1.
 * @param {string|null|undefined} referenceDate
 * @param {Date} [now]
 * @returns {1|2}
 */
export function currentBiweeklyWeek(referenceDate, now = new Date()) {
    const start = referenceDate ? new Date(referenceDate) : null;
    if (!start || Number.isNaN(start.getTime())) return 1;
    const weeks = Math.floor(getDaysBetween(start, now) / 7);
    return ((weeks % 2) + 2) % 2 === 0 ? 1 : 2;
}

/**
 * Build recurring summary text from settings
 * Standalone function for use outside the class
 * @param {Object} settings - Recurring settings
 * @returns {string} Summary text
 */
export function buildRecurringSummaryFromSettings(settings = {}) {
    // Normalize settings to ensure useSpecificDays is properly set
    // This handles cases where settings are passed without normalization
    if (settings.monthly && !('useSpecificDays' in settings.monthly) && settings.monthly.days?.length > 0) {
        settings.monthly.useSpecificDays = true;
    }

    const freq = settings.frequency || "daily";
    const indefinitely = settings.indefinitely ?? true;
    const count = settings.count;

    // Uses the shared parseDateAsLocal from recurringDateUtils (imported above).
    // A near-identical private copy lived here until Aug 2026 — the same parser
    // in two places is exactly the drift REVIEW_PATTERNS §4 warns about.

    // === SPECIFIC DATES OVERRIDE ===
    if (settings.specificDates?.enabled && settings.specificDates.dates?.length) {
        const formattedDates = settings.specificDates.dates.map(dateStr => {
            const date = parseDateAsLocal(dateStr);
            if (!date) return dateStr; // fallback to raw string if parse fails
            return date.toLocaleDateString(undefined, {
                year: "numeric",
                month: "short",
                day: "numeric",
                weekday: "short"
            });
        });

        let summary = getLabel('recurring.summarySpecificDates', { vars: { dates: formattedDates.join(", ") } });

        // Optionally show time for specific dates
        if (settings.time) {
            const formattedTime = formatTime(settings.time);
            summary += ` ${getLabel('recurring.summaryAtTime', { vars: { time: formattedTime } })}`;
        }

        return summary;
    }

    // === Normal Recurrence Fallback ===
    let summaryText = getLabel('recurring.summaryRepeats', { vars: { freq } });

    // Duration: indefinitely, count, or until date
    if (!indefinitely && count) {
        const timeWord = getLabel('recurring.summaryTimeCount', { count });
        summaryText += ` ${getLabel('recurring.summaryForCount', { vars: { count, timeWord } })}`;
    } else if (!indefinitely && settings.untilDate) {
        // Format date nicely for display
        const dateObj = new Date(settings.untilDate + 'T00:00:00');
        const formattedDate = dateObj.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
        summaryText += ` ${getLabel('recurring.summaryUntil', { vars: { date: formattedDate } })}`;
    } else {
        summaryText += ` ${getLabel('recurring.summaryIndefinitely')}`;
    }

    // === TIME HANDLING ===
    if (settings.time && (settings.useSpecificTime ?? true)) {
        const formattedTime = formatTime(settings.time);
        summaryText += ` ${getLabel('recurring.summaryAtTime', { vars: { time: formattedTime } })}`;
    }

    // === HOURLY ===
    if (freq === "hourly" && settings.hourly?.useSpecificMinute) {
        const minute = settings.hourly.minute.toString().padStart(2, "0");
        summaryText += ` ${getLabel('recurring.summaryAtMinute', { vars: { minute } })}`;
    }

    // === WEEKLY ===
    if (freq === "weekly" && settings.weekly?.days?.length) {
        summaryText += ` ${getLabel('recurring.summaryOnDays', { vars: { days: settings.weekly.days.join(", ") } })}`;
    }

    // === BIWEEKLY (two-week pattern) ===
    if (freq === "biweekly") {
        const week1Days = settings.biweekly?.week1 || [];
        const week2Days = settings.biweekly?.week2 || [];

        if (week1Days.length || week2Days.length) {
            // Say which of the two weeks this is — nothing else tells the user,
            // and "Week 1" is counted from the day the task was set up.
            const thisWeek = currentBiweeklyWeek(settings.biweekly?.referenceDate);
            const weekPart = (week, days) => {
                if (!days.length && week !== thisWeek) return null;
                const list = days.length ? days.join(", ") : getLabel('recurring.summaryNoDays');
                return getLabel(week === thisWeek ? 'recurring.summaryWeekThis' : 'recurring.summaryWeekN', { vars: { week, days: list } });
            };
            const parts = [weekPart(1, week1Days), weekPart(2, week2Days)].filter(Boolean);
            summaryText += ` ${getLabel('recurring.summaryOnDays', { vars: { days: parts.join(" | ") } })}`;
        }
    }

    // === MONTHLY ===
    if (freq === "monthly") {
        const monthly = settings.monthly || {};

        // Week-of-month pattern (e.g., "2nd Tuesday", "Last Friday")
        if (monthly.useWeekOfMonth && monthly.weekOfMonth) {
            const ordinalMap = {
                "1": getLabel('recurring.ordinal1st'),
                "2": getLabel('recurring.ordinal2nd'),
                "3": getLabel('recurring.ordinal3rd'),
                "4": getLabel('recurring.ordinal4th'),
                "last": getLabel('recurring.ordinalLast')
            };
            const dayMap = {
                "Sun": getLabel('recurring.daySunday'),
                "Mon": getLabel('recurring.dayMonday'),
                "Tue": getLabel('recurring.dayTuesday'),
                "Wed": getLabel('recurring.dayWednesday'),
                "Thu": getLabel('recurring.dayThursday'),
                "Fri": getLabel('recurring.dayFriday'),
                "Sat": getLabel('recurring.daySaturday')
            };
            const ordinal = ordinalMap[monthly.weekOfMonth.ordinal] || monthly.weekOfMonth.ordinal;
            const day = dayMap[monthly.weekOfMonth.day] || monthly.weekOfMonth.day;
            summaryText += ` ${getLabel('recurring.summaryOnOrdinalDay', { vars: { ordinal, day } })}`;
        }
        // Specific days pattern
        else if (monthly.useSpecificDays && (monthly.days?.length || monthly.lastDay)) {
            const parts = [];

            if (monthly.days?.length) {
                const dayLabel = getLabel('recurring.summaryDayCount', { count: monthly.days.length });
                parts.push(`${dayLabel} ${monthly.days.join(", ")}`);
            }

            if (monthly.lastDay) {
                parts.push(getLabel('recurring.summaryLastDay'));
            }

            if (parts.length > 0) {
                summaryText += ` ${getLabel('recurring.summaryOnDays', { vars: { days: parts.join(` ${getLabel('recurring.summaryAnd')} `) } })}`;
            }
        }
    }

    // === YEARLY ===
    if (freq === "yearly") {
        const months = settings.yearly?.months || [];
        const daysByMonth = settings.yearly?.daysByMonth || {};

        if (months.length) {
            const useSpecificDays = settings.yearly?.useSpecificDays;
            const applyToAll = settings.yearly?.applyDaysToAll;
            const hasSharedDays = useSpecificDays && applyToAll && daysByMonth.all?.length;

            if (hasSharedDays) {
                // Same days for all months: "in Mar, Apr on days 12, 13"
                const monthNames = months.map(m =>
                    new Date(0, m - 1).toLocaleString("default", { month: "short" })
                );
                const dayLabel = getLabel('recurring.summaryDayCount', { count: daysByMonth.all.length });
                summaryText += ` ${getLabel('recurring.summaryInMonths', { vars: { months: monthNames.join(", ") } })}`;
                summaryText += ` ${getLabel('recurring.summaryOnDayNumbers', { vars: { dayLabel, days: daysByMonth.all.join(", ") } })}`;
            } else if (useSpecificDays && !applyToAll) {
                // Per-month days: "in Apr 12, 13, Mar"
                const parts = months.map(m => {
                    const name = new Date(0, m - 1).toLocaleString("default", { month: "short" });
                    const days = daysByMonth[m] || [];
                    return days.length > 0 ? `${name} ${days.join(", ")}` : name;
                });
                summaryText += ` ${getLabel('recurring.summaryInMonths', { vars: { months: parts.join(", ") } })}`;
            } else {
                // No specific days: "in Mar, Apr"
                const monthNames = months.map(m =>
                    new Date(0, m - 1).toLocaleString("default", { month: "short" })
                );
                summaryText += ` ${getLabel('recurring.summaryInMonths', { vars: { months: monthNames.join(", ") } })}`;
            }
        }
    }

    return summaryText;
}

/**
 * Format a stored recurring time for the summary, on the Time Format
 * setting's clock (utils/timeFormat.js). Until Dec 2026 it wrote the stored
 * shape as is, so it always said AM/PM (every time is stored 12-hour since
 * v2.278) even where the rest of the app showed 24-hour.
 * @param {Object} time - Time object with hour, minute, meridiem, military
 * @returns {string} Formatted time string
 */
function formatTime(time) {
    const { hour, minute, meridiem, military } = time;
    return formatClockTime(military ? hour : convert12To24(hour, meridiem), minute);
}
