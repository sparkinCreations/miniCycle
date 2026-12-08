(function() {
    // Two places a tip can show. The first-run choice screen carries its own
    // in the column (#first-run-tip, under the buttons, or beside them on a
    // wide screen); every other boot uses the loader's strip (#loader-tip).
    // Which one is decided per show, from the same mc-first-run class the
    // screen's CSS keys off: an in-place factory reset puts the choice screen
    // back without a page load, and a pick takes it away.
    var stripEl = document.getElementById('loader-tip');
    var columnEl = document.getElementById('first-run-tip');
    if (!stripEl) return;

    function onChoiceScreen() {
      return document.documentElement.classList.contains('mc-first-run');
    }
    function tipEl() {
      return (onChoiceScreen() && columnEl) ? columnEl : stripEl;
    }
    function textOf(box) {
      return box.querySelector('.first-run-tip-text') || box.querySelector('.loader-tip-text');
    }

    // The strip is position:absolute at the bottom of the loader, and on a
    // short viewport it can land on whatever sits lowest above it. Measured
    // rather than guessed at a breakpoint: whether they collide depends on the
    // viewport, the browser's own chrome, and how many lines the current tip
    // wraps to — a media query cannot see any of that. The tip is decorative,
    // so it yields. (The column tip is in flow and cannot collide; the
    // choice screen's CSS hides it outright where the screen is too short.)
    //
    // Measuring is safe before showing: the strip is only opacity-hidden, so
    // it is laid out and has a real rect either way, which is what lets this
    // decide without a visible flash.
    var MIN_TIP_GAP = 8; // px of clear air required below the content above

    function stripWouldCollide() {
      var restore = document.getElementById('first-run-restore');
      if (!restore) return false;
      // The About links (sparkinCreations · miniCycle · User Manual) sit
      // BELOW the restore link, so they are the column's lowest edge.
      var lowest = document.querySelector('.first-run-links') || restore;
      var rr = lowest.getBoundingClientRect();
      if (rr.height <= 0) rr = restore.getBoundingClientRect();
      if (rr.height <= 0) return false;        // present but not rendered
      var tr = stripEl.getBoundingClientRect();
      if (tr.height <= 0) return false;
      return tr.top < rr.bottom + MIN_TIP_GAP;
    }

    function showTip() {
      var box = tipEl();
      var other = box === stripEl ? columnEl : stripEl;
      if (other) other.classList.remove('visible');
      if (box === stripEl && stripWouldCollide()) {
        box.classList.remove('visible');
        return;
      }
      box.classList.add('visible');
    }

    function setTip(str) {
      var box = tipEl();
      var t = textOf(box);
      if (t) t.textContent = str;
    }

    // Rotation, orientation and the browser hiding its own toolbar all change
    // the answer, so re-decide rather than latching the first result.
    function onViewportChange() { showTip(); }
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);

    var tipPools = null;   // the fetched { firstRun, inApp } pools, kept for a re-arm
    var rotation = null;

    function stopTipRotation() {
      if (rotation) { clearInterval(rotation); rotation = null; }
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('orientationchange', onViewportChange);
    }

    function startTipRotation(tips) {
      stopTipRotation();
      // Same listener reference, so re-adding after a stop never doubles it.
      window.addEventListener('resize', onViewportChange);
      window.addEventListener('orientationchange', onViewportChange);
      var i = Math.floor(Math.random() * tips.length);
      setTip(tips[i]);
      showTip();
      rotation = setInterval(function() {
        // Stop rotating once the app has booted (loader is gone) — otherwise this
        // timer runs forever, mutating a hidden/detached element. uiBoot.js sets
        // dataset.appLoaded='true' on a successful boot. Exception: while the
        // first-run choice screen is awaiting a pick, boot may be done but the
        // loader is still visible — keep the tips rotating.
        var loaderEl = document.getElementById('app-loader');
        var awaitingChoice = loaderEl && loaderEl.getAttribute('data-awaiting-choice') === 'true';
        if (document.documentElement.dataset.appLoaded === 'true' && !awaitingChoice) {
          stopTipRotation();
          return;
        }
        tipEl().classList.remove('visible');
        setTimeout(function() {
          i = (i + 1) % tips.length;
          setTip(tips[i]);
          // Re-measure per tip: a three-line tip collides where a one-line
          // tip does not.
          showTip();
        }, 400);
      }, 4000);
    }

    fetch('./modules/labels/loading-tips.json')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        // Shape is { firstRun: [...], inApp: [...] }, NOT a bare array.
        // Audience matters: on the first-run choice screen the user has no
        // routine, no tasks and no UI to point at, so an instructional tip
        // ("click your progress badge") is simply false there. Until Dec 2026
        // this asked whether #first-run-restore EXISTS — but that markup is in
        // every page load (critical.css only hides it), so returning users got
        // the first-run pool too. The mc-first-run class is the real signal.
        // A missing pool just yields no tips; these are decorative.
        tipPools = data;
        var tips = data && (onChoiceScreen() ? data.firstRun : data.inApp);
        if (!tips || !tips.length) return;
        startTipRotation(tips);
      })
      .catch(function() { /* boot tips are decorative — a failed fetch just shows none */ });

    // An in-place factory reset puts the choice screen back WITHOUT a page load
    // (backupRestoreManager.rearmFirstRunChoiceScreen). The rotation above had
    // already stopped itself at the user's first pick, so the screen came back
    // with one frozen tip until the app was relaunched. The reset dispatches
    // this after re-arming; restart on the first-run pool, which is the only
    // audience that screen has.
    document.addEventListener('firstrun:rearm', function () {
      var tips = tipPools && tipPools.firstRun;
      if (tips && tips.length) startTipRotation(tips);
    });
  })();
