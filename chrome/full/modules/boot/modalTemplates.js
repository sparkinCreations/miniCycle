/**
 * Modal Templates
 * HTML for large dialog modals, extracted from miniCycle.html for maintainability.
 * Injected into the DOM at boot by orchestrator.js before Phase 3 (UI initialization).
 *
 * @module boot/modalTemplates
 */

import { getLabel } from '../labels/labelResolver.js';
import { getIcon } from '../utils/icons.js';
import { DOM_IDS, DOM_CLASSES, ROUTINE_OPEN_VIEW, SETTINGS_SECTIONS, TIME_FORMAT, RECUR_SPECIFIC_DATES_CHOICE } from '../core/constants.js';

/** @type {string} HTML template for the recurring tasks panel modal */
export const RECURRING_PANEL_HTML = `<!-- Recurring Panel Modal w/ Overlay -->
<dialog id="recurring-panel-overlay" class="modal-overlay" aria-labelledby="recurring-panel-title" aria-modal="true">
  <div id="recurring-panel" class="modal-panel has-corner-logo">
    <h2 id="recurring-panel-title"><span class="icon" aria-hidden="true">${getIcon('repeat')}</span> <span data-label-key="recurring.title">${getLabel('recurring.title')}</span></h2>
    <div class="recurring-panel-body">
    <div class="recurring-panel-left">
    <div id="recurring-toggle-actions" class="hidden">
      <button id="toggle-check-all" class="btn btn-secondary btn-sm btn-compact">${getLabel('recurring.checkAll')}</button>
    </div>
    <div class="recurring-scroll-area">
      <p class="recurring-panel-hint" data-label-key="recurring.panelHint">${getLabel('recurring.panelHint')}</p>
      <div id="recurring-search-row" class="recurring-search-row hidden">
        <input type="search" id="recurring-search-input" class="recurring-search-input"
               name="recurring-search-input" autocomplete="off"
               placeholder="${getLabel('recurring.searchPlaceholder')}"
               aria-label="${getLabel('recurring.searchAriaLabel')}"
               data-label-placeholder-key="recurring.searchPlaceholder"
               data-label-aria-key="recurring.searchAriaLabel"
               aria-controls="recurring-task-list">
      </div>
      <ul id="recurring-task-list" role="listbox" aria-label="${getLabel('recurring.ariaTaskList')}" data-label-aria-key="recurring.ariaTaskList"></ul>
      <div id="recurring-no-matches" class="recurring-no-matches hidden" role="status"></div>
      <!-- Result count for screen readers. Lives INSIDE the dialog on purpose:
           showModal() marks everything outside inert, so the body-level
           #live-region cannot be read while this panel is open (see announce.js). -->
      <div id="recurring-search-status" class="visually-hidden" role="status" aria-live="polite"></div>
      <div id="recurring-empty-state" class="recurring-empty-state hidden">
        <p data-label-key="recurring.emptyState">${getLabel('recurring.emptyState')}</p>
      </div>
    </div>
    <div id="recurring-summary-preview" class="hidden">
      <div class="summary-box">
        <p id="recurring-preview-text"></p>
        <button id="change-recurring-settings" class="btn btn-secondary change-recurring-btn">${getLabel('recurring.changeSettings')}</button>
      </div>
    </div>
    </div>
    <div class="recurring-panel-right">
    <h3 class="recurring-settings-title hidden">${getLabel('recurring.settingsTitle')}</h3>
    <div id="recurring-settings-panel" class="hidden" aria-live="polite">
      <!-- Specific dates is the last choice in Repeat (Dec 2026, the owner's
           redesign). This checkbox stays as its record — the builder, the
           loader and its handler read it — and is set by the Repeat choice;
           it is never shown. -->
      <label for="recur-specific-dates" hidden>
        <input type="checkbox" id="recur-specific-dates" name="recur-specific-dates" aria-describedby="specific-dates-desc">
        ${getLabel('recurring.specificDates')}
      </label>
      <div id="specific-dates-desc" class="visually-hidden" data-label-key="recurring.specificDatesDesc">
        ${getLabel('recurring.specificDatesDesc')}
      </div>
      
      <div id="recur-frequency-container">
        <label for="recur-frequency-btn">${getLabel('recurring.repeat')}</label>
        <!-- Source of truth, hidden; the visible control is the menu button
             below (modules/routine/modePicker.js), the same dropdown as the
             mode selector and the routine filter. -->
        <select id="recur-frequency" class="mode-selector-native" aria-hidden="true" tabindex="-1">
          <option value="hourly">${getLabel('freq.hourly')}</option>
          <option value="daily" selected>${getLabel('freq.daily')}</option>
          <option value="weekly">${getLabel('freq.weekly')}</option>
          <option value="biweekly">${getLabel('freq.biweekly')}</option>
          <option value="monthly">${getLabel('freq.monthly')}</option>
          <option value="yearly">${getLabel('freq.yearly')}</option>
          <option value="${RECUR_SPECIFIC_DATES_CHOICE}">${getLabel('freq.specificDates')}</option>
        </select>
        <div class="mode-picker mode-picker--start">
          <button type="button" id="recur-frequency-btn" class="recur-frequency-btn mode-picker-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="recur-frequency-menu">${getLabel('freq.daily')}</button>
          <div id="recur-frequency-menu" class="quick-actions-menu mode-picker-menu" role="menu" aria-label="${getLabel('freq.frequency')}" hidden></div>
        </div>
      </div>
      <!-- Time Picker Section — surfaced outside advanced options for discoverability -->
      <div id="specific-dates-panel" class="hidden">
        <div id="specific-date-list">
          <!-- First date picker inserted by JS -->
        </div>
        <button id="add-specific-date" type="button" class="btn btn-secondary btn-sm recur-add-date-btn"><span class="plus-icon" aria-hidden="true">+</span> ${getLabel('recurring.addAnotherDate')}</button>
      </div>
      
      <div id="specific-date-time-options" class="hidden">
        <label>
          <input type="checkbox" id="specific-date-specific-time" name="specific-date-specific-time">
          ${getLabel('recurring.specificTime')}
        </label>
      
        <div id="specific-date-time-container" class="hidden">
          <div class="time-picker-wrapper">
            <label for="specific-date-time" class="visually-hidden">${getLabel('recurring.ariaTimeOfDay')}</label>
            <input type="time" id="specific-date-time" name="specific-date-time" class="recurring-time-input">
          </div>
        </div>
      </div>
      <!-- Dynamic Frequency Options (advanced — days, months, patterns only; time moved above) -->
      <div id="frequency-dynamic-options">

        <!-- Hourly options (empty — minute picker moved to time-picker-section) -->
        <div id="hourly-options" class="frequency-options hidden">
        </div>

        <!-- Daily options (empty — time picker moved to time-picker-section) -->
        <div id="daily-options" class="frequency-options">
        </div>

        <!-- Weekly options (days only — time moved) -->
        <div id="weekly-options" class="frequency-options hidden">
          <label hidden><input type="checkbox" id="weekly-specific-days" name="weekly-specific-days"> ${getLabel('recurring.chooseSpecificDaysOfWeek')}</label>
          <div id="weekly-day-container">
            <p class="section-label">${getLabel('recurring.selectDays')}</p>
            <div class="weekly-days" role="group" aria-label="${getLabel('recurring.ariaSelectDays')}">
              <div class="weekly-day-box" data-day="Sun" role="checkbox" tabindex="0" aria-checked="false">${getLabel('recurring.daySun')}</div>
              <div class="weekly-day-box" data-day="Mon" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayMon')}</div>
              <div class="weekly-day-box" data-day="Tue" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayTue')}</div>
              <div class="weekly-day-box" data-day="Wed" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayWed')}</div>
              <div class="weekly-day-box" data-day="Thu" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayThu')}</div>
              <div class="weekly-day-box" data-day="Fri" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayFri')}</div>
              <div class="weekly-day-box" data-day="Sat" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.daySat')}</div>
            </div>
          </div>
          <p class="recur-picker-hint">${getLabel('recurring.hintNoWeekday')}</p>
        </div>

        <!-- Biweekly options (days only — time moved) -->
        <div id="biweekly-options" class="frequency-options hidden">
          <label hidden><input type="checkbox" id="biweekly-specific-days" name="biweekly-specific-days"> ${getLabel('recurring.chooseSpecificDaysOfWeek')}</label>
          <div id="biweekly-day-container">
            <p class="section-label">${getLabel('recurring.week1')}</p>
            <div class="biweekly-days" role="group" aria-label="${getLabel('recurring.ariaWeek1Days')}">
              <div class="biweekly-day-box" data-day="Sun" data-week="1" role="checkbox" tabindex="0" aria-checked="false">${getLabel('recurring.daySun')}</div>
              <div class="biweekly-day-box" data-day="Mon" data-week="1" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayMon')}</div>
              <div class="biweekly-day-box" data-day="Tue" data-week="1" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayTue')}</div>
              <div class="biweekly-day-box" data-day="Wed" data-week="1" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayWed')}</div>
              <div class="biweekly-day-box" data-day="Thu" data-week="1" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayThu')}</div>
              <div class="biweekly-day-box" data-day="Fri" data-week="1" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayFri')}</div>
              <div class="biweekly-day-box" data-day="Sat" data-week="1" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.daySat')}</div>
            </div>
            <p class="section-label" style="margin-top: 16px;">${getLabel('recurring.week2')}</p>
            <div class="biweekly-days" role="group" aria-label="${getLabel('recurring.ariaWeek2Days')}">
              <div class="biweekly-day-box" data-day="Sun" data-week="2" role="checkbox" tabindex="0" aria-checked="false">${getLabel('recurring.daySun')}</div>
              <div class="biweekly-day-box" data-day="Mon" data-week="2" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayMon')}</div>
              <div class="biweekly-day-box" data-day="Tue" data-week="2" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayTue')}</div>
              <div class="biweekly-day-box" data-day="Wed" data-week="2" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayWed')}</div>
              <div class="biweekly-day-box" data-day="Thu" data-week="2" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayThu')}</div>
              <div class="biweekly-day-box" data-day="Fri" data-week="2" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.dayFri')}</div>
              <div class="biweekly-day-box" data-day="Sat" data-week="2" role="checkbox" tabindex="-1" aria-checked="false">${getLabel('recurring.daySat')}</div>
            </div>
          </div>
          <p class="recur-picker-hint">${getLabel('recurring.hintNoWeekdayBiweekly')}</p>
        </div>

        <!-- Monthly options (days/patterns only — time moved) -->
        <div id="monthly-options" class="frequency-options hidden">
          <div class="recur-choice" role="radiogroup" aria-labelledby="monthly-repeat-on">
            <p id="monthly-repeat-on" class="section-label">${getLabel('recurring.monthlyRepeatOn')}</p>
            <label><input type="radio" id="monthly-specific-days" name="monthly-mode" checked> ${getLabel('recurring.monthlyOnDays')}</label>
            <label><input type="radio" id="monthly-week-of-month" name="monthly-mode"> ${getLabel('recurring.monthlyOnPattern')}</label>
          </div>
          <div id="monthly-day-container">
            <p class="section-label">${getLabel('recurring.selectDays1to31')}</p>
            <div class="monthly-days" role="group" aria-label="${getLabel('recurring.ariaSelectDaysOfMonth')}">
              <!-- Dynamically filled with JS (1 to 31) -->
            </div>
            <label style="margin-top: 10px;">
              <input type="checkbox" id="monthly-last-day" name="monthly-last-day"> ${getLabel('recurring.lastDayOfMonth')}
            </label>
          </div>
          <p class="recur-picker-hint">${getLabel('recurring.hintNoMonthDay')}</p>

          <div id="monthly-week-container" class="hidden">
            <p class="section-label">${getLabel('recurring.selectPattern')}</p>
            <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px;">
              <select id="monthly-week-ordinal" style="flex: 1; min-width: 100px;">
                <option value="1">${getLabel('recurring.ordinal1st')}</option>
                <option value="2">${getLabel('recurring.ordinal2nd')}</option>
                <option value="3">${getLabel('recurring.ordinal3rd')}</option>
                <option value="4">${getLabel('recurring.ordinal4th')}</option>
                <option value="last">${getLabel('recurring.ordinalLast')}</option>
              </select>
              <select id="monthly-week-day" style="flex: 1; min-width: 100px;">
                <option value="Sun">${getLabel('recurring.daySunday')}</option>
                <option value="Mon">${getLabel('recurring.dayMonday')}</option>
                <option value="Tue">${getLabel('recurring.dayTuesday')}</option>
                <option value="Wed">${getLabel('recurring.dayWednesday')}</option>
                <option value="Thu">${getLabel('recurring.dayThursday')}</option>
                <option value="Fri">${getLabel('recurring.dayFriday')}</option>
                <option value="Sat">${getLabel('recurring.daySaturday')}</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- Yearly options (months/days only — time moved) -->
      <div id="yearly-options" class="frequency-options hidden" aria-labelledby="yearly-options-heading">
        <h4 id="yearly-options-heading" class="visually-hidden">${getLabel('recurring.ariaYearlyOptions')}</h4>

        <label hidden>
          <input type="checkbox" id="yearly-specific-months" name="yearly-specific-months" aria-describedby="yearly-month-container">
          ${getLabel('recurring.chooseSpecificMonths')}
        </label>

        <div id="yearly-month-container" aria-live="polite">
          <p class="section-label">${getLabel('recurring.selectMonths')}</p>
          <div class="yearly-months" aria-label="${getLabel('recurring.ariaYearlyMonthOptions')}" role="group">
            <!-- These will be dynamically generated -->
          </div>
        </div>
          <p class="recur-picker-hint">${getLabel('recurring.hintNoMonth')}</p>

        <label id="yearly-specific-days-label" class="hidden">
          <input type="checkbox" id="yearly-specific-days" name="yearly-specific-days" aria-describedby="yearly-day-container">
          ${getLabel('recurring.chooseSpecificDaysOfMonth')}
        </label>

        <label id="yearly-apply-all-label" class="apply-all-label hidden">
          <input type="checkbox" id="yearly-apply-days-to-all" name="yearly-apply-days-to-all" aria-describedby="yearly-apply-description">
          ${getLabel('recurring.applyDaysToAllMonths')}
        </label>
        <p id="yearly-apply-description" class="visually-hidden">${getLabel('recurring.applyDaysToAllMonthsDesc')}</p>

        <div id="yearly-day-container" class="hidden" aria-live="polite">
          <p class="section-label">${getLabel('recurring.selectMonthForDays')}</p>

          <select id="yearly-month-select" aria-label="${getLabel('recurring.ariaMonthForDays')}">
            <option value="1">${getLabel('recurring.monthJanuary')}</option>
            <option value="2">${getLabel('recurring.monthFebruary')}</option>
            <option value="3">${getLabel('recurring.monthMarch')}</option>
            <option value="4">${getLabel('recurring.monthApril')}</option>
            <option value="5">${getLabel('recurring.monthMay')}</option>
            <option value="6">${getLabel('recurring.monthJune')}</option>
            <option value="7">${getLabel('recurring.monthJuly')}</option>
            <option value="8">${getLabel('recurring.monthAugust')}</option>
            <option value="9">${getLabel('recurring.monthSeptember')}</option>
            <option value="10">${getLabel('recurring.monthOctober')}</option>
            <option value="11">${getLabel('recurring.monthNovember')}</option>
            <option value="12">${getLabel('recurring.monthDecember')}</option>
          </select>

          <p id="yearly-days-for-month-label" class="section-label"></p>

          <div class="yearly-days" aria-label="${getLabel('recurring.ariaSpecificDaysOfMonth')}" role="group">
            <!-- Dynamically filled -->
          </div>
        </div>
      </div>

      <div id="time-picker-section">
        <!-- Daily time (default visible since daily is default frequency) -->
        <div id="daily-time-section" class="frequency-time-section">
          <label><input type="checkbox" id="daily-specific-time" name="daily-specific-time"> ${getLabel('recurring.specificTimeOfDay')}</label>
          <div id="daily-time-container" class="hidden">
            <div class="time-picker-wrapper">
              <label for="daily-time" class="visually-hidden">${getLabel('recurring.ariaTimeOfDay')}</label>
              <input type="time" id="daily-time" name="daily-time" class="recurring-time-input">
            </div>
          </div>
        </div>

        <!-- Hourly time -->
        <div id="hourly-time-section" class="frequency-time-section hidden">
          <label><input type="checkbox" id="hourly-specific-time" name="hourly-specific-time"> ${getLabel('recurring.specificMinute')}</label>
          <div id="hourly-minute-container" class="hidden">
            <div class="time-picker-stack">
              <div class="time-picker-wrapper">
                <div class="time-picker-group">
                  <label for="hourly-minute" class="visually-hidden">${getLabel('recurring.ariaMinute')}</label>
                  <input type="number" id="hourly-minute" name="hourly-minute" placeholder="${getLabel('recurring.placeholderMinute')}">
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Weekly time -->
        <div id="weekly-time-section" class="frequency-time-section hidden">
          <label><input type="checkbox" id="weekly-specific-time" name="weekly-specific-time"> ${getLabel('recurring.specificTime')}</label>
          <div id="weekly-time-container" class="hidden">
            <div class="time-picker-wrapper">
              <label for="weekly-time" class="visually-hidden">${getLabel('recurring.ariaTimeOfDay')}</label>
              <input type="time" id="weekly-time" name="weekly-time" class="recurring-time-input">
            </div>
          </div>
        </div>

        <!-- Biweekly time -->
        <div id="biweekly-time-section" class="frequency-time-section hidden">
          <label><input type="checkbox" id="biweekly-specific-time" name="biweekly-specific-time"> ${getLabel('recurring.specificTime')}</label>
          <div id="biweekly-time-container" class="hidden">
            <div class="time-picker-wrapper">
              <label for="biweekly-time" class="visually-hidden">${getLabel('recurring.ariaTimeOfDay')}</label>
              <input type="time" id="biweekly-time" name="biweekly-time" class="recurring-time-input">
            </div>
          </div>
        </div>

        <!-- Monthly time -->
        <div id="monthly-time-section" class="frequency-time-section hidden">
          <label><input type="checkbox" id="monthly-specific-time" name="monthly-specific-time"> ${getLabel('recurring.specificTime')}</label>
          <div id="monthly-time-container" class="hidden">
            <div class="time-picker-wrapper">
              <label for="monthly-time" class="visually-hidden">${getLabel('recurring.ariaTimeOfDay')}</label>
              <input type="time" id="monthly-time" name="monthly-time" class="recurring-time-input">
            </div>
          </div>
        </div>

        <!-- Yearly time -->
        <div id="yearly-time-section" class="frequency-time-section hidden">
          <label><input type="checkbox" id="yearly-specific-time" name="yearly-specific-time" aria-controls="yearly-time-container"> ${getLabel('recurring.specificTime')}</label>
          <div id="yearly-time-container" class="hidden" aria-live="polite">
            <div class="time-picker-wrapper">
              <label for="yearly-time" class="visually-hidden">${getLabel('recurring.ariaTimeOfDay')}</label>
              <input type="time" id="yearly-time" name="yearly-time" class="recurring-time-input">
            </div>
          </div>
        </div>
      </div>

      <button id="toggle-advanced-settings" type="button" class="recur-more-toggle" aria-expanded="false" aria-controls="recur-more-options">
        ${getLabel('recurring.showAdvanced')}
      </button>

      <!-- More options (Dec 2026, was "Show Advanced Options"): what most
           schedules never change. The frequency's own days / months show
           without it. -->
      <div id="recur-more-options" class="recur-more-options">
      <label>
        <input type="checkbox" id="recur-indefinitely" name="recur-indefinitely" checked>
        ${getLabel('recurring.indefinitely')}
      </label>

      <div id="recur-limited-container" class="hidden" style="margin-left: 24px;" role="group" aria-label="${getLabel('recurring.ariaDurationType')}">
        <label style="display: block; margin: 6px 0;">
          <input type="radio" name="recur-duration-type" id="recur-count-radio" value="count" checked>
          ${getLabel('recurring.specificCount')}
        </label>
        <div id="recur-count-container" class="hidden" style="margin-left: 24px;">
          <label for="recur-count-input" style="display: block; margin: 8px 0;">${getLabel('recurring.occurrences')}</label>
          <input type="number" id="recur-count-input" name="recur-count-input" min="1" value="1" style="width: 80px; padding: 4px;">
        </div>

        <label style="display: block; margin: 6px 0;">
          <input type="radio" name="recur-duration-type" id="recur-until-radio" value="until">
          ${getLabel('recurring.untilDate')}
        </label>
        <div id="recur-until-container" class="hidden" style="margin-left: 24px;">
          <label for="recur-until-date" style="display: block; margin: 8px 0;">${getLabel('recurring.endDate')}</label>
          <input type="date" id="recur-until-date" name="recur-until-date" style="padding: 4px;">
        </div>
      </div>

      <!-- Advanced (Dec 2026): a recurring task still in the list when its next
           time comes is unchecked (recurringSettings.uncheckWhenDue). On unless
           turned off; Set as Default below carries the choice to new ones. -->
      <div id="recur-uncheck-when-due-container">
        <label>
          <input type="checkbox" id="recur-uncheck-when-due" name="recur-uncheck-when-due" checked>
          <span data-label-key="recurring.uncheckWhenDue">${getLabel('recurring.uncheckWhenDue')}</span>
        </label>
      </div>

      <div id="set-default-recurring-container">
        <label>
          <input type="checkbox" id="set-default-recurring" name="set-default-recurring">
          ${getLabel('recurring.setAsDefault')}
        </label>
      </div>
    </div>

      <!-- Recurring Summary Preview -->
    <div id="recurring-summary" class="recurring-summary hidden" aria-live="polite">
     
      <!-- This will be filled in dynamically -->
    </div>
      <div id="recur-settings-actions" class="recur-settings-actions">
        <button id="cancel-recurring-settings" class="btn btn-secondary cancel-btn" type="button">${getLabel('button.cancel')}</button>
        <button id="apply-recurring-settings" class="btn btn-primary apply-btn">${getLabel('button.apply')}</button>
      </div>
      </div>
      </div>
      </div>
      <!-- Add Task Section -->
      <div id="add-recurring-task-section">
        <button id="add-recurring-task-btn" class="btn btn-secondary add-recurring-task-btn" title="${getLabel('recurring.addTaskTitle')}" data-label-key="recurring.addToRecurring" data-label-title-key="recurring.addTaskTitle">
          ${getLabel('recurring.addToRecurring')}
        </button>
        <div id="available-tasks-list" class="available-tasks-list hidden">
          <p class="available-tasks-header"><span data-label-key="recurring.selectTasksHeader">${getLabel('recurring.selectTasksHeader')}</span> <button id="select-all-add-recurring" class="select-all-add-recurring-btn">${getLabel('recurring.selectAll')}</button></p>
          <ul id="non-recurring-tasks" aria-label="${getLabel('recurring.ariaAvailableTasks')}" data-label-aria-key="recurring.ariaAvailableTasks"></ul>
          <p id="no-available-tasks" class="no-available-tasks hidden" data-label-key="recurring.noAvailableTasks">${getLabel('recurring.noAvailableTasks')}</p>
          <button id="confirm-add-recurring" class="btn btn-primary confirm-add-recurring-btn hidden">${getLabel('recurring.addToRecurringShort')}</button>
        </div>
      </div>
      <button id="close-recurring-panel" class="close-bar close-recurring-panel">${getLabel('button.close')}</button>
    </div>
  </div>
</dialog>
`;

