/**
 * numberCombo.js — a box you can type a number in, or pick one from a list.
 *
 * The ARIA combobox pattern (an editable input with a listbox popup): typing
 * narrows the list to the choices that start with what was typed, ▾ shows them
 * all scrolled to the current one, Arrow keys move through them, Enter or a
 * tap picks one (a swipe scrolls the list), Escape closes the list (and only
 * the list — the dialog it sits in stays open). A value typed and left is
 * kept when it is one of the choices, or a number in range (clamped);
 * anything else goes back.
 *
 * Built for Time Format's hour / minute / AM-PM boxes (ui/timeField.js) and
 * meant for any other number picked this way (the Timer's Set dialog). A
 * static helper, not a manifest module: no DI, no state — it is handed its
 * choices and reports a pick through onCommit.
 *
 * Every listener is on the combo's own elements, except the two on the
 * document while the list is open (a press outside, Escape), and close() and
 * destroy() remove them (CLAUDE.md "Always Clean Up Event Listeners").
 *
 * @module ui/numberCombo
 */
import { DOM_CLASSES } from '../core/constants.js';
import { getLabel } from '../labels/labelResolver.js';
import { createIconElement } from '../utils/icons.js';

let comboCount = 0;

// The list's distance from the box (its CSS top / bottom: var(--space-1)),
// plus a little air, when measuring the room it has.
const LIST_GAP_PX = 8;

/**
 * @param {Object} options
 * @param {Array<{value: string, label: string}>} options.choices - In list order
 * @param {string} options.name - What the box is, for its accessible name ("Hour")
 * @param {string} [options.value] - The starting value (one of the choices' values, or '')
 * @param {{min: number, max: number}} [options.range] - A typed number in this range is kept even when not a listed choice
 * @param {string} [options.inputMode='numeric'] - The keyboard a phone shows
 * @param {(value: string) => void} [options.onCommit] - A value was picked or typed and left
 * @param {() => (Element|null)} [options.keepClear] - Something the open list must not cover (the Edit
 *   timer's Cancel / Set row): the list opens above the box when below it would reach that
 * @returns {{root: HTMLElement, input: HTMLInputElement, getValue: () => string, setValue: (value: string) => void,
 *   setChoices: (choices: Array<{value: string, label: string}>) => void, setDisabled: (disabled: boolean) => void, destroy: () => void}}
 */
