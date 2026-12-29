/**
 * timeField.js — a time box that follows Time Format.
 *
 * The app's time boxes are native <input type="time">: on a phone that is the
 * system picker (the iPhone's wheel), and it already follows the phone's own
 * 12/24-hour clock. So under Automatic — the default — they are left exactly
 * as they are. When the user chooses 12-hour or 24-hour (Settings → Display →
 * Time Format), a computer's native box would still follow its browser
 * language, so the box is shown as Hour : Minute combo boxes instead
 * (ui/numberCombo.js), with an AM/PM box on a 12-hour clock (Dec 2026).
 *
 * The native input stays in the page, hidden, and stays the one source of the
 * value: every module that reads or sets `input.value` ("HH:MM", or '' for no
 * time) or listens for its input / change events works unchanged. Setting
 * `.value` from code updates the boxes (the instance's value setter is
 * wrapped); a pick in the boxes writes the native value and fires input and
 * change on it.
 *
 * One document listener follows EVENTS.TIME_FORMAT_CHANGED for every enhanced
 * box; a box whose input has left the page is dropped then (and on each
 * enhance), so nothing holds a closed dialog's elements.
 *
 * @module ui/timeField
 */
import { DOM_CLASSES, DOM_SELECTORS, EVENTS, TIME_FORMAT } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { getTimeFormat } from '../utils/timeFormat.js';
import { createNumberCombo } from './numberCombo.js';

/** @type {Map<HTMLInputElement, Object>} enhanced input → its controller */
const fields = new Map();
let listening = false;

const two = (n) => String(n).padStart(2, '0');
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** "HH:MM" → { hour24, minute }, or null for no time. */
function parseValue(value) {
    const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
    if (!match) return null;
    const hour24 = Math.min(23, Math.max(0, Number(match[1])));
    const minute = Math.min(59, Math.max(0, Number(match[2])));
    return { hour24, minute };
}

function prune() {
    for (const [input, field] of fields) {
        if (!input.isConnected) field.destroy();
    }
}

function onFormatChanged() {
    prune();
    fields.forEach(field => field.refresh());
}

/**
 * Make a native time input follow Time Format. Safe to call again on the same
 * input (it only refreshes).
 * @param {HTMLInputElement|null} input - an <input type="time">
 * @returns {{refresh: () => void, focus: (options?: Object) => void, destroy: () => void}|null}
 */
