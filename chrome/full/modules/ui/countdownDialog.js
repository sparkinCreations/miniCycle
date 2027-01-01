/**
 * countdownDialog.js — Task Timer's Edit timer dialog: how long a task's
 * countdown (the Timer button) runs.
 *
 * Quick choices (TASK_TIMER_COUNTDOWN_PRESETS) above
 * three boxes, Hours / Minutes / Seconds, each a number combo box
 * (ui/numberCombo.js): type a number, or pick one from its ▾ list. A quick
 * choice fills the boxes; the boxes are what is set. A length of 0:00 is
 * refused with a line that says so.
 *
 * The modal frame the app's question dialogs use (utils/notifications.js
 * showChoiceModal): a native <dialog> opened with showModal() — the browser
 * dims the page through dialog::backdrop, keeps focus inside, and hands it
 * back to the button that opened it on close — with the mini-modal box,
 * a centred title with its icon, and the Cancel / Set pair. Every way out
 * (Cancel, Set, Escape, a click on the backdrop) goes through one settle(),
 * which removes every listener and the combo boxes' own (CLAUDE.md "Always
 * Clean Up Event Listeners").
 *
 * A static helper, not a manifest module: no DI and no state. It is handed
 * the task's name and current length and resolves with the new length; the
 * plugin stores it (task.plugins.taskTimer, utils/pluginData.js).
 *
 * @module ui/countdownDialog
 */
import { DOM_CLASSES, DOM_IDS, LIMITS, MEDIA_QUERIES, TASK_TIMER_COUNTDOWN_PRESETS, UI_TIMEOUTS } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createIconElement } from '../utils/icons.js';
import { createNumberCombo } from './numberCombo.js';

const HOUR = 3600;
const MINUTE = 60;

/** The parts of a length in seconds: { hours, minutes, seconds }. */
export function splitSeconds(total) {
    const whole = Math.max(0, Math.round(Number(total) || 0));
    return { hours: Math.floor(whole / HOUR), minutes: Math.floor((whole % HOUR) / MINUTE), seconds: whole % MINUTE };
}