/** @type {string} HTML template for the preferences/personalization modal */
export const PREFERENCES_MODAL_HTML = `<!-- Preferences Modal -->
<dialog class="preferences-modal" data-modal id="preferences-modal" aria-labelledby="preferences-modal-title" aria-modal="true">
    <div class="preferences-modal-content has-corner-logo">
        <h2 id="preferences-modal-title"><span class="icon" aria-hidden="true">${getIcon('paint-brush')}</span> ${getLabel('prefs.title')}</h2>

        <!-- Theme Notice -->
        <div class="preferences-theme-notice" id="preferences-theme-notice">
            ${getLabel('prefs.themeNotice')}
            <button type="button" id="preferences-open-themes" class="btn btn-primary btn-sm preferences-theme-btn">${getLabel('prefs.openThemes')}</button>
            <button type="button" id="preferences-light-mode-btn" class="btn btn-primary btn-sm preferences-theme-btn" hidden>${getLabel('nav.darkModeHintOff')}</button>
        </div>

        <!-- Scrollable Content Area -->
        <div class="preferences-scroll-area">

            <!-- Live Preview Section -->
            <div class="preferences-preview-section" data-section="live-preview">
                <div class="preferences-preview-label preferences-section-header collapsible"
                     role="button" tabindex="0" data-toggle="live-preview"
                     aria-expanded="true" aria-controls="preferences-preview"
                     aria-label="${getLabel('prefs.ariaToggleLivePreview')}">
                    <span>${getLabel('prefs.livePreview')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-preview-container" id="preferences-preview">
                    <div class="preview-app-bg">
                        <div class="preview-title">${getLabel('prefs.previewRoutineTitle')}</div>
                        <div class="preview-task-list">
                            <div class="preview-task">
                                <span class="preview-checkbox checked"></span>
                                <span class="preview-task-text">${getLabel('prefs.previewSampleTask1')}</span>
                            </div>
                            <div class="preview-task">
                                <span class="preview-checkbox"></span>
                                <span class="preview-task-text">${getLabel('prefs.previewSampleTask2')}</span>
                            </div>
                        </div>
                        <div class="preview-progress-bar">
                            <div class="preview-progress-fill"></div>
                        </div>
                        <div class="preview-buttons-row">
                            <div class="preview-button preview-complete-btn">${getLabel('prefs.previewComplete')}</div>
                            <div class="preview-button preview-clear-btn">${getLabel('prefs.previewClear')}</div>
                        </div>
                        <div class="preview-stats-panel">
                            <svg class="preview-doughnut" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(200,200,200,0.3)" stroke-width="12"/>
                                <circle class="preview-doughnut-fill" cx="50" cy="50" r="40" fill="none" stroke-width="12" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="155 96"/>
                            </svg>
                            <div class="preview-stats-info">
                                <div class="preview-stats-label">${getLabel('prefs.previewStatsLabel')}</div>
                                <div class="preview-stats-bar">
                                    <div class="preview-stats-bar-fill"></div>
                                </div>
                            </div>
                        </div>
                        <div class="preview-panels-row">
                            <div class="preview-panel preview-quick-actions" title="${getLabel('settings.showQuickActions')}"><span class="preview-panel-icon" aria-hidden="true">${getIcon('bolt')}</span> ${getLabel('prefs.previewQuick')}</div>
                            <div class="preview-panel preview-help-window" title="${getLabel('settings.showHelpWindow')}"><span class="preview-panel-icon" aria-hidden="true">${getIcon('question-circle')}</span> ${getLabel('prefs.previewHelp')}</div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="preferences-sections-column">

            <!-- Quick Presets Section -->
            <div class="preferences-section collapsed" data-section="quick-themes">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="quick-themes" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleQuickColors')}" aria-controls="pref-section-quick-themes">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('palette')}</span>
                    <span>${getLabel('prefs.quickThemes')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content preferences-quick-presets-grid" id="pref-section-quick-themes">
                    <!-- Populated dynamically by preferencesPresets.renderQuickPresets() -->
                </div>
            </div>

            <!-- Saved Presets Section -->
            <div class="preferences-section preferences-presets-section collapsed" data-section="saved-presets">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="saved-presets" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleSavedPresets')}" aria-controls="pref-section-saved-presets">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('save')}</span>
                    <span>${getLabel('prefs.savedPresets')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-saved-presets">
                    <div class="preferences-presets-actions">
                        <button id="pref-import-preset" class="btn btn-secondary btn-sm preferences-import-btn" title="${getLabel('prefs.importPresetTitle')}">${getLabel('prefs.import')}</button>
                        <button id="pref-save-preset" class="btn btn-primary btn-sm preferences-save-btn" title="${getLabel('prefs.saveCurrentTitle')}">${getLabel('prefs.saveCurrent')}</button>
                    </div>
                    <div class="preferences-presets-list" id="preferences-presets-list">
                        <div class="preferences-no-presets" id="preferences-no-presets">${getLabel('prefs.noSavedPresets')}</div>
                    </div>
                </div>
            </div>

            <!-- Layout Section -->
            <div class="preferences-section collapsed" data-section="desktop-layout">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="desktop-layout" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleLayout')}" aria-controls="pref-section-desktop-layout">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('desktop')}</span>
                    <span>${getLabel('prefs.layout')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-desktop-layout">
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('question-circle')}</span>
                        <label for="toggle-help-window">${getLabel('settings.showHelpWindow')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-help-window" name="toggle-help-window" checked>
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <!-- Added plugins' switches that belong here (Task Timer's "Timer Strip"):
                         drawn on open by preferencesManager.renderPluginSettings(); empty otherwise -->
                    <div id="pref-plugin-settings-layout" class="pref-plugin-settings"></div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('bolt')}</span>
                        <label for="toggle-quick-actions">${getLabel('settings.showQuickActions')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-quick-actions" name="toggle-quick-actions" checked>
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('font')}</span>
                        <label for="pref-panel-text" id="pref-panel-text-label">${getLabel('prefs.panelText')}</label>
                        <input type="color" id="pref-panel-text" value="#2c3270" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-panel-text-reset" aria-labelledby="pref-panel-text-reset pref-panel-text-label" data-target="pref-panel-text" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                </div>
            </div>

            <!-- Collapsible Color Sections -->

            <!-- App Background Section -->
            <div class="preferences-section collapsed" data-section="app-bg">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="app-bg" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleAppBg')}" aria-controls="pref-section-app-bg">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('mobile-alt')}</span>
                    <span>${getLabel('prefs.appBackground')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-app-bg">
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('fill')}</span>
                        <label for="pref-app-bg" id="pref-app-bg-label">${getLabel('prefs.appBackground')}</label>
                        <input type="color" id="pref-app-bg" value="#4c79ff" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-app-bg-reset" aria-labelledby="pref-app-bg-reset pref-app-bg-label" data-target="pref-app-bg" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('grid')}</span>
                        <label for="toggle-bg-pattern">${getLabel('prefs.backgroundPattern')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-bg-pattern" name="toggle-bg-pattern" checked>
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('grid')}</span>
                        <label for="pref-pattern-color" id="pref-pattern-color-label">${getLabel('prefs.patternColor')}</label>
                        <input type="color" id="pref-pattern-color" value="#ffffff" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-pattern-color-reset" aria-labelledby="pref-pattern-color-reset pref-pattern-color-label" data-target="pref-pattern-color" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('droplet')}</span>
                        <label for="pref-pattern-opacity" id="pref-pattern-opacity-label">${getLabel('prefs.patternOpacity')}</label>
                        <input type="range" id="pref-pattern-opacity" min="1" max="25" value="4" step="1" aria-valuetext="Opacity: 4%" />
                        <span class="pref-range-value" id="pref-pattern-opacity-value">4%</span>
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-pattern-opacity-reset" aria-labelledby="pref-pattern-opacity-reset pref-pattern-opacity-label" data-target="pref-pattern-opacity" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <!-- Background Image Upload -->
                    <div class="preferences-bg-image-section">
                        <div class="preferences-color-row">
                            <span class="pref-color-icon" aria-hidden="true">${getIcon('image')}</span>
                            <label for="bg-image-upload">${getLabel('prefs.backgroundImage')}</label>
                            <input type="file" id="bg-image-upload" accept="image/*" style="display: none;" aria-label="${getLabel('prefs.backgroundImage')}">
                            <button class="btn btn-primary btn-sm preferences-upload-btn" id="bg-image-upload-btn">${getLabel('prefs.upload')}</button>
                            <button class="btn btn-danger btn-sm preferences-remove-btn" id="bg-image-remove-btn" style="display: none;">${getLabel('prefs.removeImage')}</button>
                        </div>
                        <div class="preferences-bg-image-options" id="bg-image-options" style="display: none;">
                            <div class="preferences-color-row">
                                <span class="pref-color-icon" aria-hidden="true">${getIcon('eye')}</span>
                                <label for="toggle-bg-image-visible">${getLabel('prefs.showImage')}</label>
                                <span class="toggle-switch pref-toggle">
                                    <input type="checkbox" id="toggle-bg-image-visible" name="toggle-bg-image-visible" checked>
                                    <span class="toggle-slider"></span>
                                </span>
                            </div>
                            <div class="preferences-color-row">
                                <span class="pref-color-icon" aria-hidden="true">${getIcon('expand')}</span>
                                <label for="bg-image-mode">${getLabel('prefs.displayMode')}</label>
                                <select id="bg-image-mode" class="preferences-select">
                                    <option value="cover">${getLabel('prefs.stretchToFill')}</option>
                                    <option value="center">${getLabel('prefs.centered')}</option>
                                    <option value="tile">${getLabel('prefs.tiled')}</option>
                                </select>
                            </div>
                            <div class="bg-image-preview-container">
                                <img id="bg-image-preview" class="bg-image-preview" alt="${getLabel('prefs.altBackgroundPreview')}">
                            </div>
                        </div>
                        <div class="preferences-bg-image-hint">${getLabel('prefs.imageHint')}</div>
                    </div>
                </div>
            </div>

            <!-- Routine List Section -->
            <div class="preferences-section collapsed" data-section="routine-list">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="routine-list" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleRoutineList')}" aria-controls="pref-section-routine-list">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('list')}</span>
                    <span>${getLabel('prefs.routineList')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-routine-list">
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('list')}</span>
                        <label for="pref-task-list-bg" id="pref-task-list-bg-label">${getLabel('prefs.listBackground')}</label>
                        <input type="color" id="pref-task-list-bg" value="#ffffff" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-task-list-bg-reset" aria-labelledby="pref-task-list-bg-reset pref-task-list-bg-label" data-target="pref-task-list-bg" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('circle-half-stroke')}</span>
                        <label for="toggle-solid-list-bg">${getLabel('prefs.solidBackground')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-solid-list-bg" name="toggle-solid-list-bg">
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('bookmark')}</span>
                        <label for="pref-title-bg" id="pref-title-bg-label">${getLabel('prefs.titleBackground')}</label>
                        <input type="color" id="pref-title-bg" value="#ffffff" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-title-bg-reset" aria-labelledby="pref-title-bg-reset pref-title-bg-label" data-target="pref-title-bg" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('font')}</span>
                        <label for="pref-title-text" id="pref-title-text-label">${getLabel('prefs.titleText')}</label>
                        <input type="color" id="pref-title-text" value="#2b2b2b" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-title-text-reset" aria-labelledby="pref-title-text-reset pref-title-text-label" data-target="pref-title-text" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                </div>
            </div>

            <!-- Tasks Section -->
            <div class="preferences-section collapsed" data-section="tasks">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="tasks" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleTasks')}" aria-controls="pref-section-tasks">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('check-circle')}</span>
                    <span data-label-key="prefs.tasksCheckboxes">${getLabel('prefs.tasksCheckboxes')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-tasks">
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('file-alt')}</span>
                        <label for="pref-task-bg" id="pref-task-bg-label" data-label-key="prefs.taskBackground">${getLabel('prefs.taskBackground')}</label>
                        <input type="color" id="pref-task-bg" value="#ffffff" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-task-bg-reset" aria-labelledby="pref-task-bg-reset pref-task-bg-label" data-target="pref-task-bg" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('font')}</span>
                        <label for="pref-task-text" id="pref-task-text-label" data-label-key="prefs.taskText">${getLabel('prefs.taskText')}</label>
                        <input type="color" id="pref-task-text" value="#333333" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-task-text-reset" aria-labelledby="pref-task-text-reset pref-task-text-label" data-target="pref-task-text" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('check-circle')}</span>
                        <label for="pref-checkbox-bg" id="pref-checkbox-bg-label">${getLabel('prefs.checkboxFill')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-checkbox-fill" name="toggle-checkbox-fill" aria-label="${getLabel('accessibility.toggleCheckboxFill')}" checked>
                            <span class="toggle-slider"></span>
                        </span>
                        <input type="color" id="pref-checkbox-bg" value="#5db567" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-checkbox-bg-reset" aria-labelledby="pref-checkbox-bg-reset pref-checkbox-bg-label" data-target="pref-checkbox-bg" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('square')}</span>
                        <label for="pref-checkbox-incomplete-bg" id="pref-checkbox-incomplete-bg-label">${getLabel('prefs.checkboxEmpty')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-checkbox-incomplete" name="toggle-checkbox-incomplete" aria-label="${getLabel('accessibility.toggleCheckboxEmpty')}" checked>
                            <span class="toggle-slider"></span>
                        </span>
                        <input type="color" id="pref-checkbox-incomplete-bg" value="#c8c8c8" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-checkbox-incomplete-bg-reset" aria-labelledby="pref-checkbox-incomplete-bg-reset pref-checkbox-incomplete-bg-label" data-target="pref-checkbox-incomplete-bg" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('check')}</span>
                        <label for="pref-checkmark" id="pref-checkmark-label">${getLabel('prefs.checkmark')}</label>
                        <input type="color" id="pref-checkmark" value="#124609" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-checkmark-reset" aria-labelledby="pref-checkmark-reset pref-checkmark-label" data-target="pref-checkmark" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('shapes')}</span>
                        <label for="checkmark-style-options">${getLabel('prefs.checkmarkStyleTitle')}</label>
                        <select id="checkmark-style-options" class="preferences-select">
                            <option value="fitted">${getLabel('prefs.checkmarkFitted')}</option>
                            <option value="minimal">${getLabel('prefs.checkmarkMinimal')}</option>
                            <option value="standard">${getLabel('prefs.checkmarkLarger')}</option>
                            <option value="circle">${getLabel('prefs.checkmarkNoCheckmark')}</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- Buttons & Progress Section -->
            <div class="preferences-section collapsed" data-section="buttons">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="buttons" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleButtons')}" aria-controls="pref-section-buttons">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('eye-dropper')}</span>
                    <span>${getLabel('prefs.buttonsProgress')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-buttons">
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('sync')}</span>
                        <label for="pref-complete-btn" id="pref-complete-btn-label" data-label-key="prefs.completeCycle">${getLabel('prefs.completeCycle')}</label>
                        <input type="color" id="pref-complete-btn" value="#08c352" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-complete-btn-reset" aria-labelledby="pref-complete-btn-reset pref-complete-btn-label" data-target="pref-complete-btn" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('eraser')}</span>
                        <label for="pref-clear-btn" id="pref-clear-btn-label">${getLabel('prefs.clearCompleted')}</label>
                        <input type="color" id="pref-clear-btn" value="#3b82f6" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-clear-btn-reset" aria-labelledby="pref-clear-btn-reset pref-clear-btn-label" data-target="pref-clear-btn" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('circle-half-stroke')}</span>
                        <label for="toggle-solid-action-buttons">${getLabel('prefs.solidButtons')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-solid-action-buttons" name="toggle-solid-action-buttons">
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('bars-progress')}</span>
                        <label for="pref-progress-bar" id="pref-progress-bar-label">${getLabel('prefs.progressBar')}</label>
                        <input type="color" id="pref-progress-bar" value="#82db8c" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-progress-bar-reset" aria-labelledby="pref-progress-bar-reset pref-progress-bar-label" data-target="pref-progress-bar" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <!-- Corner buttons: the paintbrush + dark-mode buttons in the bottom corners -->
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('circle-dot')}</span>
                        <label for="pref-corner-btn" id="pref-corner-btn-label">${getLabel('prefs.cornerBtnColor')}</label>
                        <input type="color" id="pref-corner-btn" value="#2c3270" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-corner-btn-reset" aria-labelledby="pref-corner-btn-reset pref-corner-btn-label" data-target="pref-corner-btn" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('circle-dot')}</span>
                        <label for="pref-corner-btn-style">${getLabel('prefs.cornerBtnStyle')}</label>
                        <select id="pref-corner-btn-style" class="preferences-select">
                            <option value="frosted">${getLabel('prefs.cornerStyleFrosted')}</option>
                            <option value="solid">${getLabel('prefs.cornerStyleSolid')}</option>
                            <option value="emoji">${getLabel('prefs.cornerStyleEmoji')}</option>
                        </select>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('tag')}</span>
                        <label for="toggle-corner-btn-labels">${getLabel('prefs.cornerBtnLabels')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-corner-btn-labels" name="toggle-corner-btn-labels" checked>
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('moon')}</span>
                        <label for="toggle-dark-mode-btn">${getLabel('prefs.showDarkModeBtn')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-dark-mode-btn" name="toggle-dark-mode-btn" checked>
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                </div>
            </div>

            <!-- Cycle Completion Section -->
            <div class="preferences-section collapsed" data-section="cycle-animation">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="cycle-animation" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleCycleAnimation')}" aria-controls="pref-section-cycle-animation">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('sparkles')}</span>
                    <span>${getLabel('prefs.cycleAnimation')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-cycle-animation">
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('star')}</span>
                        <label for="toggle-completion-animation">${getLabel('prefs.taskAnimation')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-completion-animation" checked>
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('star')}</span>
                        <label for="pref-reset-flash-color" id="pref-reset-flash-color-label">${getLabel('prefs.resetFlashColor')}</label>
                        <input type="color" id="pref-reset-flash-color" value="#4caf50" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-reset-flash-color-reset" aria-labelledby="pref-reset-flash-color-reset pref-reset-flash-color-label" data-target="pref-reset-flash-color" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('award')}</span>
                        <label for="toggle-completion-toast">${getLabel('prefs.celebration')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-completion-toast" checked>
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('award')}</span>
                        <label for="pref-celebration-color" id="pref-celebration-color-label">${getLabel('prefs.celebrationColor')}</label>
                        <input type="color" id="pref-celebration-color" value="#4caf4f" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-celebration-color-reset" aria-labelledby="pref-celebration-color-reset pref-celebration-color-label" data-target="pref-celebration-color" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('comment')}</span>
                        <label for="pref-toast-select">${getLabel('prefs.toastMessage')}</label>
                        <select id="pref-toast-select" class="preferences-select">
                            <option value="default">${getLabel('prefs.toastDefault')}</option>
                            <option value="greatJob">${getLabel('prefs.toastGreatJob')}</option>
                            <option value="nailed">${getLabel('prefs.toastNailed')}</option>
                            <option value="finished">${getLabel('prefs.toastFinished')}</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- Stats Panel Section -->
            <div class="preferences-section collapsed" data-section="stats">
                <div class="preferences-section-header collapsible" role="button" tabindex="0" data-toggle="stats" aria-expanded="false" aria-label="${getLabel('prefs.ariaToggleStats')}" aria-controls="pref-section-stats">
                    <span class="preferences-section-icon" aria-hidden="true">${getIcon('chart-bar')}</span>
                    <span>${getLabel('prefs.statsPanel')}</span>
                    <span class="preferences-section-toggle" aria-hidden="true">&#x25BC;</span>
                </div>
                <div class="preferences-section-content" id="pref-section-stats">
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('square-poll-vertical')}</span>
                        <label for="pref-stats-bg" id="pref-stats-bg-label">${getLabel('prefs.statsBackground')}</label>
                        <input type="color" id="pref-stats-bg" value="#ffffff" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-stats-bg-reset" aria-labelledby="pref-stats-bg-reset pref-stats-bg-label" data-target="pref-stats-bg" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('circle-half-stroke')}</span>
                        <label for="toggle-solid-stats-bg">${getLabel('prefs.solidBackground')}</label>
                        <span class="toggle-switch pref-toggle">
                            <input type="checkbox" id="toggle-solid-stats-bg" name="toggle-solid-stats-bg">
                            <span class="toggle-slider"></span>
                        </span>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('font')}</span>
                        <label for="pref-stats-text" id="pref-stats-text-label">${getLabel('prefs.statsText')}</label>
                        <input type="color" id="pref-stats-text" value="#333333" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-stats-text-reset" aria-labelledby="pref-stats-text-reset pref-stats-text-label" data-target="pref-stats-text" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('bars-progress')}</span>
                        <label for="pref-stats-progress" id="pref-stats-progress-label">${getLabel('prefs.statsProgress')}</label>
                        <input type="color" id="pref-stats-progress" value="#4c79ff" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-stats-progress-reset" aria-labelledby="pref-stats-progress-reset pref-stats-progress-label" data-target="pref-stats-progress" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                    <div class="preferences-color-row">
                        <span class="pref-color-icon" aria-hidden="true">${getIcon('chart-donut')}</span>
                        <label for="pref-stats-doughnut" id="pref-stats-doughnut-label">${getLabel('prefs.statsDoughnut')}</label>
                        <input type="color" id="pref-stats-doughnut" value="#4caf50" />
                        <button class="btn btn-secondary btn-sm preferences-reset-btn" id="pref-stats-doughnut-reset" aria-labelledby="pref-stats-doughnut-reset pref-stats-doughnut-label" data-target="pref-stats-doughnut" title="${getLabel('prefs.resetDefault')}">${getLabel('button.reset')}</button>
                    </div>
                </div>
            </div>

            </div><!-- End sections column -->

        </div><!-- End scroll area -->

        <!-- Footer Actions -->
        <div class="preferences-footer">
            <button id="preferences-undo" class="btn btn-secondary preferences-undo-btn" title="${getLabel('prefs.undoTitle')}" disabled>
                <span class="icon" aria-hidden="true">${getIcon('rotate-left')}</span> ${getLabel('prefs.undoButton')}
            </button>
            <button id="preferences-reset-all" class="btn btn-danger preferences-reset-all-btn">${getLabel('prefs.resetAll')}</button>
        </div>

        <button id="close-preferences-btn" class="close-bar">${getLabel('button.close')}</button>
    </div>
</dialog>
`;