export function enhanceTimeInput(input) {
    if (!input || input.type !== 'time') return null;
    prune();
    if (fields.has(input)) {
        const existing = fields.get(input);
        existing.refresh();
        return existing;
    }
    if (!listening) {
        document.addEventListener(EVENTS.TIME_FORMAT_CHANGED, onFormatChanged);
        listening = true;
    }

    // The input's own prototype (HTMLInputElement's) owns the real value accessor.
    const native = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value');
    const readNative = () => native.get.call(input);

    const box = document.createElement('span');
    box.className = DOM_CLASSES.TIME_FIELD;
    box.setAttribute('role', 'group');
    const label = input.labels && input.labels[0];
    if (label) {
        if (!label.id) label.id = `${input.id || 'time'}-label`;
        box.setAttribute('aria-labelledby', label.id);
    } else if (input.getAttribute('aria-label')) {
        box.setAttribute('aria-label', input.getAttribute('aria-label'));
    }
    box.hidden = true;
    input.after(box);

    let twelve = false;
    let combos = null;

    /** The boxes → the native value, then its events, as a picker would. */
    function writeNative() {
        const h = combos.hour.getValue();
        const m = combos.minute.getValue();
        let next = '';
        if (h !== '') {
            let hour24 = Number(h);
            if (twelve) {
                const pm = combos.period.getValue() === 'PM';
                hour24 = (hour24 % 12) + (pm ? 12 : 0);
            }
            next = `${two(hour24)}:${two(m === '' ? 0 : Number(m))}`;
        }
        if (next === readNative()) return;
        native.set.call(input, next);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    /** The native value → the boxes. */
    function readIntoBoxes() {
        if (!combos) return;
        const parsed = parseValue(readNative());
        if (!parsed) {
            combos.hour.setValue('');
            combos.minute.setValue('');
            if (combos.period) combos.period.setValue('AM');
            return;
        }
        const { hour24, minute } = parsed;
        combos.hour.setValue(twelve ? String((hour24 % 12) || 12) : String(hour24));
        combos.minute.setValue(String(minute));
        if (combos.period) combos.period.setValue(hour24 < 12 ? 'AM' : 'PM');
    }

    function build() {
        if (combos) Object.values(combos).forEach(c => c && c.destroy());
        box.replaceChildren();
        const hours = twelve ? range(1, 12) : range(0, 23);
        const hour = createNumberCombo({
            name: getLabel('timeField.hour'),
            choices: hours.map(h => ({ value: String(h), label: twelve ? String(h) : two(h) })),
            range: { min: hours[0], max: hours[hours.length - 1] },
            onCommit: writeNative
        });
        const minute = createNumberCombo({
            name: getLabel('timeField.minute'),
            choices: range(0, 59).map(m => ({ value: String(m), label: two(m) })),
            range: { min: 0, max: 59 },
            onCommit: writeNative
        });
        const separator = document.createElement('span');
        separator.className = DOM_CLASSES.TIME_FIELD_SEPARATOR;
        separator.setAttribute('aria-hidden', 'true');
        separator.textContent = ':';
        box.append(hour.root, separator, minute.root);
        let period = null;
        if (twelve) {
            period = createNumberCombo({
                name: getLabel('timeField.period'),
                choices: [{ value: 'AM', label: getLabel('timeField.am') }, { value: 'PM', label: getLabel('timeField.pm') }],
                value: 'AM',
                inputMode: 'text',
                onCommit: writeNative
            });
            box.append(period.root);
        }
        combos = { hour, minute, period };
        readIntoBoxes();
    }

    // Code that sets .value ("HH:MM") moves the boxes too.
    Object.defineProperty(input, 'value', {
        configurable: true,
        get: readNative,
        set(next) {
            native.set.call(input, next);
            readIntoBoxes();
        }
    });

    // The label points at the box the user types in, while the boxes show.
    const labelFor = label ? label.htmlFor : '';
    const observer = new MutationObserver(() => {
        if (combos) Object.values(combos).forEach(c => c && c.setDisabled(input.disabled));
    });
    observer.observe(input, { attributes: true, attributeFilter: ['disabled'] });

    const field = {
        /** Focus where the user types: the Hour box while the boxes show, else the native input. */
        focus(options) {
            (combos ? combos.hour.input : input).focus(options);
        },
        refresh() {
            const format = getTimeFormat();
            const custom = format !== TIME_FORMAT.AUTO;
            if (!custom) {
                if (combos) Object.values(combos).forEach(c => c && c.destroy());
                combos = null;
                box.replaceChildren();
                box.hidden = true;
                input.hidden = false;
                if (label) label.htmlFor = labelFor;
                return;
            }
            const wantTwelve = format === TIME_FORMAT.H12;
            if (!combos || wantTwelve !== twelve) {
                twelve = wantTwelve;
                build();
            } else {
                readIntoBoxes();
            }
            Object.values(combos).forEach(c => c && c.setDisabled(input.disabled));
            box.hidden = false;
            input.hidden = true;
            if (label) label.htmlFor = combos.hour.input.id;
        },
        destroy() {
            observer.disconnect();
            if (combos) Object.values(combos).forEach(c => c && c.destroy());
            combos = null;
            delete input.value;           // the prototype's own value property again
            box.remove();
            input.hidden = false;
            if (label) label.htmlFor = labelFor;
            fields.delete(input);
            if (fields.size === 0 && listening) {
                document.removeEventListener(EVENTS.TIME_FORMAT_CHANGED, onFormatChanged);
                listening = false;
            }
        }
    };
    fields.set(input, field);
    field.refresh();
    return field;
}

/** Every native time input under `root` (a dialog, a form) follows Time Format. */
export function enhanceTimeInputs(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll(DOM_SELECTORS.TIME_INPUT).forEach(input => enhanceTimeInput(input));
}