export function createNumberCombo({ choices, name, value = '', range = null, inputMode = 'numeric', onCommit = null, keepClear = null }) {
    const id = `number-combo-${++comboCount}`;
    let list = Array.isArray(choices) ? choices.slice() : [];
    let current = String(value ?? '');
    let shown = [];        // the choices the open list shows
    let active = -1;       // the highlighted one in `shown`

    const root = document.createElement('span');
    root.className = DOM_CLASSES.NUMBER_COMBO;

    const input = document.createElement('input');
    input.type = 'text';
    input.id = `${id}-input`;
    input.className = DOM_CLASSES.NUMBER_COMBO_INPUT;
    input.inputMode = inputMode;
    input.autocomplete = 'off';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', `${id}-list`);
    input.setAttribute('aria-label', name);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = DOM_CLASSES.NUMBER_COMBO_TOGGLE;
    toggle.tabIndex = -1;   // the input is the one Tab stop; Arrow Down opens the list from it
    toggle.setAttribute('aria-label', getLabel('timeField.showChoices', { vars: { name } }));
    toggle.setAttribute('aria-controls', `${id}-list`);
    const icon = document.createElement('span');
    icon.className = DOM_CLASSES.ICON;
    icon.setAttribute('aria-hidden', 'true');
    icon.appendChild(createIconElement('chevron-down'));
    toggle.appendChild(icon);

    const listbox = document.createElement('ul');
    listbox.id = `${id}-list`;
    listbox.className = DOM_CLASSES.NUMBER_COMBO_LIST;
    listbox.setAttribute('role', 'listbox');
    listbox.setAttribute('aria-label', name);
    listbox.hidden = true;

    root.append(input, toggle, listbox);

    const labelOf = (v) => {
        const found = list.find(c => c.value === v);
        return found ? found.label : v;
    };
    const isOpen = () => !listbox.hidden;

    function render(filter) {
        const typed = String(filter ?? '').trim().toLowerCase();
        shown = typed === '' ? list.slice() : list.filter(c => c.label.toLowerCase().startsWith(typed)
            || String(Number(c.value)) === typed || c.label.toLowerCase().replace(/^0/, '').startsWith(typed));
        const options = shown.map((c, i) => {
            const li = document.createElement('li');
            li.id = `${id}-opt-${i}`;
            li.className = DOM_CLASSES.NUMBER_COMBO_OPTION;
            li.setAttribute('role', 'option');
            li.setAttribute('aria-selected', String(c.value === current));
            li.dataset.value = c.value;
            li.textContent = c.label;
            return li;
        });
        listbox.replaceChildren(...options);
    }

    function highlight(index) {
        const items = listbox.children;
        if (active >= 0 && items[active]) items[active].classList.remove(DOM_CLASSES.ACTIVE);
        active = shown.length ? Math.max(0, Math.min(index, shown.length - 1)) : -1;
        if (active >= 0) {
            items[active].classList.add(DOM_CLASSES.ACTIVE);
            input.setAttribute('aria-activedescendant', items[active].id);
            items[active].scrollIntoView({ block: 'nearest' });
        } else {
            input.removeAttribute('aria-activedescendant');
        }
    }

    // While the list is open: a press anywhere else closes it, and so does
    // Escape when the box is not focused (▾ tapped with a finger does not
    // focus it, so the box's own blur and keydown are not there to do it).
    // Added on open, removed on close and destroy.
    const onOutsidePointerDown = (e) => {
        if (!(e.target instanceof Node) || !root.contains(e.target)) close();
    };
    const onOutsideKeyDown = (e) => {
        if (e.key !== 'Escape' || document.activeElement === input) return;
        // The list's Escape, as the box's: the dialog it sits in stays open.
        e.preventDefault();
        e.stopPropagation();
        close();
    };
    const listenOutside = (on) => {
        const method = on ? 'addEventListener' : 'removeEventListener';
        document[method]('pointerdown', onOutsidePointerDown, true);
        document[method]('keydown', onOutsideKeyDown, true);
    };

    function open(filter) {
        render(filter);
        if (!isOpen()) listenOutside(true);
        listbox.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        // Above the box when there is no room below it for the list: the
        // window's edge, or what the list must leave clear (keepClear) —
        // the Edit timer's Seconds list used to open over Set, so a click
        // meant for Set picked a number instead (Dec 2026, the owner's report).
        listbox.classList.remove(DOM_CLASSES.NUMBER_COMBO_LIST_UP);
        listbox.style.maxHeight = '';
        const box = root.getBoundingClientRect();
        let floor = window.innerHeight || document.documentElement.clientHeight;
        const clear = typeof keepClear === 'function' ? keepClear() : null;
        if (clear) {
            const r = clear.getBoundingClientRect();
            if (r.top >= box.bottom) floor = Math.min(floor, r.top);
        }
        const roomDown = floor - box.bottom - LIST_GAP_PX;
        const roomUp = box.top - LIST_GAP_PX;
        const need = listbox.offsetHeight;
        if (need > roomDown && roomUp > roomDown) {
            listbox.classList.add(DOM_CLASSES.NUMBER_COMBO_LIST_UP);
            if (clear && need > roomUp) listbox.style.maxHeight = `${Math.floor(roomUp)}px`;
        } else if (clear && need > roomDown) {
            // No room either way: shorter, still clear of it.
            listbox.style.maxHeight = `${Math.floor(roomDown)}px`;
        }
        const at = shown.findIndex(c => c.value === current);
        highlight(at >= 0 && filter === undefined ? at : 0);
    }

    function close() {
        if (!isOpen()) return;
        listenOutside(false);
        listbox.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        active = -1;
    }

    function commit(next) {
        const changed = next !== current;
        current = next;
        input.value = next === '' ? '' : labelOf(next);
        close();
        if (changed && typeof onCommit === 'function') onCommit(next);
    }

    /** What the typed text means: a listed choice, a number in range, or nothing (go back). */
    function resolveTyped(text) {
        const typed = String(text ?? '').trim();
        if (typed === '') return '';
        const lower = typed.toLowerCase();
        const exact = list.find(c => c.label.toLowerCase() === lower || c.value.toLowerCase() === lower);
        if (exact) return exact.value;
        const n = Number.parseInt(typed, 10);
        if (Number.isFinite(n) && range) {
            const clamped = String(Math.max(range.min, Math.min(range.max, n)));
            const listed = list.find(c => Number(c.value) === Number(clamped));
            return listed ? listed.value : clamped;
        }
        const prefix = list.filter(c => c.label.toLowerCase().startsWith(lower));
        return prefix.length === 1 ? prefix[0].value : null;
    }

    const onInput = () => open(input.value);
    const onKeyDown = (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen()) { open(); return; }
            highlight(active + (e.key === 'ArrowDown' ? 1 : -1));
        } else if (e.key === 'Enter') {
            if (!isOpen()) return;
            e.preventDefault();
            const picked = active >= 0 ? shown[active].value : resolveTyped(input.value);
            commit(picked === null ? current : picked);
        } else if (e.key === 'Escape') {
            if (!isOpen()) return;
            // The list's Escape: the dialog the box sits in stays open.
            e.preventDefault();
            e.stopPropagation();
            close();
            input.value = current === '' ? '' : labelOf(current);
        }
    };
    const onBlur = () => {
        const picked = resolveTyped(input.value);
        commit(picked === null ? current : picked);
    };
    // A pick is a TAP on a row: its click. A browser sends none for a swipe
    // the list scrolled by, so a swipe scrolls (Dec 2026: the pointerdown
    // picked, so on a phone a swipe could never scroll), and the list stays
    // open until the click: picked on pointerup, the list closed first and a
    // phone's tap click, aimed a moment later at what was under the finger,
    // landed on the dialog's backdrop and closed the dialog. A press the list
    // scrolled under since still picks nothing. The pointerdown is cancelled,
    // so the box keeps focus: its blur commits the typed text.
    let press = null;   // { scrollTop } of the press in progress
    const optionAt = (target) => (target instanceof Element ? target.closest(`.${DOM_CLASSES.NUMBER_COMBO_OPTION}`) : null);
    const onListPointerDown = (e) => {
        e.preventDefault();
        press = { scrollTop: listbox.scrollTop };
    };
    const onListClick = (e) => {
        const started = press;
        press = null;
        if (started && listbox.scrollTop !== started.scrollTop) return;
        const option = optionAt(e.target);
        if (option) commit(option.dataset.value);
    };
    const onListPointerCancel = () => { press = null; };
    // ▾ opens or closes the list and nothing else. With a mouse the box
    // takes focus too, so the arrow keys work; with a finger it does not:
    // focusing it put the cursor in the box, an iPhone then raised its
    // keyboard over the list, and it took a second tap (Dec 2026). Typing a
    // number is a tap on the box itself.
    const onTogglePointerDown = (e) => {
        e.preventDefault();
        if (input.disabled) return;
        if (isOpen()) close(); else open();
        if (e.pointerType === 'mouse') input.focus();
    };
    const onToggleClick = (e) => {
        // A keyboard or assistive-technology click (no pointer): open as ▾ does.
        if (e.detail === 0) { if (isOpen()) close(); else open(); input.focus(); }
    };

    input.addEventListener('input', onInput);
    input.addEventListener('keydown', onKeyDown);
    input.addEventListener('blur', onBlur);
    listbox.addEventListener('pointerdown', onListPointerDown);
    listbox.addEventListener('click', onListClick);
    listbox.addEventListener('pointercancel', onListPointerCancel);
    toggle.addEventListener('pointerdown', onTogglePointerDown);
    toggle.addEventListener('click', onToggleClick);

    input.value = current === '' ? '' : labelOf(current);

    return {
        root,
        input,
        getValue: () => current,
        setValue(next) {
            current = String(next ?? '');
            input.value = current === '' ? '' : labelOf(current);
            if (isOpen()) render();
        },
        setChoices(next) {
            list = Array.isArray(next) ? next.slice() : [];
            input.value = current === '' ? '' : labelOf(current);
            if (isOpen()) render();
        },
        setDisabled(disabled) {
            input.disabled = !!disabled;
            toggle.disabled = !!disabled;
            if (disabled) close();
        },
        destroy() {
            input.removeEventListener('input', onInput);
            input.removeEventListener('keydown', onKeyDown);
            input.removeEventListener('blur', onBlur);
            listenOutside(false);
            listbox.removeEventListener('pointerdown', onListPointerDown);
            listbox.removeEventListener('click', onListClick);
            listbox.removeEventListener('pointercancel', onListPointerCancel);
            toggle.removeEventListener('pointerdown', onTogglePointerDown);
            toggle.removeEventListener('click', onToggleClick);
            root.remove();
        }
    };
}
