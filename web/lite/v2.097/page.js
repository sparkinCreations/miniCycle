/*
 * miniCycle Lite 2.097, old-version copy: the scripts that were written into
 * the 2.097 page itself (the toast, the update prompt, the icon fallback),
 * moved to a file because the site only runs page scripts it has listed.
 * The page's service worker and install code is left out: this copy must not
 * register, message or update the live site's service worker.
 */
// ES5 toast implementation - Single notification mode (replaces instead of stacking)
(function () {
  var wrapId = 'mc-toast-wrap';
  var currentToast = null;
  var currentTimeout = null;

  function ensureWrap() {
    var el = document.getElementById(wrapId);
    if (!el) {
      el = document.createElement('div');
      el.id = wrapId;
      el.className = 'mc-toast-wrap';
      document.body.appendChild(el);
    }
    return el;
  }
  function iconFor(type) {
    if (type === 'success') return '✅';
    if (type === 'warning') return '⚠️';
    if (type === 'error')   return '❌';
    return 'ℹ️';
  }
  function removeCurrentToast() {
    if (currentTimeout) {
      clearTimeout(currentTimeout);
      currentTimeout = null;
    }
    if (currentToast && currentToast.parentNode) {
      currentToast.parentNode.removeChild(currentToast);
    }
    currentToast = null;
  }
  // global: showNotification(messageHTML, type='info', durationMs=3000)
  // Single notification mode: new notifications replace existing ones
  window.showNotification = function (message, type, duration) {
    try {
      // Respect user preference (skip if notifications disabled)
      if (localStorage.getItem('oldLite2097_miniCycleLiteNotifications') === 'off') return;

      type = type || 'info';
      duration = typeof duration === 'number' ? duration : 3000;

      // Remove existing notification first
      removeCurrentToast();

      var wrap = ensureWrap();
      var toast = document.createElement('div');
      toast.className = 'mc-toast ' + type;

      var icon = document.createElement('div');
      icon.className = 'mc-toast-icon';
      icon.innerHTML = iconFor(type);

      var body = document.createElement('div');
      body.className = 'mc-toast-body';
      body.textContent = message;

      var close = document.createElement('button');
      close.className = 'mc-toast-close';
      close.setAttribute('aria-label', 'Close notification');
      close.innerHTML = '×';
      close.onclick = function () {
        removeCurrentToast();
      };

      toast.appendChild(icon);
      toast.appendChild(body);
      toast.appendChild(close);
      wrap.appendChild(toast);

      // Track current toast
      currentToast = toast;

      if (duration > 0) {
        currentTimeout = setTimeout(function () {
          removeCurrentToast();
        }, duration);
      }
    } catch (e) { /* no-op on legacy */ }
  };
})();

// ES5 modal helper for update prompts
(function(){
  function el(tag, cls, html){
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function kill(node){ if(node && node.parentNode){ node.parentNode.removeChild(node); } }

  // global: showUpdatePromptLite({ onConfirm, onCancel })
  window.showUpdatePromptLite = function (opts) {
    opts = opts || {};
    var veil = el('div','mc-modal-veil');
    var modal = el('div','mc-modal');

    var hd = el('div','mc-modal-hd','🚀 App Update Available');
    var bd = el('div','mc-modal-bd');
    bd.innerHTML =
      '<div class="mc-pill">miniCycle Lite</div>' +
      '<p>A new version is ready to install.</p>' +
      '<ul style="margin:8px 0 0 18px;line-height:1.4;">' +
        '<li>New features & improvements</li>' +
        '<li>Bug fixes & performance</li>' +
        '<li>Latest offline cache</li>' +
      '</ul>' +
      '<p style="margin-top:10px;">Apply the update now? The app will refresh automatically.</p>';

    var ft = el('div','mc-modal-ft');
    var later = el('button','mc-btn ghost','Later');
    var upd   = el('button','mc-btn primary','Update Now');

    function close(doCancel){
      kill(veil); kill(modal);
      if (doCancel && typeof opts.onCancel === 'function') { try{ opts.onCancel(); }catch(e){} }
    }
    later.onclick = function(){ close(true); };
    upd.onclick = function(){
      kill(veil); kill(modal);
      if (typeof opts.onConfirm === 'function') { try{ opts.onConfirm(); }catch(e){} }
    };

    ft.appendChild(later);
    ft.appendChild(upd);
    modal.appendChild(hd);
    modal.appendChild(bd);
    modal.appendChild(ft);
    document.body.appendChild(veil);
    document.body.appendChild(modal);

    // basic focus
    try { upd.focus(); } catch(e){}
  };
})();

// ✅ Show fallback icons if FontAwesome fails to load
setTimeout(function() {
  var testIcon = document.createElement('i');
  testIcon.className = 'fas fa-test';
  testIcon.style.display = 'none';
  document.body.appendChild(testIcon);
  
  var computedStyle = window.getComputedStyle(testIcon, ':before');
  if (!computedStyle.content || computedStyle.content === 'none') {
    // FontAwesome didn't load, show fallback icons
    console.log('⚠️ FontAwesome not loaded, using emoji fallbacks');
    // Add body class for CSS-based fallbacks (including dynamically created elements)
    document.body.className = document.body.className + ' no-fontawesome';
    var faIcons = document.querySelectorAll('i.fas, i.far, i.fab');
    for (var i = 0; i < faIcons.length; i++) {
      faIcons[i].style.display = 'none';
      var fallback = faIcons[i].nextElementSibling;
      if (fallback && fallback.classList.contains('fallback-icon')) {
        fallback.style.display = 'inline-block';
      }
    }
  }
  
  document.body.removeChild(testIcon);
}, 2000); // Check after 2 seconds

// The three logo images used to hide themselves with an onerror attribute,
// which the site's script policy does not run. Same behaviour, from here.
(function () {
  var imgs = document.querySelectorAll('img[data-hide-on-error]');
  function hide(img) {
    var alt = img.getAttribute('data-hide-on-error');
    if (alt) { img.alt = alt; }
    img.style.display = 'none';
  }
  function watch(img) {
    if (img.complete && img.naturalWidth === 0) { hide(img); return; }
    img.addEventListener('error', function () { hide(img); });
  }
  for (var i = 0; i < imgs.length; i++) { watch(imgs[i]); }
})();

// The note that says what this page is: its X hides it until the next visit.
(function () {
  var note = document.getElementById('old-version-note');
  var close = document.getElementById('old-version-note-close');
  if (!note || !close) { return; }
  close.addEventListener('click', function () {
    if (note.parentNode) { note.parentNode.removeChild(note); }
  });
})();
