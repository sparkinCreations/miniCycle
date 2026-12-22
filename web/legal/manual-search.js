// manual-search.js — the user manual's search box (Dec 2026).
//
// Why: the manual is one long page (14 sections, ~90 subsections), and the
// places people read it — a phone, the iPhone app, the Chrome side panel —
// hide or lack the browser's own Find. As the reader types, the Contents list
// gives way to the subsections whose heading or text holds every word typed,
// each a link that jumps to it, with a line of its text for context.
//
// Static page rules, as legal-footer.js: ES5 only (these pages are opened from
// the Lite fallback too), no innerHTML (the snippet is the manual's own text,
// but it is set with textContent all the same), and nothing leaves the page,
// so it works offline. Without this script the box stays hidden and the
// Contents list is the page as it always was.
(function () {
    'use strict';

    var MAX_RESULTS = 12;          // more than this and the list is the page again
    var SNIPPET_BEFORE = 40;       // characters of context before the first match
    var SNIPPET_LENGTH = 140;      // characters shown in all

    var box = document.getElementById('manual-search');
    var input = document.getElementById('manual-search-input');
    var status = document.getElementById('manual-search-status');
    var results = document.getElementById('manual-search-results');
    var contents = document.getElementById('manual-contents');
    if (!box || !input || !status || !results || !contents) return;
    if (!document.querySelectorAll || !String.prototype.trim) return;

    function squash(text) {
        return (text || '').replace(/\s+/g, ' ').trim();
    }

    function slug(text) {
        return squash(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'part';
    }

    function isHeading(node) {
        return node.nodeType === 1 && (node.tagName === 'H2' || node.tagName === 'H3');
    }

    // The text from a heading up to the next one.
    function textAfter(heading) {
        var parts = [];
        for (var node = heading.nextSibling; node && !isHeading(node); node = node.nextSibling) {
            if (node.nodeType === 1 || node.nodeType === 3) parts.push(node.textContent);
        }
        return squash(parts.join(' '));
    }

    // One entry per subsection (an h3 and its text), and one for each
    // section's opening text (its h2 up to the first h3), which links to the
    // section's own id as the Contents list does.
    var entries = [];
    function addEntry(id, title, section, text) {
        entries.push({ id: id, title: title, section: section, text: text,
            titleLower: title.toLowerCase(), textLower: text.toLowerCase() });
    }
    function idFor(heading) {
        if (heading.id) return heading.id;
        var base = 'm-' + slug(heading.textContent);
        var id = base;
        for (var n = 2; document.getElementById(id); n++) id = base + '-' + n;
        heading.id = id;
        return id;
    }

    var sections = document.querySelectorAll('main .section');
    for (var s = 0; s < sections.length; s++) {
        var h2 = sections[s].querySelector('h2');
        if (!h2) continue;
        var sectionTitle = squash(h2.textContent);
        addEntry(sections[s].id || idFor(h2), sectionTitle, '', textAfter(h2));
        var h3s = sections[s].querySelectorAll('h3');
        for (var h = 0; h < h3s.length; h++) {
            addEntry(idFor(h3s[h]), squash(h3s[h].textContent), sectionTitle, textAfter(h3s[h]));
        }
    }

    function wordsOf(query) {
        var words = squash(query).toLowerCase().split(' ');
        var out = [];
        for (var i = 0; i < words.length; i++) if (words[i]) out.push(words[i]);
        return out;
    }

    // Every word must be in the heading or the text. A heading match ranks
    // first, then the order of the manual.
    function search(words) {
        var found = [];
        for (var i = 0; i < entries.length; i++) {
            var entry = entries[i];
            var all = true;
            var inTitle = 0;
            for (var w = 0; w < words.length; w++) {
                var t = entry.titleLower.indexOf(words[w]) !== -1;
                if (t) inTitle++;
                if (!t && entry.textLower.indexOf(words[w]) === -1) { all = false; break; }
            }
            if (all) found.push({ entry: entry, score: inTitle, order: i });
        }
        found.sort(function (a, b) { return (b.score - a.score) || (a.order - b.order); });
        return found;
    }

    // A line of the subsection's text around the first word it holds, with
    // the matched words marked.
    function snippetInto(parent, entry, words) {
        var text = entry.text;
        var at = -1;
        for (var w = 0; w < words.length && at === -1; w++) at = entry.textLower.indexOf(words[w]);
        if (!text) return;
        var start = at > SNIPPET_BEFORE ? at - SNIPPET_BEFORE : 0;
        // Start on a word, not inside one.
        if (start > 0) {
            var space = text.indexOf(' ', start);
            if (space !== -1 && space < at) start = space + 1;
        }
        var piece = text.slice(start, start + SNIPPET_LENGTH);
        if (start > 0) piece = '\u2026' + piece;
        if (start + SNIPPET_LENGTH < text.length) piece += '\u2026';
        markInto(parent, piece, words);
    }

    function markInto(parent, text, words) {
        var lower = text.toLowerCase();
        var i = 0;
        while (i < text.length) {
            var next = -1;
            var len = 0;
            for (var w = 0; w < words.length; w++) {
                var p = lower.indexOf(words[w], i);
                if (p !== -1 && (next === -1 || p < next || (p === next && words[w].length > len))) { next = p; len = words[w].length; }
            }
            if (next === -1) { parent.appendChild(document.createTextNode(text.slice(i))); break; }
            if (next > i) parent.appendChild(document.createTextNode(text.slice(i, next)));
            var mark = document.createElement('mark');
            mark.textContent = text.slice(next, next + len);
            parent.appendChild(mark);
            i = next + len;
        }
    }

    function clearResults() {
        while (results.firstChild) results.removeChild(results.firstChild);
    }

    function render() {
        var words = wordsOf(input.value);
        clearResults();
        if (words.length === 0) {
            results.hidden = true;
            contents.hidden = false;
            status.textContent = '';
            return;
        }
        var found = search(words);
        contents.hidden = true;
        results.hidden = found.length === 0;
        if (found.length === 0) {
            status.textContent = 'No matches. Try fewer or different words.';
            return;
        }
        status.textContent = found.length === 1 ? '1 match'
            : found.length > MAX_RESULTS ? found.length + ' matches, the first ' + MAX_RESULTS + ' shown'
            : found.length + ' matches';
        for (var i = 0; i < found.length && i < MAX_RESULTS; i++) {
            var entry = found[i].entry;
            var li = document.createElement('li');
            var a = document.createElement('a');
            a.href = '#' + entry.id;
            var title = document.createElement('span');
            title.className = 'manual-search-title';
            markInto(title, entry.title, words);
            a.appendChild(title);
            if (entry.section) {
                var where = document.createElement('span');
                where.className = 'manual-search-where';
                where.textContent = entry.section;
                a.appendChild(where);
            }
            var snippet = document.createElement('span');
            snippet.className = 'manual-search-snippet';
            snippetInto(snippet, entry, words);
            if (snippet.firstChild) a.appendChild(snippet);
            li.appendChild(a);
            results.appendChild(li);
        }
    }

    function links() {
        return results.querySelectorAll('a');
    }

    input.addEventListener('input', render);
    input.addEventListener('keydown', function (e) {
        var key = e.key || '';
        if (key === 'Enter') {
            var first = links()[0];
            if (first) { e.preventDefault(); first.click(); }
        } else if (key === 'ArrowDown' || key === 'Down') {
            var top = links()[0];
            if (top) { e.preventDefault(); top.focus(); }
        } else if ((key === 'Escape' || key === 'Esc') && input.value) {
            e.preventDefault();
            input.value = '';
            render();
        }
    });
    // Up and Down move through the matches; Up from the first goes back to the box.
    results.addEventListener('keydown', function (e) {
        var key = e.key || '';
        if (key !== 'ArrowDown' && key !== 'Down' && key !== 'ArrowUp' && key !== 'Up') return;
        var list = links();
        var at = -1;
        for (var i = 0; i < list.length; i++) if (list[i] === document.activeElement) at = i;
        if (at === -1) return;
        e.preventDefault();
        var down = key === 'ArrowDown' || key === 'Down';
        if (down && at < list.length - 1) list[at + 1].focus();
        else if (!down && at > 0) list[at - 1].focus();
        else if (!down) input.focus();
    });

    box.hidden = false;
}());
