/**
 * 🧪 TaskValidation Tests
 * Tests for task input validation and sanitization
 *
 * Updated for Phase 3 DI Pattern - direct module imports
 */

import {
    setupTestEnvironment,
    createProtectedTest,
    createMockSanitizeInput
} from './testHelpers.js';

// Direct import from module (not via appContext which may not be populated)
import {
    TaskValidator,
    initTaskValidator
} from '../modules/task/taskValidation.js';
import { LIMITS } from '../modules/core/constants.js';
import { GlobalUtils } from '../modules/utils/globalUtils.js';

export async function runTaskValidationTests(resultsDiv) {
    resultsDiv.innerHTML = '<h2>🔒 TaskValidation Tests</h2><h3>Setting up mocks...</h3>';

    // =====================================================
    // Use shared testHelpers for comprehensive mock setup
    // =====================================================
    const env = await setupTestEnvironment();

    // Create mock sanitizeInput for tests
    const mockSanitizeInput = createMockSanitizeInput();

    resultsDiv.innerHTML = '<h2>🔒 TaskValidation Tests</h2><h3>Running tests...</h3>';

    let passed = { count: 0 };
    let total = { count: 0 };

    // Use shared test helper with data protection
    const test = createProtectedTest(resultsDiv, passed, total);

    // ============================================
    // 📦 MODULE LOADING TESTS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">📦 Module Loading</h4>';

    await test('TaskValidator class is defined', () => {
        if (typeof TaskValidator === 'undefined') {
            throw new Error('TaskValidator class not found');
        }
    });

    await test('TaskValidator class is imported from module', () => {
        if (typeof TaskValidator !== 'function') {
            throw new Error('TaskValidator not available from module import');
        }
    });

    await test('initTaskValidator is available as ES6 export', () => {
        // initTaskValidator is ES6 export from taskValidation module
        if (typeof initTaskValidator !== 'function') {
            throw new Error('initTaskValidator not available from module import');
        }
    });

    await test('validateAndSanitizeTaskInput function is available', () => {
        // Phase 2: May be on window or available as module export
        if (typeof window.validateAndSanitizeTaskInput !== 'function' && typeof validateAndSanitizeTaskInput !== 'function') {
            throw new Error('validateAndSanitizeTaskInput not found');
        }
    });

    // ============================================
    // 🔧 INITIALIZATION TESTS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🔧 Initialization</h4>';

    await test('throws error without required sanitizeInput dependency', () => {
        // Phase 2: sanitizeInput is now REQUIRED (no window.* fallback)
        let threwError = false;
        try {
            const validator = new TaskValidator();
        } catch (e) {
            threwError = true;
            if (!e.message.includes('sanitizeInput')) {
                throw new Error(`Expected error about sanitizeInput, got: ${e.message}`);
            }
        }
        if (!threwError) {
            throw new Error('Expected TaskValidator to throw without sanitizeInput');
        }
    });

    await test('creates instance with required sanitizeInput dependency', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input
        });

        if (!validator) {
            throw new Error('Failed to create TaskValidator instance');
        }

        if (!validator.deps) {
            throw new Error('Dependencies not initialized');
        }
    });

    await test('creates instance with custom dependencies', () => {
        const mockSanitize = (input) => input.replace(/[<>]/g, '');
        const mockNotification = (msg) => console.log(msg);

        const validator = new TaskValidator({
            sanitizeInput: mockSanitize,
            showNotification: mockNotification
        });

        if (!validator) {
            throw new Error('Failed to create instance with dependencies');
        }

        if (validator.deps.sanitizeInput !== mockSanitize) {
            throw new Error('Custom sanitizeInput dependency not set');
        }
    });


    await test('character limit comes from LIMITS, not a hardcoded number', () => {
        // Was `TASK_LIMIT = 100` hardcoded here while the .mcyc importer enforced
        // LIMITS.TASK_CHARACTER (500), and coreBoot had a THIRD TASK_LIMIT meaning
        // tasks-per-cycle. Pin the source, not the value, so raising the constant
        // doesn't require editing a magic number in two places.
        const validator = new TaskValidator({ sanitizeInput: (input) => input });

        if (validator.TASK_CHAR_LIMIT !== LIMITS.TASK_CHARACTER_INPUT) {
            throw new Error(`expected LIMITS.TASK_CHARACTER_INPUT (${LIMITS.TASK_CHARACTER_INPUT}), got ${validator.TASK_CHAR_LIMIT}`);
        }
        if (validator.TASK_LIMIT !== undefined) {
            throw new Error('TASK_LIMIT was renamed to TASK_CHAR_LIMIT — it collided with the per-cycle limit');
        }
    });

    await test('uninitialized fallback still clamps length and strips control characters', async () => {
        // The fallback deliberately does NOT HTML-escape (that corrupted text —
        // "Fix #43"), but it also used to drop sanitizeInput AND the character
        // limit, so unbounded text with control chars could reach storage.
        const mod = await import(`../modules/task/taskValidation.js?v=${window.testCacheBuster || Date.now()}`);
        const raw = 'a'.repeat(LIMITS.TASK_CHARACTER_INPUT + 50) + '\u0000\u0007 bad';
        const out = mod.validateAndSanitizeTaskInput(raw);

        if (out === null) throw new Error('valid text must not be dropped by the fallback');
        if (out.length > LIMITS.TASK_CHARACTER_INPUT) {
            throw new Error(`fallback must clamp to ${LIMITS.TASK_CHARACTER_INPUT}, got ${out.length}`);
        }
        if (/[\u0000-\u001F\u007F]/.test(out)) throw new Error('control characters survived the fallback');
    });

    // ============================================
    // ✅ VALIDATION LOGIC TESTS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">✅ Validation Logic</h4>';

    await test('rejects non-string input', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input
        });

        const result = validator.validateAndSanitizeTaskInput(123);

        if (result !== null) {
            throw new Error('Should return null for non-string input');
        }
    });

    await test('rejects null input', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input
        });

        const result = validator.validateAndSanitizeTaskInput(null);

        if (result !== null) {
            throw new Error('Should return null for null input');
        }
    });

    await test('rejects undefined input', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input
        });

        const result = validator.validateAndSanitizeTaskInput(undefined);

        if (result !== null) {
            throw new Error('Should return null for undefined input');
        }
    });

    await test('trims whitespace from input', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input
        });

        const result = validator.validateAndSanitizeTaskInput('  test task  ');

        if (result !== 'test task') {
            throw new Error(`Expected 'test task', got '${result}'`);
        }
    });

    await test('rejects empty string', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input.trim()
        });

        const result = validator.validateAndSanitizeTaskInput('');

        if (result !== null) {
            throw new Error('Should return null for empty string');
        }
    });

    await test('rejects whitespace-only string', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input.trim()
        });

        const result = validator.validateAndSanitizeTaskInput('   ');

        if (result !== null) {
            throw new Error('Should return null for whitespace-only string');
        }
    });

    await test('enforces character limit (100 chars)', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input,
            showNotification: () => {} // Mock notification
        });

        const longText = 'a'.repeat(150); // Over 100 char limit
        const result = validator.validateAndSanitizeTaskInput(longText);

        if (result !== null) {
            throw new Error('Should reject text over 100 characters');
        }
    });

    await test('accepts text exactly at limit (100 chars)', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input,
            showNotification: () => {}
        });

        const exactText = 'a'.repeat(100); // Exactly 100 chars
        const result = validator.validateAndSanitizeTaskInput(exactText);

        if (result !== exactText) {
            throw new Error('Should accept text exactly at 100 character limit');
        }
    });

    await test('accepts text under limit (50 chars)', () => {
        const validator = new TaskValidator({
            sanitizeInput: (input) => input
        });

        const shortText = 'Short task';
        const result = validator.validateAndSanitizeTaskInput(shortText);

        if (result !== shortText) {
            throw new Error('Should accept text under character limit');
        }
    });

    await test('calls sanitizeInput function', () => {
        let sanitizeCalled = false;

        // Faithful mock — mirrors the real GlobalUtils.normalizeText (trim only).
        // A mock must never be more capable than the implementation it replaces.
        const validator = new TaskValidator({
            sanitizeInput: (input) => {
                sanitizeCalled = true;
                return input.trim();
            }
        });

        validator.validateAndSanitizeTaskInput('test<script>');

        if (!sanitizeCalled) {
            throw new Error('Sanitize function should be called');
        }
    });

    await test('preserves HTML markup unchanged (normalize, not escape)', () => {
        // The validator normalizes (trim + length); it does NOT strip or escape HTML.
        // Task text renders via textContent, so escaping at input would double-encode
        // real user data. XSS safety lives at the render sink. See the input-normalizer
        // audit (SECURITY.md v2.336). The old version of this test injected a mock that
        // stripped `<>` and asserted on the stripped output — a fiction that only passed
        // because of its own over-capable mock.
        const validator = new TaskValidator({
            sanitizeInput: (input) => input.trim()   // faithful — mirrors normalizeText
        });

        const result = validator.validateAndSanitizeTaskInput('test<script>alert(1)</script>');

        if (result !== 'test<script>alert(1)</script>') {
            throw new Error(`Expected HTML preserved unchanged, got '${result}'`);
        }
    });

    // ============================================
    // 🛡️ ERROR HANDLING TESTS
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🛡️ Error Handling</h4>';

    await test('throws when sanitizeInput is undefined (correct behavior)', () => {
        // Save and clear window.sanitizeInput to ensure no fallback available
        const savedSanitize = window.sanitizeInput;
        delete window.sanitizeInput;

        try {
            // TaskValidator correctly throws when sanitizeInput is not provided
            // This is expected behavior - sanitizeInput is a required dependency
            let threw = false;
            try {
                new TaskValidator({
                    sanitizeInput: undefined
                });
            } catch (e) {
                threw = true;
                if (!e.message.includes('sanitizeInput')) {
                    throw new Error('Error should mention sanitizeInput');
                }
            }
            if (!threw) {
                throw new Error('Should throw when sanitizeInput undefined');
            }
        } finally {
            // Restore window.sanitizeInput
            if (savedSanitize) {
                window.sanitizeInput = savedSanitize;
            }
        }
    });

    await test('handles sanitizeInput returning null', () => {
        const validator = new TaskValidator({
            sanitizeInput: () => null
        });

        const result = validator.validateAndSanitizeTaskInput('test');

        if (result !== null) {
            throw new Error('Should return null when sanitizeInput returns null');
        }
    });

    await test('handles sanitizeInput returning empty string', () => {
        const validator = new TaskValidator({
            sanitizeInput: () => ''
        });

        const result = validator.validateAndSanitizeTaskInput('test');

        if (result !== null) {
            throw new Error('Should return null when sanitizeInput returns empty string');
        }
    });

    await test('calls showNotification when text too long', () => {
        let notificationCalled = false;
        let notificationMessage = '';

        const validator = new TaskValidator({
            sanitizeInput: (input) => input,
            showNotification: (msg, type) => {
                notificationCalled = true;
                notificationMessage = msg;
            }
        });

        const longText = 'a'.repeat(150);
        validator.validateAndSanitizeTaskInput(longText);

        if (!notificationCalled) {
            throw new Error('Should call showNotification for too-long text');
        }

        if (!notificationMessage.includes('100 characters')) {
            throw new Error('Notification should mention character limit');
        }
    });

    // ============================================
    // ✂️ REAL SANITIZER (regression) — the identity mock above can't catch this
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">✂️ Real sanitizer: limit measured before clamping</h4>';

    await test('REGRESSION: over-limit text is rejected with the REAL clamping sanitizer, not silently truncated', () => {
        // GlobalUtils.sanitizeInput clamps to 100 itself. The validator used to
        // sanitize first and then compare the already-clamped result against
        // the limit — never true — so a 101-char task was silently cut to 100
        // and the "must be 100 characters or less" warning was dead code.
        let notified = null;
        const validator = new TaskValidator({
            sanitizeInput: GlobalUtils.sanitizeInput,
            showNotification: (msg, type) => { notified = { msg, type }; }
        });

        const limit = LIMITS.TASK_CHARACTER_INPUT;
        const result = validator.validateAndSanitizeTaskInput('a'.repeat(limit + 1));

        if (result !== null) {
            throw new Error(`Expected null for ${limit + 1} chars, got ${JSON.stringify(result).slice(0, 40)}… (${result.length} chars) — silent truncation`);
        }
        if (!notified) {
            throw new Error('Expected the char-limit warning to fire');
        }
        if (notified.type !== 'warning' || !notified.msg.includes(String(limit))) {
            throw new Error(`Expected a warning naming the ${limit}-char limit, got ${notified.type}: ${notified.msg}`);
        }
    });

    await test('REGRESSION: exactly-at-limit text still passes with the REAL sanitizer', () => {
        let notified = false;
        const validator = new TaskValidator({
            sanitizeInput: GlobalUtils.sanitizeInput,
            showNotification: () => { notified = true; }
        });

        const limit = LIMITS.TASK_CHARACTER_INPUT;
        const result = validator.validateAndSanitizeTaskInput('b'.repeat(limit));

        if (result === null || result.length !== limit) {
            throw new Error(`Expected ${limit} chars back, got ${result === null ? 'null' : result.length}`);
        }
        if (notified) {
            throw new Error('No warning expected at exactly the limit');
        }
    });

    await test('REGRESSION: surrounding whitespace does not count toward the limit', () => {
        const validator = new TaskValidator({
            sanitizeInput: GlobalUtils.sanitizeInput,
            showNotification: () => {}
        });

        const limit = LIMITS.TASK_CHARACTER_INPUT;
        const result = validator.validateAndSanitizeTaskInput('   ' + 'c'.repeat(limit) + '   ');

        if (result === null || result.length !== limit) {
            throw new Error('Padding-only overflow must be trimmed, not rejected');
        }
    });

    // ============================================
    // 🌐 GLOBAL WRAPPER TESTS (Phase 2)
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">🌐 Global Wrapper (via taskDOM)</h4>';

    await test('window.validateAndSanitizeTaskInput works after taskDOM init', () => {
        // Phase 2: validateAndSanitizeTaskInput comes from taskDOM.js
        // It delegates to the manager's validator which is auto-initialized
        if (typeof window.validateAndSanitizeTaskInput !== 'function') {
            throw new Error('window.validateAndSanitizeTaskInput not available - taskDOM not initialized');
        }

        const result = window.validateAndSanitizeTaskInput('test task');

        if (result !== 'test task') {
            throw new Error(`Expected 'test task', got '${result}'`);
        }
    });

    await test('window.validateAndSanitizeTaskInput trims whitespace', () => {
        if (typeof window.validateAndSanitizeTaskInput !== 'function') {
            throw new Error('window.validateAndSanitizeTaskInput not available');
        }

        const result = window.validateAndSanitizeTaskInput('  test task  ');

        if (result !== 'test task') {
            throw new Error(`Expected 'test task', got '${result}'`);
        }
    });

    // ============================================
    // ⌨️ THE LIMIT WHILE TYPING (utils/textLimit.js)
    // Dec 2026 review: "A task name can be 100 characters, and nothing says so
    // while you type." The add box, inline rename and edit dialog share this.
    // ============================================
    resultsDiv.innerHTML += '<h4 class="test-section">⌨️ The limit while typing</h4>';

    const { createTextLimitCheck } = await import(`../modules/utils/textLimit.js?v=${window.testCacheBuster || Date.now()}`);
    const { DOM_CLASSES: TL_CLASSES } = await import(`../modules/core/constants.js?v=${window.testCacheBuster || Date.now()}`);
    const typed = (limit) => {
        const input = document.createElement('input');
        let said = 0;
        const check = createTextLimitCheck(input, { limit, onOver: () => { said++; } });
        return {
            input,
            said: () => said,
            type: (value) => { input.value = value; check(); },
            marked: () => input.classList.contains(TL_CLASSES.MINICYCLE_INPUT_ERROR) && input.getAttribute('aria-invalid') === 'true'
        };
    };

    await test('REGRESSION: going over the limit marks the field and says so once', () => {
        const f = typed(5);
        f.type('12345');
        if (f.marked() || f.said() !== 0) throw new Error('at the limit is not over it');
        f.type('123456');
        if (!f.marked()) throw new Error('over the limit, the field is not marked');
        if (f.said() !== 1) throw new Error(`expected one warning, got ${f.said()}`);
        f.type('1234567');
        if (f.said() !== 1) throw new Error('every keystroke past the limit repeated the warning');
    });

    await test('back under the limit unmarks it, and going over again says it again', () => {
        const f = typed(5);
        f.type('123456');
        f.type('1234');
        if (f.marked()) throw new Error('still marked under the limit');
        f.type('123456');
        if (f.said() !== 2) throw new Error(`expected a second warning, got ${f.said()}`);
    });

    await test('the trimmed length counts, as the validators measure it', () => {
        const f = typed(5);
        f.type('  12345   ');
        if (f.marked()) throw new Error('surrounding spaces counted toward the limit');
    });

    await test('an error state the check did not set is left alone under the limit', () => {
        const f = typed(5);
        f.input.setAttribute('aria-invalid', 'true');   // e.g. a rejected add
        f.type('123');
        if (f.input.getAttribute('aria-invalid') !== 'true') throw new Error('the check took away an error it did not put on');
    });

    await test('another listener clearing the error each keystroke cannot unmark an over-long name', () => {
        const f = typed(5);
        f.type('123456');
        f.input.classList.remove(TL_CLASSES.MINICYCLE_INPUT_ERROR);   // the edit dialog's empty-text reset
        f.input.removeAttribute('aria-invalid');
        f.type('1234567');
        if (!f.marked()) throw new Error('the over-long name lost its marking');
    });

    // ============================================
    // 📊 RESULTS
    // ============================================
    const percentage = Math.round((passed.count / total.count) * 100);
    resultsDiv.innerHTML += `<h3>Results: ${passed.count}/${total.count} tests passed (${percentage}%)</h3>`;

    if (passed.count === total.count) {
        resultsDiv.innerHTML += '<div class="result pass">✅ All tests passed!</div>';
    } else {
        resultsDiv.innerHTML += '<div class="result fail">⚠️ Some tests failed</div>';
    }

    return { passed: passed.count, total: total.count };
}
