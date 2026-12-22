/**
 * Text limit — say a field is too long while the user types, not only on submit.
 *
 * Task names are capped at LIMITS.TASK_CHARACTER_INPUT. The add box, the inline
 * rename and the edit dialog checked only when submitted: "A task name can be
 * 100 characters, and nothing says so while you type" (Dec 2026 editorial
 * review). Each now marks the field the moment it goes over and says so once.
 *
 * One helper for the three fields so they cannot drift apart (CLAUDE.md #15).
 * It returns the handler and does not attach it: each caller attaches with its
 * own listener pattern (uiBoot's stored listeners, taskCRUD's cleanup), so the
 * cleanup stays where the caller's other listeners are cleaned up.
 *
 * Statically imported by uiBoot, so this file is boot-critical
 * (service-worker.js BOOT_CRITICAL).
 *
 * @module utils/textLimit
 */

import { DOM_CLASSES } from '../core/constants.js';

/**
 * Build an `input` handler that marks a field over its limit.
 *
 * The marking (DOM_CLASSES.MINICYCLE_INPUT_ERROR and aria-invalid) is applied on
 * every call, so another `input` listener that clears the field's error state
 * (the edit dialog's empty-text one) cannot leave an over-long name unmarked.
 * `onOver` runs only when the text crosses the limit, not on every keystroke
 * past it; going back under and over again says it again.
 *
 * Measured on the trimmed value, the length the validators check.
 *
 * @param {HTMLInputElement} input - The field to watch
 * @param {Object} options
 * @param {number} options.limit - Most characters allowed
 * @param {() => void} [options.onOver] - Called when the text first goes over
 * @returns {() => void} The handler, for an `input` listener
 */
export function createTextLimitCheck(input, { limit, onOver } = {}) {
    let wasOver = false;
    return () => {
        if (!input || !Number.isFinite(limit)) return;
        const isOver = input.value.trim().length > limit;
        if (isOver) {
            input.classList.add(DOM_CLASSES.MINICYCLE_INPUT_ERROR);
            input.setAttribute('aria-invalid', 'true');
        } else if (wasOver) {
            // Only take back what this check put on: a field can be invalid for
            // another reason (the add box after a rejected add).
            input.classList.remove(DOM_CLASSES.MINICYCLE_INPUT_ERROR);
            input.removeAttribute('aria-invalid');
        }
        if (isOver && !wasOver) onOver?.();
        wasOver = isOver;
    };
}