/** A length as a clock reads it: "5:00", "1:30:00" (Settings → Default Timer Length). */
export function formatLength(total) {
    const { hours, minutes, seconds } = splitSeconds(total);
    const ss = String(seconds).padStart(2, '0');
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}` : `${minutes}:${ss}`;
}

/** A quick choice's name: "5 min", "1 hr". */
export function presetLabel(seconds) {
    return seconds === HOUR
        ? getLabel('plugin.taskTimerHourShort')
        : getLabel('plugin.taskTimerMinutesShort', { vars: { n: String(Math.round(seconds / MINUTE)) } });
}

/** Choices 0..max as the combo boxes list them. */
function numberChoices(max) {
    const out = [];
    for (let n = 0; n <= max; n++) out.push({ value: String(n), label: String(n) });
    return out;
}

/** An element with a class and, optionally, its text (never HTML). */
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

/**
 * Open the dialog.
 * @param {Object} options
 * @param {string} options.taskText - The task's name, shown under the title (as text)
 * @param {number} options.seconds - Its length now
 * @param {string} options.hintKey - The line under the boxes: when the timer goes back to this length
 * @returns {Promise<number|null>} The length chosen, in seconds, or null when cancelled
 */
export function openCountdownDialog({ taskText = '', seconds = LIMITS.TASK_TIMER_COUNTDOWN_DEFAULT_S, hintKey } = {}) {
    return new Promise(resolve => {
        const start = splitSeconds(seconds);
        const overlay = el('dialog', `${DOM_CLASSES.MINI_MODAL_DIALOG} ${DOM_CLASSES.COUNTDOWN_DIALOG}`);
        overlay.setAttribute('aria-labelledby', DOM_IDS.COUNTDOWN_DIALOG_TITLE);
        const box = el('div', `${DOM_CLASSES.MINI_MODAL_BOX} ${DOM_CLASSES.HAS_CORNER_LOGO}`);
        box.tabIndex = -1;

        const title = el('div', DOM_CLASSES.MINI_MODAL_HEADER);
        title.id = DOM_IDS.COUNTDOWN_DIALOG_TITLE;
        const titleIcon = el('span', DOM_CLASSES.ICON);
        titleIcon.setAttribute('aria-hidden', 'true');
        titleIcon.appendChild(createIconElement('hourglass'));
        title.append(titleIcon, document.createTextNode(` ${getLabel('plugin.taskTimerSetTitle')}`));

        const subtitle = el('div', DOM_CLASSES.COUNTDOWN_TASK, String(taskText || ''));
        subtitle.id = `${DOM_IDS.COUNTDOWN_DIALOG_TITLE}-task`;
        overlay.setAttribute('aria-describedby', subtitle.id);

        // Quick choices.
        const chips = el('div', DOM_CLASSES.COUNTDOWN_CHIPS);
        chips.setAttribute('role', 'group');
        chips.setAttribute('aria-label', getLabel('plugin.taskTimerSetQuick'));
        const chipButtons = TASK_TIMER_COUNTDOWN_PRESETS.map(preset => {
            const chip = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY} ${DOM_CLASSES.COUNTDOWN_CHIP}`, presetLabel(preset));
            chip.type = 'button';
            chip.dataset.countdownPreset = String(preset);
            chips.appendChild(chip);
            return chip;
        });

        // Hours / Minutes / Seconds.
        const fields = el('div', DOM_CLASSES.COUNTDOWN_FIELDS);
        const error = el('div', DOM_CLASSES.COUNTDOWN_ERROR);
        error.setAttribute('role', 'alert');
        const total = () => Number(hours.getValue() || 0) * HOUR + Number(minutes.getValue() || 0) * MINUTE + Number(secs.getValue() || 0);
        const syncChips = () => {
            const now = total();
            // The one that matches the boxes is pressed, drawn as the button
            // system's primary (it has no separate selected look).
            chipButtons.forEach(chip => {
                const pressed = Number(chip.dataset.countdownPreset) === now;
                chip.setAttribute('aria-pressed', String(pressed));
                chip.classList.toggle(DOM_CLASSES.BTN_PRIMARY, pressed);
                chip.classList.toggle(DOM_CLASSES.BTN_SECONDARY, !pressed);
            });
            if (now > 0) error.textContent = '';
        };
        const field = (labelKey, max, value) => {
            const wrap = el('label', DOM_CLASSES.COUNTDOWN_FIELD);
            const name = getLabel(labelKey);
            wrap.appendChild(el('span', DOM_CLASSES.COUNTDOWN_FIELD_LABEL, name));
            const combo = createNumberCombo({
                choices: numberChoices(max), name, value: String(value), range: { min: 0, max }, onCommit: syncChips,
                // An open list must not cover Cancel / Set: a click meant for
                // Set picked a number (Dec 2026). Read when a list opens.
                keepClear: () => buttons
            });
            wrap.appendChild(combo.root);
            fields.appendChild(wrap);
            return combo;
        };
        const maxHours = Math.floor(LIMITS.TASK_TIMER_COUNTDOWN_MAX_S / HOUR);
        const hours = field('plugin.taskTimerHours', maxHours, start.hours);
        const minutes = field('plugin.taskTimerMinutes', 59, start.minutes);
        const secs = field('plugin.taskTimerSeconds', 59, start.seconds);

        const hint = el('div', `${DOM_CLASSES.MINI_MODAL_BODY} ${DOM_CLASSES.COUNTDOWN_HINT}`, hintKey ? getLabel(hintKey) : '');

        const buttons = el('div', DOM_CLASSES.MINI_MODAL_BUTTONS);
        const cancel = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_SECONDARY}`, getLabel('button.cancel'));
        cancel.type = 'button';
        const save = el('button', `${DOM_CLASSES.BTN} ${DOM_CLASSES.BTN_PRIMARY}`, getLabel('plugin.taskTimerSetSave'));
        save.type = 'button';
        buttons.append(cancel, save);

        box.append(title, subtitle, chips, fields, error, hint, buttons);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        syncChips();

        let settled = false;
        let listOpenAtKeydown = false;
        const combos = [hours, minutes, secs];

        const onChip = (event) => {
            const chip = event.target.closest(`[data-countdown-preset]`);
            if (!chip) return;
            const parts = splitSeconds(Number(chip.dataset.countdownPreset));
            hours.setValue(String(parts.hours));
            minutes.setValue(String(parts.minutes));
            secs.setValue(String(parts.seconds));
            syncChips();
        };
        const apply = () => {
            const length = total();
            if (length <= 0) {
                error.textContent = getLabel('plugin.taskTimerSetTooShort');
                hours.input.focus();
                return;
            }
            settle(Math.min(length, LIMITS.TASK_TIMER_COUNTDOWN_MAX_S));
        };
        const onCancelClick = () => settle(null);
        const onEscape = (event) => {
            event.preventDefault();
            settle(null);
        };
        const onBackdrop = (event) => {
            if (event.target === overlay) settle(null);
        };
        // Enter in a box sets the length — unless it picked from that box's
        // open list (read before the combo box handles the key and closes it).
        const onKeydownCapture = (event) => {
            listOpenAtKeydown = event.target instanceof Element && event.target.getAttribute('aria-expanded') === 'true';
        };
        const onKeydown = (event) => {
            if (event.key !== 'Enter' || listOpenAtKeydown) return;
            if (!combos.some(combo => combo.input === event.target)) return;
            event.preventDefault();
            apply();
        };

        chips.addEventListener('click', onChip);
        save.addEventListener('click', apply);
        cancel.addEventListener('click', onCancelClick);
        overlay.addEventListener('cancel', onEscape);
        overlay.addEventListener('click', onBackdrop);
        box.addEventListener('keydown', onKeydownCapture, true);
        box.addEventListener('keydown', onKeydown);
        // With a mouse, the Hours box, to type in; on a touch screen the box
        // itself (tabIndex -1), so the phone does not raise its keyboard over
        // the quick choices before anything was tapped (Dec 2026).
        const typeFirst = typeof window.matchMedia === 'function' && window.matchMedia(MEDIA_QUERIES.HOVER_POINTER).matches;
        const focusTimer = setTimeout(() => (typeFirst ? hours.input : box).focus({ focusVisible: false }), UI_TIMEOUTS.FOCUS_NEXT_TICK);

        function settle(result) {
            if (settled) return;
            settled = true;
            clearTimeout(focusTimer);
            chips.removeEventListener('click', onChip);
            save.removeEventListener('click', apply);
            cancel.removeEventListener('click', onCancelClick);
            overlay.removeEventListener('cancel', onEscape);
            overlay.removeEventListener('click', onBackdrop);
            box.removeEventListener('keydown', onKeydownCapture, true);
            box.removeEventListener('keydown', onKeydown);
            combos.forEach(combo => combo.destroy());
            if (overlay.open) overlay.close();
            overlay.remove();
            resolve(result);
        }

        overlay.showModal();
    });
}