/** @type {string} HTML template for the settings modal */
export const SETTINGS_MODAL_HTML = `            <!-- Settings Modal -->
        <dialog id="settings-modal" class="settings-modal" data-modal aria-labelledby="settings-modal-title" aria-modal="true">
            <div class="settings-modal-content has-corner-logo">
                <h2 id="settings-modal-title"><span class="settings-title-icon" aria-hidden="true">${getIcon('cog')}</span> ${getLabel('settings.title')}</h2>
                <div class="settings-scroll-area">

                <!-- Display Section -->
                <div class="settings-section collapsible collapsed" data-section="${SETTINGS_SECTIONS.DISPLAY}">
                    <div class="settings-section-header" role="button" tabindex="0" data-toggle="${SETTINGS_SECTIONS.DISPLAY}" aria-expanded="false" aria-label="${getLabel('settings.ariaToggleDisplay')}" aria-controls="settings-section-${SETTINGS_SECTIONS.DISPLAY}">
                        <span class="settings-section-icon" aria-hidden="true">${getIcon('desktop')}</span>
                        <span>${getLabel('settings.display')}</span>
                        <span class="settings-section-toggle" aria-hidden="true">▼</span>
                    </div>
                    <div class="settings-section-content" id="settings-section-${SETTINGS_SECTIONS.DISPLAY}">
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-completed-dropdown" name="toggle-completed-dropdown" aria-describedby="toggle-completed-dropdown-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.showCompleted')}</span><span class="settings-desc" id="toggle-completed-dropdown-desc">${getLabel('settings.showCompletedDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="darkModeToggle" name="darkModeToggle" aria-describedby="darkModeToggle-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.darkMode')}</span><span class="settings-desc" id="darkModeToggle-desc">${getLabel('settings.darkModeDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="settings-toggle-help-window" name="settings-toggle-help-window" checked aria-describedby="settings-toggle-help-window-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.showHelpWindow')}</span><span class="settings-desc" id="settings-toggle-help-window-desc">${getLabel('settings.showHelpWindowDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="settings-toggle-quick-actions" name="settings-toggle-quick-actions" checked aria-describedby="settings-toggle-quick-actions-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.showQuickActions')}</span><span class="settings-desc" id="settings-toggle-quick-actions-desc">${getLabel('settings.showQuickActionsDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="settings-toggle-one-section" name="settings-toggle-one-section" checked aria-describedby="settings-toggle-one-section-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.oneSectionAtATime')}</span><span class="settings-desc" id="settings-toggle-one-section-desc">${getLabel('settings.oneSectionAtATimeDesc')}</span></span>
                        </label>
                        <div class="settings-option settings-option-vertical settings-option-described">
                            <label for="${DOM_IDS.TIME_FORMAT_SELECT}">${getLabel('settings.timeFormat')}</label>
                            <span class="settings-select-wrap">
                                <select id="${DOM_IDS.TIME_FORMAT_SELECT}" class="settings-select" aria-describedby="${DOM_IDS.TIME_FORMAT_SELECT}-desc">
                                    <option value="${TIME_FORMAT.AUTO}" selected>${getLabel('settings.timeFormatAuto')}</option>
                                    <option value="${TIME_FORMAT.H12}">${getLabel('settings.timeFormat12')}</option>
                                    <option value="${TIME_FORMAT.H24}">${getLabel('settings.timeFormat24')}</option>
                                </select>
                            </span>
                            <span class="settings-desc" id="${DOM_IDS.TIME_FORMAT_SELECT}-desc">${getLabel('settings.timeFormatDesc')}</span>
                        </div>
                        <button aria-describedby="open-task-options-customizer-desc" id="open-task-options-customizer" class="btn btn-secondary settings-btn"><span class="icon" aria-hidden="true">${getIcon('plus-minus')}</span> ${getLabel('settings.addRemoveTaskButtons')}</button>
                        <p class="settings-desc settings-btn-desc" id="open-task-options-customizer-desc">${getLabel('settings.addRemoveTaskButtonsDesc')}</p>
                    </div>
                </div>

                <!-- Accessibility Section -->
                <div class="settings-section collapsible collapsed" data-section="${SETTINGS_SECTIONS.ACCESSIBILITY}">
                    <div class="settings-section-header" role="button" tabindex="0" data-toggle="${SETTINGS_SECTIONS.ACCESSIBILITY}" aria-expanded="false" aria-label="${getLabel('settings.ariaToggleAccessibility')}" aria-controls="settings-section-${SETTINGS_SECTIONS.ACCESSIBILITY}">
                        <span class="settings-section-icon" aria-hidden="true">${getIcon('universal-access')}</span>
                        <span data-label-key="settings.accessibility">${getLabel('settings.accessibility')}</span>
                        <span class="settings-section-toggle" aria-hidden="true">&#9660;</span>
                    </div>
                    <div class="settings-section-content" id="settings-section-${SETTINGS_SECTIONS.ACCESSIBILITY}">
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-move-arrows" name="toggle-move-arrows" aria-describedby="toggle-move-arrows-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('taskOptions.moveArrowsLabel')}</span><span class="settings-desc" id="toggle-move-arrows-desc">${getLabel('taskOptions.moveArrowsDescription')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-three-dots" name="toggle-three-dots" aria-describedby="toggle-three-dots-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('taskOptions.threeDotsLabel')}</span><span class="settings-desc" id="toggle-three-dots-desc">${getLabel('taskOptions.threeDotsDescription')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-reduced-motion" name="toggle-reduced-motion" aria-describedby="toggle-reduced-motion-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span data-label-key="settings.reducedMotion">${getLabel('settings.reducedMotion')}</span><span class="settings-desc" id="toggle-reduced-motion-desc">${getLabel('settings.reducedMotionDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-high-contrast" name="toggle-high-contrast" aria-describedby="toggle-high-contrast-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span data-label-key="settings.highContrast">${getLabel('settings.highContrast')}</span><span class="settings-desc" id="toggle-high-contrast-desc">${getLabel('settings.highContrastDesc')}</span></span>
                        </label>
                        <div class="settings-option settings-option-vertical">
                            <label for="font-size-select" data-label-key="settings.fontSize">${getLabel('settings.fontSize')}</label>
                            <span class="settings-select-wrap">
                                <select id="font-size-select" class="settings-select" aria-describedby="font-size-select-desc">
                                    <option value="14" data-label-key="settings.fontSizeSmall">${getLabel('settings.fontSizeSmall')}</option>
                                    <option value="16" selected data-label-key="settings.fontSizeDefault">${getLabel('settings.fontSizeDefault')}</option>
                                    <option value="18" data-label-key="settings.fontSizeLarge">${getLabel('settings.fontSizeLarge')}</option>
                                    <option value="20" data-label-key="settings.fontSizeExtraLarge">${getLabel('settings.fontSizeExtraLarge')}</option>
                                </select>
                            </span>
                            <span class="settings-desc" id="font-size-select-desc">${getLabel('settings.fontSizeDesc')}</span>
                        </div>
                    </div>
                </div>

                <!-- Behavior Section -->
                <div class="settings-section collapsible collapsed" data-section="${SETTINGS_SECTIONS.BEHAVIOR}">
                    <div class="settings-section-header" role="button" tabindex="0" data-toggle="${SETTINGS_SECTIONS.BEHAVIOR}" aria-expanded="false" aria-label="${getLabel('settings.ariaToggleBehavior')}" aria-controls="settings-section-${SETTINGS_SECTIONS.BEHAVIOR}">
                        <span class="settings-section-icon" aria-hidden="true">${getIcon('toggle-on')}</span>
                        <span>${getLabel('settings.behavior')}</span>
                        <span class="settings-section-toggle" aria-hidden="true">▼</span>
                    </div>
                    <div class="settings-section-content" id="settings-section-${SETTINGS_SECTIONS.BEHAVIOR}">
                        <h3 class="settings-group-heading">${getLabel('settings.groupRoutines')}</h3>
                        <fieldset id="${DOM_IDS.ROUTINE_OPEN_VIEW_GROUP}" class="settings-option settings-option-vertical settings-option-described settings-radio-group" aria-describedby="routine-open-view-desc">
                            <legend>${getLabel('settings.routineOpenView')}</legend>
                            <div class="settings-radio-row">
                                <label class="theme-radio-option"><input type="radio" name="routine-open-view" value="${ROUTINE_OPEN_VIEW.LIST}" checked><span class="theme-radio-label">${getLabel('settings.routineOpenViewList')}</span></label>
                                <label class="theme-radio-option"><input type="radio" name="routine-open-view" value="${ROUTINE_OPEN_VIEW.BROWSE}"><span class="theme-radio-label">${getLabel('settings.routineOpenViewBrowse')}</span></label>
                            </div>
                            <span class="settings-desc" id="routine-open-view-desc">${getLabel('settings.routineOpenViewDesc')}</span>
                        </fieldset>
                        <fieldset class="settings-option settings-option-vertical settings-option-described settings-radio-group" aria-describedby="new-routine-bar-desc">
                            <legend>${getLabel('settings.newRoutineBar')}</legend>
                            <div class="settings-switch-row">
                                <label class="settings-option settings-switch-option">
                                    <span class="toggle-switch">
                                        <input type="checkbox" id="${DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_HOME}" name="${DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_HOME}" checked aria-describedby="new-routine-bar-desc">
                                        <span class="toggle-slider"></span>
                                    </span>
                                    <span>${getLabel('homeView.name')}</span>
                                </label>
                                <label class="settings-option settings-switch-option">
                                    <span class="toggle-switch">
                                        <input type="checkbox" id="${DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_FOCUS}" name="${DOM_IDS.TOGGLE_NEW_ROUTINE_BAR_FOCUS}" checked aria-describedby="new-routine-bar-desc">
                                        <span class="toggle-slider"></span>
                                    </span>
                                    <span>${getLabel('focusMode.enter')}</span>
                                </label>
                            </div>
                            <span class="settings-desc" id="new-routine-bar-desc">${getLabel('settings.newRoutineBarDesc')}</span>
                        </fieldset>
                        <h3 class="settings-group-heading">${getLabel('settings.groupTaskList')}</h3>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-scroll-to-new-task" name="toggle-scroll-to-new-task" checked aria-describedby="toggle-scroll-to-new-task-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span data-label-key="settings.scrollToNew">${getLabel('settings.scrollToNew')}</span><span class="settings-desc" id="toggle-scroll-to-new-task-desc">${getLabel('settings.scrollToNewDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-scroll-on-load" name="toggle-scroll-on-load" aria-describedby="toggle-scroll-on-load-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span data-label-key="settings.scrollToLast">${getLabel('settings.scrollToLast')}</span><span class="settings-desc" id="toggle-scroll-on-load-desc">${getLabel('settings.scrollToLastDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="${DOM_IDS.TOGGLE_CONFIRM_UNCHECKED_CYCLE}" name="${DOM_IDS.TOGGLE_CONFIRM_UNCHECKED_CYCLE}" aria-describedby="${DOM_IDS.TOGGLE_CONFIRM_UNCHECKED_CYCLE}-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.confirmUncheckedCycle')}</span><span class="settings-desc" id="${DOM_IDS.TOGGLE_CONFIRM_UNCHECKED_CYCLE}-desc">${getLabel('settings.confirmUncheckedCycleDesc')}</span></span>
                        </label>
                        <h3 class="settings-group-heading">${getLabel('settings.groupSoundsMessages')}</h3>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="${DOM_IDS.TOGGLE_SOUND_EFFECTS}" name="${DOM_IDS.TOGGLE_SOUND_EFFECTS}" aria-describedby="${DOM_IDS.TOGGLE_SOUND_EFFECTS}-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.soundEffects')}</span><span class="settings-desc" id="${DOM_IDS.TOGGLE_SOUND_EFFECTS}-desc">${getLabel('settings.soundEffectsDesc')}</span></span>
                        </label>
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-notifications" name="toggle-notifications" checked aria-describedby="toggle-notifications-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.enableNotifications')}</span><span class="settings-desc" id="toggle-notifications-desc">${getLabel('settings.enableNotificationsDesc')}</span></span>
                        </label>
                        <h3 class="settings-group-heading ${DOM_CLASSES.KEYBOARD_ONLY}">${getLabel('settings.groupKeyboard')}</h3>
                        <label class="settings-option ${DOM_CLASSES.KEYBOARD_ONLY}">
                            <span class="toggle-switch">
                                <input type="checkbox" id="${DOM_IDS.TOGGLE_SINGLE_KEY_SHORTCUTS}" name="${DOM_IDS.TOGGLE_SINGLE_KEY_SHORTCUTS}" aria-describedby="toggle-single-key-shortcuts-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.singleKeyShortcuts')}</span><span class="settings-desc" id="toggle-single-key-shortcuts-desc">${getLabel('settings.singleKeyShortcutsDesc')}</span></span>
                        </label>
                    </div>
                </div>

                <!-- Plugins Section: the added plugins' settings (PLUGIN_SETTING_PLACES.SETTINGS), drawn on each open by
                     settingsUIManager. Its own section since Dec 2026 (the owner's call: inside Behavior they made it long);
                     the whole section is hidden while no plugin is added. -->
                <div class="settings-section collapsible collapsed" data-section="${SETTINGS_SECTIONS.PLUGINS}" id="${DOM_IDS.SETTINGS_PLUGIN_GROUP}" hidden>
                    <div class="settings-section-header" role="button" tabindex="0" data-toggle="${SETTINGS_SECTIONS.PLUGINS}" aria-expanded="false" aria-label="${getLabel('settings.ariaTogglePlugins')}" aria-controls="settings-section-${SETTINGS_SECTIONS.PLUGINS}">
                        <span class="settings-section-icon" aria-hidden="true">${getIcon('puzzle-piece')}</span>
                        <span>${getLabel('settings.plugins')}</span>
                        <span class="settings-section-toggle" aria-hidden="true">▼</span>
                    </div>
                    <div class="settings-section-content" id="settings-section-${SETTINGS_SECTIONS.PLUGINS}">
                        <div id="${DOM_IDS.SETTINGS_PLUGIN_SETTINGS}"></div>
                    </div>
                </div>

                <!-- Data Management Section -->
                <div class="settings-section collapsible collapsed" ${SETTINGS_SECTIONS.DATA}-section="${SETTINGS_SECTIONS.DATA}">
                    <div class="settings-section-header" role="button" tabindex="0" ${SETTINGS_SECTIONS.DATA}-toggle="${SETTINGS_SECTIONS.DATA}" aria-expanded="false" aria-label="${getLabel('settings.ariaToggleData')}" aria-controls="settings-section-${SETTINGS_SECTIONS.DATA}">
                        <span class="settings-section-icon" aria-hidden="true">${getIcon('save')}</span>
                        <span>${getLabel('settings.dataManagement')}</span>
                        <span class="settings-section-toggle" aria-hidden="true">▼</span>
                    </div>
                    <div class="settings-section-content" id="settings-section-${SETTINGS_SECTIONS.DATA}">
                        <p id="${DOM_IDS.STORAGE_STATUS}" class="settings-note" hidden></p>
                        <button aria-describedby="backup-mini-cycles-desc" id="backup-mini-cycles" class="btn btn-primary settings-btn settings-btn-primary"><span class="icon" aria-hidden="true">${getIcon('download')}</span> <span data-label-key="settings.backupAll">${getLabel('settings.backupAll')}</span></button>
                        <p class="settings-desc settings-btn-desc" id="backup-mini-cycles-desc">${getLabel('settings.backupAllDesc')}</p>
                        <button aria-describedby="restore-mini-cycles-desc" id="restore-mini-cycles" class="btn btn-primary settings-btn settings-btn-primary"><span class="icon" aria-hidden="true">${getIcon('upload')}</span> <span data-label-key="settings.restoreAll">${getLabel('settings.restoreAll')}</span></button>
                        <p class="settings-desc settings-btn-desc" id="restore-mini-cycles-desc">${getLabel('settings.restoreAllDesc')}</p>
                        <button aria-describedby="auto-backups-toggle-desc" id="${DOM_IDS.AUTO_BACKUPS_TOGGLE}" class="btn btn-secondary settings-btn settings-btn-ghost" aria-expanded="false" aria-controls="${DOM_IDS.AUTO_BACKUPS}"><span class="icon" aria-hidden="true">${getIcon('clock')}</span> <span class="${DOM_CLASSES.AUTO_BACKUPS_TOGGLE_LABEL}">${getLabel('settings.autoBackupsShow')}</span></button>
                        <p class="settings-desc settings-btn-desc" id="auto-backups-toggle-desc">${getLabel('settings.autoBackupsDesc')}</p>
                        <div id="${DOM_IDS.AUTO_BACKUPS}" class="settings-subsection" hidden>
                            <p class="settings-note">${getLabel('settings.autoBackupsNote')}</p>
                            <p id="${DOM_IDS.AUTO_BACKUPS_FOLDER_NOTE}" class="settings-note" hidden></p>
                            <ul id="${DOM_IDS.AUTO_BACKUPS_LIST}" class="${DOM_CLASSES.AUTO_BACKUPS_LIST}" aria-label="${getLabel('settings.autoBackupsListLabel')}"></ul>
                            <p id="${DOM_IDS.AUTO_BACKUPS_EMPTY}" class="settings-note" hidden>${getLabel('settings.autoBackupsEmpty')}</p>
                        </div>
                        <div id="${DOM_IDS.PRE_MIGRATION_COPY}" class="settings-subsection" hidden>
                            <p id="${DOM_IDS.PRE_MIGRATION_COPY_DESC}" class="settings-note"></p>
                            <button id="${DOM_IDS.PRE_MIGRATION_DOWNLOAD}" class="btn btn-secondary settings-btn settings-btn-ghost"><span class="icon" aria-hidden="true">${getIcon('file-download')}</span> ${getLabel('settings.preMigrationDownload')}</button>
                            <button id="${DOM_IDS.PRE_MIGRATION_RESTORE}" class="btn btn-secondary settings-btn settings-btn-ghost"><span class="icon" aria-hidden="true">${getIcon('upload')}</span> ${getLabel('settings.preMigrationRestore')}</button>
                            <button id="${DOM_IDS.PRE_MIGRATION_DELETE}" class="btn btn-danger settings-btn"><span class="icon" aria-hidden="true">${getIcon('trash')}</span> ${getLabel('settings.preMigrationDelete')}</button>
                        </div>
                    </div>
                </div>

                <!-- Reset Options Section -->
                <div class="settings-section collapsible collapsed" data-section="${SETTINGS_SECTIONS.RESET}">
                    <div class="settings-section-header" role="button" tabindex="0" data-toggle="${SETTINGS_SECTIONS.RESET}" aria-expanded="false" aria-label="${getLabel('settings.ariaToggleReset')}" aria-controls="settings-section-${SETTINGS_SECTIONS.RESET}">
                        <span class="settings-section-icon" aria-hidden="true">${getIcon('redo')}</span>
                        <span>${getLabel('settings.resetOptions')}</span>
                        <span class="settings-section-toggle" aria-hidden="true">▼</span>
                    </div>
                    <div class="settings-section-content" id="settings-section-${SETTINGS_SECTIONS.RESET}">
                        <button id="${DOM_IDS.RESET_ONBOARDING}" class="btn btn-secondary settings-btn settings-btn-ghost" aria-describedby="reset-onboarding-desc"><span class="icon" aria-hidden="true">${getIcon('door-ajar')}</span> ${getLabel('settings.resetOnboarding')}</button>
                        <p class="settings-desc settings-btn-desc" id="reset-onboarding-desc">${getLabel('settings.resetOnboardingDesc')}</p>
                        <button id="retake-guided-tour" class="btn btn-secondary settings-btn settings-btn-ghost" aria-describedby="retake-guided-tour-desc"><span class="icon" aria-hidden="true">${getIcon('route')}</span> <span class="${DOM_CLASSES.TOUR_PROMPTS_BTN_LABEL}">${getLabel('tour.retakeTour')}</span></button>
                        <p class="settings-desc settings-btn-desc" id="retake-guided-tour-desc">${getLabel('settings.tourPromptsDesc')}</p>
                        <button id="reset-notification-position" class="btn btn-secondary settings-btn settings-btn-ghost" aria-describedby="reset-notification-position-desc"><span class="icon" aria-hidden="true">${getIcon('bell')}</span> ${getLabel('settings.resetNotifPosition')}</button>
                        <p class="settings-desc settings-btn-desc" id="reset-notification-position-desc">${getLabel('settings.resetNotifPositionDesc')}</p>
                        <button id="reset-task-view-layout" class="btn btn-secondary settings-btn settings-btn-ghost" aria-describedby="reset-task-view-layout-desc"><span class="icon" aria-hidden="true">${getIcon('arrows-alt')}</span> ${getLabel('settings.resetTaskViewLayout')}</button>
                        <p class="settings-desc settings-btn-desc" id="reset-task-view-layout-desc">${getLabel('settings.resetTaskViewLayoutDesc')}</p>
                        <button id="reset-recurring-default" class="btn btn-secondary settings-btn settings-btn-ghost" aria-describedby="reset-recurring-default-desc"><span class="icon" aria-hidden="true">${getIcon('repeat')}</span> ${getLabel('settings.resetRecurringDefault')}</button>
                        <p class="settings-desc settings-btn-desc" id="reset-recurring-default-desc">${getLabel('settings.resetRecurringDefaultDesc')}</p>
                        <div id="${DOM_IDS.PLUGIN_RESET_OPTIONS}" class="${DOM_CLASSES.PLUGIN_RESET_OPTIONS}" hidden></div>
                        <button id="reset-achievement-progress" class="btn btn-danger settings-btn" aria-describedby="reset-achievement-progress-desc"><span class="icon" aria-hidden="true">${getIcon('trophy')}</span> ${getLabel('settings.resetAchievements')}</button>
                        <p class="settings-desc settings-btn-desc" id="reset-achievement-progress-desc">${getLabel('settings.resetAchievementsDesc')}</p>
                        <button id="clear-undo-history" class="btn btn-danger settings-btn" aria-describedby="clear-undo-history-desc"><span class="icon" aria-hidden="true">${getIcon('history')}</span> ${getLabel('settings.clearUndoHistory')}</button>
                        <p class="settings-desc settings-btn-desc" id="clear-undo-history-desc">${getLabel('settings.clearUndoHistoryDesc')}</p>
                    </div>
                </div>

                <!-- Advanced Section -->
                <div class="settings-section collapsible collapsed" data-section="${SETTINGS_SECTIONS.ADVANCED}">
                    <div class="settings-section-header" role="button" tabindex="0" data-toggle="${SETTINGS_SECTIONS.ADVANCED}" aria-expanded="false" aria-label="${getLabel('settings.ariaToggleAdvanced')}" aria-controls="settings-section-${SETTINGS_SECTIONS.ADVANCED}">
                        <span class="settings-section-icon" aria-hidden="true">${getIcon('flask')}</span>
                        <span>${getLabel('settings.advanced')}</span>
                        <span class="settings-section-toggle" aria-hidden="true">▼</span>
                    </div>
                    <div class="settings-section-content" id="settings-section-${SETTINGS_SECTIONS.ADVANCED}">
                        <label class="settings-option">
                            <span class="toggle-switch">
                                <input type="checkbox" id="toggle-debug-mode" name="toggle-debug-mode" aria-describedby="toggle-debug-mode-desc">
                                <span class="toggle-slider"></span>
                            </span>
                            <span class="settings-option-text"><span>${getLabel('settings.debugMode')}</span><span class="settings-desc" id="toggle-debug-mode-desc">${getLabel('settings.debugModeDesc')}</span></span>
                        </label>
                        <button aria-describedby="open-testing-modal-desc" id="open-testing-modal" class="btn btn-secondary settings-btn"><span class="icon" aria-hidden="true">${getIcon('bug')}</span> ${getLabel('settings.diagnostics')}</button>
                        <p class="settings-desc settings-btn-desc" id="open-testing-modal-desc">${getLabel('settings.diagnosticsDesc')}</p>
                        <button aria-describedby="check-for-updates-desc" id="${DOM_IDS.CHECK_FOR_UPDATES}" class="btn btn-secondary settings-btn"><span class="icon" aria-hidden="true">${getIcon('sync-alt')}</span> ${getLabel('settings.checkUpdates')}</button>
                        <p class="settings-desc settings-btn-desc" id="check-for-updates-desc">${getLabel('settings.checkUpdatesDesc')}</p>
                        <button aria-describedby="try-lite-version-desc" id="try-lite-version" class="btn btn-secondary settings-btn"><span class="icon" aria-hidden="true">${getIcon('mobile-alt')}</span> ${getLabel('settings.tryLite')}</button>
                        <p class="settings-desc settings-btn-desc" id="try-lite-version-desc">${getLabel('settings.tryLiteDesc')}</p>
                        <button aria-describedby="factory-reset-desc" id="factory-reset" class="btn btn-danger settings-btn factory-reset-btn"><span class="icon" aria-hidden="true">${getIcon('exclamation-triangle')}</span> ${getLabel('settings.factoryReset')}</button>
                        <p class="settings-desc settings-btn-desc" id="factory-reset-desc">${getLabel('settings.factoryResetDesc')}</p>
                    </div>
                </div>

                <!-- Version -->
                <div class="settings-footer">
                    <div class="settings-version" id="settings-version-display">v...</div>
                </div>
                </div><!-- end .settings-scroll-area -->
                <button id="close-settings" class="close-bar settings-close-bar">${getLabel('button.close')}</button>
            </div>
        </dialog>
`;
