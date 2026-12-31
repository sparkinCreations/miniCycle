/**
 * TimeFormat Tests
 * Tests for Settings → Display → Time Format (Dec 2026):
 * - modules/utils/timeFormat.js — the one formatter every shown time goes through
 * - modules/ui/numberCombo.js — a number you type or pick from a list
 * - modules/ui/timeField.js — a native time box that follows the setting
 */
import { createProtectedTest } from './testHelpers.js';

export async function runTimeFormatTests(resultsDiv) {
    const cacheBuster = window.testCacheBuster || Date.now();
    const tf = await import(`../modules/utils/timeFormat.js?v=${cacheBuster}`);
    const { createNumberCombo } = await import(`../modules/ui/numberCombo.js?v=${cacheBuster}`);
    const { enhanceTimeInput } = await import(`../modules/ui/timeField.js?v=${cacheBuster}`);
    const { TIME_FORMAT, EVENTS } = await import(`../modules/core/constants.js?v=${cacheBuster}`);

    resultsDiv.innerHTML = '<h2>TimeFormat Tests</h2><h3>Running tests...</h3>';
    let passed = { count: 0 }, total = { count: 0 };
    const test = createProtectedTest(resultsDiv, passed, total);

    const root = document.documentElement;
    const startFormat = root.dataset.timeFormat;
    const restore = () => { if (startFormat === undefined) delete root.dataset.timeFormat; else root.dataset.timeFormat = startFormat; };
    // Intl joins the time and AM/PM with a (narrow) no-break space.
    const plain = (text) => String(text).replace(/[\u00a0\u202f]/g, ' ');
    const type = (input, text) => { input.value = text; input.dispatchEvent(new Event('input', { bubbles: true })); };
    const key = (input, k) => input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

    // ── The formatter ────────────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">🕐 utils/timeFormat.js</h4>';

    await test('the stored choice: 12h and 24h kept, anything else (and nothing) is Automatic', () => {
        if (tf.getStoredTimeFormat({ settings: { timeFormat: '24h' } }) !== TIME_FORMAT.H24) throw new Error('24h');
        if (tf.getStoredTimeFormat({ settings: { timeFormat: '12h' } }) !== TIME_FORMAT.H12) throw new Error('12h');
        for (const value of [undefined, 'military', 24, null]) {
            if (tf.getStoredTimeFormat({ settings: { timeFormat: value } }) !== TIME_FORMAT.AUTO) throw new Error(`${value} is not Automatic`);
        }
        if (tf.getStoredTimeFormat(null) !== TIME_FORMAT.AUTO) throw new Error('no state');
    });

    await test('applyTimeFormat sets <html data-time-format> and says so once, only when it changed', () => {
        const seen = [];
        const onChange = (e) => seen.push(e.detail.format);
        document.addEventListener(EVENTS.TIME_FORMAT_CHANGED, onChange);
        try {
            delete root.dataset.timeFormat;
            if (tf.applyTimeFormat('24h') !== true) throw new Error('first apply reported no change');
            if (root.dataset.timeFormat !== '24h' || tf.getTimeFormat() !== '24h') throw new Error('not applied');
            if (tf.applyTimeFormat('24h') !== false) throw new Error('the same value reported a change');
            tf.applyTimeFormat('nonsense');
            if (tf.getTimeFormat() !== TIME_FORMAT.AUTO) throw new Error('an unknown value is not Automatic');
            if (seen.join() !== '24h,auto') throw new Error(`events: ${seen.join()}`);
        } finally {
            document.removeEventListener(EVENTS.TIME_FORMAT_CHANGED, onChange);
            restore();
        }
    });

    await test('12-hour and 24-hour write the same moment their own way (midnight, noon, evening)', () => {
        try {
            root.dataset.timeFormat = '12h';
            const twelve = [[0, 0], [12, 0], [18, 5]].map(([h, m]) => plain(tf.formatClockTime(h, m))).join(' | ');
            if (twelve !== '12:00 AM | 12:00 PM | 6:05 PM') throw new Error(`12h: ${twelve}`);
            root.dataset.timeFormat = '24h';
            const day = [[0, 0], [12, 0], [18, 5]].map(([h, m]) => tf.formatClockTime(h, m)).join(' | ');
            if (day !== '00:00 | 12:00 | 18:05') throw new Error(`24h: ${day}`);
            if (!tf.uses24Hour('24h') || tf.uses24Hour('12h')) throw new Error('uses24Hour');
        } finally { restore(); }
    });

    await test('a date with its time keeps the date and follows the clock', () => {
        try {
            const when = new Date(2026, 11, 28, 13, 30);
            root.dataset.timeFormat = '24h';
            const day = tf.formatDateTime(when, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
            if (!day.includes('13:30') || !day.includes('28')) throw new Error(`24h: ${day}`);
            root.dataset.timeFormat = '12h';
            const twelve = plain(tf.formatDateTime(when, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
            if (!twelve.includes('1:30 PM') || !twelve.includes('28')) throw new Error(`12h: ${twelve}`);
        } finally { restore(); }
    });

    await test('Automatic is the locale\'s own clock (what Intl writes with no hour cycle)', () => {
        try {
            delete root.dataset.timeFormat;
            const own = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2026, 0, 1, 18, 5));
            if (tf.formatClockTime(18, 5) !== own) throw new Error(`${tf.formatClockTime(18, 5)} vs ${own}`);
        } finally { restore(); }
    });

    // ── The combo box ────────────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">🔢 ui/numberCombo.js</h4>';

    const minutes = Array.from({ length: 60 }, (_, i) => ({ value: String(i), label: String(i).padStart(2, '0') }));
    const mount = (options) => {
        const combo = createNumberCombo(options);
        document.body.appendChild(combo.root);
        return combo;
    };

    await test('it is a named combobox with a ▾ that controls its list', () => {
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        try {
            const { input } = combo;
            if (input.getAttribute('role') !== 'combobox' || input.getAttribute('aria-label') !== 'Minute') throw new Error('not a named combobox');
            if (input.value !== '15') throw new Error(`shows ${input.value}`);
            const toggle = combo.root.querySelector('button');
            const list = combo.root.querySelector('[role="listbox"]');
            if (!toggle.getAttribute('aria-label') || toggle.getAttribute('aria-controls') !== list.id) throw new Error('▾ unnamed or unlinked');
            if (!list.hidden || input.getAttribute('aria-expanded') !== 'false') throw new Error('list open at start');
        } finally { combo.destroy(); }
    });

    await test('typing narrows the list; Arrow Down and Enter pick; the pick is reported once', () => {
        const picks = [];
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 }, onCommit: (v) => picks.push(v) });
        try {
            const { input } = combo;
            type(input, '3');
            const shown = [...combo.root.querySelectorAll('[role="option"]')].map(o => o.textContent);
            if (shown.join() !== '03,30,31,32,33,34,35,36,37,38,39') throw new Error(`shown: ${shown.join()}`);
            if (input.getAttribute('aria-expanded') !== 'true') throw new Error('not expanded');
            key(input, 'ArrowDown');
            key(input, 'Enter');
            if (combo.getValue() !== '30' || input.value !== '30') throw new Error(`picked ${combo.getValue()}`);
            if (picks.join() !== '30') throw new Error(`reported ${picks.join()}`);
            if (!combo.root.querySelector('[role="listbox"]').hidden) throw new Error('list stayed open');
        } finally { combo.destroy(); }
    });

    await test('a typed number left in the box is kept, clamped to the range; nonsense goes back', () => {
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        try {
            const { input } = combo;
            input.focus();
            type(input, '75');
            input.blur();
            if (combo.getValue() !== '59') throw new Error(`75 → ${combo.getValue()}`);
            input.focus();
            type(input, 'abc');
            input.blur();
            if (combo.getValue() !== '59' || input.value !== '59') throw new Error(`nonsense → ${combo.getValue()} / ${input.value}`);
        } finally { combo.destroy(); }
    });

    await test('Escape closes only the list: the dialog it sits in stays open', () => {
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        const combo = createNumberCombo({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        dialog.appendChild(combo.root);
        try {
            dialog.showModal();
            const { input } = combo;
            input.focus();
            key(input, 'ArrowDown');
            if (combo.root.querySelector('[role="listbox"]').hidden) throw new Error('did not open');
            const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            input.dispatchEvent(escape);
            if (!escape.defaultPrevented) throw new Error('Escape not kept from the dialog');
            if (!combo.root.querySelector('[role="listbox"]').hidden) throw new Error('list still open');
            if (!dialog.open) throw new Error('the dialog closed');
        } finally { combo.destroy(); dialog.close(); dialog.remove(); }
    });

    // A phone's list: a tap on a row picks it, a swipe scrolls (Dec 2026:
    // the first touch of a swipe picked the row under the finger, so the
    // Set timer's lists could never be scrolled on an iPhone).
    const pointer = (el, type, x, y, id = 7) => el.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y
    }));
    const openList = (combo) => {
        key(combo.input, 'ArrowDown');
        const list = combo.root.querySelector('[role="listbox"]');
        if (list.hidden) throw new Error('did not open');
        return list;
    };
    const row = (combo, value) => combo.root.querySelector(`[role="option"][data-value="${value}"]`);

    // A tap is what the browser sends a click for; a swipe gets none.
    const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    await test('a tap on a row picks it, on its click and not the touch or the lift — the list stays open until then', () => {
        const picks = [];
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 }, onCommit: (v) => picks.push(v) });
        try {
            const list = openList(combo);
            const r = row(combo, '20');
            pointer(r, 'pointerdown', 50, 100);
            pointer(r, 'pointerup', 53, 104);
            if (picks.length || combo.getValue() !== '15') throw new Error(`picked before the click: ${combo.getValue()}`);
            if (list.hidden) throw new Error('the list closed before the click (a phone\'s tap click then lands behind it)');
            click(r);
            if (combo.getValue() !== '20' || picks.join() !== '20') throw new Error(`tap gave ${combo.getValue()} (${picks.join()})`);
            if (!list.hidden) throw new Error('the list stayed open after the pick');
        } finally { combo.destroy(); }
    });

    await test('a swipe across the rows picks nothing', () => {
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        try {
            openList(combo);
            pointer(row(combo, '20'), 'pointerdown', 50, 200);
            pointer(row(combo, '17'), 'pointerup', 50, 120);   // a swipe: no click follows
            if (combo.getValue() !== '15') throw new Error(`a swipe picked ${combo.getValue()}`);
            if (combo.root.querySelector('[role="listbox"]').hidden) throw new Error('a swipe closed the list');
        } finally { combo.destroy(); }
    });

    await test('a touch the list scrolled under, or that the browser took for a scroll, picks nothing', () => {
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        try {
            const list = openList(combo);
            list.style.maxHeight = '80px';      // so it can scroll here (this page has no forms.css)
            list.style.overflowY = 'auto';
            list.style.display = 'block';
            list.scrollTop = 0;
            pointer(row(combo, '2'), 'pointerdown', 50, 100);
            list.scrollTop = 40;
            if (list.scrollTop === 0) throw new Error('setup: the list did not scroll');
            click(row(combo, '2'));
            if (combo.getValue() !== '15') throw new Error(`picked ${combo.getValue()} after the list scrolled`);
            pointer(row(combo, '3'), 'pointerdown', 50, 100);
            pointer(row(combo, '3'), 'pointercancel', 50, 100);
            if (combo.getValue() !== '15') throw new Error(`picked ${combo.getValue()} after pointercancel`);
        } finally { combo.destroy(); }
    });

    await test('a touch keeps the box focused (its blur would commit the typed text)', () => {
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        try {
            openList(combo);
            const down = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: 1, clientY: 1 });
            row(combo, '20').dispatchEvent(down);
            if (!down.defaultPrevented) throw new Error('the touch was not cancelled');
        } finally { combo.destroy(); }
    });

    await test('▾ tapped with a finger opens the list without putting the cursor in the box; with a mouse the box takes focus', () => {
        const combo = mount({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        try {
            const toggle = combo.root.querySelector('button');
            const list = combo.root.querySelector('[role="listbox"]');
            document.body.focus();
            pointer(toggle, 'pointerdown', 5, 5);
            if (list.hidden) throw new Error('the tap did not open the list');
            if (document.activeElement === combo.input) throw new Error('the tap focused the box (an iPhone raises its keyboard over the list)');
            pointer(toggle, 'pointerdown', 5, 5);
            if (!list.hidden) throw new Error('a second tap did not close it');
            toggle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse' }));
            if (list.hidden || document.activeElement !== combo.input) throw new Error('with a mouse the box should open and take focus, for the arrow keys');
        } finally { combo.destroy(); }
    });

    await test('opened by a tap, the list closes on a press outside, and on Escape without closing its dialog', () => {
        const dialog = document.createElement('dialog');
        document.body.appendChild(dialog);
        const combo = createNumberCombo({ name: 'Minute', choices: minutes, value: '15', range: { min: 0, max: 59 } });
        dialog.appendChild(combo.root);
        const outside = document.createElement('p');
        dialog.appendChild(outside);
        try {
            dialog.showModal();
            combo.input.blur();   // a tap on ▾ leaves the box unfocused (showModal had focused it)
            const toggle = combo.root.querySelector('button');
            const list = combo.root.querySelector('[role="listbox"]');
            pointer(toggle, 'pointerdown', 5, 5);
            pointer(row(combo, '20'), 'pointerdown', 5, 40);
            if (list.hidden) throw new Error('a press on a row closed the list before its tap');
            pointer(outside, 'pointerdown', 5, 300);
            if (!list.hidden) throw new Error('a press outside left it open');
            if (combo.getValue() !== '15') throw new Error('closing picked something');
            pointer(toggle, 'pointerdown', 5, 5);
            const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            document.body.dispatchEvent(escape);
            if (!list.hidden) throw new Error('Escape left it open');
            if (!escape.defaultPrevented || !dialog.open) throw new Error('Escape closed the dialog too');
            const later = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            document.body.dispatchEvent(later);
            if (later.defaultPrevented) throw new Error('with the list closed, Escape is the dialog\'s again (the listener stayed)');
        } finally { combo.destroy(); dialog.close(); dialog.remove(); }
    });

    // Dec 2026: the Edit timer's Seconds list opened over Set, so a click
    // meant for Set picked 51 instead. keepClear names what the list must not
    // cover; measured with the app's own stylesheets, loaded for the test.
    const withComboCss = async (fn) => {
        const links = ['../styles/base/variables.css', '../styles/components/forms.css'].map(href => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = href;
            document.head.appendChild(link);
            return new Promise(resolve => { link.onload = link.onerror = () => resolve(link); });
        });
        const loaded = await Promise.all(links);
        try { return await fn(); } finally { loaded.forEach(link => link.remove()); }
    };
    const keepClearRig = (comboTop, rowGap) => {
        const stage = document.createElement('div');
        Object.assign(stage.style, { position: 'fixed', left: '20px', top: `${comboTop}px`, width: '300px' });
        const row = document.createElement('div');
        Object.assign(row.style, { height: '44px', marginTop: `${rowGap}px` });
        const combo = createNumberCombo({ name: 'Seconds', choices: minutes, value: '0', range: { min: 0, max: 59 }, keepClear: () => row });
        stage.append(combo.root, row);
        document.body.appendChild(stage);
        return { stage, row, combo, list: combo.root.querySelector('[role="listbox"]') };
    };
    const overlaps = (a, b) => { const r1 = a.getBoundingClientRect(); const r2 = b.getBoundingClientRect(); return r1.bottom > r2.top && r1.top < r2.bottom; };

    await test('keepClear: the open list goes above the box rather than over the button row', async () => {
        await withComboCss(async () => {
            const rig = keepClearRig(Math.round(innerHeight / 2), 40);
            try {
                type(rig.combo.input, '5');
                if (rig.list.hidden) throw new Error('setup: the list should be open');
                if (overlaps(rig.list, rig.row)) throw new Error('the list covers the button row');
                if (!rig.list.classList.contains('number-combo-list--up')) throw new Error('expected the list above the box');
                if (rig.list.getBoundingClientRect().bottom > rig.combo.root.getBoundingClientRect().top) throw new Error('the list should end above the box');
            } finally { rig.combo.destroy(); rig.stage.remove(); }
        });
    });

    await test('keepClear: with no room above either, the list is shortened to stay clear', async () => {
        await withComboCss(async () => {
            const rig = keepClearRig(40, 120);
            try {
                type(rig.combo.input, '5');
                if (overlaps(rig.list, rig.row)) throw new Error('the list covers the button row');
                if (!rig.list.style.maxHeight) throw new Error('expected a shortened list');
                key(rig.combo.input, 'Escape');
                type(rig.combo.input, '');
                rig.stage.style.top = `${Math.round(innerHeight / 2)}px`;
                type(rig.combo.input, '5');
                if (rig.list.style.maxHeight) throw new Error('the shortened height should not stick once there is room');
            } finally { rig.combo.destroy(); rig.stage.remove(); }
        });
    });

    await test('without keepClear the list still opens below when the window has room', async () => {
        await withComboCss(async () => {
            const stage = document.createElement('div');
            Object.assign(stage.style, { position: 'fixed', left: '20px', top: '40px' });
            const combo = createNumberCombo({ name: 'Minute', choices: minutes, value: '0', range: { min: 0, max: 59 } });
            stage.appendChild(combo.root);
            document.body.appendChild(stage);
            try {
                type(combo.input, '5');
                const list = combo.root.querySelector('[role="listbox"]');
                if (list.classList.contains('number-combo-list--up') || list.style.maxHeight) throw new Error('should open below, full height');
            } finally { combo.destroy(); stage.remove(); }
        });
    });

    await test('destroy removes it from the page', () => {
        const combo = mount({ name: 'Minute', choices: minutes });
        combo.destroy();
        if (combo.root.isConnected) throw new Error('still in the page');
    });

    // ── The time field ───────────────────────────────────────────────────────
    resultsDiv.innerHTML += '<h4 class="test-section">⌚ ui/timeField.js</h4>';

    const timeBox = (value = '') => {
        const wrap = document.createElement('div');
        wrap.innerHTML = '<label for="tf-test-time">Time</label><input type="time" id="tf-test-time">';
        document.body.appendChild(wrap);
        const input = wrap.querySelector('input');
        input.value = value;
        return { wrap, input };
    };

    await test('Automatic: the native time box is left as it is', () => {
        const { wrap, input } = timeBox('14:30');
        try {
            delete root.dataset.timeFormat;
            const field = enhanceTimeInput(input);
            if (input.hidden) throw new Error('native box hidden');
            if (!wrap.querySelector('.time-field').hidden) throw new Error('boxes showing');
            field.destroy();
        } finally { wrap.remove(); restore(); }
    });

    await test('24-hour: Hour : Minute boxes stand in, reading and writing the same "HH:MM" value', () => {
        const { wrap, input } = timeBox('14:30');
        const events = [];
        input.addEventListener('change', () => events.push(input.value));
        try {
            root.dataset.timeFormat = '24h';
            const field = enhanceTimeInput(input);
            const boxes = [...wrap.querySelectorAll('.time-field [role="combobox"]')];
            if (!input.hidden || boxes.length !== 2) throw new Error(`hidden ${input.hidden}, ${boxes.length} boxes`);
            if (boxes.map(b => b.value).join(':') !== '14:30') throw new Error(`boxes ${boxes.map(b => b.value).join(':')}`);
            if (wrap.querySelector('label').htmlFor !== boxes[0].id) throw new Error('the label does not point at Hour');
            boxes[0].focus(); type(boxes[0], '9'); boxes[0].blur();
            if (input.value !== '09:30') throw new Error(`value ${input.value}`);
            if (events.join() !== '09:30') throw new Error(`change events ${events.join()}`);
            input.value = '07:05';                      // code that sets the value moves the boxes
            if (boxes.map(b => b.value).join(':') !== '07:05') throw new Error(`after set: ${boxes.map(b => b.value).join(':')}`);
            field.destroy();
            if (input.hidden || wrap.querySelector('.time-field')) throw new Error('destroy left the boxes');
            input.value = '08:00';
            if (input.value !== '08:00') throw new Error('the native value accessor was not given back');
        } finally { wrap.remove(); restore(); }
    });

    await test('12-hour: an AM/PM box too; 12 AM is midnight and 12 PM is noon', () => {
        const { wrap, input } = timeBox('00:15');
        try {
            root.dataset.timeFormat = '12h';
            const field = enhanceTimeInput(input);
            const [hour, minute, period] = [...wrap.querySelectorAll('.time-field [role="combobox"]')];
            if (!period) throw new Error('no AM/PM box');
            if (`${hour.value}:${minute.value} ${period.value}` !== '12:15 AM') throw new Error(`shows ${hour.value}:${minute.value} ${period.value}`);
            period.focus(); type(period, 'PM'); period.blur();
            if (input.value !== '12:15') throw new Error(`12:15 PM → ${input.value}`);
            hour.focus(); type(hour, '6'); hour.blur();
            if (input.value !== '18:15') throw new Error(`6:15 PM → ${input.value}`);
            field.destroy();
        } finally { wrap.remove(); restore(); }
    });

    await test('changing Time Format while a box is on screen swaps it: 24-hour → 12-hour → Automatic', () => {
        const { wrap, input } = timeBox('18:45');
        try {
            tf.applyTimeFormat('24h');
            const field = enhanceTimeInput(input);
            if (wrap.querySelectorAll('.time-field [role="combobox"]').length !== 2) throw new Error('24h boxes');
            tf.applyTimeFormat('12h');
            const twelve = [...wrap.querySelectorAll('.time-field [role="combobox"]')].map(b => b.value).join(' ');
            if (twelve !== '6 45 PM') throw new Error(`12h boxes: ${twelve}`);
            tf.applyTimeFormat('auto');
            if (input.hidden || !wrap.querySelector('.time-field').hidden) throw new Error('Automatic did not give the native box back');
            if (input.value !== '18:45') throw new Error(`value ${input.value}`);
            field.destroy();
        } finally { wrap.remove(); restore(); }
    });

    await test('a disabled time box disables its boxes', async () => {
        const { wrap, input } = timeBox('10:00');
        try {
            root.dataset.timeFormat = '24h';
            const field = enhanceTimeInput(input);
            input.disabled = true;
            await new Promise(resolve => setTimeout(resolve, 0));   // the MutationObserver
            const boxes = [...wrap.querySelectorAll('.time-field [role="combobox"]')];
            if (!boxes.every(b => b.disabled)) throw new Error('boxes still enabled');
            field.destroy();
        } finally { wrap.remove(); restore(); }
    });

    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed</h3>`;
    return { passed: passed.count, total: total.count };
}
